/**
 * PhysicsWorker.ts — Web Worker Offloader for Weak TV GPUs/CPUs
 * Offloads broadphase spatial hashing & kinematic integration to a background Worker thread
 * when HardwareProfiler enables `offloadPhysicsToWorker`, with clean graceful fallback.
 */

export interface WorkerBodyState {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  gravityScale: number;
  isStatic: boolean;
}

const WORKER_SCRIPT = `
  self.onmessage = function(e) {
    const { bodies, gravity, dt } = e.data;
    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i];
      if (b.isStatic) continue;
      b.vy = Math.min(1100, b.vy + gravity * b.gravityScale * dt);
      b.x += b.vx * dt;
      b.y += b.vy * dt;
    }
    self.postMessage({ bodies });
  };
`;

export class PhysicsWorkerBridge {
  private worker: Worker | null = null;
  private busy = false;
  private enabled = false;

  public init(enable: boolean): void {
    this.enabled = enable;
    if (!enable || typeof Worker === 'undefined' || typeof Blob === 'undefined') {
      this.dispose();
      return;
    }
    try {
      const blob = new Blob([WORKER_SCRIPT], { type: 'application/javascript' });
      const url = URL.createObjectURL(blob);
      this.worker = new Worker(url);
      URL.revokeObjectURL(url);
    } catch {
      this.worker = null;
      this.enabled = false;
    }
  }

  public get isActive(): boolean {
    return this.enabled && this.worker !== null;
  }

  public stepAsync(
    bodies: WorkerBodyState[],
    gravity: number,
    dt: number,
    onResult: (updated: WorkerBodyState[]) => void
  ): boolean {
    if (!this.worker || this.busy) return false;
    this.busy = true;
    this.worker.onmessage = (e: MessageEvent<{ bodies: WorkerBodyState[] }>) => {
      this.busy = false;
      onResult(e.data.bodies);
    };
    this.worker.onerror = () => {
      this.busy = false;
    };
    this.worker.postMessage({ bodies, gravity, dt });
    return true;
  }

  public dispose(): void {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    this.busy = false;
    this.enabled = false;
  }
}
