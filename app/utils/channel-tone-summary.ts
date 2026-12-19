import { RadioToneType, type RadioChannel, type RadioTone } from '@springfield/ham-radio-api';

function formatSummaryTone(tone: RadioTone | undefined): string | undefined {
  if (!tone?.tone) {
    return undefined;
  }

  if (tone.type === RadioToneType.CTCSS) {
    return `${(tone.tone / 10).toFixed(1)} Hz`;
  }

  const code = String(Math.trunc(tone.tone)).padStart(3, '0');

  if (tone.polarity === 'R') {
    return `inverted DCS ${code}`;
  }

  return `DCS ${code}`;
}

function formatMHz(hz: number): string {
  return (hz / 1_000_000).toFixed(2);
}

function describeTransmitPart(transmitHz: number, tone: RadioTone | undefined): string {
  if (transmitHz === 0) {
    return 'Does not transmit';
  }

  const mhz = formatMHz(transmitHz);
  const formatted = formatSummaryTone(tone);

  if (!formatted) {
    return `Sends ${mhz} MHz, no tone`;
  }

  return `Sends ${mhz} MHz with ${formatted}`;
}

function describeReceivePart(receiveHz: number, tone: RadioTone | undefined): string {
  const mhz = formatMHz(receiveHz);
  const formatted = formatSummaryTone(tone);

  if (!formatted) {
    return `Listens on ${mhz} MHz, any tone`;
  }

  return `Listens on ${mhz} MHz, needs ${formatted}`;
}

export function describeChannelTones(channel: {
  receiveFrequency: number | undefined;
  transmitFrequency: number | undefined;
  receiveTone: RadioTone | undefined;
  transmitTone: RadioTone | undefined;
}): string | undefined {
  const receiveHz = channel.receiveFrequency;
  const transmitHz = channel.transmitFrequency;

  if (receiveHz === undefined || transmitHz === undefined) {
    return undefined;
  }

  return `${describeTransmitPart(transmitHz, channel.transmitTone)} · ${describeReceivePart(receiveHz, channel.receiveTone)}`;
}

export type RxToneMuteWarningVariant = 'simplex' | 'split-no-tx-tone';

export interface RxToneMuteWarning {
  variant: RxToneMuteWarningVariant;
  tone: string;
}

export function rxToneMuteWarning(channel: Pick<RadioChannel, 'receiveFrequency' | 'transmitFrequency' | 'receiveTone' | 'transmitTone'>): RxToneMuteWarning | undefined {
  const transmitHz = channel.transmitFrequency;
  const receiveHz = channel.receiveFrequency;

  if (transmitHz === 0) {
    return undefined;
  }

  const rxToneText = formatSummaryTone(channel.receiveTone);

  if (!rxToneText) {
    return undefined;
  }

  const simplex = transmitHz === receiveHz && transmitHz > 0;

  if (simplex) {
    return { variant: 'simplex', tone: rxToneText };
  }

  const txActive = Boolean(channel.transmitTone?.tone);

  if (!txActive) {
    return { variant: 'split-no-tx-tone', tone: rxToneText };
  }

  return undefined;
}

export function rxToneMuteWarningMessage(warning: RxToneMuteWarning): string {
  if (warning.variant === 'simplex') {
    return `RX tone is set on a simplex channel. You'll only hear stations that send ${warning.tone}.`;
  }

  return `RX tone is set but no TX tone is sent. You'll only hear stations that send ${warning.tone}, and a repeater that needs a tone won't open.`;
}
