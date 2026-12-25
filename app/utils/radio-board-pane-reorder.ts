import type { RadioBoardPaneReorderDrag } from '~/utils/radio-board-pane-drag';
import { reorderPlaceAfter } from '~/utils/radio-board-reorder';

export const PANE_REORDER_ID_ATTR = 'data-pane-reorder-id';
export const SIDEBAR_RADIO_ID_ATTR = 'data-sidebar-radio-id';

export function reorderTargetIdFromPoint(
  clientX: number,
  clientY: number,
  attribute: string,
  draggedId: string,
  root: ParentNode = document,
): string | undefined {
  const fromRects = reorderTargetIdFromBoundingRects(clientX, clientY, attribute, draggedId, root);

  if (fromRects) {
    return fromRects;
  }

  const fromPoint = elementsAtPoint(clientX, clientY, root);

  for (const element of fromPoint) {
    if (!(element instanceof HTMLElement)) {
      continue;
    }

    const marker = element.closest(`[${attribute}]`);

    if (!(marker instanceof HTMLElement)) {
      continue;
    }

    const id = marker.getAttribute(attribute);

    if (id && id !== draggedId) {
      return id;
    }
  }

  return undefined;
}

function elementsAtPoint(clientX: number, clientY: number, root: ParentNode): Element[] {
  const doc = root.ownerDocument ?? document;

  if (typeof doc.elementsFromPoint === 'function') {
    return root === document
      ? doc.elementsFromPoint(clientX, clientY)
      : elementsFromPointInRoot(clientX, clientY, root);
  }

  return [];
}

function reorderMarkerRoot(root: ParentNode): HTMLElement | undefined {
  if (root instanceof HTMLElement) {
    return root;
  }

  const doc = root.ownerDocument ?? document;

  if (root === doc) {
    return doc.body ?? doc.documentElement ?? undefined;
  }

  return doc.documentElement ?? undefined;
}

function reorderTargetIdFromBoundingRects(
  clientX: number,
  clientY: number,
  attribute: string,
  draggedId: string,
  root: ParentNode,
): string | undefined {
  const host = reorderMarkerRoot(root);

  if (!host) {
    return undefined;
  }

  const markers = host.querySelectorAll<HTMLElement>(`[${attribute}]`);

  for (const marker of markers) {
    const id = marker.getAttribute(attribute);

    if (!id || id === draggedId) {
      continue;
    }

    const rect = marker.getBoundingClientRect();

    if (
      clientX >= rect.left &&
      clientX <= rect.right &&
      clientY >= rect.top &&
      clientY <= rect.bottom
    ) {
      return id;
    }
  }

  return undefined;
}

function elementsFromPointInRoot(clientX: number, clientY: number, root: ParentNode): Element[] {
  const doc = root.ownerDocument ?? document;
  const hit = doc.elementsFromPoint(clientX, clientY);
  const host = root instanceof HTMLElement ? root : undefined;

  if (!host) {
    return hit;
  }

  return hit.filter((element) => host.contains(element));
}

export function applyPaneReorderAtPoint(
  drag: RadioBoardPaneReorderDrag,
  clientX: number,
  clientY: number,
  reorder: (draggedId: string, targetId: string, placeAfter: boolean) => void,
  root?: ParentNode,
  cardOrder?: readonly string[],
): void {
  const targetId = reorderTargetIdFromPoint(clientX, clientY, drag.targetAttribute, drag.cardId, root);

  if (!targetId) {
    drag.lastHoverId = undefined;
    return;
  }

  const placeAfter =
    cardOrder === undefined
      ? true
      : reorderPlaceAfter(cardOrder, drag.cardId, targetId);

  if (placeAfter === undefined) {
    return;
  }

  const hoverKey = `${targetId}:${placeAfter ? 'after' : 'before'}`;

  if (hoverKey === drag.lastHoverId) {
    return;
  }

  drag.lastHoverId = hoverKey;
  reorder(drag.cardId, targetId, placeAfter);
}
