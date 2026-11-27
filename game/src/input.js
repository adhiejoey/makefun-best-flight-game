// Dawn Valley Run — keyboard and mouse. One job: turn keys and pointer drags
// into stick input, and report edge-triggered actions (flaps, camera, pause).
export class Input {
  constructor(canvas, onAction) {
    this.keys = new Set();
    this.onAction = onAction;
    this.dragging = null; // { startY, startThrottle } while the throttle lever is dragged
    this.mouseSteer = { x: 0, y: 0, active: false };
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
      if (e.repeat) return;
      this.keys.add(e.code);
      if (e.code === 'KeyF') onAction('flaps');
      if (e.code === 'KeyC') onAction('camera');
      if (e.code === 'KeyR') onAction('restart');
      if (e.code === 'KeyP' || e.code === 'Escape') onAction('pause');
      if (e.code === 'KeyM') onAction('mute');
      if (e.code === 'Enter') onAction('confirm');
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
    // Mouse: drag the throttle lever (right edge of the panel) or steer gently
    // by holding the left button and moving over the sky.
    canvas.addEventListener('pointerdown', (e) => {
      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const h = rect.height;
      if (x > rect.width - 90 && y > h * 0.66) {
        this.dragging = { startY: y, startThrottle: this.throttleValue || 0.62 };
      } else {
        this.mouseSteer = { x: e.clientX, y: e.clientY, active: true };
      }
    });
    window.addEventListener('pointermove', (e) => {
      if (this.dragging) {
        const dy = this.dragging.startY - e.clientY;
        this.throttleOverride = Math.max(0, Math.min(1, this.dragging.startThrottle + dy / 220));
      } else if (this.mouseSteer.active) {
        this.mouseSteer.x = e.clientX;
        this.mouseSteer.y = e.clientY;
      }
    });
    window.addEventListener('pointerup', () => {
      this.dragging = null;
      this.mouseSteer.active = false;
    });
    this.throttleValue = 0.62;
    this.throttleOverride = null;
  }

  /** Stick state for this frame: pitch/roll in [-1, 1], throttle delta, brake. */
  stick() {
    let pitch = 0;
    let roll = 0;
    if (this.keys.has('ArrowUp')) pitch += 1;
    if (this.keys.has('ArrowDown')) pitch -= 1;
    if (this.keys.has('ArrowLeft')) roll -= 1;
    if (this.keys.has('ArrowRight')) roll += 1;
    // Mouse steer: hold the button and push the pointer away from centre.
    if (this.mouseSteer.active) {
      const cx = window.innerWidth / 2;
      const cy = window.innerHeight * 0.42;
      roll += Math.max(-1, Math.min(1, (this.mouseSteer.x - cx) / 320));
      pitch += Math.max(-1, Math.min(1, (cy - this.mouseSteer.y) / 260));
    }
    let throttleDelta = 0;
    if (this.keys.has('KeyW')) throttleDelta += 1;
    if (this.keys.has('KeyS')) throttleDelta -= 1;
    return {
      pitch: Math.max(-1, Math.min(1, pitch)),
      roll: Math.max(-1, Math.min(1, roll)),
      throttleDelta,
      brake: this.keys.has('Space'),
      flapsToggle: false,
    };
  }

  /** Absolute throttle when the lever was dragged; null otherwise. */
  leverThrottle() {
    return this.throttleOverride;
  }

  clearLever() {
    this.throttleOverride = null;
  }
}
