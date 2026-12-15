import { describe, expect, it, beforeEach } from 'vitest';
import { decodeAprsMonitorLine } from '~/utils/aprs-decode';
import { aprsSharedStationIndex, aprsSharedStationList, clearAprsSharedStations } from '~/utils/aprs-shared-stations';
import {
  aprsRowToStation,
  aprsStationToRow,
  countAprsStationsBeforeCutoff,
  cutoffMsForSettings,
} from '~/utils/aprs-station-persist';
import { createAprsFoldState, foldAprsLine } from '~/utils/aprs-stations';

describe('APRS station persistence helpers', () => {
  beforeEach(() => {
    clearAprsSharedStations();
  });

  it('roundtrips core fields through SQLite rows', () => {
    const line = 'N0CALL>APRS:!4903.50N/07201.75W-Test';
    const packet = decodeAprsMonitorLine(line);
    const station = {
      callsign: 'N0CALL',
      packetCount: 2,
      firstHeardAt: '2026-01-01T00:00:00.000Z',
      lastHeardAt: '2026-01-02T00:00:00.000Z',
      lastHeardDirectAt: '2026-01-02T00:00:00.000Z',
      position: packet.position ? { value: packet.position, heardAt: '2026-01-02T00:00:00.000Z' } : undefined,
      comment: { value: 'Test', heardAt: '2026-01-02T00:00:00.000Z' },
      statusText: { value: 'mobile', heardAt: '2026-01-02T00:00:00.000Z' },
      lastPacket: packet,
    };
    const row = aprsStationToRow(station, Date.parse('2026-01-02T00:00:00.000Z'));
    const loaded = aprsRowToStation(row);

    expect(loaded?.callsign).toBe('N0CALL');
    expect(loaded?.firstHeardAt).toBe('2026-01-01T00:00:00.000Z');
    expect(loaded?.position?.value.label).toContain('49° 03.50′ N');
    expect(loaded?.comment?.value).toBe('Test');
    expect(loaded?.statusText?.value).toBe('mobile');
    expect(loaded?.message).toBeUndefined();
  });

  it('counts stations before a cutoff from the shared list', () => {
    const state = createAprsFoldState({ stations: aprsSharedStationList, stationIndex: aprsSharedStationIndex });
    foldAprsLine(state, 'old', decodeAprsMonitorLine('OLD>APRS:>status'), '2026-01-01T00:00:00.000Z');
    foldAprsLine(state, 'new', decodeAprsMonitorLine('NEW>APRS:>status'), '2026-01-10T00:00:00.000Z');

    const cutoff = cutoffMsForSettings({ expireEnabled: true, expireDays: 5 }, Date.parse('2026-01-10T00:00:00.000Z'));

    expect(countAprsStationsBeforeCutoff(cutoff)).toBe(1);
  });

  it('returns the touched station and moves it to the front without resorting every packet', () => {
    const state = createAprsFoldState();
    foldAprsLine(state, 'A', decodeAprsMonitorLine('A>APRS:>one'), '2026-01-01T00:00:01.000Z');
    foldAprsLine(state, 'B', decodeAprsMonitorLine('B>APRS:>two'), '2026-01-01T00:00:02.000Z');
    const touched = foldAprsLine(state, 'A', decodeAprsMonitorLine('A>APRS:>three'), '2026-01-01T00:00:03.000Z');

    expect(touched?.callsign).toBe('A');
    expect(state.stations[0]?.callsign).toBe('A');
    expect(state.stations[1]?.callsign).toBe('B');
    expect(state.stationIndex.get('A')).toBe(0);
  });
});