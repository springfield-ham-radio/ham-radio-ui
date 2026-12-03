# Local sniffer capture (sidecar)

**Status:** accepted  
**Date:** 2026-12-02  
**Related:** [ham-radio-sniffer ADR 0001](https://github.com/springfield-ham-radio/ham-radio-sniffer/blob/main/docs/adr/0001-virtual-serial-ports.md)

## Context

Remote sniffer install/start over SSH and the Radio → Sniffer HTTP bridge already existed. Operators wanted the same capture workflow on the same computer as HamBench, with a virtual port for Read/Write while the sniffer owns the programming cable.

macOS lists only IOKit devices in HamBench port pickers; stock `serialport` 4.10.1 treats `IOSSIOSPEED` `ENOTTY` on PTY slaves as a hard open failure when the requested baud is non-zero. HamBench vendors a minimal macOS-only patch that ignores `nix::errno::Errno::ENOTTY` on `IOSSIOSPEED` (and related PTY ioctls such as `TIOCEXCL`/`tcflush`); the JS layer keeps the radio’s programming baud (the plugin rejects baud `0`). Sniffer 0.1.1+ treats computer-side modem failures as warnings. DTR/RTS ioctls on PTYs remain best-effort and are ignored when the path is classified as virtual.

In-process embedding of the sniffer `Session` inside Tauri remains attractive later but needs a cargo feature split and a master-fd `PortOpener` across two repositories (~1000+ lines).

## Decision

1. **Settings split.** Preferences → Sniffer owns the **sniffer program** (where it runs, install, version, HTTP port or SSH host). The top-level **Sniffer** tab (gated by Preferences → Developer → **Sniffer tab**) owns **capture only** (ports, bridge, start/stop) and works with **no radio card open**. There is no duplicate start/stop for the local sniffer in Preferences.
2. **Sidecar mode.** When **Sniffer runs on: This computer**, HamBench installs and supervises the bundled `ham-radio-sniffer` binary locally using native path checks and file copy (no login shell). Install-directory checks, bundled-binary copy, and `~` expansion run in Rust in-process on every OS; on Windows the profile comes from `USERPROFILE` or `HOMEDRIVE`+`HOMEPATH`, not `HOME` or WSL `bash`. **Start capture** auto-installs the bundled binary when the install directory is writable and the copy on disk is missing or older than the app bundle. The capture tab starts/stops that process with **Start capture** / **Stop capture**. HamBench spawns the Windows sniffer with no console window (`CREATE_NO_WINDOW`). Capture state (bridge, virtual port, HTTP/SSE polling) survives navigation away from the Sniffer tab until explicit **Stop capture**, start failure, or app quit teardown. HTTP for local capture uses loopback only. Remote SSH install and start/stop remain bash-over-`ssh`.
3. **Virtual pair.** On macOS and Linux, HamBench creates a bidirectional PTY pair with stable symlinks under `<install>/ports/vendor` (HamBench Read/Write) and `ports/sniffer` (sniffer `computerPort`). Slave device paths come from `ptsname` on the **master** fd (macOS and Linux). On Windows, the operator configures a virtual COM pair (com0com or Eltima VSPD) in capture settings.
4. **Tolerant open** for HamBench Read/Write applies only to canonical `/dev/pts/*` and `/dev/ttys*` paths: use the requested programming baud on open (not `0`), ignore DTR/RTS ioctl failures on PTYs. USB/COM paths are unchanged.
5. **Bridge start** sends `logFile`, `rts`, and `dtr` from the radio module. Do **not** send `bestEffortModem` for a real radio port.
6. **Quit behavior.** When HamBench spawned the local sniffer for capture, app exit calls `POST /api/sniffer/stop`, waits briefly, sends `SIGTERM` (or Windows `taskkill`), then force-kills only if needed. A sniffer already running before capture (or started externally) is left running unless HamBench spawned it for capture.
7. **Migration.** `sshEnabled: true` maps to **Another computer** (remote capture). `captureMode: local` or loopback host with SSH off maps to **This computer**. Remote host/port/command values are preserved when switching location.
8. **Deferred:** in-process sniffer embedding (option B).

## Consequences

- Bundled sniffer must be **≥ 0.1.1** for local capture (gate in the UI via `/api/health` `version`).
- Operators use **Sniffer virtual port** in Read/Write while capture runs.
- Vendor apps on macOS that only list `/dev/cu.*` may still be unable to see the virtual port; HamBench Read/Write is the supported path.
- CI and docs cover native supervision, pair lifecycle, PTY path resolution on macOS/Linux, and version gating.
- **Open capture file** uses the Tauri opener plugin’s `revealItemInDir` (included in `opener:default`), not `openPath`, so we avoid a broad `opener:allow-open-path` grant; failed reveals fall back to highlighting the captures directory.