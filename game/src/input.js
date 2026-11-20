function normalize(code) {
  const value = String(code).toLowerCase();
  if (value.startsWith('key') && value.length === 4) return value.slice(3);
  if (value === 'space') return ' ';
  return value;
}

export class Input {
  constructor(target = window) {
    this.target = target;
    this.keys = new Set();
    this.pressed = new Set();
    this.touch = null;
    this.pointerId = null;
    this.onKeyDown = (event) => {
      const key = normalize(event.key || event.code);
      if (!this.keys.has(key)) this.pressed.add(key);
      this.keys.add(key);
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) {
        event.preventDefault();
      }
    };
    this.onKeyUp = (event) => this.keys.delete(normalize(event.key || event.code));
    this.onBlur = () => {
      this.keys.clear();
      this.touch = null;
      this.pointerId = null;
    };
    this.onPointerDown = (event) => {
      if (this.pointerId !== null) return;
      this.pointerId = event.pointerId;
      this.touch = { startX: event.clientX, startY: event.clientY, x: 0, y: 0 };
      if (target.setPointerCapture) target.setPointerCapture(event.pointerId);
      this.pressed.add('interact');
    };
    this.onPointerMove = (event) => {
      if (event.pointerId !== this.pointerId || !this.touch) return;
      const dx = event.clientX - this.touch.startX;
      const dy = event.clientY - this.touch.startY;
      const length = Math.hypot(dx, dy);
      const scale = length > 48 ? 48 / length : 1;
      this.touch.x = (dx * scale) / 48;
      this.touch.y = (dy * scale) / 48;
    };
    this.onPointerUp = (event) => {
      if (event.pointerId !== this.pointerId) return;
      this.touch = null;
      this.pointerId = null;
    };

    target.addEventListener('keydown', this.onKeyDown);
    target.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    target.addEventListener('pointerdown', this.onPointerDown);
    target.addEventListener('pointermove', this.onPointerMove);
    target.addEventListener('pointerup', this.onPointerUp);
    target.addEventListener('pointercancel', this.onPointerUp);
  }

  isDown(code) {
    return this.keys.has(normalize(code));
  }

  axis() {
    let x = Number(this.isDown('d') || this.isDown('arrowright'))
      - Number(this.isDown('a') || this.isDown('arrowleft'));
    let y = Number(this.isDown('s') || this.isDown('arrowdown'))
      - Number(this.isDown('w') || this.isDown('arrowup'));
    if (this.touch) {
      x += this.touch.x;
      y += this.touch.y;
    }
    const length = Math.hypot(x, y);
    if (length > 1) {
      x /= length;
      y /= length;
    }
    return { x, y };
  }

  justPressed(code) {
    const key = normalize(code);
    if (key === 'interact') {
      if (this.pressed.has('interact')) {
        this.pressed.delete('interact');
        return true;
      }
      for (const action of ['e', 'enter', ' ']) {
        if (this.pressed.has(action)) {
          this.pressed.delete(action);
          return true;
        }
      }
      return false;
    }
    if (!this.pressed.has(key)) return false;
    this.pressed.delete(key);
    return true;
  }

  destroy() {
    window.removeEventListener('blur', this.onBlur);
    // The target's listeners are intentionally removed when this input is disposed.
    this.target?.removeEventListener('keydown', this.onKeyDown);
    this.target?.removeEventListener('keyup', this.onKeyUp);
    this.target?.removeEventListener('pointerdown', this.onPointerDown);
    this.target?.removeEventListener('pointermove', this.onPointerMove);
    this.target?.removeEventListener('pointerup', this.onPointerUp);
    this.target?.removeEventListener('pointercancel', this.onPointerUp);
  }
}
