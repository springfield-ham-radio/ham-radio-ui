import { describe, expect, it } from 'vitest';
import {
  DEFAULT_APRS_TYPE_FILTER_CARD,
  parseAprsTypeFilterStore,
  serializeAprsTypeFilterStore,
  readAprsTypeFilterCardState,
  writeAprsTypeFilterCardState,
} from '~/utils/aprs-type-filter';
import { parseMapPageSettings, serializeMapPageSettings } from '~/utils/map-page-settings';

describe('aprs type filter persistence', () => {
  it('defaults to all types on and heard any', () => {
    expect(parseAprsTypeFilterStore(null)).toEqual({ byCard: {} });
    expect(readAprsTypeFilterCardState('card-1', null)).toEqual(DEFAULT_APRS_TYPE_FILTER_CARD);
  });

  it('round-trips per-card state through v2 storage', () => {
    const storage = {
      data: {} as Record<string, string>,
      getItem(key: string) {
        return this.data[key] ?? null;
      },
      setItem(key: string, value: string) {
        this.data[key] = value;
      },
      removeItem(key: string) {
        delete this.data[key];
      },
    } as Storage;

    writeAprsTypeFilterCardState('home', { hiddenTypes: ['wx', 'object'], heard: 'digi' }, storage);
    const parsed = readAprsTypeFilterCardState('home', storage);

    expect(parsed).toEqual({ hiddenTypes: ['wx', 'object'], heard: 'digi' });

    const v2Raw = storage.getItem('hbench.aprs.filters');
    expect(v2Raw).toContain('"version":2');
    expect(v2Raw).toContain('"list"');
    expect(v2Raw).toContain('"map"');
  });

  it('stores map page aprsHiddenTypes in ham-radio-map', () => {
    const raw = serializeMapPageSettings({
      repeaters: true,
      channels: true,
      log: true,
      stations: true,
      trips: true,
      aprs: true,
      aprsHiddenTypes: ['mobile', 'bad' as never],
      aprsHeard: 'any',
      aprsLastHeardMs: 86_400_000,
      groupSelection: 'all-stored',
    });

    expect(parseMapPageSettings(raw).aprsHiddenTypes).toEqual(['mobile']);
  });
});