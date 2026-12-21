import { describe, expect, it } from 'vitest';
import { formatFromHome, formatMapCursorReadout } from '../../app/utils/map-geo.ts';

describe('map geo formatting', () => {
  it('formats the cursor readout with hemispheres and a 6-character grid', () => {
    expect(formatMapCursorReadout(30.2672, -97.7431)).toBe('30.2672° N, 97.7431° W · EM10dg');
    expect(formatMapCursorReadout(-33.8688, 151.2093)).toMatch(/^33\.8688° S, 151\.2093° E · QF56/);
  });

  it('formats distance and compass point from Home', () => {
    const home = { latitude: 30.2672, longitude: -97.7431 };

    expect(formatFromHome(undefined, home, 'mi')).toBeUndefined();
    expect(formatFromHome(home, { latitude: 31.2672, longitude: -97.7431 }, 'mi')).toMatch(/· N$/);
  });
});
