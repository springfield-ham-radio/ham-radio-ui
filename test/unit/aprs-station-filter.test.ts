import { describe, expect, it } from 'vitest';
import { decodeAprsMonitorLine } from '~/utils/aprs-decode';
import { createAprsFoldState, foldAprsLine, type AprsStation } from '~/utils/aprs-stations';
import {
  aprsHopCount,
  aprsStationIsWx,
  filterAprsStationsByChip,
  stationMatchesAprsQuery,
} from '~/utils/aprs-station-filter';

function stationFrom(line: string, heardAt = '2026-11-07T18:00:00.000Z'): AprsStation {
  const fold = createAprsFoldState();
  foldAprsLine(fold, line, decodeAprsMonitorLine(line), heardAt);

  return fold.stations[0]!;
}

describe('filterAprsStations', () => {
  const direct = stationFrom('N0CALL>APRS:!4903.50N/07201.75W-Direct');
  const digi = stationFrom('W5XYZ>APRS,WIDE1*:!3028.00N/09740.00W-Digi');
  const wx = stationFrom('WX>APRS:_10090556c220s004g005t077r010p020P030h50b10130');
  const nowMs = Date.parse('2026-11-07T19:00:00.000Z');

  it('matches query text across callsign, comment, and raw', () => {
    expect(stationMatchesAprsQuery(direct, 'n0call')).toBe(true);
    expect(stationMatchesAprsQuery(direct, '07201')).toBe(true);
    expect(stationMatchesAprsQuery(direct, 'missing')).toBe(false);
  });

  it('matches looked-up operator names passed as extra haystacks', () => {
    expect(stationMatchesAprsQuery(direct, 'bryan', ['Bryan Smith'])).toBe(true);
    expect(stationMatchesAprsQuery(direct, 'smith', ['Bryan Smith'])).toBe(true);
    expect(stationMatchesAprsQuery(direct, 'bryan')).toBe(false);
  });

  it('filters by chip', () => {
    const stations = [direct, digi, wx];

    expect(filterAprsStationsByChip(stations, { query: '', chip: 'all', nowMs }).length).toBe(3);
    const directRows = filterAprsStationsByChip(stations, { query: '', chip: 'direct', nowMs }).map((row) => row.callsign);

    expect(directRows).toContain('N0CALL');
    expect(directRows).not.toContain('W5XYZ');
    expect(filterAprsStationsByChip(stations, { query: '', chip: 'digi', nowMs }).map((row) => row.callsign)).toEqual(['W5XYZ']);
    expect(filterAprsStationsByChip(stations, { query: 'Digi', chip: 'all', nowMs }).map((row) => row.callsign)).toEqual(['W5XYZ']);
    expect(filterAprsStationsByChip(stations, { query: '', chip: 'wx', nowMs }).map((row) => row.callsign)).toEqual(['WX']);
  });

  it('reports hop count and weather stations', () => {
    expect(aprsHopCount({ ...digi, lastPacket: { ...digi.lastPacket, path: ['WIDE1*', 'WIDE2-1'] } })).toBe(1);
    expect(aprsHopCount(digi)).toBe(1);
    expect(aprsStationIsWx(wx)).toBe(true);
    expect(aprsStationIsWx(direct)).toBe(false);
  });
});
