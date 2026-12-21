import { describe, expect, it } from 'vitest';
import {
  packetFrameBadgeTone,
  packetFramePillLabel,
  packetFrameSummary,
  packetFrameTypeLabel,
  packetHexDumpRangeLabel,
  packetMonitorRowSeq,
  packetRowConnectTarget,
} from '~/utils/packet-monitor-ui';
import type { PacketMonitorRow } from '~/utils/packet-monitor';

const row: PacketMonitorRow = {
  id: 1,
  at: 0,
  dir: 'rx',
  source: 'N0CALL',
  destination: 'W1AW-1',
  path: 'WIDE1-1',
  control: 'UI',
  ns: '2',
  nr: '1',
  pf: 'P',
  cr: 'cmd',
  pid: 'f0',
  text: 'hello',
  hex: '68656c6c6f',
  frameBytes: new Uint8Array(),
  group: 'U',
};

describe('packet-monitor-ui', () => {
  it('normalizes frame pill labels and sequence', () => {
    expect(packetFramePillLabel('UI')).toBe('UI');
    expect(packetMonitorRowSeq(row)).toBe('2/1');
  });

  it('picks connect targets', () => {
    expect(packetRowConnectTarget(row)).toBe('W1AW-1');
    expect(packetRowConnectTarget({ ...row, destination: 'APRS' })).toBeUndefined();
  });

  it('summarizes frames and hex ranges', () => {
    expect(packetFrameBadgeTone(row)).toBe('primary');
    expect(packetFrameSummary(row)).toContain('W1AW-1');
    expect(packetHexDumpRangeLabel(29)).toBe('Offset 0x0000 – 0x001C');
    expect(packetHexDumpRangeLabel(0)).toBe('No bytes');
    expect(packetFrameTypeLabel('I')).toBe('I-Frame');
    expect(packetFrameTypeLabel('UI')).toBe('UI-Frame');
  });
});
