import type { RadioTone } from '@springfield/ham-radio-api';
import { channelDuplicateKey } from '~/utils/channel-duplicates';
import { formatSavedTone } from '~/utils/saved-channels-db';

function tonesMatchForCombined(
  transmitTone: RadioTone | undefined,
  receiveTone: RadioTone | undefined,
): boolean {
  const left = channelDuplicateKey({
    receiveFrequency: 0,
    transmitFrequency: 0,
    receiveTone,
    transmitTone,
  });
  const right = channelDuplicateKey({
    receiveFrequency: 0,
    transmitFrequency: 0,
    receiveTone: transmitTone,
    transmitTone: receiveTone,
  });

  return left === right;
}

function stripToneSuffix(label: string): string {
  return label.replace(/\s+(Hz|CTCSS|DCS|N|R)$/i, '').trim();
}

export function formatCombinedChannelTone(
  transmitTone: RadioTone | undefined,
  receiveTone: RadioTone | undefined,
): string {
  const tx = formatSavedTone(transmitTone);
  const rx = formatSavedTone(receiveTone);
  const txActive = tx.length > 0 && tx !== '—';
  const rxActive = rx.length > 0 && rx !== '—';

  if (!txActive && !rxActive) {
    return '—';
  }

  if (txActive && rxActive && tonesMatchForCombined(transmitTone, receiveTone)) {
    const base = stripToneSuffix(tx);

    return `${base} T/R`;
  }

  if (txActive && rxActive) {
    return `${tx} / ${rx}`;
  }

  return txActive ? tx : rx;
}