# itch.io release workflow

## Account and draft

1. Open the [Creator Dashboard](https://itch.io/dashboard) in the publisher's account. Reuse the existing project for an update. If GitHub sign-in reports that the email already belongs to an itch.io account, sign in to that account directly, then link GitHub under **Settings → Connected accounts** if requested.
2. Check **Settings → Email addresses** for verification before uploading the game file. If the address is unverified, request the verification email and continue preparing the draft while verification is pending. Refresh the editor and retry the upload after verification. A stale error banner can remain after a successful retry. Check for the completed file row before uploading again.
3. Choose **Create new project** for a first release. Use **Games** and **Downloadable** for an APK. Set the title and URL slug, short description, genre, and supported tags. Set **Release status** to **In development** for Early Access. Select **No payments** if the intended release is free without a donation prompt. Save as **Draft** first to get an editable project and enable the Public option. [Creator setup](https://itch.io/docs/creators/getting-started) · [Visibility and access](https://itch.io/docs/creators/access-control) · [Pricing](https://itch.io/docs/creators/pricing)

## Build and upload

1. For Android, follow the [Android build workflow](../../infinite-game-build-capacitor/SKILL.md) with `package build --target android --profile release --format apk`. Verify the signed APK, app ID, version name and code, and required assets. Record the SHA-256 hash and whether installation was tested. Preserve the release signing identity for future updates. When the itch.io APK and the Play-distributed APK have the same app ID and incompatible signing identities, players cannot update one over the other. Explain that on the page if both editions exist. [Android signing](https://developer.android.com/studio/publish/app-signing)
2. Add a cover sized for the project card. The editor recommends 630 × 500. Add three to five screenshots from the shipping game, a short release description, and install notes. Complete **AI generation disclosure** from the actual build and listing materials. Check the saved disclosure and any tags for conflicting claims, such as a leftover `no-ai` tag on an AI-assisted project. [Creator quality guidelines](https://itch.io/docs/creators/quality-guidelines#ai-disclosure)
3. In **Uploads**, choose **Upload files**, select the signed APK, and wait for **Success** on the uploaded file. Keep its type **Executable**, enable **Android**, and make sure **Hide this file and prevent it from being downloaded** is clear for the intended public download. Save and verify the file and platform survived the save.

For repeatable updates, [butler](https://itch.io/docs/butler/pushing.html) can push a clean staging directory containing the verified APK to an existing `account/project:android` channel. An update on a public channel can become downloadable as soon as upload finishes, so check the destination, access settings, and release authorization before pushing. Use the project editor for page settings and visibility. For a separate browser-playable edition, follow the [HTML5 upload guide](https://itch.io/docs/creators/html5).

## Publish and verify

1. When authorized to go live, select **Public** under **Visibility & access** and save. Review any visibility options against the intended audience. Apply the [release skill's declaration and consent guidance](../SKILL.md#submit-and-verify) if the account presents a new declaration or agreement.
2. Open the public project page and verify the expected title, Android platform label, download button, and versioned filename. Confirm indexing separately if the developer asks for discoverability. The public page and itch.io search visibility are different checks. Record the URL, project slug, artifact hash, signing certificate fingerprint, visible status, and any device coverage gaps. [Search and browse eligibility](https://itch.io/docs/creators/search-and-browse)

The first Android release of [Plushie Clean](https://shellishack.itch.io/plushie-clean) verified this workflow through a public page listing its 0.5.8 APK. APK identity and signature checks passed. Physical-phone installation was unverified for that release.
