# HamBench

Desktop app for amateur radio memory and live CAT. Read and write radios, edit channels, keep a portable channel library, log contacts, and sniff clone-protocol traffic. A Kenwood TM-D710 card also has a receive-only APRS tab for the control-head COM port ([docs/aprs.md](docs/aprs.md)).

The **Radio** page has a title band under the main nav: **Radio**, a live status line (`N open · M connected`, or `No radios open`; **M** counts cards whose CAT or APRS link is up, including KISS waiting), a **?** help icon, the Tabs/Tile toggle, and **Add radio**. When several cards are open in Tabs layout, open-radio pills sit on the first row under the header; a compact connection-state icon appears on a pill when that card is not idle (hover for CAT or APRS detail). **Radio → Read from Radio** (`Cmd/Ctrl+Shift+D`) with no card open asks for a model and serial port, then opens a temporary guest clone that is not saved under Preferences. The same command is on the Radio page when no card is open. With a card open, it reads into that card. **Save radio** in the guest card header adds it under **Preferences → Radios** with the same name, model, baud rate, and port, and keeps the open memory and undo history. It does not save the channels; use **Save memory file** (the floppy, `Cmd/Ctrl+S`) for that. **Add radio → New radio…** on the Radio page (or **New radio** when no card is open) saves a radio without leaving for Preferences. It also appears under **Preferences → Radios**. **Radio → Write to Radio** is `Cmd/Ctrl+Shift+U`. **File** keeps memory files and **Show Backups**. If a card shows **· Unsaved changes**, HamBench asks before you close that card, read or open memory over the edits, remove its radio in **Preferences → Radios**, or quit the app.

Docs: [User guide](https://springfield-ham-radio.github.io/ham-radio-docs/guide/) · [Developer docs](https://springfield-ham-radio.github.io/ham-radio-docs/developer/) · In-repo: [channels](docs/channel-library.md) · [log](docs/log.md) · [map](docs/map.md) · [reference](docs/reference.md)

## Downloads

Installers for macOS (Apple Silicon and Intel), Windows, and Linux are on [GitHub Releases](https://github.com/springfield-ham-radio/ham-radio-ui/releases/latest).

| System | Download |
| --- | --- |
| macOS Apple Silicon | `HamBench-X.Y.Z-macOS-Apple-Silicon.dmg` |
| macOS Intel | `HamBench-X.Y.Z-macOS-Intel.dmg` |
| Windows | `HamBench-X.Y.Z-Windows-x64.exe` and `HamBench-X.Y.Z-Windows-x64.msi` |
| Linux x64 | `HamBench-X.Y.Z-Linux-x64.AppImage`, `HamBench-X.Y.Z-Linux-x64.deb`, and `HamBench-X.Y.Z-Linux-x64.rpm` |
| Linux ARM64 | `HamBench-X.Y.Z-Linux-arm64.AppImage`, `HamBench-X.Y.Z-Linux-arm64.deb`, and `HamBench-X.Y.Z-Linux-arm64.rpm` |

Packaged release builds check that page for updates on launch. Local and development builds show **Local** in the header (with the package version and git commit in Preferences → Updates) and do not check for updates. See [Installing](#installing) before the first open. macOS and Windows warn because these builds are unsigned.

## Installing

### Unsigned builds

HamBench is a hobby project. The release builds are not signed with an Apple Developer ID, they are not notarized, and they are not signed with a Microsoft Authenticode certificate. Those certificates cost money, and this project does not have them yet. Gatekeeper and SmartScreen warn on purpose. The download is intact.

You can build the app yourself. Follow [Development](#development), then run `yarn tauri:build`. A build from source is unsigned too, so the steps below still apply.

### macOS

Open the disk image that matches your Mac and drag HamBench to Applications. The bundle name is `HamBench.app`. Gatekeeper then says the app is damaged or can’t be opened. That message is the quarantine flag on the copy you just dragged over.

In Terminal:

```sh
xattr -dr com.apple.quarantine /Applications/HamBench.app
```

Open HamBench from Applications.

You can also try to open the app once, then choose **System Settings → Privacy & Security → Open Anyway**.

### Windows

Starting the `.exe` or the `.msi` brings up **Windows protected your PC**. Choose **More info**, then **Run anyway**.

To clear the downloaded file first, right-click it, open **Properties**, and check **Unblock**. In PowerShell, from the folder that contains the installer:

```powershell
Unblock-File .\HamBench-*-Windows-x64.exe
Unblock-File .\HamBench-*-Windows-x64.msi
```

### Linux

Make the AppImage executable, then run the one for your machine:

```sh
chmod +x HamBench-*-Linux-*.AppImage
./HamBench-*-Linux-x64.AppImage
```

On 64-bit Raspberry Pi OS, run `./HamBench-*-Linux-arm64.AppImage` instead.

Install a `.deb` or `.rpm` from the directory that contains the download. The leading `./` makes apt and dnf use that file:

```sh
sudo apt install ./HamBench-*-Linux-x64.deb
sudo dnf install ./HamBench-*-Linux-x64.rpm
```

On Raspberry Pi OS, use `sudo apt install ./HamBench-*-Linux-arm64.deb`. The arm64 `.rpm` installs the same way with dnf.

The `.sig` files on the release are Tauri updater signatures used by the in-app updater. Package managers ignore them, so you do not need a `.sig` file to install.

## Development

Node.js 26.13.0 Lithium (see `.nvmrc`) and Yarn 4.18.0 via Corepack. Official Node.js 26 binaries do not include Corepack, so install Corepack 0.36.0 into that Node prefix before enabling it. Rust and [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) are required.

```bash
npm install -g corepack@0.36.0
corepack enable
yarn install
yarn tauri:dev
```

Debug builds register `tauri-plugin-mcp-bridge` on `127.0.0.1` and scan ports 9223–9322. Release builds leave the plugin out. [@hypothesi/tauri-mcp-server](https://www.npmjs.com/package/@hypothesi/tauri-mcp-server) drives `yarn tauri:dev` over that loopback WebSocket. Start a driver session on the port the dev process logs at startup (usually 9223).

Radio-module settings icons must come from the bundled Lucide set in [docs/module-icons.md](docs/module-icons.md). HamBench does not call Iconify at runtime.

## License

MIT. Copyright (c) 2026 Bryan Hunt. See [LICENSE](LICENSE).
