---
name: infinite-game-build-electron
description: Bundle an Infinite Games game and its authoritative engine in Electron, compiling Windows, macOS or Linux installers without requiring system Node on the player's computer. Use for desktop game packaging and release preparation.
---

# Build a desktop game

Read the selected game's AGENTS.md and [packaging documentation](../../docs/PACKAGING.md). Run commands from that game's independent repository. Preserve existing desktop implementations unless migration is explicitly requested.

1. Inspect build scripts, `engine.project.json`, bootstrap content and approved application branding. Configure explicit redistributable input paths; do not copy the entire project or its developer saves.
2. Initialize with `npx infinite-games package init --target electron` and review `infinite-package.config.json`. Set a stable app ID and version. The reusable wrapper and locked tools live under `.infinite-native/electron/`; retain developer extensions on subsequent builds.
3. Run `npx infinite-games package doctor --target electron`. Build on the target operating system, locally or in CI. Default to host architecture; choose `--arch x64` or `--arch arm64` explicitly when needed.
4. Run `npx infinite-games package build --target electron --profile release`. The engine gate must pass before payload collection. The wrapper runs its bundled engine in a utility process, binds loopback, uses an ephemeral access key, and persists saves under the application's stable data directory.
5. Configure externally issued Windows or Apple signing credentials through the documented environment variables when available. Do not claim a generated self-signed certificate provides trusted desktop distribution. Without credentials, return the labeled unsigned installer and its remaining signing requirements.
6. Inspect the report and native smoke evidence. Return absolute clickable installer/report paths, identify unsigned artifacts, and distinguish successful compilation from installation, launch, audio, lifecycle and gameplay verification.

Never embed provider credentials or signing secrets in the renderer or payload. New UI and branding follow the project's design approval workflow. Publishing, notarization credential provisioning, store submission, and automatic updates are separate work; configured notarization may run during an authorized release build.
