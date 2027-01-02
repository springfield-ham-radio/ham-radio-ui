// @vitest-environment happy-dom
import { ref } from 'vue';
import { describe, expect, it, vi } from 'vitest';
import { usePaneReorderDragController } from '../../app/composables/usePaneReorderDragController.ts';
import { reorderTargetIdFromPoint, SIDEBAR_RADIO_ID_ATTR } from '../../app/utils/radio-board-pane-reorder.ts';
import type { RadioBoardDragState } from '../../app/utils/radio-board-pane-drag.ts';

function mountSidebarRows(ids: string[]): void {
  document.body.innerHTML = '';

  for (const [index, id] of ids.entries()) {
    const row = document.createElement('div');
    row.setAttribute(SIDEBAR_RADIO_ID_ATTR, id);
    const top = index * 48;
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
    document.body.append(row);
  }
}

describe('usePaneReorderDragController', () => {
  it('reorders on window pointermove after grip pointerdown', () => {
    mountSidebarRows(['radio-a', 'radio-b']);
    const boardDrag = ref<RadioBoardDragState>(undefined);
    const onReorder = vi.fn();
    const grip = document.createElement('button');
    grip.className = 'v4-sidebar-radio-grip';
    document.body.prepend(grip);

    expect(reorderTargetIdFromPoint(40, 68, SIDEBAR_RADIO_ID_ATTR, 'radio-a', document)).toBe('radio-b');

    const cardOrder = ref(['radio-a', 'radio-b']);

    const { startPaneReorder } = usePaneReorderDragController({
      boardDrag,
      onReorder,
      resolveCardOrder: () => cardOrder.value,
    });

    const down = new PointerEvent('pointerdown', {
      bubbles: true,
      pointerId: 42,
      clientX: 8,
      clientY: 8,
      buttons: 1,
    });
    Object.defineProperty(down, 'currentTarget', { value: grip, enumerable: true });
    startPaneReorder('radio-a', SIDEBAR_RADIO_ID_ATTR, down);

    window.dispatchEvent(
      new PointerEvent('pointermove', { pointerId: 42, clientX: 40, clientY: 68 }),
    );
    window.dispatchEvent(
      new PointerEvent('pointerup', { pointerId: 42, clientX: 40, clientY: 68 }),
    );

    expect(onReorder).toHaveBeenCalledWith('radio-a', 'radio-b', true);
    expect(boardDrag.value).toBeUndefined();
  });
});
