import { describe, expect, it } from 'vitest';
import { decodeAprsMonitorLine } from '~/utils/aprs-decode';
import { createAprsFoldState, foldAprsLine } from '~/utils/aprs-stations';
import { mapInspectorForAprs, type MapInspectorContext } from '~/utils/map-inspector';

const ctx: MapInspectorContext = {
  distanceUnit: 'mi',
  timeDisplay: { timeZone: 'UTC', clockStyle: '24h' },
  aprsNowMs: Date.parse('2026-11-07T18:00:00.000Z'),
};

describe('mapInspectorForAprs', () => {
  it('uses the object display name and position from station.position', () => {
    const state = createAprsFoldState();
    const line = 'W5ABC>APRS:;SHELTER  *232000z3016.03N/09744.59W-Warming shelter open';
    foldAprsLine(state, line, decodeAprsMonitorLine(line), '2026-11-07T18:00:00.000Z');

    const object = state.stationByCall.get('W5ABC>SHELTER');

    expect(object).toBeDefined();

    const model = mapInspectorForAprs(object!, ctx);

    expect(model.title).toBe('SHELTER');
    expect(model.rows.some((row) => row.label === 'Coordinates')).toBe(true);
  });
});