// @vitest-environment happy-dom
import { computed, defineComponent, h, nextTick, ref } from 'vue';
import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@vueuse/core', () => ({
  useElementSize: () => ({ width: ref(1600), height: ref(800) }),
}));

vi.mock('../../app/composables/useCardConnectionLookup.ts', () => ({
  useCardConnectionLookup: () => ref(new Map()),
  buildCardConnectionStatus: () => ({ state: 'disconnected' }),
}));

import RadioBoardWorkspace from '../../app/components/shell/RadioBoardWorkspace.vue';
import type { RadioBoardArrangement } from '../../app/utils/radio-board-visibility.ts';
import type { SavedRadio } from '../../app/utils/saved-radios.ts';

const savedA: SavedRadio = {
  id: 'a',
  name: 'A',
  manufacturer: 'Kenwood',
  model: 'tm-d710a',
  serialPort: '/dev/a',
  createdAt: 0,
  updatedAt: 0,
};

const savedB: SavedRadio = {
  id: 'b',
  name: 'B',
  manufacturer: 'Kenwood',
  model: 'tm-d710a',
  serialPort: '/dev/b',
  createdAt: 0,
  updatedAt: 0,
};

const cards = ref([
  { id: 'a', savedRadioId: 'a', catPort: '/dev/a' },
  { id: 'b', savedRadioId: 'b', catPort: '/dev/b' },
  { id: 'c', savedRadioId: 'c', catPort: '/dev/c' },
]);

const savedC: SavedRadio = { ...savedB, id: 'c', name: 'C', serialPort: '/dev/c' };

const radios = ref([savedA, savedB, savedC]);
const arrangement = ref<RadioBoardArrangement>('columns');
const hiddenIds = ref<string[]>([]);
const focusedCardId = ref('a');

const instanceByCardId = new Map<string, number>();
let instanceSeq = 0;

const RadioCardStub = defineComponent({
  name: 'RadioCard',
  props: {
    radio: { type: Object, required: true },
  },
  setup(props) {
    const instance = ++instanceSeq;
    instanceByCardId.set(props.radio.id, instance);
    return () => h('div', { 'data-card-id': props.radio.id, 'data-instance': instance });
  },
});

function instancesForOpenCards(): number[] {
  return cards.value
    .filter((card) => !hiddenIds.value.includes(card.id))
    .map((card) => instanceByCardId.get(card.id) ?? -1);
}

describe('RadioBoardWorkspace', () => {
  beforeEach(() => {
    instanceSeq = 0;
    instanceByCardId.clear();
    cards.value = [
      { id: 'a', savedRadioId: 'a', catPort: '/dev/a' },
      { id: 'b', savedRadioId: 'b', catPort: '/dev/b' },
      { id: 'c', savedRadioId: 'c', catPort: '/dev/c' },
    ];
    arrangement.value = 'columns';
    hiddenIds.value = [];
    focusedCardId.value = 'a';
    radios.value = [savedA, savedB, savedC];

    vi.stubGlobal('computed', computed);
    vi.stubGlobal('ref', ref);
    vi.stubGlobal('watch', vi.fn());
    vi.stubGlobal('useTemplateRef', () => ref(null));
    vi.stubGlobal('useState', (key: string, init?: () => unknown) =>
      ref(typeof init === 'function' ? init() : undefined),
    );
    vi.stubGlobal('useSavedRadios', () => ({ radios }));
    vi.stubGlobal('useCardConnectionLookup', () => ref(new Map()));
    vi.stubGlobal('buildCardConnectionStatus', () => ({ state: 'disconnected' }));
    vi.stubGlobal('useRadioBoard', () => ({
      cards,
      arrangement,
      focusedCardId,
      visibleCount: computed(() => cards.value.filter((card) => !hiddenIds.value.includes(card.id)).length),
      focusCard: (id: string) => {
        focusedCardId.value = id;
      },
      reorderCards: vi.fn(),
      scrollCardIntoViewId: ref(undefined),
      clearScrollIntoViewRequest: vi.fn(),
      isVisible: (id: string) => !hiddenIds.value.includes(id),
    }));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function mountWorkspace() {
    return mount(RadioBoardWorkspace, {
      props: { isPopout: false },
      global: {
        stubs: {
          RadioCard: RadioCardStub,
        },
      },
      attachTo: document.body,
    });
  }

  it('preserves RadioCard instances across columns/grid switch and hiding the first pane', async () => {
    const wrapper = mountWorkspace();
    await nextTick();

    const initial = instancesForOpenCards();

    arrangement.value = 'grid';
    await nextTick();
    expect(instancesForOpenCards()).toEqual(initial);

    arrangement.value = 'columns';
    await nextTick();
    expect(instancesForOpenCards()).toEqual(initial);

    hiddenIds.value = ['a'];
    await nextTick();
    expect(instancesForOpenCards()).toEqual(
      cards.value.filter((card) => card.id !== 'a').map((card) => instanceByCardId.get(card.id)!),
    );

    wrapper.unmount();
  });

  it('uses an outer workspace host for container queries', () => {
    const wrapper = mountWorkspace();
    expect(wrapper.find('.v4-radio-board-workspace-host').exists()).toBe(true);
    wrapper.unmount();
  });
});
