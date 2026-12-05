import { HOME_STATION_ID } from '~/utils/antenna-station';
import { parseSavedRadioAprsBeacon, type SavedRadioAprsBeacon } from '~/utils/aprs-beacon';
import { canonicalAx25Call, formatAx25Call } from '~/utils/aprs-ax25';
import { NO_EQUIPMENT_VALUE } from '~/utils/radio-bands';

export const SAVED_RADIOS_STORAGE_KEY = 'ham-radio-saved-radios';

/**
 * Menu value for no linked station on a saved radio.
 * An empty string clears a select and must not be an item value.
 */
export const NO_STATION_VALUE = NO_EQUIPMENT_VALUE;

/**
 * A radio the operator owns, with the cable and speed they usually use.
 *
 * Manufacturer and model point at an installed driver. Baud is stored only when
 * that driver lists more than one programming rate.
 */
export interface SavedRadio {
  id: string;
  name: string;
  manufacturer: string;
  model: string;
  baudRate?: number;
  serialPort: string;
  createdAt: number;
  updatedAt: number;
  /** Usual transmit power in watts. Fills the station log when this radio is selected. */
  txPowerWatts?: number;
  /** Person whose license is used for channel privilege warnings. */
  privilegePersonId?: string;
  /** Grant to check. Absent when that person holds no license (FRS only). */
  privilegeLicenseId?: string;
  /**
   * Adapter on the TNC/COM jack. Independent of `serialPort`.
   * Absent until the operator chooses one under Preferences.
   */
  aprsSerialPort?: string;
  /** Baud for `aprsSerialPort`. Not the programming `baudRate`. */
  aprsBaudRate?: number;
  /** Packet terminal SSID when the operator callsign has no -ssid. */
  packetSsid?: number;
  /** Packet tab Accept incoming connections for this radio. */
  packetAcceptIncoming?: boolean;
  /**
   * APRS host **My callsign** for this radio.
   * Absent follows the operator callsign. Empty string means the field was cleared.
   */
  aprsMyCall?: string;
  /** APRS position beacon fields for the host session. */
  aprsBeacon?: SavedRadioAprsBeacon;
  /** Operating site (`RadioStation.id`). Absent until the operator links the radio to a station. */
  stationId?: string;
}

export interface SavedRadioDraft {
  name: string;
  manufacturer: string;
  model: string;
  baudRate?: number;
  serialPort: string;
  txPowerWatts?: number;
  /** Empty string clears a stored APRS port. Omit to leave it unchanged. */
  aprsSerialPort?: string;
  aprsBaudRate?: number;
  /** Empty string clears the station link. Omit on create to default to Home when it exists. */
  stationId?: string;
}

export interface CreateSavedRadioOptions {
  /** When set, draft `stationId` is validated and Home is defaulted only if Home is listed. */
  knownStationIds?: readonly string[];
}

export interface UpdateSavedRadioOptions {
  knownStationIds?: readonly string[];
}

export interface SavedRadioStore {
  radios: SavedRadio[];
}

export interface SavedRadioDraftIssues {
  name?: string;
  manufacturer?: string;
  model?: string;
  baudRate?: string;
  serialPort?: string;
  txPowerWatts?: string;
  aprsSerialPort?: string;
  aprsBaudRate?: string;
}

export function emptySavedRadioStore(): SavedRadioStore {
  return { radios: [] };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function nonEmpty(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isStoredBaudRate(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1200 && value <= 115200;
}

/** A stored transmit power: a finite number of watts above zero. */
export function parseTxPowerWatts(value: unknown): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return undefined;
  }

  return value;
}

/**
 * Watts text for a contact. Blank text is unset. Invalid text is undefined so the form can report it.
 */
export function txPowerWattsFromText(text: string): number | undefined {
  const trimmed = text.trim();

  if (!trimmed) {
    return undefined;
  }

  return parseTxPowerWatts(Number(trimmed));
}

export function txPowerWattsFieldError(text: string): string | undefined {
  const trimmed = text.trim();

  if (!trimmed) {
    return undefined;
  }

  if (txPowerWattsFromText(trimmed) === undefined) {
    return 'Enter a TX power in watts';
  }

  return undefined;
}

/** Contact field text for the watts stored on the named radio. */
export function txPowerTextForSavedRadio(name: string, radios: readonly Pick<SavedRadio, 'name' | 'txPowerWatts'>[]): string {
  const radio = radios.find((entry) => entry.name === name.trim());

  if (radio?.txPowerWatts === undefined) {
    return '';
  }

  return String(radio.txPowerWatts);
}

/**
 * Parse one saved radio, dropping blank identity fields and invalid baud rates.
 */
export function parseSavedRadio(value: unknown): SavedRadio | undefined {
  if (!isRecord(value)) {
    return undefined;
  }

  if (
    !nonEmpty(value.id) ||
    !nonEmpty(value.name) ||
    !nonEmpty(value.manufacturer) ||
    !nonEmpty(value.model) ||
    !nonEmpty(value.serialPort)
  ) {
    return undefined;
  }

  const createdAt = typeof value.createdAt === 'number' && Number.isFinite(value.createdAt) ? value.createdAt : 0;
  const updatedAt = typeof value.updatedAt === 'number' && Number.isFinite(value.updatedAt) ? value.updatedAt : createdAt;
  const radio: SavedRadio = {
    id: value.id.trim(),
    name: value.name.trim(),
    manufacturer: value.manufacturer.trim(),
    model: value.model.trim(),
    serialPort: value.serialPort.trim(),
    createdAt,
    updatedAt,
  };

  if (isStoredBaudRate(value.baudRate)) {
    radio.baudRate = value.baudRate;
  }

  if (nonEmpty(value.aprsSerialPort)) {
    radio.aprsSerialPort = value.aprsSerialPort.trim();
  }

  if (isStoredBaudRate(value.aprsBaudRate)) {
    radio.aprsBaudRate = value.aprsBaudRate;
  }

  const txPowerWatts = parseTxPowerWatts(value.txPowerWatts);

  if (txPowerWatts !== undefined) {
    radio.txPowerWatts = txPowerWatts;
  }

  if (nonEmpty(value.privilegePersonId)) {
    radio.privilegePersonId = value.privilegePersonId.trim();

    if (nonEmpty(value.privilegeLicenseId)) {
      radio.privilegeLicenseId = value.privilegeLicenseId.trim();
    }
  }

  if (typeof value.packetSsid === 'number' && Number.isInteger(value.packetSsid)) {
    radio.packetSsid = Math.min(15, Math.max(0, value.packetSsid));
  }

  if (value.packetAcceptIncoming === true) {
    radio.packetAcceptIncoming = true;
  } else if (value.packetAcceptIncoming === false) {
    radio.packetAcceptIncoming = false;
  }

  if (value.aprsMyCall === '') {
    radio.aprsMyCall = '';
  } else if (nonEmpty(value.aprsMyCall)) {
    const parsed = canonicalAx25Call(String(value.aprsMyCall));

    if (parsed) {
      radio.aprsMyCall = formatAx25Call(parsed);
    }
  }

  const aprsBeacon = parseSavedRadioAprsBeacon(value.aprsBeacon);

  if (aprsBeacon) {
    radio.aprsBeacon = aprsBeacon;
  }

  if (nonEmpty(value.stationId)) {
    radio.stationId = String(value.stationId).trim();
  }

  return radio;
}

/**
 * Parse the saved-radio list from localStorage.
 */
export function parseSavedRadioStore(raw: string | null): SavedRadioStore {
  if (!raw) {
    return emptySavedRadioStore();
  }

  try {
    const parsed: unknown = JSON.parse(raw);

    if (!isRecord(parsed) || !Array.isArray(parsed.radios)) {
      return emptySavedRadioStore();
    }

    const radios: SavedRadio[] = [];
    const seen = new Set<string>();

    for (const entry of parsed.radios) {
      const radio = parseSavedRadio(entry);

      if (!radio || seen.has(radio.id)) {
        continue;
      }

      seen.add(radio.id);
      radios.push(radio);
    }

    return { radios };
  } catch {
    return emptySavedRadioStore();
  }
}

export function serializeSavedRadioStore(store: SavedRadioStore): string {
  return JSON.stringify({
    radios: store.radios.map((radio) => {
      const stored: Record<string, unknown> = {
        id: radio.id,
        name: radio.name,
        manufacturer: radio.manufacturer,
        model: radio.model,
        serialPort: radio.serialPort,
        createdAt: radio.createdAt,
        updatedAt: radio.updatedAt,
      };

      if (radio.baudRate !== undefined) {
        stored.baudRate = radio.baudRate;
      }

      if (radio.aprsSerialPort) {
        stored.aprsSerialPort = radio.aprsSerialPort;
      }

      if (radio.aprsBaudRate !== undefined) {
        stored.aprsBaudRate = radio.aprsBaudRate;
      }

      if (radio.txPowerWatts !== undefined) {
        stored.txPowerWatts = radio.txPowerWatts;
      }

      if (radio.privilegePersonId) {
        stored.privilegePersonId = radio.privilegePersonId;

        if (radio.privilegeLicenseId) {
          stored.privilegeLicenseId = radio.privilegeLicenseId;
        }
      }

      if (radio.packetSsid !== undefined) {
        stored.packetSsid = radio.packetSsid;
      }

      if (radio.packetAcceptIncoming !== undefined) {
        stored.packetAcceptIncoming = radio.packetAcceptIncoming;
      }

      if (radio.aprsMyCall !== undefined) {
        stored.aprsMyCall = radio.aprsMyCall;
      }

      if (radio.aprsBeacon) {
        stored.aprsBeacon = radio.aprsBeacon;
      }

      if (radio.stationId) {
        stored.stationId = radio.stationId;
      }

      return stored;
    }),
  });
}

function savedRadioStorageAvailable(): boolean {
  return import.meta.client || typeof localStorage !== 'undefined';
}

export function readSavedRadioStore(): SavedRadioStore {
  if (!savedRadioStorageAvailable()) {
    return emptySavedRadioStore();
  }

  try {
    return parseSavedRadioStore(localStorage.getItem(SAVED_RADIOS_STORAGE_KEY));
  } catch {
    return emptySavedRadioStore();
  }
}

export function writeSavedRadioStore(store: SavedRadioStore): void {
  if (!savedRadioStorageAvailable()) {
    return;
  }

  localStorage.setItem(SAVED_RADIOS_STORAGE_KEY, serializeSavedRadioStore(store));
}

export function savedRadioNameKey(name: string): string {
  return name.trim().toLocaleLowerCase();
}

/** Name error for the add/edit radio form, shared by the live check and save. */
export function savedRadioNameIssue(
  name: string,
  options: { radios: readonly SavedRadio[]; ignoreId?: string },
): string | undefined {
  const trimmed = name.trim();

  if (trimmed.length === 0) {
    return 'Enter a name';
  }

  if (
    options.radios.some(
      (radio) => radio.id !== options.ignoreId && savedRadioNameKey(radio.name) === savedRadioNameKey(trimmed),
    )
  ) {
    return 'A radio already uses this name';
  }

  return undefined;
}

/**
 * Field errors for the add/edit radio form.
 *
 * `baudRates` is the driver's list. A single rate (or none) means baud is not
 * part of the form. More than one rate requires a listed choice.
 */
export function savedRadioDraftIssues(
  draft: SavedRadioDraft,
  options: {
    radios: readonly SavedRadio[];
    ignoreId?: string;
    baudRates?: readonly number[];
    /** Rates the APRS COM port accepts. Checked only when an APRS port is set. */
    aprsBaudRates?: readonly number[];
  },
): SavedRadioDraftIssues {
  const issues: SavedRadioDraftIssues = {};
  const nameIssue = savedRadioNameIssue(draft.name, options);

  if (nameIssue) {
    issues.name = nameIssue;
  }

  if (draft.manufacturer.trim().length === 0) {
    issues.manufacturer = 'Choose a manufacturer';
  }

  if (draft.model.trim().length === 0) {
    issues.model = 'Choose a model';
  }

  const listed = options.baudRates ?? [];

  if (listed.length > 1 && (draft.baudRate === undefined || !listed.includes(draft.baudRate))) {
    issues.baudRate = 'Choose a baud rate';
  }

  if (draft.serialPort.trim().length === 0) {
    issues.serialPort = 'Choose a default serial port';
  }

  const aprsPort = draft.aprsSerialPort?.trim() ?? '';
  const aprsRates = options.aprsBaudRates ?? [];

  if (aprsPort.length > 0 && aprsRates.length > 0 && (draft.aprsBaudRate === undefined || !aprsRates.includes(draft.aprsBaudRate))) {
    issues.aprsBaudRate = 'Choose an APRS baud rate';
  }

  if (draft.txPowerWatts !== undefined && parseTxPowerWatts(draft.txPowerWatts) === undefined) {
    issues.txPowerWatts = 'Enter a TX power in watts';
  }

  return issues;
}

export function savedRadioDraftHasIssues(issues: SavedRadioDraftIssues): boolean {
  return Object.values(issues).some((issue) => issue !== undefined);
}

/**
 * Select value for a stored station id. Unknown ids map to {@link NO_STATION_VALUE}.
 */
export function savedRadioStationSelectValue(stored: string | undefined, knownStationIds: readonly string[]): string {
  const trimmed = stored?.trim();

  if (!trimmed) {
    return NO_STATION_VALUE;
  }

  return knownStationIds.includes(trimmed) ? trimmed : NO_STATION_VALUE;
}

/** Default link for a new radio: Home when it exists, otherwise unlinked. */
export function defaultNewSavedRadioStationId(knownStationIds: readonly string[]): string {
  return knownStationIds.includes(HOME_STATION_ID) ? HOME_STATION_ID : NO_STATION_VALUE;
}

/**
 * Normalize a draft/menu station id for storage. Returns `''` to clear, a station id, or
 * `undefined` when the field was omitted on the draft.
 */
export function resolveSavedRadioStationDraft(
  stationId: string | undefined,
  knownStationIds: readonly string[],
): string | undefined {
  if (stationId === undefined) {
    return undefined;
  }

  const trimmed = stationId.trim();

  if (trimmed.length === 0 || trimmed === NO_STATION_VALUE) {
    return '';
  }

  if (knownStationIds.length > 0 && !knownStationIds.includes(trimmed)) {
    return '';
  }

  return trimmed;
}

export function savedRadioStationSelectItems(
  stations: ReadonlyArray<{ id: string; nickname: string; description?: string }>,
): Array<{ label: string; value: string; description?: string }> {
  return [
    { label: 'None', value: NO_STATION_VALUE },
    ...stations.map((station) => ({
      label: station.nickname,
      value: station.id,
      description: station.description,
    })),
  ];
}

export function createSavedRadio(
  draft: SavedRadioDraft,
  now = Date.now(),
  id = crypto.randomUUID(),
  options?: CreateSavedRadioOptions,
): SavedRadio {
  const radio: SavedRadio = {
    id,
    name: draft.name.trim(),
    manufacturer: draft.manufacturer.trim(),
    model: draft.model.trim(),
    serialPort: draft.serialPort.trim(),
    createdAt: now,
    updatedAt: now,
  };

  if (draft.baudRate !== undefined) {
    radio.baudRate = draft.baudRate;
  }

  if (draft.txPowerWatts !== undefined) {
    radio.txPowerWatts = draft.txPowerWatts;
  }

  const aprsPort = draft.aprsSerialPort?.trim() ?? '';

  if (aprsPort.length > 0) {
    radio.aprsSerialPort = aprsPort;
  }

  if (draft.aprsBaudRate !== undefined) {
    radio.aprsBaudRate = draft.aprsBaudRate;
  }

  radio.packetSsid = 0;
  radio.packetAcceptIncoming = false;

  const known = options?.knownStationIds ?? [];
  const resolved = resolveSavedRadioStationDraft(draft.stationId, known);

  if (resolved !== undefined) {
    if (resolved.length > 0) {
      radio.stationId = resolved;
    }
  } else if (known.includes(HOME_STATION_ID)) {
    radio.stationId = HOME_STATION_ID;
  }

  return radio;
}

export function patchSavedRadioAprsBeacon(radio: SavedRadio, beacon: SavedRadioAprsBeacon | undefined, now = Date.now()): SavedRadio {
  const parsed = beacon ? parseSavedRadioAprsBeacon(beacon) : undefined;
  const next: SavedRadio = { ...radio, updatedAt: now };

  if (!parsed) {
    delete next.aprsBeacon;
    return next;
  }

  next.aprsBeacon = parsed;
  return next;
}

export function patchSavedRadioPacketFields(
  radio: SavedRadio,
  fields: { packetSsid?: number; packetAcceptIncoming?: boolean },
  now = Date.now(),
): SavedRadio {
  const next: SavedRadio = { ...radio, updatedAt: now };

  if (fields.packetSsid !== undefined) {
    next.packetSsid = Math.min(15, Math.max(0, fields.packetSsid));
  }

  if (fields.packetAcceptIncoming !== undefined) {
    next.packetAcceptIncoming = fields.packetAcceptIncoming;
  }

  return next;
}

export function updateSavedRadio(
  current: SavedRadio,
  draft: SavedRadioDraft,
  now = Date.now(),
  options?: UpdateSavedRadioOptions,
): SavedRadio {
  const next: SavedRadio = {
    ...current,
    name: draft.name.trim(),
    manufacturer: draft.manufacturer.trim(),
    model: draft.model.trim(),
    serialPort: draft.serialPort.trim(),
    updatedAt: now,
  };

  if (draft.baudRate === undefined) {
    delete next.baudRate;
  } else {
    next.baudRate = draft.baudRate;
  }

  if (draft.txPowerWatts === undefined) {
    delete next.txPowerWatts;
  } else {
    next.txPowerWatts = draft.txPowerWatts;
  }

  if (draft.aprsSerialPort !== undefined) {
    const aprsPort = draft.aprsSerialPort.trim();

    if (aprsPort.length === 0) {
      delete next.aprsSerialPort;
    } else {
      next.aprsSerialPort = aprsPort;
    }
  }

  if (draft.aprsBaudRate !== undefined) {
    next.aprsBaudRate = draft.aprsBaudRate;
  }

  if (draft.stationId !== undefined) {
    const known = options?.knownStationIds;
    let resolved: string | undefined;

    if (known !== undefined) {
      resolved = resolveSavedRadioStationDraft(draft.stationId, known);
    } else {
      const trimmed = draft.stationId.trim();

      if (trimmed.length === 0 || trimmed === NO_STATION_VALUE) {
        resolved = '';
      } else {
        resolved = trimmed;
      }
    }

    if (resolved === undefined || resolved.length === 0) {
      delete next.stationId;
    } else {
      next.stationId = resolved;
    }
  }

  return next;
}

/**
 * APRS **My callsign** typed on the radio card.
 *
 * Writes a canonical call or an empty string when cleared. Half-typed text leaves
 * the stored value unchanged.
 */
export function rememberSavedRadioAprsCall(radio: SavedRadio, text: string, now = Date.now()): SavedRadio {
  const trimmed = text.trim();

  if (trimmed.length === 0) {
    if (radio.aprsMyCall === '') {
      return radio;
    }

    return {
      ...radio,
      aprsMyCall: '',
      updatedAt: now,
    };
  }

  const parsed = canonicalAx25Call(trimmed);

  if (!parsed) {
    return radio;
  }

  const formatted = formatAx25Call(parsed);

  if (radio.aprsMyCall === formatted) {
    return radio;
  }

  return {
    ...radio,
    aprsMyCall: formatted,
    updatedAt: now,
  };
}

/**
 * Cable chosen in Read, Write, or CAT connect.
 *
 * Replaces the stored port, including when the radio had none. The same path
 * is returned unchanged.
 */
export function rememberSavedRadioSerialPort(radio: SavedRadio, serialPort: string, now = Date.now()): SavedRadio {
  const trimmed = serialPort.trim();

  if (trimmed.length === 0 || trimmed === radio.serialPort) {
    return radio;
  }

  return {
    ...radio,
    serialPort: trimmed,
    updatedAt: now,
  };
}

export function draftFromSavedRadio(radio: SavedRadio): SavedRadioDraft {
  return {
    name: radio.name,
    manufacturer: radio.manufacturer,
    model: radio.model,
    baudRate: radio.baudRate,
    serialPort: radio.serialPort,
    txPowerWatts: radio.txPowerWatts,
    aprsSerialPort: radio.aprsSerialPort,
    aprsBaudRate: radio.aprsBaudRate,
    stationId: radio.stationId,
  };
}

/**
 * Clears `stationId` on every radio linked to a removed station.
 *
 * Does not change `updatedAt`, same as privilege assignment.
 */
export function clearSavedRadioStationLinks(store: SavedRadioStore, stationId: string): SavedRadioStore {
  const trimmed = stationId.trim();

  if (!trimmed) {
    return store;
  }

  let changed = false;
  const radios = store.radios.map((radio) => {
    if (radio.stationId !== trimmed) {
      return radio;
    }

    changed = true;
    const next = { ...radio };
    delete next.stationId;
    return next;
  });

  return changed ? { radios } : store;
}

/**
 * Display name for a saved radio's model.
 *
 * Installed drivers contribute their catalog name. Otherwise the manufacturer
 * and stored model id are shown together.
 */
export function savedRadioModelLabel(
  radio: Pick<SavedRadio, 'manufacturer' | 'model'>,
  configurations: ReadonlyArray<{ id: { model: string | number; name: string } }>,
): string {
  const installed = configurations.find((config) => String(config.id.model) === radio.model)?.id.name.trim();

  if (installed) {
    return installed;
  }

  return `${radio.manufacturer} ${radio.model}`.trim();
}

/**
 * Insert or replace a radio, keeping the existing order on update.
 */
export function upsertSavedRadio(store: SavedRadioStore, radio: SavedRadio): SavedRadioStore {
  const index = store.radios.findIndex((candidate) => candidate.id === radio.id);

  if (index === -1) {
    return { radios: [...store.radios, radio] };
  }

  const radios = store.radios.slice();
  radios[index] = radio;
  return { radios };
}

export function removeSavedRadio(store: SavedRadioStore, id: string): SavedRadioStore {
  return { radios: store.radios.filter((radio) => radio.id !== id) };
}

/**
 * Set or clear the license used for this radio's channel warnings.
 *
 * Does not change `updatedAt`. A missing license id means the person holds no license.
 */
export function applyRadioPrivilege(
  radio: SavedRadio,
  choice: { personId: string; licenseId?: string } | undefined,
): SavedRadio {
  const next: SavedRadio = { ...radio };
  delete next.privilegePersonId;
  delete next.privilegeLicenseId;

  if (!choice) {
    return next;
  }

  next.privilegePersonId = choice.personId;

  if (choice.licenseId) {
    next.privilegeLicenseId = choice.licenseId;
  }

  return next;
}
