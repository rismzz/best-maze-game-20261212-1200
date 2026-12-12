// Keyboard and mouse, in one place. WASD and arrows steer, Shift or Space dashes, P
// pauses, R restarts, M mutes, Enter confirms. A mouse click on a corridor sets a
// walk target the world follows on its own; moving with keys cancels it.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;
export const ACTION_MUTE = 8;
export const ACTION_DASH = 16;

const KEY_DIRS = {
  KeyW: [0, -1],
  ArrowUp: [0, -1],
  KeyS: [0, 1],
  ArrowDown: [0, 1],
  KeyA: [-1, 0],
  ArrowLeft: [-1, 0],
  KeyD: [1, 0],
  ArrowRight: [1, 0],
};

export function createInput(canvas) {
  const held = new Set();
  let actions = 0;
  let dashQueued = false;
  let click = null;
  let mouse = { x: 0, y: 0 };

  function onKeyDown(event) {
    if (event.repeat) {
      if (KEY_DIRS[event.code]) event.preventDefault();
      return;
    }
    if (KEY_DIRS[event.code]) {
      held.add(event.code);
      event.preventDefault();
    } else if (event.code === 'Enter' || event.code === 'Space') {
      actions |= ACTION_CONFIRM;
      if (event.code === 'Space') dashQueued = true;
      event.preventDefault();
    } else if (event.code === 'KeyP' || event.code === 'Escape') {
      actions |= ACTION_PAUSE;
    } else if (event.code === 'KeyR') {
      actions |= ACTION_RESTART;
    } else if (event.code === 'KeyM') {
      actions |= ACTION_MUTE;
    } else if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') {
      dashQueued = true;
    }
  }

  function onKeyUp(event) {
    held.delete(event.code);
  }

  function onMouseMove(event) {
    const rect = canvas.getBoundingClientRect();
    mouse = { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  function onMouseDown(event) {
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    mouse = { x, y };
    click = { x, y };
    actions |= ACTION_CONFIRM;
  }

  function onBlur() {
    held.clear();
    dashQueued = false;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);

  return {
    /** The current steering vector, normalised, or {x:0,y:0} when no key is held. */
    direction() {
      let x = 0;
      let y = 0;
      for (const code of held) {
        const d = KEY_DIRS[code];
        if (!d) continue;
        x += d[0];
        y += d[1];
      }
      if (x === 0 && y === 0) return { x: 0, y: 0 };
      const len = Math.hypot(x, y);
      return { x: x / len, y: y / len };
    },
    /** One-shot actions since the last call (confirm, pause, restart, mute). */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** True once when a dash was queued since the last call. */
    takeDash() {
      const queued = dashQueued;
      dashQueued = false;
      return queued;
    },
    /** A click position (canvas CSS pixels) since the last call, or null. */
    takeClick() {
      const c = click;
      click = null;
      return c;
    },
    mouse() {
      return mouse;
    },
  };
}
