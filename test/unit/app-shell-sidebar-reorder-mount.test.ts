// @vitest-environment happy-dom
import { computed, ref } from 'vue';
import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../app/composables/useCardConnectionLookup.ts', () => ({
  useCardConnectionLookup: () => ref(new Map()),
  buildCardConnectionStatus: () => ({ state: 'disconnected' }),
}));

import AppShellSidebar from '../../app/components/shell/AppShellSidebar.vue';
import { reorderCardIds } from '../../app/utils/radio-board-reorder.ts';

const route = { path: '/', params: {} };
const cards = ref([
  { id: 'radio-a', savedRadioId: 'saved-a' },
  { id: 'radio-b', savedRadioId: 'saved-b' },
]);
const radios = ref([
  {
    id: 'saved-a',
    name: "Bryan's HT",
    manufacturer: 'BaoFeng',
    model: 'uv-5r',
    serialPort: '/dev/a',
    createdAt: 0,
    updatedAt: 0,
  },
  {
    id: 'saved-b',
    name: 'Mobile',
    manufacturer: 'Kenwood',
    model: 'tm-d710a',
    serialPort: '/dev/b',
    createdAt: 0,
    updatedAt: 0,
  },
]);

describe('AppShellSidebar grip reorder', () => {
  const reorderCards = vi.fn((draggedId: string, targetId: string, placeAfter: boolean) => {
    const next = reorderCardIds(
      cards.value.map((card) => card.id),
      draggedId,
      targetId,
      placeAfter,
    );

    if (!next) {
      return;
    }

    const byId = new Map(cards.value.map((card) => [card.id, card]));
    cards.value = next.map((id) => byId.get(id)!);
  });

  beforeEach(() => {
    reorderCards.mockClear();
    cards.value = [
      { id: 'radio-a', savedRadioId: 'saved-a' },
      { id: 'radio-b', savedRadioId: 'saved-b' },
    ];

    vi.stubGlobal('computed', computed);
    vi.stubGlobal('ref', ref);
    vi.stubGlobal('watch', vi.fn());
    vi.stubGlobal('useRouter', () => ({ push: vi.fn() }));
    vi.stubGlobal('useRoute', () => route);
    vi.stubGlobal('useShellSidebar', () => ({ collapsed: ref(false), toggle: vi.fn() }));
    vi.stubGlobal('useCommandPalette', () => ({ show: vi.fn() }));
    vi.stubGlobal('useDeveloperPanels', () => ({ panels: ref({ driverDevelopment: false, snifferTab: false }) }));
    vi.stubGlobal('useSnifferLocalCaptureState', () => ({ capturing: ref(false) }));
    const stateByKey = new Map<string, ReturnType<typeof ref>>();
    vi.stubGlobal('useState', (key: string, init?: () => unknown) => {
      const existing = stateByKey.get(key);

      if (existing) {
        return existing;
      }

      const created = ref(typeof init === 'function' ? init() : undefined);
      stateByKey.set(key, created);
      return created;
    });
    vi.stubGlobal('useRadioBoard', () => ({
      cards,
      hiddenIds: ref([]),
      soloRestoreIds: ref(null),
      selectCardFromSidebar: vi.fn(),
      toggleCardVisibility: vi.fn(),
      soloCard: vi.fn(),
      focusedCardId: ref('radio-a'),
      isVisible: () => true,
      reorderCards,
      moveCardInSidebarOrder: vi.fn(),
    }));
    vi.stubGlobal('useSavedRadios', () => ({ radios }));
    vi.stubGlobal('useRadio', () => ({
      configurations: ref([]),
      cardMemoryUnsavedCount: () => 0,
    }));
    vi.stubGlobal('runtimePlatform', () => 'macos');
    vi.stubGlobal('isTauriRuntime', () => true);
    vi.stubGlobal('APP_NAME', 'Ham Radio UI');
    vi.stubGlobal('APP_VERSION', '0.0.0-test');
    vi.stubGlobal('APP_COMMIT', 'test');
    vi.stubGlobal('IS_RELEASE_BUILD', false);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function layoutRows(rowRects: Array<{ id: string; top: number }>): void {
    const rows = document.querySelectorAll('[data-sidebar-radio-id]');

    for (const { id, top } of rowRects) {
      const row = [...rows].find((element) => element.getAttribute('data-sidebar-radio-id') === id) as HTMLElement;

      row.getBoundingClientRect = () => ({
        left: 0,
        top,
        right: 200,
        bottom: top + 40,
        width: 200,
        height: 40,
        x: 0,
        y: top,
        toJSON: () => ({}),
      });
    }
  }

  function dragGrip(grip: HTMLElement, pointerId: number, clientX: number, clientY: number): void {
    grip.dispatchEvent(
      new PointerEvent('pointerdown', {
        bubbles: true,
        pointerId,
        clientX: 8,
        clientY: 8,
        buttons: 1,
      }),
    );
    window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId, clientX, clientY }));
    window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId, clientX, clientY }));
  }

  it('reorders open radios when dragging the grip downward onto a lower row', async () => {
    const wrapper = mount(AppShellSidebar, {
      global: {
        stubs: {
          NuxtLink: { template: '<a><slot /></a>' },
          UIcon: true,
          UButton: true,
          UTooltip: { template: '<span><slot /></span>' },
        },
      },
      attachTo: document.body,
    });

    const rows = wrapper.element.querySelectorAll('[data-sidebar-radio-id]');
    expect(rows.length).toBe(2);

    const grip = wrapper.find('.v4-sidebar-radio-grip').element as HTMLElement;

    layoutRows([
      { id: 'radio-a', top: 0 },
      { id: 'radio-b', top: 48 },
    ]);
    grip.getBoundingClientRect = () => ({
      left: 0,
      top: 4,
      right: 16,
      bottom: 20,
      width: 16,
      height: 16,
      x: 0,
      y: 4,
      toJSON: () => ({}),
    });

    dragGrip(grip, 42, 40, 68);

    expect(reorderCards).toHaveBeenCalledWith('radio-a', 'radio-b', true);
    expect(cards.value.map((card) => card.id)).toEqual(['radio-b', 'radio-a']);

    wrapper.unmount();
  });

  it('reorders when the pointer moves through the left gutter column (not only over the card)', async () => {
    const wrapper = mount(AppShellSidebar, {
      global: {
        stubs: {
          NuxtLink: { template: '<a><slot /></a>' },
          UIcon: true,
          UButton: true,
          UTooltip: { template: '<span><slot /></span>' },
        },
      },
      attachTo: document.body,
    });

    layoutRows([
      { id: 'radio-a', top: 0 },
      { id: 'radio-b', top: 48 },
    ]);

    const grip = wrapper.find('.v4-sidebar-radio-grip').element as HTMLElement;
    grip.getBoundingClientRect = () => ({
      left: 0,
      top: 4,
      right: 16,
      bottom: 20,
      width: 16,
      height: 16,
      x: 0,
      y: 4,
      toJSON: () => ({}),
    });

    const gutterX = 8;

    dragGrip(grip, 50, gutterX, 68);
    expect(reorderCards).toHaveBeenCalledWith('radio-a', 'radio-b', true);
    expect(cards.value.map((card) => card.id)).toEqual(['radio-b', 'radio-a']);

    reorderCards.mockClear();
    cards.value = [
      { id: 'radio-a', savedRadioId: 'saved-a' },
      { id: 'radio-b', savedRadioId: 'saved-b' },
    ];

    const gripB = wrapper.findAll('.v4-sidebar-radio-grip')[1]!.element as HTMLElement;
    gripB.getBoundingClientRect = () => ({
      left: 0,
      top: 52,
      right: 16,
      bottom: 68,
      width: 16,
      height: 16,
      x: 0,
      y: 52,
      toJSON: () => ({}),
    });

    dragGrip(gripB, 51, gutterX, 20);
    expect(reorderCards).toHaveBeenCalledWith('radio-b', 'radio-a', false);
    expect(cards.value.map((card) => card.id)).toEqual(['radio-b', 'radio-a']);

    wrapper.unmount();
  });

  it('reorders open radios when dragging the grip upward onto a higher row', async () => {
    const wrapper = mount(AppShellSidebar, {
      global: {
        stubs: {
          NuxtLink: { template: '<a><slot /></a>' },
          UIcon: true,
          UButton: true,
          UTooltip: { template: '<span><slot /></span>' },
        },
      },
      attachTo: document.body,
    });

    layoutRows([
      { id: 'radio-a', top: 0 },
      { id: 'radio-b', top: 48 },
    ]);

    const grips = wrapper.findAll('.v4-sidebar-radio-grip');
    const gripB = grips[grips.length - 1]!.element as HTMLElement;
    gripB.getBoundingClientRect = () => ({
      left: 0,
      top: 52,
      right: 16,
      bottom: 68,
      width: 16,
      height: 16,
      x: 0,
      y: 52,
      toJSON: () => ({}),
    });

    dragGrip(gripB, 43, 40, 20);

    expect(reorderCards).toHaveBeenCalledWith('radio-b', 'radio-a', false);
    expect(cards.value.map((card) => card.id)).toEqual(['radio-b', 'radio-a']);

    wrapper.unmount();
  });

  it('reorders three open radios to the ends of the list', async () => {
    cards.value = [
      { id: 'radio-a', savedRadioId: 'saved-a' },
      { id: 'radio-b', savedRadioId: 'saved-b' },
      { id: 'radio-c', savedRadioId: 'saved-c' },
    ];
    radios.value = [
      ...radios.value,
      {
        id: 'saved-c',
        name: 'HF',
        manufacturer: 'Icom',
        model: 'ic-7300',
        serialPort: '/dev/c',
        createdAt: 0,
        updatedAt: 0,
      },
    ];

    const wrapper = mount(AppShellSidebar, {
      global: {
        stubs: {
          NuxtLink: { template: '<a><slot /></a>' },
          UIcon: true,
          UButton: true,
          UTooltip: { template: '<span><slot /></span>' },
        },
      },
      attachTo: document.body,
    });

    layoutRows([
      { id: 'radio-a', top: 0 },
      { id: 'radio-b', top: 48 },
      { id: 'radio-c', top: 96 },
    ]);

    const grips = wrapper.findAll('.v4-sidebar-radio-grip');
    const gripC = grips[grips.length - 1]!.element as HTMLElement;
    gripC.getBoundingClientRect = () => ({
      left: 0,
      top: 100,
      right: 16,
      bottom: 116,
      width: 16,
      height: 16,
      x: 0,
      y: 100,
      toJSON: () => ({}),
    });
    dragGrip(gripC, 44, 40, 20);
    expect(cards.value.map((card) => card.id)).toEqual(['radio-c', 'radio-a', 'radio-b']);

    layoutRows([
      { id: 'radio-c', top: 0 },
      { id: 'radio-a', top: 48 },
      { id: 'radio-b', top: 96 },
    ]);
    const gripA = grips[0]!.element as HTMLElement;
    gripA.getBoundingClientRect = () => ({
      left: 0,
      top: 52,
      right: 16,
      bottom: 68,
      width: 16,
      height: 16,
      x: 0,
      y: 52,
      toJSON: () => ({}),
    });
    dragGrip(gripA, 45, 40, 116);
    expect(cards.value.map((card) => card.id)).toEqual(['radio-c', 'radio-b', 'radio-a']);

    wrapper.unmount();
  });
});
