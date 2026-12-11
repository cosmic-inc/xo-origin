/**
 * SpriteAnimator.ts — Grid Sprite-Sheet & Multi-Clip Frame Animator
 * Outputs UV sub-rectangles [u0, v0, u1, v1] for WebGL2 & Canvas2D Renderers.
 */

export interface AnimationClip {
  name: string;
  frames: number[];
  fps: number;
  loop?: boolean;
}

export class SpriteAnimator {
  public readonly cols: number;
  public readonly rows: number;
  private clips = new Map<string, AnimationClip>();
  private currentClip: AnimationClip | null = null;
  private frameCursor = 0;
  private timer = 0;
  private finished = false;

  constructor(cols = 1, rows = 1) {
    this.cols = Math.max(1, cols);
    this.rows = Math.max(1, rows);
  }

  public addClip(clip: AnimationClip): this {
    this.clips.set(clip.name, { loop: true, ...clip });
    if (!this.currentClip) {
      this.play(clip.name);
    }
    return this;
  }

  public play(name: string, restart = false): void {
    const clip = this.clips.get(name);
    if (!clip) return;
    if (!restart && this.currentClip?.name === name) return;
    this.currentClip = clip;
    this.frameCursor = 0;
    this.timer = 0;
    this.finished = false;
  }

  public get activeClipName(): string | null {
    return this.currentClip?.name ?? null;
  }

  public get isFinished(): boolean {
    return this.finished;
  }

  public update(dt: number): void {
    const clip = this.currentClip;
    if (!clip || clip.frames.length <= 1 || this.finished) return;

    const frameDuration = 1 / Math.max(1, clip.fps);
    this.timer += dt;

    while (this.timer >= frameDuration) {
      this.timer -= frameDuration;
      this.frameCursor++;
      if (this.frameCursor >= clip.frames.length) {
        if (clip.loop !== false) {
          this.frameCursor = 0;
        } else {
          this.frameCursor = clip.frames.length - 1;
          this.finished = true;
          break;
        }
      }
    }
  }

  public getCurrentFrameIndex(): number {
    if (!this.currentClip || this.currentClip.frames.length === 0) return 0;
    return this.currentClip.frames[this.frameCursor] ?? 0;
  }

  public getUVRect(): [number, number, number, number] {
    const idx = this.getCurrentFrameIndex();
    const col = idx % this.cols;
    const row = Math.floor(idx / this.cols);
    const u0 = col / this.cols;
    const v0 = row / this.rows;
    const u1 = (col + 1) / this.cols;
    const v1 = (row + 1) / this.rows;
    return [u0, v0, u1, v1];
  }
}
