import { effectScope, ref, watch as vueWatch } from 'vue';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { defaultSavedRadioAprsBeacon } from '~/utils/aprs-beacon';
import {
  HOME_STATION_ID,
  defaultStationAntennaStore,
  replaceStationInStore,
  updateRadioStation,
  type StationAntennaStore,
} from '~/utils/antenna-station';

const stateStore = new Map<string, ReturnType<typeof ref>>();
function homeStoreWithCoords(): StationAntennaStore {
  let store = defaultStationAntennaStore();
  const home = store.stations.find((entry) => entry.id === HOME_STATION_ID);

  if (!home) {
    throw new Error('home');
  }

  return replaceStationInStore(
    store,
    updateRadioStation(home, {
      nickname: 'Home',
      latitude: 30.5,
      longitude: -97.8,
      locationSource: 'coordinates',
    }),
  );
}

vi.mock('~/utils/aprs-serial', () => ({
  openAprsHostPort: vi.fn(),
}));

vi.mock('~/composables/useAprs', () => ({
  ingestAprsAx25Ui: vi.fn(),
}));

vi.mock('~/utils/aprs-host-session', () => ({
  createAprsHostSession: vi.fn(() => {
    const listeners: Array<() => void> = [];
    const armedSettings = {
      ...defaultSavedRadioAprsBeacon(),
      locationSource: 'station' as const,
    };
    let armed = false;

    return {
      snapshot: () => ({ connected: true, beaconIntervalArmed: armed }),
      subscribe: (listener: () => void) => {
        listeners.push(listener);
      },
      unsubscribe: (listener: () => void) => {
        const index = listeners.indexOf(listener);

        if (index >= 0) {
          listeners.splice(index, 1);
        }
      },
      setBeaconInterval: (input: { armed: boolean }) => {
        if (!input) {
          return undefined;
        }

        armed = input.armed;
        listeners.forEach((listener) => listener());
        return undefined;
      },
      getBeaconIntervalState: () => (armed
        ? { minutes: 30, mine: 'KF5UFJ-1', settings: armedSettings }
        : undefined),
      unavailable: vi.fn(),
      connect: vi.fn(async () => undefined),
    };
  }),
}));

function stubUseState(): void {
  vi.stubGlobal('useState', <T>(key: string, init: () => T) => {
    if (!stateStore.has(key)) {
      stateStore.set(key, ref(init()));
    }

    return stateStore.get(key) as ReturnType<typeof ref<T>>;
  });
}

async function loadUseAprsHost(store: ReturnType<typeof ref<StationAntennaStore>>) {
  vi.resetModules();
  stateStore.clear();
  stubUseState();
  vi.stubGlobal('useCatPortLock', () => ({
    lockedPorts: ref<string[]>([]),
    setHolderPorts: vi.fn(),
  }));
  vi.stubGlobal('useStationAntennas', () => ({
    store,
  }));
  vi.stubGlobal('useSavedRadios', () => ({
    radioById: (id: string) => ({ id, stationId: HOME_STATION_ID }),
    radios: ref([{ id: 'card-armed', stationId: HOME_STATION_ID }]),
  }));
  vi.stubGlobal('watch', vueWatch);
  vi.stubGlobal('onScopeDispose', vi.fn());

  const mod = await import('~/composables/useAprsHost');
  return mod.useAprsHost;
}

describe('useAprsHost session helpers', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
    stateStore.clear();
  });

  it('watchCard attaches to a host session without throwing', async () => {
    const useAprsHost = await loadUseAprsHost(ref(homeStoreWithCoords()));
    const scope = effectScope();

    scope.run(() => {
      const host = useAprsHost();
      expect(() => host.watchCard('card-watch')).not.toThrow();
      expect(host.snapshots.value['card-watch']).toBeDefined();
    });

    scope.stop();
  });

  it('connect blocked path updates snapshot without throwing', async () => {
    const useAprsHost = await loadUseAprsHost(ref(homeStoreWithCoords()));

    vi.stubGlobal('useCatPortLock', () => ({
      lockedPorts: ref(['/dev/ttyUSB0']),
      setHolderPorts: vi.fn(),
    }));

    const scope = effectScope();
    await scope.run(async () => {
      const host = useAprsHost();
      await expect(host.connect('card-blocked', '/dev/ttyUSB0', 9600)).resolves.toBeUndefined();
      expect(host.snapshots.value['card-blocked']).toBeDefined();
    });

    scope.stop();
  });

});

describe('stationLocationWatchKey', () => {
  it('changes when station coordinates or radio station links change', async () => {
    const { stationLocationWatchKey } = await import('~/composables/useAprsHost');
    const store = homeStoreWithCoords();
    const radios = [{ id: 'radio-1', stationId: HOME_STATION_ID }] as const;
    const before = stationLocationWatchKey(store, [...radios]);
    const home = store.stations.find((entry) => entry.id === HOME_STATION_ID)!;
    const moved = replaceStationInStore(
      store,
      updateRadioStation(home, {
        nickname: 'Home',
        latitude: 31,
        longitude: -96,
        locationSource: 'coordinates',
      }),
    );
    const afterMove = stationLocationWatchKey(moved, [...radios]);
    expect(afterMove).not.toBe(before);
    const relinked = stationLocationWatchKey(moved, [{ id: 'radio-1', stationId: 'other-station' } as never]);
    expect(relinked).not.toBe(afterMove);
  });
});
