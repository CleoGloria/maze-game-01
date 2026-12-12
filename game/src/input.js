// Keyboard + mouse input: WASD/arrows with direction buffering (a turn pressed
// just before a junction still counts), Shift to sprint, click a corridor to
// pathfind there, hover to preview the route. Menu keys are handled in main.

export class Input {
  constructor(canvas, toLogical) {
    this.keys = new Set();
    this.buffered = null;      // last direction pressed, kept briefly
    this.bufferT = 0;
    this.mouse = { x: 0, y: 0, down: false };
    this.clickQueue = [];
    this.toLogical = toLogical;

    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
      if (!e.repeat) {
        const dir = directionOf(k);
        if (dir) { this.buffered = dir; this.bufferT = 0.22; }
        this.clickQueue.push({ type: 'key', key: k, raw: e.key });
      }
      this.keys.add(k);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => this.keys.clear());

    canvas.addEventListener('mousemove', (e) => {
      const p = this.toLogical(e.clientX, e.clientY);
      this.mouse.x = p.x; this.mouse.y = p.y;
    });
    canvas.addEventListener('mousedown', (e) => {
      const p = this.toLogical(e.clientX, e.clientY);
      this.mouse.x = p.x; this.mouse.y = p.y;
      this.mouse.down = true;
      this.clickQueue.push({ type: 'click', x: p.x, y: p.y, button: e.button });
    });
    window.addEventListener('mouseup', () => { this.mouse.down = false; });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  // Current movement intent for the simulation step.
  intent(dt) {
    if (this.bufferT > 0) this.bufferT -= dt;
    let dx = 0, dy = 0;
    if (this.keys.has('a') || this.keys.has('arrowleft')) dx -= 1;
    if (this.keys.has('d') || this.keys.has('arrowright')) dx += 1;
    if (this.keys.has('w') || this.keys.has('arrowup')) dy -= 1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) dy += 1;
    if (!dx && !dy && this.bufferT > 0 && this.buffered) {
      dx = this.buffered.dx; dy = this.buffered.dy;
    }
    const sprint = this.keys.has('shift');
    return { dx, dy, sprint };
  }

  drainEvents() {
    const out = this.clickQueue;
    this.clickQueue = [];
    return out;
  }
}

function directionOf(k) {
  if (k === 'a' || k === 'arrowleft') return { dx: -1, dy: 0 };
  if (k === 'd' || k === 'arrowright') return { dx: 1, dy: 0 };
  if (k === 'w' || k === 'arrowup') return { dx: 0, dy: -1 };
  if (k === 's' || k === 'arrowdown') return { dx: 0, dy: 1 };
  return null;
}
