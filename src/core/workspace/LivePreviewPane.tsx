/**
 * /core/workspace/LivePreviewPane.tsx — 50% Live Game Preview Panel
 * - WebGPU Primary + WebGL2 Fallback Canvas
 * - Live FPS, Frame Time (ms), Draw Calls, Quads & Memory HUD
 * - Play / Pause / Hot Reload buttons + Optional Code-Configured Virtual Touch Controls
 */

import { Pause, Play, RotateCcw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { RuntimeTelemetry } from '../runtime/EventBus';
import type { EngineRuntime } from '../runtime/EngineRuntime';

interface LivePreviewPaneProps {
  runtime: EngineRuntime | null;
  containerRef: React.RefObject<HTMLDivElement>;
  canvasRef: React.RefObject<HTMLCanvasElement>;
  telemetry: RuntimeTelemetry;
  paused: boolean;
  onTogglePause: () => void;
  onHotReload: () => void;
}

export function LivePreviewPane({
  runtime,
  containerRef,
  canvasRef,
  telemetry,
  paused,
  onTogglePause,
  onHotReload,
}: LivePreviewPaneProps) {
  const [touchOverlay, setTouchOverlay] = useState(false);
  const [joyState, setJoyState] = useState({
    active: false,
    ox: 0,
    oy: 0,
    cx: 0,
    cy: 0,
    a: false,
    b: false,
  });
  const rafRef = useRef<number>(0);

  useEffect(() => {
    const sync = () => {
      if (runtime) {
        const show = runtime.input.shouldRenderTouchOverlay;
        setTouchOverlay(show);
        if (show) {
          const tv = runtime.input.touchVisual;
          setJoyState({
            active: tv.active,
            ox: tv.originX,
            oy: tv.originY,
            cx: tv.currentX,
            cy: tv.currentY,
            a: tv.aPressed,
            b: tv.bPressed,
          });
        }
      }
      rafRef.current = requestAnimationFrame(sync);
    };
    rafRef.current = requestAnimationFrame(sync);
    return () => cancelAnimationFrame(rafRef.current);
  }, [runtime]);

  return (
    <div
      ref={containerRef}
      onPointerDown={() => runtime?.audio.unlock()}
      className="relative w-full h-full bg-black overflow-hidden select-none touch-none"
    >
      <canvas ref={canvasRef} tabIndex={0} className="block w-full h-full outline-none" />

      {/* Top-Left Live Profiler HUD */}
      <div className="pointer-events-none absolute top-2 left-2 z-10 flex flex-wrap items-center gap-1.5">
        <div className="xo-glass px-2.5 py-1 rounded-full text-[10px] font-mono text-slate-200 flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
          <span className="font-bold text-white">{telemetry.fps} FPS</span>
          <span className="text-white/25">|</span>
          <span>{telemetry.frameTimeMs}ms</span>
          <span className="text-white/25">|</span>
          <span>{telemetry.drawCalls} DC</span>
          <span className="text-white/25 hidden sm:inline">|</span>
          <span className="hidden sm:inline">{telemetry.quadCount} Q</span>
          <span className="text-white/25 hidden sm:inline">|</span>
          <span className="hidden sm:inline">{telemetry.memoryMB}MB</span>
          <span className="text-white/25">|</span>
          <span className="uppercase text-cyan-300 font-bold">{telemetry.backend}</span>
        </div>
      </div>

      {/* Top-Right Play / Pause / Hot Reload */}
      <div className="absolute top-2 right-2 z-10 flex items-center gap-1.5">
        <button
          type="button"
          title={paused ? 'Resume' : 'Pause'}
          onClick={onTogglePause}
          className="xo-focusable xo-glass p-2 rounded-full text-white hover:text-[#00F0FF] cursor-pointer"
        >
          {paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
        </button>
        <button
          type="button"
          title="Hot Reload"
          onClick={onHotReload}
          className="xo-focusable xo-glass p-2 rounded-full text-white hover:text-[#00F0FF] cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Optional Code-Configured Virtual Touch Controls (Auto-hidden on Keyboard/TV D-Pad) */}
      {touchOverlay && (
        <div className="pointer-events-none absolute inset-0 z-10">
          {joyState.active && (
            <>
              <div
                style={{ left: joyState.ox - 54, top: joyState.oy - 54 }}
                className="absolute w-[108px] h-[108px] rounded-full border-2 border-cyan-400/50 bg-cyan-400/10"
              />
              <div
                style={{ left: joyState.cx - 20, top: joyState.cy - 20 }}
                className="absolute w-10 h-10 rounded-full bg-gradient-to-br from-[#00F0FF] to-[#8A2BE2] shadow-[0_0_16px_rgba(0,240,255,0.65)]"
              />
            </>
          )}
          {runtime?.input.virtualConfig.showButtons && (
            <>
              <div
                style={{ right: 120, bottom: 20 }}
                className={`absolute w-12 h-12 rounded-full border flex items-center justify-center text-[10px] font-bold ${
                  joyState.b
                    ? 'bg-violet-500/80 border-violet-300 text-white'
                    : 'bg-white/10 border-white/20 text-violet-200'
                }`}
              >
                {runtime.input.virtualConfig.labelB ?? 'B'}
              </div>
              <div
                style={{ right: 44, bottom: 42 }}
                className={`absolute w-14 h-14 rounded-full border flex items-center justify-center text-xs font-bold ${
                  joyState.a
                    ? 'bg-cyan-400/85 border-cyan-200 text-black'
                    : 'bg-cyan-400/15 border-cyan-400/40 text-cyan-200'
                }`}
              >
                {runtime.input.virtualConfig.labelA ?? 'A'}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
