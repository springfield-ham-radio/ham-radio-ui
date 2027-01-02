# Map

The **Map** page plots repeaters, library channels, contacts, stations, trips, and heard APRS from data already stored in HamBench.

**Preferences → Appearance** sets theme, map style, and app-wide **Times** (local or UTC) and **Clock style** (12-hour or 24-hour). Heard APRS popups on this page use those clock settings (see [aprs.md](aprs.md)).

The page header subtitle counts plotted repeaters, plotted channels, and plotted contacts. Contacts are counted as individual QSOs even when several share one grid marker on the map. **Fit** in the header reframes the map to visible data. Layer chips in the content toolbar toggle each map layer on or off: an on chip shows that layer’s shape icon, label, and count with a solid border; an off chip is dashed outline with a hollow shape icon and muted label (tooltip and screen-reader label **Hide** / **Show** the layer name). When **APRS** is on, a second **APRS types** row filters heard APRS markers by station type (Mobile, Fixed, WX, Digipeater, iGate, Other). Those choices persist in this page’s map settings and do not follow per-radio APRS tab filters. **Reset types** on that row turns every type back on; **Reset layers** still restores only the main layer row. The trips group picker sits on the right of the first toolbar row while Trips is on. The band and pin legend is a collapsible overlay on the map canvas (scrollable when long). Items that cannot be plotted are summarized in a **Not plotted** header badge instead of inline notes.

Contact locations use Maidenhead grid centers until optional per-QSO coordinates land (see `docs/location.md`). Log page chrome is described in `docs/log.md`.
