import { describe, expect, it } from 'vitest';
import { buildMapSearchIndex, searchMap } from '../../app/utils/map-quick-search.ts';

describe('map quick search', () => {
  it('matches callsign prefixes and supports grid jumps', () => {
    const index = buildMapSearchIndex({
      repeaters: [
        {
          id: '1',
          callsign: 'W5XYZ',
          transmitFrequency: 146.52,
          receiveFrequency: 146.52,
          latitude: 30.2,
          longitude: -97.7,
          kind: 'repeater',
        },
      ],
      channels: [],
      contactPoints: [],
      stations: [],
      aprsStations: [],
    });

    const results = searchMap(index, 'W5');
    expect(results[0]?.label).toBe('W5XYZ');

    const gridResults = searchMap(index, 'EM30');
    expect(gridResults[0]?.kind).toBe('grid');
    expect(gridResults[0]?.label).toBe('EM30');
  });
});
