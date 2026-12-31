# Driver

Enable **Radio Driver tab** in Preferences → Developer to open the **Radio → Driver** tab on each saved radio. Sub-tabs cover **Read**, **Write**, **Channels**, **Settings**, and **Menu capture** (guided capture for driver authors). Menu capture lays out its Baseline → Capture → Restore → Export steps in a vertical step rail beside the phase instructions. Use **Stop session** to end capture: pick whether to leave the radio as-is or restore the baseline first, and whether to save a `.hmenucap` to Downloads or discard images on the card. The **Read** / **Write** sub-tabs still offer **Diagram** and **JSON** views of the serial protocol — not the clone actions. Use the card toolbar or **Radio → Read from Radio** / **Write to Radio** to read or program a radio, or **Open** / **Save** for a memory file. **Read from Radio** with no card open creates a guest card; **Save radio** in the header adds it under Preferences → Radios and keeps the open memory (use **Save memory file** on the toolbar to keep channels). Until a memory is loaded, Channels and Settings also offer **Read from Radio** and **Open Memory** via the empty state.

Enable **Driver development** in the same preferences section for the main **Driver** tab in the app header and the module editor at `/driver`. The header shows the driver name, a line such as `v1.0.0 · File uv5r.json` or `Installed driver`, and an **Unsaved changes** or **Saved to file** chip when they apply. **Open**, **Save**, and **More** are in the page header: **Open** has **Installed driver…**, **Driver file…**, **New blank driver**, and **New from example**; **Save** writes the driver JSON (what **Copy JSON** copies) back to the linked file, and asks where to save when there is none yet. Opening a file or saving one links it; installed drivers and the example are copies with no file until you save. **More** has **Save a copy as…**, **Copy JSON**, and **Show in Preferences → Drivers**. On the Driver page, **File → Save** (⌘/Ctrl+S) and **Save As…** (⌘/Ctrl+Shift+S) use the same actions; **File → Open Driver…** replaces **Open Memory…** while you are on Driver. Opening another driver with unsaved edits offers **Cancel** or **Discard changes and open**; quitting with an unsaved driver asks before discarding. If the linked file is gone, the header shows **File not found** and **Save** asks where to save. In the browser, **Save** downloads the file each time. Section pills (**Setup**, **Read**, **Write**, and so on) sit in the content toolbar at the top of the body; the dismissible advanced-tool alert is below that toolbar.

**Radio Debug tab** (off by default) adds the card **Debug** tab (Serial, CAT when supported, APRS raw and decoded logs when supported, and Hex Dump pills) and a **Debug** section tab to the module editor. When it is off, the card Debug tab and editor Debug section stay hidden.

## Read and write

The diagram is a serial sequence: Computer on the left, Radio on the right. Yellow arrows are bytes the computer sends; green arrows are replies. Clone protocols wrap the memory transfer in a **loop** (one exchange per chunk). Live CAT protocols loop per channel and show the commands the packer issues (`MR` / `MNA` on read, `MW` / `MNA` on write for Kenwood TH-F6). Write loops also note skipped address ranges and per-block delays when the configuration specifies them.

Switch to **JSON** on **Read** or **Write** to inspect the raw `readMemory` or `writeMemory` steps from the radio configuration.

After a successful driver read on that card (including **Read from Radio**, a write-review read, a pre-write backup read, or menu capture), configurations with a `firmware` gate may show a read-only line directly under the Driver sub-tabs on every sub-tab and in diagram or JSON view: `Firmware: <value> · matches (<label>)` or `Firmware: <value> · not tested (<label>)`. The line stays hidden until a read completes and when the driver has no gate. A matching version produces no extra toast. A mismatch that still reads memory shows a warning toast with the rule message (and a note that channels were read but not tested on that firmware). A refusal on a main **Read from Radio** shows the driver error only in the read progress dialog (no extra toast).

## Channels and settings (memory maps)

These sub-tabs are **interactive memory maps**, not serial sequences. Both decode the card’s loaded clone image with the same helpers as **Debug → Hex map** (`decodeMemoryMap`, `bindingsToChannels`, and the codec layout formatters). Values are read-only in the UI; **View JSON** opens the filtered memory-map document for that scope.

### Shared layout

- **Left rails** (288px by default, resizable 240–400px) share search styling, selection tint, and keyboard navigation. Press **/** to focus the active rail search.
- **Address map** (top of the main column) shows where each struct instance sits in EEPROM relative to the scoped range.
- **Byte layout** renders one record as a row of cells (`+offset` and raw hex). Reserved and padding bytes use hatched styling; the selected field uses a double outline. Packed bitfields open a **bit view** (bits 7–0) when the selection lands in a byte that carries bit slots.
- **Field table** lists offsets, addresses, labels, menu chips, groups, types (`u8 · enum`, `u32 LE`, `bits:4 · enum`), decoded values, and raw hex. Labels come from the map's `ui.label`; fields without one show their id in muted text, and reserved fields are hatched.

Scoped maps still pass through `groups` and `profiles` from the driver map when present (see below).

### Settings

The settings rail header shows **Settings** with a muted struct count. Search uses the placeholder **Search settings…**; the full scope hint (struct, field, menu, address) appears only in the empty-search state. Each row shows the struct `ui.label` when declared, falling back to the struct id, over a mono `id · address · size` line. Repeating structs show a **×N** chip. Structs are grouped under headers derived from struct `ui.group` when present, otherwise from a small id-prefix map (Radio, DTMF, Repeater, PM memories, APRS, and similar).

Opens on the struct with the richest menu metadata, or a struct named `settings` when one exists (for example **pm0** on Kenwood clone maps). Repeating structs show a **Copy** picker:

- When the map declares **`profiles`**, segment labels and the **IN USE** marker come from that metadata (`slots`, `activeField`, `nameSource`).
- When the map declares **no** `profiles`, segments are plain **Copy 0**, **Copy 1**, … with no IN USE tag.

Toggle **Group by** between field offset and menu group. The struct header summarizes instance addresses, record size, copy count, stride, and total span.

When the filtered settings scope has no structs, the tab explains that fact and links to **Channels**.

### Channels

A compact struct list still highlights the channel-bound structs (records, extras such as flags, and names). The **Records** rail shows **Records** with a muted `N of M used` count where **M** is the driver's regular channel capacity from the map. **Used**, **All**, and **Special** (only when `channelBindings.specials` is declared) are a segmented control. Rows use `# · Name · MHz` columns: unnamed programmed channels show muted italic **Unnamed**, empty slots show **Empty**, and MHz values use tabular numerals. **All** adds sticky **Channels** and **Special** sections; special sub-groups follow the declared specials label prefixes. Lockout shows a muted lock icon; hovering a row surfaces its record address and stride.

The main column shows summary cards and one byte strip per channel struct, then a field table grouped by struct. Receive, transmit, and tone come from the decoded channel (tone uses the shared tone formatter); the remaining cards are the channel fields that carry both `ui.label` and `ui.menu` in the map. Selecting a packed field opens the bit view for its byte.

### Persistence

The last-selected settings struct id is remembered per radio model and scope in `localStorage` (`ham-radio-driver-codec-view`).
