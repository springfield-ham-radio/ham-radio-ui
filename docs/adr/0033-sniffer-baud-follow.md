# Sniffer baud follow during Read/Write

**Status:** accepted  
**Date:** 2026-12-05  
**Related:** [ham-radio-sniffer ADR 0003](https://github.com/springfield-ham-radio/ham-radio-sniffer/blob/main/docs/adr/0003-live-baud-changes.md), [0032-local-sniffer-capture](./0032-local-sniffer-capture.md)

## Context

Kenwood TH-D74 and similar modules run clone traffic at 9600 baud for CAT handshakes, then `setBaudRate` / `port.update` switches the host port to 57600 for bulk transfer. With local sniffer capture, HamBench opens the virtual **app port** while the sniffer owns the programming cable on the **radio port**. Virtual pairs do not propagate baud, so the sniffer must change its UART when the driver changes rate on the app side.

Sniffer **0.2.0** adds `POST /api/sniffer/baud`, status fields `radioBaudRate` / `computerBaudRate`, capture `events[]` markers, and SSE `baud` events.

On macOS and Linux the app port is a PTY: `TauriNodeSerialPort` treats it as virtual and skips local `setBaudRate`, so baud follow must run **before** that early return, not only before `setBaudRate`.

## Decision

1. **`sniffer-baud-follow.ts`** holds capture-scoped registration (`vendorPath`, optional canonical path, `baseUrl`, start baud, sniffer version). `followSnifferBaud(path, baudRate)` posts `{ port: "both", baudRate }` when the open path matches. Registration is set from the Sniffer tab after local capture starts or re-attaches; cleared in `clearCaptureSession`.
2. **`TauriNodeSerialPort`** calls follow on **open** (before `watch` / `emit('open')`) and on **update** (before the virtual-path return). Failures reject open/update so the driver does not proceed at the wrong rate.
3. **Errors:** **404** from the baud endpoint marks the API unavailable for the capture session; throw when the rate differs from the last known radio rate, otherwise no-op. Health `version` gates UI hints only (not HTTP). 409, 500, timeout → explicit errors.
4. **UI:** Sniffer tab traffic list interleaves **BAUD** marker rows from SSE and from `log.events` after reload. Bridge diagnostics show live radio/computer baud when present.
5. **Bundled sniffer:** Release builds should pin the sniffer checkout once **v0.2.0** exists (`SNIFFER_REF` in `release-tauri.yml`); until then operators Install a 0.2.0+ binary manually.

## Consequences

- Remote SSH sniffer mode is unchanged (no local vendor port).
- Full page reload on Windows drops JS registration until capture is restarted or the tab re-attaches.
- CI unit tests mock HTTP; no desktop capture demo required in the agent PR.