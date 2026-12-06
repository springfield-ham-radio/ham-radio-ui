# Release notes

User-facing changes in each HamBench release. Newest first.

## 3.34.0 (2026-12-05)

- Fixes #317. CAT connect on the same port right after APRS KISS disconnect no longer fails the first time with Radio rejected ID on Kenwood radios such as the TH-D74. (#329)
- Menu capture on the radio Driver tab uses a vertical step rail for Baseline, Capture, Restore, and Export. Each step shows a short status line when there is something to report. On narrow panes the rail stacks above the instructions while staying vertical. (#328)
- HamBench now bundles ham-radio-api 18.9.1 so drivers with ADR 0014 firmware gates can install. After a read, matching firmware stays quiet. Unsupported firmware that still reads shows a warning and a Driver tab line. Refused firmware shows the usual read error path. (#326)
- Every main HamBench page now shares the Radio page header band. Section pills, channel groups, map layers, and developer tools sit in a plain toolbar under it where needed. Propagation still shows today's SFI and K at the top. (#315)
- Open-radio pills in Tabs layout show a compact connection icon when a card has a live CAT or APRS session, with hover detail and an updated Radio page connected count that includes APRS holds, not CAT alone. (#319)
- Click the version badge in the header to see what changed in each HamBench release. After an update, a short notice links to the same page, which is also under Preferences, Updates, and in the app menu. (#322)
- In the desktop app, Cmd/Ctrl+S, Cmd/Ctrl+O, and Cmd/Ctrl+Shift+S reach the File menu again, so Save and related memory file commands work from the keyboard like they do from the menu. (#325)
- On the Radio page, open-radio pills now sit on a plain row directly under the page header instead of inside the header band. The row appears in Tabs layout when more than one radio is open, and it hides in Tile layout or when no radios are open. The header is always a single row. (#318)
- Removed a duplicate import that triggered a developer warning; no change to how the app behaves. (#324)
- Kenwood TH-D74 and similar radios only stream APRS monitor data when DTR and RTS are asserted. Monitor only now reads optional dtr and rts on the driver aprs block, using the same asserted or low values as aprs.host, and applies them when the passive port opens. Radios that omit those fields still open with both lines low. (#323)
- HamBench now asks before discarding unsaved memory edits when you close a radio card, read or open memory over it, remove its radio, or quit the app from the menu. Closes #295 (#320)
- APRS and Packet sessions move to the radio card header. The Connect menu lists CAT, APRS, Packet, and Monitor only when supported. Sub-tabs use a content toolbar; raw logs live under Debug → APRS. (#313)
- Connect, Disconnect and connection status now sit in each radio card's title row. Serial trace, CAT debug and the hex dump live under a Debug tab, shown when Radio Debug tab is on in Preferences. Connect on Channels and other non-CAT tabs reads Connect · CAT. (#316)
- The Radio page now has a title bar under the main menu with a status line, help, the Tabs/Tile switch, and Add radio. In Tabs layout, your open radios appear as buttons in that bar. (#314)
- The CAT tab now uses a shared header band for status, connection, and Connect/Disconnect, with optional Control/Debug pills under Preferences → Developer → Show debug tabs. (#312)
- Guest cards after Read from Radio show Save radio in the header to add the radio to Preferences → Radios without losing the open memory. Save radio keeps the name, model, port, and baud rate but not the channels; the floppy button, now labeled Save memory file, saves those. (#308)
- CAT connection status now appears beside Disconnect on each connected radio panel. A new Show debug tabs preference under Preferences Developer hides Control and Debug sub-tabs on CAT and the Driver editor while serial capture keeps running in the background. (#311)
- APRS tab connection and map headers are shorter; port, monitor, and map legend details now live behind the help icons beside those lines. (#310)
- Open radio cards no longer repeat the radio name on the tab bar or show baud rate in the header subtitle, since the title and model or port line already identify the card. (#309)
- Menu capture’s **Stop session** dialog now uses two simple choices (radio and images) and one confirm button. The wizard starts at **Read baseline** with no separate Start step. (#276)
- You can now turn on Show beta drivers in Preferences → Drivers to install beta drivers from the catalog, switch an installed radio to its beta and back to the stable driver, and get beta updates until the driver graduates. (#307)
- You can add a new radio from the Radio page with Add radio → New radio…, without going to Preferences. (#299)
