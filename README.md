<p align="center">
  <img src="assets/logo.png" alt="Scrambles Viewer" width="128">
</p>

# Scrambles Viewer

An app for opening scramble PDFs at WCA competitions, on a phone, tablet or computer.
It lists the sets in schedule order and works offline once you've loaded the
competition and its TNoodle ZIP.

<p align="center">
  <img src="assets/play-store-screenshots/out/1.png" alt="Scramble sets listed in schedule order" width="24%">
  <img src="assets/play-store-screenshots/out/2.png" alt="Searching for a competition" width="24%">
  <img src="assets/play-store-screenshots/out/3.png" alt="Entering the password for a scramble set" width="24%">
  <img src="assets/play-store-screenshots/out/4.png" alt="An unlocked 3x3x3 scramble set" width="24%">
</p>

## Download

- **Android:** [Google Play](https://play.google.com/store/apps/details?id=com.maxidragon.scrambles.viewer)
  or the APK from [GitHub Releases](https://github.com/maxidragon/scrambles-viewer/releases) (`v*` tags)
- **macOS, Windows, Linux:** [GitHub Releases](https://github.com/maxidragon/scrambles-viewer/releases)
  (`desktop-v*` tags)
- **Arch Linux:** [`scrambles-viewer-bin`](https://aur.archlinux.org/packages/scrambles-viewer-bin) on the AUR

The desktop builds are unsigned, so macOS and Windows show a warning on
[first launch](desktop/README.md#releases).

## Usage

1. Search for your competition to load its schedule.
2. Select the ZIP from TNoodle. Don't rename the PDFs inside, because the app uses
   their names to match them to the schedule.
3. Open a set and enter its password. Swipe or use the arrow keys to move between sets.

If you come back to a set more than 30 minutes after leaving it, you'll need to enter
the password again. On tablets and desktop you can view two sets side by side.

## Development

The mobile app (Expo, React Native) is in the repository root and the desktop app
(Tauri, React) is in `desktop/`.

- [Mobile setup, tests and releases](docs/DEVELOPMENT.md)
- [Desktop setup, checks and releases](desktop/README.md)

## Support

If you find the app useful, you can [sponsor me on GitHub](https://github.com/sponsors/maxidragon).

## Privacy

The app only connects to the public WCA API. PDFs stay on your device and passwords
are kept in memory only. See the [privacy policy](PRIVACY.md).

Scrambles Viewer is unofficial and not affiliated with or endorsed by the World Cube
Association.

## License

[MIT](LICENSE)
