import type { RadioChannel, RadioProgrammedChannel } from '@springfield/ham-radio-api';
import type { RadioMemoryMap } from '@springfield/ham-radio-api';
import {
  planCrossPaneDropAssignment,
  type ChannelDropInsert,
  type ChannelDropTargetContext,
  channelDropUnavailableLabel,
  channelDropUnavailableReason,
} from '~/utils/channel-drag';
import { programLibraryChannelsIntoSlots } from '~/utils/channel-edit';
import {
  addToRadioRowsWithoutErrors,
  addToRadioValidationRows,
  partitionChannelFindings,
  type ChannelValidationLicense,
  type ChannelValidationRadio,
} from '~/utils/channel-validation';

export interface CrossPaneDropPlan {
  refused?: string;
  targetSlots: number[];
  channelsAfterShift: RadioProgrammedChannel[];
  programmed: RadioProgrammedChannel[];
  validationRows: ReturnType<typeof addToRadioValidationRows>;
  needsFitDialog: boolean;
}

export function buildCrossPaneDropPlan(
  portableChannels: RadioChannel[],
  targetChannels: readonly RadioProgrammedChannel[],
  targetRadio: ChannelValidationRadio,
  license: ChannelValidationLicense,
  insert: ChannelDropInsert,
  context: ChannelDropTargetContext,
): CrossPaneDropPlan | { unavailable: string } {
  const unavailable = channelDropUnavailableReason(context);

  if (unavailable) {
    return { unavailable: channelDropUnavailableLabel(unavailable) };
  }

  const assignment = planCrossPaneDropAssignment(
    targetChannels,
    targetRadio.memoryMap,
    portableChannels.length,
    insert,
  );

  if (assignment.refused) {
    return { unavailable: assignment.refused };
  }

  const { programmed } = programLibraryChannelsIntoSlots(
    portableChannels,
    assignment.targetSlots,
    targetRadio.memoryMap,
  );
  const validationRows = addToRadioValidationRows(
    portableChannels,
    assignment.targetSlots,
    targetRadio,
    license,
  );
  const needsFitDialog = validationRows.some((row) => row.findings.length > 0);

  return {
    targetSlots: assignment.targetSlots,
    channelsAfterShift: assignment.channelsAfterShift,
    programmed,
    validationRows,
    needsFitDialog,
  };
}

export function acceptedProgrammedFromPlan(
  plan: CrossPaneDropPlan,
  memoryMap: RadioMemoryMap | undefined,
  mode: 'all' | 'valid-only',
): RadioProgrammedChannel[] {
  if (!plan.needsFitDialog) {
    return plan.programmed;
  }

  const accepted = mode === 'all' ? plan.validationRows : addToRadioRowsWithoutErrors(plan.validationRows);
  const { programmed } = programLibraryChannelsIntoSlots(
    accepted.map((row) => row.channel),
    accepted.map((row) => row.slotNumber),
    memoryMap,
  );

  return programmed;
}

export function sourceNumbersForCommittedValidation(
  sourceNumbers: readonly number[],
  validationRows: ReturnType<typeof addToRadioValidationRows>,
  fitMode: 'all' | 'valid-only',
): number[] {
  const removed: number[] = [];

  validationRows.forEach((row, index) => {
    const include =
      fitMode === 'all' || partitionChannelFindings(row.findings).errors.length === 0;
    const sourceNumber = sourceNumbers[index];

    if (include && sourceNumber !== undefined) {
      removed.push(sourceNumber);
    }
  });

  return removed;
}
