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
  focusedCardId: ref(undefined),
  cards: ref([{ id: 'card-a' }]),
  openGuestCard: vi.fn(),
  focusCard: vi.fn(),
  beginTransfer: vi.fn(),
  clearTransfer: vi.fn(),
  setLayout: vi.fn(),
}));
vi.stubGlobal('useSavedRadios', () => ({ radios: ref([]) }));
vi.stubGlobal('useUnsavedMemoryConfirm', () => ({
  confirmReplaceUnsaved: vi.fn(async () => true),
}));
vi.stubGlobal('navigator', { userAgent: 'vitest' });

describe('useRadio saveMemory session', () => {
  beforeEach(() => {
    stateStore.clear();
  });

  it('saveMemoryFile writes the open card when board focus is unset', async () => {
    const { useRadio } = await import('../../app/composables/useRadio.ts');
    const radio = useRadio();
    const sessions = stateStore.get('radio-card-sessions')!;
    sessions.value = {
      'card-a': {
        memory: new Uint8Array([1, 2, 3]),
        activeRadioId: { manufacturer: 'T', model: 'ht', name: 'HT' },
        memoryFilePath: '/tmp/memory.json',
      },
    };

    const write = vi.spyOn(await import('../../app/utils/radio-memory-file-io.ts'), 'writeTextFile');
    write.mockResolvedValue(undefined);

    await radio.saveMemoryFile();

    expect(write).toHaveBeenCalledOnce();
    write.mockRestore();
  });
});