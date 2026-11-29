import type { RadioChannel, RadioMemoryMap, RadioProgram } from '@springfield/ham-radio-api';
import {
  applyChannelPatch,
  channelNameMaxLength,
  programLibraryChannelsIntoSlots,
} from '~/utils/channel-edit';
import {
  cloneRadioProgram,
  createRadioMemoryHistory,
  recordRadioMemoryEdit,
  type RadioMemoryHistory,
} from '~/utils/radio-memory-history';

/** First memory slot used for the landing hero “unsaved edit” screenshot. */
export const LANDING_HERO_CHANNEL_NUMBER = 0;

export const LANDING_HERO_EDITED_NAME = 'W5KA146';

const VHF_MHZ_MIN = 144;
const VHF_MHZ_MAX = 148;
const UHF_MHZ_MIN = 420;
const UHF_MHZ_MAX = 450;

function receiveMhz(channel: { receiveFrequency: number }): number {
  return channel.receiveFrequency / 1_000_000;
}

function isLandingVhfChannel(channel: { receiveFrequency: number }): boolean {
  const mhz = receiveMhz(channel);

  return mhz >= VHF_MHZ_MIN && mhz <= VHF_MHZ_MAX;
}

function isLandingUhfChannel(channel: { receiveFrequency: number }): boolean {
  const mhz = receiveMhz(channel);

  return mhz >= UHF_MHZ_MIN && mhz <= UHF_MHZ_MAX;
}

/**
 * Interleave 2 m and 70 cm Austin library rows for UV-5R-class stand-ins (2m + 70cm only).
 */
export function interleaveLandingBandChannelSources(
  sources: Array<Partial<RadioChannel>>,
): Array<Partial<RadioChannel>> {
  const vhf = sources.filter((channel) => channel.receiveFrequency !== undefined && isLandingVhfChannel(channel));
  const uhf = sources.filter((channel) => channel.receiveFrequency !== undefined && isLandingUhfChannel(channel));
  const merged: Array<Partial<RadioChannel>> = [];
  const max = Math.max(vhf.length, uhf.length);

  for (let index = 0; index < max && merged.length < 22; index += 1) {
    const vhfRow = vhf[index];

    if (vhfRow && merged.length < 22) {
      merged.push(vhfRow);
    }

    const uhfRow = uhf[index];

    if (uhfRow && merged.length < 22) {
      merged.push(uhfRow);
    }
  }

  return merged.length >= 15 ? merged : sources.slice(0, 22);
}

export function landingHeroEditedName(memoryMap: RadioMemoryMap | undefined): string {
  const max = channelNameMaxLength(memoryMap) ?? LANDING_HERO_EDITED_NAME.length;
  return LANDING_HERO_EDITED_NAME.slice(0, max);
}

export function applyLandingHeroChannelEdit(
  program: RadioProgram,
  memoryMap: RadioMemoryMap | undefined,
): {
  baseline: RadioProgram;
  edited: RadioProgram;
  history: RadioMemoryHistory;
  channelNumber: number;
} {
  const channelNumber = LANDING_HERO_CHANNEL_NUMBER;
  const programmed = program.channels.find((channel) => channel.channelNumber === channelNumber);

  if (!programmed) {
    throw new Error('Landing hero fixture requires channel 0');
  }

  const baseline = cloneRadioProgram(program);
  const editedChannel = applyChannelPatch(
    programmed,
    { name: landingHeroEditedName(memoryMap) },
    { nameMaxLength: channelNameMaxLength(memoryMap) },
  );
  const edited: RadioProgram = {
    ...program,
    channels: program.channels.map((channel) =>
      channel.channelNumber === channelNumber ? editedChannel : channel,
    ),
  };

  let history = createRadioMemoryHistory(baseline);
  history = recordRadioMemoryEdit(history, edited);

  return { baseline, edited, history, channelNumber };
}

export function programLandingRadioMemory(
  program: RadioProgram,
  sources: Array<Partial<RadioChannel>>,
  memoryMap: RadioMemoryMap | undefined,
): RadioProgram {
  const interleaved = interleaveLandingBandChannelSources(sources);
  const slots = interleaved.map((_channel, index) => index);
  const assignment = programLibraryChannelsIntoSlots(interleaved, slots, memoryMap);

  return {
    ...program,
    channels: assignment.programmed,
  };
}

export function landingBandMixHasVhfAndUhf(sources: Array<Partial<RadioChannel>>): boolean {
  const picked = interleaveLandingBandChannelSources(sources);

  return picked.some((row) => row.receiveFrequency !== undefined && isLandingVhfChannel(row)) &&
    picked.some((row) => row.receiveFrequency !== undefined && isLandingUhfChannel(row));
}