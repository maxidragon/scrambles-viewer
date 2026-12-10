# Publishing to Google Play

The app is public on
[Google Play](https://play.google.com/store/apps/details?id=com.maxidragon.scrambles.viewer)
(production access granted December 2026, first production release 1.0.10). CI submits
every release to closed testing; promoting it to production is a Console step, described
in [Promoting a release to production](#promoting-a-release-to-production).

The rest of this page is the checklist the first release went through, split into what
is handled in code and what was done by hand in the Console. Keep it current: the code
requirements (target API level, 16 KB pages) move every year.

## Already handled in this repo

| Requirement | Where |
|---|---|
| App Bundle (AAB) — required for new apps | `eas.json`, `production.android.buildType: "app-bundle"` |
| Unique version code on every upload | `eas.json`, `production.android.autoIncrement: true` (default is `false`, which causes duplicate-versionCode rejections) |
| Target API level 36 | React Native 0.85 defaults to `targetSdk`/`compileSdk` 36 and `expo-build-properties` does not override it |
| 16 KB page size support | `io.legere:pdfiumandroid:1.0.32` ships 16 KB-aligned `.so` files (`p_align = 0x4000` on arm64-v8a and x86_64; 32-bit ABIs are exempt) |
| DEX obfuscation (Play flags anything under 25%), R8 optimization and resource shrinking | `app.json`, `expo-build-properties` `android.enableMinifyInReleaseBuilds` and `android.enableShrinkResourcesInReleaseBuilds`; `plugins/withAndroidR8Optimization.js` |
| No unnecessary storage permissions | `app.json`, `android.blockedPermissions` |
| Privacy policy text | [`PRIVACY.md`](../PRIVACY.md) |
| Adaptive + themed launcher icon | `app.json`, `android.adaptiveIcon` |

### About the blocked permissions

`react-native-blob-util` declares `READ_EXTERNAL_STORAGE` and `WRITE_EXTERNAL_STORAGE`
with no `maxSdkVersion` in its own manifest, and those merge into the final
`AndroidManifest.xml` even though the app never needs them: ZIPs come in through the
system file picker (SAF) and every extracted PDF is written to
`FileSystem.documentDirectory`, which is app-private. `android.blockedPermissions` strips
them with `tools:node="remove"` so the Play listing does not claim storage access.

`react-native-blob-util` also injects `WAKE_LOCK`, `ACCESS_WIFI_STATE` and
`DOWNLOAD_WITHOUT_NOTIFICATION` for its download manager, which this app does not use
either. They are left alone because they are "normal" permissions that do not show up in
the store listing, so blocking them is risk without benefit.

### About R8

No custom keep rules are needed. `pdfiumandroid` ships consumer rules for the classes its
native code looks up, `AndroidPdfViewer` uses no reflection, and `react-native-pdf`
detects a locked PDF from the exception message, which R8 leaves alone. If a PDF stops
opening in a release build only, look here first.

R8 optimization is on as well. The Expo template passes `proguard-android.txt` to R8,
which turns optimization off, and Play Console's Android vitals flags that.
`plugins/withAndroidR8Optimization.js` switches it to `proguard-android-optimize.txt`
during prebuild.

Resource shrinking is on too (`enableShrinkResourcesInReleaseBuilds`). The shrinker cannot
see the images React Native copies from `require()` into `res/drawable-*`, because the JS
bundle looks them up by name. The same plugin writes `res/raw/keep.xml`, which keeps every
resource whose name starts with `assets_` (the app's own images) or `node_modules_`
(images from libraries, such as react-navigation's back arrow). If an image goes missing
in a release build only, check that its resource name matches one of those patterns.

### Edge-to-edge warning

Play reports deprecated window APIs from anywhere in the bundle, and React Native's own
`StatusBarModule` and `WindowUtil` use them (`setStatusBarColor` and friends). The warning
carries no deadline and goes away only when those libraries move off the APIs, so it can
stay after a release even though this app never calls them itself.

## Play Console setup

### 1. Developer account

- $25 one-time registration fee, plus identity verification (D-U-N-S number as well if
  you register as an organization).
- **Choose the account type deliberately.** A *personal* account created after
  13 November 2023 must run a closed test with **12 testers opted in continuously for
  14 days** before it can even apply for production access. *Organization* accounts are
  exempt. This is the longest item on the list — start it first.

### 2. Upload key and signing

Let EAS generate the upload keystore (`eas build` prompts on first run) and enroll in
Play App Signing, which is mandatory for new apps. Back up the keystore:

```bash
npx eas-cli credentials
```

### 3. Service account for `eas submit`

1. In Play Console: **Setup → API access**, link a Google Cloud project, create a service
   account, and grant it *Release manager* on this app.
2. Download the JSON key to the repo root as `google-play-service-account.json` — the
   path `eas.json` expects, and already in `.gitignore`. Never commit it.
3. Submit:

```bash
npx eas-cli build --platform android --profile production
npx eas-cli submit --platform android --profile production   # closed testing track
```

EAS can create the *first* release itself; no manual AAB upload is needed.

The `production` submit profile targets the **closed testing** track (`alpha`, the API
name of Play's default closed track) with `releaseStatus: completed`, so a submitted
build goes out to testers as soon as Google's review passes. Promoting a release to open
testing or production is done in the Play Console, not by re-submitting the AAB.

In CI, publishing a GitHub release tagged `v1.2.3` submits automatically: the
`play-submit` job in `.github/workflows/release-apk.yml` runs after the APK job, sets the
version from the tag, and builds and submits in a single `eas build --auto-submit` call
so the binary submitted is the one just built. Releases marked as pre-releases are not
submitted. `.github/workflows/play-submit.yml` does the same on manual dispatch, for
re-submitting without cutting a new release. Both need two repository secrets:

- `EXPO_TOKEN` — already used by the APK release workflow;
- `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON` — the full contents of the service account JSON key.

The manual workflow builds whatever version `app.json` holds, which `release-apk.yml`
keeps in sync with the latest release tag.

### 4. Store listing assets

| Asset | Spec |
|---|---|
| App icon | 512 × 512, 32-bit PNG with alpha, ≤ 1 MB |
| Feature graphic | 1024 × 500, JPEG or 24-bit PNG, **no** alpha, ≤ 1 MB |
| Phone screenshots | 2–8, 9:16 or 16:9, 320–3840 px per side, ≤ 8 MB each |
| Tablet screenshots | ≥ 4 if you list tablet support (`ios.supportsTablet` is on; Android tablets are worth listing too) |
| App name | ≤ 30 characters |
| Short description | ≤ 80 characters |
| Full description | ≤ 4000 characters |

The listing screenshots are built in `assets/play-store-screenshots/`: raw captures go in
`raw/` (phone, portrait) and `raw-tablet/` (tablet, landscape), `frame.html` adds the
caption and device frame, and `render.sh` writes the uploadable 1080 × 1920 and
2560 × 1440 images to `out/` and `out-tablet/` with headless Chrome. Capture on an
emulator with System UI demo mode on, so the status bar shows 12:00 and no notifications.
Use a finished competition and a ZIP generated by TNoodle, never a ZIP that was used at
a real competition. The app reads the per-set passcode PDFs, so load the nested
*Computer Display PDFs* ZIP and take the passcodes from its `SECRET.txt`.

From **31 March 2026** Play renders listing icons with a 30% corner radius, so keep the
mark inside roughly 15–18% padding. `assets/logo.svg` is the source to export from.

Metadata policy: no emoji, no ALL CAPS, no "free" / "#1" / "best", and no
"download now"-style calls to action in the title or short description.

### 5. Declarations

- **Privacy policy URL** — required even though the app collects nothing. Point it at
  `PRIVACY.md` in the public repo, or enable GitHub Pages for a nicer URL.
- **Data safety form** — answer *no data collected* and *no data shared*: WCA data comes
  from a public API, ZIPs and PDFs never leave the device, and passwords are memory-only.
- **Content rating** questionnaire (IARC) — utility app, no objectionable content.
- **Target audience** — 13+; not designed for children.
- **Ads** — none.
- News, financial, health and government declarations — all no.

### 6. Donations are not in the app

Donation links live in the [repo README](../README.md#support) only. Nothing in the app
asks for money, links out to a donation page, or mentions sponsorship. The only outbound
link is the app's own Google Play listing, behind "Share app" and "Rate on Google Play"
on the About screen; the app does not link to the GitHub repo, because its README carries
the sponsor link. That keeps the review position as simple as it gets.

That is deliberate. Google Play's
[Payments policy](https://support.google.com/googleplay/android-developer/answer/9858738)
requires Google Play Billing for in-app digital transactions and exempts only
**"tax exempt donations"**. A donation to an individual developer is not tax-exempt, so
it falls outside that exemption, and in-app links to Patreon / Ko-fi / GitHub Sponsors
have been enforced against on exactly that basis — StreetComplete, a free open-source app
much like this one, was rejected for its in-app donation links and had to remove them
([streetcomplete#3768](https://github.com/streetcomplete/StreetComplete/issues/3768)).
Notably it was flagged for linking to a *project page that contained* donation info, not
just a payment page.

The December 2025 US programs (external content links / alternative billing, from the
Epic v. Google injunction) do not obviously help: they cover links **to purchase in-app
digital items**, which a donation is not, they apply to US users only, and from
1 October 2026 they carry reporting obligations and service fees.

Two things follow for the store listing:

- **Keep the donation link out of the listing text.** Linking to the GitHub repo is fine
  and normal for an open-source app, but do not put a sponsor link in the description.
- The privacy policy URL points at this repo, whose README does contain a sponsor link.
  That indirection is ordinary and low risk, but it is the reason not to add any further
  donation signposting on the Play side.

**If you later want donations inside the app**, the compliant route is a Google Play
Billing consumable ("tip jar") product, which means `react-native-iap`, a payments
profile, and tax setup — and it must not unlock any functionality, or it stops being a
donation and becomes a paid feature.

### 7. One content caution

The app handles official competition scrambles, so the listing must not imply WCA
endorsement. Do not use WCA marks in the icon, title, or graphics, and state plainly in
the description that the app is unofficial and not affiliated with the World Cube
Association.

## Release order (first release)

1. Register the account and get the closed test running with 12 testers — the 14-day
   clock only starts once the release is live and 12 testers have opted in.
2. Publish a GitHub release; CI builds it and submits it to closed testing.
3. Prepare listing assets and declarations while the 14 days run.
4. Apply for production access, then promote the release.

## Promoting a release to production

CI deliberately stops at closed testing, so testers get every version before the
public does. To ship a release:

1. Publish the GitHub release `v1.2.3` and wait for the `play-submit` job to finish and
   Google's review of the closed testing release to pass.
2. In Play Console: **Testing → Closed testing → Releases**, open the release, and click
   **Promote release → Production**.
3. Choose a **staged rollout** (around 20%) and send the change for review. The first
   production release also needs **Production → Countries/regions** filled in; later
   releases inherit it.
4. After a few days with no new crashes or ANRs in **Android vitals**, click
   **Increase rollout** to 100%. If something breaks, **Halt rollout** stops new installs
   of that version while a fix goes through closed testing.

Changes that need review (a promotion, a listing edit, new countries) show up in
**Publishing overview**; if managed publishing is on, they wait there until you click
**Send changes for review**.

## References

- [Target API level requirements](https://support.google.com/googleplay/android-developer/answer/11926878)
- [Meet Play's target API level requirement](https://developer.android.com/google/play/requirements/target-sdk)
- [Support 16 KB page sizes](https://developer.android.com/guide/practices/page-sizes)
- [Testing requirements for new personal accounts](https://support.google.com/googleplay/android-developer/answer/14151465)
- [EAS Submit for Android](https://docs.expo.dev/submit/android/)
- [eas.json reference](https://docs.expo.dev/eas/json/)
- [Expo app config reference](https://docs.expo.dev/versions/v56.0.0/config/app/)
- [Store listing best practices](https://support.google.com/googleplay/android-developer/answer/13393723)
