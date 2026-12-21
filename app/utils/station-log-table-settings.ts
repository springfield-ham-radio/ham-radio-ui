export const STATION_LOG_TABLE_STORAGE_KEY = 'ham-radio-station-log-table';

export interface StationLogTableColumnVisibility {
  radioLabel: boolean;
  antennaLabel: boolean;
}

export interface StationLogTableSettings {
  columnVisibility: StationLogTableColumnVisibility;
  showMap: boolean;
  showStats: boolean;
  sorting: { id: string; desc: boolean }[];
}

export function defaultStationLogTableSettings(): StationLogTableSettings {
  return {
    columnVisibility: { radioLabel: false, antennaLabel: false },
    showMap: true,
    showStats: false,
    sorting: [{ id: 'startedAt', desc: true }],
  };
}

function parseColumnVisibility(value: unknown): StationLogTableColumnVisibility {
  const defaults = defaultStationLogTableSettings().columnVisibility;

  if (!value || typeof value !== 'object') {
    return defaults;
  }

  const record = value as Record<string, unknown>;

  return {
    radioLabel: typeof record.radioLabel === 'boolean' ? record.radioLabel : defaults.radioLabel,
    antennaLabel: typeof record.antennaLabel === 'boolean' ? record.antennaLabel : defaults.antennaLabel,
  };
}

function parseSorting(value: unknown): { id: string; desc: boolean }[] {
  const defaults = defaultStationLogTableSettings().sorting;

  if (!Array.isArray(value)) {
    return defaults;
  }

  const parsed = value
    .filter((entry): entry is { id: string; desc: boolean } => {
      return Boolean(entry && typeof entry === 'object' && typeof (entry as { id?: unknown }).id === 'string');
    })
    .map((entry) => ({ id: entry.id, desc: Boolean(entry.desc) }));

  return parsed.length > 0 ? parsed : defaults;
}

export function parseStationLogTableSettings(raw: string | null): StationLogTableSettings {
  const defaults = defaultStationLogTableSettings();

  if (!raw) {
    return defaults;
  }

  try {
    const value = JSON.parse(raw) as Record<string, unknown>;

    return {
      columnVisibility: parseColumnVisibility(value.columnVisibility),
      showMap: typeof value.showMap === 'boolean' ? value.showMap : defaults.showMap,
      showStats: typeof value.showStats === 'boolean' ? value.showStats : defaults.showStats,
      sorting: parseSorting(value.sorting),
    };
  } catch {
    return defaults;
  }
}

export function serializeStationLogTableSettings(settings: StationLogTableSettings): string {
  return JSON.stringify(settings);
}

export function readStationLogTableSettings(): StationLogTableSettings {
  if (!import.meta.client) {
    return defaultStationLogTableSettings();
  }

  try {
    return parseStationLogTableSettings(localStorage.getItem(STATION_LOG_TABLE_STORAGE_KEY));
  } catch {
    return defaultStationLogTableSettings();
  }
}

export function writeStationLogTableSettings(settings: StationLogTableSettings): void {
  if (!import.meta.client) {
    return;
  }

  localStorage.setItem(STATION_LOG_TABLE_STORAGE_KEY, serializeStationLogTableSettings(settings));
}