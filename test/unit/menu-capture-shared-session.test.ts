import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { computed, ref } from 'vue';
import type { MenuCaptureSessionState } from '../../app/utils/menu-capture';

const savedRadio = ref({
  id: 'radio-1',
  serialPort: '/dev/ttyUSB0',
  baudRate: 19200,
  model: 'tm-d710a',
  name: 'Home',
});

vi.mock('~/utils/menu-capture-io', () => ({
  loadMenuCaptureSession: vi.fn(async () => undefined),
  loadMenuCaptureBaseline: vi.fn(async () => new Uint8Array([1])),
  loadMenuCaptureStepImage: vi.fn(),
  saveMenuCaptureSession: vi.fn(),
  discardMenuCaptureSession: vi.fn(async () => undefined),
  saveMenuCaptureToDownloads: vi.fn(async () => '/downloads/capture.hmenucap'),
}));

vi.mock('~/utils/menu-capture-export', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../app/utils/menu-capture-export')>();

  return {
    ...actual,
    buildMenuCaptureExportDocument: vi.fn(() => ({ format: 'hmenucap', steps: [] })),
  };
});

vi.mock('~/utils/menu-capture', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../app/utils/menu-capture')>();

  return {
    ...actual,
    buildMenuCaptureZip: vi.fn(async () => new Uint8Array([1, 2, 3])),
  };
});

const useStateStore = new Map<string, ReturnType<typeof ref>>();

describe('useMenuCapture shared session', () => {
  beforeEach(() => {
    useStateStore.clear();
    vi.stubGlobal('computed', computed);
    vi.stubGlobal('ref', ref);
    vi.stubGlobal('watch', vi.fn());
    vi.stubGlobal('inject', () => undefined);
    vi.stubGlobal('useToast', () => ({ add: vi.fn() }));
    vi.stubGlobal('useState', (key: string, init?: () => unknown) => {
      if (!useStateStore.has(key)) {
        useStateStore.set(key, ref(typeof init === 'function' ? init() : undefined));
      }

      return useStateStore.get(key)!;
    });
    vi.stubGlobal('useRadio', () => ({
      savedRadio,
      cardRadio: savedRadio,
      settingsMemoryMap: ref(undefined),
      configurations: ref([
        {
          id: { model: 'tm-d710a', name: 'TM-D710A', manufacturer: 'Kenwood' },
          memoryConfig: {},
        },
      ]),
      transferInFlight: ref(false),
      readRadioImageForMenuCapture: vi.fn(),
      writeRadioImageForMenuCapture: vi.fn(),
      refreshCardMemoryFromVerifiedCapture: vi.fn(),
      setMenuCapturePortHold: vi.fn(),
      menuCaptureActive: () => false,
    }));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('should let a second composable instance read session steps written after the first mounted', async () => {
    const { useMenuCapture } = await import('../../app/composables/useMenuCapture');
    const wizard = useMenuCapture();
    const dialog = useMenuCapture();

    const step = {
      menuNumber: 42,
      menuName: 'Squelch',
      imageFileName: 'step-1.bin',
      capturedAt: '2026-12-05T00:00:00.000Z',
    };

    wizard.session.value = {
      sessionId: 'session-1',
      savedRadioId: 'radio-1',
      createdAt: '2026-12-05T00:00:00.000Z',
      updatedAt: '2026-12-05T00:00:00.000Z',
      baselineByteLength: 16,
      steps: [step],
    } as MenuCaptureSessionState;

    expect(dialog.session.value?.steps).toEqual([step]);

    await dialog.exportCaptureToDownloads({ callsign: 'W1AW', notes: 'x', firmware: null });

    const { buildMenuCaptureExportDocument } = await import('../../app/utils/menu-capture-export');
    expect(buildMenuCaptureExportDocument).toHaveBeenCalled();
    const documentArg = vi.mocked(buildMenuCaptureExportDocument).mock.calls.at(-1)?.[0];
    expect(documentArg?.session?.steps).toEqual([step]);
  });
});
