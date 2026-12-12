/**
 * /core/runtime/Sandbox.ts — Watchdog & Error Boundary with Exact Line Diagnostics
 */

import type { EventBus, RuntimeLogEntry } from './EventBus';

export class Sandbox {
  private events: EventBus;
  private crashed = false;
  private lastError: RuntimeLogEntry | null = null;
  private readonly maxFrameTimeMs: number;
  private loopBudgetStart = 0;
  private iterationCount = 0;
  private readonly maxLoopIterations = 120_000;

  constructor(events: EventBus, maxFrameTimeMs = 200) {
    this.events = events;
    this.maxFrameTimeMs = maxFrameTimeMs;
  }

  public get isCrashed(): boolean {
    return this.crashed;
  }

  public get error(): RuntimeLogEntry | null {
    return this.lastError;
  }

  public reset(): void {
    this.crashed = false;
    this.lastError = null;
  }

  public guardLoop(): void {
    this.iterationCount++;
    if (this.iterationCount > this.maxLoopIterations) {
      throw new Error(`Watchdog halted infinite loop (> ${this.maxLoopIterations} iterations/frame).`);
    }
    if ((this.iterationCount & 1023) === 0) {
      if (performance.now() - this.loopBudgetStart > this.maxFrameTimeMs) {
        throw new Error(`Watchdog halted script (> ${this.maxFrameTimeMs}ms budget exceeded).`);
      }
    }
  }

  public runSafe(source: string, fn: () => void, lineOffset = 0): boolean {
    if (this.crashed) return false;

    const start = performance.now();
    this.loopBudgetStart = start;
    this.iterationCount = 0;

    try {
      fn();
      const elapsed = performance.now() - start;
      if (elapsed > this.maxFrameTimeMs) {
        this.trip(
          source,
          new Error(`Execution took ${elapsed.toFixed(1)}ms (> ${this.maxFrameTimeMs}ms watchdog limit).`),
          lineOffset
        );
        return false;
      }
      return true;
    } catch (err) {
      this.trip(source, err, lineOffset);
      return false;
    }
  }

  public reportExternalError(source: string, message: string, line?: number, column?: number): void {
    this.crashed = true;
    const entry: RuntimeLogEntry = {
      level: 'error',
      source,
      message,
      line,
      column,
      timestamp: Date.now(),
    };
    this.lastError = entry;
    this.events.emit('runtime:error', entry);
    this.events.emit('runtime:log', entry);
  }

  private trip(source: string, err: unknown, lineOffset: number): void {
    this.crashed = true;
    const errObj = err instanceof Error ? err : new Error(String(err));
    const stackMatch = errObj.stack?.match(/<anonymous>:(\d+):(\d+)/) ?? errObj.stack?.match(/:(\d+):(\d+)/);
    const rawLine = stackMatch?.[1] ? Number.parseInt(stackMatch[1], 10) : undefined;
    const column = stackMatch?.[2] ? Number.parseInt(stackMatch[2], 10) : undefined;
    const line = rawLine !== undefined ? Math.max(1, rawLine - lineOffset) : undefined;

    const entry: RuntimeLogEntry = {
      level: 'error',
      source,
      message: errObj.message || 'Unknown runtime error',
      line,
      column,
      timestamp: Date.now(),
    };

    this.lastError = entry;
    this.events.emit('runtime:error', entry);
    this.events.emit('runtime:log', entry);
  }
}
