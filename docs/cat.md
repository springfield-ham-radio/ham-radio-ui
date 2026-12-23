# CAT

The **CAT** tab on a radio card is live computer control when that radio's driver sets `capabilities.liveControl` and a Kenwood `cat` block. The tab is hidden when it does not. It is not a memory editor. Read and Write stay on the Radio page toolbar and in the **Radio** menu.

You can run more than one CAT session at once. Each serial port is its own session, so a D710 on one cable and a TH-F6 on another can both stay connected. Read and Write only refuse the port a CAT session already holds; another adapter still works.

Memory protocol is separate: TH-F6 programs memories with live CAT (`catRead` / `catWrite`); TM-D710A clones EEPROM and still speaks Kenwood CAT on the same PC port. How that live session talks (wake CR, VFO count, `FO` vs `FQ`, mode and power names) comes from the radio module `cat` fields, not from HamBench model checks.

## Open the page

On the Radio page, the page header shows how many radios are open and how many have a CAT or APRS link up (KISS waiting counts). When several cards are open in Tabs layout, neutral pills on the first content row under the header switch which card is active; a compact connection-state icon on a pill shows that card's status when it is not idle (hover for CAT or APRS detail). Open the **CAT** tab on a card (after Channels and Settings). The card name row shows session chips (`✓ CAT`, `✓ APRS` or `✓ KISS`, or dashed `○` idle peers on two-port radios) and one **Connect** or **Disconnect** control beside the radio title; the subtitle still shows **model · serial port**. Click a chip for port, baud, and driver hints. The page **?** explains opening radios.

When **Radio Debug tab** is on in Preferences → Developer, the card **Debug** tab shows **Serial**, **CAT** (on radios that support CAT), **APRS** (on radios that support APRS), and **Hex Dump** pills. The CAT tab itself has no sub-tabs. With **Radio Debug tab** off, the Debug tab and hex view are hidden on the card.

## Connect

On **Channels**, **Settings**, **Debug**, or **Driver**, **Connect** in the card name row opens a menu when the radio supports more than one mode. The menu lists **CAT**, **APRS**, **Packet**, and **Monitor only** in that order, keeping only what the profile supports. Each pick starts that session without changing tabs. With exactly one supported mode, the button reads **Connect ·** that mode (for example **Connect · CAT**). The **CAT** tab still shows plain **Connect**.

1. Install a radio module that declares live control. Reinstall the module after a driver update so the catalog picks up the `cat` profile.
2. Click **Connect** in the card name row (or in the empty state). The same connection dialog as Read from Radio asks for manufacturer, model, serial port, and baud rate when the driver lists more than one speed. Match the radio’s PC-port baud.
3. Plug the programming cable into the computer, then into the radio **PC** jack on the main body (not the control-head COM port on a TM-D710).
4. Confirm **Connect**. HamBench sends `ID` (and a wake CR first when the module sets `wakeCr`) and polls each VFO the module declares.
5. To add another radio, open another radio card and use **Connect** in its name row. Each session needs a free serial port. Ports already in a CAT session are omitted from the list. Disconnect that radio first if you need its port again.

Radios that set `capabilities.liveControl` to false, or omit it and have no Kenwood CAT handshake (for example a Baofeng UV-5R), do not appear in this dialog. A Kenwood module installed before `liveControl` existed is still listed from its protocol or manufacturer until you reinstall it.

## Operate

Each connected radio has its own panel with VFO cards. Edit the MHz field and press Enter or leave the field to QSY. Mode and power lists are the names from the radio module. **Log contact** opens the station log with frequency, mode, and band filled in.

**Hold to transmit** sends `TX` while the button is held and `RX` on release. That keys microphone audio on whichever side currently has PTT, not audio from the DATA port. A warning on the Control tab explains this; dismiss it with the close button if you already know.

## Disconnect

On a card with a radio id (saved or guest), use **Disconnect** in the card name row. When the card has no radio id and several sessions are open, each panel has its own **Disconnect** and the name row shows only a count badge. The other CAT sessions stay up. Disconnect a port before Read, Write, or Sniffer on **that** serial port. The Read and Write dialogs label CAT-busy ports and will not use them; pick another adapter for a second radio.

## Debug

Enable **Radio Debug tab** in Preferences → Developer and open **Debug → CAT** on the card to read SEND/RECV bytes. Capture is off by default so a long CAT session does not fill memory. Connect still records the handshake (wake CR, `ID`, VFO reads), including failed connects. Turn **Capture** on to record live poll and command traffic; turning it off stops recording but keeps what is already on screen. **Clear** drops the current buffer without disconnecting.

When more than one session is open, choose the radio (or **Last failed connect**) in the menu. Each frame is hex plus an ASCII preview (`ID\r`, `?\r`). **Save serial log** writes the same JSON shape as Radio read/write logs for the selected session.

A good TM-D710 connect shows `ID\r` → `ID TM-D710\r`, then `BC\r`, `FO 0\r`, and `FO 1\r` with full VFO replies. No reply after `ID` usually means the wrong jack, baud, or serial device. Modules that set `wakeCr` (for example the TH-F6) also show a wake CR first.

## Kenwood TH-D74

The TH-D74 shares one micro-USB CDC port for CAT, clone programming, and packet. Set the radio up before **Connect**:

1. Menu **980** (USB Function) = **COM+AF/IF Output**. Mass Storage hides the COM port. Power-cycle after changing this menu.
2. Turn **KISS** off: press **[F]**, then **[LIST]** until the display cycles to **OFF** (not APRS or KISS). Menu **983** only chooses USB or Bluetooth for KISS when it is on.
3. Menu **405** (PC Output) = **Off**. With **405** on and menu **981** set to USB, GPS NMEA sentences share the COM port with CAT. Menu **982** can send APRS text on USB the same way.
4. Match **9600 8N1** with hardware **RTS/CTS**, as the module’s `serialConfig` declares. Close other programs using that COM port.
5. Reinstall the Kenwood module after a driver update so the catalog picks up the `bandIndexed` `cat` block.

Disconnect CAT before **Read** or **Write** on the same port. HamBench locks the port while CAT is connected and while an APRS host session holds it.

If **Connect** times out waiting for `ID`, or **Read** / **Write** hang after the clone handshake, the radio may still be in KISS mode (PC commands are ignored). Turn KISS off on the radio, or open the APRS tab, turn **Monitor only** off, **Connect**, then **Disconnect** so HamBench sends the module KISS exit once.

On **Connect**, HamBench sends `ID` (no wake CR on the D74), then polls each band with `BC`, `FQ n`, `MD n`, `PC n`, and `VM n`. A good **Debug** trace looks like:

`ID\r` → `ID TH-D74\r`, then `BC\r` → `BC 0\r`, then `FQ 0\r` → `FQ 0,0145470000\r`, and the same pattern for band 1. The session does not send bare `FQ`/`MD`/`PC`, does not use the 21-field `FO` channel, and does not select bands with `BC 0` / `BC 1` during poll.

Band A’s selectable modes omit SSB and CW. A **VFO** badge is neutral; a yellow **Memory**, **Call**, or **DV** badge means that VFO card is read-only: frequency, mode, and power editors are disabled, but **Log contact** and **Hold to transmit** still work. **CTRL** still marks the PTT band from `BC`.

