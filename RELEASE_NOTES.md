# Release notes

User-facing changes in each HamBench release. Newest first.





## 3.38.0 (2026-12-20)

- CSV import can map arbitrary columns, save those mappings, and preview adds and updates before applying. Channels can also hide rows outside the current map range. (#388)
- You can search a radio’s memory table, move several selected channels to a new slot, copy channels to another open radio, and see which library channels fit a chosen radio. (#387)
- Library and radio channel editors now support inverted DCS end-to-end: edit polarity, see a plain-English TX/RX summary, and round-trip polarity through SQLite, library CSV (`023R`), and CHIRP `DtcsPolarity`. Radios without reverse DCS storage show a warning instead of offering Inverted. (#386)
- Channel library import now detects comma, tab, or semicolon files (including `.tab`, `.tsv`, and `.txt`), skips bad rows with a copyable import report, and adds Find duplicates on the Channels page and radio memory table to remove matching RX/TX frequency and tone slots with undo. (#383)
- Serial port menus now show USB adapter chipsets (for example FTDI or CH340), and connection failures include short fix-it steps plus a link to the Radio won't connect troubleshooting guide. (#382)

## 3.37.0 (2026-12-19)

- Saved radio image backups are labeled by the radio you read or wrote from. In Preferences, under Backups, use the Radio menu to show backups for one saved radio, guest session, or older untagged files. (#375)
- Untested firmware you can still read now shows a read-only banner and disables Write to the radio. Firmware refusals say Unsupported firmware in the progress dialog. Preferences → Backups has a Verify writes toggle (on by default) to read back each block after writing. (#374)
- Fixed an intermittent "No cmd: after KISS ON. RESTART was not sent." error when connecting APRS to a Kenwood TM-D710A. (#372)

## 3.36.0 (2026-12-18)

- When an update is ready to install, you can read its release notes from the notification or Preferences before you restart. (#370)
- Local and development builds now show "Local" with the commit instead of the last release number, and don't check for updates. (#367)
- The SWR log now groups sweeps by band for multi-band antennas, and each sweep can record the power level used. (#365)

## 3.35.0 (2026-12-16)

- Preferences → Radios now lists station antennas assigned to each radio as read-only rows above mounted whips, with a link to open that station in Preferences → Stations. Edit, remove, and SWR for those antennas stay on the Stations panel. (#363)
- Sniffer install and SSH settings moved from their own Preferences section into Developer, below the developer switches. The Preferences list is reordered so related panels sit together. Old bookmarks to Sniffer settings still open Developer with the sniffer program card in view. (#362)
- Tooltips now use the same elevated background, border, and shadow as open dropdown menus, so help text stays readable over busy settings and tables in light and dark themes. (#358)
- Each antenna in Preferences now has an SWR log: record dated sweeps of readings in MHz, plot SWR versus frequency with shaded ham bands and dashed 1.5 and 2.0 reference lines, and overlay older sweeps. The graph caps at SWR 10 and labels higher points. Sweeps are stored locally and are removed when you delete the antenna, its station, or its radio. (#354)
- Station log, backups, menu capture, update checks, propagation, and channel pack dates follow Appearance time preferences. Clock times use TimeText with zone labels and hover tooltips for the other zone. Map Last heard popups include the same tooltip text. The log column is labeled Time. (#355)
- You can choose Local or UTC and a 12- or 24-hour clock under Preferences, Appearance. APRS and Packet times, including copied packet lines, follow those choices and show a zone label on every clock. (#350)
- Open select and menu dropdowns now use a slightly raised panel with a clearer border and shadow in light and dark themes, so option lists are easier to tell apart from the fields they cover on settings and other forms. (#352)
- APRS stations not heard in the last 24 hours now appear faded in the Stations list and on map pins on the APRS tab and the main Map page, while keeping their direct or digipeated color. Direct only and the own-beacon marker are unchanged. (#349)
- On the APRS host face, My callsign and auto-ack now sit in a My station card beside the Beacon badge row. The two bordered cards share one row when the pane is wide enough and stack with My station first on narrow panes, on Stations, Map, and Messages. (#348)
- Heard APRS stations are saved on your computer and come back after you restart HamBench, up to two thousand callsigns. Preferences under APRS lets you remove stations not heard for a number of days, turn that off, see how many are saved, or clear them all. (#346)
- Changing the beacon interval while it is on now keeps the current schedule instead of restarting the countdown; if the new interval is already due, one beacon goes out right away. (#344)
- Position beacon can now save up to ten messages that take turns on each Beacon now or interval send, starting from message 1 after each Connect; position, symbol, path and altitude are shared. An existing comment becomes message 1, and older HamBench versions show no comment after you save here. (#342)
- APRS shows a beacon badge that opens a Position beacon modal for interval timing and Station or Custom location. Interval beacons keep their schedule when HamBench is in the background. You can turn the interval on before KISS is confirmed; sends wait for confirmation. (#334)

## 3.34.0 (2026-12-06)

- CAT connect on the same port right after an APRS KISS disconnect no longer fails the first time with Radio rejected ID on Kenwood radios such as the TH-D74. (#329)
- Menu capture on the radio Driver tab uses a vertical step rail for Baseline, Capture, Restore, and Export. Each step shows a short status line when there is something to report. On narrow panes the rail stacks above the instructions while staying vertical. (#328)
- HamBench now bundles ham-radio-api 18.9.1 so drivers with ADR 0014 firmware gates can install. After a read, matching firmware stays quiet. Unsupported firmware that still reads shows a warning and a Driver tab line. Refused firmware shows the usual read error path. (#326)
- Every main HamBench page now shares the Radio page header band. Section pills, channel groups, map layers, and developer tools sit in a plain toolbar under it where needed. Propagation still shows today's SFI and K at the top. (#315)
- Open-radio pills in Tabs layout show a compact connection icon when a card has a live CAT or APRS session, with hover detail and an updated Radio page connected count that includes APRS holds, not CAT alone. (#319)
- Click the version badge in the header to see what changed in each HamBench release. After an update, a short notice links to the same page, which is also under Preferences, Updates, and in the app menu. (#322)
- In the desktop app, Cmd/Ctrl+S, Cmd/Ctrl+O, and Cmd/Ctrl+Shift+S reach the File menu again, so Save and related memory file commands work from the keyboard like they do from the menu. (#325)
- On the Radio page, open-radio pills now sit on a plain row directly under the page header instead of inside the header band. The row appears in Tabs layout when more than one radio is open, and it hides in Tile layout or when no radios are open. The header is always a single row. (#318)
- Removed a duplicate import that triggered a developer warning; no change to how the app behaves. (#324)
- Kenwood TH-D74 and similar radios only stream APRS monitor data when DTR and RTS are asserted. Monitor only now reads optional dtr and rts on the driver aprs block, using the same asserted or low values as aprs.host, and applies them when the passive port opens. Radios that omit those fields still open with both lines low. (#323)
- HamBench now asks before discarding unsaved memory edits when you close a radio card, read or open memory over it, remove its radio, or quit the app from the menu. (#320)
- APRS and Packet sessions move to the radio card header. The Connect menu lists CAT, APRS, Packet, and Monitor only when supported. Sub-tabs use a content toolbar; raw logs live under Debug → APRS. (#313)
- Connect, Disconnect and connection status now sit in each radio card's title row. Serial trace, CAT debug and the hex dump live under a Debug tab, shown when Radio Debug tab is on in Preferences. On Channels and other non-session tabs, Connect opens a menu when the radio supports more than one mode, or reads Connect · that mode when there is only one. (#316)
- The Radio page now has a title bar under the main menu with a status line, help, the Tabs/Tile switch, and Add radio. In Tabs layout, your open radios appear as buttons in that bar. (#314)
- The CAT tab now opens on the control view with no Control or Debug sub-tabs. (#312)
- Guest cards after Read from Radio show Save radio in the header to add the radio to Preferences → Radios without losing the open memory. Save radio keeps the name, model, port, and baud rate but not the channels; the floppy button, now labeled Save memory file, saves those. (#308)
- CAT connection status now appears beside Disconnect on each connected radio panel. (#311)
- APRS tab connection and map headers are shorter; port, monitor, and map legend details now live behind the help icons beside those lines. (#310)
- Open radio cards no longer repeat the radio name on the tab bar or show baud rate in the header subtitle, since the title and model or port line already identify the card. (#309)
- Menu capture’s Stop session dialog now uses two simple choices (radio and images) and one confirm button. The wizard starts at Read baseline with no separate Start step. (#276)
- You can now turn on Show beta drivers in Preferences → Drivers to install beta drivers from the catalog, switch an installed radio to its beta and back to the stable driver, and get beta updates until the driver graduates. (#307)
- You can add a new radio from the Radio page with Add radio → New radio…, without going to Preferences. (#299)
