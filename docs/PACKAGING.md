# Android and desktop packaging

The engine owns reusable packaging APIs, commands and native templates. A game owns its application identity, content declarations and initialized wrapper. Both build skills ship in the engine npm package; they are not automatically installed globally.

```sh
npx infinite-games package init --target android
npx infinite-games package doctor --target android
npx infinite-games package build --target android --profile release
npx infinite-games package init --target electron
npx infinite-games package build --target electron --profile release
```

`init --no-install` writes configuration/templates only. Repeat initialization preserves native files and application configuration. Tools are optional, pinned in each `.infinite-native/<target>/package.json` and locked with npm; run `npm ci` there to restore them. Commit wrapper source and lockfiles, but not build outputs or credentials. Template version mismatches fail explicitly; upgrade native sources deliberately, preserving developer extensions.

## Configuration

`infinite-package.config.json` version 1 contains:

| Field | Purpose |
| --- | --- |
| `appId`, `name`, `appVersion` | Stable reverse-domain identity, display name, semantic release version |
| `androidVersionCode` | Positive integer; increase for every Android update |
| `buildCommand` | Trusted local argv array, default `["npm","run","build"]`; no shell interpolation |
| `clientOutput`, `rulesEntry` | Compiled client directory and definition module exporting `definition` |
| `content`, `serverFiles` | Explicit project-relative redistributable files/directories |
| `icons` | Legacy project-relative icon paths. Prefer the shared game branding configuration below. |
| `engineEndpoint` | Optional public HTTPS generation service URL, without secrets |
| `android.format` | `apk` default, or `aab` |
| `electron.platform` | Optional constraint matching the current OS |

Initialization infers starter declarations. Review them: all bootstrap source hashes and chunks must be included, as must the compiled client. Never declare whole-project `.`. Symlinks, traversal, private credential files, developer data and saves are rejected. Use assets whose ownership or license permits release.

### Shared game branding

Set `branding` in `engine.project.json`:

```json
{
  "branding": {
    "directory": "public/brand",
    "icon": "game-logo.png",
    "androidBackground": "#fff1dc"
  }
}
```

Put one square PNG (256 to 2048 pixels) in that directory. Register the web build plugin in `vite.config.ts`:

```ts
import { gameBrandingPlugin } from '@infinite-games/engine/branding';

export default { plugins: [gameBrandingPlugin()] };
```

Vite serves the PNG from the public directory and publishes it as the favicon. Use `%GAME_BRAND_ICON%` to reference the same image in HTML. Engine package builds verify that the compiled client includes the source icon. Electron derives the platform application icon from the PNG and uses the PNG for its window. Existing Electron wrappers can pass `config.icons.window` from the packaged payload to `BrowserWindow` as the window icon. The Capacitor package build generates Android launcher images for all five densities and adaptive icons under Gradle's ignored build directory. Use `infinite-games package build --target android` to build with the shared icon. The optional Android background color defaults to white.

Games without `branding` keep their existing icon configuration.

The build runs the client build and the game's required `engine.project.json` E2E profile, regenerates the bootstrap manifest, and gates packaging with its fingerprint. The dedicated `packaging-fixture` acceptance suite is restricted to the engine test fixture; production games must retain their own supported acceptance profiles. Outputs and failure reports live in `release/<target>/<version>/`. Reports include checksums, tools, source fingerprint and signing/verification status. Native test results are never inferred from compiler success.

## Engine attribution

Edit `src/engine-branding.json` in the engine to change the watermark, display
name or GitHub URL, then rebuild the engine consumers and their distributables.
The [optional React home screen](PROJECT-LAYOUT.md#game-home-screen) uses the
same watermark as the runtime. During gameplay it is available as runtime and
Babylon scene metadata for inspection. The renderer does not draw it.

The bootstrap manifest records the engine name, watermark, package, version and
GitHub URL. The packager also writes these values
into the Electron app's internal package and runtime configuration, its payload
manifest, and `payload/infinite-games/engine/attribution.json` inside `app.asar`.
Android embeds them in `infinite-bootstrap.json` and
`infinite-games/engine/attribution.json` under the packaged web assets. APK and
AAB packaging verify that the nested attribution file is present.

New Electron wrappers open the exact attribution URL in the system browser.
For previously initialized wrappers, merge the attribution link handler from
the current Electron template while preserving game-owned extensions.

## Runtime modes

Android loads local HTML, bundled portable rules and bootstrap data. `useGameSession` automatically selects the wrapper's local transport for single player. Actions run through `createWorldRuntime` and are acknowledged after IndexedDB commits. Invalid actions and interrupted writes roll back receipts and state. Saves use schema version 1; unsupported versions fail rather than resetting. Rules upgrades require the adapter's existing `upgrade` hook. Visibility changes pause/resume the local clock without simulating background catch-up.

The local transport stores generation requests durably. Disconnection leaves available regions playable and requests pending. Packaging validates and browser-checks every declared bootstrap candidate, then records its content hash and acceptance receipt. A candidate with that matching receipt satisfies a request offline; otherwise a configured engine supplies compatible content and its candidate acceptance receipt. The local client requires the configured suite's passing receipt before publishing. `configureEngine` retains the existing endpoint/key settings. No provider credentials enter the APK. Downloads use hash-verified IndexedDB blobs in the WebView's private application storage; clearing application data removes local saves and cache.

`POST /api/local-generation` is an authenticated, origin-checked, rate-limited endpoint. It accepts version 1 `{game,rulesVersion,contentContract,target,seed,style,context}` within 16 KiB. The server uses its own skill/gameplay contract. Adapters opt in by implementing `localGenerationWorld(context, seed)`, reconstructing *validation state* from bounded generation context rather than accepting a player save. Existing `validate`/`publish` and configured candidate browser acceptance run before delivery. Responses are versioned, hashed content envelopes (up to 1 MiB), validated against the current local world before atomic publication. This initial bridge produces content data using bundled presentation assets; media generation continues to use the server's existing asset pipeline. Executable rule updates are not imported through this endpoint.

Passing `worldId` to `start(seed,name,worldId)` joins a remote multiplayer host. Local session/save keys remain separate. `resumeLocal()` returns to the retained local session. A disconnected host session never becomes local authority. Android hosting a Node engine is not supported.

Electron launches a bundled Node utility process and authenticated loopback server, including rules/content; system Node is unnecessary. A stable virtual HTTP origin keeps browser session storage across changing loopback ports. Saves use Electron's stable app-ID data directory. Its main process supplies loopback request authentication without exposing the key in renderer configuration. `engineEndpoint` supplies the default generation service; `INFINITE_GENERATION_SERVER` and `INFINITE_GENERATION_ACCESS_KEY` override it at runtime. `INFINITE_HARNESS_EXECUTABLE` takes precedence for a local harness. Generative play therefore extends the same local authoritative world. Remote connection settings select a separate multiplayer authority; local host worlds remain separate. Hosting over LAN requires a separately configured engine server and its existing origin/access-key controls. Live acceptance uses Playwright/Chrome on the host; a missing browser must fail candidate publication, not bypass validation.

## Signing and native verification

Capacitor 8 requires Node 22+, JDK 21+, Android platform 36 and build tools 36.0.0. Set `ANDROID_HOME` and, when needed, `JAVA_HOME`. Builds use the project's Gradle wrapper and can run headlessly. See [Capacitor prerequisites](https://capacitorjs.com/docs/getting-started/environment-setup).

Android release builds generate a persistent RSA keystore/password in `.infinite-private/signing/`, require Git exclusion, and restrict permissions. A non-secret tracked identity marker prevents silent replacement after key loss. Back up outside the project with:

```sh
npx infinite-games package signing-export --destination /private/backups/my-game-signing
```

The backup contains secrets. Restore both `release.jks` and `credentials.json`; reuse the same application identity. APKs are aligned and signature/package/version/offline entry verified. `--verify-install` performs `adb install -r` on a connected device; use a single selected device. AABs are signed and signature-checked but need bundle/device or store testing before installation can be claimed. Build/signing does not confer store approval.

Electron Forge produces an Infinity Atlas Setup EXE on Windows, DMG on macOS, and DEB/RPM on Linux, on matching hosts. Windows uses a checksummed NSIS 3.12 delivery package and an isolated Electron setup UI; it no longer uses the default Squirrel animation. Linux needs `dpkg` and `rpmbuild`; macOS needs Xcode tools. See [Electron distribution](https://www.electronjs.org/docs/latest/tutorial/distribution-overview).

### Infinity Atlas Windows setup

The approved E artwork is an installer background, with separate live controls. First run asks for an installation folder and shortcut choices; nothing is installed until **Install** is selected. Later launches of the same Setup executable show **Repair** and **Uninstall**, even when an installed executable is missing. Repair verifies the original payload and restores files/shortcuts. Uninstall asks for native confirmation, removes only recorded program files/shortcuts, and retains saved worlds/settings and unexpected user files. Setup blocks unsafe roots, links/junctions, overwriting unowned nonempty folders, downgrades, and changes while the application is running. Progress counts actual checked/copied/removed files.

Installations are per-user. Ownership is recorded in the chosen app folder and under `%LOCALAPPDATA%/InfiniteGames/Installers/<appId>/`. Windows Installed Apps receives uninstall/modify commands pointing to a cached original Setup executable. Saved worlds remain in the runtime's unchanged app-ID profile. The NSIS launcher first decompresses into a temporary directory, then shows the Atlas UI; it requires no separate Electron or Node installation. A missing ownership marker in an existing nonempty folder stops destructive maintenance; restore that marker or migrate explicitly rather than claiming the folder is safe to delete.

Install, repair and uninstall progress retain the Atlas artwork and use a traced infinity motif, stage rail, current file and completion seal. The central percentage is explicitly **current phase**, based on measured checked/copied/removed files or completed setup steps; it is not a time estimate or an invented overall percentage. Waiting for confirmation and rollback have no numerical percentage. Finalization reports shortcut/registration work, and the success state appears only after the operation promise completes. Reduced-motion settings disable the trace transition.

New initialized Electron wrappers use Atlas by default. Existing default Squirrel wrappers require an explicit migration, which preserves other developer additions:

```sh
npx infinite-games package upgrade --target electron
npx infinite-games package build --target electron --profile release
```

Custom maker configurations are not silently overwritten. The upgrade command reports when their maker needs manual integration. Atlas detects the previous default Squirrel installation and asks before replacing it; the app-ID save directory remains intact. Generated artifacts have a distinctive `Infinity-Atlas-Setup.exe` name. Older Squirrel installers are not transformed; use the newly built artifact.

`npm run test:installer` exercises file ownership, repair, cancellation/confirmation, rollback, save preservation and unsafe paths. `node --experimental-strip-types scripts/check-atlas-installer.ts` checks the packaged fixture's real setup UI in an isolated per-user test root and test registry key. The QA driver simulates responses to native confirmation dialogs and records that limitation; it never uninstalls a real game. Reusable TypeScript source and original background artwork are shipped under `templates/packaging/windows/`.

Windows signing: `INFINITE_WINDOWS_CERTIFICATE` (private PFX path) and `INFINITE_WINDOWS_CERTIFICATE_PASSWORD`. Apple signing: `INFINITE_APPLE_SIGN_IDENTITY`; notarization additionally uses `INFINITE_APPLE_ID`, `INFINITE_APPLE_PASSWORD`, and `INFINITE_APPLE_TEAM`. Keep them outside tracked files. Missing credentials produce labeled unsigned desktop artifacts; their report never calls them trusted signed releases.

Native QA must cover install/update, airplane-mode cold launch, restart persistence, renderer/input/audio, background/resume and reconnection. Touch readiness and player enjoyment require actual game/device playtesting, not this packaging fixture. New game/UI designs follow the workspace's design-first workflow: select visuals and implement by default, showing designs first and honoring explicit review checkpoints when the developer requests them.

## Library API

`@infinite-games/engine/packaging` exports `initializePackaging`, `checkPackagingEnvironment`, `buildPackage`, `readPackagingConfig`, `collectPackageFiles`, `ensureAndroidSigning` and `exportAndroidSigning`. Arguments are objects; commands use the same API. Browser-facing exports include `local-session`, `local-store`, `local-generation`, `client/session-transport` and `client/packaged-runtime`. `SessionTransport` defines info, start/resume, action, subscription, resource access, messaging, lifecycle and cleanup. The local transport is authoritative; the remote transport preserves host authority.
