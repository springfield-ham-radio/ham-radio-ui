/** True when a canonical POSIX path is a sniffer virtual PTY (matches Rust `is_posix_virtual_serial_path`). */
export function isUnixVirtualSerialCanonical(canonical: string): boolean {
  return canonical.startsWith('/dev/pts/') || canonical.startsWith('/dev/ttys');
}