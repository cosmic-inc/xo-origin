/**
 * /core/runtime/InputCore.ts — Universal Input Core
 * Supports Multi-Touch Gestures, Optional Code-Configured Virtual Joystick & Buttons,
 * Keyboard, Gamepad API, and Android TV D-Pad Remote Keys.
 */

import type { EventBus } from './EventBus';

export type InputMode = 'touch' | 'tv' | 'keyboard' | 'gamepad';

export interface VirtualControlsConfig {
  enabled: boolean;
  showButtons: boolean;
  labelA?: string;
  labelB?: string;
}

export interface TouchJoystickVisual {
  active: boolean;
  originX: number;
  originY: number;
  currentX: number;
  currentY: number;
  x: number;
  y: number;
  aPressed: boolean;
  bPressed: boolean;
}

export class InputCore {
  private events?: EventBus;
  private keys = new Set<string>();
  private pointerDown = false;
  private pointerX = 0;
  private pointerY = 0;

  // Code-configurable optional virtual touch controls
  public virtualConfig: VirtualControlsConfig = {
    enabled: false,
    showButtons: true,
    labelA: 'A',
    labelB: 'B',
  };

  private joyTouchId: number | null = null;
  private aTouchId: number | null = null;
  private bTouchId: number | null = null;
  private readonly joyMaxRadius = 54;

  public touchVisual: TouchJoystickVisual = {
    active: false,
    originX: 0,
    originY: 0,
    currentX: 0,
    currentY: 0,
    x: 0,
    y: 0,
    aPressed: false,
    bPressed: false,
  };

  private activeMode: InputMode = 'keyboard';
  private moveX = 0;
  private moveY = 0;
  private actionA = false;
  private actionB = false;
  private prevA = false;
  private prevB = false;
  private target: HTMLElement | null = null;

  private boundKeyDown = (e: KeyboardEvent) => this.onKeyDown(e);
  private boundKeyUp = (e: KeyboardEvent) => this.onKeyUp(e);
  private boundTouchStart = (e: TouchEvent) => this.onTouchStart(e);
  private boundTouchMove = (e: TouchEvent) => this.onTouchMove(e);
  private boundTouchEnd = (e: TouchEvent) => this.onTouchEnd(e);
  private boundPointerDown = (e: PointerEvent) => this.onPointer(e, true);
  private boundPointerMove = (e: PointerEvent) => this.onPointer(e, undefined);
  private boundPointerUp = (e: PointerEvent) => this.onPointer(e, false);

  constructor(events?: EventBus) {
    this.events = events;
    if (typeof window !== 'undefined') {
      const isTV = /android tv|smart-tv|smarttv|tizen|webos|aft/i.test(navigator.userAgent);
      this.activeMode = isTV ? 'tv' : 'keyboard';
    }
  }

  public configureVirtualControls(cfg: Partial<VirtualControlsConfig>): void {
    this.virtualConfig = { ...this.virtualConfig, ...cfg };
  }

  public attach(element: HTMLElement): void {
    this.detach();
    this.target = element;
    if (typeof window !== 'undefined') {
      window.addEventListener('keydown', this.boundKeyDown);
      window.addEventListener('keyup', this.boundKeyUp);
    }
    element.addEventListener('touchstart', this.boundTouchStart, { passive: false });
    element.addEventListener('touchmove', this.boundTouchMove, { passive: false });
    element.addEventListener('touchend', this.boundTouchEnd, { passive: false });
    element.addEventListener('touchcancel', this.boundTouchEnd, { passive: false });
    element.addEventListener('pointerdown', this.boundPointerDown);
    element.addEventListener('pointermove', this.boundPointerMove);
    element.addEventListener('pointerup', this.boundPointerUp);
  }

  public detach(): void {
    if (typeof window !== 'undefined') {
      window.removeEventListener('keydown', this.boundKeyDown);
      window.removeEventListener('keyup', this.boundKeyUp);
    }
    if (this.target) {
      this.target.removeEventListener('touchstart', this.boundTouchStart);
      this.target.removeEventListener('touchmove', this.boundTouchMove);
      this.target.removeEventListener('touchend', this.boundTouchEnd);
      this.target.removeEventListener('touchcancel', this.boundTouchEnd);
      this.target.removeEventListener('pointerdown', this.boundPointerDown);
      this.target.removeEventListener('pointermove', this.boundPointerMove);
      this.target.removeEventListener('pointerup', this.boundPointerUp);
      this.target = null;
    }
    this.keys.clear();
  }

  private setMode(mode: InputMode): void {
    if (this.activeMode !== mode) {
      this.activeMode = mode;
      this.events?.emit('input:mode', { mode });
    }
  }

  public get mode(): InputMode {
    return this.activeMode;
  }

  public get shouldRenderTouchOverlay(): boolean {
    return this.virtualConfig.enabled && this.activeMode === 'touch';
  }

  private isTypingInEditor(): boolean {
    const el = document.activeElement;
    if (!el) return false;
    const tag = el.tagName.toLowerCase();
    return tag === 'input' || tag === 'textarea' || (el as HTMLElement).isContentEditable;
  }

  private onKeyDown(e: KeyboardEvent): void {
    if (this.isTypingInEditor()) return;
    const isTV =
      e.code.startsWith('Arrow') ||
      e.code === 'Enter' ||
      e.code === 'NumpadEnter' ||
      e.key === 'DPadCenter';
    if (e.code.startsWith('Arrow') || e.code === 'Space') {
      e.preventDefault();
    }
    this.keys.add(e.code);
    this.setMode(isTV ? 'tv' : 'keyboard');
  }

  private onKeyUp(e: KeyboardEvent): void {
    this.keys.delete(e.code);
  }

  private onPointer(e: PointerEvent, down?: boolean): void {
    if (!this.target) return;
    const rect = this.target.getBoundingClientRect();
    this.pointerX = e.clientX - rect.left;
    this.pointerY = e.clientY - rect.top;
    if (down !== undefined) this.pointerDown = down;
  }

  private onTouchStart(e: TouchEvent): void {
    if (!this.target) return;
    if (this.virtualConfig.enabled) e.preventDefault();
    this.setMode('touch');
    const rect = this.target.getBoundingClientRect();
    const ax = rect.width - 70;
    const ay = rect.height - 76;
    const bx = rect.width - 144;
    const by = rect.height - 48;

    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i]!;
      const lx = t.clientX - rect.left;
      const ly = t.clientY - rect.top;
      this.pointerX = lx;
      this.pointerY = ly;
      this.pointerDown = true;

      if (!this.virtualConfig.enabled) continue;

      if (lx < rect.width * 0.5 && this.joyTouchId === null) {
        this.joyTouchId = t.identifier;
        this.touchVisual.active = true;
        this.touchVisual.originX = lx;
        this.touchVisual.originY = ly;
        this.touchVisual.currentX = lx;
        this.touchVisual.currentY = ly;
        this.touchVisual.x = 0;
        this.touchVisual.y = 0;
      } else if (lx >= rect.width * 0.5 && this.virtualConfig.showButtons) {
        const distA = Math.hypot(lx - ax, ly - ay);
        const distB = Math.hypot(lx - bx, ly - by);
        if (distB < 50 && distB < distA && this.bTouchId === null) {
          this.bTouchId = t.identifier;
          this.touchVisual.bPressed = true;
        } else if (this.aTouchId === null) {
          this.aTouchId = t.identifier;
          this.touchVisual.aPressed = true;
        } else if (this.bTouchId === null) {
          this.bTouchId = t.identifier;
          this.touchVisual.bPressed = true;
        }
      }
    }
  }

  private onTouchMove(e: TouchEvent): void {
    if (!this.target) return;
    if (this.virtualConfig.enabled) e.preventDefault();
    const rect = this.target.getBoundingClientRect();

    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i]!;
      const lx = t.clientX - rect.left;
      const ly = t.clientY - rect.top;
      if (t.identifier === this.joyTouchId) {
        const dx = lx - this.touchVisual.originX;
        const dy = ly - this.touchVisual.originY;
        const dist = Math.hypot(dx, dy);
        const clamped = Math.min(dist, this.joyMaxRadius);
        const ang = Math.atan2(dy, dx);
        this.touchVisual.currentX = this.touchVisual.originX + Math.cos(ang) * clamped;
        this.touchVisual.currentY = this.touchVisual.originY + Math.sin(ang) * clamped;
        this.touchVisual.x = dist > 2 ? (Math.cos(ang) * clamped) / this.joyMaxRadius : 0;
        this.touchVisual.y = dist > 2 ? (Math.sin(ang) * clamped) / this.joyMaxRadius : 0;
      }
    }
  }

  private onTouchEnd(e: TouchEvent): void {
    if (this.virtualConfig.enabled) e.preventDefault();
    if (e.touches.length === 0) this.pointerDown = false;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i]!;
      if (t.identifier === this.joyTouchId) {
        this.joyTouchId = null;
        this.touchVisual.active = false;
        this.touchVisual.x = 0;
        this.touchVisual.y = 0;
      }
      if (t.identifier === this.aTouchId) {
        this.aTouchId = null;
        this.touchVisual.aPressed = false;
      }
      if (t.identifier === this.bTouchId) {
        this.bTouchId = null;
        this.touchVisual.bPressed = false;
      }
    }
  }

  public poll(): void {
    this.prevA = this.actionA;
    this.prevB = this.actionB;

    let mx =
      this.touchVisual.x +
      (this.keys.has('ArrowRight') || this.keys.has('KeyD') ? 1 : 0) -
      (this.keys.has('ArrowLeft') || this.keys.has('KeyA') ? 1 : 0);
    let my =
      this.touchVisual.y +
      (this.keys.has('ArrowDown') || this.keys.has('KeyS') ? 1 : 0) -
      (this.keys.has('ArrowUp') || this.keys.has('KeyW') ? 1 : 0);

    let a =
      this.touchVisual.aPressed ||
      this.keys.has('Space') ||
      this.keys.has('Enter') ||
      this.keys.has('KeyZ') ||
      this.keys.has('KeyJ');
    let b =
      this.touchVisual.bPressed ||
      this.keys.has('ShiftLeft') ||
      this.keys.has('ShiftRight') ||
      this.keys.has('KeyX') ||
      this.keys.has('KeyK') ||
      this.keys.has('KeyE');

    if (typeof navigator !== 'undefined' && typeof navigator.getGamepads === 'function') {
      const pads = navigator.getGamepads();
      for (const pad of pads) {
        if (!pad) continue;
        const gx = Math.abs(pad.axes[0] ?? 0) > 0.18 ? (pad.axes[0] ?? 0) : 0;
        const gy = Math.abs(pad.axes[1] ?? 0) > 0.18 ? (pad.axes[1] ?? 0) : 0;
        if (gx !== 0 || gy !== 0 || pad.buttons[0]?.pressed || pad.buttons[1]?.pressed) {
          this.setMode('gamepad');
        }
        mx += gx;
        my += gy;
        if (pad.buttons[0]?.pressed) a = true;
        if (pad.buttons[1]?.pressed || pad.buttons[2]?.pressed) b = true;
      }
    }

    const mag = Math.hypot(mx, my);
    if (mag > 1) {
      mx /= mag;
      my /= mag;
    }
    this.moveX = mx;
    this.moveY = my;
    this.actionA = a;
    this.actionB = b;
  }

  public getMoveX(): number {
    return this.moveX;
  }
  public getMoveY(): number {
    return this.moveY;
  }
  public isActionA(): boolean {
    return this.actionA;
  }
  public isActionB(): boolean {
    return this.actionB;
  }
  public justPressedA(): boolean {
    return this.actionA && !this.prevA;
  }
  public justPressedB(): boolean {
    return this.actionB && !this.prevB;
  }
  public getPointer(): { x: number; y: number; down: boolean } {
    return { x: this.pointerX, y: this.pointerY, down: this.pointerDown };
  }
}
