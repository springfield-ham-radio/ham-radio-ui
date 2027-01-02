import type { RadioMemoryMap, RadioProgrammedChannel } from '@springfield/ham-radio-api';
import {
  channelCapacity,
  channelSlotsAfterLastOccupied,
  moveProgrammedChannels,
  type ChannelMoveCapacityRefusal,
} from '~/utils/channel-edit';
import { hasMemoryMapSpecialChannels, isRegularChannelIndex } from '~/utils/channel-specials';

export type ChannelDragMode = 'copy' | 'move';

export const CHANNEL_DRAG_HANDLE_CLASS = 'channel-drag-handle';
export const CHANNEL_DROP_PANE_ATTR = 'data-channel-drop-pane';
export const CHANNEL_ROW_SLOT_ATTR = 'data-channel-row-slot';
export const RADIO_CARD_ID_ATTR = 'data-radio-card-id';

export function channelDragMoveModifierPressed(macUi: boolean, event: { metaKey: boolean; shiftKey: boolean }): boolean {
  return macUi ? event.metaKey : event.shiftKey;
}

export function channelDragModeFromEvent(macUi: boolean, event: { metaKey: boolean; shiftKey: boolean }): ChannelDragMode {
  return channelDragMoveModifierPressed(macUi, event) ? 'move' : 'copy';
}

export function channelRowDraggable(baselineOnly: boolean, isSpecial: boolean): boolean {
  return !baselineOnly && !isSpecial;
}

export function channelNumbersForDrag(
  handleChannelNumber: number,
  selectedChannelNumbers: readonly number[],
  visibleRegularNumbers: readonly number[],
): number[] {
  const visible = new Set(visibleRegularNumbers);

  if (selectedChannelNumbers.includes(handleChannelNumber) && selectedChannelNumbers.length > 0) {
    return selectedChannelNumbers
      .filter((number) => visible.has(number))
      .sort((left, right) => left - right);
  }

  return visible.has(handleChannelNumber) ? [handleChannelNumber] : [];
}

export type ChannelDropInsert = { kind: 'before-row'; channelNumber: number } | { kind: 'append' };

export interface ChannelDropHover {
  targetCardId: string;
  insert: ChannelDropInsert;
  clientX: number;
  clientY: number;
}

export interface ChannelDropTargetContext {
  sourceCardId: string;
  targetCardId: string;
  mode: ChannelDragMode;
  channelCount: number;
  targetReady: boolean;
  targetOnChannelsTab: boolean;
  targetTransferBusy: boolean;
  sourceTransferBusy: boolean;
  freeRegularSlotCount: number;
  insert: ChannelDropInsert;
}

export type ChannelDropUnavailableReason =
  | 'no-memory'
  | 'busy'
  | 'wrong-tab'
  | 'no-slots'
  | 'same-invalid'
  | 'special-row';

export function channelDropUnavailableReason(context: ChannelDropTargetContext): ChannelDropUnavailableReason | undefined {
  if (context.insert.kind === 'before-row') {
    // row-level checks happen at hit-test (specials / baseline filtered)
  }

  if (!context.targetReady) {
    return 'no-memory';
  }

  if (!context.targetOnChannelsTab) {
    return 'wrong-tab';
  }

  if (context.targetTransferBusy || context.sourceTransferBusy) {
    return 'busy';
  }

  if (context.freeRegularSlotCount < context.channelCount) {
    return 'no-slots';
  }

  return undefined;
}

export function channelDropUnavailableLabel(reason: ChannelDropUnavailableReason): string {
  switch (reason) {
    case 'no-memory':
      return 'Open or read radio memory first';
    case 'busy':
      return 'Read or write in progress';
    case 'wrong-tab':
      return 'Switch to Channels tab';
    case 'no-slots':
      return 'No free regular memory slots';
    case 'same-invalid':
      return 'Cannot drop here';
    case 'special-row':
      return 'Special channels cannot receive drops';
    default:
      return 'Cannot drop here';
  }
}

export function planCrossPaneDropAssignment(
  targetChannels: readonly RadioProgrammedChannel[],
  memoryMap: RadioMemoryMap | undefined,
  incomingCount: number,
  insert: ChannelDropInsert,
): {
  refused?: string;
  targetSlots: number[];
  channelsAfterShift: RadioProgrammedChannel[];
} {
  const capacity = channelCapacity(memoryMap);
  const capacityRefusal: ChannelMoveCapacityRefusal = hasMemoryMapSpecialChannels(memoryMap)
    ? 'specials-boundary'
    : 'default';

  if (incomingCount <= 0) {
    return { targetSlots: [], channelsAfterShift: [...targetChannels] };
  }

  if (insert.kind === 'append') {
    const occupied = targetChannels.map((channel) => channel.channelNumber);
    const free = channelSlotsAfterLastOccupied(occupied, capacity).filter((slot) =>
      isRegularChannelIndex(memoryMap, slot),
    );
    const slots = free.slice(0, incomingCount);

    if (slots.length < incomingCount) {
      return {
        refused: 'No free memory slots',
        targetSlots: [],
        channelsAfterShift: [...targetChannels],
      };
    }

    return { targetSlots: slots, channelsAfterShift: [...targetChannels] };
  }

  const insertAt = insert.channelNumber;

  if (!isRegularChannelIndex(memoryMap, insertAt)) {
    return {
      refused: 'Cannot insert at this slot',
      targetSlots: [],
      channelsAfterShift: [...targetChannels],
    };
  }

  const regularAtOrAbove = targetChannels
    .filter(
      (channel) =>
        isRegularChannelIndex(memoryMap, channel.channelNumber) && channel.channelNumber >= insertAt,
    )
    .map((channel) => channel.channelNumber)
    .sort((left, right) => left - right);

  let channelsAfterShift = [...targetChannels];

  if (regularAtOrAbove.length > 0) {
    const shifted = moveProgrammedChannels(
      channelsAfterShift,
      regularAtOrAbove,
      insertAt + incomingCount,
      capacity,
      capacityRefusal,
      memoryMap,
    );

    if (shifted.refused) {
      return { refused: shifted.refused, targetSlots: [], channelsAfterShift: [...targetChannels] };
    }

    channelsAfterShift = shifted.channels;
  }

  const targetSlots: number[] = [];

  for (let index = 0; index < incomingCount; index += 1) {
    const slot = insertAt + index;

    if (slot >= capacity || !isRegularChannelIndex(memoryMap, slot)) {
      return {
        refused: 'Not enough room at this position',
        targetSlots: [],
        channelsAfterShift: [...targetChannels],
      };
    }

    if (channelsAfterShift.some((channel) => channel.channelNumber === slot)) {
      return {
        refused: 'Slot in use',
        targetSlots: [],
        channelsAfterShift: [...targetChannels],
      };
    }

    targetSlots.push(slot);
  }

  return { targetSlots, channelsAfterShift };
}

export function hitChannelDropTarget(
  clientX: number,
  clientY: number,
  root: ParentNode = document,
): { cardId?: string; insert?: ChannelDropInsert; rowSlot?: number } {
  const elements = elementsAtPoint(clientX, clientY, root);

  for (const element of elements) {
    if (!(element instanceof HTMLElement)) {
      continue;
    }

    const row = element.closest(`[${CHANNEL_ROW_SLOT_ATTR}]`);

    if (row instanceof HTMLElement) {
      const slotText = row.getAttribute(CHANNEL_ROW_SLOT_ATTR);

      if (slotText && !row.classList.contains('channel-row-baseline')) {
        const channelNumber = Number(slotText);

        if (Number.isInteger(channelNumber)) {
          const pane = row.closest(`[${CHANNEL_DROP_PANE_ATTR}]`);
          const cardId = pane instanceof HTMLElement ? pane.getAttribute(CHANNEL_DROP_PANE_ATTR) ?? undefined : undefined;
          return { cardId, insert: { kind: 'before-row', channelNumber }, rowSlot: channelNumber };
        }
      }
    }

    const pane = element.closest(`[${CHANNEL_DROP_PANE_ATTR}]`);

    if (pane instanceof HTMLElement) {
      const cardId = pane.getAttribute(CHANNEL_DROP_PANE_ATTR) ?? undefined;
      return { cardId, insert: { kind: 'append' } };
    }

    const card = element.closest(`[${RADIO_CARD_ID_ATTR}]`);

    if (card instanceof HTMLElement) {
      const cardId = card.getAttribute(RADIO_CARD_ID_ATTR) ?? undefined;

      if (cardId) {
        return { cardId, insert: { kind: 'append' } };
      }
    }
  }

  return {};
}

export function channelDropInsertForTarget(
  targetCardId: string,
  insert: ChannelDropInsert,
  targetChannelFilterActive: (cardId: string) => boolean,
): ChannelDropInsert {
  if (targetChannelFilterActive(targetCardId)) {
    return { kind: 'append' };
  }

  return insert;
}

export function syncChannelRowSlotAttributes(
  tbody: HTMLElement,
  liveChannelNumbers: readonly number[],
): void {
  const rows = [...tbody.querySelectorAll<HTMLElement>('tr.channel-row-live')];

  rows.forEach((row, index) => {
    const channelNumber = liveChannelNumbers[index];

    if (channelNumber === undefined) {
      row.removeAttribute(CHANNEL_ROW_SLOT_ATTR);
      return;
    }

    row.setAttribute(CHANNEL_ROW_SLOT_ATTR, String(channelNumber));
  });
}

export function rowInsertIndexFromPointer(
  tbody: HTMLElement,
  clientY: number,
): number | undefined {
  const rows = [...tbody.querySelectorAll<HTMLElement>('tr.channel-row-live')];

  if (rows.length === 0) {
    return 0;
  }

  for (let index = 0; index < rows.length; index += 1) {
    const rect = rows[index]!.getBoundingClientRect();
    const midpoint = rect.top + rect.height / 2;

    if (clientY < midpoint) {
      return index;
    }
  }

  return rows.length;
}

function elementsAtPoint(clientX: number, clientY: number, root: ParentNode): Element[] {
  const doc = root.ownerDocument ?? document;

  if (typeof doc.elementsFromPoint === 'function') {
    const hit = doc.elementsFromPoint(clientX, clientY);
    const host = root instanceof HTMLElement ? root : undefined;

    if (!host) {
      return hit;
    }

    return hit.filter((element) => host.contains(element));
  }

  return [];
}

export function channelDragGhostHint(macUi: boolean, mode: ChannelDragMode): string {
  if (mode === 'move') {
    return macUi ? 'Release ⌘ to copy' : 'Release Shift to copy';
  }

  return macUi ? 'Hold ⌘ to move' : 'Hold Shift to move';
}
