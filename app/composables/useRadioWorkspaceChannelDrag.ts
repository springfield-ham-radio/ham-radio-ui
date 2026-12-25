import type { RadioChannel, RadioProgrammedChannel } from '@springfield/ham-radio-api';
import type { DropdownMenuItem } from '@nuxt/ui';
import type { PrivilegeAssessment } from '~/utils/license-people';
import { useChannelDrag, type ChannelDragState } from '~/composables/useChannelDrag';
import type { RadioAddTarget } from '~/composables/useRadio';
import {
  acceptedProgrammedFromPlan,
  buildCrossPaneDropPlan,
  sourceNumbersForCommittedValidation,
  type CrossPaneDropPlan,
} from '~/utils/channel-cross-pane-drop';
import {
  CHANNEL_DROP_PANE_ATTR,
  channelDropInsertForTarget,
  channelDropUnavailableLabel,
  type ChannelDragMode,
  type ChannelDropInsert,
} from '~/utils/channel-drag';
import { portableChannelsFromMemory } from '~/utils/radio-channel-copy';

interface WorkspaceChannelDragDeps {
  cardId: () => string | undefined;
  macUi: () => boolean;
  channelFilterActive: () => boolean;
  targetChannelFilterActive: (targetCardId: string) => boolean;
  targetChannelsTab: (targetCardId: string) => boolean;
  transferInFlightForCard: (cardId: string) => boolean;
  visibleRegularNumbers: () => number[];
  selectedChannelNumbers: () => number[];
  getTableRoot: () => HTMLElement | null;
  horizontalColumnScroll: () => boolean;
  program: () => RadioProgrammedChannel[] | undefined;
  programForCard: (cardId: string) => RadioProgrammedChannel[];
  copyTargets: () => RadioAddTarget[];
  licenseForTarget: (targetId: string) => PrivilegeAssessment;
  reorderChannels: (fromIndex: number, toIndex: number) => Promise<Map<number, number>>;
  moveChannels: (fromNumbers: number[], toNumber: number) => Promise<Map<number, number>>;
  commitProgramChannels: (
    channels: RadioProgrammedChannel[],
    sessionId?: string,
    options?: { title?: string; description?: string },
  ) => Promise<void>;
  removeChannels: (channelNumbers: number[], sessionId?: string) => Promise<void>;
  filteredLiveRows: () => Array<{ channelNumber: number; baselineOnly: boolean }>;
}

export function useRadioWorkspaceChannelDrag(deps: WorkspaceChannelDragDeps) {
  const dragFitOpen = shallowRef(false);
  const dragFitPending = shallowRef(false);
  const pendingDragCommit = shallowRef<
    | {
        mode: ChannelDragMode;
        sourceCardId: string;
        targetCardId: string;
        sourceNumbers: number[];
        plan: CrossPaneDropPlan;
      }
    | undefined
  >(undefined);

  async function applyCrossPaneCommit(
    mode: ChannelDragMode,
    sourceCardId: string,
    targetCardId: string,
    sourceNumbers: number[],
    plan: CrossPaneDropPlan,
    memoryMap: RadioAddTarget['settingsMemoryMap'],
    fitMode: 'all' | 'valid-only' = 'all',
  ): Promise<void> {
    const programmed = acceptedProgrammedFromPlan(plan, memoryMap, fitMode);

    if (programmed.length === 0) {
      return;
    }

    const merged = [...plan.channelsAfterShift, ...programmed].sort(
      (left, right) => left.channelNumber - right.channelNumber,
    );

    await deps.commitProgramChannels(merged, targetCardId, {
      title: mode === 'move' ? 'Channels moved' : 'Channels copied',
      description:
        programmed.length === 1
          ? `1 channel ${mode === 'move' ? 'moved' : 'copied'} to the target radio.`
          : `${programmed.length} channels ${mode === 'move' ? 'moved' : 'copied'} to the target radio.`,
    });

    if (mode === 'move') {
      const sourceToRemove = sourceNumbersForCommittedValidation(
        sourceNumbers,
        plan.validationRows,
        fitMode,
      );
      await deps.removeChannels(sourceToRemove, sourceCardId);
    }
  }

  function dropContext(
    state: ChannelDragState,
    target: RadioAddTarget,
    portableCount: number,
    insert: ChannelDropInsert,
  ) {
    return {
      sourceCardId: state.sourceCardId,
      targetCardId: target.id,
      mode: state.mode,
      channelCount: portableCount,
      targetReady: target.ready,
      targetOnChannelsTab: deps.targetChannelsTab(target.id),
      targetTransferBusy: deps.transferInFlightForCard(target.id),
      sourceTransferBusy: deps.transferInFlightForCard(state.sourceCardId),
      freeRegularSlotCount: target.freeSlotNumbers.length,
      insert,
    };
  }

  async function onPointerRelease(state: ChannelDragState): Promise<void> {
    if (!state.hover) {
      return;
    }

    const target = deps.copyTargets().find((candidate) => candidate.id === state.hover!.targetCardId);

    if (!target) {
      return;
    }

    const portable = portableChannelsFromMemory(deps.program() ?? [], state.channelNumbers);

    if (portable.length === 0) {
      return;
    }

    const insert = channelDropInsertForTarget(
      target.id,
      state.hover.insert,
      deps.targetChannelFilterActive,
    );

    const built = buildCrossPaneDropPlan(
      portable,
      deps.programForCard(target.id),
      {
        bands: target.bands,
        memoryMap: target.settingsMemoryMap,
        channelSchema: target.channelSchema,
      },
      deps.licenseForTarget(target.id),
      insert,
      dropContext(state, target, portable.length, insert),
    );

    if ('unavailable' in built) {
      return;
    }

    if (built.needsFitDialog) {
      pendingDragCommit.value = {
        mode: state.mode,
        sourceCardId: state.sourceCardId,
        targetCardId: target.id,
        sourceNumbers: state.channelNumbers,
        plan: built,
      };
      dragFitOpen.value = true;
      return;
    }

    await applyCrossPaneCommit(
      state.mode,
      state.sourceCardId,
      target.id,
      state.channelNumbers,
      built,
      target.settingsMemoryMap,
    );
  }

  async function onSamePaneReorder(channelNumbers: number[], insertIndex: number): Promise<void> {
    const rows = deps.filteredLiveRows();

    if (channelNumbers.length === 1) {
      const fromIndex = rows.findIndex((row) => row.channelNumber === channelNumbers[0]);

      if (fromIndex >= 0) {
        const toIndex = insertIndex > fromIndex ? insertIndex - 1 : insertIndex;
        const clamped = Math.min(Math.max(toIndex, 0), Math.max(rows.length - 1, 0));

        if (clamped !== fromIndex) {
          await deps.reorderChannels(fromIndex, clamped);
        }
      }

      return;
    }

    const targetRow = rows[Math.min(insertIndex, Math.max(rows.length - 1, 0))];

    if (targetRow) {
      await deps.moveChannels(channelNumbers, targetRow.channelNumber);
    }
  }

  const { dragState, onDragHandlePointerDown } = useChannelDrag({
    cardId: deps.cardId,
    macUi: deps.macUi,
    channelFilterActive: deps.channelFilterActive,
    visibleRegularNumbers: deps.visibleRegularNumbers,
    selectedChannelNumbers: deps.selectedChannelNumbers,
    getTableRoot: deps.getTableRoot,
    horizontalColumnScroll: deps.horizontalColumnScroll,
    onSamePaneReorder,
    onPointerRelease,
  });

  async function confirmDragFit(mode: 'all' | 'valid-only'): Promise<void> {
    const pending = pendingDragCommit.value;

    if (!pending) {
      return;
    }

    dragFitPending.value = true;

    try {
      const target = deps.copyTargets().find((candidate) => candidate.id === pending.targetCardId);
      await applyCrossPaneCommit(
        pending.mode,
        pending.sourceCardId,
        pending.targetCardId,
        pending.sourceNumbers,
        pending.plan,
        target?.settingsMemoryMap,
        mode,
      );
      pendingDragCommit.value = undefined;
      dragFitOpen.value = false;
    } finally {
      dragFitPending.value = false;
    }
  }

  function cancelDragFit(): void {
    pendingDragCommit.value = undefined;
    dragFitOpen.value = false;
  }

  async function runMenuCrossPane(
    mode: ChannelDragMode,
    targetCardId: string,
    channelNumbers: number[],
  ): Promise<void> {
    const target = deps.copyTargets().find((candidate) => candidate.id === targetCardId);

    if (!target?.ready) {
      return;
    }

    const portable = portableChannelsFromMemory(deps.program() ?? [], channelNumbers);
    const insert: ChannelDropInsert = { kind: 'append' };
    const built = buildCrossPaneDropPlan(
      portable,
      deps.programForCard(targetCardId),
      {
        bands: target.bands,
        memoryMap: target.settingsMemoryMap,
        channelSchema: target.channelSchema,
      },
      deps.licenseForTarget(targetCardId),
      insert,
      {
        sourceCardId: deps.cardId() ?? '',
        targetCardId,
        mode,
        channelCount: portable.length,
        targetReady: true,
        targetOnChannelsTab: deps.targetChannelsTab(targetCardId),
        targetTransferBusy: deps.transferInFlightForCard(targetCardId),
        sourceTransferBusy: deps.transferInFlightForCard(deps.cardId() ?? ''),
        freeRegularSlotCount: target.freeSlotNumbers.length,
        insert,
      },
    );

    if ('unavailable' in built) {
      return;
    }

    if (built.needsFitDialog) {
      pendingDragCommit.value = {
        mode,
        sourceCardId: deps.cardId() ?? '',
        targetCardId,
        sourceNumbers: channelNumbers,
        plan: built,
      };
      dragFitOpen.value = true;
      return;
    }

    await applyCrossPaneCommit(
      mode,
      deps.cardId() ?? '',
      targetCardId,
      channelNumbers,
      built,
      target.settingsMemoryMap,
    );
  }

  function crossRadioMenuItems(mode: ChannelDragMode, channelNumbers: number[]): DropdownMenuItem[][] {
    const sourceId = deps.cardId();
    const targets = deps.copyTargets().filter((target) => target.id !== sourceId && target.ready);

    if (targets.length === 0) {
      return [];
    }

    const sectionLabel = mode === 'copy' ? 'Copy to radio' : 'Move to radio';

    return [
      [
        { label: sectionLabel, type: 'label' },
        ...targets.map((target) => ({
          label: target.name,
          disabled: target.freeSlotNumbers.length < channelNumbers.length,
          onSelect: () => {
            void runMenuCrossPane(mode, target.id, channelNumbers);
          },
        })),
      ],
    ];
  }

  function rowCrossRadioMenuItems(channelNumber: number): DropdownMenuItem[][] {
    return [
      ...crossRadioMenuItems('copy', [channelNumber]),
      ...crossRadioMenuItems('move', [channelNumber]),
    ];
  }

  return {
    dragState,
    onDragHandlePointerDown,
    dragFitOpen,
    dragFitPending,
    pendingDragCommit,
    confirmDragFit,
    cancelDragFit,
    crossRadioMenuItems,
    rowCrossRadioMenuItems,
    CHANNEL_DROP_PANE_ATTR,
    channelDropUnavailableLabel,
  };
}
