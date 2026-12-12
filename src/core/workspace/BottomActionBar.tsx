/**
 * /core/workspace/BottomActionBar.tsx — Mobile-Safe Compact Bottom Action Bar
 * Clean safe-area insets & spacing so Run, Tools, Add Asset, and GitHub never overlap or clip.
 */

import { Github, PackagePlus, Play, Square, Wrench } from 'lucide-react';

interface BottomActionBarProps {
  running: boolean;
  errorCount: number;
  onToggleRun: () => void;
  onOpenTools: () => void;
  onOpenAssets: () => void;
  onOpenGitHub: () => void;
}

export function BottomActionBar({
  running,
  errorCount,
  onToggleRun,
  onOpenTools,
  onOpenAssets,
  onOpenGitHub,
}: BottomActionBarProps) {
  return (
    <footer
      className="shrink-0 min-h-12 px-2.5 sm:px-4 py-1.5 border-t border-white/10 bg-[#05060A] flex items-center justify-between gap-1.5 overflow-x-auto"
      style={{
        paddingBottom: 'max(6px, env(safe-area-inset-bottom))',
        paddingLeft: 'max(10px, env(safe-area-inset-left))',
        paddingRight: 'max(10px, env(safe-area-inset-right))',
      }}
    >
      <button
        type="button"
        onClick={onToggleRun}
        className={`xo-focusable shrink-0 flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold transition cursor-pointer ${
          running
            ? 'bg-rose-500/20 border border-rose-400/50 text-rose-200 hover:bg-rose-500/30'
            : 'bg-gradient-to-r from-[#00F0FF] to-[#8A2BE2] text-black shadow-[0_0_14px_rgba(0,240,255,0.35)]'
        }`}
      >
        {running ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
        <span>{running ? 'Stop' : 'Run'}</span>
      </button>

      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onOpenTools}
          className="xo-focusable flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-full text-[11px] sm:text-xs font-semibold bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 cursor-pointer"
        >
          <Wrench className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
          <span>Tools</span>
          {errorCount > 0 && (
            <span className="px-1.5 rounded-full bg-rose-500 text-white text-[10px] font-bold">
              {errorCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={onOpenAssets}
          className="xo-focusable flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-full text-[11px] sm:text-xs font-semibold bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 cursor-pointer"
        >
          <PackagePlus className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
          <span>Asset</span>
        </button>

        <button
          type="button"
          onClick={onOpenGitHub}
          className="xo-focusable flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-full text-[11px] sm:text-xs font-semibold bg-white/10 hover:bg-white/15 border border-white/15 text-white cursor-pointer"
        >
          <Github className="w-3.5 h-3.5 text-[#00F0FF] shrink-0" />
          <span>GitHub</span>
        </button>
      </div>
    </footer>
  );
}
