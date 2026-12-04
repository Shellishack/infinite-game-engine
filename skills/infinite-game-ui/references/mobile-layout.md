# Mobile layout lessons from Deadledger

## Observed evidence and its limits

Deadledger's initial Android package retained its approved desktop layout using a fixed 1440px viewport and WebView overview fitting. The package compiled and landscape touch emulation exercised shooting, pause, reload and saves. It did not establish comfortable tap sizes or readable phone text: overview fitting scales the entire HUD, so CSS target dimensions alone can mislead. The permanent militia/utility sidebar also competes with the aiming area. The developer subsequently requested a friendlier mobile UI. No physical Android device or human thumb-comfort test was available.

An isolated mobile study proposes a compact combat HUD, visible Reload/Deploy/Pause actions and paused scrollable defense/shop panels. It retains the existing game art, targeting, costs and town-defense premise. After the developer explicitly instructed implementation, this layout was integrated in the actual game client and Android device-width build. Normal touch tests verified shooting/reload, paused purchases, prior-pause preservation, legal deployment/redeployment/fences, rejected-placement retry, sticky menu close controls and orientation resizing. Independent critics observed readable controls but small world labels/head targets, especially in portrait. Those findings remain separate from human enjoyment and physical-device acceptance.

## Decisions for the next port

- Use device-width, dynamic viewport height and safe-area insets for an approved responsive interface. Check target bounds at actual display scale; a 48px button in a 1440px page becomes about 32 screen pixels when the page fits a 960px-wide display. Prefer appropriately sized controls over enlarging the entire page indiscriminately.
- Separate urgent combat information from management decisions. Wave, ammunition, health/integrity and urgent alerts belong in the combat HUD; long gear/stat/resource lists may fit better in a drawer. Choose this per game rather than imposing Deadledger's layout on every gameplay type.
- Make every action reachable without hover or keyboard-only bindings, including reload, pause, settings, placement cancel, redeployment selection and failure recovery. Keep selected/disabled states and their reasons readable. Thumb-sized menus do not compensate for unreachable world targets.
- Reserve the gameplay region explicitly. Fit the complete legal aimable board or provide approved camera controls; cropping a background must not hide enemies, utilities or placement destinations. Recompute pointer-to-world transforms after resize/orientation changes and test edge targets in both render modes.
- Decide pause ownership before implementing drawers: record whether combat was already paused, suspend while managing, and restore the prior state on exit. Placement may intentionally resume a previously running fight, but must show its mode and a visible Cancel. A panel-closing touch must not also shoot or place behind it.
- Let menus scroll while gameplay pointer surfaces retain their needed touch behavior. Check safe areas, short landscape screens, portrait fallback, long prices/localized text and OS/browser back behavior. Do not disable scrolling or pinch gestures across the whole application without a game-specific reason.

## Acceptance evidence

Review approved landscape and portrait studies before production changes. Test the compiled native candidate through normal touches: start, target edges, reload, deployment/redeployment, management purchases/repair, rejected actions and recovery, pause/close, upgrade/result choices and settings. Check both rendering modes and desktop regression. Capture screen dimensions, effective page scale, target rectangles and input coordinates, not merely a screenshot at an assumed phone width.

Separate packaging success, touch emulation, Android WebView/device behavior, audible sound, lifecycle/update/save behavior and human comfort/enjoyment. Record missing device access plainly. Build/signature checks and a `played` audio counter cannot substitute for listening or prove the phone interface is usable.

## Implementation findings

When an affordable action is far down a catalog, focusing the first enabled purchase button can scroll a newly opened mobile shop to the bottom. Put an always-available close control at the start, keep it visible while scrolling, and verify initial scroll position through normal menu opening. Preserve placement mode until an authoritative success receipt; rejection should let the player retry clear ground, and duplicate taps while a placement is pending should not place twice. Update touch instructions on pointer leave as well as hover, since lifting a finger may dispatch pointerleave. Observe the canvas element with ResizeObserver when moving HUD space outside it; window resize alone does not cover every layout change.

## Developer correction: preserve desktop parity

The developer subsequently rejected the reduced mobile HUD: the desktop UI is the baseline and mobile should change layout/hints only. Audit the full desktop inventory before adapting it: status values, contextual hints, weapon/ammo display, every defense action and resource dependency, all catalog entries and stats, renderer controls, audio/volume, overlays and pause behavior. Reuse the same components/action paths and reflow/scroll them; hiding a section or relocating all settings behind Pause is not automatically an acceptable adaptation. Compare accessible controls and complete catalog content on desktop and phone layouts, and exercise the same actions. Do not change resume behavior merely because the screen is small. The first mobile study and its approval were not proof of functional parity; preserve this later correction when applying the case study.

## Fullscreen is independent of feature parity

A later developer correction clarified that restoring desktop features must not allocate layout panels beside/below the battlefield. Keep the canvas at viewport bounds and position HUD/menu overlays over it. Verify identical canvas bounds before/after opening defense, shop and options; verify no document overflow. Scroll long menus internally. Responsive layout changes overlay placement, size and expansion, not the game's viewport allocation. Retain all desktop actions/statuses in overlays. Preserve this latest correction over the earlier reflow/stacking example.

## Obstruction evidence from a real phone screenshot

A later 1280×500 Android screenshot still showed excessive HUD obstruction despite a full-viewport canvas. Canvas-size checks alone missed this. The correction uses a collapsed combat HUD (Menu/status and reload/ammo), retains the full desktop feature set in an expandable paused menu, expires notices and hides decorative foreground weapon/idle hints during mobile combat. Tests now measure persistent HUD screen coverage (2.3% at 1280×500, approximately 4.5% at 844×390 and 4.2% in portrait), test access to expanded functions and normal touch actions, and retain screenshots. Tighter framing must still contain the complete legal ground and largest actor silhouettes. Native Android system-bar immersion is a separate host concern: compile the Activity change and distinguish it from a rebuilt, device-tested APK. Do not rebuild installers without the developer's explicit request.
