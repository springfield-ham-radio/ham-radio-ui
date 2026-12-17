# Antennas

HamBench keeps **stations** (operating sites) and the antennas installed at each site in Preferences. An antenna screwed onto a radio, such as a handheld whip, is stored on that radio instead. Propagation can use the station list or a scratch **what-if** that is not saved until you add it to the selected station.

This is not a commercial catalog and not a globe forecast. Types are dipole, inverted-V, quarter-wave vertical, 3-element Yagi, magnetic loop, end-fed, dual-band VHF/UHF vertical, 2 m Yagi, and 70 cm Yagi. Gain, beamwidth, and takeoff are catalog estimates from type plus height.

## Preferences

**Preferences → Stations** for antennas installed at a site. **Preferences → Radios** for antennas mounted on a radio. Existing `?section=antennas` links still open Stations.

### Stations

A station is a site (Home, Cabin, Portable), not a log `STATION_CALLSIGN`. Each station lists the antennas installed there. **Add station** / **Edit** opens a slideover:

- **Nickname** — required
- **Maidenhead grid** — optional 2-, 4-, or 6-character locator. Editing the grid sets latitude and longitude to the **cell center**
- **Latitude / longitude** — optional degrees, minutes, and decimal seconds with N/S and E/W. Editing coordinates keeps that point and derives a **6-character** grid

Location can stay empty until you need it (later map work). HamBench does not treat the FCC mailing-address grid as the shack. If Home has no grid and no coordinates, a Callook **license** gridsquare is copied in as a starting point and remains editable. Home and your other stations appear on the **Map** tab; opening a station pin lists the antennas installed at that site.

You cannot delete the last station. Removing a station also removes the antennas assigned to it. The same physical antenna at two sites is two records. Removing a radio removes the antennas mounted on it.

### Antennas

Station antennas sit under the station they belong to. **Add antenna** on a site opens a slideover already assigned to that site. **Station** in the editor can move it.

Radio-mounted antennas sit under **Preferences → Radios**, on that saved radio. **Add antenna** there opens the same slideover without a station. A new one starts as a dual-band vertical at 1.5 m. The record stores `radioId` and no `stationId`. The same whip on two radios is two records. Station antennas this radio uses appear on the same card as read-only rows (antenna name, station label, **Manage in Stations**). Edit, remove, and SWR for those stay under **Preferences → Stations**.

Each saved radio can also link to an operating **station** (Home, Cabin, and so on) under **Preferences → Radios → Edit**. New radios default to Home. Older radios stay unlinked until you pick a site. That link names the usual location. When a station is set, you can choose which antennas at that site the radio uses (multi-select; none required). You can edit the same list from **Preferences → Stations** on each site antenna under **Radios**. Station antennas and mounted whips stay separate records; a whip on the radio body still lives under **Preferences → Radios** on that radio. Radio cards and the radiolist detail show shared site antennas, then whip nicknames, after the station name.

- **Station** — the site where a station antenna is installed. Hidden for an antenna mounted on a radio
- **Nickname** — optional; empty uses the type label
- **Manufacturer** and **Model** — optional free text, such as Nagoya NA-771. Blank values are omitted. There is no manufacturer catalog. The log label includes them when set.
- **Type** — one of the built-in families
- **Height AGL** — meters, 0.5–120
- **Heading** — true degrees of maximum radiation, 0–359. Hidden for omni types (HF vertical, magloop, dual-band vertical). For a Yagi this is the boom; for a dipole it is the broadside
- **Bands** — 160 m through 70 cm. Empty uses the type defaults (for example a HF Yagi starts as 20 / 15 / 10 m; a dual-band vertical starts as 2 m / 70 cm)
- **Traps** — dipoles, inverted-Vs, and HF Yagis. LC traps isolate the inner sections on the higher bands (80/40 traps at 40 m; a 20/15/10 tribander traps at 15 m and 10 m). Leave off for a fan or parallel-wire dipole. Turning traps on with one HF band adds the next-lower band. Catalog gain is 0.5 dBi lower when traps are on. The 3-element Yagi starts trapped.

The list is stored in browser localStorage (`ham-radio-station-antennas`). Older payloads that only had a flat antenna list are migrated onto a **Home** station. It is not a radio module and is not synced to GitHub.

### SWR log

Each antenna row under **Preferences → Stations** and each mounted whip under **Preferences → Radios** has an **SWR** button. It opens a slideover where you record **sweeps**: a required band (from the antenna’s band tags), a calendar date (YYYY-MM-DD), an optional power in watts (0.1–1500 W), an optional note, and SWR readings at dial frequencies in MHz (0.1–1300 MHz). Station antennas listed read-only on a radio card link to Stations instead. Invalid rows are not saved. Multi-band antennas show one tab per band (plus **Unassigned** when needed); a single-band antenna with everything assigned shows no tabs. Each tab’s chart plots only that band’s sweeps. One reading appears as a dot; two or more draw a line. You can overlay other sweeps in the same band with a legend of date, power, and note (multiple sweeps on the same day with no distinguishing note are numbered **(1)**, **(2)**, and so on, oldest first). The chart shades overlapping U.S. ham bands, draws dashed lines at SWR 1.5 and 2.0, and auto-scales the SWR axis up to a maximum of 10 (the top tick reads **>10** when a reading is above 10). Hover along the frequency axis to see each overlaid sweep’s real SWR at that MHz (including values above 10). Older sweeps without a band are placed by median frequency when possible; assign a band in the editor if one is missing.

Sweeps are stored separately in localStorage (`ham-radio-antenna-swr`). Deleting an antenna, removing its station, or removing a radio that carries whips deletes that antenna’s sweeps. Remove confirmations mention the sweep count when it is greater than zero.

## Propagation

The **Antenna** card sits above solar indices.

- **Station** — which site. Location is shown as grid plus degrees / minutes / seconds when set
- **Owned** — pick an antenna at that site. Geometry, peak gain / beam, and an estimated takeoff angle are shown
- **What-if** — change type, height, heading, bands, and traps without touching Preferences. **Add to station** saves a copy named `What-if …` onto the selected site and switches back to Owned

Takeoff is a rule of thumb from type and height in wavelengths. For HF it is a hint for later skip rings. For 2 m / 70 cm only, the card notes line-of-sight (and tropo) instead of HF skip. It is not an EZNEC plot or a VOACAP path. The WWV openings chart still rates only HF plus 6 m.

## What this cut leaves out

Manufacturer SKUs, NEC patterns, a world globe, and path reliability. Those can layer on the same station / owned / what-if records.
