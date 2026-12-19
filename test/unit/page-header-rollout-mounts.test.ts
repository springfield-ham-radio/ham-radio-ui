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
      refresh: vi.fn(),
      createQso: vi.fn(),
      updateQso: vi.fn(),
      removeQso: vi.fn(),
      exportAdif: vi.fn(),
      importAdif: vi.fn(),
    }));
    vi.stubGlobal('useStationAntennas', () => ({
      antennas: ref([]),
      stations: ref([]),
      selected: ref(undefined),
      selectedStation: ref(undefined),
    }));
    vi.stubGlobal('useSavedRadios', () => ({ radios: ref([]) }));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('should render the Log header above the sidebar band', () => {
    const wrapper = mount(LogPage, {
      global: {
        components: { AppPage, AppUnifiedPageHeader },
        stubs: {
          StationLogSummary: { template: '<aside data-test="log-sidebar" />' },
          StationLogMap: true,
          StationLogEditor: true,
          UInput: true,
          UAlert: true,
          USplitter: { template: '<div><slot name="contacts" /></div>' },
          UTable: true,
          UButton: true,
          UTooltip: { template: '<div><slot /></div>' },
          UIcon: true,
        },
      },
    });

    const header = wrapper.findComponent(AppUnifiedPageHeader);
    const sidebar = wrapper.find('[data-test="log-sidebar"]');

    expect(header.exists()).toBe(true);
    expect(sidebar.exists()).toBe(true);
    expect(header.element.compareDocumentPosition(sidebar.element) & Node.DOCUMENT_POSITION_FOLLOWING).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
  });
});
