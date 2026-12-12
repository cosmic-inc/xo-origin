/**
 * GitHubPublisher.ts — Push Complete XO Origin Game Repo Directly to GitHub
 * Uses GitHub REST + Git Data API to:
 * 1. Resolve authenticated user (`GET /user`)
 * 2. Create a new repository (`POST /user/repos` with `auto_init: true`) or reuse existing
 * 3. Upload ALL engine, game, Capacitor Android/TV & CI files in 1 atomic commit
 * 4. Enable GitHub Pages (`build_type: "workflow"`) so the game deploys live automatically
 */

import type { ProjectRecord } from '../hub/AssetSchema';
import { CodeFormatter } from './CodeFormatter';
import { ProjectExporter } from './ProjectExporter';

export interface GitHubPublishOptions {
  project: ProjectRecord;
  repoName: string;
  isPrivate: boolean;
  githubPat: string;
  onProgress?: (stage: string) => void;
}

export interface GitHubPublishResult {
  ok: boolean;
  message: string;
  repoFullName?: string;
  repoUrl?: string;
  pagesUrl?: string;
  actionsUrl?: string;
}

export class GitHubPublisher {
  public static async publish(opts: GitHubPublishOptions): Promise<GitHubPublishResult> {
    const pat = opts.githubPat.trim();
    if (!pat) {
      return { ok: false, message: 'GitHub Personal Access Token (PAT) is required.' };
    }

    const slug = CodeFormatter.slugify(opts.repoName || opts.project.name);
    const headers: Record<string, string> = {
      Authorization: `Bearer ${pat}`,
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json',
    };

    try {
      opts.onProgress?.('Authenticating with GitHub...');
      const userRes = await fetch('https://api.github.com/user', { headers });
      if (!userRes.ok) {
        return { ok: false, message: `GitHub auth failed (${userRes.status}). Check your PAT.` };
      }
      const userJson = (await userRes.json()) as { login: string };
      const owner = userJson.login;
      const repoFullName = `${owner}/${slug}`;

      opts.onProgress?.(`Creating repository ${repoFullName}...`);
      const checkRes = await fetch(`https://api.github.com/repos/${repoFullName}`, { headers });
      if (checkRes.status === 404) {
        const createRes = await fetch('https://api.github.com/user/repos', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            name: slug,
            description: `${opts.project.name} — Built with XO Origin 2D WebGL2 Engine`,
            private: opts.isPrivate,
            auto_init: true,
          }),
        });
        if (!createRes.ok) {
          const errText = await createRes.text();
          return { ok: false, message: `Failed to create repo (${createRes.status}): ${errText.slice(0, 120)}` };
        }
      }

      // Wait briefly for GitHub's auto_init branch ref if newly created
      let baseCommitSha = '';
      let baseTreeSha = '';
      let branchName = 'main';
      for (let attempt = 0; attempt < 5; attempt++) {
        const refRes = await fetch(`https://api.github.com/repos/${repoFullName}/git/ref/heads/main`, { headers });
        if (refRes.ok) {
          const refJson = (await refRes.json()) as { object: { sha: string } };
          baseCommitSha = refJson.object.sha;
          break;
        }
        const masterRes = await fetch(`https://api.github.com/repos/${repoFullName}/git/ref/heads/master`, { headers });
        if (masterRes.ok) {
          const refJson = (await masterRes.json()) as { object: { sha: string } };
          baseCommitSha = refJson.object.sha;
          branchName = 'master';
          break;
        }
        await new Promise((r) => setTimeout(r, 700));
      }

      if (!baseCommitSha) {
        return { ok: false, message: 'Could not resolve repository default branch ref.' };
      }

      const commitInfoRes = await fetch(
        `https://api.github.com/repos/${repoFullName}/git/commits/${baseCommitSha}`,
        { headers }
      );
      if (commitInfoRes.ok) {
        const commitInfo = (await commitInfoRes.json()) as { tree: { sha: string } };
        baseTreeSha = commitInfo.tree.sha;
      }

      const files = ProjectExporter.getProjectFileEntries(opts.project);
      opts.onProgress?.(`Uploading ${files.length} engine & game source files...`);

      // Create Git blobs in bounded parallel batches
      const treeItems: Array<{ path: string; mode: string; type: string; sha: string }> = [];
      const batchSize = 6;
      for (let i = 0; i < files.length; i += batchSize) {
        const slice = files.slice(i, i + batchSize);
        const results = await Promise.all(
          slice.map(async (file) => {
            const blobRes = await fetch(`https://api.github.com/repos/${repoFullName}/git/blobs`, {
              method: 'POST',
              headers,
              body: JSON.stringify({ content: file.content, encoding: 'utf-8' }),
            });
            if (!blobRes.ok) {
              throw new Error(`Blob upload failed for ${file.name} (${blobRes.status})`);
            }
            const blobJson = (await blobRes.json()) as { sha: string };
            return { path: file.name, mode: '100644', type: 'blob', sha: blobJson.sha };
          })
        );
        treeItems.push(...results);
      }

      opts.onProgress?.('Creating atomic Git commit...');
      const treeRes = await fetch(`https://api.github.com/repos/${repoFullName}/git/trees`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ base_tree: baseTreeSha, tree: treeItems }),
      });
      if (!treeRes.ok) {
        return { ok: false, message: `Git tree creation failed (${treeRes.status}).` };
      }
      const treeJson = (await treeRes.json()) as { sha: string };

      const commitRes = await fetch(`https://api.github.com/repos/${repoFullName}/git/commits`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          message: `feat: publish ${opts.project.name} (XO Origin WebGL2 + Android/TV APK)`,
          tree: treeJson.sha,
          parents: [baseCommitSha],
        }),
      });
      if (!commitRes.ok) {
        return { ok: false, message: `Git commit creation failed (${commitRes.status}).` };
      }
      const newCommit = (await commitRes.json()) as { sha: string };

      const patchRefRes = await fetch(
        `https://api.github.com/repos/${repoFullName}/git/refs/heads/${branchName}`,
        {
          method: 'PATCH',
          headers,
          body: JSON.stringify({ sha: newCommit.sha, force: true }),
        }
      );
      if (!patchRefRes.ok) {
        return { ok: false, message: `Branch ref update failed (${patchRefRes.status}).` };
      }

      if (!opts.isPrivate) {
        opts.onProgress?.('Enabling GitHub Pages deployment...');
        await fetch(`https://api.github.com/repos/${repoFullName}/pages`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ build_type: 'workflow' }),
        }).catch(() => {});
      }

      return {
        ok: true,
        message: `Published "${opts.project.name}" to ${repoFullName}!`,
        repoFullName,
        repoUrl: `https://github.com/${repoFullName}`,
        pagesUrl: `https://${owner}.github.io/${slug}/`,
        actionsUrl: `https://github.com/${repoFullName}/actions`,
      };
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : 'Network error publishing to GitHub.',
      };
    }
  }
}
