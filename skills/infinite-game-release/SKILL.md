---
name: infinite-game-release
description: Prepare, submit, publish, or monitor an Infinite Games release on Google Play, Apple App Store, Steam, or itch.io. Use for release artifacts, store listings, public privacy policies, developer declarations, and store review handoffs.
---

# Release an Infinite Games game

Read the game's `AGENTS.md` and any existing release records. Work from the game repository. Establish the game, storefront, app identifier, version/build, track or branch, and requested finishing state from the developer's instructions and the account. Treat preparation, draft upload, review submission and public rollout as distinct actions. Use the authorization already given for the requested actions. Before a production submission, inspect the actual publishing settings and confirm that their effect matches the requested finishing state, including whether approval triggers automatic release.

## Prepare the candidate and listing

For new or revised listing images, follow [Store Listing Covers](../infinite-game-promotion-store/SKILL.md). Keep approved artwork and original gameplay captures available for each storefront.

1. Reuse the approved build when its identity and evidence match the target. Otherwise use [Android packaging](../infinite-game-build-capacitor/SKILL.md), [Electron packaging](../infinite-game-build-electron/SKILL.md), or the game's existing Apple build pipeline. Record the source revision, artifact checksum, app identifier, version/build number and supported device checks. Verify the release candidate with the [browser-first playtest workflow](../infinite-game-playtest/SKILL.md), plus the applicable installed-build checks. Use a store-ready artifact and keep signing credentials out of the release record.
2. Draft listing copy, features, release notes, screenshots, captions and required graphics from the actual build. Gather reviewer access instructions, support contact and links. Automatically select factual store answers that the shipping code, build configuration, permissions, dependencies and observed behavior establish. This includes ratings questionnaire answers, ads, purchases, account features and data disclosures. Use actual launch features, data flows and licenses as the source of truth. Flag only fields whose answer depends on missing facts or a developer decision.
3. Prepare and verify the game's public privacy-policy URL early. Reuse an approved existing page if it covers the release. Otherwise make a simple static Next.js app and deploy it to Vercel, or add a game-specific page to an existing authorized Next.js project. Follow the [privacy-site workflow](references/privacy-site.md) and finish the in-game policy link where required before the final build.

## Submit and verify

Read the selected platform's workflow alongside its current official docs.

- [Google Play](release/google-play.md)
- [Apple App Store](release/apple-app-store.md)
- [Steam](release/steam.md)
- [itch.io](release/itch-io.md)

Prefer the store's supported API or upload tool for repeatable operations, then use the authenticated store console for steps that need it. Reconcile existing drafts and uploaded builds by app ID, version and track before retrying. Use the correct existing listing for an update.

For future Google Play releases, use the game's GitHub Actions release workflow by default. A push of an authorized release tag should build, sign and submit the bundle from a GitHub-hosted runner using credentials stored in a GitHub Actions environment. If automation is missing, set it up as part of release preparation. Use Play Console for store steps that require it and verify the resulting status there. Follow the [Google Play CI/CD workflow](release/google-play.md#google-play-cicd).

Own the technical review even when another agent authored the code. Inspect the release source, resolved dependencies, enabled services, packaged permissions and behavior yourself. Answer evidence-backed store fields under the existing release authorization, without asking the developer to confirm technical facts the build establishes. Keep the supporting evidence in the release record.

Read the exact wording of policy and export declarations. Use the build to establish technical facts such as encryption use and rely on any applicable publisher determination for facts outside the build. Reuse applicable authorization and prior determinations when they cover the shipping release and the action. Ask only for unresolved publisher facts or consent required by the storefront or active tool, including any required action-time consent to binding terms. Gather known required approvals together where the applicable confirmation rules allow. When manual browser control is required, use the host's takeover flow and resume the tab after control is returned. Continue independent release work while awaiting a response.

For authorized ClayPulse releases, the developer grants standing authorization to accept the standard IARC Terms of Use on ClayPulse's behalf when needed to complete content ratings. Use that authorization without a separate routine confirmation wherever the storefront and active tool allow standing consent. If either requires fresh confirmation at the point of acceptance, obtain it there.

Immediately before submission, verify the app identity, selected build, destination track or branch, listing, live privacy URL, completed declarations and resulting release mode. Submit when authorized and then reopen the status page to verify the actual state. A draft, processing upload, pending review, approval and live release are different outcomes. If the developer asks to monitor to a specific state, keep checking until it is observed or an external action blocks progress. For rejection or validation failures, capture the store feedback and fix or resubmit within the authorized scope.

For ClayPulse public Google Play releases, target every country and region Play Console offers on the Production track, including Rest of World, unless the developer specifies narrower availability. Check for any markets Google blocks and verify when the targeting goes live. Keep the developer's chosen Managed Publishing setting and any separately configured private test targeting in place.

For a Google Play handoff to human review, follow the [verified post-submission sequence](release/google-play.md#google-play-automated-checks-and-human-review). Verify that the automated checks have cleared and record the production submission's status and details link.

Keep a resumable record under the game's established release directory. Record the build/hash, store app and release IDs, track, policy URL, submitted materials, observed status and time, and any human action still pending. Link the relevant store page or sanitized evidence in the handoff.
