# Sniffer

HamBench can record serial traffic between the app and your radio while you clone channels or run Read/Write. A small **sniffer** program owns the programming cable, mirrors bytes on a second port, and streams packets to HamBench over HTTP.

For install paths, screenshots, and troubleshooting beyond this page, use the [HamBench user guide](https://springfield-ham-radio.github.io/ham-radio-docs/guide/).

Turn on the header **Sniffer** tab under **Preferences → Developer**. You do not need an open radio card to use it. The page header shows capture connection status: green **Capturing** while a bridge is running and reachable, red **Capture fault** when capture is running but the API is not responding (the fault tooltip is kept; sniffer version is appended there when known), and neutral **Disconnected** when idle or stopped. Packet count appears in the header subtitle while capturing, not in the tooltip. Mode help is on **?**; **Save capture** is a secondary header action. Bridge **Running** / **Stopped** in the body uses the same connection badge styling as the header.

## Local sniffer vs remote sniffer

HamBench splits sniffer setup into two places:

| | **Preferences → Developer** (where the program runs) | **Sniffer** tab (capture) |
| --- | --- | --- |
| Purpose | Install the sniffer binary and choose **this computer** or **another computer over SSH** | Start/stop the serial bridge and view traffic |
| Local | HTTP port, **Install**, status, **Open process log** | **Radio port**, baud, RTS/DTR, **Start capture** / **Stop capture** |
| Remote | **Host**, **Port** (HTTP), **SSH port**, install path, start command, **Install**, **Start on remote host** | **Computer port**, **Radio port**, baud, **Bridge ports** (start/stop capture) |

### When to use local sniffer (**Sniffer runs on → This computer**)

Choose this when HamBench and the USB programming cable are on the **same Windows, macOS, or Linux machine**.

1. **Preferences → Developer:** leave **Sniffer runs on** as **This computer**. Set the install directory and HTTP port if needed. Run **Install** once (or let **Start capture** copy a newer bundled binary automatically).
2. **Sniffer** tab: pick **Radio port**, set **Baud / RTS / DTR**, then **Start capture**.
3. In **Read** or **Write**, choose the **Sniffer virtual port** while capture runs (not the raw radio COM port).
4. **Stop capture** saves the JSON log; **Open capture file** reveals it in Finder or Explorer.

Local capture needs sniffer **0.1.1** or newer. Preferences warns when the installed copy is older than the binary bundled in HamBench or below that minimum.

HamBench starts the local sniffer when you start capture. When you quit the app, HamBench stops only a sniffer process **it started for capture** (after `POST /api/sniffer/stop`, then graceful termination). A sniffer you started outside HamBench keeps running. There is no separate **Running** switch under Preferences for local mode.

**macOS / Linux:** HamBench creates a PTY pair under the install directory — **Sniffer virtual port** for Read/Write (`ports/vendor`) and a sniffer-side path (`ports/sniffer`). You normally only pick **Radio port** in the UI.

**Windows:** HamBench does not create COM ports for you. Pair a virtual COM duo with third-party software, then enter the names in **App port (Windows COM)** and **Sniffer port (Windows COM)** (see below).

### When to use remote sniffer (**Sniffer runs on → Another computer over SSH**)

Choose this when the programming cable is attached to a **different machine** (for example a Linux box in the shack) but you run HamBench on your laptop.

**Physical wiring:** the USB programming cable stays on the **remote host** (**Radio port**). A second **debug serial cable** runs from the computer where you run HamBench to a serial port on the remote host — that remote port is **Computer port** in the UI (“Debug cable between the computer and the sniffer”). HamBench does not open serial ports on your laptop for remote capture; it talks to the sniffer over HTTP/SSH while the sniffer bridges **Computer port** and **Radio port** on the remote machine.

1. **Preferences → Developer:** set **Sniffer runs on** to **Another computer over SSH**. Fill in **Host**, **Port** (sniffer HTTP, default `3010`), **SSH port** (default `22`, used for every `ssh`/`scp` call), install directory, and the remote start command. Run **Install** and use **Start on remote host** to control the sniffer process. Authentication is SSH key or agent only (no password prompts).
2. **Sniffer** tab: pick **Computer port** (debug cable on the remote host), **Radio port** (programming cable on that host), and baud. Turn **Bridge ports** **on** to start the remote serial bridge (same role as **Start capture** in local mode); turn it **off** to stop and save the capture log. The JSON capture file is written on the **remote host** at the sniffer's default log path (not on the computer running HamBench). After the bridge stops, **Open capture file** copies that log over SSH into the app data folder and reveals the local copy.
3. HTTP traffic for status, packets, and bridge control targets the host configured in Preferences.

Switching back to **This computer** keeps your remote host settings saved for later.

**Preferences → Serial ports** hides common macOS system devices from port lists used on the Sniffer tab.

## Windows virtual COM pairs

On Windows you must install a virtual serial port driver and create a **pair** of COM ports:

| Option | Cost | Secure Boot |
| --- | --- | --- |
| [com0com](https://sourceforge.net/projects/com0com/) | Free | Often **fails**: unsigned driver, Device Manager **Code 52** (“Windows cannot verify the digital signature”). |
| [Eltima Virtual Serial Port Driver (VSPD)](https://www.eltima.com/products/vspdxp/) | Commercial (trial available) | **Works** with Secure Boot left **on**. |

**Do not disable Secure Boot** to make com0com load. Use Eltima VSPD or another signed driver instead.

After you create the pair:

1. **App port (Windows COM)** — HamBench and Read/Write open this port (for example `COM10`).
2. **Sniffer port (Windows COM)** — the sniffer opens the other end of the pair (for example `COM11`).
3. **Radio port** — the real USB programming cable (for example `COM6`).

### Tested example (Windows)

These labels match a working lab setup:

| Field in HamBench | Value |
| --- | --- |
| **App port (Windows COM)** | `COM10` |
| **Sniffer port (Windows COM)** | `COM11` |
| **Radio port** | `COM6` |

VSPD pairs COM10 ↔ COM11; the sniffer bridges COM11 to the traffic on COM6 while HamBench uses COM10 in Read/Write.

## While capture is running

Capture keeps running while you use other tabs or open Read/Write dialogs. The header **Sniffer** tab shows a **●** badge while capture is active. Leaving the Sniffer tab does **not** stop capture.

The read-only line at the top of the Sniffer tab shows your current choice, for example `Sniffer: this computer · v0.2.0 · Change in Preferences`. Radio port, baud, RTS, and DTR on the tab are remembered; an open radio card may prefill them as a convenience only.

## Capture files

Saved captures use kind `springfield-ham-radio-sniffer-capture`. They include port metadata, coalesced `packets`, and SerialLogger `log` entries. Prefer `log` when comparing against driver serial logs from Read/Write.

When the sniffer supports live baud (**0.2.0** or newer), the file may also include a top-level `events` array with `type: "baud"` markers (not mixed into ordinary `SEND`/`RECV` lines).

## Baud changes during Read/Write (local capture)

Some radios switch baud during clone (for example Kenwood TH-D74 at 9600 then 57600). With local capture, point Read/Write at the **Sniffer virtual port**. HamBench asks the sniffer to match the radio-side UART **before** the driver changes rate on the app port, and once after open so the first programming baud is correct.

- Sniffer **0.2.0** or newer is required. Run **Install** under **Preferences → Developer** if HamBench warns that baud follow is unavailable.
- If the installed sniffer is too old, the baud API returns **404**. HamBench shows an install prompt. If the rate already matches, opening at your chosen programming baud may still work.
- The Sniffer tab **Traffic** list shows **BAUD** rows when the sniffer sends live baud events or when markers are present in the capture log.

## How it works

Implementation details for contributors:

- **Local mode:** install directory, version checks, and process status use native Rust in the Tauri shell (not a login shell). **Start capture** may copy `ham-radio-sniffer` from the app bundle when the installed copy is missing or older. **Remote mode:** install/start/stop, capture fetch, and health checks run over SSH with `BatchMode=yes` on the configured **SSH port**. HamBench closes its SSE connection to the remote sniffer before SSH stop so the process can exit gracefully after `POST /api/sniffer/stop`, SIGTERM polling (5 s), and only then SIGKILL/`fuser` if needed.
- **Both modes** share the same HTTP API and SSE packet stream (`useSniffer` in the app).
- **Baud follow** (`sniffer-baud-follow.ts`): after local capture starts, the Sniffer tab registers the virtual app port path; when Read/Write opens that path, `followSnifferBaud` posts `POST /api/sniffer/baud` with `port: "both"` before virtual PTY baud changes. Capture logs and SSE can include baud markers; **404** marks the baud API unsupported for that session. See [ADR 0033](./adr/0033-sniffer-baud-follow.md).
