/**
 * /core/runtime/EventBus.ts — Zero-Allocation Typed Pub/Sub Event Bus
 */

export type EventHandler<T = unknown> = (payload: T) => void;

export interface RuntimeLogEntry {
  level: 'info' | 'warn' | 'error';
  source: string;
  message: string;
  line?: number;
  column?: number;
  timestamp: number;
}

export interface RuntimeTelemetry {
  fps: number;
  frameTimeMs: number;
  drawCalls: number;
  quadCount: number;
  entityCount: number;
  particleCount: number;
  memoryMB: number;
  backend: 'webgpu' | 'webgl2' | 'headless';
  inputMode: 'touch' | 'tv' | 'keyboard' | 'gamepad';
}

export interface RuntimeEvents {
  'runtime:telemetry': RuntimeTelemetry;
  'runtime:log': RuntimeLogEntry;
  'runtime:error': RuntimeLogEntry;
  'runtime:state': { running: boolean; paused: boolean };
  'runtime:context-lost': { backend: string };
  'runtime:context-restored': { backend: string };
  'input:mode': { mode: 'touch' | 'tv' | 'keyboard' | 'gamepad' };
}

export class EventBus {
  private listeners = new Map<string, Set<EventHandler<unknown>>>();

  public on<K extends keyof RuntimeEvents>(
    event: K,
    handler: EventHandler<RuntimeEvents[K]>
  ): () => void;
  public on<T = unknown>(event: string, handler: EventHandler<T>): () => void;
  public on(event: string, handler: EventHandler<never>): () => void {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(handler as EventHandler<unknown>);
    return () => this.off(event, handler as EventHandler<unknown>);
  }

  public off(event: string, handler: EventHandler<unknown>): void {
    this.listeners.get(event)?.delete(handler);
  }

  public emit<K extends keyof RuntimeEvents>(event: K, payload: RuntimeEvents[K]): void;
  public emit(event: string, payload?: unknown): void;
  public emit(event: string, payload?: unknown): void {
    const set = this.listeners.get(event);
    if (!set || set.size === 0) return;
    for (const handler of set) {
      try {
        handler(payload);
      } catch (err) {
        console.error(`[EventBus] Listener error on "${event}":`, err);
      }
    }
  }

  public clear(): void {
    this.listeners.clear();
  }
}
