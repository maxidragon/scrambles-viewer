# Development

This page covers the mobile app in the repository root. For the desktop app, see
[desktop/README.md](../desktop/README.md).

## Setup

CI uses Node.js 24.

```bash
npm install
npm start        # then press a for Android or i for iOS
npm run android  # or build and run directly
npm run ios
```

The native PDF viewer doesn't run in Expo Go, so you need a development build.

`npm install` also applies the fixes in [`patches/`](../patches/). If your npm config
sets `ignore-scripts`, run `npm run postinstall` before building.

## Tests

`npm run typecheck` checks the TypeScript.

The end-to-end tests are [Maestro](https://maestro.dev) flows in [`.maestro/`](../.maestro/).
They run against [dummy-wca](https://github.com/maxidragon/dummy-wca) instead of the real
WCA. To run them locally you need Docker, `adb`, Maestro and a running Android emulator:

```bash
docker run -d -p 3000:3000 -e GENERATED_NAME="Scrambles E2E Open" \
  -e GENERATED_START_DATE=2026-11-14 -e GENERATED_DAYS=1 -e GENERATED_ROOMS=1 \
  -e GENERATED_COMPETITORS=20 -e GENERATED_EVENTS=pyram:1,333:1 \
  -e GENERATED_SEED=1 maxidragon/dummy-wca:main
EXPO_PUBLIC_WCA_URL=http://10.0.2.2:3000 E2E_ALLOW_HTTP=1 npx expo run:android --variant release
.maestro/make-fixture.sh /tmp/scrambles.zip && adb push /tmp/scrambles.zip /sdcard/Download/
maestro test .maestro
```

CI runs the same flows in [`mobile-e2e.yml`](../.github/workflows/mobile-e2e.yml). If you
change the settings there, update them here too.

## Android builds

To build a preview APK on EAS:

```bash
npx eas-cli build --profile preview --platform android
```

## Android releases

Publishing a GitHub release tagged `v1.2.3` runs
[`release-apk.yml`](../.github/workflows/release-apk.yml), which:

1. takes the version from the tag, so there's no need to edit `app.json` first,
2. builds the APK and attaches it to the release,
3. commits the version to `app.json` on the default branch,
4. submits an App Bundle to Google Play's closed testing track, unless the release is
   marked as a pre-release.

EAS increments `android.versionCode` remotely. To set the version by hand, run
`node scripts/set-app-version.js 1.2.3`.

To resubmit to Google Play without a new release, run
[`play-submit.yml`](../.github/workflows/play-submit.yml) manually, or:

```bash
npx eas-cli build --platform android --profile production --auto-submit
```

Promoting a release to production is
[a manual step in the Play Console](PLAY_STORE.md#promoting-a-release-to-production).

## PDF matching

TNoodle names each PDF after the event, round and set, sometimes with the competition
name in front:

```
<Competition> - 3x3x3 Cube Round 1 Scramble Set A.pdf
3x3x3 Multiple Blindfolded Round 1 Scramble Set A Attempt 1.pdf
```

[`pdfMatching.ts`](../src/utils/pdfMatching.ts) matches these names to the sets that
[`schedule.ts`](../src/utils/schedule.ts) builds from the WCIF. The name must end with
the set letter or attempt number, which excludes extra sheets such as
`... Attempt 1 - Scramble Cutout Sheet.pdf`.

If a PDF doesn't match, check the event spellings in
[`eventNames.ts`](../src/utils/eventNames.ts) first. TNoodle's names can differ from the
ones the app shows.

## Shared code

The desktop app imports the WCA client, WCIF types, schedule, PDF matching, event names
and set lock rules from `src/`. Keep those modules free of React Native and Expo imports.
