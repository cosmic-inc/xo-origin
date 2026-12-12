/**
 * /core/runtime/EngineRuntime.ts — Master 6-Core Orchestrator
 * Coordinates Graphics (WebGPU/WebGL2), Physics (Fixed Timestep), Code Assets (GPU Atlas),
 * Languages (HTML/JS, Rust+Wasm, C+++Wasm Zero-Copy ABI), Audio & Universal Input.
 */

import { AudioSynthBank } from '../assets/AudioSynthBank';
import type { CodeAsset } from '../assets/AssetTypes';
import { assetVault } from '../assets/AssetVault';
import { ProceduralBaker } from '../assets/ProceduralBaker';
import { Camera2D } from '../graphics/Camera2D';
import type { GraphicsDevice } from '../graphics/GraphicsDevice';
import { createGraphicsDevice } from '../graphics/GraphicsFactory';
import { ParticleGPU } from '../graphics/ParticleGPU';
import { TextureAtlasPacker } from '../graphics/TextureAtlasPacker';
import { JSSandboxRunner, type JSGameHooks } from '../languages/JSSandboxRunner';
import type { EngineLanguage } from '../languages/LanguageTypes';
import { SharedMemoryBridge } from '../languages/SharedMemoryBridge';
import { WasmRuntimeLoader, type WasmInstanceHandle } from '../languages/WasmRuntimeLoader';
import { PhysicsWorld } from '../physics/PhysicsWorld';
import { RigidBody2D, type PhysicsEntity, type RigidBodyOptions } from '../physics/RigidBody2D';
import { AudioCore } from './AudioCore';
import { EventBus } from './EventBus';
import { InputCore } from './InputCore';
import { Sandbox } from './Sandbox';

export interface SpriteDrawParams {
  rotation?: number;
  r?: number;
  g?: number;
  b?: number;
  a?: number;
  glow?: number;
  relief?: number;
}

export class EngineRuntime {
  public readonly canvas: HTMLCanvasElement;
  public readonly events = new EventBus();
  public readonly sandbox = new Sandbox(this.events, 200);
  public readonly atlas = new TextureAtlasPacker(2048);
  public readonly camera = new Camera2D();
  public readonly particles = new ParticleGPU(2500);
  public readonly physics = new PhysicsWorld();
  public readonly audio = new AudioCore();
  public readonly input = new InputCore(this.events);
  public graphics!: GraphicsDevice;

  private bodies: PhysicsEntity[] = [];
  private assets = new Map<string, CodeAsset>();
  private assetSlotIds: string[] = [];

  private activeLanguage: EngineLanguage = 'html-js';
  private jsHooks: JSGameHooks | null = null;
  private jsBridge = new SharedMemoryBridge();
  private wasmHandle: WasmInstanceHandle | null = null;

  private rafId: number | null = null;
  private running = false;
  private paused = false;
  private destroyed = false;
  private lastTime = 0;
  private accumulator = 0;
  private elapsedSec = 0;
  private frameCounter = 0;
  private fpsAccum = 0;
  private fpsFrames = 0;
  private lastFps = 60;
  private lastFrameMs = 16.6;

  private constructor(canvas: HTMLCanvasElement, container: HTMLElement, device: GraphicsDevice) {
    this.canvas = canvas;
    this.graphics = device;
    this.graphics.setCamera(this.camera);
    this.input.attach(container);
    this.resize(container.clientWidth || 800, container.clientHeight || 600);
    this.bakeAllAssets(assetVault.list());
  }

  public static async create(canvas: HTMLCanvasElement, container: HTMLElement): Promise<EngineRuntime> {
    let runtimeRef: EngineRuntime | null = null;
    const device = await createGraphicsDevice(
      canvas,
      () => {
        runtimeRef?.events.emit('runtime:context-lost', { backend: runtimeRef.graphics.backend });
      },
      () => {
        if (!runtimeRef) return;
        runtimeRef.bakeAllAssets(assetVault.list());
        runtimeRef.events.emit('runtime:context-restored', { backend: runtimeRef.graphics.backend });
      }
    );
    runtimeRef = new EngineRuntime(canvas, container, device);
    return runtimeRef;
  }

  public bakeAllAssets(list: CodeAsset[]): void {
    this.assets.clear();
    this.assetSlotIds = [];
    for (const asset of list) {
      this.assets.set(asset.id, asset);
      if (asset.kind !== 'synth-sfx') {
        this.assetSlotIds.push(asset.id);
        try {
          ProceduralBaker.bakeAndUpload(asset, this.atlas, this.graphics);
        } catch (err) {
          this.log('warn', 'AssetBaker', `Failed to bake "${asset.name}": ${String(err)}`);
        }
      }
    }
    this.graphics.uploadAtlasCanvas(this.atlas.canvas);
  }

  public log(level: 'info' | 'warn' | 'error', source: string, message: string, line?: number): void {
    this.events.emit('runtime:log', { level, source, message, line, timestamp: Date.now() });
  }

  public resize(width: number, height: number): void {
    const w = Math.max(2, Math.floor(width));
    const h = Math.max(2, Math.floor(height));
    this.graphics.resize(w, h, 2);
    this.camera.resize(w, h);
  }

  // --- Public Engine API exposed to Direct User Code ---
  public createBody(opts: RigidBodyOptions & { id?: string; tag?: string; x: number; y: number; w: number; h: number }): PhysicsEntity {
    const ent: PhysicsEntity = {
      id: opts.id ?? `body_${this.bodies.length + 1}`,
      tag: opts.tag ?? 'entity',
      x: opts.x,
      y: opts.y,
      prevX: opts.x,
      prevY: opts.y,
      w: opts.w,
      h: opts.h,
      rotation: 0,
      active: true,
      body: new RigidBody2D(opts),
    };
    this.bodies.push(ent);
    return ent;
  }

  public getEntities(): PhysicsEntity[] {
    return this.bodies;
  }

  public drawAsset(assetId: string, x: number, y: number, w: number, h: number, opts: SpriteDrawParams = {}): void {
    const region = this.atlas.get(assetId) ?? this.atlas.get('__white');
    this.graphics.submitQuad({
      x,
      y,
      w,
      h,
      rotation: opts.rotation ?? 0,
      uv: region?.uv,
      shapeType: 0,
      r: opts.r ?? 1,
      g: opts.g ?? 1,
      b: opts.b ?? 1,
      a: opts.a ?? 1,
      glow: opts.glow ?? 0,
      normalRelief: opts.relief ?? 0,
    });
  }

  public drawSDFCircle(cx: number, cy: number, radius: number, opts: SpriteDrawParams = {}): void {
    this.graphics.submitQuad({
      x: cx - radius,
      y: cy - radius,
      w: radius * 2,
      h: radius * 2,
      shapeType: 1,
      r: opts.r ?? 0,
      g: opts.g ?? 0.94,
      b: opts.b ?? 1,
      a: opts.a ?? 1,
      glow: opts.glow ?? 1.2,
      normalRelief: opts.relief ?? 0.3,
    });
  }

  public drawSDFBox(
    x: number,
    y: number,
    w: number,
    h: number,
    cornerRadius = 8,
    opts: SpriteDrawParams = {}
  ): void {
    this.graphics.submitQuad({
      x,
      y,
      w,
      h,
      rotation: opts.rotation ?? 0,
      cornerRadius,
      shapeType: 2,
      r: opts.r ?? 1,
      g: opts.g ?? 1,
      b: opts.b ?? 1,
      a: opts.a ?? 1,
      glow: opts.glow ?? 0,
      normalRelief: opts.relief ?? 0.5,
    });
  }

  public addLight(
    x: number,
    y: number,
    radius: number,
    intensity: number,
    rgb: [number, number, number] = [0, 0.94, 1],
    castShadows = false
  ): void {
    this.graphics.submitLight({
      x,
      y,
      radius,
      intensity,
      r: rgb[0],
      g: rgb[1],
      b: rgb[2],
      castShadows,
      worldSpace: true,
    });
  }

  public addShadowBox(x: number, y: number, w: number, h: number): void {
    this.graphics.submitShadowOccluder({ x, y, w, h });
  }

  public playAssetAudio(assetId: string): void {
    const asset = this.assets.get(assetId);
    if (asset && asset.kind === 'synth-sfx') {
      AudioSynthBank.playAsset(asset, this.audio);
    }
  }

  // --- Compile & Hot-Reload ---
  public async runCode(language: EngineLanguage, code: string): Promise<boolean> {
    this.stop();
    this.sandbox.reset();
    this.bodies = [];
    this.particles.clear();
    this.jsHooks = null;
    if (this.wasmHandle) {
      this.wasmHandle.destroy();
      this.wasmHandle = null;
    }
    this.camera.x = 0;
    this.camera.y = 0;
    this.camera.zoom = 1;
    this.camera.targetZoom = 1;
    this.activeLanguage = language;
    this.elapsedSec = 0;
    this.frameCounter = 0;
    this.accumulator = 0;

    // Re-bake code assets cleanly before launch
    this.bakeAllAssets(assetVault.list());

    if (language === 'html-js') {
      const hooks = JSSandboxRunner.compile(code, this.sandbox);
      if (!hooks) return false;
      this.jsHooks = hooks;
      const initOk = this.sandbox.runSafe('onInit', () => {
        this.jsHooks?.onInit?.(this);
      });
      if (!initOk) return false;
      this.log('info', 'Runtime', `HTML/JS kernel started on ${this.graphics.backend.toUpperCase()}.`);
    } else {
      const handle = await WasmRuntimeLoader.instantiate(language, code, this.sandbox);
      if (!handle) return false;
      this.wasmHandle = handle;
      this.log(
        'info',
        language === 'rust-wasm' ? 'rustc wasm32' : 'clang++ wasm32',
        `Wasm module instantiated (Zero-Copy SharedMemory ABI) on ${this.graphics.backend.toUpperCase()}.`
      );
    }

    this.start();
    return true;
  }

  public start(): void {
    if (this.destroyed || this.running) return;
    this.running = true;
    this.paused = false;
    this.lastTime = performance.now();
    this.events.emit('runtime:state', { running: true, paused: false });
    this.rafId = requestAnimationFrame(this.loop);
  }

  public stop(): void {
    this.running = false;
    this.paused = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.events.emit('runtime:state', { running: false, paused: false });
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    this.events.emit('runtime:state', { running: this.running, paused });
  }

  public isPaused(): boolean {
    return this.paused;
  }

  private loop = (now: number): void => {
    if (!this.running || this.destroyed) return;
    this.rafId = requestAnimationFrame(this.loop);

    const frameStart = performance.now();
    const rawDt = Math.max(0, (now - this.lastTime) / 1000);
    this.lastTime = now;

    const fixedDt = this.physics.fixedDt;

    if (!this.paused && !this.sandbox.isCrashed) {
      this.accumulator += Math.min(rawDt, 0.05);
      let subSteps = 0;
      while (this.accumulator >= fixedDt && subSteps < 4) {
        this.sandbox.runSafe('fixedUpdate', () => {
          this.stepSimulation(fixedDt);
        });
        this.accumulator -= fixedDt;
        subSteps++;
      }
    }

    if (!this.sandbox.isCrashed) {
      this.sandbox.runSafe('render', () => {
        this.renderFrame();
      });
    }

    this.lastFrameMs = performance.now() - frameStart;
    this.fpsAccum += rawDt;
    this.fpsFrames++;
    if (this.fpsAccum >= 0.5) {
      this.lastFps = Math.round(this.fpsFrames / this.fpsAccum);
      this.fpsAccum = 0;
      this.fpsFrames = 0;
      const gStats = this.graphics.getStats();
      const perfMem = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
      const memoryMB = perfMem ? Math.round(perfMem.usedJSHeapSize / (1024 * 1024)) : 42;

      this.events.emit('runtime:telemetry', {
        fps: this.lastFps,
        frameTimeMs: Number(this.lastFrameMs.toFixed(1)),
        drawCalls: gStats.drawCalls,
        quadCount: gStats.quadCount,
        entityCount: this.bodies.length,
        particleCount: this.particles.count,
        memoryMB,
        backend: this.graphics.backend,
        inputMode: this.input.mode,
      });
    }
  };

  private stepSimulation(dt: number): void {
    this.elapsedSec += dt;
    this.frameCounter++;
    this.input.poll();

    if (this.activeLanguage === 'html-js') {
      this.jsHooks?.onUpdate?.(this, dt);
      this.physics.step(this.bodies, dt);
    } else if (this.wasmHandle) {
      this.wasmHandle.bridge.writeInputState(
        this.input.getMoveX(),
        this.input.getMoveY(),
        this.input.isActionA(),
        this.input.isActionB(),
        this.input.justPressedA(),
        this.input.justPressedB(),
        this.camera.viewportWidth,
        this.camera.viewportHeight,
        this.elapsedSec,
        this.frameCounter
      );
      this.wasmHandle.step(dt, this.elapsedSec, this.frameCounter);
    }

    this.particles.update(dt);
  }

  private renderFrame(): void {
    const alpha = this.paused ? 1 : this.accumulator / this.physics.fixedDt;
    this.graphics.beginCommandPass(0.02, 0.03, 0.06);

    if (this.activeLanguage === 'html-js') {
      this.jsHooks?.onRender?.(this, alpha);
      this.jsBridge.flush(this.graphics, this.atlas, this.camera, this.particles, this.audio, this.assetSlotIds);
      this.jsBridge.resetCommands();
    } else if (this.wasmHandle) {
      this.wasmHandle.bridge.flush(
        this.graphics,
        this.atlas,
        this.camera,
        this.particles,
        this.audio,
        this.assetSlotIds
      );
    }

    this.particles.render(this.graphics);
    this.graphics.endCommandPass();
  }

  public destroy(): void {
    this.destroyed = true;
    this.stop();
    if (this.wasmHandle) {
      this.wasmHandle.destroy();
      this.wasmHandle = null;
    }
    this.input.detach();
    this.audio.destroy();
    this.graphics.destroy();
    this.events.clear();
  }
}
