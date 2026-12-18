---
name: infinite-game-localization
description: Plan and implement offline localization in Infinite Game Engine games. Use for new games, new UI or narrative, adding languages, edition isolation and translation QA.
---

# Game localization

Start with a game-owned catalog and one shared resolver. Every player-facing string must use a stable label ID from the first playable build. Never author inline player copy in HTML, components, game logic, shaders, generated art or CSS. Include accessibility names, tooltips, loading states, errors, dialogue, plural forms, notifications, share cards and text on world objects.

## Source and runtime

1. Keep UTF-8 source labels in `app/locales/en.json`, keyed by meaning such as `shop.openAction`. Give ambiguous verbs and nouns separate keys. Put translations in sibling BCP 47 files such as `es.json`. Keep key names stable when wording changes.
2. Register catalogs once in a typed locale registry. Load shared labels and only the selected entry point's edition pack. Keep paid dialogue, hints and names under the paid content root. Never use a glob spanning every edition. Test the built demo for paid keys and strings.
3. Use the shared resolver in [client/localization.ts](../../client/localization.ts). Resolve saved choice, device preferences, then English. Persist the chosen code separately from gameplay. Apply lang and dir to the document. Re-render open UI and rebuild any text textures on language changes. Keep the selector accessible before gameplay and show language names in their own writing systems.
4. Keep game state, network payloads, save files and analytics language independent. Persist item IDs, message keys and values. Translate at presentation time. Never infer an action from rendered text. Keep user-entered text untouched.
5. Author whole messages with named parameters. Format numbers with Intl and select complete plural messages with the locale's plural rules. Do not concatenate translated fragments. Render text with textContent. Avoid HTML injection and machine translation at runtime.

```ts
import {createLabels} from '@infinite-games/engine/client/localization';
import en from './locales/en.json';
import es from './locales/es.json';
const ui = createLabels(en, {es}, [savedLocale, ...navigator.languages]);
document.documentElement.lang = ui.locale;
document.documentElement.dir = ui.dir;
price.textContent = ui.label('shop.price', {amount: cost});
```

## Add a locale

Copy the source keys into each applicable pack. Translate values with story context, character names and the game's terminology list. Preserve placeholders and deliberate punctuation. Add the code, native language name and font coverage to the registry and picker. Review machine-assisted translations with a fluent speaker. Check common variants, unsupported locale fallback and switching back after restarting offline.

## Release checks

Fail validation for missing, empty, extra or duplicate labels, mismatched placeholders, or paid text in a free edition. Require a label for every new visible string during review. Do not use a DOM translator for new UI. Test menus, one complete gameplay loop, save restoration, errors and accessibility in every language. Check narrow phones, wide desktop, long labels and RTL reading order. Keep physical movement, arrows that point at world objects and the 3D scene in world coordinates. Generate text-free art, then layer localized labels over it. Document exceptions and remaining review needs.
