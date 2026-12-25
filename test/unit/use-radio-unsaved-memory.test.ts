import { computed, ref } from 'vue';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const stateStore = new Map<string, ReturnType<typeof ref>>();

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
  focusedCardId: ref('card-a'),
  cards: ref([]),
  openGuestCard: vi.fn(),
  focusCard: vi.fn(),
  beginTransfer: vi.fn(),
  clearTransfer: vi.fn(),
  setArrangement: vi.fn(),
}));
vi.stubGlobal('useSavedRadios', () => ({ radios: ref([]) }));
vi.stubGlobal('navigator', { userAgent: 'vitest' });

const confirmReplaceUnsaved = vi.fn(async () => false);

vi.stubGlobal('useUnsavedMemoryConfirm', () => ({
  confirmReplaceUnsaved,
}));

const dirtyHistory = {
  index: 1,
  cleanIndex: 0,
  labels: ['Read', 'Edit'],
  timeline: [new Uint8Array(1), new Uint8Array(2)],
};

describe('useRadio unsaved memory helpers', () => {
  beforeEach(() => {
    stateStore.clear();
    confirmReplaceUnsaved.mockReset();
    confirmReplaceUnsaved.mockResolvedValue(false);
  });

  it('cardMemoryUnsaved reads the card session', async () => {
    const { useRadio } = await import('../../app/composables/useRadio.ts');
    const radio = useRadio();
    const sessions = stateStore.get('radio-card-sessions')!;
    sessions.value = {
      a: { memoryHistory: dirtyHistory },
      b: { memoryHistory: { ...dirtyHistory, cleanIndex: 1 } },
    };

    expect(radio.cardMemoryUnsaved('a')).toBe(true);
    expect(radio.cardMemoryUnsaved('b')).toBe(false);
  });

  it('anyMemoryUnsaved is true when any card session is dirty', async () => {
    const { useRadio } = await import('../../app/composables/useRadio.ts');
    const radio = useRadio();
    const sessions = stateStore.get('radio-card-sessions')!;
    sessions.value = {
      a: { memoryHistory: { ...dirtyHistory, cleanIndex: 1 } },
    };

    expect(radio.anyMemoryUnsaved.value).toBe(false);
    sessions.value.a = { memoryHistory: dirtyHistory };
    expect(radio.anyMemoryUnsaved.value).toBe(true);
  });

  it('openMemoryFile opens the picker without a prompt when memory is clean', async () => {
    const { useRadio } = await import('../../app/composables/useRadio.ts');
    const radio = useRadio();
    const sessions = stateStore.get('radio-card-sessions')!;
    sessions.value = {
      'card-a': {
        memoryHistory: { ...dirtyHistory, cleanIndex: 1 },
        memory: new Uint8Array(1),
        activeRadioId: { manufacturer: 'T', model: 'ht', name: 'HT' },
      },
    };

    const picker = vi.spyOn(await import('../../app/utils/radio-memory-file-io.ts'), 'readTextFileWithPicker');
    picker.mockResolvedValue(undefined);

    await radio.openMemoryFile('card-a');

    expect(confirmReplaceUnsaved).not.toHaveBeenCalled();
    expect(picker).toHaveBeenCalledOnce();
    picker.mockRestore();
  });

  it('openMemoryFile prompts before replacing dirty memory and stops on cancel', async () => {
    const { useRadio } = await import('../../app/composables/useRadio.ts');
    const radio = useRadio();
    const sessions = stateStore.get('radio-card-sessions')!;
    sessions.value = { 'card-a': { memoryHistory: dirtyHistory, memory: new Uint8Array(1), activeRadioId: { manufacturer: 'T', model: 'ht', name: 'HT' } } };

    const picker = vi.spyOn(await import('../../app/utils/radio-memory-file-io.ts'), 'readTextFileWithPicker');
    picker.mockResolvedValue(undefined);

    await radio.openMemoryFile('card-a');

    expect(confirmReplaceUnsaved).toHaveBeenCalledOnce();
    expect(picker).not.toHaveBeenCalled();
    picker.mockRestore();
  });

  it('openMemoryFile opens the picker after discard on dirty memory', async () => {
    confirmReplaceUnsaved.mockResolvedValue(true);
    const { useRadio } = await import('../../app/composables/useRadio.ts');
    const radio = useRadio();
    const sessions = stateStore.get('radio-card-sessions')!;
    sessions.value = { 'card-a': { memoryHistory: dirtyHistory, memory: new Uint8Array(1), activeRadioId: { manufacturer: 'T', model: 'ht', name: 'HT' } } };

    const picker = vi.spyOn(await import('../../app/utils/radio-memory-file-io.ts'), 'readTextFileWithPicker');
    picker.mockResolvedValue(undefined);

    await radio.openMemoryFile('card-a');

    expect(confirmReplaceUnsaved).toHaveBeenCalledOnce();
    expect(picker).toHaveBeenCalledOnce();
    picker.mockRestore();
  });
});
