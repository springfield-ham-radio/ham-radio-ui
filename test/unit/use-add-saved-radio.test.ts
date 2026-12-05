// @vitest-environment happy-dom
import { computed, readonly, ref, watch } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAddSavedRadio } from '../../app/composables/useAddSavedRadio.ts';
import { useStationAntennas } from '../../app/composables/useStationAntennas.ts';
import { useSavedRadios } from '../../app/composables/useSavedRadios.ts';
import {
  addAntennaToStore,
  createStationAntenna,
  defaultStationAntennaStore,
  HOME_STATION_ID,
  stationAntennaIdsUsedByRadio,
} from '../../app/utils/antenna-station.ts';
import { emptyLicenseDirectory, readLicenseDirectory, writeLicenseDirectory } from '../../app/utils/license-people.ts';
import { readSavedRadioStore, SAVED_RADIOS_STORAGE_KEY, type SavedRadioDraft } from '../../app/utils/saved-radios.ts';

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
  vi.stubGlobal('useSavedRadios', useSavedRadios);
  vi.stubGlobal('useStationAntennas', useStationAntennas);
  vi.stubGlobal('useOperatorLicense', () => ({
    homeGridsquare: ref(undefined),
  }));
  vi.stubGlobal('import.meta', { client: true });
}

function seedHomeAntenna(): void {
  const antenna = createStationAntenna(
    {
      nickname: 'Yagi',
      typeId: 'yagi-3el' as const,
      heightAglM: 15,
      headingDeg: 45,
      bands: ['20m', '15m', '10m'] as const,
      stationId: HOME_STATION_ID,
    },
    { id: 'ant-home', now: 1 },
  );
  const store = addAntennaToStore(defaultStationAntennaStore(), antenna);
  stateStore.set('station-antenna-store', ref(store));
  stateStore.set('station-antenna-store-hydrated', ref(true));
  stateStore.set('station-antenna-source', ref('station'));
  stateStore.set('station-antenna-what-if', ref({ typeId: 'dipole', heightAglM: 10 }));
}

describe('useAddSavedRadio', () => {
  beforeEach(() => {
    installTestState();
    localStorage.clear();
    writeLicenseDirectory(emptyLicenseDirectory());
    seedHomeAntenna();
    stateStore.set('saved-radios', ref({ radios: [] }));
    stateStore.set('saved-radios-hydrated', ref(true));
    stateStore.set('license-directory', ref(readLicenseDirectory()));
    stateStore.set('license-directory-hydrated', ref(true));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const baseDraft: SavedRadioDraft = {
    name: 'Mobile',
    manufacturer: 'Kenwood',
    model: 'kenwood-tm-d710a',
    serialPort: '/dev/ttyUSB0',
    stationId: HOME_STATION_ID,
  };

  it('creates the radio and persists it', () => {
    const { addSavedRadio } = useAddSavedRadio();
    const saved = addSavedRadio(baseDraft, []);

    expect(saved?.id).toBeTruthy();
    expect(useSavedRadios().radios.value).toHaveLength(1);
    expect(readSavedRadioStore().radios).toHaveLength(1);
    expect(localStorage.getItem(SAVED_RADIOS_STORAGE_KEY)).toBeTruthy();
  });

  it('syncs station antennas after create', () => {
    const { addSavedRadio } = useAddSavedRadio();
    const saved = addSavedRadio(baseDraft, ['ant-home']);

    expect(saved).toBeTruthy();
    const store = stateStore.get('station-antenna-store')!.value;
    expect(stationAntennaIdsUsedByRadio(store, saved!.id)).toEqual(['ant-home']);
  });

  it('rejects a duplicate name without touching antennas', () => {
    const { addSavedRadio } = useAddSavedRadio();
    const first = addSavedRadio(baseDraft, ['ant-home']);

    expect(first).toBeTruthy();

    const linkedBefore = stationAntennaIdsUsedByRadio(
      stateStore.get('station-antenna-store')!.value,
      first!.id,
    );
    const second = addSavedRadio({ ...baseDraft, serialPort: '/dev/ttyUSB1' }, ['ant-home']);

    expect(second).toBeUndefined();
    expect(useSavedRadios().radios.value).toHaveLength(1);
    expect(
      stationAntennaIdsUsedByRadio(stateStore.get('station-antenna-store')!.value, first!.id),
    ).toEqual(linkedBefore);
  });

  it('creates a radio with no antenna links when stationAntennaIds is empty', () => {
    const { addSavedRadio } = useAddSavedRadio();
    const { stationId: _stationId, ...draftWithoutStation } = baseDraft;
    const saved = addSavedRadio(draftWithoutStation, []);

    expect(saved).toBeTruthy();
    expect(stationAntennaIdsUsedByRadio(stateStore.get('station-antenna-store')!.value, saved!.id)).toEqual([]);
  });

  it('creates a radio with a caller-supplied id', () => {
    const { addSavedRadio } = useAddSavedRadio();
    const saved = addSavedRadio(baseDraft, [], { id: 'guest-1' });

    expect(saved?.id).toBe('guest-1');
    expect(readSavedRadioStore().radios[0]?.id).toBe('guest-1');
  });

  it('rejects a duplicate name with a fixed id without storing that id', () => {
    const { addSavedRadio } = useAddSavedRadio();
    expect(addSavedRadio(baseDraft, [])).toBeTruthy();

    const second = addSavedRadio({ ...baseDraft, name: 'Mobile', serialPort: '/dev/ttyUSB1' }, [], { id: 'guest-1' });

    expect(second).toBeUndefined();
    expect(readSavedRadioStore().radios.some((radio) => radio.id === 'guest-1')).toBe(false);
  });
});
