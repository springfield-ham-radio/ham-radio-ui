import { describe, expect, it } from 'vitest';
import { canonicalAx25Call, encodeAx25Ui, parseAx25Ui } from '../../app/utils/aprs-ax25.ts';
import { decodeAprsMonitorLine, decodeAx25UiAprs } from '../../app/utils/aprs-decode.ts';
import {
  APRS_HEARD_DIRECT_WINDOW_MS,
  aprsStationHeardStatus,
  classifyAprsHeardPath,
} from '../../app/utils/aprs-heard.ts';
import { createAprsFoldState, foldAprsLine, mergeAprsStationHeardFields, type AprsStation } from '../../app/utils/aprs-stations.ts';
import { mapAprsHeardStations } from '../../app/utils/map-page-layers.ts';

describe('classifyAprsHeardPath', () => {
  it('marks an empty path and unmarked WIDE hops as direct', () => {
    expect(classifyAprsHeardPath([])).toEqual({ kind: 'direct' });
    expect(classifyAprsHeardPath(['WIDE1-1', 'WIDE2-1'])).toEqual({ kind: 'direct' });
  });

  it('uses the last H-marked hop as the via call', () => {
    expect(classifyAprsHeardPath(['DIGI1*', 'DIGI2*', 'WIDE2-1'])).toEqual({ kind: 'digipeated', via: 'DIGI2' });
    expect(classifyAprsHeardPath(['KT5TK-1*', 'WIDE2-1'])).toEqual({ kind: 'digipeated', via: 'KT5TK-1' });
  });

  it('detects q-constructs and TCPIP as internet', () => {
    expect(classifyAprsHeardPath(['qAR', 'K5KTF-4'])).toEqual({ kind: 'internet', via: 'K5KTF-4' });
    expect(classifyAprsHeardPath(['TCPIP*'])).toEqual({ kind: 'internet', via: 'TCPIP' });
  });

  it('decodes TNC2 and KISS paths the same way', () => {
    const tnc2 = decodeAprsMonitorLine('K5KTF-4>APRS,KT5TK-1*,WIDE2-1:>hi');
    const source = canonicalAx25Call('K5KTF-4');
    const via = canonicalAx25Call('KT5TK-1');
    const frame = source && via ? encodeAx25Ui(source, '>hi', [{ ...via, repeated: true }, canonicalAx25Call('WIDE2-1')!]) : undefined;
    const kiss = frame ? decodeAx25UiAprs(parseAx25Ui(frame)!) : undefined;

    expect(tnc2.heard).toEqual({ kind: 'digipeated', via: 'KT5TK-1' });
    expect(kiss?.heard).toEqual({ kind: 'digipeated', via: 'KT5TK-1' });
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