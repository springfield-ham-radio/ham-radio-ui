import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  listSerialPorts,
  parseUsbVendorOrProductId,
  serialPortHardwareFromPortInfo,
} from '../../app/utils/serial-port-info.ts';
import { resetSerialPortHardwareCache } from '../../app/utils/serial-port-hardware-cache.ts';

vi.mock('tauri-plugin-serialplugin-api', () => ({
  SerialPort: {
    available_ports: vi.fn(),
  },
}));

describe('parseUsbVendorOrProductId', () => {
  it('parses decimal and 0x hex vendor/product ids', () => {
    expect(parseUsbVendorOrProductId('1027')).toBe(1027);
    expect(parseUsbVendorOrProductId('0x0403')).toBe(0x0403);
    expect(parseUsbVendorOrProductId('0X1A86')).toBe(0x1a86);
  });

  it('treats Unknown and empty strings as missing', () => {
    expect(parseUsbVendorOrProductId('Unknown')).toBeUndefined();
    expect(parseUsbVendorOrProductId('')).toBeUndefined();
    expect(parseUsbVendorOrProductId('   ')).toBeUndefined();
  });
});

describe('serialPortHardwareFromPortInfo', () => {
  it('maps plugin port metadata into hardware kinds and normalized fields', () => {
    expect(
      serialPortHardwareFromPortInfo('/dev/cu.usbserial-1', {
        type: 'USB',
        vid: '1027',
        pid: '24577',
        manufacturer: 'FTDI',
        product: 'FT232R',
        serial_number: 'Unknown',
      }),
    ).toEqual({
      path: '/dev/cu.usbserial-1',
      kind: 'usb',
      vid: 1027,
      pid: 24577,
      manufacturer: 'FTDI',
      product: 'FT232R',
      serialNumber: undefined,
    });

    expect(
      serialPortHardwareFromPortInfo('COM9', {
        type: 'Bluetooth',
        vid: 'Unknown',
        pid: 'Unknown',
        manufacturer: 'Unknown',
        product: 'Unknown',
        serial_number: 'ABC',
      }),
    ).toEqual({
      path: 'COM9',
      kind: 'bluetooth',
      serialNumber: 'ABC',
    });
  });
});

describe('listSerialPorts', () => {
  beforeEach(async () => {
    resetSerialPortHardwareCache();
    const { SerialPort } = await import('tauri-plugin-serialplugin-api');
    vi.mocked(SerialPort.available_ports).mockReset();
  });

  it('returns paths and info records from available_ports', async () => {
    const { SerialPort } = await import('tauri-plugin-serialplugin-api');

    vi.mocked(SerialPort.available_ports).mockResolvedValue({
      COM3: {
        type: 'USB',
        vid: '0x067B',
        pid: '2303',
        manufacturer: 'Prolific',
        product: 'USB-Serial',
        serial_number: 'Unknown',
      },
    });

    await expect(listSerialPorts()).resolves.toEqual({
      paths: ['COM3'],
      info: {
        COM3: {
          path: 'COM3',
          kind: 'usb',
          vid: 0x067b,
          pid: 2303,
          manufacturer: 'Prolific',
          product: 'USB-Serial',
          serialNumber: undefined,
        },
      },
    });
  });
});