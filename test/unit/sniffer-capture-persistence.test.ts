// @vitest-environment happy-dom
import { defineComponent, onBeforeUnmount, onMounted } from 'vue';
import { mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useSnifferCapture } from '../../app/composables/useSnifferCapture.ts';
import {
  mergeSnifferVirtualPortItems,
  setSnifferCapturePinned,
  shouldKeepSnifferTransportAlive,
  useSnifferLocalCaptureState,
} from '../../app/utils/sniffer-local-capture.ts';

const destroyLocalSnifferPair = vi.fn(async () => undefined);

vi.mock('../../app/utils/sniffer-local.ts', () => ({
  destroyLocalSnifferPair: () => destroyLocalSnifferPair(),
}));

const stateStore = new Map<string, ReturnType<typeof import('vue').ref>>();

vi.stubGlobal('useState', (key: string, init?: () => unknown) => {
  if (!stateStore.has(key)) {
    const { ref } = require('vue');
    stateStore.set(key, ref(init?.()));
  }

  return stateStore.get(key)!;
});

describe('sniffer capture persistence', () => {
  beforeEach(() => {
    stateStore.clear();
    destroyLocalSnifferPair.mockClear();
    setSnifferCapturePinned(false);
  });

  it('should keep capture active when the Sniffer page unmounts', async () => {
    const SnifferPageHarness = defineComponent({
      name: 'SnifferPageHarness',
      setup() {
        const snifferWatchRefs = useState('sniffer-watch-refs', () => 0);
        const { markCaptureActive, capturing } = useSnifferCapture();

        onMounted(() => {
          snifferWatchRefs.value++;
          markCaptureActive(true);
          capturing.value = true;
        });

        onBeforeUnmount(() => {
          snifferWatchRefs.value = Math.max(0, snifferWatchRefs.value - 1);
        });

        return () => null;
      },
    });

    const wrapper = mount(SnifferPageHarness);
    expect(shouldKeepSnifferTransportAlive(true, 1)).toBe(true);

    wrapper.unmount();

    expect(destroyLocalSnifferPair).not.toHaveBeenCalled();
    expect(shouldKeepSnifferTransportAlive(true, 0)).toBe(true);

    const wrapperAgain = mount(SnifferPageHarness);
    expect(shouldKeepSnifferTransportAlive(true, 1)).toBe(true);
    wrapperAgain.unmount();
  });

  it('should add and remove the virtual port in dialog lists when vendorPort changes', () => {
    const hardware = [
      { label: 'USB', value: '/dev/cu.usb' },
      { label: 'UART', value: '/dev/cu.uart' },
    ];

    expect(mergeSnifferVirtualPortItems(hardware, undefined)).toEqual(hardware);

    const withVirtual = mergeSnifferVirtualPortItems(hardware, '/dev/pts/sniffer-vendor');
    expect(withVirtual).toHaveLength(3);
    expect(withVirtual[2]).toMatchObject({
      label: 'Sniffer virtual port',
      value: '/dev/pts/sniffer-vendor',
    });

    const { vendorPort } = useSnifferLocalCaptureState();
    vendorPort.value = '/dev/pts/sniffer-vendor';
    expect(mergeSnifferVirtualPortItems(hardware, vendorPort.value)).toHaveLength(3);

    vendorPort.value = undefined;
    expect(mergeSnifferVirtualPortItems(hardware, vendorPort.value)).toEqual(hardware);
  });
});