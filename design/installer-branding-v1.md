# Installer branding proposal — revision 1

Status: awaiting explicit human approval. This is an isolated HTML design study, not production installer UI.

## Experience

Keep the existing Windows Squirrel installation process, replace its default green animation with an Infinite Games Engine branded loading splash, and brand the Setup executable icon. No new wizard, fabricated percentages, or pretend controls. Successful installation continues to use the existing native installer lifecycle.

## Visual direction

Use the Infinite Games website's established dark/mint identity as a reference: background #090d10, foreground #eff4f1, secondary text #8b999e, accent #9bf7d5. Create engine-owned vector artwork around the infinity symbol rather than copying website assets between repositories. System UI typography keeps the installer assets independent of downloaded fonts. Use a restrained indeterminate loading segment and a readable engine name.

## Message and scope

“Your next world starts here.” communicates the product direction without claiming that a hosted model, account or subscription is being installed. The status says only “Installing…”. Do not attribute detailed native install stages to an animation that cannot observe them.

After approval, package the approved splash and icon as reusable engine-owned branding assets, configure Electron Forge/Squirrel's loadingGif and setupIcon, preserve game-specific overrides, update existing initialized fixture wrappers explicitly, rebuild the Windows installer, and verify the branding embedded in its artifacts. No gameplay, app-renderer UI or mobile installer changes are proposed.

Reference: ../skills/infinite-game-editor/references/three-pillars.md. Approval must name revision 1 and cover the Windows splash, setup icon and reusable default branding before production wiring.
