export interface RadioMemorySearchRow {
  channelNumber: number;
  slotLabel?: string;
  /** Replaces the internal 0-based number in the haystack when the radio numbers slots differently. */
  memorySlotLabel?: string;
  zoneLabel?: string;
  name: string;
  transmit: string;
  receive: string;
  txTone: string;
  rxTone: string;
  toneType?: string;
  band: string;
  extras: Record<string, string>;
}

function searchHaystack(row: RadioMemorySearchRow): string {
  return [
    row.memorySlotLabel ?? String(row.channelNumber),
    row.slotLabel ?? '',
    row.name,
    row.zoneLabel ?? '',
    row.transmit,
    row.receive,
    row.band,
    row.txTone,
    row.rxTone,
    row.toneType ?? '',
    ...Object.values(row.extras),
  ]
    .join(' ')
    .toLowerCase();
}

/** Case-insensitive substring match against radio memory table fields. */
export function matchesRadioMemorySearch(row: RadioMemorySearchRow, query: string): boolean {
  const trimmed = query.trim().toLowerCase();

  if (!trimmed) {
    return true;
  }

  return searchHaystack(row).includes(trimmed);
}
