import { computed, ref } from 'vue';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { firmwareWarnToastDescription } from '../../app/utils/radio-firmware-gate-ui.ts';

const driver = vi.hoisted(() => ({
  readRadio: vi.fn(),
  getLastSessionInfo: vi.fn(),
  getSerialLogData: vi.fn(() => undefined),
}));

vi.mock('@springfield/ham-radio-driver', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@springfield/ham-radio-driver')>();

  return {
    ...actual,
    RadioDriver: class {
      readRadio(path: string, progress: { setValue: (value: number) => void }) {
        return driver.readRadio(path, progress);
      }

      getLastSessionInfo() {
        return driver.getLastSessionInfo();
      }

      getSerialLogData() {
        return driver.getSerialLogData();
      }
    },
  };
});

const stateStore = new Map<string, ReturnType<typeof ref>>();
const transferCardId = ref<string | undefined>('card-a');
const focusedCardId = ref<string | undefined>('card-a');
const toasts: Array<{ title?: string; description?: string; color?: string }> = [];
const showRadioErrorToast = vi.fn();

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
  transferCardId,
  focusedCardId,
  cards: ref([]),
  openGuestCard: vi.fn(),
  focusCard: vi.fn(),
  beginTransfer: vi.fn(),
  clearTransfer: vi.fn(),
  setLayout: vi.fn(),
}));
vi.stubGlobal('useSavedRadios', () => ({ radios: ref([]) }));
vi.stubGlobal('navigator', { userAgent: 'vitest' });

vi.mock('../../app/composables/useRadioErrorToast.ts', () => ({
  showRadioErrorToast,
  radioErrorLogger: {},
}));

const radioId = {
  manufacturer: 'Quansheng',
  model: 'quansheng-uvk5',
  name: 'UV-K5',
};

const gatedConfig = {
  id: radioId,
  version: '1.0.0',
  description: 'Gated radio',
  settingsSchema: {},
  memoryConfig: { chunkSize: 128, addressSize: 2, addressEndianness: 'little', segments: {} },
  serialConfig: { baudRate: 38400 },
  readMemory: [{ send: ['0x00'] }],
  writeMemory: [],
  firmware: {
    variable: 'firmwareVersion',
    label: 'stock firmware 2.01.x',
    match: { prefix: 'k5_2.01.' },
    onMismatch: { read: 'warn', write: 'refuse' },
  },
};

const ungatedConfig = {
  id: { manufacturer: 'Baofeng', model: 'uv5r', name: 'UV-5R' },
  version: '1.0.0',
  description: 'Ungated radio',
  settingsSchema: {},
  memoryConfig: { chunkSize: 16, addressSize: 2, addressEndianness: 'little', segments: {} },
  serialConfig: { baudRate: 9600 },
  readMemory: [{ send: ['0x00'] }],
  writeMemory: [],
};

const ungatedRadioId = ungatedConfig.id;

describe('useRadio firmware gate outcomes', () => {
  beforeEach(() => {
    stateStore.clear();
    toasts.length = 0;
    showRadioErrorToast.mockReset();
    driver.readRadio.mockReset();
    driver.getLastSessionInfo.mockReset();
    transferCardId.value = 'card-a';
    focusedCardId.value = 'card-a';
    stateStore.set('radio-card-sessions', ref({ 'card-a': { channels: [], activeRadioId: radioId } }));
    stateStore.set('radio-configurations', ref([gatedConfig]));
  });

  async function readOnce(
    model = radioId,
  ): Promise<ReturnType<typeof import('../../app/composables/useRadio.ts').useRadio>> {
    const { useRadio } = await import('../../app/composables/useRadio.ts');
    const radio = useRadio();
    transferCardId.value = 'card-a';
    await radio.readFromRadio('/dev/ttyUSB0', model);
    return radio;
  }

  it('shows no firmware toast and stores the Driver line on pass', async () => {
    driver.readRadio.mockResolvedValue(new Uint8Array([1, 2, 3]));
    driver.getLastSessionInfo.mockReturnValue({
      operation: 'readMemory',
      completed: true,
      extracts: {},
      firmware: {
        variable: 'firmwareVersion',
        label: 'stock firmware 2.01.x',
        value: 'k5_2.01.23',
        matched: true,
        action: 'pass',
      },
    });

    const radio = await readOnce();

    expect(toasts.some((toast) => toast.color === 'warning')).toBe(false);
    expect(radio.driverFirmwareLine.value).toBe(
      'Firmware: k5_2.01.23 · matches (stock firmware 2.01.x)',
    );
  });

  it('shows a warning toast and Driver line on warn', async () => {
    driver.readRadio.mockResolvedValue(new Uint8Array([1, 2, 3]));
    driver.getLastSessionInfo.mockReturnValue({
      operation: 'readMemory',
      completed: true,
      extracts: {},
      firmware: {
        variable: 'firmwareVersion',
        label: 'stock firmware 2.01.x',
        value: 'EGZUMER v0.22',
        matched: false,
        action: 'warn',
      },
    });

    const radio = await readOnce();
    const warning = toasts.find((toast) => toast.color === 'warning');

    expect(warning?.title).toBe('Unsupported firmware');
    expect(warning?.description).toBe(
      firmwareWarnToastDescription('stock firmware 2.01.x', 'EGZUMER v0.22'),
    );
    expect(radio.driverFirmwareLine.value).toContain('not tested');
  });

  it('shows no Driver line or firmware toast when the config has no gate', async () => {
    stateStore.set('radio-configurations', ref([ungatedConfig]));
    stateStore.set(
      'radio-card-sessions',
      ref({ 'card-a': { channels: [], activeRadioId: ungatedRadioId } }),
    );
    driver.readRadio.mockResolvedValue(new Uint8Array([1, 2, 3]));
    driver.getLastSessionInfo.mockReturnValue({
      operation: 'readMemory',
      completed: true,
      extracts: {},
      firmware: {
        variable: 'firmwareVersion',
        label: 'should be ignored',
        value: 'x',
        matched: false,
        action: 'warn',
      },
    });

    const radio = await readOnce(ungatedRadioId);

    expect(toasts.some((toast) => toast.color === 'warning')).toBe(false);
    expect(radio.driverFirmwareLine.value).toBeUndefined();
  });

  it('records a main-read firmware refusal on the progress dialog only', async () => {
    const refusalMessage = 'Unsupported firmware: expected stock firmware 2.01.x, radio reports bad.';
    const { FirmwareMismatchError } = await import('@springfield/ham-radio-driver');
    driver.readRadio.mockRejectedValue(
      new FirmwareMismatchError(refusalMessage, 'bad', 'stock firmware 2.01.x'),
    );

    await readOnce();

    expect(showRadioErrorToast).not.toHaveBeenCalled();
    expect(toasts.some((toast) => toast.color === 'error' || toast.color === 'warning')).toBe(false);
    const transfers = stateStore.get('radio-card-transfers')!.value as Record<
      string,
      { error?: { summary?: string } | null }
    >;
    expect(transfers['card-a']?.error?.summary).toBe(refusalMessage);
    const sessions = stateStore.get('radio-card-sessions')!.value as Record<string, { driverLastFirmware?: unknown }>;
    expect(sessions['card-a']?.driverLastFirmware).toBeUndefined();
  });

  it('clears firmware session info when a new read starts', async () => {
    driver.readRadio.mockResolvedValueOnce(new Uint8Array([1]));
    driver.getLastSessionInfo.mockReturnValueOnce({
      operation: 'readMemory',
      completed: true,
      extracts: {},
      firmware: {
        variable: 'firmwareVersion',
        label: 'stock firmware 2.01.x',
        value: 'k5_2.01.23',
        matched: true,
        action: 'pass',
      },
    });

    const { useRadio } = await import('../../app/composables/useRadio.ts');
    const radio = useRadio();
    await radio.readFromRadio('/dev/ttyUSB0', radioId);
    expect(radio.driverFirmwareLine.value).toContain('matches');

    driver.readRadio.mockRejectedValueOnce(new Error('read failed'));
    await radio.readFromRadio('/dev/ttyUSB0', radioId);

    expect(radio.driverFirmwareLine.value).toBeUndefined();
  });
});
