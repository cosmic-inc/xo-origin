/**
 * /core/workspace/LivePreviewPane.tsx — Live Game Preview Panel
 * - Supports BOTH WebGPU/WebGL2 Engine Canvas AND Full HTML5 <iframe srcdoc> mode
 * - Strict `touch-action: none` & `overscroll-behavior: none` so mobile steering never scrolls page
 * - Fullscreen toggle button for 100% full-screen touch/gamepad testing
 * - Ultra-compact collapsible telemetry pill so in-game HUD stays unobstructed
 */

import { Maximize2, Minimize2, Pause, Play, RotateCcw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { EngineRuntime } from '../runtime/EngineRuntime';
import type { RuntimeTelemetry } from '../runtime/EventBus';

interface LivePreviewPaneProps {
  runtime: EngineRuntime | null;
  containerRef: React.RefObject<HTMLDivElement>;
  canvasRef: React.RefObject<HTMLCanvasElement>;
  iframeSrcDoc: string | null;
  iframeRunId: number;
  telemetry: RuntimeTelemetry;
  paused: boolean;
  fullscreen: boolean;
  onToggleFullscreen: () => void;
  onTogglePause: () => void;
  onHotReload: () => void;
}

export function LivePreviewPane({
  runtime,
  containerRef,
  canvasRef,
  iframeSrcDoc,
  iframeRunId,
  telemetry,
  paused,
  fullscreen,
  onToggleFullscreen,
  onTogglePause,
  onHotReload,
}: LivePreviewPaneProps) {
  const [hudExpanded, setHudExpanded] = useState(false);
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
    if (iframeSrcDoc !== null) {
      setTouchOverlay(false);
      return;
    }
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
  }, [runtime, iframeSrcDoc]);

  const backendBadge = iframeSrcDoc !== null ? 'HTML5' : telemetry.backend.toUpperCase();

  return (
    <div
      ref={containerRef}
      onPointerDown={() => runtime?.audio.unlock()}
      className={`${
        fullscreen ? 'fixed inset-0 z-50 w-screen h-screen' : 'relative w-full h-full'
      } bg-black overflow-hidden select-none touch-none overscroll-none`}
      style={{ touchAction: 'none', overscrollBehavior: 'none' }}
    >
      {/* Mode A: Complete HTML5 Document Sandbox Iframe */}
      {iframeSrcDoc !== null && (
        <iframe
          key={iframeRunId}
          title="XO Origin HTML5 Game Preview"
          srcDoc={iframeSrcDoc}
          sandbox="allow-scripts allow-pointer-lock allow-modals"
          allow="autoplay; fullscreen; gamepad"
          className="block w-full h-full border-0 bg-black touch-none"
        />
      )}

      {/* Mode B: Native 6-Core WebGPU / WebGL2 Canvas (kept mounted to preserve GPU context) */}
      <canvas
        ref={canvasRef}
        tabIndex={0}
        className={
          iframeSrcDoc !== null
            ? 'hidden'
            : 'block w-full h-full outline-none touch-none'
        }
        style={{ touchAction: 'none' }}
      />

      {/* Top-Left Ultra-Compact Collapsible Telemetry Pill */}
      <button
        type="button"
        onClick={() => setHudExpanded((v) => !v)}
        title="Toggle Telemetry Details"
        className="xo-focusable absolute top-2 left-2 z-20 xo-glass px-2.5 py-1 rounded-full text-[10px] font-mono text-slate-200 flex items-center gap-1.5 cursor-pointer"
      >
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shadow-[0_0_6px_#34d399]" />
        <span className="font-bold text-white">{telemetry.fps} FPS</span>
        {hudExpanded && (
          <>
            <span className="text-white/25">|</span>
            <span>{telemetry.frameTimeMs}ms</span>
            {iframeSrcDoc === null && (
              <>
                <span className="text-white/25">|</span>
                <span>{telemetry.drawCalls} DC</span>
                <span className="text-white/25">|</span>
                <span>{telemetry.quadCount} Q</span>
                <span className="text-white/25">|</span>
                <span>{telemetry.memoryMB}MB</span>
              </>
            )}
          </>
        )}
        <span className="text-cyan-300 font-bold">{backendBadge}</span>
      </button>

      {/* Top-Right Pause / Hot Reload / Fullscreen */}
      <div className="absolute top-2 right-2 z-20 flex items-center gap-1.5">
        {iframeSrcDoc === null && (
          <button
            type="button"
            title={paused ? 'Resume' : 'Pause'}
            onClick={onTogglePause}
            className="xo-focusable xo-glass p-2 rounded-full text-white hover:text-[#00F0FF] cursor-pointer"
          >
            {paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
          </button>
        )}
        <button
          type="button"
          title="Hot Reload"
          onClick={onHotReload}
          className="xo-focusable xo-glass p-2 rounded-full text-white hover:text-[#00F0FF] cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          title={fullscreen ? 'Exit Fullscreen' : 'Fullscreen Preview'}
          onClick={onToggleFullscreen}
          className={`xo-focusable xo-glass px-2.5 py-2 rounded-full flex items-center gap-1 text-[11px] font-bold cursor-pointer ${
            fullscreen ? 'border-cyan-400/60 text-cyan-300' : 'text-white hover:text-[#00F0FF]'
          }`}
        >
          {fullscreen ? (
            <>
              <Minimize2 className="w-3.5 h-3.5" />
              <span>Exit</span>
            </>
          ) : (
            <Maximize2 className="w-3.5 h-3.5" />
          )}
        </button>
      </div>

      {/* Optional Code-Configured Virtual Touch Controls (Canvas Mode Only) */}
      {touchOverlay && iframeSrcDoc === null && (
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
