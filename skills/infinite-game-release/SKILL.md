---
name: infinite-game-release
description: Prepare, submit, publish, or monitor an Infinite Games release on Google Play, Apple App Store, or Steam. Use for release artifacts, store listings, public privacy policies, developer declarations, and store review handoffs.
---

# Release an Infinite Games game

Read the game's `AGENTS.md` and any existing release records. Work from the game repository. Establish the game, storefront, app identifier, version/build, track or branch, and requested finishing state from the developer's instructions and the account. Treat preparation, draft upload, review submission and public rollout as distinct actions. Use the authorization already given for the requested actions. Before a production submission, inspect the actual publishing settings and confirm that their effect matches the requested finishing state, including whether approval triggers automatic release.

## Prepare the candidate and listing

1. Reuse the approved build when its identity and evidence match the target. Otherwise use [Android packaging](../infinite-game-build-capacitor/SKILL.md), [Electron packaging](../infinite-game-build-electron/SKILL.md), or the game's existing Apple build pipeline. Record the source revision, artifact checksum, app identifier, version/build number and supported device checks. Verify the release candidate with the [browser-first playtest workflow](../infinite-game-playtest/SKILL.md), plus the applicable installed-build checks. Use a store-ready artifact and keep signing credentials out of the release record.
2. Draft listing copy, features, release notes, screenshots, captions and required graphics from the actual build. Gather reviewer access instructions, support contact and links. Automatically select factual store answers that the shipping code, build configuration, permissions, dependencies and observed behavior establish. This includes ratings questionnaire answers, ads, purchases, account features and data disclosures. Use actual launch features, data flows and licenses as the source of truth. Flag only fields whose answer depends on missing facts or a developer decision.
3. Prepare and verify the game's public privacy-policy URL early. Reuse an approved existing page if it covers the release. Otherwise make a simple static Next.js app and deploy it to Vercel, or add a game-specific page to an existing authorized Next.js project. Follow the [privacy-site workflow](references/privacy-site.md) and finish the in-game policy link where required before the final build.

## Submit and verify

Use the [storefront workflows](references/storefronts.md) and current official docs for the selected platform. Prefer the store's supported API or upload tool for repeatable operations, then use the authenticated store console for steps that need it. Reconcile existing drafts and uploaded builds by app ID, version and track before retrying. Use the correct existing listing for an update.

The agent may select a policy or export declaration when the storefront permits delegated completion, the developer has authorized that declaration, and the developer's compliance determination applies to the shipping build. Reuse an applicable prior determination when the relevant facts and declaration are unchanged. Use code and build evidence to identify those facts and any changes. Hand over only fields with unresolved facts, missing authorization or a storefront requirement for personal confirmation, such as identity verification. When manual browser control is required, use the host's takeover flow and resume the tab after control is returned. While that step is pending, continue independent work such as preparing graphics, validating the build, drafting the privacy page and checking the release notes. Report the precise remaining dependency once independent work is complete.

Immediately before submission, verify the app identity, selected build, destination track or branch, listing, live privacy URL, completed declarations and resulting release mode. Submit when authorized and then reopen the status page to verify the actual state. A draft, processing upload, pending review, approval and live release are different outcomes. If the developer asks to monitor to a specific state, keep checking until it is observed or an external action blocks progress. For rejection or validation failures, capture the store feedback and fix or resubmit within the authorized scope.

For a Google Play handoff to human review, follow the [verified post-submission sequence](references/storefronts.md#google-play-automated-checks-and-human-review). Verify that the automated checks have cleared and record the production submission's status and details link.

Keep a resumable record under the game's established release directory. Record the build/hash, store app and release IDs, track, policy URL, submitted materials, observed status and time, and any human action still pending. Link the relevant store page or sanitized evidence in the handoff.
