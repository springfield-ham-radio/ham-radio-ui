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
  it('hits a row when the pointer stays in the 16px grip column left of the card', () => {
    const root = mountReorderFixture(SIDEBAR_RADIO_ID_ATTR, ['a', 'b']);
    const rowB = root.querySelector(`[${SIDEBAR_RADIO_ID_ATTR}="b"]`) as HTMLElement;

    rowB.getBoundingClientRect = () => ({
      left: 0,
      top: 48,
      right: 200,
      bottom: 88,
      width: 200,
      height: 40,
      x: 0,
      y: 48,
      toJSON: () => ({}),
    });

    expect(reorderTargetIdFromPoint(8, 60, SIDEBAR_RADIO_ID_ATTR, 'a', root)).toBe('b');
    expect(reorderTargetIdFromPoint(8, 20, SIDEBAR_RADIO_ID_ATTR, 'b', root)).toBe('a');
  });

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

    const reorder = vi.fn((draggedId: string, targetId: string, placeAfter: boolean) => {
      const next = reorderCardIds(order, draggedId, targetId, placeAfter);
      if (next) {
        order = next;
      }
    });

    const targetB = root.querySelector(`[${PANE_REORDER_ID_ATTR}="b"]`) as HTMLElement;
    const { x, y } = centerOf(targetB);

    applyPaneReorderAtPoint(drag, x, y, reorder, root, order);
    expect(reorder).toHaveBeenCalledWith('a', 'b', true);
    expect(order).toEqual(['b', 'a', 'c']);

    const targetC = root.querySelector(`[${PANE_REORDER_ID_ATTR}="c"]`) as HTMLElement;
    const centerC = centerOf(targetC);
    applyPaneReorderAtPoint(drag, centerC.x, centerC.y, reorder, root, order);
    expect(order).toEqual(['b', 'c', 'a']);
  });

  it('reorders upward when the dragged pane is below the target', () => {
    const root = mountReorderFixture(PANE_REORDER_ID_ATTR, ['a', 'b', 'c']);
    let order = ['a', 'b', 'c'];

    const drag: RadioBoardPaneReorderDrag = {
      kind: 'pane-reorder',
      cardId: 'c',
      targetAttribute: PANE_REORDER_ID_ATTR,
    };

    const reorder = vi.fn((draggedId: string, targetId: string, placeAfter: boolean) => {
      const next = reorderCardIds(order, draggedId, targetId, placeAfter);
      if (next) {
        order = next;
      }
    });

    const targetA = root.querySelector(`[${PANE_REORDER_ID_ATTR}="a"]`) as HTMLElement;
    const centerA = centerOf(targetA);
    applyPaneReorderAtPoint(drag, centerA.x, centerA.y, reorder, root, order);

    expect(reorder).toHaveBeenCalledWith('c', 'a', false);
    expect(order).toEqual(['c', 'a', 'b']);
  });

  it('allows swapping back over the same target with a different insert side', () => {
    const root = mountReorderFixture(SIDEBAR_RADIO_ID_ATTR, ['a', 'b']);
    let order = ['a', 'b'];

    const drag: RadioBoardPaneReorderDrag = {
      kind: 'pane-reorder',
      cardId: 'b',
      targetAttribute: SIDEBAR_RADIO_ID_ATTR,
    };

    const reorder = vi.fn((draggedId: string, targetId: string, placeAfter: boolean) => {
      const next = reorderCardIds(order, draggedId, targetId, placeAfter);
      if (next) {
        order = next;
      }
    });

    const rowA = root.querySelector(`[${SIDEBAR_RADIO_ID_ATTR}="a"]`) as HTMLElement;
    const centerA = centerOf(rowA);

    applyPaneReorderAtPoint(drag, centerA.x, centerA.y, reorder, root, order);
    expect(order).toEqual(['b', 'a']);

    applyPaneReorderAtPoint(drag, centerA.x, centerA.y, reorder, root, order);
    expect(reorder).toHaveBeenCalledTimes(2);
    expect(reorder).toHaveBeenLastCalledWith('b', 'a', true);
    expect(order).toEqual(['a', 'b']);
  });
});
