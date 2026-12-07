// Keyboard + mouse input. Movement is WASD or arrows; Space shoots, X/K passes, a mouse
// click shoots toward the pointer, Enter/click confirms, P pauses, M mutes, R restarts.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;
export const ACTION_RESTART = 8;

export function createInput(canvas) {
  const keys = new Set();
  let actions = 0;
  let mouse = { x: 0, y: 0, inside: false };
  let clicked = null; // {x, y} of the latest click, consumed once
  let passEdge = false;
  let shootEdge = false;

  function key(e) {
    return e.key.length === 1 ? e.key.toLowerCase() : e.key;
  }

  window.addEventListener('keydown', (e) => {
    const k = key(e);
    if ([' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) e.preventDefault();
    if (e.repeat) return;
    keys.add(k);
    if (k === 'Enter' || k === ' ') actions |= ACTION_CONFIRM;
    if (k === 'p' || k === 'Escape') actions |= ACTION_PAUSE;
    if (k === 'm') actions |= ACTION_MUTE;
    if (k === 'r') actions |= ACTION_RESTART;
    if (k === 'x' || k === 'k') passEdge = true;
    if (k === ' ') shootEdge = true;
  });
  window.addEventListener('keyup', (e) => keys.delete(key(e)));
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('mousemove', (e) => {
    const r = canvas.getBoundingClientRect();
    mouse = {
      x: ((e.clientX - r.left) / r.width) * canvas.width,
      y: ((e.clientY - r.top) / r.height) * canvas.height,
      inside: true,
    };
  });
  canvas.addEventListener('mousedown', (e) => {
    const r = canvas.getBoundingClientRect();
    clicked = {
      x: ((e.clientX - r.left) / r.width) * canvas.width,
      y: ((e.clientY - r.top) / r.height) * canvas.height,
    };
    shootEdge = true;
  });

  return {
    /** Normalised movement vector from WASD/arrows. */
    direction() {
      let x = 0;
      let y = 0;
      if (keys.has('a') || keys.has('ArrowLeft')) x -= 1;
      if (keys.has('d') || keys.has('ArrowRight')) x += 1;
      if (keys.has('w') || keys.has('ArrowUp')) y -= 1;
      if (keys.has('s') || keys.has('ArrowDown')) y += 1;
      if (x !== 0 && y !== 0) {
        x *= Math.SQRT1_2;
        y *= Math.SQRT1_2;
      }
      return { x, y };
    },
    /** Edge-triggered pass / shoot since the last read; mouse click shoots at the pointer. */
    takeShot() {
      const shoot = shootEdge;
      const pass = passEdge;
      const at = clicked;
      shootEdge = false;
      passEdge = false;
      clicked = null;
      return { shoot, pass, at, mouse };
    },
    takeActions() {
      const a = actions;
      actions = 0;
      return a;
    },
    /** True when the pointer has moved over the canvas (aims the shot). */
    mouse() {
      return mouse;
    },
  };
}
