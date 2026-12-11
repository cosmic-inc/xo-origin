/**
 * Engine.ts — Main Game Loop (Fixed Timestep 60Hz + Render Interpolation)
 * 100% Pure TypeScript (ZERO React dependencies) so exported games run standalone.
 */

import { AddonLoader } from '../addons/AddonLoader';
import { AudioEngine } from '../audio/AudioEngine';
import { ProceduralSFX } from '../audio/ProceduralSFX';
import { Camera2D } from '../graphics/Camera2D';
import { Canvas2DFallback } from '../graphics/Canvas2DFallback';
import { ParallaxSystem } from '../graphics/ParallaxSystem';
import { ParticleSystem } from '../graphics/ParticleSystem';
import type { Renderer } from '../graphics/Renderer';
import { WebGL2Renderer } from '../graphics/WebGL2Renderer';
import { InputManager } from '../input/InputManager';
import { PhysicsWorkerBridge } from '../physics/PhysicsWorker';
import { PhysicsWorld } from '../physics/PhysicsWorld';
import { EventBus } from './EventBus';
import { Sandbox } from './Sandbox';
import { Scene } from './Scene';

export interface GameModule {
  id: string;
  name: string;
  onInit(engine: Engine): void | Promise<void>;
  onUpdate?(engine: Engine, dt: number): void;
  onRender?(engine: Engine, alpha: number): void;
  onDestroy?(engine: Engine): void;
}

export class Engine {
  public readonly FIXED_DT = 1 / 60;
  public readonly MAX_DT = 0.05;

  public readonly canvas: HTMLCanvasElement;
  public readonly events = new EventBus();
  public readonly sandbox = new Sandbox(this.events, 200);
  public readonly renderer: Renderer;
  public readonly camera = new Camera2D();
  public readonly scene = new Scene();
  public readonly parallax = new ParallaxSystem();
  public readonly particles: ParticleSystem;
  public readonly physics = new PhysicsWorld(this.events);
  public readonly physicsWorker = new PhysicsWorkerBridge();
  public readonly input = new InputManager(this.events);
  public readonly audio = new AudioEngine();
  public readonly sfx = new ProceduralSFX(this.audio);
  public readonly addons = new AddonLoader();

  private rafId: number | null = null;
  private running = false;
  private paused = false;
  private lastTime = 0;
  private accumulator = 0;
  private fpsAccum = 0;
  private fpsFrames = 0;
  private currentFPS = 60;
  private lastFrameTimeMs = 16.6;
  private activeModule: GameModule | null = null;

  constructor(canvas: HTMLCanvasElement, containerElement?: HTMLElement) {
    this.canvas = canvas;

    let renderer: Renderer;
    try {
      renderer = new WebGL2Renderer(canvas);
    } catch {
      renderer = new Canvas2DFallback(canvas);
    }
    this.renderer = renderer;
    this.particles = new ParticleSystem(renderer.config.maxParticles);
    this.physicsWorker.init(renderer.config.offloadPhysicsToWorker);

    this.camera.resize(canvas.clientWidth || 1280, canvas.clientHeight || 720);
    this.input.attach(containerElement ?? canvas);
  }

  public resize(width: number, height: number): void {
    const w = Math.max(2, Math.floor(width));
    const h = Math.max(2, Math.floor(height));
    this.renderer.resize(w, h);
    this.camera.resize(w, h);
  }

  public async loadModule(module: GameModule): Promise<void> {
    if (this.activeModule?.onDestroy) {
      this.sandbox.runSafe(`${this.activeModule.id}:onDestroy`, () => {
        this.activeModule?.onDestroy?.(this);
      });
    }

    this.sandbox.reset();
    this.scene.clear();
    this.particles.clear();
    this.camera.x = 0;
    this.camera.y = 0;
    this.camera.zoom = 1;
    this.camera.targetZoom = 1;
    this.camera.bounds = null;
    this.activeModule = module;

    try {
      await module.onInit(this);
    } catch (err) {
      this.sandbox.runSafe(`${module.id}:onInit`, () => {
        throw err;
      });
    }
  }

  public async reset(): Promise<void> {
    if (!this.activeModule) return;
    this.paused = false;
    this.events.emit('engine:paused', { paused: false });
    this.events.emit('engine:reset');
    await this.loadModule(this.activeModule);
  }

  public start(): void {
    if (this.running) return;
    this.running = true;
    this.lastTime = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  public stop(): void {
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    this.events.emit('engine:paused', { paused });
  }

  public isPaused(): boolean {
    return this.paused;
  }

  public getFPS(): number {
    return this.currentFPS;
  }

  private loop = (now: number): void => {
    if (!this.running) return;
    this.rafId = requestAnimationFrame(this.loop);

    const frameStart = performance.now();
    const rawDelta = Math.max(0, (now - this.lastTime) / 1000);
    this.lastTime = now;

    if (!this.paused && !this.sandbox.isCrashed) {
      this.accumulator += Math.min(rawDelta, this.MAX_DT);
      let subSteps = 0;
      while (this.accumulator >= this.FIXED_DT && subSteps < 4) {
        this.sandbox.runSafe('Engine:fixedUpdate', () => {
          this.fixedUpdate(this.FIXED_DT);
        });
        this.accumulator -= this.FIXED_DT;
        subSteps++;
      }
    }

    const alpha = this.paused ? 1 : this.accumulator / this.FIXED_DT;
    if (!this.sandbox.isCrashed) {
      this.sandbox.runSafe('Engine:render', () => {
        this.render(alpha);
      });
    }

    this.lastFrameTimeMs = performance.now() - frameStart;
    this.fpsAccum += rawDelta;
    this.fpsFrames++;
    if (this.fpsAccum >= 0.5) {
      this.currentFPS = Math.round(this.fpsFrames / this.fpsAccum);
      this.fpsAccum = 0;
      this.fpsFrames = 0;

      const perfMem = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
      const ramMB = perfMem
        ? Math.round(perfMem.usedJSHeapSize / (1024 * 1024))
        : Math.round(this.renderer.config.estimatedRamMB * 0.04);

      this.events.emit('engine:fps', {
        fps: this.currentFPS,
        frameTimeMs: Number(this.lastFrameTimeMs.toFixed(1)),
        drawCalls: this.renderer.getDrawCallCount(),
        entities: this.scene.getAll().length,
        ramMB,
      });
    }
  };

  private fixedUpdate(dt: number): void {
    this.input.update();
    this.activeModule?.onUpdate?.(this, dt);
    this.scene.update(dt);
    const entities = this.scene.getAll();
    if (this.physicsWorker.isActive && entities.length > 24) {
      const snapshot = entities
        .filter((e) => e.active && e.body && !e.body.isStatic)
        .map((e) => ({
          id: e.id,
          x: e.x,
          y: e.y,
          vx: e.body!.vx,
          vy: e.body!.vy,
          w: e.width,
          h: e.height,
          gravityScale: e.body!.gravityScale,
          isStatic: false,
        }));
      this.physicsWorker.stepAsync(snapshot, this.physics.gravity, dt, () => {});
    }
    this.physics.step(entities, dt);
    this.particles.update(dt);
  }

  private render(alpha: number): void {
    this.scene.render(this.renderer, this.camera, this.parallax, this.particles, alpha);
    this.activeModule?.onRender?.(this, alpha);
  }

  public destroy(): void {
    this.stop();
    if (this.activeModule?.onDestroy) {
      this.sandbox.runSafe('Engine:onDestroy', () => {
        this.activeModule?.onDestroy?.(this);
      });
    }
    this.input.detach();
    this.physicsWorker.dispose();
    this.renderer.destroy();
    this.events.clear();
  }
}
