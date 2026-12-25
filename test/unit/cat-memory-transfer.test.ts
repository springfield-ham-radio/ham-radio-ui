import { describe, expect, it } from 'vitest';
import { firmwareWarnReadOnlyBannerText } from '../../app/utils/radio-firmware-gate-ui.ts';
import {
  CAT_MEMORY_TRANSFER_BLOCKED_DESCRIPTION,
  aprsConnectBlocked,
  isCatMemoryTransferBlocked,
  markCatBusySerialPorts,
  writeToRadioTooltip,
} from '../../app/utils/cat-memory-transfer.ts';

describe('CAT memory transfer guard', () => {
  it('should block only the serial port CAT holds', () => {
    const lockedPorts = ['/dev/cu.usbserial-cat'];

    expect(isCatMemoryTransferBlocked([], '/dev/cu.usbserial-cat')).toBe(false);
    expect(isCatMemoryTransferBlocked(lockedPorts, undefined)).toBe(false);
    expect(isCatMemoryTransferBlocked(lockedPorts, '/dev/cu.usbserial-other')).toBe(false);
    expect(isCatMemoryTransferBlocked(lockedPorts, '/dev/cu.usbserial-cat')).toBe(true);
  });

  it('allows the same saved adapter name and blocks only a live session', () => {
    const path = 'usbserial-AI2SP9LC';

    expect(isCatMemoryTransferBlocked([], path)).toBe(false);
    expect(isCatMemoryTransferBlocked([path], path)).toBe(true);
    expect(aprsConnectBlocked([path], path, path)).toBe(false);
    expect(aprsConnectBlocked([path], path, undefined)).toBe(true);
    expect(aprsConnectBlocked(['usbserial-other'], path)).toBe(false);
  });

  it('should not block APRS on a second port while CAT holds the programming port', () => {
    expect(aprsConnectBlocked(['/dev/cu.usbserial-cat'], '/dev/cu.usbserial-aprs', '/dev/cu.usbserial-aprs')).toBe(
      false,
    );
    expect(isCatMemoryTransferBlocked(['/dev/cu.usbserial-cat'], '/dev/cu.usbserial-aprs')).toBe(false);
  });

  it('should label CAT-busy ports so a second adapter stays selectable', () => {
    const marked = markCatBusySerialPorts(
      [
        { label: 'usbserial-cat', value: '/dev/cu.usbserial-cat' },
        { label: 'usbserial-other', value: '/dev/cu.usbserial-other' },
      ],
      ['/dev/cu.usbserial-cat'],
    );

    expect(marked[0]).toMatchObject({
      value: '/dev/cu.usbserial-cat',
      label: 'usbserial-cat (CAT)',
      disabled: true,
    });
    expect(marked[1]).toEqual({
      label: 'usbserial-other',
      value: '/dev/cu.usbserial-other',
    });
  });

  it('should omit CAT-busy ports when connecting another session', () => {
    const available = markCatBusySerialPorts(
      [
        { label: 'usbserial-cat', value: '/dev/cu.usbserial-cat' },
        { label: 'usbserial-other', value: '/dev/cu.usbserial-other' },
      ],
      ['/dev/cu.usbserial-cat'],
      { omitBusy: true },
    );

    expect(available).toEqual([{ label: 'usbserial-other', value: '/dev/cu.usbserial-other' }]);
  });

  it('should explain Write when memory is missing or unsupported', () => {
    expect(
      writeToRadioTooltip({
        hasLoadedMemory: false,
        writeSupported: true,
      }),
    ).toBe('Open a memory file or read from a radio first');

    expect(
      writeToRadioTooltip({
        hasLoadedMemory: true,
        writeSupported: false,
        radioName: 'Kenwood TM-D710A',
      }),
    ).toBe('Kenwood TM-D710A does not support writing memory');

    expect(
      writeToRadioTooltip({
        hasLoadedMemory: true,
        writeSupported: true,
      }),
    ).toBe('Write to Radio');

    expect(
      writeToRadioTooltip({
        hasLoadedMemory: true,
        writeSupported: false,
        readOnly: true,
      }),
    ).toBe('This driver is read-only.');

    const firmwareMessage = firmwareWarnReadOnlyBannerText({
      variable: 'firmwareVersion',
      label: 'stock firmware 2.01.x',
      value: 'EGZUMER v0.22',
      matched: false,
      action: 'warn',
    });

    expect(
      writeToRadioTooltip({
        hasLoadedMemory: true,
        writeSupported: true,
        firmwareWarnReadOnly: true,
        firmwareReadOnlyMessage: firmwareMessage,
      }),
    ).toBe(firmwareMessage);
  });

  it('should keep the CAT busy-port copy specific to that adapter', () => {
    expect(CAT_MEMORY_TRANSFER_BLOCKED_DESCRIPTION).toContain('another serial port');
  });
});
