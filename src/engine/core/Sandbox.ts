/**
 * Sandbox.ts — Anti-Crash Error Boundary & Infinite-Loop Watchdog
 * Guarantees user/AI-generated scripts NEVER crash the Studio UI.
 */

import type { EventBus } from './EventBus';

export interface SandboxError {
  source: string;
  message: string;
  stack?: string;
  line?: number;
  timestamp: number;
}

export class Sandbox {
  private events: EventBus;
  private crashed = false;
  private lastError: SandboxError | null = null;
  private readonly maxFrameTimeMs: number;
  private loopBudgetStart = 0;
  private iterationCount = 0;
  private readonly maxLoopIterations = 100_000;

  constructor(events: EventBus, maxFrameTimeMs = 200) {
    this.events = events;
    this.maxFrameTimeMs = maxFrameTimeMs;
  }

  public get isCrashed(): boolean {
    return this.crashed;
  }

  public get error(): SandboxError | null {
    return this.lastError;
  }

  public reset(): void {
    this.crashed = false;
    this.lastError = null;
  }

  /**
   * Call inside custom script loops (`while` / `for`) to prevent infinite-loop browser freezes.
   */
  public guardLoop(): void {
    this.iterationCount++;
    if (this.iterationCount > this.maxLoopIterations) {
      throw new Error(`Watchdog halted script: exceeded ${this.maxLoopIterations} loop iterations in a single frame.`);
    }
    if ((this.iterationCount & 1023) === 0) {
      if (performance.now() - this.loopBudgetStart > this.maxFrameTimeMs) {
        throw new Error(`Watchdog halted script: execution exceeded ${this.maxFrameTimeMs}ms budget (possible infinite loop).`);
      }
    }
  }

  public runSafe(source: string, fn: () => void): boolean {
    if (this.crashed) return false;

    const start = performance.now();
    this.loopBudgetStart = start;
    this.iterationCount = 0;

    try {
      fn();
      const elapsed = performance.now() - start;
      if (elapsed > this.maxFrameTimeMs) {
        this.trip(source, new Error(`Frame execution took ${elapsed.toFixed(1)}ms (> ${this.maxFrameTimeMs}ms watchdog limit). Simulation paused to protect UI.`));
        return false;
      }
      return true;
    } catch (err) {
      this.trip(source, err);
      return false;
    }
  }

  private trip(source: string, err: unknown): void {
    this.crashed = true;
    const errorObj = err instanceof Error ? err : new Error(String(err));
    const lineMatch = errorObj.stack?.match(/:(\d+):\d+/);
    const parsedLine = lineMatch?.[1] ? Number.parseInt(lineMatch[1], 10) : undefined;

    this.lastError = {
      source,
      message: errorObj.message || 'Unknown script execution error',
      stack: errorObj.stack,
      line: parsedLine,
      timestamp: Date.now(),
    };

    this.events.emit('engine:error', this.lastError);
  }
}
