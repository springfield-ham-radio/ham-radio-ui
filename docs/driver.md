# Driver

Enable **Radio Driver tab** in Preferences → Developer to open the **Radio → Driver** tab on each saved radio. Sub-tabs cover **Read**, **Write**, **Channels**, **Settings**, and **Menu capture** (guided capture for driver authors). Menu capture lays out its Baseline → Capture → Restore → Export steps in a vertical step rail beside the phase instructions. Use **Stop session** to end capture: pick whether to leave the radio as-is or restore the baseline first, and whether to save a `.hmenucap` to Downloads or discard images on the card. The **Read** / **Write** sub-tabs still offer **Diagram** and **JSON** views of the serial protocol — not the clone actions. Use the card toolbar or **Radio → Read from Radio** / **Write to Radio** to read or program a radio, or **Open** / **Save** for a memory file. **Read from Radio** with no card open creates a guest card; **Save radio** in the header adds it under Preferences → Radios and keeps the open memory (use **Save memory file** on the toolbar to keep channels). Until a memory is loaded, Channels and Settings also offer **Read from Radio** and **Open Memory** via the empty state.

Enable **Driver development** in the same preferences section for the main **Driver** tab in the app header and the module editor at `/driver`. The page header subtitle shows the loaded module id and version, or **No module loaded**. Secondary actions are **Start from** (first), **Load installed**, **Import**, and **Export** (labels hide below 32rem on Import and Export). Section pills (**Setup**, **Read**, **Write**, and so on) sit in the content toolbar at the top of the body; the dismissible advanced-tool alert is below that toolbar.

**Radio Debug tab** (off by default) adds the card **Debug** tab (Serial, CAT when supported, APRS raw and decoded logs when supported, and Hex Dump pills) and a **Debug** section tab to the module editor. When it is off, the card Debug tab and editor Debug section stay hidden.

## Read and write

The diagram is a serial sequence: Computer on the left, Radio on the right. Yellow arrows are bytes the computer sends; green arrows are replies. Clone protocols wrap the memory transfer in a **loop** (one exchange per chunk). Live CAT protocols loop per channel and show the commands the packer issues (`MR` / `MNA` on read, `MW` / `MNA` on write for Kenwood TH-F6). Write loops also note skipped address ranges and per-block delays when the configuration specifies them.

Switch to **JSON** on **Read** or **Write** to inspect the raw `readMemory` or `writeMemory` steps from the radio configuration.

After a successful driver read on that card (including **Read from Radio**, a write-review read, a pre-write backup read, or menu capture), configurations with a `firmware` gate may show a read-only line directly under the Driver sub-tabs on every sub-tab and in diagram or JSON view: `Firmware: <value> · matches (<label>)` or `Firmware: <value> · not tested (<label>)`. The line stays hidden until a read completes and when the driver has no gate. A matching version produces no extra toast. A mismatch that still reads memory shows a warning toast with the rule message (and a note that channels were read but not tested on that firmware). A refusal on a main **Read from Radio** shows the driver error only in the read progress dialog (no extra toast).

## Channels and settings (memory maps)

These sub-tabs are **interactive memory maps**, not serial sequences. Both decode the card’s loaded clone image with the same helpers as **Debug → Hex map** (`decodeMemoryMap`, `bindingsToChannels`, and the codec layout formatters). Values are read-only in the UI; **View JSON** opens the filtered memory-map document for that scope.

### Shared layout

- **Left rail** lists structs (settings) or channel structs plus a **Records** rail (channels). Search jumps to a struct, field label, menu code, or address.
- **Address map** (top of the main column) shows where each struct instance sits in EEPROM relative to the scoped range.
- **Byte layout** renders one record as a row of cells (`+offset` and raw hex). Reserved and padding bytes use hatched styling; the selected field uses a double outline. Packed bitfields open a **bit view** (bits 7–0) when the selection lands in a byte that carries bit slots.
- **Field table** lists offsets, addresses, labels, menu chips, groups, types (`u8 · enum`, `u32 LE`, `bits:4 · enum`), decoded values, and raw hex. Labels come from the map's `ui.label`; fields without one show their id in muted text, and reserved fields are hatched.

Scoped maps still pass through `groups` and `profiles` from the driver map when present (see below).

### Settings

Opens on the struct with the richest menu metadata, or a struct named `settings` when one exists (for example **pm0** on Kenwood clone maps). Repeating structs show a **Copy** picker:

- When the map declares **`profiles`**, segment labels and the **IN USE** marker come from that metadata (`slots`, `activeField`, `nameSource`).
- When the map declares **no** `profiles`, segments are plain **Copy 0**, **Copy 1**, … with no IN USE tag.

Toggle **Group by** between field offset and menu group. The struct header summarizes instance addresses, record size, copy count, stride, and total span.

When the filtered settings scope has no structs, the tab explains that fact and links to **Channels**.

### Channels

The struct rail lists every struct the channel bindings touch (records, extras such as flags, and names). The **Records** rail lists record indices (**Used** / **All** filter, `N used / total`). Each row shows the three-digit index, name, and receive frequency.

**Go to ▾** appears only when the map declares `channelBindings.specials`; entries jump to those fixed indices.

The main column shows summary cards and one byte strip per channel struct, then a field table grouped by struct. Receive, transmit, and tone come from the decoded channel (tone uses the shared tone formatter); the remaining cards are the channel fields that carry both `ui.label` and `ui.menu` in the map. Selecting a packed field opens the bit view for its byte.

### Persistence

The last-selected settings struct id is remembered per radio model and scope in `localStorage` (`ham-radio-driver-codec-view`).