---
name: infinite-game-build-electron
description: Bundle an Infinite Games game and its authoritative engine in Electron, compiling Windows, macOS or Linux installers without requiring system Node on the player's computer. Use for desktop game packaging and release preparation.
---

# Build a desktop game

Read the selected game's AGENTS.md and [packaging documentation](../../docs/PACKAGING.md). Run commands from that game's independent repository. Preserve existing desktop implementations unless migration is explicitly requested.

If the game enables the [shared home screen](../../docs/PROJECT-LAYOUT.md#game-home-screen), check that Play enters gameplay and the engine credit opens its GitHub destination in the system browser. Inspect the packaged [engine attribution](../../docs/PACKAGING.md#engine-attribution).

1. Inspect build scripts, `engine.project.json`, bootstrap content and approved application branding. Configure explicit redistributable input paths; do not copy the entire project or its developer saves.
2. Initialize with `npx infinite-games package init --target electron` and review `infinite-package.config.json`. Set a stable app ID and version. The reusable wrapper and locked tools live under `.infinite-native/electron/`; retain developer extensions on subsequent builds.
3. Run `npx infinite-games package doctor --target electron`. If an existing default Windows wrapper still uses Squirrel, run `npx infinite-games package upgrade --target electron` to migrate it to the approved Infinity Atlas wizard; preserve developer extensions and inspect any custom-maker migration diagnostic. Build on the target operating system, locally or in CI. Default to host architecture; choose `--arch x64` or `--arch arm64` explicitly when needed.
4. Run `npx infinite-games package build --target electron --profile release`. The engine gate must pass before payload collection. The wrapper runs its bundled engine in a utility process, binds loopback, uses an ephemeral access key, and persists saves under the application's stable data directory.
5. Configure externally issued Windows or Apple signing credentials through the documented environment variables when available. Do not claim a generated self-signed certificate provides trusted desktop distribution. Without credentials, return the labeled unsigned installer and its remaining signing requirements.
6. Inspect the report and native smoke evidence. On Windows verify manual Install, existing-install Repair, confirmed Uninstall and save/settings retention in an isolated test installation. Return the distinctly named new `Infinity-Atlas-Setup.exe`, not an older Squirrel artifact. Return absolute clickable installer/report paths, identify unsigned artifacts, and distinguish successful compilation from installation, launch, audio, lifecycle and gameplay verification.

Never embed provider credentials or signing secrets in the renderer or payload. New UI and branding follow the project's design-first workflow: select visuals and implement by default, with design previews and explicit review checkpoints when requested. Publishing, notarization credential provisioning, store submission, and automatic updates are separate work; configured notarization may run during an authorized release build.
