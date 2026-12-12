/**
 * /core/graphics/Camera2D.ts — Smooth Follow, Zoom, Trauma Screen Shake & Bounds
 */

export interface CameraBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export class Camera2D {
  public x = 0;
  public y = 0;
  public zoom = 1.0;
  public targetZoom = 1.0;
  public viewportWidth = 1280;
  public viewportHeight = 720;
  public followLerp = 8.0;
  public bounds: CameraBounds | null = null;

  private shakeTrauma = 0;
  private shakeMaxOffset = 20;
  private shakeX = 0;
  private shakeY = 0;
  private projMatrix = new Float32Array(16);

  public resize(width: number, height: number): void {
    this.viewportWidth = Math.max(1, width);
    this.viewportHeight = Math.max(1, height);
  }

  public shake(amount: number): void {
    this.shakeTrauma = Math.min(1.0, this.shakeTrauma + Math.max(0, amount));
  }

  public follow(targetX: number, targetY: number, dt: number): void {
    const t = 1 - Math.exp(-this.followLerp * dt);
    this.x += (targetX - this.x) * t;
    this.y += (targetY - this.y) * t;
    this.zoom += (this.targetZoom - this.zoom) * Math.min(1, dt * 6);

    if (this.bounds) {
      const hw = this.viewportWidth / (2 * this.zoom);
      const hh = this.viewportHeight / (2 * this.zoom);
      const minX = this.bounds.minX + hw;
      const maxX = this.bounds.maxX - hw;
      const minY = this.bounds.minY + hh;
      const maxY = this.bounds.maxY - hh;
      if (minX <= maxX) this.x = Math.max(minX, Math.min(maxX, this.x));
      if (minY <= maxY) this.y = Math.max(minY, Math.min(maxY, this.y));
    }

    if (this.shakeTrauma > 0.001) {
      const p = this.shakeTrauma * this.shakeTrauma;
      this.shakeX = (Math.random() * 2 - 1) * this.shakeMaxOffset * p;
      this.shakeY = (Math.random() * 2 - 1) * this.shakeMaxOffset * p;
      this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * 2.4);
    } else {
      this.shakeTrauma = 0;
      this.shakeX = 0;
      this.shakeY = 0;
    }
  }

  public get renderX(): number {
    return this.x + this.shakeX;
  }

  public get renderY(): number {
    return this.y + this.shakeY;
  }

  public getProjectionMatrix(): Float32Array {
    const hw = this.viewportWidth / (2 * this.zoom);
    const hh = this.viewportHeight / (2 * this.zoom);
    const left = this.renderX - hw;
    const right = this.renderX + hw;
    const top = this.renderY - hh;
    const bottom = this.renderY + hh;

    const m = this.projMatrix;
    m.fill(0);
    m[0] = 2 / (right - left);
    m[5] = 2 / (top - bottom);
    m[10] = -1;
    m[12] = -(right + left) / (right - left);
    m[13] = -(top + bottom) / (top - bottom);
    m[15] = 1;
    return m;
  }

  public worldToScreenUV(wx: number, wy: number): [number, number] {
    const hw = this.viewportWidth / (2 * this.zoom);
    const hh = this.viewportHeight / (2 * this.zoom);
    const u = (wx - (this.renderX - hw)) / (hw * 2);
    const vTopDown = (wy - (this.renderY - hh)) / (hh * 2);
    return [u, 1.0 - vTopDown];
  }
}
