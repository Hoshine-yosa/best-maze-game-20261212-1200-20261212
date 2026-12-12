// Keyboard and mouse, translated into intentions. Held keys give a movement
// vector every frame; discrete actions (compass, flare, pause...) fire once
// per press through callbacks the game registers.

const KEY_DIRECTIONS = {
  ArrowUp: [0, -1], KeyW: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0],
};

const KEY_ACTIONS = {
  KeyC: 'compass',
  KeyF: 'flare',
  KeyP: 'pause',
  Escape: 'pause',
  KeyM: 'mute',
  KeyR: 'restart',
  Enter: 'confirm',
  Space: 'confirm',
};

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.held = new Set();
    this.actions = new Map();
    this.hover = null; // {x, y} in canvas pixels, or null
    this.onCanvasClick = null;
    this.bindKeyboard();
    this.bindMouse();
  }

  on(action, handler) {
    this.actions.set(action, handler);
  }

  fire(action) {
    const handler = this.actions.get(action);
    if (handler) handler();
  }

  bindKeyboard() {
    window.addEventListener('keydown', (event) => {
      if (KEY_DIRECTIONS[event.code] || event.code === 'Space') event.preventDefault();
      if (event.repeat) return;
      this.held.add(event.code);
      const action = KEY_ACTIONS[event.code];
      if (action) this.fire(action);
    });
    window.addEventListener('keyup', (event) => {
      this.held.delete(event.code);
    });
    window.addEventListener('blur', () => this.held.clear());
  }

  bindMouse() {
    const toLocal = (event) => {
      const rect = this.canvas.getBoundingClientRect();
      return {
        x: (event.clientX - rect.left) * (this.canvas.width / rect.width),
        y: (event.clientY - rect.top) * (this.canvas.height / rect.height),
      };
    };
    this.canvas.addEventListener('mousemove', (event) => {
      this.hover = toLocal(event);
    });
    this.canvas.addEventListener('mouseleave', () => {
      this.hover = null;
    });
    this.canvas.addEventListener('mousedown', (event) => {
      const point = toLocal(event);
      if (this.onCanvasClick) this.onCanvasClick(point);
    });
  }

  /** Current movement intention: {x, y, dash} with x/y in [-1, 1]. */
  moveVector() {
    let x = 0;
    let y = 0;
    for (const code of this.held) {
      const dir = KEY_DIRECTIONS[code];
      if (dir) {
        x += dir[0];
        y += dir[1];
      }
    }
    const length = Math.hypot(x, y);
    if (length > 1) {
      x /= length;
      y /= length;
    }
    const dash = this.held.has('ShiftLeft') || this.held.has('ShiftRight');
    return { x, y, dash, active: length > 0 };
  }
}
