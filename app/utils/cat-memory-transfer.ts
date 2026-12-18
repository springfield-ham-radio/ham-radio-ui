import type { SerialSessionKind } from '~/composables/useCatPortLock';
import type { SerialPortOption } from '~/utils/serial-port-list';

/** Shown when Read or Write targets a port CAT already holds. */
export const CAT_MEMORY_TRANSFER_BLOCKED_TITLE = 'CAT session is using this port';

/** Toast copy when memory I/O is aimed at a live CAT serial port. */
export const CAT_MEMORY_TRANSFER_BLOCKED_DESCRIPTION =
  'Choose another serial port, or disconnect CAT on this one.';

/** Read/Write refusal copy for whichever session already holds the port. */
export function memoryTransferBlockedMessage(kind: SerialSessionKind = 'cat'): { title: string; description: string } {
  if (kind === 'aprs') {
    return {
      title: 'APRS receive is using this port',
      description: 'Choose another serial port, or disconnect APRS on this one.',
    };
  }

  if (kind === 'memory') {
    return {
      title: 'Serial port in use',
      description: 'Another radio is already reading or writing on this port.',
    };
  }

  return {
    title: CAT_MEMORY_TRANSFER_BLOCKED_TITLE,
    description: CAT_MEMORY_TRANSFER_BLOCKED_DESCRIPTION,
  };
}

/**
 * True when CAT already owns `serialPortPath`.
 *
 * Other ports stay free for a second radio's read, write, or CAT session.
 */
export function isCatMemoryTransferBlocked(
  lockedPorts: readonly string[],
  serialPortPath: string | undefined,
): boolean {
  return Boolean(serialPortPath && lockedPorts.includes(serialPortPath));
}

/**
 * True when another live session already holds this adapter.
 *
 * The same saved name may be stored for memory and APRS. This only refuses a
 * second open while the first session is still connected. The card that
 * already holds the port is not blocked from its own session.
 */
export function aprsConnectBlocked(
  lockedPorts: readonly string[],
  path: string,
  heldByThisCard?: string,
): boolean {
  return lockedPorts.includes(path) && heldByThisCard !== path;
}

/** Toolbar tooltip for Write to Radio. */
export function writeToRadioTooltip(options: {
  hasLoadedMemory: boolean;
  writeSupported: boolean;
  readOnly?: boolean;
  firmwareWarnReadOnly?: boolean;
  firmwareReadOnlyMessage?: string;
  radioName?: string;
}): string {
  if (!options.hasLoadedMemory) {
    return 'Open a memory file or read from a radio first';
  }

  if (options.firmwareWarnReadOnly) {
    return options.firmwareReadOnlyMessage ?? 'Writing is disabled for this firmware.';
  }

  if (!options.writeSupported) {
    if (options.readOnly) {
      return 'This driver is read-only.';
    }

    return `${options.radioName ?? 'This radio'} does not support writing memory`;
  }

  return 'Write to Radio';
}

/**
 * Label and disable serial ports that a CAT session already holds so Read and
 * Write can still pick a second adapter.
 *
 * Pass `omitBusy` on the CAT connect dialog so those ports are not choices.
 */
export function markCatBusySerialPorts(
  ports: SerialPortOption[],
  lockedPorts: readonly string[],
  options?: { omitBusy?: boolean; holders?: Partial<Record<string, SerialSessionKind>> },
): Array<SerialPortOption & { disabled?: boolean; description?: string }> {
  if (options?.omitBusy) {
    return ports.filter((port) => !lockedPorts.includes(port.value));
  }

  return ports.map((port) => {
    if (!lockedPorts.includes(port.value)) {
      return port;
    }

    const holder = options?.holders?.[port.value];
    const name = holder === 'aprs' ? 'APRS' : holder === 'memory' ? 'Read/Write' : 'CAT';

    return {
      ...port,
      label: `${port.label} (${name})`,
      description: `Disconnect ${name} to use this port`,
      disabled: true,
    };
  });
}
