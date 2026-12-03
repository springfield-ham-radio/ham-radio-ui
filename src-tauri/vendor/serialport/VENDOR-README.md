# Vendored `serialport` 4.10.1

HamBench patches upstream `serialport` so opening a macOS PTY slave at a non-zero baud rate ignores `nix::errno::Errno::ENOTTY` from `IOSSIOSPEED`, `TIOCEXCL`, and `tcflush` (PTY slaves have no line discipline or modem ioctls).

Changes (macOS only, raw `nix::errno::Errno` match — not `Error::description` strings such as nix’s `"Not a typewriter"`):

- `src/posix/ioctl.rs` — `iossiospeed_raw`, `iossiospeed`, `tiocexcl`
- `src/posix/termios.rs` — `set_termios` (via `iossiospeed`)
- `src/posix/tty.rs` — `TTYPort::open` (`tcflush`), `TTYPort::set_baud_rate`

Remove this vendor tree and `[patch.crates-io]` when upstream accepts the same behavior or HamBench moves to a fixed release that includes it.

License: see `LICENSE.txt` (upstream MIT/OR).