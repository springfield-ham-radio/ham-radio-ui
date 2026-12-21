// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { reorderCardIds } from '../../app/utils/radio-board-reorder.ts';
import {
  applyPaneReorderAtPoint,
  PANE_REORDER_ID_ATTR,
  reorderTargetIdFromPoint,
  SIDEBAR_RADIO_ID_ATTR,
} from '../../app/utils/radio-board-pane-reorder.ts';
import type { RadioBoardPaneReorderDrag } from '../../app/utils/radio-board-pane-drag.ts';

function mountReorderFixture(attribute: string, ids: string[]): HTMLElement {
  const root = document.createElement('div');
  root.id = 'reorder-fixture';

  for (const [index, id] of ids.entries()) {
    const row = document.createElement('div');
    row.setAttribute(attribute, id);
    row.textContent = id;
    Object.assign(row.style, {
      width: '120px',
      height: '40px',
      margin: '4px 0',
    });
    const top = index * 48;
    row.getBoundingClientRect = () => ({
      left: 0,
      top,
      right: 120,
      bottom: top + 40,
      width: 120,
      height: 40,
      x: 0,
      y: top,
      toJSON: () => ({}),
    });
    root.append(row);
  }

  document.body.innerHTML = '';
  document.body.append(root);
  return root;
}

function centerOf(element: HTMLElement): { x: number; y: number } {
  const rect = element.getBoundingClientRect();
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
}

describe('radio board pane reorder at point', () => {
  it('prefers bounding-rect hit testing when elementsFromPoint only returns the capture target', () => {
    const root = mountReorderFixture(SIDEBAR_RADIO_ID_ATTR, ['a', 'b']);
    const grip = document.createElement('button');
    grip.className = 'v4-sidebar-radio-grip';
    root.querySelector(`[${SIDEBAR_RADIO_ID_ATTR}="a"]`)?.prepend(grip);
    const targetB = root.querySelector(`[${SIDEBAR_RADIO_ID_ATTR}="b"]`) as HTMLElement;
    const { x, y } = centerOf(targetB);

    document.elementsFromPoint = vi.fn(() => [grip]);

    expect(reorderTargetIdFromPoint(x, y, SIDEBAR_RADIO_ID_ATTR, 'a', root)).toBe('b');
  });

  it('finds reorder targets from elementsFromPoint', () => {
    const root = mountReorderFixture(PANE_REORDER_ID_ATTR, ['a', 'b', 'c']);
    const target = root.querySelector(`[${PANE_REORDER_ID_ATTR}="b"]`) as HTMLElement;
    const { x, y } = centerOf(target);

    expect(reorderTargetIdFromPoint(x, y, PANE_REORDER_ID_ATTR, 'a', root)).toBe('b');
    expect(reorderTargetIdFromPoint(x, y, SIDEBAR_RADIO_ID_ATTR, 'a', root)).toBeUndefined();
  });

  it('reorders on pointermove over another pane and updates card order on pointerup', () => {
    const root = mountReorderFixture(PANE_REORDER_ID_ATTR, ['a', 'b', 'c']);
    let order = ['a', 'b', 'c'];

    const drag: RadioBoardPaneReorderDrag = {
      kind: 'pane-reorder',
      cardId: 'a',
      targetAttribute: PANE_REORDER_ID_ATTR,
    };

    const reorder = vi.fn((draggedId: string, targetId: string) => {
      const next = reorderCardIds(order, draggedId, targetId, true);
      if (next) {
        order = next;
      }
    });

    const targetB = root.querySelector(`[${PANE_REORDER_ID_ATTR}="b"]`) as HTMLElement;
    const { x, y } = centerOf(targetB);

    applyPaneReorderAtPoint(drag, x, y, reorder, root);
    expect(reorder).toHaveBeenCalledWith('a', 'b');
    expect(order).toEqual(['b', 'a', 'c']);

    const targetC = root.querySelector(`[${PANE_REORDER_ID_ATTR}="c"]`) as HTMLElement;
    const centerC = centerOf(targetC);
    applyPaneReorderAtPoint(drag, centerC.x, centerC.y, reorder, root);
    expect(order).toEqual(['b', 'c', 'a']);
  });
});
