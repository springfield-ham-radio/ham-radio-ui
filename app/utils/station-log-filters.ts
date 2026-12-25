import type { StationLogQso } from '~/utils/station-log-db';
import { stationLogBandLabel, stationLogModeLabel, stationLogPotaRef, stationLogQrzStatus } from '~/utils/station-log-summary';
import { qslMarkerStatus } from '~/utils/station-log-map';

export type StationLogQslFilter = 'both' | 'sent' | 'received' | 'none';
export type StationLogQrzFilter = 'synced' | 'modified' | 'none';

export interface StationLogFilters {
  bands: string[];
  modes: string[];
  qsl: StationLogQslFilter[];
  qrz: StationLogQrzFilter[];
  potaOnly: boolean;
}

export const DEFAULT_STATION_LOG_FILTERS: StationLogFilters = {
  bands: [],
  modes: [],
  qsl: [],
  qrz: [],
  potaOnly: false,
};

export interface StationLogQuickFilterPill {
  id: string;
  label: string;
  count: number;
  kind: 'band' | 'mode';
  value: string;
}

function qslFilterValue(qso: StationLogQso): StationLogQslFilter {
  const status = qslMarkerStatus(qso);

  if (status === 'both') {
    return 'both';
  }

  if (status === 'sent') {
    return 'sent';
  }

  if (status === 'received') {
    return 'received';
  }

  return 'none';
}

function qrzFilterValue(qso: StationLogQso): StationLogQrzFilter {
  const status = stationLogQrzStatus(qso);

  if (status === 'Y') {
    return 'synced';
  }

  if (status === 'M') {
    return 'modified';
  }

  return 'none';
}

export function matchesStationLogFilters(qso: StationLogQso, filters: StationLogFilters): boolean {
  if (filters.potaOnly && !stationLogPotaRef(qso)) {
    return false;
  }

  if (filters.bands.length > 0) {
    const band = stationLogBandLabel(qso);

    if (!filters.bands.includes(band)) {
      return false;
    }
  }

  if (filters.modes.length > 0) {
    const mode = stationLogModeLabel(qso);

    if (!filters.modes.includes(mode)) {
      return false;
    }
  }

  if (filters.qsl.length > 0 && !filters.qsl.includes(qslFilterValue(qso))) {
    return false;
  }

  if (filters.qrz.length > 0 && !filters.qrz.includes(qrzFilterValue(qso))) {
    return false;
  }

  return true;
}

export function hasActiveStationLogFilters(filters: StationLogFilters): boolean {
  return (
    filters.potaOnly ||
    filters.bands.length > 0 ||
    filters.modes.length > 0 ||
    filters.qsl.length > 0 ||
    filters.qrz.length > 0
  );
}

export function stationLogQuickFilterPills(
  qsos: readonly StationLogQso[],
  options: { bandLimit?: number; modeLimit?: number } = {},
): StationLogQuickFilterPill[] {
  const bandLimit = options.bandLimit ?? 3;
  const modeLimit = options.modeLimit ?? 3;
  const bands = new Map<string, number>();
  const modes = new Map<string, number>();

  for (const qso of qsos) {
    const band = stationLogBandLabel(qso);

    if (band !== '—') {
      bands.set(band, (bands.get(band) ?? 0) + 1);
    }

    const mode = stationLogModeLabel(qso);

    if (mode !== '—') {
      modes.set(mode, (modes.get(mode) ?? 0) + 1);
    }
  }

  const topBands = [...bands.entries()]
    .map(([label, count]) => ({ label, count }))
    .sort((left, right) => right.count - left.count || left.label.localeCompare(right.label))
    .slice(0, bandLimit);

  const topModes = [...modes.entries()]
    .map(([label, count]) => ({ label, count }))
    .sort((left, right) => right.count - left.count || left.label.localeCompare(right.label))
    .slice(0, modeLimit);

  const pills: StationLogQuickFilterPill[] = [];

  for (const row of topBands) {
    pills.push({
      id: `band-${row.label}`,
      label: row.label,
      count: row.count,
      kind: 'band',
      value: row.label,
    });
  }

  for (const row of topModes) {
    pills.push({
      id: `mode-${row.label}`,
      label: row.label,
      count: row.count,
      kind: 'mode',
      value: row.label,
    });
  }

  return pills;
}

const BAND_CENTER_HZ: Record<string, number> = {
  '2190M': 136_000,
  '630M': 472_000,
  '160M': 1_900_000,
  '80M': 3_700_000,
  '60M': 5_350_000,
  '40M': 7_150_000,
  '30M': 10_125_000,
  '20M': 14_175_000,
  '17M': 18_118_000,
  '15M': 21_225_000,
  '12M': 24_940_000,
  '10M': 28_500_000,
  '6M': 52_000_000,
  '4M': 70_200_000,
  '2M': 146_000_000,
  '1.25M': 222_000_000,
  '70CM': 432_000_000,
  '33CM': 902_000_000,
  '23CM': 1_296_000_000,
  '13CM': 2_320_000_000,
};

export function stationLogBandSortValue(qso: Pick<StationLogQso, 'band' | 'frequencyHz'>): number {
  if (qso.frequencyHz !== undefined) {
    return qso.frequencyHz;
  }

  const band = stationLogBandLabel(qso).toUpperCase();

  return BAND_CENTER_HZ[band] ?? Number.MAX_SAFE_INTEGER;
}

export function stationLogFrequencySortValue(qso: Pick<StationLogQso, 'frequencyHz'>): number {
  return qso.frequencyHz ?? Number.MAX_SAFE_INTEGER;
}

export function stationLogPotaSortValue(qso: StationLogQso): string {
  return stationLogPotaRef(qso) ?? '\uffff';
}

export function sortStationLogDisplayRows<T extends StationLogQso>(
  rows: readonly T[],
  sorting: readonly { id: string; desc: boolean }[],
): T[] {
  const primary = sorting[0];

  if (!primary) {
    return [...rows];
  }

  const sorted = [...rows];
  const sign = primary.desc ? -1 : 1;

  sorted.sort((left, right) => {
    let compare = 0;

    switch (primary.id) {
      case 'startedAt':
        compare = left.startedAt - right.startedAt;
        break;
      case 'theirCallsign':
        compare = left.theirCallsign.localeCompare(right.theirCallsign);
        break;
      case 'bandLabel':
        compare = stationLogBandSortValue(left) - stationLogBandSortValue(right);
        break;
      case 'modeLabel':
        compare = stationLogModeLabel(left).localeCompare(stationLogModeLabel(right));
        break;
      case 'frequencyLabel':
        compare = stationLogFrequencySortValue(left) - stationLogFrequencySortValue(right);
        break;
      case 'potaLabel':
        compare = stationLogPotaSortValue(left).localeCompare(stationLogPotaSortValue(right));
        break;
      default:
        compare = 0;
    }

    if (compare === 0) {
      return right.startedAt - left.startedAt;
    }

    return compare * sign;
  });

  return sorted;
}
