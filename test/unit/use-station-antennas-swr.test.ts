// @vitest-environment happy-dom
import { computed, readonly, ref, watch } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useStationAntennas } from '../../app/composables/useStationAntennas.ts';
import { useSavedRadios } from '../../app/composables/useSavedRadios.ts';
import {
  addAntennaToStore,
  createStationAntenna,
  defaultStationAntennaStore,
  HOME_STATION_ID,
} from '../../app/utils/antenna-station.ts';
import {
  ANTENNA_SWR_STORAGE_KEY,
  parseSwrStore,
  type SwrSweep,
} from '../../app/utils/antenna-swr.ts';
import { emptyLicenseDirectory, readLicenseDirectory, writeLicenseDirectory } from '../../app/utils/license-people.ts';

const stateStore = new Map<string, ReturnType<typeof ref>>();

function installTestState(): void {
  stateStore.clear();
  vi.stubGlobal('useState', (key: string, init?: () => unknown) => {
    if (!stateStore.has(key)) {
      stateStore.set(key, ref(typeof init === 'function' ? init() : undefined));
    }

    return stateStore.get(key)!;
  });
  vi.stubGlobal('computed', computed);
  vi.stubGlobal('readonly', readonly);
  vi.stubGlobal('watch', watch);
  vi.stubGlobal('import.meta', { client: true });
  vi.stubGlobal('useSavedRadios', useSavedRadios);
  vi.stubGlobal('useOperatorLicense', () => ({ homeGridsquare: ref(undefined) }));
}

function seedSwr(sweeps: SwrSweep[]): void {
  localStorage.setItem(ANTENNA_SWR_STORAGE_KEY, JSON.stringify({ version: 1, sweeps }));
  stateStore.set('antenna-swr-store', ref({ version: 1, sweeps }));
  stateStore.set('antenna-swr-store-hydrated', ref(true));
}

describe('useStationAntennas SWR delete cascade', () => {
  beforeEach(() => {
    installTestState();
    localStorage.clear();
    writeLicenseDirectory(emptyLicenseDirectory());

    const whip = createStationAntenna(
      {
        nickname: 'Whip',
        typeId: 'dual-band-vertical',
        heightAglM: 1.5,
        bands: ['2m', '70cm'],
        radioId: 'radio-1',
      },
      { id: 'whip-1', now: 1 },
    );
    const yagi = createStationAntenna(
      {
        nickname: 'Yagi',
        typeId: 'yagi-3el',
        heightAglM: 10,
        headingDeg: 45,
        bands: ['20m', '15m', '10m'],
        stationId: HOME_STATION_ID,
      },
      { id: 'site-1', now: 1 },
    );
    const store = addAntennaToStore(addAntennaToStore(defaultStationAntennaStore(), yagi), whip);
    stateStore.set('station-antenna-store', ref(store));
    stateStore.set('station-antenna-store-hydrated', ref(true));
    stateStore.set('station-antenna-source', ref('station'));
    stateStore.set('station-antenna-what-if', ref({ typeId: 'dipole', heightAglM: 10 }));
    stateStore.set('saved-radios', ref({ radios: [] }));
    stateStore.set('saved-radios-hydrated', ref(true));
    stateStore.set('license-directory', ref(readLicenseDirectory()));
    stateStore.set('license-directory-hydrated', ref(true));

    seedSwr([
      {
        id: 'sw-1',
        antennaId: 'site-1',
        date: '2026-12-01',
        readings: [{ freqMHz: 14.1, swr: 1.5 }],
        createdAt: 1,
        updatedAt: 1,
      },
      {
        id: 'sw-2',
        antennaId: 'whip-1',
        date: '2026-12-02',
        readings: [{ freqMHz: 146, swr: 1.4 }],
        createdAt: 1,
        updatedAt: 1,
      },
    ]);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('should delete sweeps when a site antenna is removed', () => {
    const { removeAntenna } = useStationAntennas();
    removeAntenna('site-1');

    expect(parseSwrStore(localStorage.getItem(ANTENNA_SWR_STORAGE_KEY)).sweeps.map((sweep) => sweep.antennaId)).toEqual([
      'whip-1',
    ]);
  });

  it('should delete whip sweeps when radio antennas are removed', () => {
    const { removeRadioAntennas } = useStationAntennas();
    removeRadioAntennas('radio-1');

    expect(parseSwrStore(localStorage.getItem(ANTENNA_SWR_STORAGE_KEY)).sweeps.map((sweep) => sweep.antennaId)).toEqual([
      'site-1',
    ]);
  });

  it('should delete site-antenna sweeps when the station is removed', () => {
    const { addStation, removeStation } = useStationAntennas();
    addStation({ nickname: 'Cabin', gridsquare: undefined, latitude: undefined, longitude: undefined });
    const cabinId = stateStore.get('station-antenna-store')!.value.stations.find(
      (station: { nickname: string }) => station.nickname === 'Cabin',
    ).id as string;
    const cabinAntenna = createStationAntenna(
      {
        nickname: 'Dipole',
        typeId: 'dipole',
        heightAglM: 8,
        headingDeg: 90,
        bands: ['40m'],
        stationId: cabinId,
      },
      { id: 'cabin-ant', now: 2 },
    );
    stateStore.get('station-antenna-store')!.value = addAntennaToStore(
      stateStore.get('station-antenna-store')!.value,
      cabinAntenna,
    );
    seedSwr([
      {
        id: 'sw-1',
        antennaId: 'site-1',
        date: '2026-12-01',
        readings: [{ freqMHz: 14.1, swr: 1.5 }],
        createdAt: 1,
        updatedAt: 1,
      },
      {
        id: 'sw-cabin',
        antennaId: 'cabin-ant',
        date: '2026-12-03',
        readings: [{ freqMHz: 7.1, swr: 1.6 }],
        createdAt: 1,
        updatedAt: 1,
      },
      {
        id: 'sw-2',
        antennaId: 'whip-1',
        date: '2026-12-02',
        readings: [{ freqMHz: 146, swr: 1.4 }],
        createdAt: 1,
        updatedAt: 1,
      },
    ]);

    removeStation(cabinId);

    expect(
      parseSwrStore(localStorage.getItem(ANTENNA_SWR_STORAGE_KEY)).sweeps.map((sweep) => sweep.antennaId).sort(),
    ).toEqual(['site-1', 'whip-1']);
  });
});
