# Driver

Enable **Radio Driver tab** in Preferences → Developer to open the **Radio → Driver** tab on each saved radio. Sub-tabs cover **Read**, **Write**, **Channels**, **Settings**, and **Menu capture** (guided capture for driver authors). Menu capture lays out its Baseline → Capture → Restore → Export steps in a vertical step rail beside the phase instructions. Use **Stop session** to end capture: pick whether to leave the radio as-is or restore the baseline first, and whether to save a `.hmenucap` to Downloads or discard images on the card. Those **Read** / **Write** pills are protocol diagrams and JSON — not the clone actions. Use the card toolbar or **Radio → Read from Radio** / **Write to Radio** to read or program a radio, or **Open** / **Save** for a memory file. **Read from Radio** with no card open creates a guest card; **Save radio** in the header adds it under Preferences → Radios and keeps the open memory (use **Save memory file** on the toolbar to keep channels). Until a memory is loaded, Channels and Settings also offer **Read from Radio** and **Open Memory** via the empty state.

Enable **Driver development** in the same preferences section for the main **Driver** tab in the app header and the module editor at `/driver`. The page header subtitle shows the loaded module id and version, or **No module loaded**. Secondary actions are **Start from** (first), **Load installed**, **Import**, and **Export** (labels hide below 32rem on Import and Export). Section pills (**Setup**, **Read**, **Write**, and so on) sit in the content toolbar at the top of the body; the dismissible advanced-tool alert is below that toolbar.

**Radio Debug tab** (off by default) adds the card **Debug** tab (Serial, CAT when supported, APRS raw and decoded logs when supported, and Hex Dump pills) and a **Debug** section tab to the module editor. When it is off, the card Debug tab and editor Debug section stay hidden.

## Read and write

The diagram is a serial sequence: Computer on the left, Radio on the right. Yellow arrows are bytes the computer sends; green arrows are replies. Clone protocols wrap the memory transfer in a **loop** (one exchange per chunk). Live CAT protocols loop per channel and show the commands the packer issues (`MR` / `MNA` on read, `MW` / `MNA` on write for Kenwood TH-F6). Write loops also note skipped address ranges and per-block delays when the configuration specifies them.

Switch to **JSON** to inspect the raw `readMemory` or `writeMemory` steps from the radio configuration.

After a successful driver read on that card (including **Read from Radio**, a write-review read, a pre-write backup read, or menu capture), configurations with a `firmware` gate may show a read-only line directly under the Driver sub-tabs on every sub-tab and in diagram or JSON view: `Firmware: <value> · matches (<label>)` or `Firmware: <value> · not tested (<label>)`. The line stays hidden until a read completes and when the driver has no gate. A matching version produces no extra toast. A mismatch that still reads memory shows a warning toast with the rule message (and a note that channels were read but not tested on that firmware). A refusal on a main **Read from Radio** shows the driver error only in the read progress dialog (no extra toast).

## Channels and settings

These views are **memory maps**, not serial sequences. **Channels** shows structs bound onto portable channel records (and names/extras). **Settings** shows the remaining radio-wide structs, opening on the `settings` struct when one exists. An address bar shows where each struct lives in EEPROM. Select a struct chip to see one record’s packing: multi-byte fields as cells, bitfields as bits 7–0, plus a field table. JSON is the filtered memory-map document for that tab.
