/**
 * /core/workspace/GitHubPrivatePush.ts — Private-by-Default GitHub Integration
 * Newly created game repositories ALWAYS default to PRIVATE (`private: true`).
 * Pushes full game source code, procedural code assets, and Wasm/APK CI workflows atomically.
 */

import type { CodeAsset } from '../assets/AssetTypes';
import { ProjectExporter, slugifyProject, type WorkspaceProject } from './ProjectExporter';

export interface GitHubPushRequest {
  project: WorkspaceProject;
  assets: CodeAsset[];
  repoName: string;
  githubPat: string;
  /** Defaults strictly to true (Private Repository by Default) */
  isPrivate?: boolean;
  commitMessage?: string;
  onProgress?: (msg: string) => void;
}

export interface GitHubPushResponse {
  ok: boolean;
  isPrivate: boolean;
  message: string;
  repoFullName?: string;
  repoUrl?: string;
  actionsUrl?: string;
}

export class GitHubPrivatePush {
  public static async push(req: GitHubPushRequest): Promise<GitHubPushResponse> {
    const isPrivate = req.isPrivate ?? true; // Private Repository by Default
    const pat = req.githubPat.trim();

    if (!pat) {
      return {
        ok: false,
        isPrivate,
        message: 'GitHub Personal Access Token (PAT) is required to push.',
      };
    }

    const slug = slugifyProject(req.repoName || req.project.name);
    const headers: Record<string, string> = {
      Authorization: `Bearer ${pat}`,
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json',
    };

    try {
      req.onProgress?.('Verifying GitHub authentication...');
      const userRes = await fetch('https://api.github.com/user', { headers });
      if (!userRes.ok) {
        return {
          ok: false,
          isPrivate,
          message: `GitHub auth failed (HTTP ${userRes.status}). Verify PAT scopes (repo, workflow).`,
        };
      }
      const userJson = (await userRes.json()) as { login: string };
      const owner = userJson.login;
      const repoFullName = `${owner}/${slug}`;

      req.onProgress?.(`Checking repository ${repoFullName} (${isPrivate ? 'Private' : 'Public'})...`);
      const repoCheck = await fetch(`https://api.github.com/repos/${repoFullName}`, { headers });
      if (repoCheck.status === 404) {
        const createRes = await fetch('https://api.github.com/user/repos', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            name: slug,
            description: `${req.project.name} — XO Origin Direct-Coding 2D Engine (${req.project.language})`,
            private: isPrivate,
            auto_init: true,
          }),
        });
        if (!createRes.ok) {
          const err = await createRes.text();
          return {
            ok: false,
            isPrivate,
            message: `Repository creation failed (${createRes.status}): ${err.slice(0, 140)}`,
          };
        }
      }

      let baseCommitSha = '';
      let branch = 'main';
      for (let i = 0; i < 6; i++) {
        const refMain = await fetch(`https://api.github.com/repos/${repoFullName}/git/ref/heads/main`, { headers });
        if (refMain.ok) {
          const data = (await refMain.json()) as { object: { sha: string } };
          baseCommitSha = data.object.sha;
          break;
        }
        const refMaster = await fetch(`https://api.github.com/repos/${repoFullName}/git/ref/heads/master`, { headers });
        if (refMaster.ok) {
          const data = (await refMaster.json()) as { object: { sha: string } };
          baseCommitSha = data.object.sha;
          branch = 'master';
          break;
        }
        await new Promise((r) => setTimeout(r, 650));
      }

      if (!baseCommitSha) {
        return { ok: false, isPrivate, message: 'Timed out waiting for repository branch initialization.' };
      }

      const baseCommitRes = await fetch(
        `https://api.github.com/repos/${repoFullName}/git/commits/${baseCommitSha}`,
        { headers }
      );
      const baseCommitJson = (await baseCommitRes.json()) as { tree: { sha: string } };

      const files = ProjectExporter.getProjectFiles(req.project, req.assets);
      req.onProgress?.(`Uploading ${files.length} source & asset files...`);

      const treeEntries: Array<{ path: string; mode: string; type: string; sha: string }> = [];
      for (let i = 0; i < files.length; i += 6) {
        const batch = files.slice(i, i + 6);
        const blobs = await Promise.all(
          batch.map(async (f) => {
            const bRes = await fetch(`https://api.github.com/repos/${repoFullName}/git/blobs`, {
              method: 'POST',
              headers,
              body: JSON.stringify({ content: f.content, encoding: 'utf-8' }),
            });
            if (!bRes.ok) {
              throw new Error(`Blob upload failed for ${f.name} (${bRes.status})`);
            }
            const bJson = (await bRes.json()) as { sha: string };
            return { path: f.name, mode: '100644', type: 'blob', sha: bJson.sha };
          })
        );
        treeEntries.push(...blobs);
      }

      req.onProgress?.('Committing tree to branch...');
      const treeRes = await fetch(`https://api.github.com/repos/${repoFullName}/git/trees`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ base_tree: baseCommitJson.tree.sha, tree: treeEntries }),
      });
      if (!treeRes.ok) {
        return { ok: false, isPrivate, message: `Git tree error (${treeRes.status}).` };
      }
      const treeJson = (await treeRes.json()) as { sha: string };

      const commitRes = await fetch(`https://api.github.com/repos/${repoFullName}/git/commits`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          message: req.commitMessage?.trim() || `feat: push ${req.project.name} (${req.project.language})`,
          tree: treeJson.sha,
          parents: [baseCommitSha],
        }),
      });
      if (!commitRes.ok) {
        return { ok: false, isPrivate, message: `Git commit error (${commitRes.status}).` };
      }
      const commitJson = (await commitRes.json()) as { sha: string };

      const refPatch = await fetch(`https://api.github.com/repos/${repoFullName}/git/refs/heads/${branch}`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ sha: commitJson.sha, force: true }),
      });
      if (!refPatch.ok) {
        return { ok: false, isPrivate, message: `Failed updating branch ref (${refPatch.status}).` };
      }

      return {
        ok: true,
        isPrivate,
        message: `Pushed ${files.length} files to ${isPrivate ? 'PRIVATE' : 'PUBLIC'} repo ${repoFullName}!`,
        repoFullName,
        repoUrl: `https://github.com/${repoFullName}`,
        actionsUrl: `https://github.com/${repoFullName}/actions`,
      };
    } catch (err) {
      return {
        ok: false,
        isPrivate,
        message: err instanceof Error ? err.message : 'Network error pushing to GitHub.',
      };
    }
  }
}
