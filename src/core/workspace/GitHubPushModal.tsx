/**
 * /core/workspace/GitHubPushModal.tsx — Private-by-Default GitHub Push & Bundle Export
 */

import { FileArchive, Github, Globe, Lock, X } from 'lucide-react';
import { useState } from 'react';
import type { CodeAsset } from '../assets/AssetTypes';
import { GitHubPrivatePush, type GitHubPushResponse } from './GitHubPrivatePush';
import {
  buildProjectZipBlob,
  ProjectExporter,
  slugifyProject,
  type WorkspaceProject,
} from './ProjectExporter';

interface GitHubPushModalProps {
  project: WorkspaceProject;
  assets: CodeAsset[];
  savedPat: string;
  onSavePat: (pat: string) => void;
  onUpdateRepo: (repoFullName: string) => void;
  onClose: () => void;
}

export function GitHubPushModal({
  project,
  assets,
  savedPat,
  onSavePat,
  onUpdateRepo,
  onClose,
}: GitHubPushModalProps) {
  const [repoName, setRepoName] = useState(() => slugifyProject(project.name));
  const [pat, setPat] = useState(savedPat);
  // Newly created game repositories ALWAYS default to PRIVATE
  const [isPrivate, setIsPrivate] = useState(true);
  const [commitMessage, setCommitMessage] = useState(`feat: push ${project.name} (${project.language})`);
  const [pushing, setPushing] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const [result, setResult] = useState<GitHubPushResponse | null>(null);

  const handlePush = async () => {
    setPushing(true);
    setResult(null);
    onSavePat(pat);
    const res = await GitHubPrivatePush.push({
      project,
      assets,
      repoName,
      githubPat: pat,
      isPrivate,
      commitMessage,
      onProgress: setProgress,
    });
    setResult(res);
    setProgress(null);
    setPushing(false);
    if (res.ok && res.repoFullName) {
      onUpdateRepo(res.repoFullName);
    }
  };

  const handleDownloadZip = () => {
    const files = ProjectExporter.getProjectFiles(project, assets);
    const zip = buildProjectZipBlob(files);
    ProjectExporter.triggerDownload(zip, `${slugifyProject(project.name)}.zip`);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md">
      <div className="xo-glass-strong w-full max-w-md rounded-3xl p-5 border border-white/15 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Github className="w-5 h-5 text-[#00F0FF]" />
            <h3 className="text-base font-bold text-white">GitHub Push & Export</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="xo-focusable p-1.5 rounded-full text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Private Repository Indicator */}
        <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-black/60 border border-white/10">
          <div className="flex items-center gap-2 text-xs">
            {isPrivate ? (
              <>
                <Lock className="w-4 h-4 text-emerald-400" />
                <span className="font-bold text-emerald-300">Private Repository (Default)</span>
              </>
            ) : (
              <>
                <Globe className="w-4 h-4 text-amber-400" />
                <span className="font-bold text-amber-300">Public Repository</span>
              </>
            )}
          </div>
          <button
            type="button"
            onClick={() => setIsPrivate((v) => !v)}
            className="xo-focusable text-[11px] px-2.5 py-1 rounded-full bg-white/10 text-slate-200 cursor-pointer"
          >
            Switch to {isPrivate ? 'Public' : 'Private'}
          </button>
        </div>

        <div className="space-y-2.5">
          <input
            type="text"
            value={repoName}
            onChange={(e) => setRepoName(e.target.value)}
            placeholder="repository-name"
            className="xo-focusable w-full px-3.5 py-2 rounded-xl bg-black/65 border border-white/10 text-xs text-white outline-none focus:border-cyan-400"
          />
          <input
            type="password"
            value={pat}
            onChange={(e) => setPat(e.target.value)}
            placeholder="GitHub Personal Access Token (ghp_...)"
            className="xo-focusable w-full px-3.5 py-2 rounded-xl bg-black/65 border border-white/10 text-xs text-white outline-none focus:border-cyan-400"
          />
          <input
            type="text"
            value={commitMessage}
            onChange={(e) => setCommitMessage(e.target.value)}
            placeholder="Commit message"
            className="xo-focusable w-full px-3.5 py-2 rounded-xl bg-black/65 border border-white/10 text-xs text-slate-300 outline-none focus:border-cyan-400"
          />
        </div>

        {progress && <div className="text-[11px] font-mono text-cyan-300">{progress}</div>}

        {result && (
          <div
            className={`p-3 rounded-xl text-xs space-y-1 ${
              result.ok
                ? 'bg-emerald-500/15 border border-emerald-400/30 text-emerald-200'
                : 'bg-rose-500/15 border border-rose-400/30 text-rose-200'
            }`}
          >
            <div className="font-semibold">{result.message}</div>
            {result.repoUrl && (
              <div className="flex gap-3 pt-1 text-[11px]">
                <a href={result.repoUrl} target="_blank" rel="noreferrer" className="underline text-cyan-300">
                  Open Repository
                </a>
                {result.actionsUrl && (
                  <a href={result.actionsUrl} target="_blank" rel="noreferrer" className="underline text-violet-300">
                    Actions / APK
                  </a>
                )}
              </div>
            )}
          </div>
        )}

        <div className="flex items-center justify-between gap-2 pt-1">
          <button
            type="button"
            onClick={handleDownloadZip}
            className="xo-focusable flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold bg-white/10 hover:bg-white/15 text-white cursor-pointer"
          >
            <FileArchive className="w-3.5 h-3.5 text-violet-300" />
            Download ZIP
          </button>
          <button
            type="button"
            disabled={pushing}
            onClick={() => void handlePush()}
            className="xo-focusable px-5 py-2 rounded-full text-xs font-bold bg-gradient-to-r from-[#00F0FF] to-[#8A2BE2] text-black disabled:opacity-50 cursor-pointer"
          >
            {pushing ? 'Pushing...' : `Push (${isPrivate ? 'Private' : 'Public'})`}
          </button>
        </div>
      </div>
    </div>
  );
}
