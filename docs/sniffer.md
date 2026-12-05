# Sniffer

HamBench talks to a headless sniffer process over HTTP. **Preferences → Sniffer** chooses **where the sniffer program runs** (this computer or another host over SSH). The top-level **Sniffer** tab (app header) controls **capture only** (serial bridge). Enable **Sniffer tab** in Preferences → Developer; no open radio card is required.

## Preferences → Sniffer (program)

1. **Sniffer runs on**
   - **This computer:** install directory, HTTP port, **Install**, status (installed version, running/not running), and **Open process log**. Install and status use native Rust checks (not a login shell). **Start capture** on the Sniffer tab copies the bundled binary into the install directory when it is missing or older than the copy shipped with HamBench, so you do not need a separate Install step before capture on a new machine. HamBench does **not** expose a Running switch here; the **Sniffer** tab starts and stops the local sniffer with capture. Quitting the app stops a sniffer HamBench spawned for capture (`POST /api/sniffer/stop`, then graceful termination).
   - **Another computer over SSH:** host, port, install directory, start command, **Install**, and **Start on remote host** (start/stop over SSH). Status and version checks use the remote host. Switching back to **This computer** keeps the remote host/port/command in storage.
2. Local capture needs sniffer **0.1.1** or newer. Preferences warns when the installed copy is below that or older than the binary bundled in HamBench.
3. SSH uses key or agent authentication only (`BatchMode=yes`).

## Sniffer tab (capture)

Open **Sniffer** in the app header. A read-only line shows the current choice, for example `Sniffer: this computer · v0.1.1 · Change in Preferences`. The tab keeps its own radio port, baud, RTS, and DTR (defaults 9600 with RTS/DTR asserted) and remembers the last values. An open radio card may prefill those fields as a convenience only.

### This computer (local capture)

1. Pick the **Radio port** (USB programming cable) and refresh the list beside the selector.
2. Set **Baud / RTS / DTR** (defaults from the radio module).
3. **Start capture** starts the local sniffer if needed, creates the virtual port pair, and opens the bridge. Capture keeps running while you use other tabs or open Read/Write dialogs (the header **Sniffer** tab shows a **●** badge while capture is active). Use **Sniffer virtual port** in Read/Write while capture runs; HamBench opens that PTY with the same programming baud you choose in the dialog (not baud `0`).
3. **macOS / Linux:** PTY pair under `<install>/ports/vendor` (app / Read/Write) and `ports/sniffer` (sniffer computer port).
4. **Windows:** virtual COM pair — com0com or Eltima VSPD (App port / Sniffer port in capture settings).
5. **Stop capture** tears down the bridge and saves the capture log. **Open capture file** reveals the JSON in Finder or Explorer (or opens its folder). Leaving the Sniffer tab does not stop capture.

### Another computer (remote bridge)

Same as before: **Computer port**, **Radio port**, baud, and the **Bridge ports** toggle. HTTP traffic uses the host configured in Preferences.

**Preferences → Serial ports** filters common macOS system devices from port lists (Computer/Radio on remote bridge, and programming ports on local capture).

## Capture files

Saved captures use kind `springfield-ham-radio-sniffer-capture` and include port metadata, coalesced `packets`, and SerialLogger `log` entries. Prefer `log` when comparing against driver serial logs from Read/Write. When the sniffer supports live baud (0.2.0+), `log` may also include a top-level `events` array with `type: "baud"` markers (not mixed into `SEND`/`RECV` entries).

## Baud changes during Read/Write (local capture)

While **Start capture** runs on this computer, point Read/Write at the **Sniffer virtual port**. If the radio module switches baud during clone (for example Kenwood TH-D74 at 9600 then 57600), HamBench calls the sniffer `POST /api/sniffer/baud` on the app port **before** the driver changes rate, and once after open so the radio-side UART matches the programming baud you chose.

- The request uses `port: "both"`. On POSIX virtual ports the sniffer may record `applied: false` for the PTY side while still updating the real radio port.
- The Sniffer tab **Traffic** list shows **BAUD** rows when the sniffer emits SSE `baud` events or when markers are present in the capture log.
- Sniffer **0.2.0** or newer is required for baud follow. An older installed copy returns 404 from the baud API; HamBench shows an Install prompt. If the rate already matches, open at the programming baud may still succeed.