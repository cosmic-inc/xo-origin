/**
 * /core/workspace/ToolsDrawer.tsx — Scene/Entity Inspector, GPU/FPS Profiler & Clickable Console
 */

import { Activity, Layers, Terminal, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import type { PhysicsEntity } from '../physics/RigidBody2D';
import type { RuntimeLogEntry, RuntimeTelemetry } from '../runtime/EventBus';

interface ToolsDrawerProps {
  telemetry: RuntimeTelemetry;
  entities: PhysicsEntity[];
  logs: RuntimeLogEntry[];
  atlasUsedPercent: number;
  onJumpToLine: (line: number) => void;
  onClearLogs: () => void;
  onClose: () => void;
}

export function ToolsDrawer({
  telemetry,
  entities,
  logs,
  atlasUsedPercent,
  onJumpToLine,
  onClearLogs,
  onClose,
}: ToolsDrawerProps) {
  const [tab, setTab] = useState<'console' | 'inspector' | 'profiler'>('console');

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/70 backdrop-blur-sm">
      <div className="xo-glass-strong w-full sm:max-w-2xl h-[70vh] sm:h-[520px] rounded-t-3xl sm:rounded-3xl border border-white/15 flex flex-col overflow-hidden">
        {/* Header Tabs */}
        <div className="shrink-0 px-4 py-3 border-b border-white/10 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setTab('console')}
              className={`xo-focusable flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold cursor-pointer ${
                tab === 'console' ? 'bg-cyan-400 text-black' : 'bg-white/5 text-slate-300'
              }`}
            >
              <Terminal className="w-3.5 h-3.5" />
              Console ({logs.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('inspector')}
              className={`xo-focusable flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold cursor-pointer ${
                tab === 'inspector' ? 'bg-cyan-400 text-black' : 'bg-white/5 text-slate-300'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              Entities ({entities.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('profiler')}
              className={`xo-focusable flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold cursor-pointer ${
                tab === 'profiler' ? 'bg-cyan-400 text-black' : 'bg-white/5 text-slate-300'
              }`}
            >
              <Activity className="w-3.5 h-3.5" />
              Profiler
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="xo-focusable p-1.5 rounded-full text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4">
          {tab === 'console' && (
            <div className="space-y-2">
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={onClearLogs}
                  className="xo-focusable flex items-center gap-1 text-[11px] text-slate-400 hover:text-white cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" /> Clear
                </button>
              </div>
              {logs.length === 0 ? (
                <div className="text-xs text-slate-500 text-center py-8">No runtime logs yet.</div>
              ) : (
                logs.map((entry, idx) => (
                  <div
                    key={`${entry.timestamp}_${idx}`}
                    onClick={() => {
                      if (entry.line) {
                        onJumpToLine(entry.line);
                        onClose();
                      }
                    }}
                    className={`p-2.5 rounded-xl border text-xs font-mono ${
                      entry.line ? 'cursor-pointer hover:brightness-125' : ''
                    } ${
                      entry.level === 'error'
                        ? 'bg-rose-500/15 border-rose-500/35 text-rose-200'
                        : entry.level === 'warn'
                          ? 'bg-amber-500/15 border-amber-500/35 text-amber-200'
                          : 'bg-white/5 border-white/10 text-slate-200'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[10px] opacity-75 mb-0.5">
                      <span>[{entry.source}]</span>
                      {entry.line && (
                        <span className="underline text-cyan-300">
                          Jump to Line {entry.line}
                          {entry.column ? `:${entry.column}` : ''}
                        </span>
                      )}
                    </div>
                    <div className="break-words">{entry.message}</div>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'inspector' && (
            <div className="space-y-2">
              {entities.length === 0 ? (
                <div className="text-xs text-slate-500 text-center py-8">
                  No physics bodies registered in active frame.
                </div>
              ) : (
                entities.map((e) => (
                  <div
                    key={e.id}
                    className="p-3 rounded-2xl bg-black/50 border border-white/10 flex items-center justify-between text-xs font-mono"
                  >
                    <div>
                      <div className="font-bold text-white">
                        {e.id} <span className="text-cyan-300">#{e.tag}</span>
                      </div>
                      <div className="text-[11px] text-slate-400">
                        pos ({Math.round(e.x)}, {Math.round(e.y)}) • size {e.w}x{e.h} • shape {e.body.shape}
                      </div>
                    </div>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/5 text-slate-300">
                      {e.body.isStatic ? 'STATIC' : `v(${Math.round(e.body.vx)},${Math.round(e.body.vy)})`}
                    </span>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'profiler' && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
              {[
                ['Graphics Backend', telemetry.backend.toUpperCase()],
                ['Frame Rate', `${telemetry.fps} FPS`],
                ['Frame Time', `${telemetry.frameTimeMs} ms`],
                ['Draw Calls', String(telemetry.drawCalls)],
                ['Instanced Quads', String(telemetry.quadCount)],
                ['Active Particles', String(telemetry.particleCount)],
                ['JS Heap Memory', `${telemetry.memoryMB} MB`],
                ['GPU Atlas Usage', `${atlasUsedPercent}%`],
                ['Input Mode', telemetry.inputMode.toUpperCase()],
              ].map(([label, val]) => (
                <div key={label} className="p-3 rounded-2xl bg-black/50 border border-white/10">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">{label}</div>
                  <div className="mt-1 text-base font-bold font-mono text-cyan-300">{val}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
