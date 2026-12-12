/**
 * LiveViewport.tsx — Embedded Engine Canvas + Virtual Joystick Visual Overlay + Error Boundary
 */

import { useEffect, useRef, useState } from 'react';
import { XOAgentBridge } from '../../ai/XOAgentBridge';
import { createBlankCanvasDemo } from '../../demos/BlankCanvasDemo';
import { createMountainPlatformerDemo } from '../../demos/MountainPlatformerDemo';
import { createNeonWormsDemo } from '../../demos/NeonWormsDemo';
import { createSpaceShooterDemo } from '../../demos/SpaceShooterDemo';
import { Engine } from '../../engine/core/Engine';
import type { SandboxError } from '../../engine/core/Sandbox';
import type { ProjectTemplate } from '../../hub/AssetSchema';
import { ErrorOverlay } from './ErrorOverlay';

export interface EngineTelemetry {
  fps: number;
  frameTimeMs: number;
  drawCalls: number;
  entities: number;
  ramMB: number;
  backend: 'webgl2' | 'canvas2d';
  tierLabel: string;
  inputMode: string;
  score: number;
}

interface LiveViewportProps {
  template: ProjectTemplate;
  onEngineReady: (engine: Engine) => void;
  onTelemetry: (stats: EngineTelemetry) => void;
  onAskAIToFix: (error: SandboxError) => void;
}

export function LiveViewport({
  template,
  onEngineReady,
  onTelemetry,
  onAskAIToFix,
}: LiveViewportProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<Engine | null>(null);

  const [sandboxError, setSandboxError] = useState<SandboxError | null>(null);
  const [touchVisible, setTouchVisible] = useState(false);
  const [joyVisual, setJoyVisual] = useState({
    active: false,
    ox: 90,
    oy: 240,
    cx: 90,
    cy: 240,
    aPressed: false,
    bPressed: false,
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const engine = new Engine(canvas, container);
    engineRef.current = engine;
    const mcpBridge = new XOAgentBridge(engine);
    mcpBridge.mountGlobal();
    onEngineReady(engine);

    let score = 0;
    let inputMode: string = engine.input.mode;
    setTouchVisible(engine.input.isTouchOverlayVisible);

    const offFps = engine.events.on('engine:fps', (s) => {
      onTelemetry({
        ...s,
        backend: engine.renderer.backendName,
        tierLabel: engine.renderer.config.label,
        inputMode,
        score,
      });
    });

    const offScore = engine.events.on('scene:score', (ev) => {
      score = ev.score;
    });

    const offMode = engine.events.on('input:mode', (ev) => {
      inputMode = ev.mode;
      setTouchVisible(engine.input.isTouchOverlayVisible);
    });

    const offErr = engine.events.on('engine:error', (err) => {
      setSandboxError(err);
    });

    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect) {
        engine.resize(rect.width, rect.height);
      }
    });
    ro.observe(container);

    const mod =
      template === 'neon-worms'
        ? createNeonWormsDemo()
        : template === 'space-shooter'
          ? createSpaceShooterDemo()
          : template === 'blank-canvas'
            ? createBlankCanvasDemo()
            : createMountainPlatformerDemo();

    void engine.loadModule(mod).then(() => {
      engine.start();
    });

    let visualRaf = 0;
    const syncTouchVisual = () => {
      if (engine.input.isTouchOverlayVisible) {
        const j = engine.input.joystick.joystick;
        const a = engine.input.joystick.actions;
        setJoyVisual({
          active: j.active,
          ox: j.originX,
          oy: j.originY,
          cx: j.currentX,
          cy: j.currentY,
          aPressed: a.aPressed,
          bPressed: a.bPressed,
        });
      }
      visualRaf = requestAnimationFrame(syncTouchVisual);
    };
    visualRaf = requestAnimationFrame(syncTouchVisual);

    const unlockAudio = () => engine.audio.unlock();
    container.addEventListener('pointerdown', unlockAudio, { once: true });

    return () => {
      cancelAnimationFrame(visualRaf);
      ro.disconnect();
      offFps();
      offScore();
      offMode();
      offErr();
      container.removeEventListener('pointerdown', unlockAudio);
      mcpBridge.unmountGlobal();
      engine.destroy();
      engineRef.current = null;
    };
  }, [template]);

  const handleReset = () => {
    setSandboxError(null);
    void engineRef.current?.reset();
  };

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full overflow-hidden bg-black select-none touch-none"
    >
      <canvas
        ref={canvasRef}
        tabIndex={0}
        className="block w-full h-full outline-none"
      />

      {/* Multi-Touch Virtual Joystick & Action Buttons (Auto-Hidden on TV D-Pad) */}
      {touchVisible && !sandboxError && (
        <div className="pointer-events-none absolute inset-0 z-10">
          {joyVisual.active ? (
            <>
              <div
                style={{ left: joyVisual.ox - 56, top: joyVisual.oy - 56 }}
                className="absolute w-28 h-28 rounded-full border-2 border-cyan-400/50 bg-cyan-400/10 backdrop-blur-sm"
              />
              <div
                style={{ left: joyVisual.cx - 22, top: joyVisual.cy - 22 }}
                className="absolute w-11 h-11 rounded-full bg-gradient-to-br from-[#00F0FF] to-[#8A2BE2] shadow-[0_0_20px_rgba(0,240,255,0.65)]"
              />
            </>
          ) : (
            <div className="absolute left-7 bottom-24 w-24 h-24 rounded-full border border-white/15 bg-white/5 flex items-center justify-center text-[10px] text-slate-400 uppercase tracking-wider">
              Move
            </div>
          )}

          {/* Action B (Bomb/Attack) */}
          <div
            style={{ right: 132, bottom: 32 }}
            className={`absolute w-14 h-14 rounded-full border flex items-center justify-center font-bold text-sm transition ${
              joyVisual.bPressed
                ? 'bg-violet-500/80 border-violet-300 text-white scale-95 shadow-[0_0_22px_rgba(138,43,226,0.75)]'
                : 'bg-white/10 border-white/20 text-violet-200 backdrop-blur-md'
            }`}
          >
            B
          </div>

          {/* Action A (Jump/Boost) */}
          <div
            style={{ right: 50, bottom: 58 }}
            className={`absolute w-16 h-16 rounded-full border flex items-center justify-center font-bold text-base transition ${
              joyVisual.aPressed
                ? 'bg-cyan-400/85 border-cyan-200 text-black scale-95 shadow-[0_0_24px_rgba(0,240,255,0.85)]'
                : 'bg-cyan-400/15 border-cyan-400/40 text-cyan-200 backdrop-blur-md'
            }`}
          >
            A
          </div>
        </div>
      )}

      {sandboxError && (
        <ErrorOverlay
          error={sandboxError}
          onResetScene={handleReset}
          onAskAIToFix={(err) => {
            setSandboxError(null);
            onAskAIToFix(err);
            void engineRef.current?.reset();
          }}
        />
      )}
    </div>
  );
}
