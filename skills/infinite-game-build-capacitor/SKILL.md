---
name: infinite-game-build-capacitor
description: Wrap an Infinite Games client in Capacitor and compile Android APK or AAB artifacts, including persistent release signing and offline bootstrap content. Use for Android game packaging or preparation for release.
---

# Build an Android game

Run from the game repository, read its AGENTS.md, and use the installed shared engine's commands. Keep project ownership intact. See [packaging configuration and limitations](../../docs/PACKAGING.md).

If the game enables the [shared home screen](../../docs/PROJECT-LAYOUT.md#game-home-screen), use the mobile preview to verify that the engine credit is visible and Play responds to touch. Check the package report for [embedded engine attribution](../../docs/PACKAGING.md#engine-attribution).

1. Inspect `engine.project.json`, build scripts, bootstrap inputs, approved branding and `infinite-package.config.json`. Android offline play requires a browser-portable rules adapter and the shared `useGameSession` integration. Do not represent a remote web page wrapper as an offline game.
2. Initialize once with `npx infinite-games package init --target android`. Inspect the generated file declarations and set a stable app ID, release version/code and approved icons. Native files are reused; do not rewrite developer extensions. Use `--no-install` only when configuration without compilation is requested.
3. Run `npx infinite-games package doctor --target android`. Resolve missing pinned dependencies, JDK or SDK prerequisites using the diagnostics. SDK license acceptance belongs to the developer or an already configured build host; never imply a successful build while prerequisites remain missing.
4. Build with `npx infinite-games package build --target android --profile release`. Use `--format aab` when requested; APK is the default. The pipeline runs the build and required engine acceptance gate, then signs and verifies output. It generates a persistent key on the first release and stores credentials in the game-owned, Git-ignored `.infinite-private/signing/` directory. Never print passwords, commit credentials or replace an existing application's missing key. Offer the explicit `package signing-export --destination <private-external-directory>` command for backup.
5. Use `--verify-install` when a developer-selected device is connected and installation is in scope. Review the report and native smoke evidence. Installation alone does not verify touch gameplay, audio, lifecycle, updates or airplane-mode launch.
6. Return absolute clickable artifact paths and the build report. Distinguish build/signature/identity checks from native device testing, and state concrete blockers. Do not fall back from a failed release build to debug silently. Debug APKs use `--profile debug`.

Keep provider credentials on the generation server. Offline single-player saves stay local; multiplayer joins the host's separate authoritative session. New product UI, touch controls or branding follow the project's design-first workflow: select visuals and implement by default, with design previews and explicit review checkpoints when requested. Preparing artifacts does not authorize store submission.

For desktop ports, reported silent SFX or phone UI complaints, read [mobile verification lessons](references/mobile-verification.md) before claiming native readiness.
