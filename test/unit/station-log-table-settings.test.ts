import { describe, expect, it } from 'vitest';
import {
  defaultStationLogTableSettings,
  parseStationLogTableSettings,
  serializeStationLogTableSettings,
} from '../../app/utils/station-log-table-settings.ts';

describe('station-log-table-settings', () => {
  it('defaults hide radio and antenna columns', () => {
    const settings = defaultStationLogTableSettings();
    expect(settings.columnVisibility.radioLabel).toBe(false);
    expect(settings.columnVisibility.antennaLabel).toBe(false);
    expect(settings.showMap).toBe(true);
  });

  it('round-trips serialized settings', () => {
    const settings = {
      ...defaultStationLogTableSettings(),
      showStats: true,
      sorting: [{ id: 'theirCallsign', desc: false }],
    };
    const parsed = parseStationLogTableSettings(serializeStationLogTableSettings(settings));
    expect(parsed.showStats).toBe(true);
    expect(parsed.sorting[0]?.id).toBe('theirCallsign');
  });

  it('falls back when JSON is invalid', () => {
    expect(parseStationLogTableSettings('{not-json')).toEqual(defaultStationLogTableSettings());
  });
});