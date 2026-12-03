# Vendored `serialport` 4.10.1

HamBench patches upstream `serialport` so opening a macOS PTY slave at a non-zero baud rate ignores `ENOTTY` from `IOSSIOSPEED` (virtual sniffer vendor ports have no line speed).

Changes (macOS only):

- `src/posix/termios.rs` — `set_termios`: tolerate `ENOTTY` after `IOSSIOSPEED`
- `src/posix/tty.rs` — `TTYPort::set_baud_rate`: same

Remove this vendor tree and `[patch.crates-io]` when upstream accepts the same behavior or HamBench moves to a fixed release that includes it.

License: see `LICENSE.txt` (upstream MIT/OR).