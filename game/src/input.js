// Keyboard and mouse input. Held keys give a steering vector; one-shot presses
// (confirm, pause, dash, upgrade picks) are queued as bit flags and taken once
// by the loop, so a press between two frames is never lost or counted twice.
// The mouse aims: the ship fires toward the cursor, and a click fires too.
import { FIELD } from './config.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_DASH = 4;
export const ACTION_MUTE = 8;
export const ACTION_RESTART = 16;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const DASH = new Set(['ShiftLeft', 'ShiftRight']);
const MUTE = new Set(['KeyM']);
const RESTART = new Set(['KeyR']);
const PICK = new Set(['Digit1', 'Digit2', 'Digit3']);

export function createInput(canvas) {
  let up = false;
  let down = false;
  let left = false;
  let right = false;
  let firing = false;
  let actions = 0;
  let pick = 0;
  let clicked = false;
  let dashQueued = false;
  // Aim in logical field coordinates; start aimed to the right of centre.
  let aimX = FIELD.width * 0.75;
  let aimY = FIELD.height * 0.4;

  function updateAim(event) {
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(rect.width / FIELD.width, rect.height / FIELD.height);
    const ox = (rect.width - FIELD.width * scale) / 2;
    const oy = (rect.height - FIELD.height * scale) / 2;
    aimX = (event.clientX - rect.left - ox) / scale;
    aimY = (event.clientY - rect.top - oy) / scale;
  }

  window.addEventListener('keydown', (event) => {
    if (UP.has(event.code)) up = true;
    else if (DOWN.has(event.code)) down = true;
    else if (LEFT.has(event.code)) left = true;
    else if (RIGHT.has(event.code)) right = true;
    else if (CONFIRM.has(event.code)) { if (!event.repeat) actions |= ACTION_CONFIRM; }
    else if (PAUSE.has(event.code)) { if (!event.repeat) actions |= ACTION_PAUSE; }
    else if (DASH.has(event.code)) { if (!event.repeat) dashQueued = true; }
    else if (MUTE.has(event.code)) { if (!event.repeat) actions |= ACTION_MUTE; }
    else if (RESTART.has(event.code)) { if (!event.repeat) actions |= ACTION_RESTART; }
    else if (PICK.has(event.code)) { if (!event.repeat) pick = Number(event.code.slice(-1)); }
    else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (UP.has(event.code)) up = false;
    else if (DOWN.has(event.code)) down = false;
    else if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
  });
  // A key released while the tab is hidden never sends keyup: let go on blur.
  window.addEventListener('blur', () => {
    up = down = left = right = firing = false;
  });
  canvas.addEventListener('pointermove', updateAim);
  canvas.addEventListener('pointerdown', (event) => {
    updateAim(event);
    firing = true;
    clicked = true;
    actions |= ACTION_CONFIRM;
  });
  window.addEventListener('pointerup', () => { firing = false; });
  // Holding Space fires as well as confirming: Space is both trigger and start.
  window.addEventListener('keydown', (event) => {
    if (event.code === 'Space' && !event.repeat) firing = true;
  });
  window.addEventListener('keyup', (event) => {
    if (event.code === 'Space') firing = false;
  });

  return {
    /** Steering vector, each component -1, 0 or 1. */
    steer() {
      return { x: (right ? 1 : 0) - (left ? 1 : 0), y: (down ? 1 : 0) - (up ? 1 : 0) };
    },
    /** Whether the fire button (mouse or Space) is held right now. */
    isFiring() { return firing; },
    /** Current aim point in logical field coordinates. */
    aim() { return { x: aimX, y: aimY }; },
    /** One-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** Upgrade pick (1, 2 or 3) since the last call, or 0. */
    takePick() {
      const taken = pick;
      pick = 0;
      return taken;
    },
    /** Whether the pointer went down since the last call (a real click). */
    takeClick() {
      const taken = clicked;
      clicked = false;
      return taken;
    },
    /** Whether Shift was pressed since the last call (dash is its own queue). */
    takeDash() {
      const taken = dashQueued;
      dashQueued = false;
      return taken;
    },
    /** For the autopilot: steer and aim without a human. */
    drive(move, aim, fire) {
      aimX = aim.x;
      aimY = aim.y;
      firing = fire;
      return { x: move.x, y: move.y };
    },
  };
}
