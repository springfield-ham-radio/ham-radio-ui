import { describe, expect, it } from 'vitest';
import {
  SNIFFER_CAPTURE_FILE_KIND,
  SNIFFER_CAPTURE_FILE_VERSION,
  defaultSnifferCaptureFileName,
  serializeSnifferCaptureFile,
  snifferCaptureEntryCount,
  snifferPacketsFromSerialLog,
} from '../../app/utils/sniffer-capture.ts';
import type { SnifferPacket, SnifferStatus } from '../../app/utils/sniffer-api.ts';

const status: SnifferStatus = {
  running: false,
  computerPort: '/dev/tty.usbserial-A',
  radioPort: '/dev/tty.usbserial-B',
  baudRate: 9600,
  startedAt: '2026-08-28T19:00:00.000Z',
  logFile: 'radio-sniffer.json',
  packetCount: 1,
};

const packets: SnifferPacket[] = [
  {
    id: 1,
    timestamp: '000.010',
    elapsedMs: 10,
    direction: 'COMPUTER->RADIO',
    data: [0x50, 0xbb],
  },
];

const log = {
  metadata: {
    startTime: '2026-08-28T19:00:00.000Z',
    endTime: '2026-08-28T19:00:02.000Z',
    totalEntries: 1,
    version: '1.0.0',
  },
  entries: [{ timestamp: '000.010', elapsedMs: 10, direction: 'SEND' as const, data: [0x50, 0xbb] }],
};

describe('defaultSnifferCaptureFileName', () => {
  it('should include a filesystem-safe timestamp', () => {
    expect(defaultSnifferCaptureFileName(new Date('2026-08-28T19:44:01.250Z'))).toBe(
      'sniffer-capture-2026-08-28T19-44-01-250Z.json',
    );
  });
});

describe('serializeSnifferCaptureFile', () => {
  it('should wrap sniffer status, packets, and SerialLogger data for agent review', () => {
    const json = serializeSnifferCaptureFile({
      status,
      packets,
      log,
      savedAt: new Date('2026-08-28T19:45:00.000Z'),
    });
    const parsed = JSON.parse(json) as Record<string, unknown>;

    expect(parsed.kind).toBe(SNIFFER_CAPTURE_FILE_KIND);
    expect(parsed.version).toBe(SNIFFER_CAPTURE_FILE_VERSION);
    expect(parsed.computerPort).toBe('/dev/tty.usbserial-A');
    expect(parsed.radioPort).toBe('/dev/tty.usbserial-B');
    expect(parsed.baudRate).toBe(9600);
    expect(parsed.savedAt).toBe('2026-08-28T19:45:00.000Z');
    expect(parsed.packets).toEqual(packets);
    expect(parsed.log).toEqual(log);
  });

  it('should preserve optional baud events on the SerialLogger log payload', () => {
    const logWithEvents = {
      ...log,
      events: [{ type: 'baud', elapsedMs: 1, port: 'radio', baudRate: 57600 }],
    };
    const json = serializeSnifferCaptureFile({ status, packets, log: logWithEvents });
    const parsed = JSON.parse(json) as { log?: { events?: unknown[] } };
    expect(parsed.log?.events).toHaveLength(1);
  });
});

describe('snifferCaptureEntryCount', () => {
  it('should prefer SerialLogger entries when present', () => {
    expect(snifferCaptureEntryCount(log, packets)).toBe(1);
  });

  it('should fall back to packet count when the log is missing', () => {
    expect(snifferCaptureEntryCount(undefined, packets)).toBe(1);
  });
});

describe('snifferPacketsFromSerialLog', () => {
  it('should coalesce consecutive same-direction byte entries into frames', () => {
    const result = snifferPacketsFromSerialLog({
      metadata: log.metadata,
      entries: [
        { timestamp: '000.010', elapsedMs: 10, direction: 'SEND', data: [0x50] },
        { timestamp: '000.011', elapsedMs: 11, direction: 'SEND', data: [0xbb] },
        { timestamp: '000.020', elapsedMs: 20, direction: 'RECV', data: [0x06] },
        { timestamp: '000.030', elapsedMs: 30, direction: 'SEND', data: [0x01, 0x02] },
      ],
    });

    expect(result).toEqual([
      {
        id: 1,
        timestamp: '000.010',
        elapsedMs: 10,
        direction: 'COMPUTER->RADIO',
        data: [0x50, 0xbb],
        description: undefined,
      },
      {
        id: 2,
        timestamp: '000.020',
        elapsedMs: 20,
        direction: 'RADIO->COMPUTER',
        data: [0x06],
        description: undefined,
      },
      {
        id: 3,
        timestamp: '000.030',
        elapsedMs: 30,
        direction: 'COMPUTER->RADIO',
        data: [0x01, 0x02],
        description: undefined,
      },
    ]);
  });

  it('should return an empty list when the log has no entries', () => {
    expect(snifferPacketsFromSerialLog(undefined)).toEqual([]);
    expect(snifferPacketsFromSerialLog({})).toEqual([]);
  });
});
