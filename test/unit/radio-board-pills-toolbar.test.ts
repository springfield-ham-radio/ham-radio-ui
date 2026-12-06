// @vitest-environment happy-dom
import { computed, defineComponent, nextTick, ref, shallowRef, useTemplateRef, watch, watchEffect } from 'vue';
import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RadioBoardLayout } from '../../app/utils/radio-board.ts';
import type { SavedRadio } from '../../app/utils/saved-radios.ts';

vi.mock('@vueuse/core', () => ({
  useElementSize: () => ({ width: ref(800), height: ref(0) }),
}));

vi.mock('../../app/composables/useLandingReady.ts', () => ({
  useLandingReady: () => {},
}));

import RadioBoard from '../../app/components/RadioBoard.vue';
import AppPage from '../../app/components/AppPage.vue';
import AppPageHeader from '../../app/components/AppPageHeader.vue';
import ContentToolbar from '../../app/components/ContentToolbar.vue';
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

const savedC: SavedRadio = {
  id: 'c',
  name: 'Bench',
  manufacturer: 'Kenwood',
  model: 'th-d74',
  serialPort: '/dev/c',
  createdAt: 0,
  updatedAt: 0,
};

describe('RadioBoard open-radio pills toolbar', () => {
  const layout = ref<RadioBoardLayout>('tabs');
  const cards = ref([
    { id: 'a', savedRadioId: 'a' },
    { id: 'b', savedRadioId: 'b' },
  ]);
  const focusedCardId = ref('a');
  const radios = ref([savedA, savedB]);

  beforeEach(() => {
    layout.value = 'tabs';
    cards.value = [
      { id: 'a', savedRadioId: 'a' },
      { id: 'b', savedRadioId: 'b' },
    ];
    focusedCardId.value = 'a';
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
    vi.stubGlobal('useRoute', () => ({ query: {} }));
    vi.stubGlobal('useOnboarding', () => ({ close: vi.fn(), settled: ref(true) }));
    vi.stubGlobal('useSavedRadios', () => ({ radios }));
    vi.stubGlobal('useRadioBoard', () => ({
      cards,
      layout,
      focusedCardId,
      hydrate: vi.fn(),
      focusCard: (id: string) => {
        focusedCardId.value = id;
      },
      openCard: vi.fn(),
      openGuestCard: vi.fn(),
      promoteGuestCard: vi.fn(),
      closeCard: vi.fn(),
      setLayout: (next: RadioBoardLayout) => {
        layout.value = next;
      },
      cardById: (id: string | undefined) => cards.value.find((card) => card.id === id),
    }));
    vi.stubGlobal('useRadio', () => ({
      configurations: ref([{ id: { model: 'tm-d710a', name: 'Kenwood TM-D710' } }]),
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
    }));
    vi.stubGlobal('useCat', () => ({
      disconnect: vi.fn(),
      liveRadios: ref([]),
      connecting: ref(false),
      error: ref(undefined),
    }));
    vi.stubGlobal('useState', (key: string, init?: () => unknown) => {
      if (key === 'cat-connecting-card-id' || key === 'cat-failed-connect-card-id') {
        return ref(undefined);
      }

      return ref(typeof init === 'function' ? init() : undefined);
    });
    vi.stubGlobal('useAprs', () => ({
      snapshots: ref({}),
      connecting: ref({}),
    }));
    vi.stubGlobal('useAprsHost', () => ({
      snapshots: ref({}),
      connecting: ref({}),
    }));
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
        components: { AppPage, AppPageHeader, ContentToolbar },
        stubs: {
          RadioCard: true,
          SavedRadioEditor: true,
          UDropdownMenu: { template: '<div><slot /></div>' },
          UButton: true,
          UToggleGroup: true,
          UTabs: {
            props: ['items', 'modelValue'],
            emits: ['update:modelValue'],
            template: `
              <div data-test="radio-pills">
                <button
                  v-for="item in items"
                  :key="item.value"
                  type="button"
                  :data-state="item.value === modelValue ? 'active' : 'inactive'"
                  @click="$emit('update:modelValue', item.value)"
                >
                  <slot name="default" :item="item">{{ item.label }}</slot>
                  <slot name="trailing" :item="item" />
                </button>
              </div>
            `,
          },
          UIcon: true,
          HelpTooltip: true,
          ConnectionStatusBadge: defineComponent({
            props: ['status', 'variant', 'size', 'live'],
            template: '<span data-test="pill-connection-badge" :data-state="status.state" />',
          }),
          UBadge: true,
          UTooltip: { template: '<span><slot /></span>' },
        },
      },
    });
  }

  it('should show the content toolbar with pills in Tabs when several radios are open', () => {
    const wrapper = mountBoard();

    const toolbar = wrapper.find('[data-test="radio-open-pills-toolbar"]');
    expect(toolbar.exists()).toBe(true);
    expect(toolbar.find('[data-test="radio-pills"]').exists()).toBe(true);
    expect(wrapper.find('[data-test="page-nav-row"]').exists()).toBe(false);
  });

  it('should hide the content toolbar in Tile layout', async () => {
    const wrapper = mountBoard();

    layout.value = 'tile';
    await nextTick();

    expect(wrapper.find('[data-test="radio-open-pills-toolbar"]').exists()).toBe(false);
  });

  it('should hide the content toolbar when no radios are open', async () => {
    const wrapper = mountBoard();

    cards.value = [];
    await nextTick();

    expect(wrapper.find('[data-test="radio-open-pills-toolbar"]').exists()).toBe(false);
  });

  it('should scroll the active pill into view when focus changes', async () => {
    const scrollIntoView = vi
      .spyOn(Element.prototype, 'scrollIntoView')
      .mockImplementation(function scrollIntoView(this: Element) {
        return undefined;
      });

    const wrapper = mountBoard();

    focusedCardId.value = 'b';
    await nextTick();
    await nextTick();

    const active = wrapper.find('[data-test="radio-open-pills-toolbar"] button[data-state="active"]');
    expect(active.text()).toBe('Truck');
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'nearest', inline: 'nearest' });
    expect(scrollIntoView.mock.instances.at(-1)).toBe(active.element);
    wrapper.unmount();
    scrollIntoView.mockRestore();
  });

  it('should show a compact badge only when the card aggregate is not disconnected', async () => {
  const liveRadios = ref<{ port: string }[]>([]);
  vi.stubGlobal('useCat', () => ({
    disconnect: vi.fn(),
    liveRadios,
    connecting: ref(false),
    error: ref(undefined),
  }));
  vi.stubGlobal('useRadioBoard', () => ({
    cards: ref([
      { id: 'a', savedRadioId: 'a', catPort: '/dev/a' },
      { id: 'b', savedRadioId: 'b', catPort: '/dev/b' },
    ]),
    layout,
    focusedCardId,
    hydrate: vi.fn(),
    focusCard: (id: string) => {
      focusedCardId.value = id;
    },
    openCard: vi.fn(),
    openGuestCard: vi.fn(),
    promoteGuestCard: vi.fn(),
    closeCard: vi.fn(),
    setLayout: (next: RadioBoardLayout) => {
      layout.value = next;
    },
    cardById: (id: string | undefined) =>
      [
        { id: 'a', savedRadioId: 'a', catPort: '/dev/a' },
        { id: 'b', savedRadioId: 'b', catPort: '/dev/b' },
      ].find((card) => card.id === id),
  }));

  const wrapper = mountBoard();
  expect(wrapper.findAll('[data-test="pill-connection-badge"]').length).toBe(0);

  liveRadios.value = [{ port: '/dev/a' }];
  await nextTick();

  const badges = wrapper.findAll('[data-test="pill-connection-badge"]');
  expect(badges).toHaveLength(1);
  expect(badges[0]!.attributes('data-state')).toBe('connected');
  expect(wrapper.find('button[data-state="active"] .sr-only').text()).toBe(', connected');
  wrapper.unmount();
  });

  it('should scroll a newly opened radio pill into view', async () => {
    const scrollIntoView = vi
      .spyOn(Element.prototype, 'scrollIntoView')
      .mockImplementation(function scrollIntoView(this: Element) {
        return undefined;
      });

    const wrapper = mountBoard();
    scrollIntoView.mockClear();

    cards.value = [
      { id: 'a', savedRadioId: 'a' },
      { id: 'b', savedRadioId: 'b' },
      { id: 'c', savedRadioId: 'c' },
    ];
    radios.value = [savedA, savedB, savedC];
    focusedCardId.value = 'c';
    await nextTick();
    await nextTick();

    const active = wrapper.find('[data-test="radio-open-pills-toolbar"] button[data-state="active"]');
    expect(active.text()).toBe('Bench');
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'nearest', inline: 'nearest' });
    expect(scrollIntoView.mock.instances.at(-1)).toBe(active.element);
    wrapper.unmount();
    scrollIntoView.mockRestore();
  });
});