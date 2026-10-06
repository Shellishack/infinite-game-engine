# Community chunks: the third content source

The shared runtime supports bootstrap/pre-generated content, cached/community content, and live harness generation. Community reuse supplies stories, content templates and compatible art without another generation request. Chunk and trunk refer to the same generated/loading unit here.

## Library pages

The new co-op clients expose **Menu → Community library** and a standalone `/community` page. Browse/search, check compatibility, inspect content and creator notes, download package files, prepare an export preview, publish a reviewed package, or import into a world. The standalone game page is read-only; open the library from the game menu to publish/import as its host.

Art-only imports stage a replacement pack for the existing preview/accept/rollback flow. Content imports allocate fresh region identities and entrances. Imports preserve player equipment, scores, progression and existing world facts. Creator playthrough notes are provenance; they do not replay another player's rewards or become recipient history.

## Local/LAN and remote sharing

By default, game servers share the engine's `.community/` library and keep their own `.data/community-cache/`. Set `INFINITE_COMMUNITY_DIRECTORY` to choose another shared library directory.

From `engine/`, `npm run community` starts the standalone depot at `http://127.0.0.1:8797`. For LAN access, configure `HOST=0.0.0.0`. The depot serves a browse/download/upload page. HTTP publishing requires `INFINITE_COMMUNITY_PUBLISH_TOKEN`; no token is printed or sent to game browsers automatically.

On other game hosts, set `INFINITE_COMMUNITY_URL` to the depot's address. A host authorized to publish may also set `INFINITE_COMMUNITY_PUBLISH_TOKEN`. Provider and publisher credentials remain server-side. Packages downloaded from a depot are verified and cached locally before use.

This is a local/LAN service with remote-server support. A publicly operated service, individual accounts, verified creator identities and moderation operations are not provisioned. Display names are self-declared.

## Package contract

Files use `.igchunk.json` with `format: "infinite-games-chunk"`, `version: 1`, a SHA-256 content ID and a payload containing metadata (title, description, author, tags and license), compatibility (game ID, rules version, content contract and gameplay hash), optional reusable content, optional hash-verified embedded media, and optional reviewed notes.

The content ID covers canonical payload JSON. Media is decoded using the same PNG/GLB/WAV validator as harness output. Packages exclude saves, sessions, private state and executable fields. The current format does not execute downloaded code or agent scripts; those require the separately versioned isolated behavior runtime.

The gameplay hash records provenance. Compatibility uses the declared game/rules/content contract and receiving-world validation, so harmless documentation edits need not prevent reuse. Core logic comes from the project's local `gameplay.md` and bootstrapped implementation; third-party packages never replace that design authority.

## Runtime selection

Pre-generated content may be declared in `engine.project.json` as `bootstrapChunks: [{target, file}]`; paths remain inside the game project. When community reuse is enabled, content jobs check compatible packages before the harness. If no reusable content exists and live generation is disabled, the job fails explicitly. Reuse is opt-in and does not replace published chunks silently.

## APIs

Game hosts: `GET /api/community/catalog`, `GET /api/community/packages/:id`, and host-authenticated `POST` operations for `preview`, `export`, `publish`, `upload` and `import`. Session tokens stay in request bodies and never enter packages.

Depot: `GET /api/library`, `GET /api/library/packages/:id`, and publisher-token-authenticated `POST /api/library/packages`. Packages are immutable; changed content or metadata creates a new ID.
