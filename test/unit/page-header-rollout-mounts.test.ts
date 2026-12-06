// @vitest-environment happy-dom
import {
  computed,
  defineComponent,
  h,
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
import AppPageHeader from '../../app/components/AppPageHeader.vue';
import ConnectionStatusBadge from '../../app/components/ConnectionStatusBadge.vue';
import ContentToolbar from '../../app/components/ContentToolbar.vue';
import LogPage from '../../app/pages/log.vue';
import {
  MAP_PAGE_LAYER_CONTROLS,
  mapLayerChipSwatch,
  type MapPageLayerControlKey,
} from '../../app/utils/map-page-settings';
import { useScrolledShadow } from '../../app/composables/useScrolledShadow.ts';

vi.mock('@vueuse/core', () => ({
  useElementSize: () => ({ width: ref(800), height: ref(0) }),
}));

const MapLayerChipProbe = defineComponent({
  name: 'MapLayerChipProbe',
  components: { ContentToolbar },
  setup() {
    const pageSettings = ref<Record<MapPageLayerControlKey, boolean>>({
      repeaters: true,
      channels: false,
      log: false,
      aprs: false,
      stations: false,
      trips: false,
    });
    const layerChipFocusIndex = ref(0);

    function onLayerToggle(key: MapPageLayerControlKey, enabled: boolean): void {
      pageSettings.value = { ...pageSettings.value, [key]: enabled };
    }

    return {
      pageSettings,
      MAP_PAGE_LAYER_CONTROLS,
      mapLayerChipSwatch,
      layerChipFocusIndex,
      onLayerToggle,
      onLayerChipFocus(index: number): void {
        layerChipFocusIndex.value = index;
      },
      onLayerToolbarKeydown(): void {},
    };
  },
  template: `
    <ContentToolbar data-test="map-layer-toolbar">
      <div role="toolbar" aria-label="Map layers" class="flex flex-wrap items-center gap-1">
        <button
          v-for="(control, index) in MAP_PAGE_LAYER_CONTROLS"
          :key="control.key"
          type="button"
          :aria-pressed="pageSettings[control.key]"
          :tabindex="layerChipFocusIndex === index ? 0 : -1"
          @focus="onLayerChipFocus(index)"
          @click="onLayerToggle(control.key, !pageSettings[control.key])"
        >
          <span
            class="map-page__swatch"
            :style="{ backgroundColor: mapLayerChipSwatch(control.key) }"
          />
          {{ control.label }}
        </button>
      </div>
    </ContentToolbar>
  `,
});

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
        components: { AppPage, AppPageHeader },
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

    const header = wrapper.findComponent(AppPageHeader);
    const sidebar = wrapper.find('[data-test="log-sidebar"]');

    expect(header.exists()).toBe(true);
    expect(sidebar.exists()).toBe(true);
    expect(header.element.compareDocumentPosition(sidebar.element) & Node.DOCUMENT_POSITION_FOLLOWING).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
  });

  it('should place Channels group actions in the ContentToolbar end slot', () => {
    const wrapper = mount(ContentToolbar, {
      slots: {
        default: () => h('span', 'groups'),
        end: () => h('div', { 'data-test': 'channels-group-actions' }, 'actions'),
      },
    });

    const actions = wrapper.find('[data-test="channels-group-actions"]');
    const endColumn = actions.element.parentElement;

    expect(actions.exists()).toBe(true);
    expect(endColumn?.className).toContain('shrink-0');
  });

  it('should toggle map layer chips with aria-pressed', async () => {
    const wrapper = mount(MapLayerChipProbe);
    const repeaters = wrapper.findAll('button')[0]!;

    expect(repeaters.attributes('aria-pressed')).toBe('true');

    await repeaters.trigger('click');
    expect(repeaters.attributes('aria-pressed')).toBe('false');
    expect(repeaters.find('.map-page__swatch').attributes('style')).toContain('background-color');
  });

  it('should render sniffer connection states on AppPage', () => {
    const appPageMount = {
      global: {
        components: { AppPageHeader, ConnectionStatusBadge },
        stubs: {
          HelpTooltip: true,
          HeaderBadgeChip: true,
          UButton: true,
          UTooltip: { template: '<div><slot /></div>' },
          UIcon: true,
          UBadge: { template: '<span><slot /></span>' },
        },
      },
    };

    const fault = mount(AppPage, {
      ...appPageMount,
      props: {
        page: 'sniffer',
        connection: {
          state: 'error',
          label: 'Capture fault',
          tooltip: 'Capture started but the sniffer API is not responding.',
        },
        subtitle: '412 packets',
      },
    });

    expect(fault.findComponent(ConnectionStatusBadge).text()).toContain('Capture fault');

    const remote = mount(AppPage, {
      ...appPageMount,
      props: {
        page: 'sniffer',
        connection: { state: 'connected', label: 'Capturing' },
        subtitle: '1 packet',
      },
    });

    expect(remote.findComponent(ConnectionStatusBadge).text()).toContain('Capturing');
    expect(remote.findComponent(AppPageHeader).text()).toContain('1 packet');
  });
});