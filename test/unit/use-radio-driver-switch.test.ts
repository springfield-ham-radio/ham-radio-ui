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
  setLayout: vi.fn(),
}));
vi.stubGlobal('useSavedRadios', () => ({ radios: ref([]) }));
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
});