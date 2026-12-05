# Release notes

User-facing changes in each HamBench release. Newest first.

## 3.34.0 (2026-12-05)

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
