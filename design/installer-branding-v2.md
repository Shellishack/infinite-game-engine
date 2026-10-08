# Windows setup wizard — revision 2

Status: awaiting explicit approval of this revision. Supersedes the splash-only revision 1. No production installer changes have been made.

Keep the Infinite Games dark/mint infinity branding in a sidebar, with familiar Windows-native controls for the installation and maintenance actions.

First installation: choose a per-user installation folder, select shortcut options, click Install explicitly, then see native installation progress and a completion page with an optional Launch action. Cancellation before install writes nothing. Do not display fake progress percentages.

Already installed: identify the application's stable app ID and registered installation, display its version and location, and offer Repair or Uninstall. Repair reinstalls application files/shortcuts while retaining worlds/settings. Uninstall requires confirmation, removes only the recorded application installation and shortcuts, retains worlds/settings, and is registered in Windows Installed Apps. Keep maintenance available when the application executable is missing. Require closing a running application before changing its files.

Use NSIS for the Windows wizard, retaining Electron Forge for application packaging and the existing macOS/Linux targets. Add explicit maintenance pages rather than assuming that a standard NSIS template provides Repair. Detect legacy Squirrel installations during migration; preserve the existing app-ID save directory and require confirmation before replacing the registered legacy installation. Prevent downgrades from an older installer and distinguish an update from a same-version repair.

After approval, implement and validate fresh install, repair after removing a test application file, uninstall, cancellation, repeat launch, and save preservation in an isolated test installation. Rebuild with a distinctly named new installer artifact so the old green Squirrel Setup.exe is not mistaken for the new one. Package the wizard template/branding in the engine library for future game builds, with game-owned product names and stable identities. Do not label the technical game fixture as a standalone production engine application.

Approval scope: the branded Windows wizard layout, manual installation controls, maintenance/confirmation screens, and NSIS replacement. No game gameplay or renderer UI changes.
