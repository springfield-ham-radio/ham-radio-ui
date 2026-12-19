import { describe, expect, it } from 'vitest';
import { usbSerialChipset } from '../../app/utils/usb-serial-chipset.ts';
import type { SerialPortHardware } from '../../app/utils/serial-port-info.ts';

describe('usbSerialChipset', () => {
  const usb = (vid: number, overrides: Partial<SerialPortHardware> = {}): SerialPortHardware => ({
    path: '/dev/cu.test',
    kind: 'usb',
    vid,
    ...overrides,
  });

  it('labels the five known USB vendor ids', () => {
    expect(usbSerialChipset(usb(0x0403))?.label).toBe('FTDI');
    expect(usbSerialChipset(usb(0x1a86))?.label).toBe('WCH CH340/CH341');
    expect(usbSerialChipset(usb(0x10c4))?.label).toBe('Silicon Labs CP210x');
    expect(usbSerialChipset(usb(0x067b))?.label).toBe('Prolific PL2303');
    expect(usbSerialChipset(usb(0x0483))?.label).toBe('STMicroelectronics USB serial');
  });

  it('falls back to product, manufacturer, then USB serial for other USB adapters', () => {
    expect(usbSerialChipset(usb(0x1234, { product: 'Custom cable' }))?.label).toBe('Custom cable');
    expect(usbSerialChipset(usb(0x1234, { manufacturer: 'Acme' }))?.label).toBe('Acme');
    expect(usbSerialChipset(usb(0x1234))?.label).toBe('USB serial');
  });

  it('labels Bluetooth and returns undefined for PCI, unknown, and missing input', () => {
    expect(usbSerialChipset({ path: 'x', kind: 'bluetooth' })?.label).toBe('Bluetooth');
    expect(usbSerialChipset({ path: 'x', kind: 'pci' })).toBeUndefined();
    expect(usbSerialChipset({ path: 'x', kind: 'unknown' })).toBeUndefined();
    expect(usbSerialChipset(undefined)).toBeUndefined();
  });

  it('adds the Windows Prolific hint without mentioning counterfeit adapters', () => {
    const info = usbSerialChipset(usb(0x067b), { platform: 'windows' });

    expect(info?.hint).toContain('Device Manager error code 10');
    expect(info?.hint?.toLowerCase()).not.toContain('counterfeit');
  });
});