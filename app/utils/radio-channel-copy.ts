import type { RadioChannel, RadioProgrammedChannel } from '@springfield/ham-radio-api';

/** Portable name, frequencies, and tones from a programmed memory slot. */
export function portableChannelFromProgrammed(
  programmed: RadioProgrammedChannel | undefined,
): RadioChannel | undefined {
  if (!programmed || typeof programmed.radioChannel === 'string') {
    return undefined;
  }

  return {
    name: programmed.radioChannel.name,
    transmitFrequency: programmed.radioChannel.transmitFrequency,
    receiveFrequency: programmed.radioChannel.receiveFrequency,
    transmitTone: programmed.radioChannel.transmitTone,
    receiveTone: programmed.radioChannel.receiveTone,
  };
}

export function portableChannelsFromMemory(
  channels: readonly RadioProgrammedChannel[],
  channelNumbers: readonly number[],
): RadioChannel[] {
  return channelNumbers.flatMap((channelNumber) => {
    const portable = portableChannelFromProgrammed(
      channels.find((channel) => channel.channelNumber === channelNumber),
    );
    return portable ? [portable] : [];
  });
}

/** Open radio cards that can receive a copy, excluding the source card. */
export function copyTargetsExcludingCard<T extends { id: string }>(
  targets: readonly T[],
  sourceCardId: string | undefined,
): T[] {
  if (!sourceCardId) {
    return [...targets];
  }

  return targets.filter((target) => target.id !== sourceCardId);
}
