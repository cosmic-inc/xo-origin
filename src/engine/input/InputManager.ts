/**
 * InputManager.ts — Unified Keyboard + Multi-Touch Virtual Joystick + Gamepad + TV D-Pad
 * Automatically hides touch overlays when Android TV D-Pad / Keyboard / Gamepad is used.
 */

import type { EventBus } from '../core/EventBus';
import { TVRemoteAdapter } from './TVRemoteAdapter';
import { VirtualJoystick } from './VirtualJoystick';

export type InputMode = 'touch' | 'tv' | 'keyboard' | 'gamepad';
export type ActionName = 'A' | 'B';

export interface MoveVector {
  x: number;
  y: number;
  magnitude: number;
  angle: number;
}

export class InputManager {
  public readonly joystick = new VirtualJoystick();
  public readonly remote = new TVRemoteAdapter();

  private events?: EventBus;
  private activeMode: InputMode = 'keyboard';
  private showTouchOverlay = false;

  private prevActionA = false;
  private prevActionB = false;
  private currActionA = false;
  private currActionB = false;
  private cachedMove: MoveVector = { x: 0, y: 0, magnitude: 0, angle: 0 };

  constructor(events?: EventBus) {
    this.events = events;
    if (typeof window !== 'undefined') {
      const hasTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
      const isTV = /android tv|smart-tv|smarttv|tizen|webos|aft/i.test(navigator.userAgent);
      this.showTouchOverlay = hasTouch && !isTV;
      this.activeMode = isTV ? 'tv' : hasTouch ? 'touch' : 'keyboard';
    }
  }

  public attach(canvasContainer: HTMLElement): void {
    this.joystick.attach(canvasContainer, () => {
      this.setMode('touch');
    });
    this.remote.attach(
      (source) => this.setMode(source),
      () => this.events?.emit('input:back')
    );
  }

  public detach(): void {
    this.joystick.detach();
    this.remote.detach();
  }

  private setMode(mode: InputMode): void {
    const nextTouchOverlay = mode === 'touch';
    if (this.activeMode !== mode || this.showTouchOverlay !== nextTouchOverlay) {
      this.activeMode = mode;
      this.showTouchOverlay = nextTouchOverlay;
      this.events?.emit('input:mode', { mode });
    }
  }

  public get mode(): InputMode {
    return this.activeMode;
  }

  public get isTouchOverlayVisible(): boolean {
    return this.showTouchOverlay;
  }

  public update(): void {
    const remoteState = this.remote.poll();

    this.prevActionA = this.currActionA;
    this.prevActionB = this.currActionB;

    this.currActionA = this.joystick.actions.aPressed || remoteState.actionA;
    this.currActionB = this.joystick.actions.bPressed || remoteState.actionB;

    let x = this.joystick.joystick.x + remoteState.moveX;
    let y = this.joystick.joystick.y + remoteState.moveY;
    const mag = Math.min(1, Math.hypot(x, y));
    if (mag > 0.001 && Math.hypot(x, y) > 1) {
      const len = Math.hypot(x, y);
      x /= len;
      y /= len;
    }

    this.cachedMove.x = x;
    this.cachedMove.y = y;
    this.cachedMove.magnitude = mag;
    this.cachedMove.angle = Math.atan2(y, x);
  }

  public getMoveVector(): MoveVector {
    return this.cachedMove;
  }

  public isActionPressed(action: ActionName): boolean {
    return action === 'A' ? this.currActionA : this.currActionB;
  }

  public justPressed(action: ActionName): boolean {
    return action === 'A'
      ? this.currActionA && !this.prevActionA
      : this.currActionB && !this.prevActionB;
  }

  public justReleased(action: ActionName): boolean {
    return action === 'A'
      ? !this.currActionA && this.prevActionA
      : !this.currActionB && this.prevActionB;
  }
}
