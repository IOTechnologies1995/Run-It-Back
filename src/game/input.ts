import { InputAction, SwipeSensitivity } from './types';

export type InputCallback = (action: InputAction) => void;

const THRESHOLDS: Record<SwipeSensitivity, number> = {
  [SwipeSensitivity.LOW]: 48,
  [SwipeSensitivity.NORMAL]: 32,
  [SwipeSensitivity.HIGH]: 20,
};

/**
 * Unified mobile touch-swipe + desktop keyboard input manager.
 * Ignores touch events originating from interactive HUD controls (`data-hud-control`).
 */
export class InputController {
  private motionEnabled=false;
  private motionSensitivity=1;
  private motionDeadZone=6;
  private neutral: number|null=null;
  private filtered=0;
  private lastSensor=0;
  private motionZone=0;
  private motionCooldown=0;
  private handleOrientation=(e:DeviceOrientationEvent):void=>{
    if(!this.motionEnabled || e.gamma===null || !Number.isFinite(e.gamma))return;
    const angle=e.gamma;
    const now=performance.now();
    if(this.neutral===null || now-this.lastSensor>1000){this.neutral=angle;this.filtered=0;this.motionZone=0;}
    this.lastSensor=now;
    this.filtered+=.18*((angle-this.neutral)-this.filtered);
  };
  public configureMotion(enabled:boolean,sensitivity:number,deadZone:number):void{
    if(enabled!==this.motionEnabled)this.calibrateMotion();
    this.motionEnabled=enabled;this.motionSensitivity=sensitivity;this.motionDeadZone=deadZone;
  }
  public calibrateMotion():void{this.neutral=null;this.filtered=0;this.motionZone=0;this.motionCooldown=0;this.lastSensor=0;}
  public stepMotion(dt:number,lane:number):void{
    if(!this.motionEnabled || this.neutral===null || performance.now()-this.lastSensor>500 || document.hidden)return;
    this.motionCooldown=Math.max(0,this.motionCooldown-dt);
    const threshold=this.motionDeadZone+8/this.motionSensitivity;
    const a=this.filtered;
    if(Math.abs(a)<=this.motionDeadZone)this.motionZone=0;
    else if(a>=threshold)this.motionZone=1;
    else if(a<=-threshold)this.motionZone=-1;
    if(this.motionCooldown===0 && lane!==this.motionZone && (Math.abs(a)>=threshold || Math.abs(a)<=this.motionDeadZone)){
      this.callback(lane>this.motionZone?InputAction.LEFT:InputAction.RIGHT);
      this.motionCooldown=.24;
    }
  }
  private tapTimer: ReturnType<typeof setTimeout> | null = null;
  public cancelPendingTap(): void {
    if (this.tapTimer !== null) clearTimeout(this.tapTimer);
    this.tapTimer = null;
  }
  private registerTap(): void {
    if (this.tapTimer !== null) {
      this.cancelPendingTap();
      this.callback(InputAction.SURGE);
    } else {
      this.tapTimer = setTimeout(() => {
        this.tapTimer = null;
        this.callback(InputAction.ANCHOR);
      }, 220);
    }
  }
  private targetEl: HTMLElement | null = null;
  private callback: InputCallback;
  private sensitivity: SwipeSensitivity = SwipeSensitivity.NORMAL;
  private touchStartX = 0;
  private touchStartY = 0;
  private touchActive = false;
  private touchStartedAt = 0;
  private touchMaxDistance = 0;
  private swipeConsumed = false;
  private pointerDown = false;
  private pointerStartX = 0;
  private pointerStartY = 0;
  private pointerConsumed = false;

  constructor(callback: InputCallback) {
    this.callback = callback;
  }

  public setSensitivity(sensitivity: SwipeSensitivity): void {
    this.sensitivity = sensitivity;
  }

  public attach(element: HTMLElement): void {
    this.detach();
    this.targetEl = element;
    window.addEventListener('deviceorientation',this.handleOrientation);
    window.addEventListener('keydown', this.handleKeyDown, { passive: false });
    element.addEventListener('touchstart', this.handleTouchStart, {
      passive: false,
    });
    element.addEventListener('touchmove', this.handleTouchMove, {
      passive: false,
    });
    element.addEventListener('touchend', this.handleTouchEnd, {
      passive: true,
    });
    element.addEventListener('touchcancel', this.handleTouchCancel, {
      passive: true,
    });
    // Also support mouse drag swiping for desktop testing without keyboard
    element.addEventListener('mousedown', this.handleMouseDown);
    window.addEventListener('mousemove', this.handleMouseMove);
    window.addEventListener('mouseup', this.handleMouseUp);
  }

  public detach(): void {
    this.cancelPendingTap();
    window.removeEventListener('deviceorientation',this.handleOrientation);
    this.calibrateMotion();
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('mousemove', this.handleMouseMove);
    window.removeEventListener('mouseup', this.handleMouseUp);
    if (this.targetEl) {
      this.targetEl.removeEventListener('touchstart', this.handleTouchStart);
      this.targetEl.removeEventListener('touchmove', this.handleTouchMove);
      this.targetEl.removeEventListener('touchend', this.handleTouchEnd);
      this.targetEl.removeEventListener('touchcancel', this.handleTouchCancel);
      this.targetEl.removeEventListener('mousedown', this.handleMouseDown);
      this.targetEl = null;
    }
  }

  private isHudElement(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    return Boolean(target.closest('[data-hud-control="true"], button, input, a'));
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (e.repeat) return;
    switch (e.code) {
      case 'ArrowLeft':
      case 'KeyA':
        e.preventDefault();
        this.callback(InputAction.LEFT);
        break;
      case 'ArrowRight':
      case 'KeyD':
        e.preventDefault();
        this.callback(InputAction.RIGHT);
        break;
      case 'ArrowUp':
      case 'KeyW':
      case 'Space':
        e.preventDefault();
        this.callback(InputAction.JUMP);
        break;
      case 'ArrowDown':
      case 'KeyS':
        e.preventDefault();
        this.callback(InputAction.SLIDE);
        break;
      case 'KeyQ':
        e.preventDefault();
        this.callback(InputAction.SURGE);
        break;
      case 'KeyE':
      case 'KeyF':
      case 'ShiftLeft':
      case 'ShiftRight':
        e.preventDefault();
        this.callback(InputAction.ANCHOR);
        break;
      case 'Escape':
      case 'KeyP':
        e.preventDefault();
        this.callback(InputAction.PAUSE);
        break;
    }
  };

  private handleTouchStart = (e: TouchEvent): void => {
    if (this.isHudElement(e.target)) return;
    if (e.touches.length !== 1) { this.handleTouchCancel(); return; }
    e.preventDefault();
    this.touchStartedAt = performance.now();
    this.touchMaxDistance = 0;
    const t = e.touches[0];
    this.touchStartX = t.clientX;
    this.touchStartY = t.clientY;
    this.touchActive = true;
    this.swipeConsumed = false;
  };

  private handleTouchMove = (e: TouchEvent): void => {
    if (!this.touchActive || e.touches.length !== 1) return;
    e.preventDefault();
    if (this.swipeConsumed) return;
    e.preventDefault();
    const t = e.touches[0];
    const dx = t.clientX - this.touchStartX;
    const dy = t.clientY - this.touchStartY;
    this.touchMaxDistance = Math.max(this.touchMaxDistance, Math.hypot(dx, dy));
    const threshold = THRESHOLDS[this.sensitivity];

    if (Math.hypot(dx, dy) >= threshold) {
      this.swipeConsumed = true;
      this.emitDirectional(dx, dy);
    }
  };

  private handleTouchEnd = (e: TouchEvent): void => {
    const t = e.changedTouches[0];
    if (this.touchActive && !this.swipeConsumed && t) {
      const dx = t.clientX - this.touchStartX;
      const dy = t.clientY - this.touchStartY;
      const distance = Math.hypot(dx, dy);
      if (distance >= THRESHOLDS[this.sensitivity]) this.emitDirectional(dx, dy);
      else if (Math.max(distance, this.touchMaxDistance) <= 10 && performance.now() - this.touchStartedAt <= 300) this.registerTap();
    }
    this.handleTouchCancel();
  };

  private handleTouchCancel = (): void => {
    this.touchActive = false;
    this.swipeConsumed = false;
  };

  private handleMouseDown = (e: MouseEvent): void => {
    if (e.button !== 0 || this.isHudElement(e.target)) return;
    this.pointerDown = true;
    this.pointerConsumed = false;
    this.pointerStartX = e.clientX;
    this.pointerStartY = e.clientY;
  };

  private handleMouseMove = (e: MouseEvent): void => {
    if (!this.pointerDown || this.pointerConsumed) return;
    const dx = e.clientX - this.pointerStartX;
    const dy = e.clientY - this.pointerStartY;
    const threshold = THRESHOLDS[this.sensitivity] + 8;

    if (Math.hypot(dx, dy) >= threshold) {
      this.pointerConsumed = true;
      this.emitDirectional(dx, dy);
    }
  };

  private handleMouseUp = (): void => {
    this.pointerDown = false;
    this.pointerConsumed = false;
  };

  private emitDirectional(dx: number, dy: number): void {
    if (Math.abs(dx) >= Math.abs(dy)) {
      this.callback(dx < 0 ? InputAction.LEFT : InputAction.RIGHT);
    } else {
      this.callback(dy < 0 ? InputAction.JUMP : InputAction.SLIDE);
    }
  }
}
