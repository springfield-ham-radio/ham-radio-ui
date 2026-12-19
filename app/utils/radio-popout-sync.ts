import { emit, listen } from '@tauri-apps/api/event';
import type { RadioProgram } from '@springfield/ham-radio-api';
import type { ChannelRow } from '~/composables/useRadio';
import type { RadioMemoryHistory } from '~/utils/radio-memory-history';
import type { RadioId } from '@springfield/ham-radio-api';
import type { RadioMemoryMap } from '@springfield/ham-radio-utils';
import type { CapturedSerialLogSnapshot } from '~/utils/serial-log-session';
import type { RadioBoardCard } from '~/composables/useRadioBoard';
import type { DriverLastFirmware } from '~/utils/radio-firmware-gate-ui';

/** Matches channel-print: shared payload across main and pop-out webviews. */
export const RADIO_POPOUT_SYNC_EVENT = 'radio-popout-sync';

const SESSION_KEY_PREFIX = 'ham-radio-popout-session:';
const CARD_KEY_PREFIX = 'ham-radio-popout-card:';

interface SyncableSession {
  memory?: Uint8Array;
  radioBaseline?: Uint8Array;
  backupBaselineStale?: boolean;
  radioBaselineProgram?: RadioProgram;
  loadedProgram?: RadioProgram;
  channels: ChannelRow[];
  program?: RadioProgram;
  settingsMemoryMap?: RadioMemoryMap;
  activeRadioId?: RadioId;
  memoryFilePath?: string;
  serialLog?: CapturedSerialLogSnapshot;
  memoryHistory?: RadioMemoryHistory;
  driverLastFirmware?: DriverLastFirmware;
  firmwareWarnReadOnly?: boolean;
}

interface StoredSessionPayload {
  version: number;
  session: unknown;
}

interface BytesMarker {
  __bytes: number[];
}

function isBytesMarker(value: unknown): value is BytesMarker {
  return (
    value !== null &&
    typeof value === 'object' &&
    '__bytes' in value &&
    Array.isArray((value as BytesMarker).__bytes)
  );
}

function encodeSession(session: SyncableSession): unknown {
  return JSON.parse(
    JSON.stringify(session, (_key, value) => {
      if (value instanceof Uint8Array) {
        return { __bytes: Array.from(value) } satisfies BytesMarker;
      }

      return value;
    }),
  );
}

function decodeSession(raw: unknown): SyncableSession | undefined {
  if (raw === null || typeof raw !== 'object') {
    return undefined;
  }

  const revive = (_key: string, value: unknown): unknown => {
    if (isBytesMarker(value)) {
      return Uint8Array.from(value.__bytes);
    }

    return value;
  };

  try {
    return JSON.parse(JSON.stringify(raw), revive) as SyncableSession;
  } catch {
    return undefined;
  }
}

let localVersion = 0;
let applyingRemote = false;

function readStoredPayload(cardId: string): StoredSessionPayload | undefined {
  if (typeof localStorage === 'undefined') {
    return undefined;
  }

  const raw = localStorage.getItem(sessionStorageKey(cardId));

  if (!raw) {
    return undefined;
  }

  try {
    return JSON.parse(raw) as StoredSessionPayload;
  } catch {
    return undefined;
  }
}

function readStoredVersion(cardId: string): number {
  return readStoredPayload(cardId)?.version ?? 0;
}

function sessionStorageKey(cardId: string): string {
  return `${SESSION_KEY_PREFIX}${cardId}`;
}

function cardStorageKey(cardId: string): string {
  return `${CARD_KEY_PREFIX}${cardId}`;
}

export function publishRadioPopoutSession(cardId: string, session: SyncableSession): void {
  if (applyingRemote || typeof localStorage === 'undefined') {
    return;
  }

  const nextVersion = Math.max(localVersion, readStoredVersion(cardId)) + 1;
  localVersion = nextVersion;
  const payload: StoredSessionPayload = {
    version: nextVersion,
    session: encodeSession(session),
  };

  try {
    localStorage.setItem(sessionStorageKey(cardId), JSON.stringify(payload));
  } catch {
    return;
  }

  void emit(RADIO_POPOUT_SYNC_EVENT, { cardId }).catch(() => undefined);
}

export function publishRadioPopoutCard(card: RadioBoardCard): void {
  if (!import.meta.client) {
    return;
  }

  try {
    localStorage.setItem(cardStorageKey(card.id), JSON.stringify(card));
  } catch {
    // Quota or private mode.
  }
}

export function readRadioPopoutSession(cardId: string): SyncableSession | undefined {
  if (typeof localStorage === 'undefined') {
    return undefined;
  }

  const payload = readStoredPayload(cardId);

  if (!payload) {
    return undefined;
  }

  return decodeSession(payload.session);
}

export function readRadioPopoutCard(cardId: string): RadioBoardCard | undefined {
  if (!import.meta.client) {
    return undefined;
  }

  const raw = localStorage.getItem(cardStorageKey(cardId));

  if (!raw) {
    return undefined;
  }

  try {
    return JSON.parse(raw) as RadioBoardCard;
  } catch {
    return undefined;
  }
}

export function hydrateRadioPopoutFromStorage(
  cardId: string,
  applySession: (session: SyncableSession) => void,
  ensureCard: (card: RadioBoardCard) => void,
): void {
  const card = readRadioPopoutCard(cardId);

  if (card) {
    ensureCard(card);
  }

  const payload = readStoredPayload(cardId);
  const session = payload ? decodeSession(payload.session) : undefined;

  if (session && payload) {
    localVersion = Math.max(localVersion, payload.version);
    applyingRemote = true;

    try {
      applySession(session);
    } finally {
      applyingRemote = false;
    }
  }
}

export function installRadioPopoutSyncListener(
  onCardId: (cardId: string) => void,
): () => void {
  if (!import.meta.client) {
    return () => undefined;
  }

  const onStorage = (event: StorageEvent): void => {
    if (!event.key?.startsWith(SESSION_KEY_PREFIX)) {
      return;
    }

    const cardId = event.key.slice(SESSION_KEY_PREFIX.length);

    if (cardId.length === 0) {
      return;
    }

    onCardId(cardId);
  };

  window.addEventListener('storage', onStorage);

  let unlisten: (() => void) | undefined;

  void listen<{ cardId: string }>(RADIO_POPOUT_SYNC_EVENT, (event) => {
    const cardId = event.payload.cardId;

    if (cardId) {
      onCardId(cardId);
    }
  })
    .then((stop) => {
      unlisten = stop;
    })
    .catch(() => undefined);

  return () => {
    window.removeEventListener('storage', onStorage);
    unlisten?.();
  };
}

export function applyRemoteRadioPopoutSession(
  cardId: string,
  applySession: (session: SyncableSession) => void,
): void {
  const payload = readStoredPayload(cardId);

  if (!payload) {
    return;
  }

  if (payload.version <= localVersion) {
    return;
  }

  const session = decodeSession(payload.session);

  if (!session) {
    return;
  }

  localVersion = payload.version;
  applyingRemote = true;

  try {
    applySession(session);
  } finally {
    applyingRemote = false;
  }
}

/** Vitest: each simulated webview starts with its own module state. */
export function resetRadioPopoutSyncForTests(): void {
  localVersion = 0;
  applyingRemote = false;
}

export function radioPopoutSyncVersionForTests(): number {
  return localVersion;
}

export function setRadioPopoutSyncVersionForTests(version: number): void {
  localVersion = version;
}
