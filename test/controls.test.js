import test from 'node:test';
import assert from 'node:assert/strict';
import { createControlState, joystickVector, setMovement, CONTROL_PRESETS, bindKeyboard, bindPointerButton } from '../client/controls.js';

test('sources release independently and opposite movement cancels', () => {
  const state = createControlState();
  state.set('keyboard', 'right'); state.set('touch', 'right');
  state.release('touch'); assert.equal(state.movement().x, 1);
  state.set('other', 'left'); assert.equal(state.movement().x, 0);
  state.reset(); assert.equal(state.pressed('right'), false);
});

function surface() {
  const win = new EventTarget(), doc = new EventTarget(), element = new EventTarget();
  doc.defaultView = win; doc.hidden = false; element.ownerDocument = doc;
  element.style = { touchAction: 'pan-y' }; element.setPointerCapture = () => {};
  return { win, doc, element };
}
function emit(target, type, properties = {}) {
  const event = new Event(type, { cancelable: true });
  Object.assign(event, properties); target.dispatchEvent(event); return event;
}
test('keyboard blur, hidden document and disposal clear held keys', () => {
  const { win, doc, element } = surface(), state = createControlState();
  const dispose = bindKeyboard(element, state);
  emit(element, 'keydown', { code: 'KeyD' }); assert.equal(state.movement().x, 1);
  emit(win, 'blur'); assert.equal(state.movement().x, 0);
  emit(element, 'keydown', { code: 'KeyD' }); doc.hidden = true;
  emit(doc, 'visibilitychange'); assert.equal(state.movement().x, 0);
  emit(element, 'keydown', { code: 'KeyD' }); emit(win, 'keyup', { code: 'KeyD' });
  assert.equal(state.movement().x, 0);
  dispose(); emit(element, 'keydown', { code: 'KeyD' }); assert.equal(state.movement().x, 0);
});
test('pointer cancellation retains another held pointer and restores styles on cleanup', () => {
  const { element, win } = surface(), state = createControlState();
  const dispose = bindPointerButton(element, state, 'jump');
  emit(element, 'pointerdown', { pointerId: 1, button: 0 });
  emit(element, 'pointerdown', { pointerId: 2, button: 0 });
  emit(element, 'pointercancel', { pointerId: 1 }); assert.equal(state.pressed('jump'), true);
  emit(element, 'lostpointercapture', { pointerId: 2 }); assert.equal(state.pressed('jump'), false);
  emit(element, 'pointerdown', { pointerId: 3, button: 0 }); emit(win, 'blur');
  assert.equal(state.pressed('jump'), false);
  dispose(); assert.equal(element.style.touchAction, 'pan-y');
  emit(element, 'pointerdown', { pointerId: 4, button: 0 }); assert.equal(state.pressed('jump'), false);
});
test('diagonals are bounded and analog intent survives source release', () => {
  const state = createControlState();
  setMovement(state, 'stick', { x: .5, y: -.5 });
  state.set('key', 'right'); assert.equal(Math.hypot(...Object.values(state.movement())), 1);
  state.release('key'); assert.deepEqual(state.movement(), { x: .5, y: -.5 });
  assert.throws(() => state.set('bad', 'up', NaN), TypeError);
});
test('joystick dead zone, radius clamp and invalid geometry', () => {
  assert.deepEqual(joystickVector(0, 0, 50), { x: 0, y: 0 });
  assert.deepEqual(joystickVector(5, 0, 50), { x: 0, y: 0 });
  assert.deepEqual(joystickVector(100, 0, 50), { x: 1, y: 0 });
  assert.ok(Math.abs(joystickVector(25, 0, 50).x - .35 / .85) < 1e-10);
  assert.throws(() => joystickVector(0, 0, 0), RangeError);
  assert.throws(() => joystickVector(0, 0, 50, 1), RangeError);
  assert.equal(CONTROL_PRESETS.platformer.Space, 'jump');
  assert.equal(CONTROL_PRESETS.platformer.KeyW, undefined);
});
