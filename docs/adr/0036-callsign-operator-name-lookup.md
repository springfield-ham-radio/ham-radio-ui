# 0036 Callsign operator-name lookup

Status: accepted
Date: 2026-12-26

## Context
HamBench shows callsigns in APRS, the Log and the maps, but not who holds them.
callook.info gives US licensee names with no account. HamQTH API v2 gives
non-US names with a free account and an API key. QRZ needs a paid XML
subscription and its terms restrict storing data.

## Decision
- Name lookup is off by default. When on, HamBench looks up only callsigns on screen.
- US license calls go to callook.info, fetched from the webview like the existing
  callook license lookup in the Log editor. Non-US calls go to HamQTH API v2 only
  when the user turns HamQTH on and saves an API key. There is no fallback between
  sources. QRZ is not used.
- Only the normalized license call is sent, plus the HamQTH key to HamQTH.
  SSID, position, messages and lists are never sent. Object and item entries use
  the sender's call. Tactical calls are skipped.
- The HamQTH API key is stored only in the OS keychain through the Rust `keyring`
  crate. Rust makes the HamQTH request, so the key never enters the webview.
  It is never kept in localStorage, SQLite or logs, and there is no plaintext fallback.
- Results (name, kind, city, state) are cached in SQLite table `callsign_names`,
  keyed by normalized license call. Found names last 30 days and not-found results
  7 days. Clear cache is manual. Offline, cached names show and nothing is queued on disk.
- Limits: 2 concurrent requests, 20 per minute per source, and backoff on errors,
  429 and `UPDATING`.
- Names are shown through one `useCallsignNames()` composable and one
  `<CallsignLabel>`. Map marker labels stay callsign-only unless the user turns on
  "Show names on map labels" (off by default).
- The Log shows a looked-up name only when the QSO has no saved `their_name`.
  Lookups are never written into QSOs automatically. "Save looked-up name to
  contact" writes the name only when the user picks it.
- Settings live in their own Preferences → Callsign lookups section.

## Consequences
- New native dependency `keyring` in `src-tauri`. Linux needs a Secret Service.
- New outbound data flow: callsigns the user sees go to callook or HamQTH, only after opt-in.