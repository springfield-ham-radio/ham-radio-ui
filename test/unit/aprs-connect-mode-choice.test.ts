// @vitest-environment happy-dom
import { computed, defineComponent, reactive, ref, toValue } from 'vue';
import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { aprsCardConnectionKey } from '../../app/composables/aprs-card-connection-context';
import { useAprsCardConnection } from '../../app/composables/useAprsCardConnection';
import AprsConnectionBar from '../../app/components/AprsConnectionBar.vue';
import { aprsKissStatusPill } from '../../app/utils/aprs-connection';

const d710Config = {
  id: { model: 'tm-d710a', manufacturer: 'Kenwood', name: 'TM-D710A' },
  serialConfig: {},
  capabilities: { liveControl: true },
  cat: { protocol: 'kenwood' },
  aprs: { passive: {}, host: { link: { entry: 'manual' } } },
};

describe('APRS connect mode in the tab chrome', () => {
  beforeEach(() => {
    vi.stubGlobal('computed', computed);
    vi.stubGlobal('ref', ref);
    vi.stubGlobal('watch', vi.fn());
    vi.stubGlobal('onUnmounted', vi.fn());
    vi.stubGlobal('toValue', toValue);
    vi.stubGlobal('useRoute', () => ({ query: {} }));
    vi.stubGlobal('useState', () => ref({}));
    vi.stubGlobal('useAprs', () => ({
      snapshots: ref({}),
      connecting: ref({}),
      cardPorts: ref({}),
      lockedPorts: ref([]),
      watchCard: vi.fn(),
      disconnect: vi.fn(),
      connect: vi.fn(),
    }));
    vi.stubGlobal('useAprsHost', () => ({
      snapshots: ref({}),
      connecting: ref({}),
      cardPorts: ref({}),
      watchCard: vi.fn(),
      disconnect: vi.fn(),
      connect: vi.fn(),
      retryDetection: vi.fn(),
    }));
    vi.stubGlobal('useSavedRadios', () => ({
      radioById: () => ({
        id: 'card-1',
        name: 'Home',
        model: 'tm-d710a',
        serialPort: '/dev/ttyUSB0',
        aprsSerialPort: '/dev/ttyUSB1',
      }),
    }));
    vi.stubGlobal('useRadio', () => ({ configurations: ref([d710Config]) }));
    vi.stubGlobal('useAprsTncMode', () => ({
      requestedModes: ref({}),
      setSelectedMode: vi.fn(),
    }));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('leaves the Monitor only switch to the card header, not the tab toolbar', () => {
    const aprs = reactive(useAprsCardConnection(() => 'card-1', () => 'tm-d710a', () => 'Home'));
    const wrapper = mount(AprsConnectionBar, {
      props: { tab: 'stations', tabs: [{ label: 'Stations', value: 'stations' }] },
      global: {
        provide: { [aprsCardConnectionKey]: aprs },
        stubs: {
          RadioTabToolbar: defineComponent({
            template: '<div><slot name="after-tabs" /><slot name="identity" /></div>',
          }),
          RadioKissStatusPill: true,
          USwitch: defineComponent({ template: '<input type="checkbox" data-test="monitor-only" />' }),
        },
      },
    });

    expect(wrapper.find('[data-test="monitor-only"]').exists()).toBe(false);
  });

  it('shows a Monitor pill when a passive session is open', () => {
    expect(
      aprsKissStatusPill({
        open: true,
        connecting: false,
        kissConfirmed: false,
        passiveMonitor: true,
      }).label,
    ).toBe('Monitor');
  });
});
