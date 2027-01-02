import type { RadioProgrammedChannel } from '@springfield/ham-radio-api';
import { useChannelDragState } from '~/composables/useChannelDrag';
import type { RadioAddTarget } from '~/composables/useRadio';
import {
  buildChannelDropTargetContext,
  evaluateChannelDropPaneFeedback,
  type ChannelDropPaneFeedback,
} from '~/utils/channel-drag-feedback';
import type { ChannelDropInsert } from '~/utils/channel-drag';

export interface ChannelDropPaneFeedbackOptions {
  cardId: () => string | undefined;
  channelFilterActive: () => boolean;
  targetChannelsTab: (cardId: string) => boolean;
  transferInFlightForCard: (cardId: string) => boolean;
  copyTarget: () => RadioAddTarget | undefined;
  programChannels: () => readonly RadioProgrammedChannel[];
  hasLoadedMemory: () => boolean;
}

export function useChannelDropPaneFeedback(options: ChannelDropPaneFeedbackOptions) {
  const dragState = useChannelDragState();

  const feedback = computed<ChannelDropPaneFeedback>(() => {
    const drag = dragState.value;
    const cardId = options.cardId();
    const none: ChannelDropPaneFeedback = { kind: 'none', mode: 'copy' };

    if (!drag || !cardId || !drag.crossPane || drag.sourceCardId === cardId) {
      return none;
    }

    if (drag.hover?.targetCardId !== cardId) {
      return none;
    }

    const target = options.copyTarget();

    if (!target) {
      return none;
    }

    const insert: ChannelDropInsert =
      options.channelFilterActive() ? { kind: 'append' } : drag.hover.insert;

    const context = buildChannelDropTargetContext({
      sourceCardId: drag.sourceCardId,
      targetCardId: cardId,
      mode: drag.mode,
      channelCount: drag.channelNumbers.length,
      targetReady: target.ready && options.hasLoadedMemory(),
      targetOnChannelsTab: options.targetChannelsTab(cardId),
      targetTransferBusy: options.transferInFlightForCard(cardId),
      sourceTransferBusy: options.transferInFlightForCard(drag.sourceCardId),
      freeRegularSlotCount: target.freeSlotNumbers.length,
      insert,
    });

    const occupied = options.programChannels().map((channel) => channel.channelNumber);

    return evaluateChannelDropPaneFeedback(context, {
      channelFilterActive: options.channelFilterActive(),
      targetOccupiedSlots: occupied,
      targetChannels: options.programChannels(),
      memoryMap: target.settingsMemoryMap,
    });
  });

  const showScrim = computed(
    () => feedback.value.kind === 'unavailable' && dragState.value?.hover?.targetCardId === options.cardId(),
  );

  const showValidChrome = computed(() => {
    const kind = feedback.value.kind;
    return kind === 'insert-line' || kind === 'append-box';
  });

  return {
    feedback,
    showScrim,
    showValidChrome,
  };
}
