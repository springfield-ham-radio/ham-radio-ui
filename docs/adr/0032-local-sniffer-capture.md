# Local sniffer capture (sidecar)

**Status:** accepted  
**Date:** 2026-12-02  
**Related:** [ham-radio-sniffer ADR 0001](https://github.com/springfield-ham-radio/ham-radio-sniffer/blob/main/docs/adr/0001-virtual-serial-ports.md)

## Context

Remote sniffer install/start over SSH and the Radio → Sniffer HTTP bridge already existed. Operators wanted the same capture workflow on the same computer as HamBench, with a virtual port for Read/Write while the sniffer owns the programming cable.

macOS lists only IOKit devices in HamBench port pickers; `serialport` 4.10.1 cannot open a PTY at a non-zero baud or drive DTR/RTS reliably on PTYs. Sniffer 0.1.1+ (virtual-port work on `main`) opens PTYs at baud 0 and treats computer-side modem failures as warnings.

In-process embedding of the sniffer `Session` inside Tauri remains attractive later but needs a cargo feature split and a master-fd `PortOpener` across two repositories (~1000+ lines).

## Decision

1. **Sidecar mode.** HamBench installs and supervises the bundled `ham-radio-sniffer` binary locally (no SSH bash scripts when Control over SSH is off). The UI speaks HTTP on loopback only for **Local capture**.
2. **Virtual pair.** On macOS and Linux, HamBench creates a bidirectional PTY pair with stable symlinks under `<install>/ports/vendor` and `ports/sniffer`. On Windows, the operator configures a com0com pair in settings.
3. **Tolerant open** for HamBench Read/Write applies only to canonical `/dev/pts/*` and `/dev/ttys*` paths: baud 0 on open, ignore DTR/RTS ioctl failures. USB/COM paths are unchanged.
4. **Bridge start** sends `logFile`, `rts`, and `dtr` from the radio module. Do **not** send `bestEffortModem` for a real radio port.
5. **Quit behavior.** When HamBench spawned the local sniffer, app exit calls `POST /api/sniffer/stop`, waits briefly, sends `SIGTERM` (or Windows `taskkill`), then force-kills only if the process is still alive. A sniffer that was already running before capture started is left running. Previously, a local sniffer started from Preferences could outlive the app (`nohup`/`disown`); that no longer applies to HamBench-managed local children.
6. **Deferred:** in-process sniffer embedding (option B).

## Consequences

- Bundled sniffer must be **≥ 0.1.1** for local capture (gate in the UI via `/api/health` `version`).
- Operators use **Sniffer virtual port** in Read/Write while capture runs.
- Vendor apps on macOS that only list `/dev/cu.*` may still be unable to see the virtual port; HamBench Read/Write is the supported path.
- CI and docs cover native supervision, pair lifecycle, and version gating.