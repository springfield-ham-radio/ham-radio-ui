import type { SavedChannel } from '~/utils/saved-channels-db';
import { formatFrequencyMHz } from '~/utils/channel-edit';
import { formatSavedTone } from '~/utils/saved-channels-db';

export function formatDuplicateGroupSignature(channel: SavedChannel, matchCount: number): string {
  const rx = formatFrequencyMHz(channel.receiveFrequency);
  const tx = formatFrequencyMHz(channel.transmitFrequency);
  const tone = formatSavedTone(channel.transmitTone);
  const tonePart =
    tone && tone !== '—'
      ? tone.toUpperCase().startsWith('DCS')
        ? tone
        : `PL ${tone}`
      : undefined;
  const matches = matchCount === 1 ? '1 match' : `${matchCount} matches`;
  const frequencyPart = `${rx} / ${tx} MHz`;

  return tonePart ? `${frequencyPart} · ${tonePart} · ${matches}` : `${frequencyPart} · ${matches}`;
}