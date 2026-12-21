import { describe, expect, it } from 'vitest';
import { aprsStationDistanceBearing, aprsStationTypeLabel } from '~/utils/aprs-station-row';
import type { AprsStation } from '~/utils/aprs-stations';

const base: AprsStation = {
  callsign: 'N0CALL-1',
  firstHeardAt: '2026-01-01T00:00:00.000Z',
  lastHeardAt: '2026-01-01T00:05:00.000Z',
  packetCount: 1,
  lastPacket: { raw: '', path: [] },
};

describe('aprs-station-row', () => {
  it('labels station types', () => {
    expect(aprsStationTypeLabel({ ...base, weather: { value: {}, heardAt: base.lastHeardAt } } as AprsStation)).toBe('WX');
    expect(aprsStationTypeLabel(base)).toBe('Station');
  });

  it('formats distance and bearing from home', () => {
    const station: AprsStation = {
      ...base,
      position: {
        heardAt: base.lastHeardAt,
        value: { latitude: 31, longitude: -97, label: 'Grid EM13', grid: 'EM13' },
      },
    };

    const text = aprsStationDistanceBearing(station, { latitude: 30, longitude: -97 }, 'mi');

    expect(text).toMatch(/mi/);
  });
});
