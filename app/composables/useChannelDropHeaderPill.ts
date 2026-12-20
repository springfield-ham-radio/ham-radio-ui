import { useChannelDragState } from '~/composables/useChannelDrag';
import { useChannelDropPaneFeedback } from '~/composables/useChannelDropPaneFeedback';
import type { RadioAddTarget } from '~/composables/useRadio';
import type { RadioProgrammedChannel } from '@springfield/ham-radio-api';

export function useChannelDropHeaderPill(options: {
  cardId: () => string | undefined;
  workspacePane: () => boolean;
  copyTarget: () => RadioAddTarget | undefined;
  channelFilterActive: () => boolean;
  targetChannelsTab: (cardId: string) => boolean;
  transferInFlightForCard: (cardId: string) => boolean;
  programChannels: () => readonly RadioProgrammedChannel[];
  hasLoadedMemory: () => boolean;
}) {
  const dragState = useChannelDragState();
  const { feedback, showValidChrome, showScrim } = useChannelDropPaneFeedback({
    cardId: options.cardId,
    channelFilterActive: options.channelFilterActive,
    targetChannelsTab: options.targetChannelsTab,
    transferInFlightForCard: options.transferInFlightForCard,
    copyTarget: options.copyTarget,
    programChannels: options.programChannels,
    hasLoadedMemory: options.hasLoadedMemory,
  });

  const headerPill = computed(() => {
    if (!options.workspacePane()) {
      return undefined;
    }

    const drag = dragState.value;

    if (!drag?.crossPane || drag.hover?.targetCardId !== options.cardId()) {
      return undefined;
    }

    if (feedback.value.kind === 'unavailable' || feedback.value.kind === 'none') {
      return undefined;
    }

    return feedback.value.headerPill;
  });

  const headerPillMode = computed(() => feedback.value.mode);

  return {
    headerPill,
    headerPillMode,
    showValidChrome,
    showScrim,
  };
}
