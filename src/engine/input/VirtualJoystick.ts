/**
 * VirtualJoystick.ts — Rock-Solid Multi-Touch Virtual Joystick & Action Buttons
 * - Strictly tracks `touch.identifier` so pressing Jump/Attack on the right half
 *   NEVER steals or sticks the left-half movement joystick.
 * - Left half: Dynamic Floating Joystick (appears where thumb touches).
 * - Right half: Action A (Jump / Boost) & Action B (Attack / Bomb).
 */

export interface JoystickState {
  active: boolean;
  touchId: number | null;
  originX: number;
  originY: number;
  currentX: number;
  currentY: number;
  x: number; // -1..1
  y: number; // -1..1
  magnitude: number; // 0..1
  angle: number;
}

export interface ActionButtonState {
  aPressed: boolean;
  bPressed: boolean;
  aTouchId: number | null;
  bTouchId: number | null;
}

export class VirtualJoystick {
  public readonly maxRadius = 56;
  public joystick: JoystickState = {
    active: false,
    touchId: null,
    originX: 0,
    originY: 0,
    currentX: 0,
    currentY: 0,
    x: 0,
    y: 0,
    magnitude: 0,
    angle: 0,
  };

  public actions: ActionButtonState = {
    aPressed: false,
    bPressed: false,
    aTouchId: null,
    bTouchId: null,
  };

  private target: HTMLElement | null = null;
  private onTouchActivity?: () => void;

  private boundStart = (e: TouchEvent) => this.handleTouchStart(e);
  private boundMove = (e: TouchEvent) => this.handleTouchMove(e);
  private boundEnd = (e: TouchEvent) => this.handleTouchEnd(e);

  public attach(element: HTMLElement, onTouchActivity?: () => void): void {
    this.detach();
    this.target = element;
    this.onTouchActivity = onTouchActivity;
    element.addEventListener('touchstart', this.boundStart, { passive: false });
    element.addEventListener('touchmove', this.boundMove, { passive: false });
    element.addEventListener('touchend', this.boundEnd, { passive: false });
    element.addEventListener('touchcancel', this.boundEnd, { passive: false });
  }

  public detach(): void {
    if (!this.target) return;
    this.target.removeEventListener('touchstart', this.boundStart);
    this.target.removeEventListener('touchmove', this.boundMove);
    this.target.removeEventListener('touchend', this.boundEnd);
    this.target.removeEventListener('touchcancel', this.boundEnd);
    this.target = null;
    this.reset();
  }

  public reset(): void {
    this.joystick.active = false;
    this.joystick.touchId = null;
    this.joystick.x = 0;
    this.joystick.y = 0;
    this.joystick.magnitude = 0;
    this.actions.aPressed = false;
    this.actions.bPressed = false;
    this.actions.aTouchId = null;
    this.actions.bTouchId = null;
  }

  private getButtonCenters(rect: DOMRect): { ax: number; ay: number; bx: number; by: number } {
    return {
      ax: rect.width - 78,
      ay: rect.height - 86,
      bx: rect.width - 158,
      by: rect.height - 56,
    };
  }

  private handleTouchStart(e: TouchEvent): void {
    if (!this.target) return;
    e.preventDefault();
    this.onTouchActivity?.();
    const rect = this.target.getBoundingClientRect();
    const { ax, ay, bx, by } = this.getButtonCenters(rect);

    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i]!;
      const lx = t.clientX - rect.left;
      const ly = t.clientY - rect.top;

      // Left half -> Dynamic Floating Joystick
      if (lx < rect.width * 0.5 && this.joystick.touchId === null) {
        this.joystick.active = true;
        this.joystick.touchId = t.identifier;
        this.joystick.originX = lx;
        this.joystick.originY = ly;
        this.joystick.currentX = lx;
        this.joystick.currentY = ly;
        this.joystick.x = 0;
        this.joystick.y = 0;
        this.joystick.magnitude = 0;
        continue;
      }

      // Right half -> Action A or B
      if (lx >= rect.width * 0.5) {
        const distA = Math.hypot(lx - ax, ly - ay);
        const distB = Math.hypot(lx - bx, ly - by);
        if (distB < 52 && distB < distA && this.actions.bTouchId === null) {
          this.actions.bPressed = true;
          this.actions.bTouchId = t.identifier;
        } else if (this.actions.aTouchId === null) {
          this.actions.aPressed = true;
          this.actions.aTouchId = t.identifier;
        } else if (this.actions.bTouchId === null) {
          this.actions.bPressed = true;
          this.actions.bTouchId = t.identifier;
        }
      }
    }
  }

  private handleTouchMove(e: TouchEvent): void {
    if (!this.target) return;
    e.preventDefault();
    const rect = this.target.getBoundingClientRect();

    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i]!;
      if (t.identifier !== this.joystick.touchId) continue;

      const lx = t.clientX - rect.left;
      const ly = t.clientY - rect.top;
      const dx = lx - this.joystick.originX;
      const dy = ly - this.joystick.originY;
      const dist = Math.hypot(dx, dy);
      const clamped = Math.min(dist, this.maxRadius);
      const angle = Math.atan2(dy, dx);

      this.joystick.angle = angle;
      this.joystick.magnitude = clamped / this.maxRadius;
      this.joystick.currentX = this.joystick.originX + Math.cos(angle) * clamped;
      this.joystick.currentY = this.joystick.originY + Math.sin(angle) * clamped;
      this.joystick.x = dist > 2 ? (Math.cos(angle) * clamped) / this.maxRadius : 0;
      this.joystick.y = dist > 2 ? (Math.sin(angle) * clamped) / this.maxRadius : 0;
    }
  }

  private handleTouchEnd(e: TouchEvent): void {
    e.preventDefault();
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i]!;
      if (t.identifier === this.joystick.touchId) {
        this.joystick.active = false;
        this.joystick.touchId = null;
        this.joystick.x = 0;
        this.joystick.y = 0;
        this.joystick.magnitude = 0;
      }
      if (t.identifier === this.actions.aTouchId) {
        this.actions.aPressed = false;
        this.actions.aTouchId = null;
      }
      if (t.identifier === this.actions.bTouchId) {
        this.actions.bPressed = false;
        this.actions.bTouchId = null;
      }
    }
  }
}
