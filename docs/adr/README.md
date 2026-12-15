# Architecture decision records

Numbered Markdown files record code and architecture decisions so future work stays aligned with what we already chose.

## Naming

`NNNN-short-title.md` — for example `0001-location-model.md`. Use the next free number when adding a record.

## Records

| Record | Status | Topic |
| --- | --- | --- |
| [0001](./0001-location-model.md) | accepted | Location and Maidenhead display |
| [0002](./0002-repeater-record-reimport.md) | accepted | Repeater record re-import |
| [0003](./0003-map-basemap.md) | accepted | Map basemap |
| [0004](./0004-channel-radio-validation.md) | accepted | Channel validation before add/write |
| [0005](./0005-radio-memory-undo.md) | accepted | Radio memory undo and redo |
| [0006](./0006-channel-card-print.md) | accepted | Channel card print / PDF |
| [0009](./0009-per-radio-modules.md) | accepted | Per-radio module installs |
| [0010](./0010-channel-pack.md) | accepted | Channel pack (.hpack) format |
| [0011](./0011-channel-pack-url.md) | accepted | Channel pack URL import and manual updates |
| [0012](./0012-installed-module-version.md) | accepted | Installed module version is the directory version |
| [0013](./0013-first-run-onboarding-stepper.md) | accepted | First-run onboarding stepper |
| [0014](./0014-reference-tab.md) | accepted | Reference tab: phonetics, Q signals, U.S. band chart, Morse practice |
| [0014](./0014-aprs-receive.md) | accepted | Receive-only APRS on the TM-D710 COM port |
| [0015](./0015-aprs-host-messaging.md) | accepted | Opt-in host messaging, with transmit left off |
| [0016](./0016-aprs-driver-profile.md) | accepted | APRS host commands come from the radio module |
| [0017](./0017-aprs-host-detect.md) | accepted | Host Connect detects KISS or command mode |
| [0018](./0018-packet-tab.md) | proposed | Host-side AX.25 link for the Packet tab |
| [0019](./0019-settings-coordinate-composite.md) | accepted | Settings coordinate `ui.composite` parts |
| [0020](./0020-short-option-toggle-group.md) | accepted | ToggleGroup vs USelect for short option pickers |
| [0021](./0021-menu-capture-session.md) | proposed | Guided menu capture on the radio Driver tab |
| [0022](./0022-kenwood-band-indexed-cat.md) | accepted | Kenwood band-indexed CAT (TH-D74) |
| [0023](./0023-developer-panels.md) | proposed | Developer panel preferences on radio cards |
| [0024](./0024-serial-watch-flush.md) | accepted | Serial watch size 261, close sequencing, session log markRaw |
| [0025](./0025-aprs-kiss-only-host.md) | accepted | Kiss-only APRS: manual keypad KISS, no monitor face |
| [0026](./0026-settings-memory-table.md) | accepted | Repeated menu text lists as channel tables |
| [0027](./0027-aprs-position-beacon.md) | accepted | Host position beacons on the KISS session |
| [0028](./0028-radio-station-link.md) | accepted | Optional station link on saved radios |
| [0029](./0029-radio-station-antenna-usage.md) | accepted | Radio station antenna usage |
| [0030](./0030-special-channels.md) | proposed | Memory-map special channels |
| [0031](./0031-aprs-heard-path.md) | accepted | APRS direct vs digipeated map pins |
| [0032](./0032-local-sniffer-capture.md) | accepted | Local sniffer capture sidecar |
| [0033](./0033-sniffer-baud-follow.md) | accepted | Follow driver baud through local sniffer |
| [0034](./0034-header-hierarchy.md) | accepted | Header hierarchy: page header and radio tab header |
| [0035](./0035-saved-aprs-stations.md) | accepted | Saved APRS stations across restarts |

Numbers 0007 and 0008 are unused in this repository. 0006 is the channel-card print record. Two records share number 0014 because they were written in parallel: the reference tab (`0014-reference-tab.md`) and receive-only APRS (`0014-aprs-receive.md`). The filenames distinguish them. The next free number is 0036. Ecosystem ADRs live in [ham-radio-docs](https://github.com/springfield-ham-radio/ham-radio-docs/tree/main/docs/developer/adr).

## Status

Each ADR has a **Status**: `proposed`, `accepted`, or `superseded`. When a later ADR replaces an older one, mark the old record `superseded` and link to the new file.

## Sections

Keep records short (about one page).

- **Context** — the problem or forces that led to a decision.
- **Decision** — what we chose.
- **Consequences** — trade-offs, follow-on work, and what callers should expect.

Add **Date** and **Related** (issues or external ADRs) when they help.

## Who updates these

Agents and contributors add or update an ADR when they implement a design that was agreed in an issue or review, not for every small refactor.
