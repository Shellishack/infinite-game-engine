// Device-neutral held actions. Each device/pointer owns its own source.
export function createControlState() {
  const sources = new Map();
  return {
    set(source, action, value = 1) {
      if (!Number.isFinite(value)) throw new TypeError('Control value must be finite');
      const actions = sources.get(source) || new Map();
      if (value === 0) actions.delete(action);
      else actions.set(action, Math.max(-1, Math.min(1, value)));
      if (actions.size) sources.set(source, actions); else sources.delete(source);
    },
    release(source) { sources.delete(source); },
    reset() { sources.clear(); },
    value(action) {
      let result = 0;
      for (const actions of sources.values()) {
        const value = actions.get(action) || 0;
        if (Math.abs(value) > Math.abs(result)) result = value;
      }
      return result;
    },
    pressed(action) { return this.value(action) !== 0; },
    movement() {
      const x = this.value('right') - this.value('left');
      const y = this.value('down') - this.value('up');
      const length = Math.max(1, Math.hypot(x, y));
      return { x: x / length, y: y / length };
    },
  };
}

const movementKeys = { KeyW: 'up', KeyA: 'left', KeyS: 'down', KeyD: 'right',
  ArrowUp: 'up', ArrowLeft: 'left', ArrowDown: 'down', ArrowRight: 'right' };
export const CONTROL_PRESETS = Object.freeze({
  topDown: Object.freeze({ ...movementKeys, KeyE: 'interact', Space: 'primary' }),
  platformer: Object.freeze({ KeyA: 'left', KeyD: 'right', ArrowLeft: 'left',
    ArrowRight: 'right', Space: 'jump', KeyE: 'interact' }),
  firstPerson: Object.freeze({ ...movementKeys, Space: 'jump', KeyE: 'interact' }),
});

// y is positive down, matching screen coordinates. Convert to game coordinates at the boundary.
export function joystickVector(dx, dy, radius, deadZone = 0.15) {
  if (![dx, dy, radius, deadZone].every(Number.isFinite) || radius <= 0 || deadZone < 0 || deadZone >= 1)
    throw new RangeError('Invalid joystick geometry');
  const length = Math.hypot(dx, dy), magnitude = Math.min(1, length / radius);
  if (magnitude <= deadZone) return { x: 0, y: 0 };
  const scaled = (magnitude - deadZone) / (1 - deadZone);
  return { x: dx / length * scaled, y: dy / length * scaled };
}

export function setMovement(state, source, { x, y }) {
  if (![x, y].every(Number.isFinite)) throw new TypeError('Movement must be finite');
  state.set(source, 'left', Math.max(0, -x)); state.set(source, 'right', Math.max(0, x));
  state.set(source, 'up', Math.max(0, -y)); state.set(source, 'down', Math.max(0, y));
}

// Bind only to the focused game surface, never globally over forms/menus.
export function bindKeyboard(element, state, bindings = CONTROL_PRESETS.topDown) {
  const owned = new Set();
  const editable = target => target?.closest?.('input,textarea,select,[contenteditable]:not([contenteditable="false"])');
  const down = event => {
    const action = bindings[event.code];
    if (!action || editable(event.target)) return;
    event.preventDefault();
    owned.add(event.code); state.set(event.code, action);
  };
  const up = event => { if (owned.delete(event.code)) { state.release(event.code); event.preventDefault(); } };
  const clear = () => { for (const code of owned) state.release(code); owned.clear(); };
  const doc = element.ownerDocument, win = doc.defaultView;
  const hidden = () => { if (doc.hidden) clear(); };
  element.addEventListener('keydown', down); win.addEventListener('keyup', up);
  element.addEventListener('focusout', clear); win.addEventListener('blur', clear);
  doc.addEventListener('visibilitychange', hidden);
  return () => {
    clear(); element.removeEventListener('keydown', down); win.removeEventListener('keyup', up);
    element.removeEventListener('focusout', clear); win.removeEventListener('blur', clear);
    doc.removeEventListener('visibilitychange', hidden);
  };
}

// A held pointer button supports mouse, pen and touch via Pointer Events.
// Use normal HTML click handlers instead for discrete/menu actions.
export function bindPointerButton(element, state, action) {
  const pointers = new Map();
  const down = event => {
    if (event.button !== 0 || element.disabled) return;
    event.preventDefault(); element.setPointerCapture(event.pointerId);
    const source = Symbol(action); pointers.set(event.pointerId, source); state.set(source, action);
  };
  const up = event => {
    const source = pointers.get(event.pointerId);
    if (source) state.release(source);
    pointers.delete(event.pointerId);
  };
  const clear = () => { for (const source of pointers.values()) state.release(source); pointers.clear(); };
  const doc = element.ownerDocument, win = doc.defaultView;
  const hidden = () => { if (doc.hidden) clear(); };
  const previousTouchAction = element.style.touchAction; element.style.touchAction = 'none';
  element.addEventListener('pointerdown', down);
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) element.addEventListener(event, up);
  win.addEventListener('blur', clear); doc.addEventListener('visibilitychange', hidden);
  return () => {
    clear(); element.style.touchAction = previousTouchAction;
    element.removeEventListener('pointerdown', down);
    for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) element.removeEventListener(event, up);
    win.removeEventListener('blur', clear); doc.removeEventListener('visibilitychange', hidden);
  };
}
