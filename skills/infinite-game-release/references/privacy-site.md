# Public game privacy site

## Establish the facts

Inspect the shipping build configuration, app permissions, SDKs, network calls and enabled services. Record where saves live and whether the release sends account, analytics, crash, advertising, multiplayer, AI prompt, or other data to a server or third party. Account for optional network features that players can enable in the release. Record verified data categories, purposes, recipients, retention and deletion practices, operator identity and an approved privacy contact. Carry uncertain facts into the release draft for resolution before certifying store disclosures or publishing the policy. Use the operator's established wording and verified practices.

## Build and deploy

1. Reuse an authorized game or studio website when it can serve a durable, game-specific URL. Otherwise scaffold a small Next.js App Router project with a static `app/privacy/page.tsx` and deploy it to Vercel. On a shared site, use a stable route such as `/games/<slug>/privacy`. A plain responsive policy page with a descriptive title, game and operator name, effective date, clear sections and contact is sufficient. Keep the site free of unnecessary tracking and backend dependencies.
2. Build locally and check the page in a browser. Deploy the agreed production version to the authorized Vercel project or domain. Check the final HTTPS URL from a fresh signed-out browser context. It must load the intended text directly, without deployment protection or login. Verify links and readability on mobile. Record the exact live URL, source revision and deploy identifier.
3. Put the URL in the applicable console fields and add an accessible in-game link where required, such as Settings or About. Compare the published text, in-game disclosures and the store data forms against the same audited facts. Ensure the game links to its own policy in the release candidate.

When Vercel access is unavailable, still prepare and build the standalone policy and record its location and the exact hosting blocker. Keep the in-game policy, build validation and other console forms moving. Resume at signed-out HTTPS verification after an authorized deployment becomes available. A local file, an authenticated preview, and another app's policy cannot replace the required public game URL.

An alternate authorized host can serve the same standalone policy. For Codex Sites, keep the source and deployment scoped to the policy page. Use public access only when authorized and verify an unauthenticated HTTPS request returns the policy text, not a sign-in page. Record the source revision, deployment ID and exact live URL before saving the Play Console form.

Use the official [Next.js on Vercel guide](https://vercel.com/docs/frameworks/full-stack/nextjs) for deployment and the storefront reference for placement requirements.
