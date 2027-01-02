// @vitest-environment happy-dom
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  onUnmounted,
  ref,
  useTemplateRef,
  watch,
  watchEffect,
} from 'vue';
import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AppPage from '../../app/components/AppPage.vue';
import AppUnifiedPageHeader from '../../app/components/shell/AppUnifiedPageHeader.vue';
import LogPage from '../../app/pages/log.vue';
import { useScrolledShadow } from '../../app/composables/useScrolledShadow.ts';

vi.mock('@vueuse/core', () => ({
  useElementSize: () => ({ width: ref(800), height: ref(0) }),
}));

vi.mock('../../app/composables/useCallsignNames.ts', () => ({
  useCallsignNames: () => ({
    settings: ref({ enabled: false, mapLabels: false, hamqth: false }),
    entryFor: () => undefined,
    requestVisible: vi.fn(),
    hamqthUnauthorized: ref(false),
    updateSettings: vi.fn(),
  }),
}));

describe('page header rollout mounts', () => {
  beforeEach(() => {
    vi.stubGlobal('computed', computed);
    vi.stubGlobal('ref', ref);
    vi.stubGlobal('watch', watch);
    vi.stubGlobal('watchEffect', watchEffect);
    vi.stubGlobal('nextTick', nextTick);
    vi.stubGlobal('useTemplateRef', useTemplateRef);
    vi.stubGlobal('useScrolledShadow', useScrolledShadow);
    vi.stubGlobal('useHead', () => {});
    vi.stubGlobal('onMounted', onMounted);
    vi.stubGlobal('onBeforeUnmount', onBeforeUnmount);
    vi.stubGlobal('onUnmounted', onUnmounted);

    vi.stubGlobal('useStationLog', () => ({
      qsos: ref([]),
      filteredQsos: ref([]),
      isLoading: ref(false),
      error: ref(null),
      search: ref(''),
      filters: ref({ bands: [], modes: [], qsl: [], qrz: [], potaOnly: false }),
      refresh: vi.fn(),
      createQso: vi.fn(),
      updateQso: vi.fn(),
      setQsosQsl: vi.fn(),
      removeQsosWithUndo: vi.fn(),
      copyQsoAdif: vi.fn(),
      exportAdif: vi.fn(),
      importAdif: vi.fn(),
    }));
    vi.stubGlobal('readStationLogTableSettings', () => ({
      columnVisibility: { radioLabel: false, antennaLabel: false },
      showMap: false,
      sorting: [{ id: 'startedAt', desc: true }],
    }));
    vi.stubGlobal('writeStationLogTableSettings', () => {});
    vi.stubGlobal('useStationAntennas', () => ({
      antennas: ref([]),
      stations: ref([]),
      selected: ref(undefined),
      selectedStation: ref(undefined),
    }));
    vi.stubGlobal('useSavedRadios', () => ({ radios: ref([]) }));
    vi.stubGlobal('useRoute', () => ({ query: {} }));
    vi.stubGlobal('useState', (_key: string, init: () => unknown) => ref(init()));
    vi.stubGlobal('useTimeDisplay', () => ({
      headerClock: computed(() => false),
      headerClockSeconds: computed(() => false),
    }));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('should render the Log header above the KPI strip', () => {
    const wrapper = mount(LogPage, {
      global: {
        components: { AppPage, AppUnifiedPageHeader },
        stubs: {
          StationLogKpiStrip: { template: '<div data-test="log-kpi-strip" />' },
          StationLogMap: true,
          StationLogEditor: true,
          UInput: true,
          UAlert: true,
          USplitter: { template: '<div><slot name="contacts" /></div>' },
          UTable: true,
          UButton: true,
          UTooltip: { template: '<div><slot /></div>' },
          UIcon: true,
          StationLogToolbar: true,
          StationLogStatsDrawer: true,
          StationLogBulkBar: true,
          UDropdownMenu: true,
        },
      },
    });

    const header = wrapper.findComponent(AppUnifiedPageHeader);
    const kpiStrip = wrapper.find('[data-test="log-kpi-strip"]');

    expect(header.exists()).toBe(true);
    expect(kpiStrip.exists()).toBe(true);
    expect(header.element.compareDocumentPosition(kpiStrip.element) & Node.DOCUMENT_POSITION_FOLLOWING).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
  });
});
