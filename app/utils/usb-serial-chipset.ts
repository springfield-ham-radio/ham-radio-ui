import type { SerialPortHardware } from '~/utils/serial-port-info';

export interface UsbSerialChipsetInfo {
  label: string;
  hint?: string;
}

const PROLIFIC_WINDOWS_HINT =
  'Some Prolific adapters are blocked by the Windows driver (Device Manager error code 10).';

const VID_LABELS: Record<number, { label: string; prolific?: boolean }> = {
  0x0403: { label: 'FTDI' },
  0x1a86: { label: 'WCH CH340/CH341' },
  0x10c4: { label: 'Silicon Labs CP210x' },
  0x067b: { label: 'Prolific PL2303', prolific: true },
  0x0483: { label: 'STMicroelectronics USB serial' },
};

export function usbSerialChipset(
  hw: SerialPortHardware | undefined,
  options?: { platform?: string },
): UsbSerialChipsetInfo | undefined {
  if (!hw) {
    return undefined;
  }

  if (hw.kind === 'bluetooth') {
    return { label: 'Bluetooth' };
  }

  if (hw.kind !== 'usb') {
    return undefined;
  }

  const vid = hw.vid;

  if (vid !== undefined) {
    const known = VID_LABELS[vid];

    if (known) {
      const hint =
        known.prolific && options?.platform?.toLowerCase() === 'windows' ? PROLIFIC_WINDOWS_HINT : undefined;

      return { label: known.label, hint };
    }
  }

  const fallback = hw.product?.trim() || hw.manufacturer?.trim() || 'USB serial';

  return { label: fallback };
}

export function prolificWindowsHint(
  hw: SerialPortHardware | undefined,
  platform: string | undefined,
): string | undefined {
  if (platform?.toLowerCase() !== 'windows') {
    return undefined;
  }

  return usbSerialChipset(hw, { platform })?.hint;
}