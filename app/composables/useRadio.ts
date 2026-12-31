import type {
  RadioChannel,
  RadioCodec,
  RadioId,
  RadioMemoryMap,
  RadioProgram,
  RadioProgrammedChannel,
  RadioProgressIndicator,
  RadioSessionInfo,
  RadioSettings,
  RadioTone,
} from '@springfield/ham-radio-api';
import { RadioToneType } from '@springfield/ham-radio-api';
import { createMemoryMapCodec, isSpecialChannelIndex, memoryMapChannelDisplayLabel } from '@springfield/ham-radio-utils';
import {
  encodeRadioProgramPreservingSpecialSlots,
  hasMemoryMapSpecialChannels,
  isRegularChannelIndex,
} from '~/utils/channel-specials';
import { ConsoleTransport, LogLayer } from 'loglayer';
import {
  applyChannelPatch,
  channelSlotsAfterLastOccupied,
  channelCapacity,
  channelRecordCapacity,
  channelNameMaxLength,
  moveProgrammedChannel,
  moveProgrammedChannels,
  programLibraryChannelsIntoSlots,
  reorderProgrammedChannels,
  type ChannelPatch,
} from '~/utils/channel-edit';
import { formatRadioToneDisplay } from '~/utils/tone-display';
import { useCatPortLock } from '~/composables/useCatPortLock';
import {
  applyRadioTransferProgress,
  beginRadioTransfer,
  cancelRadioTransfer,
  inFlightTransferPorts,
  openRadioTransferProgress,
  presentRadioTransfer,
  RADIO_CARD_TRANSFERS_KEY,
  removeRadioTransfer,
  setRadioTransferCanceled,
  setRadioTransferError,
  setRadioTransferKind,
  setRadioTransferOpen,
  transferBlockedMessage,
  type RadioTransferKind,
  type RadioTransferMap,
} from '~/utils/radio-transfer-progress';
import {
  isCatMemoryTransferBlocked,
  memoryTransferBlockedMessage,
} from '~/utils/cat-memory-transfer';
import { driverWriteSupport } from '~/utils/driver-write-capability';
import { appendAprsKissHandshakeSupplement } from '~/utils/aprs-connection';
import {
  type LoadedRadioConfig,
  listRadioCatalogRecords,
  listRadioManufacturers,
  memoryMapFromConfig,
  type RadioCatalogRecord,
} from '~/utils/radio-catalog-db';
import {
  migrateLegacyManufacturerRadioModules,
  reconcileInstalledRadioModules,
  reloadUserJsonCatalogRecords,
  uninstallRadioCatalogRecord,
} from '~/utils/radio-module-install';
import {
  defaultMemoryFileName,
  memoryFileDisplayName,
  parseRadioMemoryFile,
  serializeRadioMemoryFile,
  shouldPromptForSavePath,
} from '~/utils/radio-memory-file';
import {
  clearBrowserFileHandle,
  isTauriRuntime,
  readTextFileWithPicker,
  saveJsonFileWithPicker,
  writeTextFile,
  writeTextFileWithPicker,
} from '~/utils/radio-memory-file-io';
import {
  captureRadioImageBackup,
  matchBackupConfiguration,
  parseBackupFileName,
  radioImageBackupTagFromSession,
  readRadioImageBackupSettings,
  shouldCaptureRadioImageBackup,
  type RadioImageBackupCapture,
} from '~/utils/radio-image-backup';
import { createTauriRadioImageBackupStore, loadRadioImageBackup } from '~/utils/radio-image-backup-io';
import { publishRadioPopoutSession } from '~/utils/radio-popout-sync';
import { radioCardIdKey } from '~/composables/radio-card-context';
import type { GuestRadio } from '~/utils/radio-board';
import { writeRememberedRadio } from '~/utils/remembered-radio';
import { addToRadioDevFixture, DEV_FIXTURE_SERIAL_PORT, isDevFixtureSerialPort } from '~/utils/add-to-radio-dev-fixture';
import { channelSchemaFromSettingsSchema } from '~/utils/channel-validation';
import { radioIdForMenuCaptureSession } from '~/utils/menu-capture-catalog';
import { savedRadioModelLabel } from '~/utils/saved-radios';
import { serialPortMatchKey } from '~/utils/serial-port-list';
import { serialLogEntryCount, type SerialLogOperation } from '~/utils/serial-log-file';
import {
  hasPendingBackupFailureDecision,
  resolveBackupFailureDecision,
  waitForBackupFailureDecision,
} from '~/utils/radio-backup-failure-decision';
import { readProgressSerialLog, settleBackupFailureOnProgressClose } from '~/utils/radio-progress-session';
import {
  mergeSessionSerialLog,
  snapshotFromDriverSerialLog,
  type CapturedSerialLogSnapshot,
} from '~/utils/serial-log-session';
import {
  cloneRadioProgram,
  createRadioMemoryHistory,
  isRadioMemoryHistoryUnsaved,
  radioMemoryUnsavedStepCount,
  markRadioMemoryHistoryClean,
  redoLabelForHistory,
  redoRadioMemoryHistory,
  resetRadioMemoryHistory,
  recordRadioMemoryEdit,
  type RadioMemoryHistory,
  undoLabelForHistory,
  undoRadioMemoryHistory,
} from '~/utils/radio-memory-history';
import { loadedRadioToRadio } from '~/utils/loaded-radio-to-radio';
import {
  type DriverLastFirmware,
  driverFirmwareLineText,
  firmwareOutcomeFromSession,
  firmwareWarnReadOnlyBannerText,
} from '~/utils/radio-firmware-gate-ui';
import { readWriteVerifyEnabled } from '~/utils/radio-write-verify';
import { showRadioErrorToast } from '~/composables/useRadioErrorToast';
import { radioErrorContextFromRadio } from '~/utils/radio-error-context';
import {
  createRadioErrorReport,
  logRadioErrorReport,
  type RadioErrorReport,
} from '~/utils/radio-error-report';
import {
  chainedPrewriteBackupAndWrite,
  supportsChainedPrewriteBackupWrite,
} from '~/utils/radio-chained-clone-write';
import { isPostPrewriteBackupWriteError } from '~/utils/radio-prewrite-backup-write';
import {
  backupBaselineStaleAfterWrite,
  prewriteBackupReusesRadioBaseline,
  radioBaselineAfterWriteAttempt,
  type WriteAttemptTerminal,
} from '~/utils/radio-baseline-after-write';

const logger = new LogLayer({
  transport: [
    new ConsoleTransport({
      logger: console,
      level: 'debug',
    }),
  ],
});

type CapturedSerialLog = CapturedSerialLogSnapshot;

interface SerialLoggedDriver {
  getSerialLogData(): unknown;
  getLastSessionInfo(): RadioSessionInfo | undefined;
}

interface RadioCardSession {
  memory?: Uint8Array;
  /**
   * Last raw image known to be stored in the radio.
   * Set from a successful read, and replaced after a successful write.
   * A canceled, failed, or aborted write leaves it unchanged. A pre-write backup
   * read is stored only in the backup file, not here.
   * Edits in the app change `memory` and leave this copy alone.
   */
  radioBaseline?: Uint8Array;
  /**
   * True when `radioBaseline` must not be reused as the pre-write backup.
   * Set when a write is canceled or fails after bytes may have reached the radio.
   * A successful read or write clears it. The channels view ignores this flag.
   */
  backupBaselineStale?: boolean;
  /**
   * Decoded program for `radioBaseline`.
   * The channels view compares against this snapshot. A successful write stores
   * the program that was written so the marks clear without another decode.
   * Cleared when `radioBaseline` is replaced, and left in place when a write does not finish.
   */
  radioBaselineProgram?: RadioProgram;
  /**
   * Program captured when memory was loaded into the editor.
   * Used when this session has no radio baseline, such as a file opened before any read.
   */
  loadedProgram?: RadioProgram;
  channels: ChannelRow[];
  program?: RadioProgram;
  settingsMemoryMap?: RadioMemoryMap;
  activeRadioId?: RadioId;
  memoryFilePath?: string;
  serialLog?: CapturedSerialLog;
  memoryHistory?: RadioMemoryHistory;
  /** Last firmware gate outcome from a successful read, for the card Driver tab. */
  driverLastFirmware?: DriverLastFirmware;
  /** Session-only: warn firmware read blocks writing back to the radio. */
  firmwareWarnReadOnly?: boolean;
}

function emptyRadioCardSession(): RadioCardSession {
  return { channels: [] };
}

const cardPersistQueues = new Map<string, Promise<void>>();
let addToRadioFixtureSeed: Promise<void> | undefined;

/** An open radio card that can receive library channels. */
export interface RadioAddTarget {
  /** Card id, which is also the session id. */
  id: string;
  name: string;
  modelLabel: string;
  /** True when this card has a loaded memory image. */
  ready: boolean;
  freeSlotNumbers: number[];
  settingsMemoryMap?: RadioMemoryMap;
  /** Transmit band tokens from the loaded radio module (`2m`, `70cm`, …). */
  bands?: readonly string[];
  /** Hydrated channel schema for validation when `bands` is missing or incomplete. */
  channelSchema?: unknown;
}

/** Model, port, and optional baud for a guest read with no card open. */
export interface DirectReadRequest {
  radioId: RadioId;
  baudRate?: number;
  serialPort: string;
}

/** What the open editor is compared with when marking unsaved channel and setting edits. */
export type RadioComparisonSource = 'radio' | 'loaded' | 'editor';

export interface ChannelRow {
  channelNumber: number;
  /** Special-channel label (L0, Pri, …) shown instead of the numeric index. */
  slotLabel?: string;
  isSpecialChannel?: boolean;
  isEmptySpecial?: boolean;
  name: string;
  transmit: string;
  receive: string;
  txTone: string;
  rxTone: string;
  toneType: string;
  transmitFrequencyHz?: number;
  receiveFrequencyHz?: number;
  /** Radio-specific channel extras from the memory map (power, mode, scan, …). */
  settings?: RadioSettings;
}

export function useRadio() {
  const toast = useToast();
  let lastModuleInstallFlagMessage = '';
  const configurations = useState<LoadedRadioConfig[]>('radio-configurations', () => []);
  const manufacturers = useState<string[]>('radio-manufacturers', () => []);
  const isLoading = useState('radio-loading', () => false);
  const error = useState<string | null>('radio-error', () => null);
  const readOpen = useState('radio-read-open', () => false);
  /** Set when a read's image backup is on disk. The onboarding read step uses this directly. */
  const readBackupSaved = useState<{ fileName: string } | undefined>('radio-read-backup-saved', () => undefined);
  const directReadOpen = useState('radio-direct-read-open', () => false);
  const writeOpen = useState('radio-write-open', () => false);
  /** In-progress and failed reads and writes, one record per radio card. */
  const transfers = useState<RadioTransferMap>(RADIO_CARD_TRANSFERS_KEY, () => ({}));
  /** Programming port held for an active menu capture session on this card. */
  const menuCapturePortHolds = useState<Record<string, string>>('menu-capture-port-holds', () => ({}));
  const sessions = useState<Record<string, RadioCardSession>>('radio-card-sessions', () => ({}));
  const modulesInstallOpen = useState('radio-modules-install-open', () => false);
  const modulesInstallRequired = useState('radio-modules-install-required', () => false);
  const catalogLoaded = useState('radio-catalog-loaded', () => false);
  const { lockedPorts: catLockedPorts, holderFor, setHolderPorts } = useCatPortLock();
  const { radios } = useSavedRadios();
  const { transferCardId, focusedCardId, cards, openGuestCard, focusCard, beginTransfer, clearTransfer } =
    useRadioBoard();
  const { confirmReplaceUnsaved } = useUnsavedMemoryConfirm();
  const addToRadioFixtureCardId = useState<string | undefined>('add-to-radio-fixture-card', () => undefined);
  const landingFixtureProgrammed = useState('landing-fixture-programmed', () => false);
  const landingFixtureChannelCount = useState('landing-fixture-channel-count', () => 0);
  const landingFixtureHeroReady = useState('landing-fixture-hero-ready', () => false);
  const landingHeroOpenEditorChannel = useState<number | undefined>(
    'landing-hero-open-editor-channel',
    () => undefined,
  );
  const injectedCardId = getCurrentInstance() ? inject(radioCardIdKey, undefined) : undefined;
  /** Card this component belongs to. Read and Write dialogs use `transferCardId` instead. */
  const cardId = computed(() => injectedCardId?.value ?? focusedCardId.value);
  const savedRadio = computed(() => radios.value.find((radio) => radio.id === cardId.value));
  const cardRadio = computed(() => {
    if (savedRadio.value) {
      return savedRadio.value;
    }

    const id = cardId.value;
    const guest = cards.value.find((card) => card.id === id)?.guest;

    if (!guest || !id) {
      return undefined;
    }

    return { id, ...guest };
  });
  const addTargets = computed<RadioAddTarget[]>(() =>
    cards.value.flatMap((card) => {
      const saved = radios.value.find((radio) => radio.id === card.savedRadioId) ?? card.guest;

      if (!saved) {
        return [];
      }

      const session = sessions.value[card.id];
      const ready = Boolean(session?.program && session.memory && session.activeRadioId);
      const occupied = session?.program?.channels.map((channel) => channel.channelNumber) ?? [];
      const activeConfig = session?.activeRadioId
        ? configurations.value.find((config) => config.id.model === session.activeRadioId!.model)
        : undefined;

      return [
        {
          id: card.id,
          name: saved.name,
          modelLabel: savedRadioModelLabel(saved, configurations.value),
          ready,
          freeSlotNumbers: ready
            ? channelSlotsAfterLastOccupied(occupied, channelCapacity(session?.settingsMemoryMap))
            : [],
          settingsMemoryMap: session?.settingsMemoryMap,
          bands: activeConfig?.bands,
          channelSchema: channelSchemaFromSettingsSchema(activeConfig?.settingsSchema),
        },
      ];
    }),
  );

  function boundRadio(sessionId: string): { name: string; manufacturer: string; model: string } | undefined {
    const saved = radios.value.find((radio) => radio.id === sessionId);

    if (saved) {
      return saved;
    }

    return cards.value.find((card) => card.id === sessionId)?.guest;
  }

  function programChannelsForCard(sessionId: string): RadioProgrammedChannel[] {
    return readSession(sessionId)?.program?.channels ?? [];
  }

  function readSession(id: string | undefined): RadioCardSession | undefined {
    if (!id) {
      return undefined;
    }

    return sessions.value[id];
  }

  function patchSession(id: string | undefined, patch: Partial<RadioCardSession>): void {
    if (!id) {
      return;
    }

    const current = sessions.value[id] ?? emptyRadioCardSession();
    const next = { ...current, ...patch };
    sessions.value = {
      ...sessions.value,
      [id]: next,
    };

    if (import.meta.client) {
      publishRadioPopoutSession(id, next);
    }
  }

  /**
   * Card that should receive an import, write, or file opened from outside the card.
   */
  function actingCardId(): string | undefined {
    return transferCardId.value ?? cardId.value;
  }

  /** Image and baseline for the card the write dialog was opened against. */
  const writeTarget = computed(() => {
    const session = readSession(transferCardId.value);

    return {
      memory: session?.memory,
      baseline: session?.radioBaseline,
      memoryMap: session?.settingsMemoryMap,
      radioId: session?.activeRadioId,
      program: session?.program,
    };
  });

  const memory = computed({
    get: () => readSession(cardId.value)?.memory,
    set: (value) => {
      patchSession(cardId.value, { memory: value });
    },
  });
  const channels = computed({
    get: () => readSession(cardId.value)?.channels ?? [],
    set: (value) => {
      patchSession(cardId.value, { channels: value });
    },
  });
  const program = computed({
    get: () => readSession(cardId.value)?.program,
    set: (value) => {
      patchSession(cardId.value, { program: value });
    },
  });
  /** Baseline of the last image loaded into the open card; edits leave it alone. */
  const loadedProgram = computed(() => readSession(cardId.value)?.loadedProgram);
  const comparison = computed(() => comparisonForSession(readSession(cardId.value)));
  /** Program the open card is compared with. Radio image when this session has one, otherwise the loaded memory. */
  const comparisonBaseline = computed(() => comparison.value.program);
  /** `editor` means there is nothing to compare with, so the channels view shows no pending marks. */
  const comparisonSource = computed(() => comparison.value.source);
  const settingsMemoryMap = computed({
    get: () => readSession(cardId.value)?.settingsMemoryMap,
    set: (value) => {
      patchSession(cardId.value, { settingsMemoryMap: value });
    },
  });
  const activeRadioId = computed({
    get: () => readSession(cardId.value)?.activeRadioId,
    set: (value) => {
      patchSession(cardId.value, { activeRadioId: value });
    },
  });
  const memoryFilePath = computed({
    get: () => readSession(cardId.value)?.memoryFilePath,
    set: (value) => {
      patchSession(cardId.value, { memoryFilePath: value });
    },
  });
  const serialLog = computed({
    get: () => readSession(cardId.value)?.serialLog,
    set: (value) => {
      patchSession(cardId.value, { serialLog: value });
    },
  });

  /** Serial log for the card receiving a read/write transfer (may differ from the focused card). */
  const transferSerialLog = computed(() => readSession(actingCardId())?.serialLog);

  /** Card whose overlay this component draws. Dialogs outside a card follow the focused card. */
  const progressCardId = computed(() => injectedCardId?.value ?? cardId.value);
  const cardTransfer = computed(() => transfers.value[progressCardId.value ?? '']);
  const progressOpen = computed({
    get: () => Boolean(cardTransfer.value?.open),
    set: (open: boolean) => {
      const id = progressCardId.value;

      if (!id) {
        return;
      }

      transfers.value = setRadioTransferOpen(transfers.value, id, open);
    },
  });
  const progressKind = computed(() => cardTransfer.value?.kind ?? 'import');
  const progress = computed(() => cardTransfer.value?.progress ?? 0);
  const progressError = computed(() => cardTransfer.value?.error ?? null);
  const progressStartedAt = computed(() => cardTransfer.value?.startedAt ?? null);
  const progressPort = computed(() => cardTransfer.value?.port);
  const transferInFlight = computed(() => {
    const id = transferCardId.value ?? cardId.value;
    return transferInFlightForCard(id);
  });

  function transferInFlightForCard(id: string | undefined): boolean {
    return Boolean(id && transfers.value[id]?.inFlight);
  }
  const transferBusyPorts = computed(() => inFlightTransferPorts(transfers.value));

  const progressSerialLog = computed(() =>
    readProgressSerialLog(
      sessions.value,
      progressCardId.value,
      progressCardId.value,
      progressError.value,
      progressKind.value,
    ),
  );

  const memoryHistory = computed(() => readSession(cardId.value)?.memoryHistory);
  const driverFirmwareLine = computed(() => {
    const firmware = readSession(cardId.value)?.driverLastFirmware;

    return firmware ? driverFirmwareLineText(firmware) : undefined;
  });
  const firmwareWarnReadOnly = computed(() => Boolean(readSession(cardId.value)?.firmwareWarnReadOnly));
  const firmwareWarnReadOnlyMessage = computed(() => {
    if (!firmwareWarnReadOnly.value) {
      return undefined;
    }

    return firmwareWarnReadOnlyBannerText(readSession(cardId.value)?.driverLastFirmware);
  });
  const memoryUnsaved = computed(() => isRadioMemoryHistoryUnsaved(memoryHistory.value));
  const memoryUndoLabel = computed(() => undoLabelForHistory(memoryHistory.value));
  const memoryRedoLabel = computed(() => redoLabelForHistory(memoryHistory.value));
  const canUndoMemory = computed(() => memoryUndoLabel.value !== undefined);
  const canRedoMemory = computed(() => memoryRedoLabel.value !== undefined);

  function notifyWriteCanceledForBackupFailure(): void {
    toast.add({
      title: 'Write canceled',
      description: 'The radio was not changed because a backup could not be saved.',
      color: 'neutral',
      icon: 'i-lucide-ban',
    });
  }

  function continueWriteWithoutBackupFromDialog(): void {
    const id = progressCardId.value;

    if (!id) {
      return;
    }

    transfers.value = setRadioTransferError(transfers.value, id, null);
    resolveBackupFailureDecision(id, 'skip');
  }

  function dismissBackupFailureProgress(): void {
    const id = progressCardId.value;

    if (!id) {
      return;
    }

    if (hasPendingBackupFailureDecision(id)) {
      resolveBackupFailureDecision(id, 'abort');
      notifyWriteCanceledForBackupFailure();
    }

    transfers.value = setRadioTransferOpen(transfers.value, id, false);
  }

  function onProgressDialogClosed(): void {
    const id = progressCardId.value;

    if (!id) {
      return;
    }

    settleBackupFailureOnProgressClose(hasPendingBackupFailureDecision(id), () => {
      resolveBackupFailureDecision(id, 'abort');
      notifyWriteCanceledForBackupFailure();
    });

    const current = transfers.value[id];

    if (!current || current.open || current.inFlight || hasPendingBackupFailureDecision(id)) {
      return;
    }

    transfers.value = removeRadioTransfer(transfers.value, id);
    syncMemoryPortHolds();
  }

  function syncMemoryPortHolds(): void {
    const ports = [
      ...new Set([...inFlightTransferPorts(transfers.value), ...Object.values(menuCapturePortHolds.value)]),
    ];
    setHolderPorts('memory', ports);
  }

  function setMenuCapturePortHold(targetCardId: string, port: string | undefined): void {
    const next = { ...menuCapturePortHolds.value };

    if (port) {
      next[targetCardId] = port;
    } else {
      delete next[targetCardId];
    }

    menuCapturePortHolds.value = next;
    syncMemoryPortHolds();
  }

  function menuCaptureActive(targetCardId: string | undefined): boolean {
    return Boolean(targetCardId && menuCapturePortHolds.value[targetCardId]);
  }

  function menuCaptureHeldPort(targetCardId: string | undefined): string | undefined {
    return targetCardId ? menuCapturePortHolds.value[targetCardId] : undefined;
  }

  function beginTransferOperation(cardId: string, port: string): boolean {
    const portKey = serialPortMatchKey(port);
    const captureBlock = Object.entries(menuCapturePortHolds.value).find(
      ([otherCardId, heldPort]) => otherCardId !== cardId && serialPortMatchKey(heldPort) === portKey,
    );

    if (captureBlock) {
      const blocked = transferBlockedMessage('port');
      toast.add({
        title: blocked.title,
        description: blocked.description,
        color: 'warning',
        icon: 'i-lucide-triangle-alert',
      });
      return false;
    }

    const claimed = beginRadioTransfer(transfers.value, { cardId, port, now: Date.now() });

    if (!claimed.ok) {
      const blocked = transferBlockedMessage(claimed.reason);
      toast.add({
        title: blocked.title,
        description: blocked.description,
        color: 'warning',
        icon: 'i-lucide-triangle-alert',
      });
      return false;
    }

    transfers.value = claimed.transfers;
    syncMemoryPortHolds();
    return true;
  }

  function finishTransferOperation(cardId: string): void {
    const current = transfers.value[cardId];

    if (!current) {
      syncMemoryPortHolds();
      return;
    }

    if (hasPendingBackupFailureDecision(cardId) || current.open) {
      transfers.value = {
        ...transfers.value,
        [cardId]: { ...current, inFlight: false },
      };
      syncMemoryPortHolds();
      return;
    }

    transfers.value = removeRadioTransfer(transfers.value, cardId);
    syncMemoryPortHolds();
  }

  function closeProgress(cardId: string): void {
    transfers.value = setRadioTransferOpen(transfers.value, cardId, false);
  }

  function isTransferCanceled(cardId: string): boolean {
    return Boolean(transfers.value[cardId]?.canceled);
  }

  function clearCardSession(id: string): void {
    const next = { ...sessions.value };
    delete next[id];
    sessions.value = next;
    cardPersistQueues.delete(id);
  }

  function sessionQueue(id: string): Promise<void> {
    return cardPersistQueues.get(id) ?? Promise.resolve();
  }

  async function refreshCatalogState(): Promise<void> {
    await reloadUserJsonCatalogRecords();
    const flags = await reconcileInstalledRadioModules();
    const records = await listRadioCatalogRecords();
    configurations.value = records.map((record) => record.config);
    manufacturers.value = await listRadioManufacturers();

    const flagMessage = flags.map((flag) => flag.message).join(' ');

    if (flagMessage.length > 0 && flagMessage !== lastModuleInstallFlagMessage) {
      lastModuleInstallFlagMessage = flagMessage;
      toast.add({
        title: 'Driver catalog needs attention',
        description: flagMessage,
        color: 'warning',
        icon: 'i-lucide-triangle-alert',
      });
    }

    if (flagMessage.length === 0) {
      lastModuleInstallFlagMessage = '';
    }
  }

  async function initialize(): Promise<void> {
    if (isLoading.value) {
      return;
    }

    isLoading.value = true;
    error.value = null;

    try {
      await migrateLegacyManufacturerRadioModules();
      await refreshCatalogState();
    } catch (cause) {
      error.value = cause instanceof Error ? cause.message : 'Failed to load radio configurations';
    } finally {
      catalogLoaded.value = true;
      isLoading.value = false;
    }
  }

  function openModulesInstall(options: { required?: boolean } = {}): void {
    modulesInstallRequired.value = options.required ?? false;
    modulesInstallOpen.value = true;
  }

  function cardModelId(targetCardId: string): string | undefined {
    const session = sessions.value[targetCardId];
    const fromSession = session?.activeRadioId?.model;

    if (fromSession) {
      return String(fromSession);
    }

    const bound = boundRadio(targetCardId);

    if (bound?.model) {
      return String(bound.model);
    }

    return undefined;
  }

  function unloadCardsForModel(modelId: string): void {
    const nextSessions = { ...sessions.value };
    let changed = false;

    for (const [id, session] of Object.entries(nextSessions)) {
      const model = session.activeRadioId?.model;

      if (model && String(model) === modelId) {
        nextSessions[id] = emptyRadioCardSession();
        changed = true;
      }
    }

    if (changed) {
      sessions.value = nextSessions;
    }
  }

  function modelHasInFlightTransfer(modelId: string): boolean {
    for (const card of cards.value) {
      if (cardModelId(card.id) !== modelId) {
        continue;
      }

      if (transfers.value[card.id]?.inFlight) {
        return true;
      }

      if (menuCapturePortHolds.value[card.id]) {
        return true;
      }
    }

    return false;
  }

  function cardMemoryUnsaved(id: string): boolean {
    return isRadioMemoryHistoryUnsaved(sessions.value[id]?.memoryHistory);
  }

  function cardMemoryUnsavedCount(id: string): number {
    return radioMemoryUnsavedStepCount(sessions.value[id]?.memoryHistory);
  }

  /** Push the latest in-memory session for this card to shared pop-out storage. */
  function primePopoutSync(id: string): void {
    const session = readSession(id);

    if (session && import.meta.client) {
      publishRadioPopoutSession(id, session);
    }
  }

  /** Replace a card session from shared pop-out storage (remote sync). */
  function applyPopoutSessionSnapshot(id: string, snapshot: RadioCardSession): void {
    patchSession(id, snapshot);
  }

  const anyMemoryUnsaved = computed(() =>
    Object.keys(sessions.value).some((id) => cardMemoryUnsaved(id)),
  );

  function modelHasUnsavedOpenCard(modelId: string): boolean {
    for (const [id, session] of Object.entries(sessions.value)) {
      const model = cardModelId(id);

      if (model !== modelId) {
        continue;
      }

      if (!session.memory && !session.program) {
        continue;
      }

      if (isRadioMemoryHistoryUnsaved(session.memoryHistory)) {
        return true;
      }
    }

    return false;
  }

  async function uninstallRadio(record: RadioCatalogRecord): Promise<void> {
    try {
      const removedModelIds = await uninstallRadioCatalogRecord(record);

      for (const modelId of removedModelIds) {
        unloadCardsForModel(modelId);
      }

      await refreshCatalogState();

      if (configurations.value.length === 0) {
        modulesInstallRequired.value = true;
      }

      toast.add({
        title: 'Radio removed',
        description: record.name,
        color: 'success',
        icon: 'i-lucide-check',
      });
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Failed to remove radio';
      logger.withError(cause).error('Failed to remove radio');
      toast.add({
        title: 'Could not remove radio',
        description: message,
        color: 'error',
        icon: 'i-lucide-circle-alert',
      });
    }
  }

  function getModelsByManufacturer(manufacturer: string): RadioId[] {
    return configurations.value.filter((config) => config.id.manufacturer === manufacturer).map((config) => config.id);
  }

  function getConfiguration(radioId: RadioId): LoadedRadioConfig | undefined {
    return configurations.value.find((config) => config.id.model === radioId.model);
  }

  /**
   * Read-only lookup of a loaded catalog config for a radio model.
   * Returns undefined when the model is not installed or the catalog is still loading.
   */
  function getRadioConfiguration(radioId: RadioId): LoadedRadioConfig | undefined {
    return getConfiguration(radioId);
  }

  async function assignWriteProgressError(
    radioId: RadioId,
    sessionId: string,
    config: LoadedRadioConfig,
    serialPortPath: string,
    cause: unknown,
    backupSavedBeforeWriteFailure: boolean,
  ): Promise<void> {
    await assignProgressError(
      sessionId,
      {
        ...radioErrorContextFromRadio('write', 'write radio', {
          radioId,
          cardName: boundRadio(sessionId)?.name,
          config,
          port: serialPortPath,
        }),
        backupSavedBeforeWriteFailure,
      },
      cause,
      backupSavedBeforeWriteFailure ? 'Write failed after pre-write backup' : 'Failed to write radio',
      config,
    );
  }

  function clearDriverFirmwareBeforeRead(sessionId: string): void {
    patchSession(sessionId, { driverLastFirmware: undefined, firmwareWarnReadOnly: undefined });
  }

  function firmwareWriteBlockedMessage(sessionId: string): string | undefined {
    const session = readSession(sessionId);

    if (!session?.firmwareWarnReadOnly) {
      return undefined;
    }

    return firmwareWarnReadOnlyBannerText(session.driverLastFirmware);
  }

  function toastFirmwareWriteBlocked(sessionId: string): boolean {
    const message = firmwareWriteBlockedMessage(sessionId);

    if (!message) {
      return false;
    }

    toast.add({
      title: 'Write not allowed',
      description: message,
      color: 'warning',
      icon: 'i-lucide-triangle-alert',
    });
    return true;
  }

  function applyDriverFirmwareAfterRead(
    sessionId: string,
    config: LoadedRadioConfig,
    driver: SerialLoggedDriver,
  ): void {
    const outcome = firmwareOutcomeFromSession(config, driver.getLastSessionInfo());
    const patch: Partial<RadioCardSession> = {};

    if (outcome.store) {
      patch.driverLastFirmware = outcome.store;

      if (outcome.store.action === 'warn') {
        patch.firmwareWarnReadOnly = true;
      } else if (outcome.store.action === 'pass' || outcome.store.action === 'allow') {
        patch.firmwareWarnReadOnly = undefined;
      }
    }

    if (Object.keys(patch).length > 0) {
      patchSession(sessionId, patch);
    }

    if (outcome.warnDescription) {
      toast.add({
        title: 'Unsupported firmware',
        description: outcome.warnDescription,
        color: 'warning',
        icon: 'i-lucide-triangle-alert',
      });
    }
  }

  async function assignProgressError(
    cardId: string,
    context: ReturnType<typeof radioErrorContextFromRadio>,
    cause: unknown,
    logMessage: string,
    config?: unknown,
  ): Promise<void> {
    let report = await createRadioErrorReport(
      context,
      cause instanceof Error ? cause : new Error(String(cause)),
    );
    const summary = config
      ? appendAprsKissHandshakeSupplement(report.summary, config, cause)
      : report.summary;

    if (summary !== report.summary) {
      report = { ...report, summary };
    }

    transfers.value = setRadioTransferError(transfers.value, cardId, report);
    logger.withError(cause).error(logMessage);
    logRadioErrorReport(logger, report, logMessage);
  }

  async function getCodec(radioId: RadioId): Promise<RadioCodec | undefined> {
    const config = getConfiguration(radioId);
    const memoryMap = config ? memoryMapFromConfig(config) : undefined;

    if (!config || !memoryMap) {
      return undefined;
    }

    return createMemoryMapCodec({
      radioModel: radioId.model,
      memoryMap,
      memoryConfig: config.memoryConfig,
      logger,
    });
  }

  function startProgress(kind: RadioTransferKind, cardId: string, port: string): RadioProgressIndicator {
    transfers.value = openRadioTransferProgress(transfers.value, {
      cardId,
      port,
      kind,
      now: Date.now(),
    });

    return {
      get isCanceled() {
        return isTransferCanceled(cardId);
      },
      set isCanceled(value: boolean) {
        transfers.value = setRadioTransferCanceled(transfers.value, cardId, value);
      },
      setValue(value: number) {
        transfers.value = applyRadioTransferProgress(transfers.value, cardId, port, value);
      },
    };
  }

  function isCancelledTransfer(cardId: string, cause: unknown): boolean {
    return isTransferCanceled(cardId) || (cause instanceof Error && cause.name === 'CancelledException');
  }

  function warnIfCatBlocksMemoryTransfer(serialPortPath: string): boolean {
    const holder = holderFor(serialPortPath);

    if (holder !== 'cat' && holder !== 'aprs') {
      return false;
    }

    if (!isCatMemoryTransferBlocked(catLockedPorts.value, serialPortPath)) {
      return false;
    }

    const blocked = memoryTransferBlockedMessage(holder);
    toast.add({
      title: blocked.title,
      description: blocked.description,
      color: 'warning',
      icon: 'i-lucide-unplug',
    });

    return true;
  }

  /**
   * Open the read dialog. CAT on another serial port does not block this.
   *
   * With no card open, this is the same guest read as the Radio page button:
   * pick a model and port, then open a temporary clone.
   */
  function openReadFromRadio(preferredSessionId?: string): void {
    const id = preferredSessionId ?? cardId.value;

    if (!id) {
      if (configurations.value.length === 0) {
        openModulesInstall();
        return;
      }

      directReadOpen.value = true;
      return;
    }

    transferCardId.value = id;
    readOpen.value = true;
  }

  /**
   * Read into a temporary card that is not saved under Preferences.
   */
  async function readIntoGuestCard(request: DirectReadRequest): Promise<void> {
    const guest: GuestRadio = {
      name: request.radioId.name,
      manufacturer: String(request.radioId.manufacturer),
      model: String(request.radioId.model),
      serialPort: request.serialPort,
    };

    if (request.baudRate !== undefined) {
      guest.baudRate = request.baudRate;
    }

    const id = openGuestCard(guest);
    beginTransfer(id);

    try {
      await readFromRadio(request.serialPort, request.radioId, request.baudRate);
    } finally {
      clearTransfer();
    }
  }

  async function readFromRadio(serialPortPath: string, radioId: RadioId, baudRate?: number): Promise<void> {
    const sessionId = actingCardId();

    if (!sessionId) {
      toast.add({
        title: 'No radio open',
        description: 'Add a radio on the Radio page, then read into that card.',
        color: 'warning',
        icon: 'i-lucide-triangle-alert',
      });
      return;
    }

    if (!beginTransferOperation(sessionId, serialPortPath)) {
      return;
    }

    try {
      if (warnIfCatBlocksMemoryTransfer(serialPortPath)) {
        return;
      }

      const saved = boundRadio(sessionId);

      if (saved && saved.model !== String(radioId.model)) {
        toast.add({
          title: 'Wrong radio',
          description: `${saved.name} uses ${saved.manufacturer} ${saved.model}.`,
          color: 'error',
          icon: 'i-lucide-circle-alert',
        });
        return;
      }

      const config = getConfiguration(radioId);

      if (!config) {
        throw new Error(`Radio configuration for ${radioId.model} was not found`);
      }

      await readFromRadioOnSession(sessionId, serialPortPath, radioId, config, baudRate);
    } finally {
      finishTransferOperation(sessionId);
    }
  }

  async function readFromRadioOnSession(
    sessionId: string,
    serialPortPath: string,
    radioId: RadioId,
    config: LoadedRadioConfig,
    baudRate?: number,
  ): Promise<void> {
    clearDriverFirmwareBeforeRead(sessionId);
    const progressIndicator = startProgress('import', sessionId, serialPortPath);
    const { RadioDriver } = await import('@springfield/ham-radio-driver');
    const driver = new RadioDriver(loadedRadioToRadio(config, baudRate), logger, undefined, true);
    let outcome: 'success' | 'canceled' | 'error' = 'success';
    let importedBytes = 0;
    let importedImage: Uint8Array | undefined;

    try {
      const memoryData = await driver.readRadio(serialPortPath, progressIndicator);

      if (memoryData == undefined) {
        outcome = 'canceled';
      } else {
        importedBytes = memoryData.length;
        importedImage = memoryData.slice();
        const undoWarning = await applyLoadedMemory(memoryData, radioId, sessionId, serialPortPath);
        const loaded = readSession(sessionId);
        patchSession(sessionId, {
          memoryFilePath: undefined,
          radioBaseline: importedImage,
          radioBaselineProgram: loaded?.program ? cloneRadioProgram(loaded.program) : undefined,
          backupBaselineStale: false,
        });
        clearBrowserFileHandle();

        if (undoWarning) {
          showRadioErrorToast(toast, logger, {
            title: 'Undo unavailable for this read',
            report: undoWarning,
            color: 'warning',
            icon: 'i-lucide-triangle-alert',
            logMessage: 'Undo snapshot failed after read',
          });
        }

        applyDriverFirmwareAfterRead(sessionId, config, driver);
      }
    } catch (cause) {
      if (isCancelledTransfer(sessionId, cause)) {
        outcome = 'canceled';
      } else {
        outcome = 'error';
        console.error('Failed to read radio', cause);
        const context = radioErrorContextFromRadio('read', 'read radio', {
          radioId,
          cardName: boundRadio(sessionId)?.name,
          config,
          port: serialPortPath,
        });
        await assignProgressError(sessionId, context, cause, 'Failed to read radio', config);
      }
    } finally {
      captureSerialLog(sessionId, driver, 'import', radioId, serialPortPath);
    }

    if (outcome === 'success') {
      if (importedImage) {
        await saveRadioImageBackup(radioId, importedImage, 'read');
      }

      closeProgress(sessionId);
      toast.add({
        title: 'Read from radio',
        description: `${radioId.name} (${importedBytes} bytes)`,
        color: 'success',
        icon: 'i-hambench-radio-read',
      });

      return;
    }

    if (outcome === 'canceled') {
      closeProgress(sessionId);
      toast.add({
        title: 'Read canceled',
        color: 'neutral',
        icon: 'i-lucide-ban',
      });
    }
  }

  /**
   * Open the write dialog unless no memory is loaded.
   */
  function openWriteToRadio(preferredSessionId?: string): void {
    const id = preferredSessionId ?? cardId.value;
    const session = readSession(id);

    if (!session?.memory || !session.activeRadioId) {
      toast.add({
        title: 'Nothing to write',
        description: 'Open a memory file or read from a radio first.',
        color: 'warning',
        icon: 'i-lucide-triangle-alert',
      });
      return;
    }

    if (toastFirmwareWriteBlocked(id)) {
      return;
    }

    transferCardId.value = id;
    writeOpen.value = true;
  }

  function actingCardIsDevFixture(): boolean {
    const id = actingCardId();
    const guest = id ? cards.value.find((card) => card.id === id)?.guest : undefined;
    return isDevFixtureSerialPort(guest?.serialPort);
  }

  function refuseDevFixtureHardware(action: 'write' | 'read'): boolean {
    if (!actingCardIsDevFixture()) {
      return false;
    }

    toast.add({
      title: action === 'write' ? 'Fixture radio was not written' : 'Fixture radio was not read',
      description: 'This stand-in UV-5R never talks to a serial port.',
      color: 'neutral',
      icon: 'i-lucide-radio',
    });
    return true;
  }

  async function writeToRadio(serialPortPath: string, baudRate?: number): Promise<void> {
    if (refuseDevFixtureHardware('write')) {
      return;
    }

    const sessionId = actingCardId();
    const session = readSession(sessionId);

    if (!sessionId || !session?.memory || !session.activeRadioId) {
      toast.add({
        title: 'Nothing to write',
        description: 'Open a memory file or read from a radio first.',
        color: 'warning',
        icon: 'i-lucide-triangle-alert',
      });
      return;
    }

    if (toastFirmwareWriteBlocked(sessionId)) {
      return;
    }

    if (!beginTransferOperation(sessionId, serialPortPath)) {
      return;
    }

    try {
      const radioId = session.activeRadioId;
      const config = getConfiguration(radioId);

      if (warnIfCatBlocksMemoryTransfer(serialPortPath)) {
        return;
      }

      if (!config) {
        throw new Error(`Radio configuration for ${radioId.model} was not found`);
      }

      const write = driverWriteSupport(config);

      if (!write.supported) {
        toast.add({
          title: 'Write not supported',
          description:
            write.reason === 'read-only'
              ? 'This driver is read-only.'
              : `${radioId.name} does not support writing memory to the radio.`,
          color: 'error',
          icon: 'i-lucide-circle-alert',
        });
        return;
      }

      await sessionQueue(sessionId);

      const latest = readSession(sessionId);

      if (!latest?.memory || !latest.activeRadioId) {
        return;
      }

      const imageToWrite = readSession(sessionId)?.memory ?? latest.memory;
      const radio = loadedRadioToRadio(config, baudRate);
      const backupSettings = readRadioImageBackupSettings();
      const needsPrewriteBackup = shouldCaptureRadioImageBackup(backupSettings, isTauriRuntime());
      const baselineReusable = prewriteBackupReusesRadioBaseline(latest.radioBaseline, latest.backupBaselineStale);
      const useChainedBackupWrite =
        needsPrewriteBackup && !baselineReusable && supportsChainedPrewriteBackupWrite(radio);

      let freshPrewriteBackupSaved = false;
      let outcome: WriteAttemptTerminal = 'aborted';
      let writeBytesSent = false;
      let countWriteProgress = false;
      const writtenBytes = imageToWrite.length;
      let serialLoggedDriver: SerialLoggedDriver | undefined;

      const indicateWriteProgress = (indicator: RadioProgressIndicator): RadioProgressIndicator => ({
        get isCanceled() {
          return indicator.isCanceled;
        },
        set isCanceled(value: boolean) {
          indicator.isCanceled = value;
        },
        setValue(value: number) {
          indicator.setValue(value);

          if (countWriteProgress && value > 0) {
            writeBytesSent = true;
          }
        },
      });

      if (useChainedBackupWrite) {
        const progressIndicator = indicateWriteProgress(startProgress('backup', sessionId, serialPortPath));

        try {
          const serialLogger = await chainedPrewriteBackupAndWrite({
            radio,
            serialPortPath,
            writeData: imageToWrite,
            progressIndicator,
            logger,
            enableSerialLogging: true,
            onBackupImageReady: async (backupImage) => {
              // Backup file only. Do not copy this image into radioBaseline:
              // the write may still be canceled or fail.
              const captured = await captureRadioImageBackup({
                settings: backupSettings,
                identity: { manufacturer: radioId.manufacturer, model: String(radioId.model) },
                kind: 'prewrite',
                image: backupImage,
                store: createTauriRadioImageBackupStore(),
                radioTag: radioImageBackupTagFromSession(sessionId, boundRadio(sessionId), radios.value),
              });

              if (captured.status === 'failed') {
                throw new Error(captured.message);
              }

              freshPrewriteBackupSaved = true;
            },
            onWritePhaseStart: () => {
              countWriteProgress = true;
              transfers.value = setRadioTransferKind(transfers.value, sessionId, 'write');
            },
            onWritePhaseEnd: (bytesSent) => {
              if (bytesSent) {
                writeBytesSent = true;
              }
            },
          });

          if (serialLogger) {
            serialLoggedDriver = {
              getSerialLogData: () => serialLogger.getLogData(),
            };
          }

          outcome = isTransferCanceled(sessionId) ? 'canceled' : 'success';
        } catch (cause) {
          if (isCancelledTransfer(sessionId, cause)) {
            outcome = 'canceled';
          } else {
            outcome = 'failed';
            console.error('Failed chained pre-write backup and write', cause);
            await assignWriteProgressError(
              radioId,
              sessionId,
              config,
              serialPortPath,
              cause,
              freshPrewriteBackupSaved || isPostPrewriteBackupWriteError(cause),
            );
          }
        } finally {
          if (serialLoggedDriver) {
            captureSerialLog(sessionId, serialLoggedDriver, 'write', radioId, serialPortPath);
          }
        }
      } else {
        const backup = await preparePrewriteBackup(sessionId, latest, radioId, serialPortPath, config, baudRate);

        if (!backup.ready) {
          return;
        }

        freshPrewriteBackupSaved = backup.freshBackupSaved;
        countWriteProgress = true;
        const progressIndicator = indicateWriteProgress(startProgress('write', sessionId, serialPortPath));
        const { RadioDriver } = await import('@springfield/ham-radio-driver');
        const driver = new RadioDriver(radio, logger, undefined, true);
        serialLoggedDriver = driver;

        try {
          await driver.writeRadio(serialPortPath, imageToWrite, progressIndicator, {
            verify: readWriteVerifyEnabled(),
          });
          outcome = isTransferCanceled(sessionId) ? 'canceled' : 'success';
        } catch (cause) {
          if (isCancelledTransfer(sessionId, cause)) {
            outcome = 'canceled';
          } else {
            outcome = 'failed';
            console.error('Failed to write radio', cause);
            await assignWriteProgressError(
              radioId,
              sessionId,
              config,
              serialPortPath,
              cause,
              freshPrewriteBackupSaved || isPostPrewriteBackupWriteError(cause),
            );
          }
        } finally {
          if (serialLogEntryCount(driver.getSerialLogData()) > 0) {
            writeBytesSent = true;
          }

          captureSerialLog(sessionId, driver, 'write', radioId, serialPortPath);
        }
      }

      const writtenSession = readSession(sessionId);
      const written = writtenSession?.memory ?? imageToWrite;
      const baseline = radioBaselineAfterWriteAttempt({
        previous: {
          image: writtenSession?.radioBaseline,
          program: writtenSession?.radioBaselineProgram,
        },
        terminal: outcome,
        writtenImage: written,
        writtenProgram: writtenSession?.program,
        canceled: isTransferCanceled(sessionId),
      });

      const backupBaselineStale = backupBaselineStaleAfterWrite({
        previouslyStale: Boolean(writtenSession?.backupBaselineStale),
        terminal: outcome,
        bytesSent: writeBytesSent,
      });

      if (baseline.commit && baseline.image) {
        const history = writtenSession?.memoryHistory;

        patchSession(sessionId, {
          radioBaseline: baseline.image,
          radioBaselineProgram: baseline.program,
          backupBaselineStale: false,
          memoryHistory: history ? markRadioMemoryHistoryClean(history) : history,
        });
        closeProgress(sessionId);
        toast.add({
          title: 'Wrote to radio',
          description: `${radioId.name} (${writtenBytes} bytes)`,
          color: 'success',
          icon: 'i-hambench-radio-write',
        });
        return;
      }

      if (backupBaselineStale && !writtenSession?.backupBaselineStale) {
        patchSession(sessionId, { backupBaselineStale: true });
      }

      if (outcome === 'canceled' || isTransferCanceled(sessionId)) {
        closeProgress(sessionId);
        toast.add({
          title: 'Write canceled',
          color: 'neutral',
          icon: 'i-lucide-ban',
        });
      }
    } finally {
      finishTransferOperation(sessionId);
    }
  }

  /**
   * Read the radio into `radioBaseline` without replacing the memory open in the editor.
   * The write review uses that image to show what a write would change.
   */
  async function readRadioForWriteReview(serialPortPath: string, baudRate?: number): Promise<void> {
    if (refuseDevFixtureHardware('read')) {
      return;
    }

    const sessionId = actingCardId();
    const session = readSession(sessionId);

    if (!sessionId || !session?.activeRadioId || !session.memory) {
      toast.add({
        title: 'Nothing to compare',
        description: 'Open a memory file or read from a radio first.',
        color: 'warning',
        icon: 'i-lucide-triangle-alert',
      });
      return;
    }

    if (!beginTransferOperation(sessionId, serialPortPath)) {
      return;
    }

    try {
    if (warnIfCatBlocksMemoryTransfer(serialPortPath)) {
      return;
    }

    const radioId = session.activeRadioId;
    const config = getConfiguration(radioId);

    if (!config?.readMemory) {
      toast.add({
        title: 'Read not supported',
        description: `${radioId.name} does not support reading memory from the radio.`,
        color: 'error',
        icon: 'i-lucide-circle-alert',
      });
      return;
    }

    await sessionQueue(sessionId);

    clearDriverFirmwareBeforeRead(sessionId);
    const progressIndicator = startProgress('import', sessionId, serialPortPath);
    const { RadioDriver } = await import('@springfield/ham-radio-driver');
    const driver = new RadioDriver(loadedRadioToRadio(config, baudRate), logger, undefined, true);

    try {
      const memoryData = await driver.readRadio(serialPortPath, progressIndicator);
      closeProgress(sessionId);

      if (memoryData == undefined) {
        captureSerialLog(sessionId, driver, 'import', radioId, serialPortPath);
        toast.add({
          title: 'Read canceled',
          description: 'The loaded memory was not compared.',
          color: 'neutral',
          icon: 'i-lucide-ban',
        });
        return;
      }

      if (memoryData.length === 0) {
        captureSerialLog(sessionId, driver, 'import', radioId, serialPortPath);
        toast.add({
          title: 'Could not read radio',
          description: 'The radio returned an empty memory image.',
          color: 'error',
          icon: 'i-lucide-circle-alert',
        });
        return;
      }

      const radioBaselineProgram = decodeRadioBaseline({
        channels: [],
        activeRadioId: radioId,
        radioBaseline: memoryData,
      });
      patchSession(sessionId, {
        radioBaseline: memoryData.slice(),
        radioBaselineProgram: radioBaselineProgram ? cloneRadioProgram(radioBaselineProgram) : undefined,
        backupBaselineStale: false,
      });
      captureSerialLog(sessionId, driver, 'import', radioId, serialPortPath);
      applyDriverFirmwareAfterRead(sessionId, config, driver);
      toast.add({
        title: 'Read radio',
        description: 'Review compares the loaded memory with this image.',
        color: 'success',
        icon: 'i-hambench-radio-read',
      });
    } catch (cause) {
      closeProgress(sessionId);

      if (isCancelledTransfer(sessionId, cause)) {
        captureSerialLog(sessionId, driver, 'import', radioId, serialPortPath);
        toast.add({
          title: 'Read canceled',
          description: 'The loaded memory was not compared.',
          color: 'neutral',
          icon: 'i-lucide-ban',
        });
        return;
      }

      captureSerialLog(sessionId, driver, 'import', radioId, serialPortPath);
      const context = radioErrorContextFromRadio('write', 'read for review', {
        radioId,
        cardName: boundRadio(sessionId)?.name,
        config,
        port: serialPortPath,
      });
      const report = await createRadioErrorReport(context, cause);
      showRadioErrorToast(toast, logger, {
        title: 'Could not read radio',
        report,
        logMessage: 'Failed to read radio for write review',
      });
    }
    } finally {
      finishTransferOperation(sessionId);
    }
  }

  type MenuCaptureReadAttemptOutcome =
    | { ok: true; image: Uint8Array }
    | { ok: false; cancelled?: boolean; error?: string; retryable: boolean; cause?: unknown };

  async function executeMenuCaptureDriverRead(
    sessionId: string,
    serialPortPath: string,
    baudRate: number | undefined,
    progressIndicator: RadioProgressIndicator,
  ): Promise<MenuCaptureReadAttemptOutcome> {
    const session = readSession(sessionId);
    const radioId = radioIdForMenuCaptureSession(
      session?.activeRadioId,
      boundRadio(sessionId)?.model,
      configurations.value,
    );

    if (!radioId) {
      return { ok: false, error: 'Radio driver is not available', retryable: false };
    }

    const config = getConfiguration(radioId);

    if (!config?.readMemory) {
      return { ok: false, error: 'This driver cannot read memory from the radio', retryable: false };
    }

    const { RadioDriver } = await import('@springfield/ham-radio-driver');
    const driver = new RadioDriver(loadedRadioToRadio(config, baudRate), logger, undefined, true);

    try {
      const memoryData = await driver.readRadio(serialPortPath, progressIndicator);

      if (memoryData == undefined || memoryData.length === 0) {
        captureSerialLog(sessionId, driver, 'import', radioId, serialPortPath);
        return { ok: false, error: 'Menu capture read returned no data', retryable: true };
      }

      captureSerialLog(sessionId, driver, 'import', radioId, serialPortPath);
      applyDriverFirmwareAfterRead(sessionId, config, driver);
      return { ok: true, image: memoryData.slice() };
    } catch (cause) {
      captureSerialLog(sessionId, driver, 'import', radioId, serialPortPath);

      if (isCancelledTransfer(sessionId, cause)) {
        return { ok: false, cancelled: true, retryable: false, cause };
      }

      const { isRetryableMenuCaptureReadError, menuCaptureReadErrorMessage } = await import('~/utils/menu-capture-restore');

      return {
        ok: false,
        error: menuCaptureReadErrorMessage(cause),
        retryable: isRetryableMenuCaptureReadError(cause),
        cause,
      };
    }
  }

  /**
   * Read the radio for menu capture without loading bytes into the editor memory.
   */
  async function readRadioImageForMenuCaptureAttempt(
    sessionId: string,
    serialPortPath: string,
    baudRate?: number,
  ): Promise<MenuCaptureReadAttemptOutcome> {
    if (refuseDevFixtureHardware('read')) {
      return { ok: false, error: 'Hardware reads are disabled in this dev fixture', retryable: false };
    }

    if (!beginTransferOperation(sessionId, serialPortPath)) {
      return { ok: false, error: 'Another transfer is using this port', retryable: false };
    }

    if (warnIfCatBlocksMemoryTransfer(serialPortPath)) {
      finishTransferOperation(sessionId);
      return { ok: false, error: 'CAT is using this port', retryable: false };
    }

    clearDriverFirmwareBeforeRead(sessionId);
    const progressIndicator = startProgress('capture', sessionId, serialPortPath);

    try {
      const attempt = await executeMenuCaptureDriverRead(sessionId, serialPortPath, baudRate, progressIndicator);
      closeProgress(sessionId);
      return attempt;
    } catch (cause) {
      closeProgress(sessionId);
      throw cause;
    } finally {
      finishTransferOperation(sessionId);
    }
  }

  async function readRadioImageForMenuCapture(
    sessionId: string,
    serialPortPath: string,
    baudRate?: number,
    options?: { showErrorToast?: boolean; waitForCloneRestart?: boolean },
  ): Promise<Uint8Array | undefined | import('~/utils/menu-capture-restore').MenuCaptureRestoreReadResult> {
    if (options?.waitForCloneRestart) {
      return readRadioImageForMenuCaptureRestoreVerify(sessionId, serialPortPath, baudRate);
    }

    const attempt = await readRadioImageForMenuCaptureAttempt(sessionId, serialPortPath, baudRate);

    if (attempt.ok) {
      return attempt.image;
    }

    if (options?.showErrorToast !== false && attempt.error && !attempt.cancelled) {
      const session = readSession(sessionId);
      const radioId = radioIdForMenuCaptureSession(
        session?.activeRadioId,
        boundRadio(sessionId)?.model,
        configurations.value,
      );

      if (!radioId) {
        return undefined;
      }

      const config = getConfiguration(radioId);

      const report = await createRadioErrorReport(
        radioErrorContextFromRadio('read', 'menu capture read', {
          radioId,
          cardName: boundRadio(sessionId)?.name,
          config,
          port: serialPortPath,
        }),
        attempt.cause ?? new Error(attempt.error),
      );
      showRadioErrorToast(toast, logger, {
        title: 'Could not read radio',
        report,
        logMessage: 'Failed menu capture read',
      });
    }

    return undefined;
  }

  /**
   * Post-restore verification read: wait for CDC reboot, retry transient failures, toast once on final error.
   */
  async function readRadioImageForMenuCaptureRestoreVerify(
    sessionId: string,
    serialPortPath: string,
    baudRate?: number,
  ): Promise<import('~/utils/menu-capture-restore').MenuCaptureRestoreReadResult> {
    if (refuseDevFixtureHardware('read')) {
      return { error: 'Hardware reads are disabled in this dev fixture' };
    }

    if (!beginTransferOperation(sessionId, serialPortPath)) {
      return { error: 'Another transfer is using this port' };
    }

    if (warnIfCatBlocksMemoryTransfer(serialPortPath)) {
      finishTransferOperation(sessionId);
      return { error: 'CAT is using this port' };
    }

    clearDriverFirmwareBeforeRead(sessionId);
    const progressIndicator = startProgress('capture', sessionId, serialPortPath);
    const { waitForProgrammingPortAfterCloneExit } = await import('~/utils/serial-port-reconnect');
    const { retryMenuCaptureRestoreRead } = await import('~/utils/menu-capture-restore');

    let lastError: string | undefined;

    try {
      const result = await retryMenuCaptureRestoreRead(
        async () => {
          const attempt = await executeMenuCaptureDriverRead(sessionId, serialPortPath, baudRate, progressIndicator);

          if (attempt.ok) {
            return attempt.image;
          }

          if (attempt.cancelled) {
            lastError = 'Menu capture read canceled';
            throw new Error(lastError);
          }

          lastError = attempt.error;
          if (attempt.retryable && attempt.error) {
            throw new Error(attempt.error);
          }

          return undefined;
        },
        () => lastError,
        {
          shouldAbort: () => isTransferCanceled(sessionId),
          beforeFirstRead: () => waitForProgrammingPortAfterCloneExit(serialPortPath),
        },
      );

      if ('error' in result && result.error && !isTransferCanceled(sessionId)) {
        const session = readSession(sessionId);
        const radioId = radioIdForMenuCaptureSession(
          session?.activeRadioId,
          boundRadio(sessionId)?.model,
          configurations.value,
        );

        if (radioId) {
          const config = getConfiguration(radioId);

          const report = await createRadioErrorReport(
            radioErrorContextFromRadio('read', 'menu capture read', {
              radioId,
              cardName: boundRadio(sessionId)?.name,
              config,
              port: serialPortPath,
            }),
            new Error(result.error),
          );
          showRadioErrorToast(toast, logger, {
            title: 'Could not read radio',
            report,
            logMessage: 'Failed menu capture read',
          });
        }
      }

      return result;
    } finally {
      closeProgress(sessionId);
      finishTransferOperation(sessionId);
    }
  }

  /**
   * Write a specific raw image during menu capture restore. Does not use editor memory.
   */
  async function writeRadioImageForMenuCapture(
    sessionId: string,
    serialPortPath: string,
    image: Uint8Array,
    baudRate?: number,
    options?: { preRestoreBackupImage?: Uint8Array },
  ): Promise<boolean> {
    if (refuseDevFixtureHardware('write')) {
      return false;
    }

    const editorSession = readSession(sessionId);
    const radioId = radioIdForMenuCaptureSession(
      editorSession?.activeRadioId,
      boundRadio(sessionId)?.model,
      configurations.value,
    );

    if (!radioId) {
      toast.add({
        title: 'Could not restore radio',
        description: 'Install the driver for this radio under Preferences → Drivers.',
        color: 'error',
        icon: 'i-lucide-circle-alert',
      });
      return false;
    }

    if (toastFirmwareWriteBlocked(sessionId)) {
      return false;
    }

    if (!beginTransferOperation(sessionId, serialPortPath)) {
      return false;
    }

    if (warnIfCatBlocksMemoryTransfer(serialPortPath)) {
      finishTransferOperation(sessionId);
      return false;
    }

    const config = getConfiguration(radioId);

    const write = config ? driverWriteSupport(config) : { supported: false as const };

    if (!write.supported) {
      finishTransferOperation(sessionId);
      toast.add({
        title: 'Could not restore radio',
        description:
          write.reason === 'read-only'
            ? 'This driver is read-only.'
            : 'This driver cannot write memory back to the radio.',
        color: 'error',
        icon: 'i-lucide-circle-alert',
      });
      return false;
    }

  try {
    const backupSession = editorSession ?? emptyRadioCardSession();
    const backup =
      options?.preRestoreBackupImage && options.preRestoreBackupImage.length > 0
        ? await persistPrewriteBackupImage(
            sessionId,
            radioId,
            serialPortPath,
            config,
            options.preRestoreBackupImage,
            true,
          )
        : await preparePrewriteBackup(
            sessionId,
            { ...backupSession, radioBaseline: undefined, backupBaselineStale: true },
            radioId,
            serialPortPath,
            config,
            baudRate,
          );

    if (!backup.ready) {
      finishTransferOperation(sessionId);
      return false;
    }

    const progressIndicator = startProgress('write', sessionId, serialPortPath);
    const { RadioDriver } = await import('@springfield/ham-radio-driver');
    const driver = new RadioDriver(loadedRadioToRadio(config, baudRate), logger, undefined, true);

    try {
      await driver.writeRadio(serialPortPath, image, progressIndicator, {
        verify: readWriteVerifyEnabled(),
      });
      closeProgress(sessionId);
      captureSerialLog(sessionId, driver, 'write', radioId, serialPortPath);
      return !isTransferCanceled(sessionId);
    } catch (cause) {
      closeProgress(sessionId);
      captureSerialLog(sessionId, driver, 'write', radioId, serialPortPath);

      if (!isCancelledTransfer(sessionId, cause)) {
        await assignWriteProgressError(radioId, sessionId, config, serialPortPath, cause, backup.freshBackupSaved);
      }

      return false;
    }
  } finally {
    finishTransferOperation(sessionId);
  }
  }

  /**
   * After menu capture verification, align the card programming session with the radio.
   */
  async function refreshCardMemoryFromVerifiedCapture(
    sessionId: string,
    image: Uint8Array,
    serialPortPath: string,
  ): Promise<void> {
    const session = readSession(sessionId);
    const radioId = radioIdForMenuCaptureSession(
      session?.activeRadioId,
      boundRadio(sessionId)?.model,
      configurations.value,
    );

    if (!radioId) {
      return;
    }

    const undoWarning = await applyLoadedMemory(image, radioId, sessionId, serialPortPath);
    const loaded = readSession(sessionId);
    patchSession(sessionId, {
      memoryFilePath: undefined,
      radioBaseline: image.slice(),
      radioBaselineProgram: loaded?.program ? cloneRadioProgram(loaded.program) : undefined,
      backupBaselineStale: false,
    });
    clearBrowserFileHandle();

    if (undoWarning) {
      showRadioErrorToast(toast, logger, {
        title: 'Undo unavailable after restore',
        report: undoWarning,
        color: 'warning',
        icon: 'i-lucide-triangle-alert',
        logMessage: 'Undo snapshot failed after menu capture restore',
      });
    }
  }

  /**
   * Save the image currently on the radio before replacing it.
   *
   * Uses the last successful download or write when that still describes the
   * radio. Reads the radio again when that image is missing or marked stale
   * by a write that stopped after sending bytes. Returns false when the operator
   * stops the write because that backup could not be made.
   */
  async function persistPrewriteBackupImage(
    sessionId: string,
    radioId: RadioId,
    serialPortPath: string,
    config: LoadedRadioConfig,
    image: Uint8Array,
    freshBackupSaved: boolean,
  ): Promise<{ ready: boolean; freshBackupSaved: boolean }> {
    const settings = readRadioImageBackupSettings();

    if (!shouldCaptureRadioImageBackup(settings, isTauriRuntime())) {
      return { ready: true, freshBackupSaved: false };
    }

    const captured = await captureRadioImageBackup({
      settings,
      identity: { manufacturer: radioId.manufacturer, model: String(radioId.model) },
      kind: 'prewrite',
      image,
      store: createTauriRadioImageBackupStore(),
      radioTag: radioImageBackupTagFromSession(sessionId, boundRadio(sessionId), radios.value),
    });

    if (captured.status !== 'failed') {
      return { ready: true, freshBackupSaved };
    }

    logger.error(`Failed to back up radio image before write: ${captured.message}`);
    startProgress('backup', sessionId, serialPortPath);
    await assignProgressError(
      sessionId,
      radioErrorContextFromRadio('backup', 'save backup file', {
        radioId,
        cardName: boundRadio(sessionId)?.name,
        config,
        port: serialPortPath,
      }),
      new Error(captured.message),
      'Failed to back up radio image before write',
    );
    const choice = await waitForBackupFailureDecision(sessionId);
    transfers.value = setRadioTransferError(transfers.value, sessionId, null);

    if (choice === 'abort') {
      closeProgress(sessionId);
      notifyWriteCanceledForBackupFailure();
      return { ready: false, freshBackupSaved: false };
    }

    return { ready: true, freshBackupSaved: false };
  }

  async function preparePrewriteBackup(
    sessionId: string,
    session: RadioCardSession,
    radioId: RadioId,
    serialPortPath: string,
    config: LoadedRadioConfig,
    baudRate?: number,
  ): Promise<{ ready: boolean; freshBackupSaved: boolean }> {
    const settings = readRadioImageBackupSettings();

    if (!shouldCaptureRadioImageBackup(settings, isTauriRuntime())) {
      return { ready: true, freshBackupSaved: false };
    }

    const usedBaseline = prewriteBackupReusesRadioBaseline(session.radioBaseline, session.backupBaselineStale);
    const image = await prewriteBackupImage(sessionId, session, radioId, serialPortPath, config, baudRate);

    if (image === 'abort') {
      return { ready: false, freshBackupSaved: false };
    }

    if (image === 'skip') {
      return { ready: true, freshBackupSaved: false };
    }

    return persistPrewriteBackupImage(sessionId, radioId, serialPortPath, config, image, !usedBaseline);
  }

  /**
   * Bytes already known to be on the radio, or a fresh read when they are not.
   * A stale baseline is not reused: a partial write may have changed the radio.
   */
  async function prewriteBackupImage(
    sessionId: string,
    session: RadioCardSession,
    radioId: RadioId,
    serialPortPath: string,
    config: LoadedRadioConfig,
    baudRate?: number,
  ): Promise<Uint8Array | 'skip' | 'abort'> {
    if (prewriteBackupReusesRadioBaseline(session.radioBaseline, session.backupBaselineStale)) {
      return session.radioBaseline!.slice();
    }

    return readRadioImageForBackup(sessionId, radioId, serialPortPath, config, baudRate);
  }

  /**
   * Read the radio without replacing the image loaded in the editor.
   *
   * Returns image bytes to save, `skip` when the write may continue without a
   * backup, or `abort` when the write should stop.
   */
  async function readRadioImageForBackup(
    sessionId: string,
    radioId: RadioId,
    serialPortPath: string,
    config: LoadedRadioConfig,
    baudRate?: number,
  ): Promise<Uint8Array | 'skip' | 'abort'> {
    clearDriverFirmwareBeforeRead(sessionId);
    const progressIndicator = startProgress('backup', sessionId, serialPortPath);
    const { RadioDriver } = await import('@springfield/ham-radio-driver');
    const driver = new RadioDriver(loadedRadioToRadio(config, baudRate), logger, undefined, true);

    try {
      const memoryData = await driver.readRadio(serialPortPath, progressIndicator);

      if (memoryData == undefined) {
        closeProgress(sessionId);
        captureSerialLog(sessionId, driver, 'import', radioId, serialPortPath);
        toast.add({
          title: 'Backup canceled',
          description: 'The radio was not written.',
          color: 'neutral',
          icon: 'i-lucide-ban',
        });
        return 'abort';
      }

      if (memoryData.length === 0) {
        await assignProgressError(
          sessionId,
          radioErrorContextFromRadio('backup', 'read radio for backup', {
            radioId,
            cardName: boundRadio(sessionId)?.name,
            config,
            port: serialPortPath,
          }),
          new Error('The radio returned an empty memory image.'),
          'Backup read returned empty image',
        );
        captureSerialLog(sessionId, driver, 'import', radioId, serialPortPath);
        const choice = await waitForBackupFailureDecision(sessionId);
        transfers.value = setRadioTransferError(transfers.value, sessionId, null);

        if (choice === 'abort') {
          closeProgress(sessionId);
        }

        return choice === 'skip' ? 'skip' : 'abort';
      }

      captureSerialLog(sessionId, driver, 'import', radioId, serialPortPath);
      applyDriverFirmwareAfterRead(sessionId, config, driver);
      closeProgress(sessionId);
      return memoryData.slice();
    } catch (cause) {
      if (isCancelledTransfer(sessionId, cause)) {
        closeProgress(sessionId);
        captureSerialLog(sessionId, driver, 'import', radioId, serialPortPath);
        toast.add({
          title: 'Backup canceled',
          description: 'The radio was not written.',
          color: 'neutral',
          icon: 'i-lucide-ban',
        });
        return 'abort';
      }

      captureSerialLog(sessionId, driver, 'import', radioId, serialPortPath);
      await assignProgressError(
        sessionId,
        radioErrorContextFromRadio('backup', 'read radio for backup', {
          radioId,
          cardName: boundRadio(sessionId)?.name,
          config,
          port: serialPortPath,
        }),
        cause,
        'Failed to read radio for backup',
      );
      const choice = await waitForBackupFailureDecision(sessionId);
      transfers.value = setRadioTransferError(transfers.value, sessionId, null);

      if (choice === 'abort') {
        closeProgress(sessionId);
      }

      return choice === 'skip' ? 'skip' : 'abort';
    }
  }

  async function saveRadioImageBackup(
    radioId: RadioId,
    image: Uint8Array,
    kind: 'read' | 'prewrite',
  ): Promise<RadioImageBackupCapture> {
    const settings = readRadioImageBackupSettings();

    if (!shouldCaptureRadioImageBackup(settings, isTauriRuntime())) {
      return { status: 'skipped' };
    }

    const sessionId = actingCardId();
    const captured = await captureRadioImageBackup({
      settings,
      identity: { manufacturer: String(radioId.manufacturer), model: String(radioId.model) },
      kind,
      image,
      store: createTauriRadioImageBackupStore(),
      radioTag: sessionId
        ? radioImageBackupTagFromSession(sessionId, boundRadio(sessionId), radios.value)
        : undefined,
    });

    if (captured.status === 'saved' && kind === 'read') {
      readBackupSaved.value = { fileName: captured.fileName };
    }

    if (captured.status !== 'failed') {
      return captured;
    }

    logger.error(`Failed to back up radio image: ${captured.message}`);
    toast.add({
      title: kind === 'read' ? 'Read from radio without a backup' : 'Backup was not saved',
      description: captured.message,
      color: 'warning',
      icon: 'i-lucide-triangle-alert',
    });
    return captured;
  }

  async function updateSettings(nextSettings: RadioSettings): Promise<void> {
    if (!program.value || !memory.value || !activeRadioId.value) {
      return;
    }

    persistProgram({
      ...program.value,
      settings: nextSettings,
    });
  }

  async function updateChannel(channelNumber: number, patch: ChannelPatch): Promise<void> {
    if (!program.value || !memory.value || !activeRadioId.value) {
      return;
    }

    const nameMaxLength = channelNameMaxLength(settingsMemoryMap.value);
    persistProgram({
      ...program.value,
      channels: program.value.channels.map((programmed) => {
        if (programmed.channelNumber !== channelNumber) {
          return programmed;
        }

        return applyChannelPatch(programmed, patch, { nameMaxLength });
      }),
    });
  }

  async function addChannel(programmed: RadioProgrammedChannel): Promise<boolean> {
    if (!program.value || !memory.value || !activeRadioId.value) {
      toast.add({
        title: 'Nothing to add to',
        description: 'Open a memory file or read from a radio first.',
        color: 'warning',
        icon: 'i-lucide-triangle-alert',
      });
      return false;
    }

    const memoryMap = settingsMemoryMap.value;
    const isSpecial = isSpecialChannelIndex(memoryMap, programmed.channelNumber);
    const capacity = isSpecial ? channelRecordCapacity(memoryMap) : channelCapacity(memoryMap);

    if (programmed.channelNumber < 0 || programmed.channelNumber >= capacity || (!isSpecial && !isRegularChannelIndex(memoryMap, programmed.channelNumber))) {
      toast.add({
        title: 'Cannot add channel',
        description: 'That memory slot is outside this radio\'s channel range.',
        color: 'error',
        icon: 'i-lucide-circle-alert',
      });
      return false;
    }

    if (program.value.channels.some((channel) => channel.channelNumber === programmed.channelNumber)) {
      toast.add({
        title: 'Slot in use',
        description: `Memory slot ${memoryMapChannelDisplayLabel(memoryMap, programmed.channelNumber)} is already programmed.`,
        color: 'error',
        icon: 'i-lucide-circle-alert',
      });
      return false;
    }

    persistProgram({
      ...program.value,
      channels: [...program.value.channels, programmed].sort((left, right) => left.channelNumber - right.channelNumber),
    });

    toast.add({
      title: 'Channel added',
      description: `Memory slot ${memoryMapChannelDisplayLabel(settingsMemoryMap.value, programmed.channelNumber)} was added to the loaded image.`,
      color: 'success',
      icon: 'i-lucide-plus',
    });
    return true;
  }

  async function commitProgramChannels(
    channels: RadioProgrammedChannel[],
    sessionId?: string,
    options?: { title?: string; description?: string },
  ): Promise<void> {
    const id = sessionId ?? cardId.value;
    const session = readSession(id);

    if (!id || !session?.program || !session.memory || !session.activeRadioId) {
      return;
    }

    persistProgram(
      {
        ...session.program,
        channels: [...channels].sort((left, right) => left.channelNumber - right.channelNumber),
      },
      id,
    );

    if (options?.title) {
      toast.add({
        title: options.title,
        description: options.description,
        color: 'success',
        icon: 'i-lucide-check',
      });
    }
  }

  async function addChannels(programmed: RadioProgrammedChannel[], sessionId?: string): Promise<number> {
    const id = sessionId ?? cardId.value;
    const session = readSession(id);

    if (!id || !session?.program || !session.memory || !session.activeRadioId) {
      toast.add({
        title: 'Nothing to add to',
        description: 'Open a memory file or read from a radio first.',
        color: 'warning',
        icon: 'i-lucide-triangle-alert',
      });
      return 0;
    }

    if (programmed.length === 0) {
      return 0;
    }

    const capacity = channelCapacity(session.settingsMemoryMap);
    const occupied = new Set(session.program.channels.map((channel) => channel.channelNumber));
    const accepted = programmed.filter((channel) => {
      return channel.channelNumber >= 0 && channel.channelNumber < capacity && !occupied.has(channel.channelNumber);
    });

    if (accepted.length === 0) {
      toast.add({
        title: 'Could not add channels',
        description: 'No unused memory slots were available.',
        color: 'error',
        icon: 'i-lucide-circle-alert',
      });
      return 0;
    }

    persistProgram(
      {
        ...session.program,
        channels: [...session.program.channels, ...accepted].sort(
          (left, right) => left.channelNumber - right.channelNumber,
        ),
      },
      id,
    );

    const first = accepted[0]!.channelNumber;
    const last = accepted[accepted.length - 1]!.channelNumber;
    const radioName = boundRadio(id)?.name ?? session.activeRadioId.name;
    const map = session.settingsMemoryMap;
    const slotLabel =
      accepted.length === 1
        ? `memory slot ${memoryMapChannelDisplayLabel(map, first)}`
        : `memory slots ${memoryMapChannelDisplayLabel(map, first)} to ${memoryMapChannelDisplayLabel(map, last)}`;

    toast.add({
      title: accepted.length === 1 ? 'Channel added' : 'Channels added',
      description: `${accepted.length === 1 ? '1 channel' : `${accepted.length} channels`} added to ${radioName} in ${slotLabel}.`,
      color: 'success',
      icon: 'i-lucide-plus',
    });
    return accepted.length;
  }

  async function reorderChannels(fromIndex: number, toIndex: number): Promise<Map<number, number>> {
    if (!program.value || !memory.value || !activeRadioId.value) {
      return new Map();
    }

    const memoryMap = settingsMemoryMap.value;
    const regular = program.value.channels.filter((channel) => isRegularChannelIndex(memoryMap, channel.channelNumber));
    const specials = program.value.channels.filter((channel) => isSpecialChannelIndex(memoryMap, channel.channelNumber));
    const result = reorderProgrammedChannels(regular, fromIndex, toIndex, channelCapacity(memoryMap));

    if (result.previousToNext.size === 0) {
      return result.previousToNext;
    }

    persistProgram({
      ...program.value,
      channels: [...result.channels, ...specials].sort((left, right) => left.channelNumber - right.channelNumber),
    });

    return result.previousToNext;
  }

  async function moveChannel(fromNumber: number, toNumber: number): Promise<Map<number, number>> {
    if (!program.value || !memory.value || !activeRadioId.value) {
      return new Map();
    }

    const memoryMap = settingsMemoryMap.value;
    const capacity = channelCapacity(memoryMap);
    const capacityRefusal = hasMemoryMapSpecialChannels(memoryMap) ? 'specials-boundary' : 'default';
    const result = moveProgrammedChannel(
      program.value.channels,
      fromNumber,
      toNumber,
      capacity,
      capacityRefusal,
      memoryMap,
    );

    if (result.refused) {
      toast.add({
        title: 'Cannot move channel',
        description: result.refused,
        color: 'error',
        icon: 'i-lucide-circle-alert',
      });

      return new Map();
    }

    if (result.previousToNext.size === 0) {
      return result.previousToNext;
    }

    persistProgram({
      ...program.value,
      channels: result.channels,
    });

    const map = settingsMemoryMap.value;
    const shiftedSlots = [...result.previousToNext.entries()]
      .filter(([previous]) => previous !== fromNumber)
      .map(
        ([previous, next]) =>
          `${memoryMapChannelDisplayLabel(map, previous)}→${memoryMapChannelDisplayLabel(map, next)}`,
      )
      .join(', ');

    toast.add({
      title: result.previousToNext.size > 1 ? 'Channel moved; others shifted' : 'Channel moved',
      description:
        result.previousToNext.size > 1
          ? `Memory slot ${memoryMapChannelDisplayLabel(map, fromNumber)} is now slot ${memoryMapChannelDisplayLabel(map, toNumber)}. Shifted: ${shiftedSlots}.`
          : `Memory slot ${memoryMapChannelDisplayLabel(map, fromNumber)} is now memory slot ${memoryMapChannelDisplayLabel(map, toNumber)}.`,
      color: 'success',
      icon: 'i-lucide-arrow-right',
    });

    return result.previousToNext;
  }

  async function moveChannels(fromNumbers: number[], toNumber: number): Promise<Map<number, number>> {
    if (!program.value || !memory.value || !activeRadioId.value || fromNumbers.length === 0) {
      return new Map();
    }

    const memoryMap = settingsMemoryMap.value;
    const capacity = channelCapacity(memoryMap);
    const capacityRefusal = hasMemoryMapSpecialChannels(memoryMap) ? 'specials-boundary' : 'default';
    const result = moveProgrammedChannels(
      program.value.channels,
      fromNumbers,
      toNumber,
      capacity,
      capacityRefusal,
      memoryMap,
    );

    if (result.refused) {
      toast.add({
        title: fromNumbers.length === 1 ? 'Cannot move channel' : 'Cannot move channels',
        description: result.refused,
        color: 'error',
        icon: 'i-lucide-circle-alert',
      });

      return new Map();
    }

    if (result.previousToNext.size === 0) {
      return result.previousToNext;
    }

    persistProgram({
      ...program.value,
      channels: result.channels,
    });

    const movedCount = fromNumbers.length;
    const destinations = fromNumbers
      .map((fromNumber) => result.previousToNext.get(fromNumber))
      .filter((slot): slot is number => slot !== undefined);
    const first = destinations[0];
    const last = destinations[destinations.length - 1];

    const map = settingsMemoryMap.value;
    toast.add({
      title: movedCount === 1 ? 'Channel moved' : 'Channels moved',
      description:
        movedCount === 1
          ? `Memory slot ${memoryMapChannelDisplayLabel(map, fromNumbers[0]!)} is now memory slot ${memoryMapChannelDisplayLabel(map, first!)}.`
          : `${movedCount} channels now occupy memory slots ${memoryMapChannelDisplayLabel(map, first!)} to ${memoryMapChannelDisplayLabel(map, last!)}.`,
      color: 'success',
      icon: 'i-lucide-arrow-right',
    });

    return result.previousToNext;
  }

  async function removeChannels(channelNumbers: number[], sessionId?: string): Promise<void> {
    const id = sessionId ?? cardId.value;
    const session = readSession(id);

    if (!id || !session?.program || !session.memory || !session.activeRadioId || channelNumbers.length === 0) {
      return;
    }

    const remove = new Set(channelNumbers);
    persistProgram(
      {
        ...session.program,
        channels: session.program.channels.filter((channel) => !remove.has(channel.channelNumber)),
      },
      id,
    );

    const map = readSession(id)?.settingsMemoryMap;
    toast.add({
      title: channelNumbers.length === 1 ? 'Channel removed' : 'Channels removed',
      description:
        channelNumbers.length === 1
          ? `Memory slot ${memoryMapChannelDisplayLabel(map, channelNumbers[0]!)} was cleared in the loaded image.`
          : `${channelNumbers.length} memory slots were cleared in the loaded image.`,
      color: 'success',
      icon: 'i-lucide-trash-2',
    });
  }

  function persistProgram(
    nextProgram: RadioProgram,
    sessionId?: string,
    options: { recordHistory?: boolean } = {},
  ): void {
    const id = sessionId ?? cardId.value;

    if (!id) {
      return;
    }

    const session = readSession(id);
    const recordHistory = options.recordHistory ?? true;
    const previousProgram = session?.program;

    patchSession(id, {
      program: nextProgram,
      channels: rowsFromProgram(nextProgram),
    });

    if (recordHistory && previousProgram) {
      try {
        const memoryHistory = recordRadioMemoryEdit(
          session?.memoryHistory ?? createRadioMemoryHistory(previousProgram),
          nextProgram,
          session?.settingsMemoryMap,
        );
        patchSession(id, { memoryHistory });
      } catch (cause) {
        logger.withError(cause).error('Failed to record radio memory history');
      }
    }

    const queued = sessionQueue(id)
      .then(async () => {
        const session = readSession(id);

        if (!session?.program || !session.memory || !session.activeRadioId) {
          return;
        }

        const codec = await getCodec(session.activeRadioId);

        if (!codec) {
          return;
        }

        const memoryMap = session.settingsMemoryMap;
        const memoryConfig = configurations.value.find((config) => config.id.model === session.activeRadioId!.model)
          ?.memoryConfig;

        if (memoryMap && memoryConfig && hasMemoryMapSpecialChannels(memoryMap) && session.memory) {
          const contents = encodeRadioProgramPreservingSpecialSlots(
            memoryMap,
            cloneRadioProgram(session.program),
            new Uint8Array(session.memory),
            memoryConfig,
          );
          patchSession(id, { memory: contents });
        } else {
          const encoded = codec.encode(cloneRadioProgram(session.program), {
            radioModel: session.activeRadioId.model,
            contents: session.memory,
          });

          patchSession(id, { memory: encoded.contents });
        }
      })
      .catch((cause) => {
        logger.withError(cause).error('Failed to encode radio program');
      });

    cardPersistQueues.set(id, queued);
  }

  function undoMemoryEdit(sessionId?: string): void {
    const id = sessionId ?? cardId.value;
    const session = readSession(id);

    if (!session?.memoryHistory) {
      return;
    }

    const { history, program } = undoRadioMemoryHistory(session.memoryHistory);

    if (!program) {
      return;
    }

    patchSession(id, { memoryHistory: history });
    persistProgram(program, id, { recordHistory: false });
  }

  function redoMemoryEdit(sessionId?: string): void {
    const id = sessionId ?? cardId.value;
    const session = readSession(id);

    if (!session?.memoryHistory) {
      return;
    }

    const { history, program } = redoRadioMemoryHistory(session.memoryHistory);

    if (!program) {
      return;
    }

    patchSession(id, { memoryHistory: history });
    persistProgram(program, id, { recordHistory: false });
  }

  function cancelTransfer(): void {
    const id = progressCardId.value;

    if (!id) {
      return;
    }

    transfers.value = cancelRadioTransfer(transfers.value, id);
  }

  function captureSerialLog(
    sessionId: string,
    driver: SerialLoggedDriver,
    operation: SerialLogOperation,
    radioId: RadioId,
    serialPortPath: string,
  ): void {
    const session = readSession(sessionId);
    const incoming = snapshotFromDriverSerialLog(operation, radioId, serialPortPath, driver.getSerialLogData());
    const merged = mergeSessionSerialLog(session?.serialLog, incoming);

    if (merged) {
      patchSession(sessionId, { serialLog: merged });
    }
  }

  async function saveProgressSerialLog(): Promise<void> {
    const captured = progressSerialLog.value;

    if (!captured) {
      toast.add({
        title: 'No serial log',
        description: 'Read from or write to a radio first.',
        color: 'warning',
        icon: 'i-lucide-triangle-alert',
      });
      return;
    }

    try {
      const destination = await saveJsonFileWithPicker(captured.contents, captured.fileName, {
        title: 'Save Serial Log',
        filterName: 'Serial Log',
      });

      if (destination === undefined) {
        return;
      }

      toast.add({
        title: 'Serial log saved',
        description: `${memoryFileDisplayName(destination)} · ${captured.entryCount} frames`,
        color: 'success',
        icon: 'i-lucide-file-text',
      });
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Failed to save serial log';
      logger.withError(cause).error('Failed to save serial log');
      toast.add({
        title: 'Could not save serial log',
        description: message,
        color: 'error',
        icon: 'i-lucide-circle-alert',
      });
    }
  }

  async function saveSerialLog(): Promise<void> {
    const captured = serialLog.value;

    if (!captured) {
      toast.add({
        title: 'No serial log',
        description: 'Read from or write to a radio first.',
        color: 'warning',
        icon: 'i-lucide-triangle-alert',
      });
      return;
    }

    try {
      const destination = await saveJsonFileWithPicker(captured.contents, captured.fileName, {
        title: 'Save Serial Log',
        filterName: 'Serial Log',
      });

      if (destination === undefined) {
        return;
      }

      toast.add({
        title: 'Serial log saved',
        description: `${memoryFileDisplayName(destination)} · ${captured.entryCount} frames`,
        color: 'success',
        icon: 'i-lucide-file-text',
      });
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Failed to save serial log';
      logger.withError(cause).error('Failed to save serial log');
      toast.add({
        title: 'Could not save serial log',
        description: message,
        color: 'error',
        icon: 'i-lucide-circle-alert',
      });
    }
  }

  /**
   * Load a saved backup image into the open radio card so it can be written back.
   */
  async function restoreRadioImageBackup(fileName: string): Promise<boolean> {
    const sessionId = cardId.value;

    if (!sessionId) {
      toast.add({
        title: 'No radio open',
        description: 'Add a radio on the Radio page, then restore a backup into that card.',
        color: 'warning',
        icon: 'i-lucide-triangle-alert',
      });
      return false;
    }

    const parsed = parseBackupFileName(fileName);
    const config = parsed ? matchBackupConfiguration(configurations.value, parsed) : undefined;

    if (!parsed || !config) {
      toast.add({
        title: 'Cannot restore backup',
        description: parsed
          ? `Install the ${parsed.manufacturer} ${parsed.model} driver, then try again.`
          : 'That file is not a HamBench radio image backup.',
        color: 'error',
        icon: 'i-lucide-circle-alert',
      });
      return false;
    }

    try {
      const image = await loadRadioImageBackup(fileName);
      await applyLoadedMemory(image, config.id, sessionId);
      patchSession(sessionId, { memoryFilePath: undefined });
      clearBrowserFileHandle();
      const writable = driverWriteSupport(config).supported;
      toast.add({
        title: writable ? 'Backup restored' : 'Backup loaded',
        description: writable
          ? `${config.id.name} (${image.length} bytes). Write it to the radio to put this image back.`
          : `${config.id.name} (${image.length} bytes). Loaded for viewing; this driver is read-only.`,
        color: 'success',
        icon: 'i-lucide-archive-restore',
      });
      return true;
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Failed to restore the radio image backup';
      logger.withError(cause).error('Failed to restore radio image backup');
      toast.add({
        title: 'Could not restore backup',
        description: message,
        color: 'error',
        icon: 'i-lucide-circle-alert',
      });
      return false;
    }
  }

  async function openMemoryFile(
    preferredSessionId?: string,
    file?: import('~/importExport/types').ImportExportFilePayload,
  ): Promise<void> {
    const sessionId = preferredSessionId ?? cardId.value;

    if (!sessionId) {
      toast.add({
        title: 'No radio open',
        description: 'Add a radio on the Radio page, then open a memory file into that card.',
        color: 'warning',
        icon: 'i-lucide-triangle-alert',
      });
      return;
    }

    if (cardMemoryUnsaved(sessionId) && !(await confirmReplaceUnsaved())) {
      return;
    }

    try {
      let picked: Awaited<ReturnType<typeof readTextFileWithPicker>>;

      if (file?.text) {
        picked = { text: file.text, path: file.name ?? 'memory.json' };
      } else if (file?.bytes) {
        const saved = boundRadio(sessionId);
        const backup = file.name ? parseBackupFileName(file.name) : undefined;
        let radioId: RadioId | undefined;

        if (backup) {
          radioId = matchBackupConfiguration(configurations.value, backup)?.id;
        } else if (saved) {
          radioId = configurations.value.find((config) => String(config.id.model) === saved.model)?.id;
        }

        if (!radioId) {
          toast.add({
            title: 'Open memory image',
            description:
              'Open a radio card whose model matches this image, or drop a HamBench image backup with a recognized file name.',
            color: 'warning',
            icon: 'i-lucide-triangle-alert',
          });
          return;
        }

        await applyLoadedMemory(file.bytes, radioId, sessionId);
        patchSession(sessionId, { memoryFilePath: file.name });
        toast.add({
          title: 'Memory opened',
          description: `${file.name ?? 'image'} · ${radioId.name} (${file.bytes.length} bytes)`,
          color: 'success',
          icon: 'i-lucide-folder-open',
        });
        return;
      } else {
        picked = await readTextFileWithPicker();
      }

      if (picked === undefined) {
        return;
      }

      const loaded = parseRadioMemoryFile(picked.text);
      await applyLoadedMemory(loaded.contents, loaded.radioId, sessionId);
      patchSession(sessionId, { memoryFilePath: picked.path });
      toast.add({
        title: 'Memory opened',
        description: `${memoryFileDisplayName(picked.path)} · ${loaded.radioId.name} (${loaded.contents.length} bytes)`,
        color: 'success',
        icon: 'i-lucide-folder-open',
      });
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Failed to open radio memory';
      logger.withError(cause).error('Failed to open radio memory');
      toast.add({
        title: 'Could not open memory',
        description: message,
        color: 'error',
        icon: 'i-lucide-circle-alert',
      });
    }
  }

  async function saveMemoryFile(preferredSessionId?: string): Promise<void> {
    await saveMemory(false, preferredSessionId);
  }

  async function saveMemoryFileAs(preferredSessionId?: string): Promise<void> {
    await saveMemory(true, preferredSessionId);
  }

  async function saveMemory(saveAs: boolean, preferredSessionId?: string): Promise<void> {
    const sessionId = preferredSessionId ?? cardId.value;
    const session = readSession(sessionId);

    if (!sessionId || !session?.memory || !session.activeRadioId) {
      toast.add({
        title: 'Nothing to save',
        description: 'Open a memory file or read from a radio first.',
        color: 'warning',
        icon: 'i-lucide-triangle-alert',
      });
      return;
    }

    try {
      await sessionQueue(sessionId);

      const latest = readSession(sessionId);

      if (!latest?.memory || !latest.activeRadioId) {
        return;
      }

      const contents = serializeRadioMemoryFile(latest.activeRadioId, latest.memory);
      const currentPath = latest.memoryFilePath;
      let destination: string;

      if (shouldPromptForSavePath(currentPath, saveAs) || currentPath === undefined) {
        const suggestedPath = currentPath ?? defaultMemoryFileName(latest.activeRadioId);
        const picked = await writeTextFileWithPicker(contents, suggestedPath);

        if (picked === undefined) {
          return;
        }

        destination = picked;
      } else {
        destination = currentPath;
        await writeTextFile(destination, contents);
      }

      const history = latest.memoryHistory;

      patchSession(sessionId, {
        memoryFilePath: destination,
        memoryHistory: history ? markRadioMemoryHistoryClean(history) : history,
      });
      toast.add({
        title: saveAs ? 'Memory saved as' : 'Memory saved',
        description: `${memoryFileDisplayName(destination)} (${latest.memory.length} bytes)`,
        color: 'success',
        icon: 'i-lucide-save',
      });
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Failed to save radio memory';
      logger.withError(cause).error('Failed to save radio memory');
      toast.add({
        title: 'Could not save memory',
        description: message,
        color: 'error',
        icon: 'i-lucide-circle-alert',
      });
    }
  }

  async function applyLoadedMemory(
    memoryData: Uint8Array,
    radioId: RadioId,
    sessionId?: string,
    port?: string,
  ): Promise<RadioErrorReport | undefined> {
    const id = sessionId ?? actingCardId();

    if (!id) {
      throw new Error('Open a radio card before loading memory');
    }

    const saved = boundRadio(id);

    if (saved && saved.model !== String(radioId.model)) {
      throw new Error(
        `${saved.name} is set up as ${saved.manufacturer} ${saved.model}. This memory is ${radioId.manufacturer} ${radioId.name}.`,
      );
    }

    await sessionQueue(id);

    const config = getConfiguration(radioId);

    if (!config) {
      throw new Error(`No configuration found for ${radioId.manufacturer} ${radioId.name}`);
    }

    writeRememberedRadio(radioId);
    const codec = await getCodec(radioId);
    let decoded: RadioProgram | undefined;

    try {
      decoded = codec?.decode({
        radioModel: radioId.model,
        contents: memoryData,
      });
    } catch (cause) {
      throw new Error('Decode memory image failed', { cause });
    }

    let memoryHistory: RadioMemoryHistory | undefined;
    let undoWarning: RadioErrorReport | undefined;

    if (decoded) {
      try {
        memoryHistory = resetRadioMemoryHistory(decoded);
      } catch (cause) {
        undoWarning = await createRadioErrorReport(
          radioErrorContextFromRadio('read', 'undo snapshot', {
            radioId,
            cardName: saved?.name,
            config,
            port,
          }),
          new Error('Undo snapshot failed after read', { cause }),
        );
        logRadioErrorReport(logger, undoWarning, 'Undo snapshot failed after read');
      }
    }

    patchSession(id, {
      memory: memoryData,
      activeRadioId: radioId,
      program: decoded,
      loadedProgram: decoded ? cloneRadioProgram(decoded) : undefined,
      settingsMemoryMap: memoryMapFromConfig(config),
      channels: rowsFromProgram(decoded),
      memoryHistory,
      firmwareWarnReadOnly: undefined,
    });

    return undoWarning;
  }

  async function waitForRadioCatalog(): Promise<void> {
    if (!isLoading.value) {
      return;
    }

    await new Promise<void>((resolve) => {
      const stop = watch(isLoading, (loading) => {
        if (!loading) {
          stop();
          resolve();
        }
      });
    });
  }

  /**
   * Dev-only: open a guest UV-5R with an empty memory image so Add to radio
   * can be tried without a radio, a memory file, or an installed module.
   */
  async function programUndoMemoryFixtureChannels(cardId: string, config: LoadedRadioConfig): Promise<void> {
    const session = readSession(cardId);

    if (!session?.program) {
      return;
    }

    const memoryMap = memoryMapFromConfig(config);
    const assignment = programLibraryChannelsIntoSlots(addToRadioDevFixture(), [0, 1], memoryMap);
    const nextProgram: RadioProgram = {
      ...session.program,
      channels: assignment.programmed,
    };

    patchSession(cardId, {
      program: nextProgram,
      loadedProgram: cloneRadioProgram(nextProgram),
      channels: rowsFromProgram(nextProgram),
      memoryHistory: resetRadioMemoryHistory(nextProgram),
    });
    persistProgram(nextProgram, cardId, { recordHistory: false });
    await sessionQueue(cardId);
  }

  /**
   * Dev-only: guest UV-5R with two library channels for undo testing.
   * Uses the fixture serial port only; never reads or writes a radio.
   */
  async function seedChannelPrintDevFixture(): Promise<void> {
    if (!import.meta.dev) {
      return;
    }

    await seedUndoMemoryDevFixture();
  }

  async function seedLandingDevFixture(
    cardId: string,
    options?: {
      heroMemoryEdit?: boolean;
    },
  ): Promise<void> {
    if (!import.meta.dev) {
      return;
    }

    await waitForRadioCatalog();

    const { landingRadioMemoryChannelSources } = await import('~/utils/landing-dev-fixture');
    const {
      landingTmD710FixtureConfig,
      landingTmD710FixtureMemory,
      LANDING_TM_D710_FIXTURE_MODEL,
    } = await import('~/utils/landing-tm-d710-dev-fixture');

    let config = configurations.value.find((item) => String(item.id.model) === LANDING_TM_D710_FIXTURE_MODEL);

    if (!config) {
      config = landingTmD710FixtureConfig();
      configurations.value = [...configurations.value, config];
    }

    modulesInstallRequired.value = false;
    modulesInstallOpen.value = false;

    let session = readSession(cardId);

    if (!session?.program || !session.activeRadioId) {
      const loaded = landingTmD710FixtureMemory(config);
      const radioId: RadioId = {
        model: config.id.model,
        name: config.id.name,
        manufacturer: config.id.manufacturer,
      };

      patchSession(cardId, {
        memory: loaded.memory,
        activeRadioId: radioId,
        program: loaded.program,
        loadedProgram: cloneRadioProgram(loaded.program),
        settingsMemoryMap: memoryMapFromConfig(config),
        channels: rowsFromProgram(loaded.program),
        memoryHistory: resetRadioMemoryHistory(loaded.program),
      });
    }

    session = readSession(cardId);

    if (!session?.program) {
      return;
    }

    const { applyLandingHeroChannelEdit, programLandingRadioMemory } = await import(
      '~/utils/landing-hero-memory'
    );
    const memoryMap = memoryMapFromConfig(config);
    const sources = landingRadioMemoryChannelSources();
    const programmed = programLandingRadioMemory(session.program, sources, memoryMap);

    landingFixtureHeroReady.value = false;
    landingHeroOpenEditorChannel.value = undefined;

    patchSession(cardId, {
      program: programmed,
      loadedProgram: cloneRadioProgram(programmed),
      channels: rowsFromProgram(programmed),
      memoryHistory: resetRadioMemoryHistory(programmed),
    });

    if (options?.heroMemoryEdit) {
      const { edited, history, channelNumber, baseline } = applyLandingHeroChannelEdit(programmed, memoryMap);

      patchSession(cardId, {
        program: edited,
        loadedProgram: cloneRadioProgram(baseline),
        channels: rowsFromProgram(edited),
        memoryHistory: history,
      });
      landingHeroOpenEditorChannel.value = channelNumber;
      landingFixtureHeroReady.value =
        isRadioMemoryHistoryUnsaved(history) && undoLabelForHistory(history) !== undefined;
    }

    landingFixtureChannelCount.value = programmed.channels.filter((channel) => channel !== undefined).length;
    landingFixtureProgrammed.value = true;
    await sessionQueue(cardId);
    focusCard(cardId);
  }

  async function seedUndoMemoryDevFixture(): Promise<void> {
    if (!import.meta.dev) {
      return;
    }

    await seedAddToRadioDevFixtureInner({ quietToast: true });
    const cardId = addToRadioFixtureCardId.value;

    if (!cardId) {
      return;
    }

    const config = configurations.value.find((item) => String(item.id.model) === 'baofeng-uv5r');

    if (config) {
      await programUndoMemoryFixtureChannels(cardId, config);
    }
  }

  async function seedAddToRadioDevFixture(): Promise<void> {
    if (!import.meta.dev) {
      return;
    }

    addToRadioFixtureSeed ??= seedAddToRadioDevFixtureInner().finally(() => {
      addToRadioFixtureSeed = undefined;
    });

    return addToRadioFixtureSeed;
  }

  /**
   * Dev-only: load Fixture UV-5R with validation fixture channels and open Write review.
   */
  async function seedWriteReviewDevFixture(): Promise<void> {
    if (!import.meta.dev) {
      return;
    }

    await seedAddToRadioDevFixtureInner({ programValidationChannels: true, quietToast: true });
    const cardId = addToRadioFixtureCardId.value;

    if (cardId) {
      openWriteToRadio(cardId);
    }
  }

  /**
   * Dev-only: two guest cards. Handheld shows a read in progress; Mobile stays usable.
   */
  async function seedErrorReportDevFixture(): Promise<void> {
    if (!import.meta.dev) {
      return;
    }

    const cardId = openGuestCard({
      name: 'Handheld',
      manufacturer: 'Baofeng',
      model: 'baofeng-uv5r',
      serialPort: DEV_FIXTURE_SERIAL_PORT,
    });
    openGuestCard({
      name: 'Mobile',
      manufacturer: 'Baofeng',
      model: 'baofeng-uv5r',
      serialPort: '/dev/cu.usbmodem-other',
    });
    focusCard(cardId);
    transfers.value = presentRadioTransfer(transfers.value, {
      cardId,
      port: DEV_FIXTURE_SERIAL_PORT,
      kind: 'import',
      progress: 0.64,
      startedAt: Date.now() - 12_000,
      error: null,
    });
  }

  /**
   * Dev-only: failed write after a backup read captured serial frames on the transfer card.
   * Focuses a second card so Save serial log uses the pinned transfer session, not focus.
   */
  async function seedWriteFailedDevFixture(): Promise<void> {
    if (!import.meta.dev) {
      return;
    }

    const { writeFailedDevFixtureSerialLog } = await import('~/utils/write-failed-dev-fixture');

    await seedAddToRadioDevFixtureInner({ quietToast: true });
    const transferCardId = addToRadioFixtureCardId.value;

    if (!transferCardId) {
      return;
    }

    const session = readSession(transferCardId);
    const radioId = session?.activeRadioId;

    if (!radioId) {
      return;
    }

    const serialLog = snapshotFromDriverSerialLog(
      'import',
      radioId,
      DEV_FIXTURE_SERIAL_PORT,
      writeFailedDevFixtureSerialLog(),
    );

    if (serialLog) {
      patchSession(transferCardId, { serialLog });
    }

    const decoyCardId = openGuestCard({
      name: 'Focused card (no log)',
      manufacturer: String(radioId.manufacturer),
      model: String(radioId.model),
      serialPort: DEV_FIXTURE_SERIAL_PORT,
    });
    focusCard(decoyCardId);

    transfers.value = presentRadioTransfer(transfers.value, {
      cardId: transferCardId,
      port: DEV_FIXTURE_SERIAL_PORT,
      kind: 'write',
      progress: 0.18,
      startedAt: Date.now() - 8000,
      error: await createRadioErrorReport(
        radioErrorContextFromRadio('write', 'write radio', {
          radioId,
          cardName: 'Fixture UV-5R',
          port: DEV_FIXTURE_SERIAL_PORT,
        }),
        new Error("Port '/dev/cu.usbserial-A703DBTL' not found"),
      ),
    });
  }

  async function seedDialogMessageDevFixture(): Promise<void> {
    if (!import.meta.dev) {
      return;
    }

    await waitForRadioCatalog();

    const {
      DIALOG_MESSAGE_FIXTURE_MODEL,
      dialogMessageFixtureConfig,
      dialogMessageFixtureMemory,
    } = await import('~/utils/dialog-message-dev-fixture');

    let config = configurations.value.find((item) => String(item.id.model) === DIALOG_MESSAGE_FIXTURE_MODEL);

    if (!config) {
      config = dialogMessageFixtureConfig();
      configurations.value = [...configurations.value, config];
    }

    modulesInstallRequired.value = false;
    modulesInstallOpen.value = false;

    const cardId = openGuestCard({
      name: 'Dialog message fixture',
      manufacturer: String(config.id.manufacturer),
      model: DIALOG_MESSAGE_FIXTURE_MODEL,
      serialPort: DEV_FIXTURE_SERIAL_PORT,
    });
    focusCard(cardId);

    const loaded = dialogMessageFixtureMemory(config);
    const radioId: RadioId = {
      model: config.id.model,
      name: config.id.name,
      manufacturer: config.id.manufacturer,
    };

    patchSession(cardId, {
      memory: loaded.memory,
      program: loaded.program,
      loadedProgram: cloneRadioProgram(loaded.program),
      activeRadioId: radioId,
      channels: loaded.program.channels,
      settingsMemoryMap: config.memoryMap,
    });

    openReadFromRadio(cardId);
  }

  /** Dev-only: TH-D74 menu map on a guest card for settings UI screenshots (`?fixture=th-d74-settings`). */
  async function seedThD74SettingsDevFixture(): Promise<void> {
    if (!import.meta.dev) {
      return;
    }

    await waitForRadioCatalog();

    const {
      TH_D74_SETTINGS_FIXTURE_MODEL,
      thD74SettingsFixtureConfig,
      thD74SettingsFixtureMemory,
    } = await import('~/utils/th-d74-settings-dev-fixture');

    let config = configurations.value.find((item) => String(item.id.model) === TH_D74_SETTINGS_FIXTURE_MODEL);

    if (!config) {
      config = thD74SettingsFixtureConfig();
      configurations.value = [...configurations.value, config];
    }

    modulesInstallRequired.value = false;
    modulesInstallOpen.value = false;

    const cardId = openGuestCard({
      name: 'TH-D74',
      manufacturer: String(config.id.manufacturer),
      model: TH_D74_SETTINGS_FIXTURE_MODEL,
      serialPort: DEV_FIXTURE_SERIAL_PORT,
    });
    focusCard(cardId);

    const loaded = thD74SettingsFixtureMemory(config);
    const radioId: RadioId = {
      model: config.id.model,
      name: config.id.name,
      manufacturer: config.id.manufacturer,
    };

    patchSession(cardId, {
      memory: loaded.memory,
      program: loaded.program,
      loadedProgram: cloneRadioProgram(loaded.program),
      activeRadioId: radioId,
      channels: loaded.program.channels,
      settingsMemoryMap: memoryMapFromConfig(config),
    });
  }

  /** Dev-only TM-D710A memory-map inspector for Driver tab captures (`?fixture=driver-codec`). */
  async function seedDriverCodecDevFixture(options?: { empty?: boolean }): Promise<void> {
    if (!import.meta.dev) {
      return;
    }

    await waitForRadioCatalog();

    const {
      DRIVER_CODEC_EMPTY_MODEL,
      DRIVER_CODEC_FIXTURE_MODEL,
      driverCodecEmptyFixtureConfig,
      driverCodecEmptyFixtureMemory,
      driverCodecFixtureConfig,
      driverCodecFixtureMemory,
    } = await import('~/utils/driver-codec-dev-fixture');

    const empty = options?.empty === true;
    const model = empty ? DRIVER_CODEC_EMPTY_MODEL : DRIVER_CODEC_FIXTURE_MODEL;
    let config = configurations.value.find((item) => String(item.id.model) === model);

    if (!config) {
      config = empty ? driverCodecEmptyFixtureConfig() : driverCodecFixtureConfig();
      configurations.value = [...configurations.value, config];
    }

    modulesInstallRequired.value = false;
    modulesInstallOpen.value = false;

    const cardId = openGuestCard({
      name: empty ? 'UV-K5' : 'TM-D710A',
      manufacturer: String(config.id.manufacturer),
      model,
      serialPort: DEV_FIXTURE_SERIAL_PORT,
    });
    focusCard(cardId);

    const loaded = empty ? driverCodecEmptyFixtureMemory(config) : driverCodecFixtureMemory(config);
    const radioId: RadioId = {
      model: config.id.model,
      name: config.id.name,
      manufacturer: config.id.manufacturer,
    };

    patchSession(cardId, {
      memory: loaded.memory,
      program: loaded.program,
      loadedProgram: cloneRadioProgram(loaded.program),
      activeRadioId: radioId,
      channels: loaded.program.channels,
      settingsMemoryMap: memoryMapFromConfig(config),
    });
  }

  async function programValidationFixtureChannels(cardId: string, config: LoadedRadioConfig): Promise<void> {
    const session = readSession(cardId);

    if (!session?.program) {
      return;
    }

    const memoryMap = memoryMapFromConfig(config);
    const assignment = programLibraryChannelsIntoSlots(addToRadioDevFixture(), [0, 1], memoryMap);

    const nextProgram: RadioProgram = {
      ...session.program,
      channels: assignment.programmed,
    };

    patchSession(cardId, { loadedProgram: cloneRadioProgram(nextProgram) });
    persistProgram(nextProgram, cardId);
  }

  async function seedAddToRadioDevFixtureInner(options?: {
    programValidationChannels?: boolean;
    quietToast?: boolean;
  }): Promise<void> {
    await waitForRadioCatalog();

    const hadConfigs = configurations.value.length > 0;
    let config = configurations.value.find((item) => String(item.id.model) === 'baofeng-uv5r');

    if (!config) {
      const { addToRadioFixtureConfig } = await import('~/utils/add-to-radio-dev-radio');
      config = addToRadioFixtureConfig();
      configurations.value = [...configurations.value, config];
    }

    if (!hadConfigs) {
      modulesInstallRequired.value = false;
      modulesInstallOpen.value = false;
    }

    const existingId = addToRadioFixtureCardId.value;
    const cardStillOpen = existingId !== undefined && cards.value.some((card) => card.id === existingId);
    const cardId = cardStillOpen
      ? existingId
      : openGuestCard({
          name: 'Fixture UV-5R',
          manufacturer: 'Baofeng',
          model: 'baofeng-uv5r',
          serialPort: DEV_FIXTURE_SERIAL_PORT,
        });

    addToRadioFixtureCardId.value = cardId;
    focusCard(cardId);

    const session = readSession(cardId);

    if (session?.program && session.memory && session.activeRadioId) {
      if (options?.programValidationChannels) {
        await programValidationFixtureChannels(cardId, config);
      }

      return;
    }

    try {
      const { addToRadioFixtureMemory } = await import('~/utils/add-to-radio-dev-radio');
      const loaded = addToRadioFixtureMemory(config);
      const radioId: RadioId = {
        model: config.id.model,
        name: config.id.name,
        manufacturer: config.id.manufacturer,
      };

      patchSession(cardId, {
        memory: loaded.memory,
        activeRadioId: radioId,
        program: loaded.program,
        loadedProgram: cloneRadioProgram(loaded.program),
        settingsMemoryMap: memoryMapFromConfig(config),
        channels: rowsFromProgram(loaded.program),
        memoryHistory: resetRadioMemoryHistory(loaded.program),
      });

      if (options?.programValidationChannels) {
        await programValidationFixtureChannels(cardId, config);
      }

      if (!options?.quietToast) {
        toast.add({
          title: 'Fixture UV-5R ready',
          description: 'Empty memory is loaded. No radio or memory file is required.',
          color: 'success',
          icon: 'i-lucide-radio',
        });
      }
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Failed to load the fixture radio';
      toast.add({
        title: 'Could not load fixture radio',
        description: message,
        color: 'error',
        icon: 'i-lucide-circle-alert',
      });
    }
  }

  function decodeRadioBaseline(session: RadioCardSession): RadioProgram | undefined {
    const radioId = session.activeRadioId;
    const image = session.radioBaseline;

    if (!radioId || !image || image.length === 0) {
      return undefined;
    }

    const config = getConfiguration(radioId);
    const memoryMap = config ? memoryMapFromConfig(config) : undefined;

    if (!config?.memoryConfig || !memoryMap) {
      return undefined;
    }

    try {
      const codec = createMemoryMapCodec({
        radioModel: radioId.model,
        memoryMap,
        memoryConfig: config.memoryConfig,
        logger,
      });

      return codec.decode({
        radioModel: radioId.model,
        contents: image,
      });
    } catch (cause) {
      logger.withError(cause).error('Failed to decode radio baseline');
      return undefined;
    }
  }

  function comparisonForSession(session: RadioCardSession | undefined): {
    program: RadioProgram | undefined;
    source: RadioComparisonSource;
  } {
    if (!session?.program) {
      return { program: undefined, source: 'editor' };
    }

    if (session.radioBaseline && session.radioBaseline.length > 0) {
      const fromRadio = session.radioBaselineProgram ?? decodeRadioBaseline(session);

      if (fromRadio) {
        return { program: fromRadio, source: 'radio' };
      }
    }

    if (session.loadedProgram) {
      return { program: session.loadedProgram, source: 'loaded' };
    }

    return { program: session.program, source: 'editor' };
  }

  return {
    configurations,
    manufacturers,
    isLoading,
    error,
    readOpen,
    readBackupSaved,
    directReadOpen,
    writeOpen,
    progressOpen,
    progressCardId,
    progressKind,
    progress,
    progressError,
    progressStartedAt,
    progressPort,
    transferBusyPorts,
    memory,
    channels,
    program,
    comparisonBaseline,
    loadedProgram,
    comparisonSource,
    settingsMemoryMap,
    activeRadioId,
    getRadioConfiguration,
    addTargets,
    seedAddToRadioDevFixture,
    seedLandingDevFixture,
    landingFixtureProgrammed,
    landingFixtureChannelCount,
    landingFixtureHeroReady,
    landingHeroOpenEditorChannel,
    seedUndoMemoryDevFixture,
    seedChannelPrintDevFixture,
    seedWriteReviewDevFixture,
    seedDialogMessageDevFixture,
    seedThD74SettingsDevFixture,
    seedDriverCodecDevFixture,
    seedErrorReportDevFixture,
    seedWriteFailedDevFixture,
    memoryUnsaved,
    cardMemoryUnsaved,
    cardMemoryUnsavedCount,
    primePopoutSync,
    applyPopoutSessionSnapshot,
    anyMemoryUnsaved,
    memoryUndoLabel,
    memoryRedoLabel,
    canUndoMemory,
    canRedoMemory,
    undoMemoryEdit,
    redoMemoryEdit,
    memoryFilePath,
    serialLog,
    driverFirmwareLine,
    firmwareWarnReadOnly,
    firmwareWarnReadOnlyMessage,
    transferSerialLog,
    progressSerialLog,
    savedRadio,
    cardRadio,
    modulesInstallOpen,
    modulesInstallRequired,
    catalogLoaded,
    initialize,
    refreshCatalogState,
    openModulesInstall,
    uninstallRadio,
    unloadCardsForModel,
    modelHasInFlightTransfer,
    modelHasUnsavedOpenCard,
    getModelsByManufacturer,
    readFromRadio,
    readIntoGuestCard,
    openReadFromRadio,
    openWriteToRadio,
    writeToRadio,
    writeTarget,
    readRadioForWriteReview,
    readRadioImageForMenuCapture,
    readRadioImageForMenuCaptureRestoreVerify,
    writeRadioImageForMenuCapture,
    refreshCardMemoryFromVerifiedCapture,
    setMenuCapturePortHold,
    menuCaptureActive,
    menuCaptureHeldPort,
    updateSettings,
    updateChannel,
    addChannel,
    addChannels,
    programChannelsForCard,
    commitProgramChannels,
    reorderChannels,
    moveChannel,
    moveChannels,
    removeChannels,
    cancelTransfer,
    saveSerialLog,
    saveProgressSerialLog,
    continueWriteWithoutBackupFromDialog,
    dismissBackupFailureProgress,
    onProgressDialogClosed,
    transferInFlight,
    transferInFlightForCard,
    openMemoryFile,
    restoreRadioImageBackup,
    saveMemoryFile,
    saveMemoryFileAs,
    clearCardSession,
  };
}

export function channelRowsFromProgram(decoded: RadioProgram | undefined): ChannelRow[] {
  return rowsFromProgram(decoded);
}

function rowsFromProgram(decoded: RadioProgram | undefined): ChannelRow[] {
  return (decoded?.channels ?? []).flatMap((channel) => {
    if (typeof channel.radioChannel === 'string') {
      return [];
    }

    return [toChannelRow(channel.channelNumber, channel.radioChannel, channel.settings)];
  });
}

function toChannelRow(
  channelNumber: number,
  radioChannel: RadioChannel,
  settings?: RadioSettings,
): ChannelRow {
  return {
    channelNumber,
    name: radioChannel.name ?? '',
    transmit: formatFrequency(radioChannel.transmitFrequency),
    receive: formatFrequency(radioChannel.receiveFrequency),
    txTone: formatRadioToneDisplay(radioChannel.transmitTone, 'saved'),
    rxTone: formatRadioToneDisplay(radioChannel.receiveTone, 'saved'),
    toneType: formatToneType(radioChannel.transmitTone),
    transmitFrequencyHz: radioChannel.transmitFrequency,
    receiveFrequencyHz: radioChannel.receiveFrequency,
    settings,
  };
}

function formatFrequency(frequency: number | undefined): string {
  if (frequency === undefined) {
    return 'N/A';
  }

  return (frequency / 1_000_000).toFixed(4);
}

function formatToneType(tone: RadioTone | undefined): string {
  if (!tone?.tone) {
    return '';
  }

  if (tone.type === RadioToneType.CTCSS) {
    return 'CTCSS';
  }

  return tone.polarity === 'R' ? '' : 'DCS';
}
