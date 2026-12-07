/**
 * TVRemoteAdapter.ts — Android TV D-Pad, Keyboard & Standard Gamepad API Adapter
 * Maps ArrowKeys / WASD / Gamepad Left Stick to normalized movement vector,
 * Enter / Space / DPadCenter -> Action A, Shift / X / B -> Action B, Backspace / Escape -> Back.
 */

export interface TVRemoteState {
  moveX: number;
  moveY: number;
  actionA: boolean;
  actionB: boolean;
  backPressed: boolean;
  isDPadUsed: boolean;
  isGamepadUsed: boolean;
}

export class TVRemoteAdapter {
  private keys = new Set<string>();
  private lastSource: 'tv' | 'keyboard' | 'gamepad' | null = null;
  private onActivity?: (source: 'tv' | 'keyboard' | 'gamepad') => void;
  private onBack?: () => void;

  private boundKeyDown = (e: KeyboardEvent) => this.handleKeyDown(e);
  private boundKeyUp = (e: KeyboardEvent) => this.handleKeyUp(e);

  public attach(
    onActivity?: (source: 'tv' | 'keyboard' | 'gamepad') => void,
    onBack?: () => void
  ): void {
    this.detach();
    this.onActivity = onActivity;
    this.onBack = onBack;
    window.addEventListener('keydown', this.boundKeyDown);
    window.addEventListener('keyup', this.boundKeyUp);
  }

  public detach(): void {
    window.removeEventListener('keydown', this.boundKeyDown);
    window.removeEventListener('keyup', this.boundKeyUp);
    this.keys.clear();
  }

  private isInputElementFocused(): boolean {
    const active = document.activeElement;
    if (!active) return false;
    const tag = active.tagName.toLowerCase();
    return tag === 'input' || tag === 'textarea' || (active as HTMLElement).isContentEditable;
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (this.isInputElementFocused()) return;

    const code = e.code;
    const key = e.key;
    const isTVDPad =
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'Enter' ||
      code === 'NumpadEnter' ||
      key === 'DPadCenter' ||
      key === 'Select' ||
      key === 'MediaPlayPause';

    if (
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'Space'
    ) {
      e.preventDefault();
    }

    if (code === 'Escape' || code === 'Backspace' || key === 'GoBack') {
      this.onBack?.();
    }

    this.keys.add(code);
    this.keys.add(key);

    const src = isTVDPad ? 'tv' : 'keyboard';
    this.lastSource = src;
    this.onActivity?.(src);
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.keys.delete(e.code);
    this.keys.delete(e.key);
  }

  public poll(): TVRemoteState {
    let moveX = 0;
    let moveY = 0;

    if (this.keys.has('ArrowLeft') || this.keys.has('KeyA')) moveX -= 1;
    if (this.keys.has('ArrowRight') || this.keys.has('KeyD')) moveX += 1;
    if (this.keys.has('ArrowUp') || this.keys.has('KeyW')) moveY -= 1;
    if (this.keys.has('ArrowDown') || this.keys.has('KeyS')) moveY += 1;

    let actionA =
      this.keys.has('Space') ||
      this.keys.has('Enter') ||
      this.keys.has('NumpadEnter') ||
      this.keys.has('DPadCenter') ||
      this.keys.has('KeyZ') ||
      this.keys.has('KeyJ');

    let actionB =
      this.keys.has('ShiftLeft') ||
      this.keys.has('ShiftRight') ||
      this.keys.has('KeyX') ||
      this.keys.has('KeyK') ||
      this.keys.has('KeyE');

    const backPressed = this.keys.has('Escape') || this.keys.has('Backspace');

    let isGamepadUsed = false;
    if (typeof navigator !== 'undefined' && typeof navigator.getGamepads === 'function') {
      const pads = navigator.getGamepads();
      for (const pad of pads) {
        if (!pad) continue;
        const gx = Math.abs(pad.axes[0] ?? 0) > 0.18 ? (pad.axes[0] ?? 0) : 0;
        const gy = Math.abs(pad.axes[1] ?? 0) > 0.18 ? (pad.axes[1] ?? 0) : 0;
        const dpadX = (pad.buttons[15]?.pressed ? 1 : 0) - (pad.buttons[14]?.pressed ? 1 : 0);
        const dpadY = (pad.buttons[13]?.pressed ? 1 : 0) - (pad.buttons[12]?.pressed ? 1 : 0);

        if (gx !== 0 || gy !== 0 || dpadX !== 0 || dpadY !== 0 || pad.buttons[0]?.pressed || pad.buttons[1]?.pressed) {
          isGamepadUsed = true;
          this.onActivity?.('gamepad');
        }

        moveX += gx || dpadX;
        moveY += gy || dpadY;
        if (pad.buttons[0]?.pressed) actionA = true;
        if (pad.buttons[1]?.pressed || pad.buttons[2]?.pressed) actionB = true;
      }
    }

    const mag = Math.hypot(moveX, moveY);
    if (mag > 1) {
      moveX /= mag;
      moveY /= mag;
    }

    return {
      moveX,
      moveY,
      actionA,
      actionB,
      backPressed,
      isDPadUsed: this.lastSource === 'tv',
      isGamepadUsed,
    };
  }
}
