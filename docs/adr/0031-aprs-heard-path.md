# APRS heard-path coloring on the map

**Status:** accepted  
**Date:** 2026-11-28  
**Related:** [0014-aprs-receive.md](./0014-aprs-receive.md), [aprs.md](../aprs.md)

## Context

HamBench already decodes TNC2 monitor lines and KISS UI frames into one station list per radio card. The path carries digipeater H bits as trailing stars on monitor text or from AX.25 address fields. Operators want map pins to show whether the last meaningful copy was heard direct or via a digipeater (and, when present on RF, via an internet gate or q-construct).

## Decision

- Classify each packet path in `classifyAprsHeardPath` on the existing `path: string[]`. Direct means no used hop (`*`). Digipeated means at least one used hop that is not TCPIP or a q-construct; `via` is the last used hop. Internet means `TCPIP`, `TCPXX`, or a three-letter q-construct without SSID.
- Store `lastHeardDirectAt`, `lastHeardDigiAt`, `lastHeardDigipeater`, `lastHeardInternetAt`, and `lastHeardGate` on `AprsStation`. Each packet updates only its own fields. Transmit-injected beacon and message UI frames use `origin: 'transmitted'` and do not update heard timestamps (position and comment still fold).
- Derived pin status: direct if heard direct within 30 minutes, else the newest of direct, digipeated, and internet timestamps. A 60-second UI tick refreshes pins when the window expires.
- Map paint: direct `#22c55e`, digipeated and internet `#a855f7`, selected `#c2410c` (first in the paint case). A station with no RF heard-path (a frame this radio transmitted) is `#78716c`, labeled Sent. That gray is not the Map page “Other stations” teal. Own-beacon blue and amber ring stay a separate layer. Callsign labels stay white with dark halo. Stations not heard in the last 24 hours are faded (reduced opacity) on the APRS tab Stations list, the APRS tab map, and the main Map page; pin color still follows heard path. Direct only is unchanged. The own-beacon marker is not faded.
- APRS tab map toolbar legend and main Map page legend when the APRS layer is on. Stations list badge, detail Heard / Also rows, popup line, and optional Direct only filter on the APRS tab only.
- `mapAprsHeardStations` merges heard timestamps across cards while keeping the newer station row for other fields.

## Consequences

- Digipeaters that repeat without setting H still show as direct; the legend footnote states that limit.
- No change to ham-radio-api, ham-radio-utils, or radio modules.
- Internet and digipeated share one pin color until a third category is justified in practice.
