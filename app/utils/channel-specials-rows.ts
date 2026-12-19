import type { RadioProgrammedChannel } from '@springfield/ham-radio-api';
import { RadioToneType, type RadioTone } from '@springfield/ham-radio-api';
import type { ChannelRow } from '~/composables/useRadio';
import { formatRadioToneDisplay } from '~/utils/tone-display';

function formatFrequency(frequency: number | undefined): string {
  if (frequency === undefined) {
    return '';
  }

  return (frequency / 1_000_000).toFixed(4);
}

function formatToneType(tone: RadioTone | undefined): string {
  if (!tone?.tone) {
    return '';
  }

  if (tone.type === RadioToneType.CTCSS) {
    return 'CTCSS';
  }

  return tone.polarity === 'R' ? '' : 'DCS';
}

export function toChannelRowFromProgrammed(programmed: RadioProgrammedChannel): ChannelRow {
  if (typeof programmed.radioChannel === 'string') {
    return {
      channelNumber: programmed.channelNumber,
      name: programmed.radioChannel,
      transmit: '',
      receive: '',
      txTone: '',
      rxTone: '',
      toneType: '',
    };
  }

  const radioChannel = programmed.radioChannel;

  return {
    channelNumber: programmed.channelNumber,
    name: radioChannel.name ?? '',
    transmit: formatFrequency(radioChannel.transmitFrequency),
    receive: formatFrequency(radioChannel.receiveFrequency),
    txTone: formatRadioToneDisplay(radioChannel.transmitTone, 'saved'),
    rxTone: formatRadioToneDisplay(radioChannel.receiveTone, 'saved'),
    toneType: formatToneType(radioChannel.transmitTone),
    transmitFrequencyHz: radioChannel.transmitFrequency,
    receiveFrequencyHz: radioChannel.receiveFrequency,
    settings: programmed.settings,
  };
}