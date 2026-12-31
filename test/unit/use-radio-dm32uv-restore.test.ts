import { computed, ref } from 'vue';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { hydrateDm32uvConfig, syntheticDm32uvImage } from '../helpers/dm32uv-image.ts';

const loadRadioImageBackup = vi.hoisted(() => vi.fn<(fileName: string) => Promise<Uint8Array>>());

vi.mock('../../app/utils/radio-image-backup-io.ts', () => ({
  loadRadioImageBackup,
}));

const stateStore = new Map<string, ReturnType<typeof ref>>();
const focusedCardId = ref<string | undefined>('card-a');
const toasts: Array<{ title?: string; description?: string; color?: string }> = [];

vi.stubGlobal('useState', (key: string, init?: () => unknown) => {
  if (!stateStore.has(key)) {
    stateStore.set(key, ref(typeof init === 'function' ? init() : undefined));
  }

  return stateStore.get(key)!;
});
vi.stubGlobal('computed', computed);
vi.stubGlobal('useToast', () => ({
  add: (toast: { title?: string; description?: string; color?: string }) => {
    toasts.push(toast);
  },
}));
vi.stubGlobal('getCurrentInstance', () => null);
vi.stubGlobal('useCatPortLock', () => ({
  lockedPorts: ref([]),
  holderFor: () => undefined,
  setHolderPorts: vi.fn(),
}));
vi.stubGlobal('useRadioBoard', () => ({
  transferCardId: ref<string | undefined>(),
  focusedCardId,
  cards: ref([]),
  openGuestCard: vi.fn(),
  focusCard: vi.fn(),
  beginTransfer: vi.fn(),
  clearTransfer: vi.fn(),
  setArrangement: vi.fn(),
}));
vi.stubGlobal('useSavedRadios', () => ({ radios: ref([]) }));
vi.stubGlobal('navigator', { userAgent: 'vitest' });

vi.mock('../../app/composables/useRadioErrorToast.ts', () => ({
  showRadioErrorToast: vi.fn(),
  radioErrorLogger: {},
}));

describe('useRadio DM-32UV backup restore', () => {
  beforeEach(() => {
    stateStore.clear();
    toasts.length = 0;
    focusedCardId.value = 'card-a';
    stateStore.set('radio-card-sessions', ref({ 'card-a': { channels: [] } }));
    stateStore.set('radio-configurations', ref([hydrateDm32uvConfig()]));
  });

  it('restores a paged backup into channel rows and leaves the image unchanged on edit', async () => {
    const image = syntheticDm32uvImage();
    loadRadioImageBackup.mockResolvedValue(image);

    const { useRadio } = await import('../../app/composables/useRadio.ts');
    const radio = useRadio();

    await expect(radio.restoreRadioImageBackup('Baofeng_baofeng-dm32uv_20261201-120000_read.img')).resolves.toBe(true);
    expect(toasts.at(-1)).toMatchObject({
      title: 'Backup loaded',
      description: expect.stringContaining('read-only'),
      color: 'success',
    });
    expect(radio.channels.value.map((row) => row.name)).toEqual(['CH-1', '']);
    expect(radio.settingsMemoryMap.value?.pageTable).toBeDefined();

    const before = Buffer.from(radio.memory.value!);
    await radio.updateChannel(0, { name: 'EDITED' });
    await vi.waitFor(() => expect(radio.memory.value).not.toBe(image));

    expect(Buffer.from(radio.memory.value!)).toEqual(before);
  });
});
