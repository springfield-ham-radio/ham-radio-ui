import type { RadioModuleCatalogEntry } from '@springfield/ham-radio-registry';
import { isApiVersionCompatible } from '@springfield/ham-radio-registry';
import type { RadioCatalogRecord } from '~/utils/radio-catalog-db';
import { moduleRequiresNewerHamBench } from '~/utils/driver-module-blocked-reason';
import { APP_HAM_RADIO_API_VERSION } from '~/utils/radio-module-install';
import { compareDriverVersionsSafe, isBetaDriverRecord } from '~/utils/radio-module-semver';

export interface BuildInstalledRadioListOptions {
  showBeta: boolean;
}

export interface InstalledRadioListItem {
  record: RadioCatalogRecord;
  catalogEntry?: RadioModuleCatalogEntry;
  stableEntry?: RadioModuleCatalogEntry;
  betaEntry?: RadioModuleCatalogEntry;
  updateAvailable: boolean;
  canUpdate: boolean;
  updateBlockedReason?: string;
  canSwitchToVerified: boolean;
  switchBlockedReason?: string;
  showSwitchToBeta: boolean;
  canSwitchToBeta: boolean;
  switchToBetaBlockedReason?: string;
  showSwitchToStable: boolean;
  canSwitchToOfficial: boolean;
  switchToOfficialBlockedReason?: string;
  readOnlyDriver: boolean;
}

export interface InstalledManufacturerGroup {
  manufacturer: string;
  radios: InstalledRadioListItem[];
}

export interface AvailableRadioModelItem {
  modelId: string;
  name: string;
  entry: RadioModuleCatalogEntry;
  /** True when an official catalog install is present (not a local unverified file). */
  installedOfficially: boolean;
  installedUnverified: boolean;
  installedBeta: boolean;
  canInstall: boolean;
  installBlockedReason?: string;
  canSwitchToVerified: boolean;
  switchBlockedReason?: string;
}

export interface AvailableManufacturerGroup {
  manufacturer: string;
  radios: AvailableRadioModelItem[];
  canInstall: boolean;
  installBlockedReason?: string;
}

/**
 * Model name without a leading manufacturer, so children are not "Baofeng Baofeng UV-5R".
 */
export function radioDisplayName(manufacturer: string, name: string): string {
  const trimmedName = name.trim();
  const prefix = manufacturer.trim();

  if (prefix.length > 0 && trimmedName.toLowerCase().startsWith(prefix.toLowerCase())) {
    const withoutManufacturer = trimmedName.slice(prefix.length).trim();
    return withoutManufacturer.length > 0 ? withoutManufacturer : trimmedName;
  }

  return trimmedName;
}

/**
 * One line for a radio menu: keep the manufacturer once.
 * "Baofeng" plus "Baofeng UV-5R" is "Baofeng UV-5R".
 */
export function radioMenuLabel(manufacturer: string, name: string): string {
  const trimmedName = name.trim();
  const prefix = manufacturer.trim();

  if (prefix.length === 0) {
    return trimmedName;
  }

  if (trimmedName.toLowerCase().startsWith(prefix.toLowerCase())) {
    return trimmedName;
  }

  return `${prefix} ${trimmedName}`;
}

/**
 * Human-readable model id when only a slug is available (local zips, tests).
 */
export function formatCatalogRadioName(modelId: string, manufacturer?: string): string {
  let id = modelId.trim();

  if (manufacturer) {
    const slug = manufacturer.toLowerCase().replace(/\s+/g, '-');

    if (id.toLowerCase().startsWith(`${slug}-`)) {
      id = id.slice(slug.length + 1);
    }
  }

  const formatted = id
    .split('-')
    .map((part) => formatModelIdPart(part))
    .join('-');

  return formatted.replace(/-Plus$/i, ' Plus');
}

function formatModelIdPart(part: string): string {
  if (part.toLowerCase() === 'plus') {
    return 'Plus';
  }

  const match = part.match(/^([a-z]+)(\d+)([a-z]*)$/i);

  if (!match) {
    return part.toUpperCase();
  }

  const head = match[1]!.toUpperCase();
  const digits = match[2]!;
  const tail = match[3]!.toUpperCase();

  if (head.length >= 2) {
    return `${head}-${digits}${tail}`;
  }

  return `${head}${digits}${tail}`;
}

/**
 * Installed module version. This is `radio_models.version`, which install and
 * startup repair keep equal to the `radio-modules/<id>/<version>` directory.
 */
export function installedModuleVersion(record: Pick<RadioCatalogRecord, 'version'>): string {
  return record.version;
}

/** Driver config version stored inside the module JSON. */
export function installedDriverConfigVersion(
  record: Pick<RadioCatalogRecord, 'version' | 'config'>,
): string {
  const configVersion = record.config?.version;

  if (typeof configVersion === 'string' && configVersion.length > 0) {
    return configVersion;
  }

  return record.version;
}

/** Version label for an installed radio: the module version, then the model id. */
export function installedDriverVersionLabel(record: Pick<RadioCatalogRecord, 'version' | 'modelId'>): string {
  return `v${installedModuleVersion(record)} · ${record.modelId}`;
}

function catalogEntryForModel(
  record: RadioCatalogRecord,
  entries: RadioModuleCatalogEntry[],
): RadioModuleCatalogEntry | undefined {
  return entries.find((entry) => entry.id === record.modelId);
}

function newerCatalogEntry(
  stableEntry: RadioModuleCatalogEntry | undefined,
  betaEntry: RadioModuleCatalogEntry | undefined,
): RadioModuleCatalogEntry | undefined {
  if (!stableEntry) {
    return betaEntry;
  }

  if (!betaEntry) {
    return stableEntry;
  }

  const compare = compareDriverVersionsSafe(betaEntry.version, stableEntry.version);

  if (compare === undefined || compare > 0) {
    return betaEntry;
  }

  return stableEntry;
}

/**
 * Official catalog entry used for update checks on an installed radio.
 */
export function catalogEntryForInstalledRadio(
  record: RadioCatalogRecord,
  stable: RadioModuleCatalogEntry[],
  beta: RadioModuleCatalogEntry[] = [],
): RadioModuleCatalogEntry | undefined {
  const stableEntry = catalogEntryForModel(record, stable);
  const betaEntry = catalogEntryForModel(record, beta);

  if (!isBetaDriverRecord(record)) {
    return stableEntry;
  }

  return newerCatalogEntry(stableEntry, betaEntry);
}

function moduleCompatible(entry: RadioModuleCatalogEntry): boolean {
  return isApiVersionCompatible(APP_HAM_RADIO_API_VERSION, entry.minApiVersion);
}

/** Local JSON or non-beta zip install marked Unverified in the UI. */
export function isUnverifiedDriverRecord(record: RadioCatalogRecord): boolean {
  return record.source === 'user' && !isBetaDriverRecord(record);
}

/** Official or bundled driver install. */
export function isVerifiedDriverRecord(record: RadioCatalogRecord): boolean {
  return record.source === 'installed' || record.source === 'bundled';
}

export function installedRadiosEligibleForVerifiedSwitch(
  items: InstalledRadioListItem[],
): InstalledRadioListItem[] {
  return items.filter((item) => item.canSwitchToVerified && item.catalogEntry);
}

/**
 * Installed radios with catalog update state.
 */
export function buildInstalledRadioListItems(
  records: RadioCatalogRecord[],
  stable: RadioModuleCatalogEntry[],
  beta: RadioModuleCatalogEntry[] = [],
  options: BuildInstalledRadioListOptions = { showBeta: false },
): InstalledRadioListItem[] {
  return records.map((record) => {
    const stableEntry = catalogEntryForModel(record, stable);
    const betaEntry = catalogEntryForModel(record, beta);
    const catalogEntry = catalogEntryForInstalledRadio(record, stable, beta);
    const installedVersion = installedModuleVersion(record);
    const betaRow = isBetaDriverRecord(record);

    let newer = false;

    if (catalogEntry && (isVerifiedDriverRecord(record) || betaRow)) {
      const compare = compareDriverVersionsSafe(catalogEntry.version, installedVersion);
      newer = compare !== undefined && compare > 0;
    }

    const updateCompatible = catalogEntry ? moduleCompatible(catalogEntry) : true;

    const canSwitchToVerified = isUnverifiedDriverRecord(record) && stableEntry !== undefined && moduleCompatible(stableEntry);

    const betaAboveInstalled =
      betaEntry !== undefined &&
      (compareDriverVersionsSafe(betaEntry.version, installedVersion) ?? -1) > 0;

    const betaSwitchOffered =
      options.showBeta &&
      isVerifiedDriverRecord(record) &&
      !betaRow &&
      betaEntry !== undefined &&
      betaAboveInstalled;

    const betaCompatible = betaEntry ? moduleCompatible(betaEntry) : false;

    const stableNotNewerThanInstalled =
      stableEntry !== undefined &&
      (compareDriverVersionsSafe(stableEntry.version, installedVersion) ?? 1) <= 0;

    const stableSwitchOffered =
      betaRow && stableEntry !== undefined && stableNotNewerThanInstalled;

    const stableCompatible = stableEntry ? moduleCompatible(stableEntry) : false;

    return {
      record,
      ...(catalogEntry ? { catalogEntry } : {}),
      ...(stableEntry ? { stableEntry } : {}),
      ...(betaEntry ? { betaEntry } : {}),
      updateAvailable: newer,
      canUpdate: newer && updateCompatible,
      ...(newer && !updateCompatible && catalogEntry
        ? { updateBlockedReason: moduleRequiresNewerHamBench(catalogEntry.minApiVersion) }
        : {}),
      canSwitchToVerified,
      ...(isUnverifiedDriverRecord(record) && stableEntry && !moduleCompatible(stableEntry)
        ? { switchBlockedReason: moduleRequiresNewerHamBench(stableEntry.minApiVersion) }
        : {}),
      showSwitchToBeta: betaSwitchOffered,
      canSwitchToBeta: betaSwitchOffered && betaCompatible,
      ...(betaSwitchOffered && betaEntry && !betaCompatible
        ? { switchToBetaBlockedReason: moduleRequiresNewerHamBench(betaEntry.minApiVersion) }
        : {}),
      showSwitchToStable: stableSwitchOffered,
      canSwitchToOfficial: stableSwitchOffered && stableCompatible,
      ...(stableSwitchOffered && stableEntry && !stableCompatible
        ? { switchToOfficialBlockedReason: moduleRequiresNewerHamBench(stableEntry.minApiVersion) }
        : {}),
      readOnlyDriver: record.capabilities.memoryWrite === false,
    };
  });
}

/**
 * Group installed radios under their manufacturer for the preferences list.
 */
export function groupInstalledRadiosByManufacturer(
  items: InstalledRadioListItem[],
): InstalledManufacturerGroup[] {
  const groups = new Map<string, InstalledRadioListItem[]>();

  for (const item of items) {
    const radios = groups.get(item.record.manufacturer) ?? [];
    radios.push(item);
    groups.set(item.record.manufacturer, radios);
  }

  return [...groups.entries()].map(([manufacturer, radios]) => ({
    manufacturer,
    radios,
  }));
}

/**
 * Official catalog manufacturers that still have at least one radio you do not have.
 * Installed models stay visible as children so you can see what you already own.
 */
export interface CatalogRadioGroup {
  manufacturer: string;
  radios: Array<{ id: string; name: string }>;
}

/**
 * Official catalog models grouped by manufacturer, in catalog order.
 * The Radios step checks these before a saved radio exists.
 */
export function groupCatalogRadiosByManufacturer(
  entries: readonly { id: string; manufacturer: string; name: string }[],
): CatalogRadioGroup[] {
  const byManufacturer = new Map<string, Array<{ id: string; name: string }>>();
  const manufacturers: string[] = [];

  for (const entry of entries) {
    const id = entry.id.trim();

    if (!id) {
      continue;
    }

    let radios = byManufacturer.get(entry.manufacturer);

    if (!radios) {
      radios = [];
      byManufacturer.set(entry.manufacturer, radios);
      manufacturers.push(entry.manufacturer);
    }

    radios.push({ id, name: radioDisplayName(entry.manufacturer, entry.name) });
  }

  return manufacturers.map((manufacturer) => ({
    manufacturer,
    radios: byManufacturer.get(manufacturer) ?? [],
  }));
}

export function buildAvailableManufacturerGroups(
  records: RadioCatalogRecord[],
  catalog: RadioModuleCatalogEntry[],
): AvailableManufacturerGroup[] {
  const byManufacturer = new Map<string, RadioModuleCatalogEntry[]>();

  for (const entry of catalog) {
    const radios = byManufacturer.get(entry.manufacturer) ?? [];
    radios.push(entry);
    byManufacturer.set(entry.manufacturer, radios);
  }

  return [...byManufacturer.entries()]
    .map(([manufacturer, entries]) => {
      const radios = entries.map((entry) => {
        const installedRecord = records.find((record) => record.modelId === entry.id);
        const installedOfficially =
          installedRecord !== undefined && isVerifiedDriverRecord(installedRecord) && !isBetaDriverRecord(installedRecord);
        const installedBeta = installedRecord !== undefined && isBetaDriverRecord(installedRecord);
        const installedUnverified =
          installedRecord !== undefined && isUnverifiedDriverRecord(installedRecord);
        const compatible = moduleCompatible(entry);
        const canSwitchToVerified = installedUnverified && compatible;
        const canInstall = installedRecord === undefined && compatible;

        return {
          modelId: entry.id,
          name: installedRecord
            ? radioDisplayName(installedRecord.manufacturer, installedRecord.name)
            : radioDisplayName(entry.manufacturer, entry.name),
          entry,
          installedOfficially,
          installedUnverified,
          installedBeta,
          canInstall,
          canSwitchToVerified,
          ...(canInstall && !compatible
            ? { installBlockedReason: moduleRequiresNewerHamBench(entry.minApiVersion) }
            : {}),
          ...(installedUnverified && !compatible
            ? { switchBlockedReason: moduleRequiresNewerHamBench(entry.minApiVersion) }
            : {}),
        };
      });

      const hasInstallable = radios.some((radio) => radio.canInstall);

      return {
        manufacturer,
        radios,
        canInstall: hasInstallable,
        ...(radios.some(
          (radio) =>
            !radio.installedOfficially &&
            !radio.installedBeta &&
            !radio.installedUnverified &&
            !radio.canInstall &&
            !radio.canSwitchToVerified,
        )
          ? {
              installBlockedReason: moduleRequiresNewerHamBench(
                radios.find((radio) => !radio.canInstall && !radio.canSwitchToVerified)?.entry
                  .minApiVersion ?? '',
              ),
            }
          : {}),
      };
    })
    .filter((group) => group.radios.some((radio) => !radio.installedOfficially));
}

export function buildAvailableBetaGroups(
  records: RadioCatalogRecord[],
  betaEntries: RadioModuleCatalogEntry[],
): AvailableManufacturerGroup[] {
  const installedModelIds = new Set(records.map((record) => record.modelId));
  const available = betaEntries.filter((entry) => !installedModelIds.has(entry.id));

  const byManufacturer = new Map<string, RadioModuleCatalogEntry[]>();

  for (const entry of available) {
    const radios = byManufacturer.get(entry.manufacturer) ?? [];
    radios.push(entry);
    byManufacturer.set(entry.manufacturer, radios);
  }

  return [...byManufacturer.entries()].map(([manufacturer, entries]) => {
    const radios = entries.map((entry) => {
      const compatible = moduleCompatible(entry);

      return {
        modelId: entry.id,
        name: radioDisplayName(entry.manufacturer, entry.name),
        entry,
        installedOfficially: false,
        installedUnverified: false,
        installedBeta: false,
        canInstall: compatible,
        canSwitchToVerified: false,
        ...(compatible ? {} : { installBlockedReason: moduleRequiresNewerHamBench(entry.minApiVersion) }),
      };
    });

    return {
      manufacturer,
      radios,
      canInstall: radios.some((radio) => radio.canInstall),
      ...(radios.some((radio) => !radio.canInstall)
        ? {
            installBlockedReason: moduleRequiresNewerHamBench(
              radios.find((radio) => !radio.canInstall)?.entry.minApiVersion ?? '',
            ),
          }
        : {}),
    };
  });
}