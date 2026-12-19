import { RadioToneType, type Frequency, type RadioTone } from '@springfield/ham-radio-api';
import { isPredefinedChannelId } from '~/utils/predefined-channel-groups';
import type { SavedChannel } from '~/utils/saved-channels-db';

export interface DuplicateChannelGroup<T> {
  key: string;
  entries: T[];
}

export function channelDuplicateKey(channel: {
  receiveFrequency: Frequency;
  transmitFrequency: Frequency;
  receiveTone?: RadioTone;
  transmitTone?: RadioTone;
}): string {
  return [
    String(channel.receiveFrequency),
    String(channel.transmitFrequency),
    toneDuplicateKey(channel.transmitTone),
    toneDuplicateKey(channel.receiveTone),
  ].join('|');
}

function toneDuplicateKey(tone: RadioTone | undefined): string {
  if (!tone || !tone.tone) {
    return 'none';
  }

  const polarity = (tone as RadioTone & { polarity?: string }).polarity ?? 'N';

  if (tone.type === RadioToneType.DCS) {
    return `dcs:${tone.tone}:${polarity}`;
  }

  return `ctcss:${tone.tone}`;
}

export function groupDuplicateChannels<T extends { key: string }>(items: readonly T[]): DuplicateChannelGroup<T>[] {
  const buckets = new Map<string, T[]>();

  for (const item of items) {
    const group = buckets.get(item.key);

    if (group) {
      group.push(item);
      continue;
    }

    buckets.set(item.key, [item]);
  }

  return [...buckets.values()]
    .filter((entries) => entries.length > 1)
    .map((entries) => ({ key: entries[0]!.key, entries }));
}

export interface LibraryDuplicateEntry {
  key: string;
  channel: SavedChannel;
  createdAt: number;
}

export function findLibraryDuplicateGroups(channels: readonly SavedChannel[]): DuplicateChannelGroup<SavedChannel>[] {
  const entries: LibraryDuplicateEntry[] = channels.map((channel) => ({
    key: channelDuplicateKey(channel),
    channel,
    createdAt: channel.createdAt,
  }));

  const groups = groupDuplicateChannels(entries);

  return groups.map((group) => ({
    key: group.key,
    entries: [...group.entries]
      .sort((left, right) => left.createdAt - right.createdAt || String(left.channel.id).localeCompare(String(right.channel.id)))
      .map((entry) => entry.channel),
  }));
}

export function defaultLibraryDuplicateRemovalIds(group: DuplicateChannelGroup<SavedChannel>): string[] {
  if (group.entries.length < 2) {
    return [];
  }

  const [, ...duplicates] = group.entries;
  return duplicates.filter((channel) => !isPredefinedChannelId(channel.id)).map((channel) => String(channel.id));
}

export interface RadioDuplicateEntry {
  key: string;
  channelNumber: number;
  name: string;
  receiveFrequency: Frequency;
  transmitFrequency: Frequency;
  transmitTone?: RadioTone;
  receiveTone?: RadioTone;
}

export function findRadioDuplicateGroups(
  entries: readonly RadioDuplicateEntry[],
): DuplicateChannelGroup<RadioDuplicateEntry>[] {
  return groupDuplicateChannels(entries);
}

export function defaultRadioDuplicateRemovalSlots(group: DuplicateChannelGroup<RadioDuplicateEntry>): number[] {
  if (group.entries.length < 2) {
    return [];
  }

  const sorted = [...group.entries].sort((left, right) => left.channelNumber - right.channelNumber);
  const [, ...duplicates] = sorted;
  return duplicates.map((entry) => entry.channelNumber);
}
