# Game controls

Every gameplay type must plan **keyboard and mouse plus touchscreen** controls together. Optional gamepad support can extend that contract. A keyboard binding alone is not a complete playable interface. Record a game-owned action/binding matrix in `gameplay.md`, with the selected control layout in `UI.md` and its artifact revision and selection provenance in `DESIGN.md`, preserving any prior developer approvals.

## Available shared tools

Import from `@infinite-games/engine/client/controls`. These helpers are implemented, dependency-free and independent of Babylon rendering. They do not automatically retrofit existing clients or supply a styled joystick/HUD.

| Tool | Available behavior | Game responsibility |
| --- | --- | --- |
| `createControlState()` | Source-owned held actions, `value`, `pressed`, `movement`, `release`, `reset` | Map semantic intent to legal gameplay actions |
| `CONTROL_PRESETS.topDown` | WASD/arrows movement, E interact, Space primary | Touch joystick or D-pad plus labeled action buttons |
| `CONTROL_PRESETS.platformer` | A/D/arrows horizontal movement, Space jump, E interact | Horizontal touch pad and simultaneous jump button |
| `CONTROL_PRESETS.firstPerson` | WASD/arrows movement, Space jump, E interact | Mouse/touch look and primary-action bindings |
| `bindKeyboard(surface, state, bindings)` | Focused surface key down/up; skips editable fields; clears on blur, focus exit and hidden document | Focusable surface, pause/menu gating and cleanup |
| `bindPointerButton(button, state, action)` | Held mouse/pen/touch action with pointer capture, cancellation, blur and visibility release | Accessible label, keyboard activation, layout and pause reset |
| `joystickVector(dx, dy, radius, deadZone = 0.15)` | Radial dead zone, rescaled analog vector, radius clamp | Joystick element, pointer ownership and visual feedback |
| `setMovement(state, source, vector)` | Converts a screen vector into shared directional actions | Coordinate conversion and source release |

`state.movement()` returns a vector of length at most one, with positive Y down. Convert it explicitly to world axes; a side-view game usually consumes only X. Values are finite and clamped to [-1, 1]. Sources contributing to the same action use the strongest magnitude; opposite directions cancel. Releasing one source leaves other sources intact. Use unique Symbols for custom pointer/device sources. Keyboard adapters use key codes as sources, so attach only one keyboard adapter per state.

```js
import { createControlState, CONTROL_PRESETS, bindKeyboard,
  bindPointerButton, joystickVector, setMovement }
  from '@infinite-games/engine/client/controls';

const controls = createControlState();
// gameSurface has tabIndex=0; layout/styling belongs to the selected game UI.
const stopKeyboard = bindKeyboard(gameSurface, controls, CONTROL_PRESETS.platformer);
const stopJump = bindPointerButton(jumpButton, controls, 'jump');
const stickSource = Symbol('move-stick');
// In the owning joystick pointermove handler, relative to its center:
setMovement(controls, stickSource, joystickVector(dx, dy, radius));
// On pointerup/cancel/lost capture: controls.release(stickSource).
// Each simulation sample: translate controls.movement() and pressed('jump').
// Pause/disconnect: controls.reset(); unmount: stopKeyboard(); stopJump();
```

The bindings above represent **held state**, not an action dispatch loop. Detect false-to-true transitions for a single jump/interact, or use normal button clicks for discrete actions. Keyboard repeat must not enqueue repeated one-shot commands. Continuous movement samples intent at the game's existing fixed tick, sends changes and a neutral release through its normal authoritative action/receipt path, and respects the game's rate limits. Keep physics, permission checks and cooldowns in game rules; never write authoritative position from an input handler.

## Choose equivalent controls by input type

| Intent | Keyboard/mouse | Touchscreen |
| --- | --- | --- |
| Continuous movement | WASD/arrows | Analog joystick or four-way D-pad |
| Jump, interact, ability | Named key or mouse button | Labeled action button; usable while moving |
| Aim/look | Mouse position or relative mouse movement | Separate drag/look region or second stick |
| Fire/charge/block | Click or held button | Tap or held action button with explicit release |
| Select, target, place | Pointer selection/click | Tap target or tap preview then confirm |
| Drag, pan, rotate | Drag or appropriate keyboard alternative | Drag; reserve separate gesture regions |
| Zoom | Wheel or +/- | Pinch or visible +/- buttons |
| Menu, inventory, cancel | Escape/tab/key and focusable controls | Visible menu/back/cancel buttons |
| Dialogue/choice | Keyboard navigation and click | Tap accessible choices; scroll long text |

These are design templates, not additional implemented gesture adapters. No gameplay action may depend exclusively on hover, right-click, wheel, pointer lock or an undocumented gesture. Hover information needs tap/focus access. Touch aiming needs an explicit primary-action route so aiming does not accidentally fire or place objects. Camera gestures must not consume movement/action pointers.

Existing Babylon renderer adapters provide world presentation and game-specific callbacks; `client/motion.js` provides rendered motion interpolation, not a control abstraction. Native Pointer Events and semantic HTML buttons are the default browser building blocks. No third-party joystick library is bundled or required. Gamepad polling/bindings, gesture recognition, remapping persistence and styled control widgets are not implemented by this module.

## Guidelines for custom controls

1. Define semantic actions first: axis, held, one-shot, target/position or gesture. Record desktop and touch bindings, instruction labels, repeat/hold behavior, cancellation, menu availability and simultaneous-action requirements for every action. Define analog-to-digital thresholds for grid movement and hysteresis where needed.
2. Design desktop and compact portrait/landscape mockups before production UI. Show thumb reach, safe-area insets, joystick range, action groups, disabled/pressed states and unobscured gameplay. Select a direction and continue implementation by default under the three-pillar workflow. Show designs first when requested and honor explicit review checkpoints; retain game-owned styling.
3. Track each pointer ID separately. A movement thumb and action thumb must coexist. Capture the owning pointer, reject unrelated pointers, and neutralize input on pointer cancel, lost capture, focus/visibility loss, pause, disconnect and unmount. Recompute joystick geometry after resize/orientation changes. Discrete actions must not fire both from pointerdown and a synthesized click.
4. Limit `touch-action: none` and default-event suppression to control surfaces that need it. Preserve page/menu scrolling, browser zoom outside the game gesture region and editable-field typing. Focus the game intentionally; do not steal focus from forms. Hide decoration from hit testing.
5. Use semantic HTML controls with readable labels, visible focus and adequate spacing. Aim for at least 44 CSS-pixel touch targets. Provide keyboard equivalents for custom held buttons, clear instructions, left/right handed layouts when appropriate and remapping when supported. Do not infer available input solely from viewport width; hybrid devices can use touch and keyboard together.
6. Keep input adapters independent of rules, rendering and transport. Submit the same semantic action regardless of device and use existing prediction/reconciliation. Custom bindings must not bypass server validation or execute generated code from runtime content.
7. Optional gamepad support uses the same actions: document button/axis mapping, dead zones, disconnect neutralization, focus handling and prompts. Keyboard/mouse and touch remain required and must work without a gamepad.

## Acceptance and playtesting

Verify every action in the matrix in each input mode required by the game's [configured targets](PLAYTESTING.md#supported-devices). Cover diagonal speed, short taps, sustained holds, opposite directions, movement plus jump/fire, two independent pointers, drag outside bounds, cancellation, blur, hidden tab, pause/resume, editable fields, resizing, menu scrolling and cleanup/rebind. Check both committed gameplay and rendering; release must stop intent without dropping another active source.

Unit tests verify helpers, browser acceptance verifies integration, and active playtesting verifies the actual control experience. Touch emulation is useful but does not establish physical-device thumb comfort or latency; record real-device evidence separately and disclose untested hardware. Follow [playtesting](PLAYTESTING.md) before claiming a changed playable client is verified. This initial shared module has helper tests; existing games require their own integration and browser/touch evidence.
