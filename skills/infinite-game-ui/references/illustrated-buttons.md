# Illustrated game buttons

Use ImageGen or the project's image generator to create artwork for gameplay, HUD and menu buttons. Pair each illustration with a short native text label underneath it. Follow the approved visual direction. Repeat an approved icon for the same action, and keep art readable at phone size. Record prompts, attribution, and selected assets in the game project.

Prefer packaged PNG or WebP icon assets over SVG paths embedded in component code. Export transparent backgrounds and match apparent size across neighboring icons. Keep the image decorative when the native label already names the action.

Generate aligned backplates or sprites for applicable interactions. Leave the label area empty for live text. Maintain one silhouette and hit target across the variants.

| State | Treatment |
|---|---|
| Rest | Default surface and action illustration |
| Pressed | Depressed art immediately on pointer or key down |
| Held | A distinct treatment or progress indicator while the input remains held |
| Selected | A persistent highlight for the equipped item, tab, or toggle |
| Disabled | Muted artwork and a native disabled control |
| Focused | A keyboard outline distinct from the other states |
| Busy or cooldown | A progress indicator for actions that require time |

Use at least 44 CSS pixels for touch targets. A hold state by itself conveys feedback. Bind it to a special action only when gameplay specifies one. Keep labels and accessibility names live, and keep decorative layers out of pointer handling. Reset press and hold on release, cancellation, scroll, dragging away, or loss of focus. Preserve native keyboard activation. A swipe in a tool carousel should scroll without equipping a tool.

Check the actual game at compact portrait and desktop widths. Test real mouse and touch presses, a sustained hold, cancellation, selected and disabled states, horizontal scrolling, and keyboard focus. Verify that the art, label, visible state, and dispatched action agree.

