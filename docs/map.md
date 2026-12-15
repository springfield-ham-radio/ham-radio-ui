# Map

The **Map** page plots repeaters, library channels, contacts, stations, trips, and heard APRS from data already stored in HamBench.

**Preferences → Appearance** sets theme, map style, and app-wide **Times** (local or UTC) and **Clock style** (12-hour or 24-hour). Heard APRS popups on this page use those clock settings (see [aprs.md](aprs.md)).

The page header subtitle counts plotted repeaters, plotted channels, and plotted contacts. Contacts are counted as individual QSOs even when several share one grid marker on the map. **Fit** in the header reframes the map to visible data. Layer chips in the content toolbar toggle each map layer on or off: an on chip uses a tint of that layer’s colour, a solid dot, full-strength label text, and an eye icon; an off chip is neutral outline with a hollow dot, muted text, and an eye-off icon (tooltip and screen-reader label **Hide** / **Show** the layer name). The trips group picker sits on the right of that row while Trips is on. The band and pin legend is a collapsible overlay on the map canvas (scrollable when long). Items that cannot be plotted are summarized in a **Not plotted** header badge instead of inline notes.

Contact locations use Maidenhead grid centers until optional per-QSO coordinates land (see `docs/location.md`). Log page chrome is described in `docs/log.md`.
