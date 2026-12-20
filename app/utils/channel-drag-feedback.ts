import type { RadioMemoryMap } from '@springfield/ham-radio-api';
import { channelCapacity, channelSlotsAfterLastOccupied } from '~/utils/channel-edit';
import type { RadioProgrammedChannel } from '@springfield/ham-radio-api';
import { isRegularChannelIndex } from '~/utils/channel-specials';
import {
  channelDropUnavailableLabel,
  channelDropUnavailableReason,
  planCrossPaneDropAssignment,
  type ChannelDragMode,
  type ChannelDropInsert,
  type ChannelDropTargetContext,
  type ChannelDropUnavailableReason,
} from '~/utils/channel-drag';

export type ChannelDropFeedbackKind = 'none' | 'unavailable' | 'insert-line' | 'append-box';

export interface ChannelDropPaneFeedback {
  kind: ChannelDropFeedbackKind;
  mode: ChannelDragMode;
  headerPill?: string;
  scrimText?: string;
  insertTag?: string;
  insertAtChannel?: number;
  appendLabel?: string;
  appendSlots?: number[];
  unavailableReason?: ChannelDropUnavailableReason;
}

export function channelDropHeaderPillText(mode: ChannelDragMode, channelCount: number): string {
  const verb = mode === 'move' ? 'move' : 'copy';
  const noun = channelCount === 1 ? '1 channel' : `${channelCount} channels`;
  return `Drop to ${verb} ${noun}`;
}

export function channelInsertShiftTag(insertAtChannel: number): string {
  return `Insert at Ch ${insertAtChannel} · shifts Ch ${insertAtChannel}+`;
}

export function appendSlotsForCount(
  occupied: readonly number[],
  memoryMap: RadioMemoryMap | undefined,
  count: number,
): number[] {
  const capacity = channelCapacity(memoryMap);
  const free = channelSlotsAfterLastOccupied(occupied, capacity).filter((slot) =>
    isRegularChannelIndex(memoryMap, slot),
  );

  return free.slice(0, count);
}

export function channelAppendBoxLabel(channelCount: number, slots: readonly number[]): string {
  if (slots.length === 0) {
    return channelCount === 1 ? '+ Append 1 channel' : `+ Append ${channelCount} channels`;
  }

  const first = slots[0]!;
  const last = slots[slots.length - 1]!;
  const range = first === last ? `Ch ${first}` : `Ch ${first}–${last}`;
  const noun = channelCount === 1 ? '1 channel' : `${channelCount} channels`;

  return `+ Append ${noun} at ${range}`;
}

export function channelDropScrimReason(reason: ChannelDropUnavailableReason): string {
  switch (reason) {
    case 'no-memory':
      return 'no memory loaded';
    case 'busy':
      return 'radio busy';
    case 'wrong-tab':
      return 'switch to Channels tab';
    case 'no-slots':
      return 'no free slots';
    case 'special-row':
      return 'invalid drop target';
    case 'same-invalid':
      return 'cannot drop here';
    default:
      return 'cannot drop here';
  }
}

export function channelDropScrimPill(reason: ChannelDropUnavailableReason): string {
  return `⊘ Can't drop — ${channelDropScrimReason(reason)}`;
}

export function evaluateChannelDropPaneFeedback(
  context: ChannelDropTargetContext,
  options: {
    channelFilterActive: boolean;
    targetOccupiedSlots: readonly number[];
    targetChannels: readonly RadioProgrammedChannel[];
    memoryMap: RadioMemoryMap | undefined;
    refusedInsert?: string;
  },
): ChannelDropPaneFeedback {
  const unavailable = channelDropUnavailableReason(context);

  if (unavailable) {
    return {
      kind: 'unavailable',
      mode: context.mode,
      unavailableReason: unavailable,
      scrimText: channelDropScrimPill(unavailable),
    };
  }

  if (options.refusedInsert) {
    return {
      kind: 'unavailable',
      mode: context.mode,
      unavailableReason: 'no-slots',
      scrimText: `⊘ Can't drop — ${options.refusedInsert}`,
    };
  }

  const headerPill = channelDropHeaderPillText(context.mode, context.channelCount);
  const forceAppend = options.channelFilterActive || context.insert.kind === 'append';

  if (forceAppend) {
    const slots = appendSlotsForCount(
      options.targetOccupiedSlots,
      options.memoryMap,
      context.channelCount,
    );

    return {
      kind: 'append-box',
      mode: context.mode,
      headerPill,
      appendSlots: slots,
      appendLabel: channelAppendBoxLabel(context.channelCount, slots),
    };
  }

  const insertAt = context.insert.kind === 'before-row' ? context.insert.channelNumber : undefined;

  if (insertAt === undefined) {
    const slots = appendSlotsForCount(
      options.targetOccupiedSlots,
      options.memoryMap,
      context.channelCount,
    );

    return {
      kind: 'append-box',
      mode: context.mode,
      headerPill,
      appendSlots: slots,
      appendLabel: channelAppendBoxLabel(context.channelCount, slots),
    };
  }

  const planned = planCrossPaneDropAssignment(
    options.targetChannels,
    options.memoryMap,
    context.channelCount,
    { kind: 'before-row', channelNumber: insertAt },
  );

  if (planned.refused) {
    return {
      kind: 'unavailable',
      mode: context.mode,
      unavailableReason: 'no-slots',
      scrimText: `⊘ Can't drop — ${planned.refused}`,
    };
  }

  return {
    kind: 'insert-line',
    mode: context.mode,
    headerPill,
    insertAtChannel: insertAt,
    insertTag: channelInsertShiftTag(insertAt),
  };
}

export function buildChannelDropTargetContext(
  partial: Omit<ChannelDropTargetContext, 'insert'> & { insert: ChannelDropInsert },
): ChannelDropTargetContext {
  return partial;
}

export function unavailableLabelForTests(reason: ChannelDropUnavailableReason): string {
  return channelDropUnavailableLabel(reason);
}
