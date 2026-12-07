/**
 * Camera2D.ts — Smooth Follow, Zoom, Screen Shake & World Bounds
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
  public followLerp = 7.5;
  public bounds: CameraBounds | null = null;

  private shakeTrauma = 0;
  private shakeMaxOffset = 22;
  private shakeOffsetX = 0;
  private shakeOffsetY = 0;
  private projectionMatrix = new Float32Array(16);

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
    this.zoom += (this.targetZoom - this.zoom) * Math.min(1, dt * 5);

    if (this.bounds) {
      const halfW = this.viewportWidth / (2 * this.zoom);
      const halfH = this.viewportHeight / (2 * this.zoom);
      const minX = this.bounds.minX + halfW;
      const maxX = this.bounds.maxX - halfW;
      const minY = this.bounds.minY + halfH;
      const maxY = this.bounds.maxY - halfH;
      if (minX <= maxX) this.x = Math.max(minX, Math.min(maxX, this.x));
      if (minY <= maxY) this.y = Math.max(minY, Math.min(maxY, this.y));
    }

    if (this.shakeTrauma > 0.001) {
      const shakePower = this.shakeTrauma * this.shakeTrauma;
      this.shakeOffsetX = (Math.random() * 2 - 1) * this.shakeMaxOffset * shakePower;
      this.shakeOffsetY = (Math.random() * 2 - 1) * this.shakeMaxOffset * shakePower;
      this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * 2.2);
    } else {
      this.shakeTrauma = 0;
      this.shakeOffsetX = 0;
      this.shakeOffsetY = 0;
    }
  }

  public get renderX(): number {
    return this.x + this.shakeOffsetX;
  }

  public get renderY(): number {
    return this.y + this.shakeOffsetY;
  }

  /**
   * Builds a 2D Orthographic Projection Matrix mapping world coordinates
   * with (0,0) top-left of screen after camera centering & zoom.
   */
  public getProjectionMatrix(): Float32Array {
    const halfW = this.viewportWidth / (2 * this.zoom);
    const halfH = this.viewportHeight / (2 * this.zoom);

    const left = this.renderX - halfW;
    const right = this.renderX + halfW;
    const top = this.renderY - halfH;
    const bottom = this.renderY + halfH;

    const m = this.projectionMatrix;
    m[0] = 2 / (right - left);
    m[1] = 0;
    m[2] = 0;
    m[3] = 0;

    m[4] = 0;
    m[5] = 2 / (top - bottom);
    m[6] = 0;
    m[7] = 0;

    m[8] = 0;
    m[9] = 0;
    m[10] = -1;
    m[11] = 0;

    m[12] = -(right + left) / (right - left);
    m[13] = -(top + bottom) / (top - bottom);
    m[14] = 0;
    m[15] = 1;

    return m;
  }

  /** Converts a world position into screen UV (0..1, bottom-up for WebGL FBO) */
  public worldToScreenUV(worldX: number, worldY: number): [number, number] {
    const halfW = this.viewportWidth / (2 * this.zoom);
    const halfH = this.viewportHeight / (2 * this.zoom);
    const u = (worldX - (this.renderX - halfW)) / (halfW * 2);
    const vTopDown = (worldY - (this.renderY - halfH)) / (halfH * 2);
    return [u, 1.0 - vTopDown];
  }

  public worldToScreen(worldX: number, worldY: number): [number, number] {
    const sx = (worldX - this.renderX) * this.zoom + this.viewportWidth * 0.5;
    const sy = (worldY - this.renderY) * this.zoom + this.viewportHeight * 0.5;
    return [sx, sy];
  }

  public screenToWorld(screenX: number, screenY: number): [number, number] {
    const wx = (screenX - this.viewportWidth * 0.5) / this.zoom + this.renderX;
    const wy = (screenY - this.viewportHeight * 0.5) / this.zoom + this.renderY;
    return [wx, wy];
  }
}
