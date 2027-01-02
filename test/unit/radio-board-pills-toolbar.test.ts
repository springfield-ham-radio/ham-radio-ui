// @vitest-environment happy-dom
import { computed, nextTick, ref, shallowRef, useTemplateRef, watch, watchEffect } from 'vue';
import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RadioBoardArrangement } from '../../app/utils/radio-board-visibility.ts';
import type { SavedRadio } from '../../app/utils/saved-radios.ts';

vi.mock('@vueuse/core', () => ({
  useElementSize: () => ({ width: ref(800), height: ref(0) }),
}));

vi.mock('../../app/composables/useLandingReady.ts', () => ({
  useLandingReady: () => {},
}));

import RadioBoard from '../../app/components/RadioBoard.vue';
import AppPage from '../../app/components/AppPage.vue';
import RadioBoardWorkspace from '../../app/components/shell/RadioBoardWorkspace.vue';
import { requiredToggleGroupModel } from '../../app/utils/required-toggle-group-model.ts';
import { useScrolledShadow } from '../../app/composables/useScrolledShadow.ts';

const savedA: SavedRadio = {
  id: 'a',
  name: 'Home',
  manufacturer: 'Kenwood',
  model: 'tm-d710a',
  serialPort: '/dev/a',
  createdAt: 0,
  updatedAt: 0,
};

const savedB: SavedRadio = {
  id: 'b',
  name: 'Truck',
  manufacturer: 'Kenwood',
  model: 'tm-d710a',
  serialPort: '/dev/b',
  createdAt: 0,
  updatedAt: 0,
};

describe('RadioBoard v4 shell header', () => {
  const arrangement = ref<RadioBoardArrangement>('columns');
  const hiddenIds = ref<string[]>([]);
  const cards = ref([
    { id: 'a', savedRadioId: 'a', catPort: '/dev/a' },
    { id: 'b', savedRadioId: 'b', catPort: '/dev/b' },
  ]);
  const focusedCardId = ref('a');
  const radios = ref([savedA, savedB]);

  beforeEach(() => {
    arrangement.value = 'columns';
    hiddenIds.value = [];
    focusedCardId.value = 'a';
    cards.value = [
      { id: 'a', savedRadioId: 'a', catPort: '/dev/a' },
      { id: 'b', savedRadioId: 'b', catPort: '/dev/b' },
    ];
    radios.value = [savedA, savedB];

    vi.stubGlobal('computed', computed);
    vi.stubGlobal('ref', ref);
    vi.stubGlobal('shallowRef', shallowRef);
    vi.stubGlobal('watch', watch);
    vi.stubGlobal('watchEffect', watchEffect);
    vi.stubGlobal('nextTick', nextTick);
    vi.stubGlobal('useTemplateRef', useTemplateRef);
    vi.stubGlobal('useScrolledShadow', useScrolledShadow);
    vi.stubGlobal('onMounted', (fn: () => void) => fn());
    vi.stubGlobal('onBeforeUnmount', () => {});
    vi.stubGlobal('requiredToggleGroupModel', requiredToggleGroupModel);
    vi.stubGlobal('useRoute', () => ({ query: {}, path: '/' }));
    vi.stubGlobal('useState', (key: string, init?: () => unknown) =>
      ref(typeof init === 'function' ? init() : undefined),
    );
    vi.stubGlobal('useOnboarding', () => ({ close: vi.fn(), settled: ref(true) }));
    vi.stubGlobal('useSavedRadios', () => ({ radios }));
    vi.stubGlobal('useRadioBoard', () => ({
      cards,
      arrangement,
      hiddenIds,
      focusedCardId,
      visibleCount: computed(() => cards.value.length - hiddenIds.value.length),
      hydrate: vi.fn(),
      focusCard: (id: string) => {
        focusedCardId.value = id;
      },
      selectCardFromSidebar: vi.fn(),
      openCard: vi.fn(),
      openGuestCard: vi.fn(),
      promoteGuestCard: vi.fn(),
      closeCard: vi.fn(),
      setArrangement: (next: RadioBoardArrangement) => {
        arrangement.value = next;
      },
      toggleCardVisibility: vi.fn(),
      soloCard: vi.fn(),
      isVisible: (id: string) => !hiddenIds.value.includes(id),
      cardById: (id: string | undefined) => cards.value.find((card) => card.id === id),
      scrollCardIntoViewId: ref(undefined),
      clearScrollIntoViewRequest: vi.fn(),
    }));
    vi.stubGlobal('useRadio', () => ({
      configurations: ref([{ id: { model: 'tm-d710a', name: 'Kenwood TM-D710' }, host: true }]),
      cardMemoryUnsaved: () => false,
      menuCaptureActive: () => false,
      clearCardSession: vi.fn(),
      modulesInstallOpen: ref(false),
      openModulesInstall: vi.fn(),
      seedLandingDevFixture: vi.fn(),
      landingFixtureProgrammed: ref(false),
      landingFixtureChannelCount: ref(0),
      landingFixtureHeroReady: ref(false),
      seedWriteReviewDevFixture: vi.fn(),
      seedUndoMemoryDevFixture: vi.fn(),
      seedDialogMessageDevFixture: vi.fn(),
      seedErrorReportDevFixture: vi.fn(),
      seedWriteFailedDevFixture: vi.fn(),
      seedChannelPrintDevFixture: vi.fn(),
      seedThD74SettingsDevFixture: vi.fn(),
      seedDriverCodecDevFixture: vi.fn(),
    }));
    vi.stubGlobal('useDeveloperPanels', () => ({ setPanel: vi.fn(), panels: ref({ radioDriver: false }) }));
    vi.stubGlobal('useUnsavedMemoryConfirm', () => ({
      confirmCloseDiscard: vi.fn().mockResolvedValue(true),
    }));
    vi.stubGlobal('useCat', () => ({
      disconnect: vi.fn(),
      liveRadios: ref([]),
      connecting: ref(false),
      error: ref(undefined),
    }));
    vi.stubGlobal('useAprs', () => ({ snapshots: ref({}), connecting: ref({}) }));
    vi.stubGlobal('useAprsHost', () => ({ snapshots: ref({}), connecting: ref({}) }));
    vi.stubGlobal('useAddSavedRadio', () => ({ addSavedRadio: vi.fn() }));
    vi.stubGlobal('useImportExportRunner', () => ({
      entry: () => ({ label: 'Read', icon: 'i-lucide', id: 'read' }),
      run: vi.fn(),
    }));
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  function mountBoard() {
    return mount(RadioBoard, {
      global: {
        components: { AppPage, RadioBoardWorkspace },
        stubs: {
          AppUnifiedPageHeader: {
            template: '<header data-test="unified-page-header"><slot name="breadcrumb" /><slot name="secondary" /><slot name="primary" /></header>',
          },
          RadioCard: true,
          SavedRadioEditor: true,
          UDropdownMenu: { template: '<div><slot /></div>' },
          UButton: true,
          UToggleGroup: true,
          UTooltip: true,
          UIcon: true,
          HelpTooltip: true,
        },
      },
    });
  }

  it('should not render the legacy open-radio pills toolbar', () => {
    const wrapper = mountBoard();

    expect(wrapper.find('[data-test="radio-open-pills-toolbar"]').exists()).toBe(false);
    expect(wrapper.find('[data-test="unified-page-header"]').exists()).toBe(true);
  });

  it('should render the multi-radio workspace when radios are open', async () => {
    const wrapper = mountBoard();

    await nextTick();

    expect(wrapper.findComponent(RadioBoardWorkspace).exists()).toBe(true);
  });
});
