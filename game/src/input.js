// Kampung Kick — keyboard and mouse state, read by the game loop.
// WASD / arrows move, X passes, Space (or Z) shoots, Shift sprints,
// P pauses, M mutes. The mouse clicks the on-canvas menu buttons.

export const keys = Object.create(null);
export const mouse = { x: 0, y: 0, clicked: false, down: false };

const MOVE_KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];

export function attachInput(canvas) {
  window.addEventListener('keydown', (e) => {
    keys[e.code] = true;
    if (MOVE_KEYS.includes(e.code) || e.code === 'Space') e.preventDefault();
  });
  window.addEventListener('keyup', (e) => {
    keys[e.code] = false;
  });
  window.addEventListener('blur', () => {
    for (const k of Object.keys(keys)) keys[k] = false;
  });
  canvas.addEventListener('mousemove', (e) => {
    const r = canvas.getBoundingClientRect();
    mouse.x = (e.clientX - r.left) * (canvas.width / r.width);
    mouse.y = (e.clientY - r.top) * (canvas.height / r.height);
  });
  canvas.addEventListener('mousedown', (e) => {
    mouse.down = true;
    const r = canvas.getBoundingClientRect();
    mouse.x = (e.clientX - r.left) * (canvas.width / r.width);
    mouse.y = (e.clientY - r.top) * (canvas.height / r.height);
    mouse.clicked = true;
  });
  window.addEventListener('mouseup', () => {
    mouse.down = false;
  });
}

// A held key that fires once per press: pass and shoot use this.
const edgeState = Object.create(null);
export function pressed(code) {
  const down = !!keys[code];
  const was = !!edgeState[code];
  edgeState[code] = down;
  return down && !was;
}

export function moveVector() {
  let x = 0;
  let y = 0;
  if (keys.KeyA || keys.ArrowLeft) x -= 1;
  if (keys.KeyD || keys.ArrowRight) x += 1;
  if (keys.KeyW || keys.ArrowUp) y -= 1;
  if (keys.KeyS || keys.ArrowDown) y += 1;
  if (x !== 0 && y !== 0) {
    const inv = 1 / Math.hypot(x, y);
    x *= inv;
    y *= inv;
  }
  return { x, y };
}

export function sprintHeld() {
  return !!(keys.ShiftLeft || keys.ShiftRight);
}

export function consumeClick() {
  const c = mouse.clicked;
  mouse.clicked = false;
  return c;
}

export function insideButton(b) {
  return mouse.x >= b.x && mouse.x <= b.x + b.w && mouse.y >= b.y && mouse.y <= b.y + b.h;
}
