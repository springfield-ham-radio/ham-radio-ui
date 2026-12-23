import { describe, expect, it } from 'vitest';
import {
  DEFAULT_APRS_TYPE_FILTER_CARD,
  parseAprsTypeFilterStore,
  serializeAprsTypeFilterStore,
  readAprsTypeFilterCardState,
  writeAprsTypeFilterCardState,
  APRS_TYPE_FILTER_STORAGE_KEY,
} from '~/utils/aprs-type-filter';
import { parseMapPageSettings, serializeMapPageSettings } from '~/utils/map-page-settings';

describe('aprs type filter persistence', () => {
  it('defaults to all types on and heard any', () => {
    expect(parseAprsTypeFilterStore(null)).toEqual({ byCard: {} });
    expect(readAprsTypeFilterCardState('card-1', null)).toEqual(DEFAULT_APRS_TYPE_FILTER_CARD);
  });

  it('round-trips per-card state and drops unknown types', () => {
    const storage = {
      _data: '' as string,
      getItem(key: string) {
        return key === APRS_TYPE_FILTER_STORAGE_KEY ? this._data : null;
      },
      setItem(key: string, value: string) {
        if (key === APRS_TYPE_FILTER_STORAGE_KEY) {
          this._data = value;
        }
      },
    } as Storage;

    writeAprsTypeFilterCardState('home', { hiddenTypes: ['wx', 'object'], heard: 'digi' }, storage);
    const parsed = readAprsTypeFilterCardState('home', storage);

    expect(parsed).toEqual({ hiddenTypes: ['wx', 'object'], heard: 'digi' });

    const again = parseAprsTypeFilterStore(serializeAprsTypeFilterStore({ byCard: { home: parsed } }));
    expect(again.byCard.home).toEqual(parsed);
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
      groupSelection: 'all-stored',
    });

    expect(parseMapPageSettings(raw).aprsHiddenTypes).toEqual(['mobile']);
  });
});