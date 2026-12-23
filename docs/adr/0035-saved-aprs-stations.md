# Saved APRS stations

**Status:** accepted  
**Date:** 2026-12-12  
**Approved by:** Bryan Hunt, 2026-12-12  
**Related:** [aprs.md](../aprs.md), [0014](./0014-aprs-receive.md), [0031](./0031-aprs-heard-path.md)

## Context

Heard APRS stations lived in memory on each radio card. They were lost on restart, and the main Map page merged per-card lists in a way that could drop fields when the same callsign appeared on more than one card.

## Decision

- One shared in-memory station list for the whole app, keyed by AX.25 callsign (SSID distinct). Every radio APRS tab and the main Map page read this list.
- SQLite migration 17 adds table `aprs_stations`, capped at 2,000 rows by `last_heard_at`. Positions use nullable latitude and longitude reals (ADR 0001). Message text is not stored. Objects and items are stored in the same table as separate entries (migration 19; see Amendment 2026-12-23).

**Amendment 2026-12-23 (proposed, needs Bryan's approval; #398):** APRS objects and items are their own entries keyed by `<sender>><name>`, shown on the APRS tab map, in the Stations list and on the Map page APRS layer. They follow the station stale (24 h) and retention (Preferences → APRS) rules, and are removed at once when the sender kills them. Saved with stations and cleared by **Clear saved stations**.
- Heard rows are saved automatically in the background (write-behind upserts). Transmit-origin folds and the operator’s own callsign are not saved.
- Expiry is configurable under Preferences → APRS: default on, 15 days, range 1–365, with optional “no expiry.” Sweep uses `last_heard_at` at app start, hourly, and when settings change. When expiry is off, rows stay until the 2,000-station cap removes the oldest by `last_heard_at`.
- Preferences → APRS also shows a saved count and **Clear saved stations** with confirmation.

## Consequences

- Stations heard on one radio are visible on every APRS tab and on the Map page without an open session.
- Browser dev and vitest run without persistence; desktop loads and saves through `tauri-plugin-sql` on `ham-radio.db`.
- Fading for stations not heard in 24 hours is tracked separately ([#336](https://github.com/springfield-ham-radio/ham-radio-ui/issues/336)).
