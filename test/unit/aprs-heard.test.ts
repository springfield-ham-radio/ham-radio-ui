import { describe, expect, it } from 'vitest';
import { canonicalAx25Call, encodeAx25Ui, parseAx25Ui } from '../../app/utils/aprs-ax25.ts';
import { decodeAprsMonitorLine, decodeAx25UiAprs } from '../../app/utils/aprs-decode.ts';
import {
  APRS_HEARD_DIRECT_WINDOW_MS,
  APRS_STATION_STALE_MS,
  aprsStationHeardStatus,
  classifyAprsHeardPath,
  isAprsStationStale,
} from '../../app/utils/aprs-heard.ts';
import { createAprsFoldState, foldAprsLine, mergeAprsStationHeardFields, type AprsStation } from '../../app/utils/aprs-stations.ts';
import { aprsMapFeatures, APRS_STATION_SENT_MARKER_COLOR, aprsStationCirclePaint } from '../../app/utils/aprs-map.ts';
import { MAP_STATION_OTHER_PIN_COLOR } from '../../app/utils/map-page-layers.ts';
import { mapAprsHeardStations } from '../../app/utils/map-page-layers.ts';

function kissHeard(sourceCall: string, info: string, path: Array<{ call: string; repeated?: boolean }> = []) {
  const source = canonicalAx25Call(sourceCall);
  const hops = path.map((hop) => {
    const parsed = canonicalAx25Call(hop.call);

    return parsed ? { ...parsed, repeated: hop.repeated } : undefined;
  });

  if (!source || hops.some((hop) => !hop)) {
    return undefined;
  }

  const frame = encodeAx25Ui(source, info, hops.filter((hop) => hop !== undefined));
  const parsed = frame ? parseAx25Ui(frame) : undefined;

  return parsed ? decodeAx25UiAprs(parsed) : undefined;
}

describe('classifyAprsHeardPath', () => {
  it('marks an empty path and unmarked WIDE hops as direct', () => {
    expect(classifyAprsHeardPath([])).toEqual({ kind: 'direct' });
    expect(classifyAprsHeardPath(['WIDE1-1', 'WIDE2-1'])).toEqual({ kind: 'direct' });
    expect(decodeAprsMonitorLine('N0CALL>APRS:!4903.50N/07201.75W-Test').heard).toEqual({ kind: 'direct' });
    expect(decodeAprsMonitorLine('N0CALL>APRS,WIDE1-1,WIDE2-1:!4903.50N/07201.75W-').heard).toEqual({ kind: 'direct' });
    expect(kissHeard('N0CALL', '>hi')?.heard).toEqual({ kind: 'direct' });
    expect(kissHeard('N0CALL', '>hi', [{ call: 'WIDE1-1' }, { call: 'WIDE2-1' }])?.heard).toEqual({ kind: 'direct' });
  });

  it('uses the last H-marked hop as the via call', () => {
    expect(classifyAprsHeardPath(['DIGI1*', 'DIGI2*', 'WIDE2-1'])).toEqual({ kind: 'digipeated', via: 'DIGI2' });
    expect(classifyAprsHeardPath(['KT5TK-1*', 'WIDE2-1'])).toEqual({ kind: 'digipeated', via: 'KT5TK-1' });
    expect(decodeAprsMonitorLine('N0CALL>APRS,DIGI1*,DIGI2*,WIDE2-1:>hi').heard).toEqual({ kind: 'digipeated', via: 'DIGI2' });
    expect(decodeAprsMonitorLine('N0CALL>APRS,WIDE1*:>hi').heard).toEqual({ kind: 'digipeated', via: 'WIDE1' });
    expect(kissHeard('N0CALL', '>hi', [{ call: 'DIGI1', repeated: true }, { call: 'WIDE2-1' }])?.heard).toEqual({
      kind: 'digipeated',
      via: 'DIGI1',
    });
    expect(kissHeard('K5KTF-4', '>hi', [{ call: 'KT5TK-1', repeated: true }, { call: 'WIDE2-1' }])?.path).toEqual([
      'KT5TK-1*',
      'WIDE2-1',
    ]);
  });

  it('does not treat the destination command bit as a digipeater H bit', () => {
    const packet = kissHeard('N0CALL', '>hi');
    const source = canonicalAx25Call('N0CALL');
    const frame = source ? encodeAx25Ui(source, '>hi') : undefined;
    const parsed = frame ? parseAx25Ui(frame) : undefined;

    expect(parsed?.destination.repeated).toBeUndefined();
    expect(parsed?.source.repeated).toBeUndefined();
    expect(parsed?.path).toEqual([]);
    expect(packet?.heard).toEqual({ kind: 'direct' });
    expect(packet?.path).toEqual([]);
  });

  it('detects q-constructs and TCPIP as internet', () => {
    expect(classifyAprsHeardPath(['qAR', 'K5KTF-4'])).toEqual({ kind: 'internet', via: 'K5KTF-4' });
    expect(classifyAprsHeardPath(['TCPIP*'])).toEqual({ kind: 'internet', via: 'TCPIP' });
    expect(decodeAprsMonitorLine('N0CALL>APRS,qAR,K5KTF-4:!4903.50N/07201.75W-').heard).toEqual({
      kind: 'internet',
      via: 'K5KTF-4',
    });
    expect(decodeAprsMonitorLine('N0CALL>APRS,TCPIP*:>hi').heard).toEqual({ kind: 'internet', via: 'TCPIP' });
    expect(kissHeard('N0CALL', '>hi', [{ call: 'QAR' }, { call: 'K5KTF-4' }])?.heard).toEqual({
      kind: 'internet',
      via: 'K5KTF-4',
    });
    expect(kissHeard('N0CALL', '>hi', [{ call: 'TCPIP', repeated: true }])?.heard).toEqual({ kind: 'internet', via: 'TCPIP' });
  });
});

describe('aprsStationHeardStatus', () => {
  const base: AprsStation = {
    callsign: 'N0CALL',
    packetCount: 1,
    lastHeardAt: '2026-01-01T00:00:00.000Z',
    lastPacket: decodeAprsMonitorLine('N0CALL>APRS:>x'),
  };

  it('prefers direct inside the recency window', () => {
    const now = Date.parse('2026-01-01T00:05:00.000Z');
    const station: AprsStation = {
      ...base,
      lastHeardDirectAt: '2026-01-01T00:04:00.000Z',
      lastHeardDigiAt: '2026-01-01T00:04:59.000Z',
      lastHeardDigipeater: 'WIDE1-1',
    };

    expect(aprsStationHeardStatus(station, now)).toBe('direct');
  });

  it('uses the newest path after the direct window', () => {
    const now = Date.parse('2026-01-01T01:00:00.000Z');
    const station: AprsStation = {
      ...base,
      lastHeardDirectAt: '2026-01-01T00:00:00.000Z',
      lastHeardDigiAt: '2026-01-01T00:55:00.000Z',
    };

    expect(aprsStationHeardStatus(station, now)).toBe('digipeated');
    expect(now - Date.parse(station.lastHeardDirectAt!)).toBeGreaterThan(APRS_HEARD_DIRECT_WINDOW_MS);
  });

  it('keeps direct-only stations direct after the window', () => {
    const now = Date.parse('2026-01-02T00:00:00.000Z');
    const station: AprsStation = {
      ...base,
      lastHeardDirectAt: '2026-01-01T00:00:00.000Z',
    };

    expect(aprsStationHeardStatus(station, now)).toBe('direct');
  });
});

describe('foldAprsLine heard timestamps', () => {
  it('records direct and digipeated without clearing the other path', () => {
    const state = createAprsFoldState();
    foldAprsLine(
      state,
      'digi',
      decodeAprsMonitorLine('N0CALL>APRS,WIDE1-1*:!4903.50N/07201.75W-'),
      '2026-01-01T00:00:00.000Z',
    );
    foldAprsLine(state, 'direct', decodeAprsMonitorLine('N0CALL>APRS:!4904.00N/07202.00W-'), '2026-01-01T00:01:00.000Z');

    const station = state.stations[0];

    expect(station?.lastHeardDigipeater).toBe('WIDE1-1');
    expect(station?.lastHeardDirectAt).toBe('2026-01-01T00:01:00.000Z');
    expect(station?.lastHeardDigiAt).toBe('2026-01-01T00:00:00.000Z');
  });

  it('skips heard timestamps for transmitted frames', () => {
    const state = createAprsFoldState();
    const packet = decodeAprsMonitorLine('N0CALL>APRS,WIDE1-1:!4903.50N/07201.75W-');

    foldAprsLine(state, 'tx', packet, '2026-01-01T00:00:00.000Z', { origin: 'transmitted' });

    expect(state.stations[0]?.lastHeardDirectAt).toBeUndefined();
    expect(state.stations[0]?.position?.value.label).toContain('49° 03.50′ N');

    const feature = aprsMapFeatures(state.stations, undefined, Date.parse('2026-01-01T00:00:00.000Z')).features[0];

    expect(feature?.properties.heard).toBe('none');
  });
});

describe('isAprsStationStale', () => {
  const now = Date.parse('2026-06-15T12:00:00.000Z');

  it('is not stale just under 24 hours', () => {
    expect(isAprsStationStale('2026-06-14T12:00:01.000Z', now)).toBe(false);
  });

  it('is stale just over 24 hours', () => {
    expect(isAprsStationStale('2026-06-14T11:59:59.000Z', now)).toBe(true);
  });

  it('is not stale at exactly 24 hours', () => {
    expect(isAprsStationStale(new Date(now - APRS_STATION_STALE_MS).toISOString(), now)).toBe(false);
  });

  it('treats a future last heard time as recent', () => {
    expect(isAprsStationStale('2026-06-15T13:00:00.000Z', now)).toBe(false);
  });

  it('treats an invalid timestamp as recent', () => {
    expect(isAprsStationStale('not-a-date', now)).toBe(false);
  });
});

describe('aprsStationCirclePaint', () => {
  it('keeps selected first and leaves an unclassified pin off the direct green', () => {
    const color = aprsStationCirclePaint()['circle-color'];

    expect(color?.[1]).toEqual(['==', ['get', 'selected'], 1]);
    expect(color?.at(-1)).toBe(APRS_STATION_SENT_MARKER_COLOR);
    expect(color).not.toContain(MAP_STATION_OTHER_PIN_COLOR);
    expect(APRS_STATION_SENT_MARKER_COLOR).not.toBe(MAP_STATION_OTHER_PIN_COLOR);
  });
});

describe('mapAprsHeardStations', () => {
  it('keeps direct timestamps from an older card when the newer card is digipeated only', () => {
    const direct: AprsStation = {
      callsign: 'N0CALL',
      packetCount: 1,
      lastHeardAt: '2026-01-01T00:00:00.000Z',
      lastHeardDirectAt: '2026-01-01T00:00:00.000Z',
      lastPacket: decodeAprsMonitorLine('N0CALL>APRS:>x'),
    };
    const digi: AprsStation = {
      callsign: 'N0CALL',
      packetCount: 2,
      lastHeardAt: '2026-01-01T00:05:00.000Z',
      lastHeardDigiAt: '2026-01-01T00:05:00.000Z',
      lastHeardDigipeater: 'WIDE1-1',
      lastPacket: decodeAprsMonitorLine('N0CALL>APRS,WIDE1-1*:>y'),
    };

    const merged = mapAprsHeardStations([[direct], [digi]]);

    expect(merged[0]?.lastHeardDirectAt).toBe('2026-01-01T00:00:00.000Z');
    expect(merged[0]?.lastHeardDigipeater).toBe('WIDE1-1');
  });

  it('mergeAprsStationHeardFields keeps the newer via for each path', () => {
    const left: AprsStation = {
      callsign: 'N0CALL',
      packetCount: 1,
      lastHeardAt: '2026-01-01T00:00:00.000Z',
      lastHeardDigiAt: '2026-01-01T00:00:00.000Z',
      lastHeardDigipeater: 'DIGI1',
      lastPacket: decodeAprsMonitorLine('N0CALL>APRS:>x'),
    };
    const right: AprsStation = {
      callsign: 'N0CALL',
      packetCount: 1,
      lastHeardAt: '2026-01-01T00:01:00.000Z',
      lastHeardDigiAt: '2026-01-01T00:01:00.000Z',
      lastHeardDigipeater: 'DIGI2',
      lastPacket: decodeAprsMonitorLine('N0CALL>APRS:>y'),
    };

    mergeAprsStationHeardFields(left, right);

    expect(left.lastHeardDigipeater).toBe('DIGI2');
  });
});
