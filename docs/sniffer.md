# Sniffer

HamBench talks to a headless sniffer process over HTTP. **Preferences → Sniffer** chooses **where the sniffer program runs** (this computer or another host over SSH). **Radio → Sniffer** controls **capture only** (serial bridge). Enable **Radio Sniffer tab** in Preferences → Developer to open **Radio → Sniffer** on each card.

## Preferences → Sniffer (program)

1. **Sniffer runs on**
   - **This computer:** install directory, HTTP port, **Install**, status (installed version, running/not running), and **Open process log**. HamBench does **not** expose a Running switch here; Radio → Sniffer starts and stops the local sniffer with capture. Quitting the app stops a sniffer HamBench spawned for capture (`POST /api/sniffer/stop`, then graceful termination).
   - **Another computer over SSH:** host, port, install directory, start command, **Install**, and **Start on remote host** (start/stop over SSH). Status and version checks use the remote host. Switching back to **This computer** keeps the remote host/port/command in storage.
2. Local capture needs sniffer **0.1.1** or newer. Preferences warns when the installed copy is below that or older than the binary bundled in HamBench.
3. SSH uses key or agent authentication only (`BatchMode=yes`).

## Radio → Sniffer (capture)

A read-only line shows the current choice, for example `Sniffer: this computer · v0.1.1 · Change in Preferences`.

### This computer (local capture)

1. Pick the **Radio port** (USB programming cable) and refresh the list beside the selector.
2. Set **Baud / RTS / DTR** (defaults from the radio module).
3. **Start capture** starts the local sniffer if needed, creates the virtual port pair, and opens the bridge. Use **Sniffer virtual port** in Read/Write while capture runs.
3. **macOS / Linux:** PTY pair under `<install>/ports/vendor` (app / Read/Write) and `ports/sniffer` (sniffer computer port).
4. **Windows:** com0com pair (App port / Sniffer port in capture settings).
5. **Stop capture** tears down the bridge and saves the capture log.

### Another computer (remote bridge)

Same as before: **Computer port**, **Radio port**, baud, and the **Bridge ports** toggle. HTTP traffic uses the host configured in Preferences.

**Preferences → Serial ports** filters common macOS system devices from port lists (Computer/Radio on remote bridge, and programming ports on local capture).

## Capture files

Saved captures use kind `springfield-ham-radio-sniffer-capture` and include port metadata, coalesced `packets`, and SerialLogger `log` entries. Prefer `log` when comparing against driver serial logs from Read/Write.