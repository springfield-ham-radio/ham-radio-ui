import { describe, expect, it } from 'vitest';
import { serialPortOption, serialPortSelectItems } from '../../app/utils/serial-port-list.ts';

describe('serial port list', () => {
  const macPorts = [
    '/dev/cu.usbserial-A50285BI',
    '/dev/tty.usbserial-A50285BI',
    '/dev/cu.Bluetooth-Incoming-Port',
    '/dev/tty.Bluetooth-Incoming-Port',
    '/dev/cu.debug-console',
    '/dev/cu.wlan-debug',
    '/dev/cu.usbmodem123456',
  ];

  it('should keep only macOS callout devices and drop the tty twins', () => {
    expect(
      serialPortSelectItems(macPorts, { filterCommonPorts: false }).map((port) => port.value),
    ).toEqual([
      '/dev/cu.usbserial-A50285BI',
      '/dev/cu.Bluetooth-Incoming-Port',
      '/dev/cu.debug-console',
      '/dev/cu.wlan-debug',
      '/dev/cu.usbmodem123456',
    ]);
  });

  it('should hide common macOS system ports when the preference is on', () => {
    expect(
      serialPortSelectItems(macPorts, { filterCommonPorts: true }).map((port) => port.value),
    ).toEqual(['/dev/cu.usbserial-A50285BI', '/dev/cu.usbmodem123456']);
  });

  it('should strip the macOS callout prefix from labels', () => {
    expect(serialPortSelectItems(['/dev/cu.usbserial-A50285BI'], { filterCommonPorts: true })).toEqual([
      {
        label: 'usbserial-A50285BI',
        value: '/dev/cu.usbserial-A50285BI',
      },
    ]);
  });

  it('should leave Windows and Linux paths unchanged', () => {
    expect(
      serialPortSelectItems(['COM3', '/dev/ttyUSB0', '/dev/ttyACM0'], { filterCommonPorts: true }),
    ).toEqual([
      { label: 'COM3', value: 'COM3' },
      { label: '/dev/ttyUSB0', value: '/dev/ttyUSB0' },
      { label: '/dev/ttyACM0', value: '/dev/ttyACM0' },
    ]);
  });

  it('should match common system names case-insensitively', () => {
    expect(
      serialPortSelectItems(['/dev/cu.DEBUG-CONSOLE', '/dev/cu.usbserial-1'], { filterCommonPorts: true }).map(
        (port) => port.value,
      ),
    ).toEqual(['/dev/cu.usbserial-1']);
  });

  it('should hide Bluetooth incoming ports without the -Port suffix', () => {
    expect(
      serialPortSelectItems(['/dev/cu.Bluetooth-Incoming', '/dev/cu.usbserial-1'], { filterCommonPorts: true }).map(
        (port) => port.value,
      ),
    ).toEqual(['/dev/cu.usbserial-1']);
  });

  it('should hide custom names such as BryansHeadphones', () => {
    expect(
      serialPortSelectItems(['/dev/cu.BryansHeadphones', '/dev/cu.usbserial-AI2SP9LC'], {
        filterCommonPorts: false,
        excludedPortNames: ['BryansHeadphones'],
      }).map((port) => port.value),
    ).toEqual(['/dev/cu.usbserial-AI2SP9LC']);
  });

  it('should show a preference name in the selector and keep the system name as the description', () => {
    expect(
      serialPortSelectItems(['/dev/cu.usbserial-A50285BI', '/dev/ttyUSB0', 'COM3'], {
        filterCommonPorts: true,
        portAliases: [
          { systemName: 'usbserial-A50285BI', name: 'Kenwood cable' },
          { systemName: 'ttyUSB0', name: 'Baofeng cable' },
        ],
      }),
    ).toEqual([
      {
        label: 'Kenwood cable',
        value: '/dev/cu.usbserial-A50285BI',
        description: 'usbserial-A50285BI',
      },
      {
        label: 'Baofeng cable',
        value: '/dev/ttyUSB0',
        description: '/dev/ttyUSB0',
      },
      { label: 'COM3', value: 'COM3' },
    ]);
  });

  it('should match a full system path and ignore a fragment that would match every adapter', () => {
    expect(
      serialPortSelectItems(['/dev/cu.usbserial-A50285BI'], {
        filterCommonPorts: false,
        portAliases: [{ systemName: '/dev/cu.usbserial-A50285BI', name: 'Kenwood cable' }],
      }),
    ).toEqual([
      {
        label: 'Kenwood cable',
        value: '/dev/cu.usbserial-A50285BI',
        description: 'usbserial-A50285BI',
      },
    ]);

    expect(
      serialPortSelectItems(['/dev/cu.usbserial-A50285BI'], {
        filterCommonPorts: false,
        portAliases: [{ systemName: 'usb', name: 'Too broad' }],
      }),
    ).toEqual([{ label: 'usbserial-A50285BI', value: '/dev/cu.usbserial-A50285BI' }]);
  });

  it('should append chipset labels to descriptions and keep custom port names', () => {
    expect(
      serialPortOption('/dev/cu.usbserial-A50285BI', [{ systemName: 'usbserial-A50285BI', name: 'Kenwood cable' }], {
        hardware: { path: '/dev/cu.usbserial-A50285BI', kind: 'usb', vid: 0x067b },
      }),
    ).toEqual({
      label: 'Kenwood cable',
      value: '/dev/cu.usbserial-A50285BI',
      description: 'usbserial-A50285BI · Prolific PL2303',
    });

    expect(
      serialPortOption('COM3', [], {
        hardware: { path: 'COM3', kind: 'usb', vid: 0x0403 },
      }),
    ).toEqual({
      label: 'COM3',
      value: 'COM3',
      description: 'FTDI',
    });
  });

  it('should match custom names case-insensitively and against a pasted callout path', () => {
    expect(
      serialPortSelectItems(['/dev/cu.BryansHeadphones', '/dev/cu.usbserial-1'], {
        filterCommonPorts: true,
        excludedPortNames: ['/dev/cu.bryansheadphones'],
      }).map((port) => port.value),
    ).toEqual(['/dev/cu.usbserial-1']);
  });
});
