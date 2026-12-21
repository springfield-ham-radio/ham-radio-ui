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
import { reorderCardIds } from '../../app/utils/radio-board-reorder.ts';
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
const reorderCards = vi.fn((draggedId: string, targetId: string, placeAfter: boolean) => {
  const order = cards.value.map((card) => card.id);
  const next = reorderCardIds(order, draggedId, targetId, placeAfter);

  if (!next) {
    return;
  }

  const byId = new Map(cards.value.map((card) => [card.id, card]));
  cards.value = next.map((id) => byId.get(id)!);
});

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
      reorderCards,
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

  it('reorders panes when dragging a header right over a later pane', async () => {
    const RadioCardReorderStub = defineComponent({
      name: 'RadioCard',
      props: {
        radio: { type: Object, required: true },
      },
      emits: ['headerReorderPointerdown'],
      setup(props, { emit }) {
        return () =>
          h('div', { 'data-pane-reorder-id': props.radio.id }, [
            h(
              'header',
              {
                class: 'v4-pane-header-workspace',
                onPointerdown: (event: PointerEvent) => emit('headerReorderPointerdown', event),
              },
              props.radio.name,
            ),
          ]);
      },
    });

    reorderCards.mockClear();

    const wrapper = mount(RadioBoardWorkspace, {
      props: { isPopout: false },
      global: { stubs: { RadioCard: RadioCardReorderStub } },
      attachTo: document.body,
    });

    await nextTick();

    const paneA = wrapper.element.querySelector('[data-pane-reorder-id="a"]') as HTMLElement;
    const paneB = wrapper.element.querySelector('[data-pane-reorder-id="b"]') as HTMLElement;
    const headerA = paneA.querySelector('header') as HTMLElement;

    paneA.getBoundingClientRect = () => ({
      left: 0,
      top: 0,
      right: 400,
      bottom: 300,
      width: 400,
      height: 300,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });
    paneB.getBoundingClientRect = () => ({
      left: 420,
      top: 0,
      right: 820,
      bottom: 300,
      width: 400,
      height: 300,
      x: 420,
      y: 0,
      toJSON: () => ({}),
    });
    headerA.getBoundingClientRect = () => ({
      left: 0,
      top: 0,
      right: 400,
      bottom: 40,
      width: 400,
      height: 40,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });

    headerA.dispatchEvent(
      new PointerEvent('pointerdown', { bubbles: true, pointerId: 7, clientX: 10, clientY: 10 }),
    );
    window.dispatchEvent(
      new PointerEvent('pointermove', { bubbles: true, pointerId: 7, clientX: 500, clientY: 40 }),
    );
    window.dispatchEvent(
      new PointerEvent('pointerup', { bubbles: true, pointerId: 7, clientX: 500, clientY: 40 }),
    );

    expect(reorderCards).toHaveBeenCalledWith('a', 'b', true);
    expect(cards.value.map((card) => card.id)).toEqual(['b', 'a', 'c']);

    wrapper.unmount();
  });

  it('reorders panes when dragging a header left over an earlier pane', async () => {
    const RadioCardReorderStub = defineComponent({
      name: 'RadioCard',
      props: {
        radio: { type: Object, required: true },
      },
      emits: ['headerReorderPointerdown'],
      setup(props, { emit }) {
        return () =>
          h('div', { 'data-pane-reorder-id': props.radio.id }, [
            h(
              'header',
              {
                class: 'v4-pane-header-workspace',
                onPointerdown: (event: PointerEvent) => emit('headerReorderPointerdown', event),
              },
              props.radio.name,
            ),
          ]);
      },
    });

    reorderCards.mockClear();

    const wrapper = mount(RadioBoardWorkspace, {
      props: { isPopout: false },
      global: { stubs: { RadioCard: RadioCardReorderStub } },
      attachTo: document.body,
    });

    await nextTick();

    const paneA = wrapper.element.querySelector('[data-pane-reorder-id="a"]') as HTMLElement;
    const paneB = wrapper.element.querySelector('[data-pane-reorder-id="b"]') as HTMLElement;
    const headerB = paneB.querySelector('header') as HTMLElement;

    paneA.getBoundingClientRect = () => ({
      left: 0,
      top: 0,
      right: 400,
      bottom: 300,
      width: 400,
      height: 300,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });
    paneB.getBoundingClientRect = () => ({
      left: 420,
      top: 0,
      right: 820,
      bottom: 300,
      width: 400,
      height: 300,
      x: 420,
      y: 0,
      toJSON: () => ({}),
    });
    headerB.getBoundingClientRect = () => ({
      left: 420,
      top: 0,
      right: 820,
      bottom: 40,
      width: 400,
      height: 40,
      x: 420,
      y: 0,
      toJSON: () => ({}),
    });

    headerB.dispatchEvent(
      new PointerEvent('pointerdown', { bubbles: true, pointerId: 8, clientX: 430, clientY: 10 }),
    );
    window.dispatchEvent(
      new PointerEvent('pointermove', { bubbles: true, pointerId: 8, clientX: 200, clientY: 40 }),
    );
    window.dispatchEvent(
      new PointerEvent('pointerup', { bubbles: true, pointerId: 8, clientX: 200, clientY: 40 }),
    );

    expect(reorderCards).toHaveBeenCalledWith('b', 'a', false);
    expect(cards.value.map((card) => card.id)).toEqual(['b', 'a', 'c']);

    wrapper.unmount();
  });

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
