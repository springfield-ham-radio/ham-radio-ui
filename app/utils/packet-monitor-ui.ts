import type { PacketMonitorRow } from '~/utils/packet-monitor';

export type PacketMonitorChipFilter = 'all' | 'UI' | 'I' | 'S' | 'U';

export const PACKET_MONITOR_CHIP_ITEMS: Array<{ label: string; value: PacketMonitorChipFilter }> = [
  { label: 'All', value: 'all' },
  { label: 'UI', value: 'UI' },
  { label: 'I', value: 'I' },
  { label: 'S', value: 'S' },
  { label: 'U', value: 'U' },
];

export function packetMonitorRowSeq(row: PacketMonitorRow): string {
  if (row.ns || row.nr) {
    return `${row.ns || '—'}/${row.nr || '—'}`;
  }

  if (row.pid) {
    return row.pid;
  }

  return '—';
}

export function packetFramePillLabel(control: string): string {
  const upper = control.toUpperCase();

  if (upper === 'UI' || upper === 'I' || upper === 'RR' || upper === 'UA' || upper === 'SABM' || upper === 'DM') {
    return upper;
  }

  if (upper.startsWith('I')) {
    return 'I';
  }

  if (upper.startsWith('S')) {
    return upper.slice(0, 3) || 'S';
  }

  if (upper.startsWith('U')) {
    return upper.slice(0, 4) || 'U';
  }

  return control;
}

export function packetRowConnectTarget(row: PacketMonitorRow): string | undefined {
  const dest = row.destination.trim().toUpperCase();

  if (!dest || dest.startsWith('APRS') || dest === 'BEACON' || dest === 'ID') {
    return undefined;
  }

  return row.destination;
}

export function packetMonitorChipMatches(row: PacketMonitorRow, chip: PacketMonitorChipFilter): boolean {
  if (chip === 'all') {
    return true;
  }

  if (chip === 'UI') {
    return row.control === 'UI' || row.group === 'U' && row.control === 'UI';
  }

  if (chip === 'I') {
    return row.group === 'I';
  }

  if (chip === 'S') {
    return row.group === 'S';
  }

  if (chip === 'U') {
    return row.group === 'U';
  }

  return true;
}