# Approved installer: E — Infinity Atlas

Human approval: “I like E. Please do E”. Recorded on 2026-10-08.

Approved reference: infinity-atlas.png, revision 4. Scope: customized Windows setup UI in the infinity-shaped cartographic art direction, manual installation with a folder/shortcut choice, existing-installation Repair/Uninstall, confirmation, and retention of saved worlds/settings. This supersedes the earlier generic wizard and Squirrel splash proposals.

Implementation: separate generated background artwork from functional, accessible controls. Keep the installer deliverable distinct from a standalone engine application: packaged games retain their real application name and identity. Use NSIS to deliver the self-contained, sandboxed Electron setup UI; do not expose arbitrary filesystem or shell commands to the renderer.

The production artwork at templates/packaging/windows/assets/infinity-atlas.png was derived using the built-in image_gen tool from the approved E concept, preserving the infinity terrain composition, dark topographic texture, mint edges and separate UI space. The source concept remains unchanged.

Follow-up request: “I also need a fancy custom install/uninstall/repair progress UI”. The progress extension retains the approved E direction: traced infinity motif, stage rail, current-phase file percentage, live relative file detail, and completion seal. File counts come from the backend; confirmation and rollback use no invented percentage. The progress screenshots are browser captures of production renderer code with simulated events for visual review; the native QA driver separately validates real events for every operation.
