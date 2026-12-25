import { describe, expect, it } from 'vitest';
import { decodeAprsMonitorLine } from '~/utils/aprs-decode';
import { createAprsFoldState, foldAprsLine, aprsStationMapLngLat, type AprsStation } from '~/utils/aprs-stations';

const AT = '2026-11-07T18:00:00.000Z';

function stationFrom(line: string): AprsStation {
  const state = createAprsFoldState();
  foldAprsLine(state, line, decodeAprsMonitorLine(line), AT);
  const key = line.split('>')[0] ?? line;

  return state.stationByCall.get(key) ?? state.stations.find((entry) => entry.callsign.includes('>'))!;
}

describe('aprsStationMapLngLat', () => {
  it('returns map coordinates for a regular station position', () => {
    const station = stationFrom('W5XYZ>APRS:!3029.25N/09752.80W-Westlake ops base');

    expect(aprsStationMapLngLat(station)).toEqual([-97.88, 30.4875]);
  });

  it('returns map coordinates for an object entry keyed sender>name', () => {
    const state = createAprsFoldState();
    const line = 'W5ABC>APRS:;SHELTER  *232000z3016.03N/09744.59W-Warming shelter open';
    foldAprsLine(state, line, decodeAprsMonitorLine(line), AT);

    const object = state.stationByCall.get('W5ABC>SHELTER');

    expect(object).toBeDefined();
    const lngLat = aprsStationMapLngLat(object!);

    expect(lngLat?.[0]).toBeCloseTo(-97.74316666666667, 10);
    expect(lngLat?.[1]).toBeCloseTo(30.267166666666666, 10);
  });

  it('returns undefined when the entry has no plottable position', () => {
    const station = stationFrom('N0CALL>APRS::KB1ABC-5 :Hello');

    expect(station.position).toBeUndefined();
    expect(aprsStationMapLngLat(station)).toBeUndefined();
  });
});