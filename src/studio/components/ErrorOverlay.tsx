/**
 * ErrorOverlay.tsx — Non-Crashing Inline Error Reporter with [Reset Scene] & [Ask AI to Fix]
 */

import { AlertTriangle, RotateCcw, Sparkles } from 'lucide-react';
import type { SandboxError } from '../../engine/core/Sandbox';

interface ErrorOverlayProps {
  error: SandboxError;
  onResetScene: () => void;
  onAskAIToFix: (error: SandboxError) => void;
}

export function ErrorOverlay({ error, onResetScene, onAskAIToFix }: ErrorOverlayProps) {
  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center p-4 bg-black/65 backdrop-blur-md">
      <div className="xo-glass-strong max-w-md w-full rounded-3xl p-5 border border-rose-500/35 shadow-[0_0_40px_rgba(244,63,94,0.25)]">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-2xl bg-rose-500/20 border border-rose-500/40 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5 text-rose-400" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-white">Sandbox Halted Script</h3>
              <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300">
                {error.source}
              </span>
            </div>
            <p className="mt-1.5 text-xs text-rose-200/90 break-words leading-relaxed">
              {error.message}
              {error.line ? ` (line ${error.line})` : ''}
            </p>
            <p className="mt-2 text-[11px] text-slate-400">
              Studio UI remains 100% responsive. Reset the scene or let AI patch it safely.
            </p>
          </div>
        </div>

        <div className="mt-4 flex items-center gap-2.5 justify-end">
          <button
            type="button"
            onClick={onResetScene}
            className="xo-focusable flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold bg-white/10 hover:bg-white/15 text-white transition cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Scene
          </button>
          <button
            type="button"
            onClick={() => onAskAIToFix(error)}
            className="xo-focusable flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold bg-gradient-to-r from-[#00F0FF] to-[#8A2BE2] text-black shadow-[0_0_16px_rgba(0,240,255,0.4)] cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Ask AI to Fix
          </button>
        </div>
      </div>
    </div>
  );
}
