import { describe, expect, it } from 'vitest';
import { aprsLastBeaconLabel } from '~/composables/useAprsBeaconActions';
import {
  aprsHopCount,
  aprsStationFilterCounts,
  formatAprsAge,
} from '~/utils/aprs-station-filter';
import { aprsPanelTabsWithCounts } from '~/utils/aprs-panels';
import {
  aprsHeardHeroLabel,
  aprsInspectorSubtitle,
  aprsStationSummaryLine,
} from '~/utils/aprs-station-row';
import {
  catSubbarStatus,
  sMeterSegmentTone,
  sMeterSegmentZone,
  SMETER_SCALE_LABELS,
  SMETER_SCALE_TICKS,
} from '~/utils/cat-tuning';
import type { PacketMonitorRow } from '~/utils/packet-monitor';
import {
  packetFrameBadgeTone,
  packetFrameSummary,
  packetHexDumpRangeLabel,
} from '~/utils/packet-monitor-ui';
import { aprsHopTone } from '~/utils/radio-status-pill';
import type { AprsStation } from '~/utils/aprs-stations';

const packetRow: PacketMonitorRow = {
  id: 1,
  at: 0,
  dir: 'rx',
  source: 'N0CALL',
  destination: 'APRS',
  path: 'WIDE1-1',
  control: 'UI',
  ns: '',
  nr: '',
  pf: '',
  cr: '',
  pid: '',
  text: 'hello',
  hex: '',
  frameBytes: new Uint8Array([1, 2, 3, 4]),
  group: 'U',
};

const station: AprsStation = {
  callsign: 'N0CALL-1',
  firstHeardAt: '2026-01-01T00:00:00.000Z',
  lastHeardAt: '2026-01-01T00:01:30.000Z',
  packetCount: 2,
  lastPacket: { raw: 'N0CALL>APRS:!coord', path: ['WIDE1*'] },
  comment: { value: 'On the road', heardAt: '2026-01-01T00:01:30.000Z' },
};

describe('radio mockup helpers', () => {
  it('formats APRS ages and beacon labels', () => {
    const now = Date.parse('2026-01-01T00:02:00.000Z');

    expect(formatAprsAge(station.lastHeardAt, now)).toBe('30s');
    expect(aprsLastBeaconLabel(now - 30_000, now)).toBe('Last 30s ago');
    expect(aprsLastBeaconLabel(undefined, now)).toBeUndefined();
  });

  it('counts station filter chips and tab badges', () => {
    const nowMs = Date.parse('2026-01-01T00:05:00.000Z');
    const counts = aprsStationFilterCounts([station], { query: '', nowMs });

    expect(counts.all).toBe(1);
    expect(aprsPanelTabsWithCounts(3, 2).map((tab) => tab.badge)).toEqual([3, undefined, 2]);
  });

  it('summarizes APRS station rows', () => {
    const nowMs = Date.parse('2026-01-01T00:02:00.000Z');

    expect(aprsStationSummaryLine(station)).toBe('On the road');
    expect(aprsHeardHeroLabel(station, nowMs)).toContain('hop');
    expect(aprsHopTone(aprsHopCount(station, nowMs))).toBe('teal');
    expect(
      aprsInspectorSubtitle({
        station,
        distanceUnit: 'mi',
        nowMs,
        timeDisplay: { zone: 'utc', clock: '24h' },
      }),
    ).toContain('Last heard');
  });

  it('tones packet frames and hex ranges', () => {
    expect(packetFrameBadgeTone(packetRow)).toBe('primary');
    expect(packetFrameSummary(packetRow)).toBe(`${packetRow.source} → ${packetRow.destination}`);
    expect(packetHexDumpRangeLabel(packetRow.frameBytes.length)).toMatch(/^Offset 0x0000 – 0x[0-9A-F]{4}$/);
  });

  it('builds CAT toolbar and meter helpers', () => {
    expect(catSubbarStatus({ connected: false })).toBe('CAT Offline');
    expect(sMeterSegmentTone(9, 9)).toBe('on-primary');
    expect(sMeterSegmentTone(11, 11)).toBe('on-warning');
    expect(sMeterSegmentTone(12, 12)).toBe('on-error');
    expect(sMeterSegmentTone(12, 9)).toBeUndefined();
    expect([1, 9, 10, 11, 12, 13].map(sMeterSegmentZone)).toEqual(['primary', 'primary', 'warning', 'warning', 'error', 'error']);
    expect(SMETER_SCALE_LABELS.length).toBe(13);
    expect(SMETER_SCALE_TICKS.length).toBe(13);
    expect(SMETER_SCALE_TICKS.filter(Boolean)).toEqual(['1', '3', '5', '7', '9', '+20', '+40']);
  });
});
