import type { SerialPortHardware } from '~/utils/serial-port-info';
import { isUnixVirtualSerialCanonical } from '~/utils/serial-path-classify';
import { usbSerialChipset } from '~/utils/usb-serial-chipset';
import {
  findSerialPortAlias,
  isCommonSystemSerialPort,
  isExcludedCustomSerialPort,
  isMacDialInSerialPort,
  serialPortMatchKey,
  serialPortSelectItems,
  type SerialPortAlias,
} from '~/utils/serial-port-list';
import type { SerialPortSettings } from '~/utils/serial-port-settings';

export const SERIAL_PORT_FINDER_POLL_MS = 500;
export const SERIAL_PORT_FINDER_SETTLE_MS = 1500;
export const SERIAL_PORT_FINDER_TROUBLESHOOT_HINT_MS = 20_000;

export function serialPortFinderShouldShowTroubleshootHint(
  detectStartedAtMs: number,
  nowMs: number,
): boolean {
  return detectStartedAtMs > 0 && nowMs - detectStartedAtMs >= SERIAL_PORT_FINDER_TROUBLESHOOT_HINT_MS;
}

export type SerialPortFinderSelectSettings = Pick<
  SerialPortSettings,
  'filterCommonPorts' | 'excludedPortNames' | 'portAliases'
>;

export interface SerialPortFinderScanOptions {
  settings: SerialPortFinderSelectSettings;
  hardwareByPath?: Readonly<Record<string, SerialPortHardware>>;
  /** Active sniffer vendor path to omit from detection. */
  snifferVirtualPath?: string;
}

function isSnifferVirtualFinderPath(path: string, snifferVirtualPath?: string): boolean {
  const trimmed = path.trim();

  if (trimmed.length === 0) {
    return false;
  }

  if (isUnixVirtualSerialCanonical(trimmed)) {
    return true;
  }

  const vendor = snifferVirtualPath?.trim();

  return Boolean(vendor && vendor.length > 0 && serialPortMatchKey(vendor) === serialPortMatchKey(trimmed));
}

/**
 * Paths considered for unplug/plug differencing (before user preference filters).
 */
export function serialPortFinderPhysicalPaths(
  paths: readonly string[],
  options?: Pick<SerialPortFinderScanOptions, 'snifferVirtualPath'>,
): string[] {
  return paths.filter(
    (path) => !isMacDialInSerialPort(path) && !isSnifferVirtualFinderPath(path, options?.snifferVirtualPath),
  );
}

/**
 * Keys for all physical candidate ports at baseline time (including preference-hidden).
 */
export function serialPortFinderBaselineKeys(
  paths: readonly string[],
  options: SerialPortFinderScanOptions,
): Set<string> {
  const physical = serialPortFinderPhysicalPaths(paths, options);

  return new Set(physical.map((path) => serialPortMatchKey(path)));
}

/**
 * Drop baseline keys whose device is no longer enumerated (user unplugged during step 2).
 */
export function shrinkSerialPortFinderBaseline(
  baselineKeys: ReadonlySet<string>,
  currentPaths: readonly string[],
  options?: Pick<SerialPortFinderScanOptions, 'snifferVirtualPath'>,
): Set<string> {
  const currentKeys = new Set(
    serialPortFinderPhysicalPaths(currentPaths, options).map((path) => serialPortMatchKey(path)),
  );
  const next = new Set<string>();

  for (const key of baselineKeys) {
    if (currentKeys.has(key)) {
      next.add(key);
    }
  }

  return next;
}

function serialPortWouldListWithoutPreferenceFilters(path: string): boolean {
  return !isMacDialInSerialPort(path) && !isUnixVirtualSerialCanonical(path);
}

/**
 * True when the path exists but is hidden only by serial preferences (common/system/excluded filters).
 */
export interface SerialPortHiddenByPreferencesReasons {
  excludedNames: string[];
  commonSystem: boolean;
}

/** Which preference filters hide this path (for unhide UX). */
export function serialPortHiddenReasons(
  path: string,
  settings: SerialPortFinderSelectSettings,
): SerialPortHiddenByPreferencesReasons {
  const excludedNames = (settings.excludedPortNames ?? []).filter((name) =>
    isExcludedCustomSerialPort(path, [name]),
  );

  return {
    excludedNames,
    commonSystem: settings.filterCommonPorts === true && isCommonSystemSerialPort(path),
  };
}

export function canUnhideSerialPort(path: string, settings: SerialPortFinderSelectSettings): boolean {
  const reasons = serialPortHiddenReasons(path, settings);

  return reasons.excludedNames.length > 0 && !reasons.commonSystem;
}

export function unhideSerialPortInSettings(settings: SerialPortSettings, path: string): SerialPortSettings {
  const excludedPortNames = (settings.excludedPortNames ?? []).filter(
    (name) => !isExcludedCustomSerialPort(path, [name]),
  );

  return {
    ...settings,
    excludedPortNames,
  };
}

export function mergeSerialPortFinderPorts(prev: readonly string[], next: readonly string[]): string[] {
  const seen = new Set(prev.map((path) => serialPortMatchKey(path)));
  const merged = [...prev];

  for (const path of next) {
    const key = serialPortMatchKey(path);

    if (key.length === 0 || seen.has(key)) {
      continue;
    }

    seen.add(key);
    merged.push(path);
  }

  return merged;
}

export function isSerialPortHiddenByPreferences(
  path: string,
  settings: SerialPortFinderSelectSettings,
): boolean {
  if (!serialPortWouldListWithoutPreferenceFilters(path)) {
    return false;
  }

  const withPrefs = serialPortSelectItems([path], {
    ...settings,
    hardwareByPath: {},
  });

  if (withPrefs.length > 0) {
    return false;
  }

  const relaxed = serialPortSelectItems([path], {
    filterCommonPorts: false,
    excludedPortNames: [],
    portAliases: settings.portAliases,
    hardwareByPath: {},
  });

  return relaxed.length > 0;
}

export interface SerialPortFinderDiffInput {
  baselineKeys: ReadonlySet<string>;
  currentPaths: readonly string[];
  options: SerialPortFinderScanOptions;
}

export interface SerialPortFinderDiffResult {
  baselineKeys: Set<string>;
  visibleNewPorts: string[];
  hiddenNewPorts: string[];
}

export function diffSerialPortFinderPorts(input: SerialPortFinderDiffInput): SerialPortFinderDiffResult {
  const baselineKeys = shrinkSerialPortFinderBaseline(
    input.baselineKeys,
    input.currentPaths,
    input.options,
  );
  const physical = serialPortFinderPhysicalPaths(input.currentPaths, input.options);
  const visibleListed = serialPortSelectItems(physical, {
    ...input.options.settings,
    hardwareByPath: input.options.hardwareByPath ?? {},
  });

  const visibleNewPorts: string[] = [];

  for (const item of visibleListed) {
    const key = serialPortMatchKey(item.value);

    if (!baselineKeys.has(key)) {
      visibleNewPorts.push(item.value);
    }
  }

  const visibleNewKeys = new Set(visibleNewPorts.map((path) => serialPortMatchKey(path)));
  const hiddenNewPorts: string[] = [];

  for (const path of physical) {
    const key = serialPortMatchKey(path);

    if (baselineKeys.has(key) || visibleNewKeys.has(key)) {
      continue;
    }

    if (isSerialPortHiddenByPreferences(path, input.options.settings)) {
      hiddenNewPorts.push(path);
    }
  }

  return {
    baselineKeys,
    visibleNewPorts,
    hiddenNewPorts,
  };
}

export function upsertSerialPortAlias(
  aliases: readonly SerialPortAlias[],
  systemPath: string,
  name: string,
): SerialPortAlias[] {
  const key = serialPortMatchKey(systemPath);
  const trimmed = name.trim();
  const without = aliases.filter((alias) => serialPortMatchKey(alias.systemName) !== key);

  if (trimmed.length === 0) {
    return without;
  }

  return [...without, { systemName: systemPath, name: trimmed }];
}

export function mergeSerialPortAliasIntoSettings(
  settings: SerialPortSettings,
  systemPath: string,
  name: string,
): SerialPortSettings {
  return {
    ...settings,
    portAliases: upsertSerialPortAlias(settings.portAliases, systemPath, name),
  };
}

export function serialPortFinderDisplayMeta(
  path: string,
  options: SerialPortFinderScanOptions,
): { path: string; chipsetLabel?: string; alias?: string } {
  const alias = findSerialPortAlias(path, options.settings.portAliases ?? []);
  const hardware = options.hardwareByPath?.[path];

  return {
    path,
    chipsetLabel: usbSerialChipset(hardware)?.label,
    alias: alias?.name?.trim() || undefined,
  };
}