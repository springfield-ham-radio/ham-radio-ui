import type { PacketMonitorRow } from '~/utils/packet-monitor';
import { packetHexDumpOffset } from '~/utils/packet-hex-dump';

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

export function packetFrameBadgeTone(row: PacketMonitorRow): string {
  const control = row.control.toUpperCase();

  if (control === 'UI' || control === 'I' || control.startsWith('I')) {
    return 'primary';
  }

  if (row.group === 'S' || control === 'RR' || control === 'UA' || control.startsWith('R')) {
    return 'success';
  }

  if (control === 'SABM' || control === 'DISC') {
    return 'teal';
  }

  if (control === 'DM' || control === 'FRMR') {
    return 'warning';
  }

  if (row.group === 'U') {
    return 'violet';
  }

  return 'primary';
}

/** `FROM → TO` for the frame inspector header; time and size render beside it. */
export function packetFrameSummary(row: PacketMonitorRow): string {
  return `${row.source} → ${row.destination}`;
}

export function packetFrameTypeLabel(control: string): string {
  return `${packetFramePillLabel(control)}-Frame`;
}

export function packetHexDumpRangeLabel(byteLength: number): string {
  if (byteLength <= 0) {
    return 'No bytes';
  }

  const end = Math.max(0, byteLength - 1);

  return `Offset 0x${packetHexDumpOffset(0)} – 0x${packetHexDumpOffset(end)}`;
}

export function packetMonitorChipMatches(row: PacketMonitorRow, chip: PacketMonitorChipFilter): boolean {
  if (chip === 'all') {
    return true;
  }

  if (chip === 'UI') {
    return row.control === 'UI';
  }

  return row.group === chip;
}
