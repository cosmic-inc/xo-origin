/**
 * EventBus.ts — Typed Pub/Sub Event System (Pure TypeScript, Zero React)
 */

export type EventHandler<T = unknown> = (payload: T) => void;

export interface EngineEvents {
  'engine:fps': { fps: number; frameTimeMs: number; drawCalls: number; entities: number; ramMB: number };
  'engine:error': { source: string; message: string; stack?: string; line?: number; timestamp: number };
  'engine:paused': { paused: boolean };
  'engine:reset': void;
  'input:mode': { mode: 'touch' | 'tv' | 'keyboard' | 'gamepad' };
  'input:back': void;
  'scene:score': { score: number; delta: number };
  'scene:message': { text: string; tone?: 'info' | 'warn' | 'success' };
  'collision': { aId: string; bId: string; aTag: string; bTag: string };
}

export class EventBus {
  private listeners = new Map<string, Set<EventHandler<unknown>>>();

  public on<K extends keyof EngineEvents>(event: K, handler: EventHandler<EngineEvents[K]>): () => void;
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

  public emit<K extends keyof EngineEvents>(
    event: K,
    ...args: EngineEvents[K] extends void ? [] : [EngineEvents[K]]
  ): void;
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
