import { computed, ref } from 'vue';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const stateStore = new Map<string, ReturnType<typeof ref>>();
const boardCards = ref<Array<{ id: string; guest?: { model: string } }>>([]);

vi.stubGlobal('computed', computed);
vi.stubGlobal('useState', (key: string, init?: () => unknown) => {
  if (!stateStore.has(key)) {
    stateStore.set(key, ref(typeof init === 'function' ? init() : undefined));
  }

  return stateStore.get(key)!;
});
vi.stubGlobal('useToast', () => ({ add: vi.fn() }));
vi.stubGlobal('getCurrentInstance', () => null);
vi.stubGlobal('useCatPortLock', () => ({
  lockedPorts: ref([]),
  holderFor: () => undefined,
  setHolderPorts: vi.fn(),
}));
vi.stubGlobal('useRadioBoard', () => ({
  transferCardId: ref(undefined),
  focusedCardId: ref(undefined),
  cards: boardCards,
  openGuestCard: vi.fn(),
  focusCard: vi.fn(),
  beginTransfer: vi.fn(),
  clearTransfer: vi.fn(),
  setArrangement: vi.fn(),
}));
vi.stubGlobal('useSavedRadios', () => ({
  radios: ref([
    {
      id: 'guest-card',
      name: 'Guest HT',
      manufacturer: 'Test',
      model: 'test-ht',
    },
  ]),
}));
vi.stubGlobal('navigator', { userAgent: 'vitest' });

const radioId = {
  manufacturer: 'Test',
  model: 'test-ht',
  name: 'Test HT',
};

describe('driver switch helpers', () => {
  beforeEach(() => {
    stateStore.clear();
    boardCards.value = [];
  });

  it('unloadCardsForModel empties only matching sessions', async () => {
    const { useRadio } = await import('../../app/composables/useRadio.ts');
    const radio = useRadio();
    const sessions = stateStore.get('radio-card-sessions')!;
    sessions.value = {
      'card-a': { activeRadioId: radioId, program: { channels: [] }, memory: new Uint8Array(1) },
      'card-b': {
        activeRadioId: { ...radioId, model: 'other-model' },
        program: { channels: [] },
        memory: new Uint8Array(1),
      },
    };

    radio.unloadCardsForModel('test-ht');

    expect(sessions.value['card-a']?.activeRadioId).toBeUndefined();
    expect(sessions.value['card-b']?.activeRadioId?.model).toBe('other-model');
  });

  it('modelHasInFlightTransfer is true while a read is in flight for that model', async () => {
    const { useRadio } = await import('../../app/composables/useRadio.ts');
    const radio = useRadio();
    boardCards.value = [{ id: 'card-a' }];
    const sessions = stateStore.get('radio-card-sessions')!;
    sessions.value = {
      'card-a': { activeRadioId: radioId },
    };
    const transfers = stateStore.get('radio-card-transfers')!;
    transfers.value = {
      'card-a': { inFlight: true, open: true, progress: 0, kind: 'read', port: '/dev/ttyUSB0' },
    };

    expect(radio.modelHasInFlightTransfer('test-ht')).toBe(true);
    transfers.value['card-a'] = { ...transfers.value['card-a'], inFlight: false };
    expect(radio.modelHasInFlightTransfer('test-ht')).toBe(false);
  });

  it('modelHasInFlightTransfer is true while menu capture holds the port', async () => {
    const { useRadio } = await import('../../app/composables/useRadio.ts');
    const radio = useRadio();
    boardCards.value = [{ id: 'card-a' }];
    const sessions = stateStore.get('radio-card-sessions')!;
    sessions.value = {
      'card-a': { activeRadioId: radioId },
    };
    const holds = stateStore.get('menu-capture-port-holds')!;
    holds.value = { 'card-a': '/dev/ttyUSB0' };

    expect(radio.modelHasInFlightTransfer('test-ht')).toBe(true);
    holds.value = {};
    expect(radio.modelHasInFlightTransfer('test-ht')).toBe(false);
  });

  it('modelHasInFlightTransfer uses the bound guest card when there is no activeRadioId', async () => {
    const { useRadio } = await import('../../app/composables/useRadio.ts');
    const radio = useRadio();
    boardCards.value = [{ id: 'guest-card', guest: radioId }];
    const sessions = stateStore.get('radio-card-sessions')!;
    sessions.value = {
      'guest-card': { program: { channels: [] }, memory: new Uint8Array(1) },
    };
    const transfers = stateStore.get('radio-card-transfers')!;
    transfers.value = {
      'guest-card': { inFlight: true, open: true, progress: 0, kind: 'read', port: '/dev/ttyUSB0' },
    };

    expect(radio.modelHasInFlightTransfer('test-ht')).toBe(true);
  });

  it('modelHasUnsavedOpenCard is true when memory history is dirty for that model', async () => {
    const { useRadio } = await import('../../app/composables/useRadio.ts');
    const radio = useRadio();
    const sessions = stateStore.get('radio-card-sessions')!;
    sessions.value = {
      'card-a': {
        activeRadioId: radioId,
        program: { channels: [] },
        memory: new Uint8Array(1),
        memoryHistory: {
          index: 1,
          cleanIndex: 0,
          labels: ['Read', 'Edit'],
          timeline: [new Uint8Array(1), new Uint8Array(2)],
        },
      },
    };

    expect(radio.modelHasUnsavedOpenCard('test-ht')).toBe(true);
    sessions.value['card-a'] = {
      ...sessions.value['card-a'],
      memoryHistory: {
        ...sessions.value['card-a'].memoryHistory!,
        cleanIndex: 1,
      },
    };
    expect(radio.modelHasUnsavedOpenCard('test-ht')).toBe(false);
  });
});
