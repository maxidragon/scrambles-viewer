<p align="center">
  <img src="assets/logo.png" alt="Scrambles Viewer" width="128">
</p>

# Scrambles Viewer

An app for viewing WCA scramble PDFs at a competition, on a phone or a laptop. Pick a
competition, load the TNoodle scrambles ZIP, and every PDF is matched to its round and
scramble set and laid out in schedule order — so the next set to scramble is always the
next one in the list.

There are two apps in this repository, doing the same job:

- **Mobile** — Expo (React Native) for Android and iOS, at the repository root.
- **Desktop** — Tauri 2 and React for macOS, Windows and Linux, in
  [`desktop/`](desktop/README.md).

The schedule ordering, PDF matching, event names and re-lock rules are written once in
`src/` and imported by both, so the two apps always agree on which PDF is which set.

## Download

The Android app is on
[Google Play](https://play.google.com/store/apps/details?id=com.maxidragon.scrambles.viewer).

All builds, the Android `.apk` included, are also on the
[releases page](https://github.com/maxidragon/scrambles-viewer/releases).
Mobile and desktop are released separately:

| App | Release tag | What's attached |
| --- | --- | --- |
| Android | `v1.2.3` | `.apk` |
| Desktop | `desktop-v1.2.3` | macOS `.dmg` (Apple silicon and Intel), Windows setup `.exe`, Linux `.AppImage` and `.deb` |

On Arch Linux the desktop app is also on the AUR as
[`scrambles-viewer-bin`](https://aur.archlinux.org/packages/scrambles-viewer-bin).

The desktop builds are not code-signed, so macOS and Windows warn on first launch;
[desktop/README.md](desktop/README.md#releases) explains how to get past it.

## Features

- **Competition search** — search the [WCA API](https://www.worldcubeassociation.org/api/v0)
  and load a competition's public WCIF (v2).
- **Schedule-ordered set list** — rounds are ordered by their scheduled start time,
  divided by competition day (in the venue's timezone), grouped by round, and expanded
  into one entry per scramble set. Fewest Moves and Multi-Blind rounds get one entry per
  attempt per set.
- **ZIP import** — pick the TNoodle scrambles ZIP; the PDFs inside are matched to the
  schedule by filename and extracted to app storage. The app reports how many of the
  PDFs it matched.
- **Password-protected viewing** — each set's PDF password is prompted for on open.
  Passwords are held in memory only and cleared when the viewer is closed; they are
  never written to disk.
- **Sets re-lock after 30 minutes** — moving to another set closes the one you left and
  starts its lock timer. Come back within 30 minutes and it is still open; come back
  later and the password is required again. The timer only runs while a set is closed,
  and it restarts each time you leave the set, so a set you keep returning to does not
  silently stay unlocked all day.
- **Viewer built for the venue** — on mobile: swipe between sets, landscape support, and
  the PDF opens zoomed in so scrambles are readable at arm's length. On desktop: arrow
  keys between sets, keyboard zoom, fullscreen, drag-and-drop of the ZIP, and **Lock
  all** to drop every passcode at once.
- **Split screen** — show two scramble sets at once, each pane with its own Prev/Next,
  passcode and zoom, so two scramblers can share one screen. Splitting opens the round
  that runs at the same time, if there is one. Always available on desktop; on mobile,
  on tablets only — side by side in landscape, stacked in portrait.
- **Offline after import** — the WCIF, the set list, and the extracted PDFs are stored
  locally, so the app works without a connection once the ZIP is loaded. `Sync` refetches
  the WCIF when the schedule changes.

## Mobile app

The rest of this section is about the Expo app at the repository root. For the desktop
app — running, building, releases, keyboard shortcuts — see
[desktop/README.md](desktop/README.md).

### Getting started

Requires Node.js 20+ and the Expo tooling.

```bash
npm install
npm start        # then press a / i, or scan the QR code
npm run android
npm run ios
```

The PDF viewer relies on native modules, so it does not run in Expo Go — use a
development build or one of the APKs below.

`npm install` also applies the fixes in `patches/` to the installed packages. If your npm
config sets `ignore-scripts`, run `npm run postinstall` yourself before building.

### Tests

`npm run typecheck` checks the TypeScript. The end-to-end tests are
[Maestro](https://maestro.dev) flows in `.maestro/`, run by `mobile-e2e.yml` on an Android
emulator against [dummy-wca](https://github.com/maxidragon/dummy-wca) instead of the real
WCA. To run them locally, with an emulator running and Maestro installed:

```bash
docker run -d -p 3000:3000 -e GENERATED_NAME="Scrambles E2E Open" \
  -e GENERATED_START_DATE=2026-11-14 -e GENERATED_DAYS=1 -e GENERATED_ROOMS=1 \
  -e GENERATED_COMPETITORS=20 -e GENERATED_EVENTS=pyram:1,333:1 maxidragon/dummy-wca:main
EXPO_PUBLIC_WCA_URL=http://10.0.2.2:3000 E2E_ALLOW_HTTP=1 npx expo run:android --variant release
.maestro/make-fixture.sh /tmp/scrambles.zip && adb push /tmp/scrambles.zip /sdcard/Download/
maestro test .maestro
```

`mobile-e2e.yml` holds the exact settings; keep the two in step.

### Building

Preview APK (EAS cloud build, `preview` profile in `eas.json`):

```bash
npx eas-cli build --profile preview --platform android
```

#### Releases

Publishing a GitHub release (tagged `v1.2.3`) runs `.github/workflows/release-apk.yml`:

1. reads the version from the tag and writes it to `expo.version`,
2. builds the APK on EAS and attaches it to the release,
3. commits the same version back to the default branch, so `app.json` in the repo
   always reflects the latest release,
4. unless the release is marked as a pre-release, builds an App Bundle and submits it to
   the Google Play closed testing track.

The tag is the single source of truth for the user-facing version — you don't need to
bump `app.json` by hand before tagging. `android.versionCode` is not stored in the repo
at all: `eas.json` sets `appVersionSource: "remote"`, so EAS increments it per build.

To set the version locally anyway:

```bash
node scripts/set-app-version.js 1.2.3
```

#### Google Play

The `production` profile builds an App Bundle and `eas.json` has a matching submit
profile pointing at the closed testing track (`alpha`):

```bash
npx eas-cli build --platform android --profile production --auto-submit
```

Every published `v*` release does this from CI (see above);
`.github/workflows/play-submit.yml` does the same on manual dispatch, for re-submitting
without a new release. Promoting a release from closed testing to production is done by
hand in the Play Console;
[docs/PLAY_STORE.md](docs/PLAY_STORE.md#promoting-a-release-to-production) describes it,
along with what the repo satisfies for Play and the Console setup.

## Project structure

Files marked *shared* are imported by the desktop app as well, and must stay free of
React Native and Expo imports.

```
assets/                   app icon, adaptive icon, favicon, logo (PNG + SVG source)
src/                      the mobile app
  types/wcif.ts           WCIF types                                          (shared)
  api/wca.ts              WCA API client (competition search, WCIF fetch)     (shared)
  store/                  competition context — persistence + in-memory passwords
  navigation/             stack navigator (Home / Viewer)
  screens/                HomeScreen (competition search included), ViewerScreen, AboutScreen
  components/             CompetitionSearch, PasswordModal
  utils/
    schedule.ts           WCIF schedule -> ordered scramble sets              (shared)
    pdfMatching.ts        scramble PDF filename -> scramble set               (shared)
    eventNames.ts         event ids -> display names and PDF filename spellings (shared)
    setLock.ts            when a closed set re-locks and needs its password again (shared)
    zipHandler.ts         ZIP picking, extraction, local PDF storage
scripts/
  set-app-version.js      writes expo.version into app.json (used by the release workflow)
desktop/                  the desktop app (Tauri 2 + React) — see desktop/README.md
docs/
  PLAY_STORE.md           Google Play release checklist
  specs/                  design specs for the desktop app (SPEC-001 to SPEC-005)
.github/workflows/
  release-apk.yml         Android APK and Google Play closed testing on v* releases
  play-submit.yml         Google Play submit, manually dispatched (fallback)
  mobile-ci.yml           mobile typecheck and Android bundle on PRs
  mobile-e2e.yml          mobile Maestro flows on an Android emulator, against dummy-wca
  desktop-ci.yml          desktop lint, typecheck, tests and cargo check on PRs
  desktop-release.yml     desktop installers and AUR package on desktop-v* releases
```

## How PDF matching works

TNoodle names each PDF after the event, round, and scramble set, optionally prefixed
with the competition name:

```
<Competition> - 3x3x3 Cube Round 1 Scramble Set A.pdf
3x3x3 Multiple Blindfolded Round 1 Scramble Set A Attempt 1.pdf
```

`pdfMatching.ts` pulls the event name, round number, scramble set letter, and attempt
number out of the filename and matches them against the sets built from the WCIF. The
event name in the filename does not always match the app's display name (TNoodle writes
`3x3x3 Multiple Blindfolded`, the app shows `3x3x3 Multi-Blind`), so `eventNames.ts`
keeps the alternative spellings per event id. The name has to end with the set letter or
attempt number: TNoodle's extra sheets reuse a set's name and add to it (the Fewest Moves
`... Attempt 1 - Scramble Cutout Sheet`), and those are not scramble sets.

If a competition's PDFs are named differently and some sets stay unmatched, that alias
list and the filename regexes are the place to look. Both apps use the same code, so a
fix there fixes both.

## Support

Scrambles Viewer is free, open source, and built in spare time between competitions.
If it saved you some hassle at the scrambling table and you'd like to chip in towards
its development, you can do that here:

- **[GitHub Sponsors](https://github.com/sponsors/maxidragon)**

Everything in the apps is free regardless, and the apps themselves never ask — there is no
donation prompt, no link, and nothing to dismiss. Asking happens here, on the repo, and
nowhere else. ([Why](docs/PLAY_STORE.md#6-donations-are-not-in-the-app).)

## Privacy

Neither app has accounts, analytics, or ads. The only network calls are to the public WCA
API; scramble PDFs and passwords never leave the device, and passwords are never written
to disk. See [PRIVACY.md](PRIVACY.md).

Scrambles Viewer is unofficial and not affiliated with or endorsed by the World Cube
Association.

## License

MIT — see [LICENSE](LICENSE).
