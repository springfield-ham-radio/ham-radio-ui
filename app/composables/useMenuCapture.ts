import { APP_COMMIT, APP_VERSION, IS_RELEASE_BUILD } from '~/utils/app-version';
import {
  analyzeMenuCaptureStep,
  buildMenuCaptureZip,
  comparedToForStepIndex,
  lookupMenuCaptureByNumber,
  menuCaptureMenuCodeForStep,
  menuCaptureSessionNeedsPortHold,
  menuCaptureSessionShouldResume,
  menuCaptureStepImageFileName,
  removeLastMenuCaptureSessionStep,
  removeMenuCaptureSessionStepFrom,
  sha256Hex,
  type MenuCaptureSessionState,
} from '~/utils/menu-capture';
import { buildMenuCaptureExportDocument, menuCaptureExportFileName } from '~/utils/menu-capture-export';
import {
  deleteMenuCaptureImages,
  discardMenuCaptureSession,
  loadMenuCaptureBaseline,
  loadMenuCaptureSession,
  loadMenuCaptureStepImage,
  saveBinaryFileWithPicker,
  saveMenuCaptureToDownloads,
  saveMenuCaptureBaseline,
  saveMenuCaptureSession,
  saveMenuCaptureStepImage,
} from '~/utils/menu-capture-io';
import {
  canStartMenuCaptureSession,
  loadedRadioConfigForCardModel,
  menuCaptureMemoryMap,
  menuCaptureWizardGate,
} from '~/utils/menu-capture-catalog';
import { resolveMenuCaptureIgnoreForConfig, resolveMenuCaptureModuleIdentity } from '~/utils/menu-capture-module-config';
import { menuCaptureUseStepImageForPrewriteBackup } from '~/utils/menu-capture-restore-backup';
import {
  buildMenuCaptureRestoreRecord,
  menuCaptureRestoreIsVerified,
  patchMenuCaptureSessionRestore,
  type MenuCaptureRestoreReadResult,
} from '~/utils/menu-capture-restore';
import type { LoadedRadioConfig } from '~/utils/radio-catalog-db';
import { isTauriRuntime } from '~/utils/radio-memory-file-io';
import { backupFileSegment } from '~/utils/radio-image-backup';
import { radioCardIdKey } from '~/composables/radio-card-context';
import {
  menuCaptureSessionsBySavedRadioIdState,
  menuCaptureWizardExportDraftsState,
} from '~/utils/menu-capture-shared-state';
import { soleAmateurIdentity, readLicenseDirectory } from '~/utils/license-people';

interface MenuCaptureWizardExportDraft {
  callsign: string;
  operatorNotes: string;
  firmware: string;
}

function sharedMenuCaptureSession(savedRadioId: ComputedRef<string | undefined>) {
  const menuCaptureSessionsBySavedRadioId = menuCaptureSessionsBySavedRadioIdState();

  return computed({
    get() {
      const id = savedRadioId.value;

      return id ? menuCaptureSessionsBySavedRadioId.value[id] : undefined;
    },
    set(value: MenuCaptureSessionState | undefined) {
      const id = savedRadioId.value;

      if (!id) {
        return;
      }

      const next = { ...menuCaptureSessionsBySavedRadioId.value };

      if (value === undefined) {
        delete next[id];
      } else {
        next[id] = value;
      }

      menuCaptureSessionsBySavedRadioId.value = next;
    },
  });
}

function wizardExportDraftField(
  savedRadioId: ComputedRef<string | undefined>,
  key: keyof MenuCaptureWizardExportDraft,
  initialCallsign: () => string | undefined,
) {
  const menuCaptureWizardExportDrafts = menuCaptureWizardExportDraftsState();

  return computed({
    get() {
      const id = savedRadioId.value;

      if (!id) {
        return '';
      }

      return menuCaptureWizardExportDrafts.value[id]?.[key] ?? '';
    },
    set(value: string) {
      const id = savedRadioId.value;

      if (!id) {
        return;
      }

      const current = menuCaptureWizardExportDrafts.value[id] ?? {
        callsign: initialCallsign() ?? '',
        operatorNotes: '',
        firmware: '',
      };

      menuCaptureWizardExportDrafts.value = {
        ...menuCaptureWizardExportDrafts.value,
        [id]: { ...current, [key]: value },
      };
    },
  });
}

export function useMenuCapture() {
  const toast = useToast();
  const injectedCardId = inject(radioCardIdKey);
  const {
    savedRadio,
    cardRadio,
    settingsMemoryMap,
    configurations,
    transferInFlight,
    readRadioImageForMenuCapture,
    writeRadioImageForMenuCapture,
    refreshCardMemoryFromVerifiedCapture,
    setMenuCapturePortHold,
    menuCaptureActive,
  } = useRadio();

  const cardId = computed(() => injectedCardId?.value);
  const savedRadioId = computed(() => savedRadio.value?.id);
  const session = sharedMenuCaptureSession(savedRadioId);
  const loadingSession = ref(false);
  const working = ref(false);
  const ignoreEntries = ref<Awaited<ReturnType<typeof resolveMenuCaptureIgnoreForConfig>>>([]);

  const activeConfig = computed(() =>
    loadedRadioConfigForCardModel(cardRadio.value?.model, configurations.value),
  );

  const catalogRadioId = computed(() => activeConfig.value?.id);
  const wizardGate = computed(() =>
    menuCaptureWizardGate({
      canPersist: canPersist.value,
      model: cardRadio.value?.model,
      serialPort: savedRadio.value?.serialPort,
      configurations: configurations.value,
    }),
  );

  const memoryConfig = computed(() => activeConfig.value?.memoryConfig);
  const memoryMap = computed(() => menuCaptureMemoryMap(settingsMemoryMap.value, activeConfig.value));
  const canPersist = computed(() => Boolean(savedRadio.value?.id && isTauriRuntime()));
  const captureBusy = computed(() => Boolean(cardId.value && (transferInFlight.value || working.value)));
  const hasBaseline = computed(() => Boolean(session.value?.baselineByteLength));

  async function refreshIgnoreList(): Promise<void> {
    ignoreEntries.value = await resolveMenuCaptureIgnoreForConfig(activeConfig.value);
  }

  async function loadPersistedSession(): Promise<void> {
    const savedRadioId = savedRadio.value?.id;

    if (!savedRadioId || !isTauriRuntime()) {
      session.value = undefined;
      return;
    }

    loadingSession.value = true;

    try {
      await refreshIgnoreList();
      const stored = await loadMenuCaptureSession(savedRadioId);

      if (!stored) {
        session.value = undefined;
        setMenuCapturePortHold(savedRadioId, undefined);
        return;
      }

      if (!menuCaptureSessionShouldResume(stored)) {
        await discardMenuCaptureSession(savedRadioId);
        session.value = undefined;
        setMenuCapturePortHold(savedRadioId, undefined);
        return;
      }

      session.value = stored;

      if (menuCaptureSessionNeedsPortHold(stored)) {
        setMenuCapturePortHold(savedRadioId, stored.serialPort!);
      } else {
        setMenuCapturePortHold(savedRadioId, undefined);
      }
    } catch (cause) {
      session.value = undefined;
      setMenuCapturePortHold(savedRadioId, undefined);
      toast.add({
        title: 'Could not load menu capture',
        description: cause instanceof Error ? cause.message : 'The saved session is unavailable.',
        color: 'error',
        icon: 'i-lucide-circle-alert',
      });
    } finally {
      loadingSession.value = false;
    }
  }

  async function loadLatestMenuCaptureSession(
    savedRadioId: string,
    fallback: MenuCaptureSessionState,
  ): Promise<MenuCaptureSessionState> {
    try {
      const stored = await loadMenuCaptureSession(savedRadioId);
      return stored ?? fallback;
    } catch {
      return fallback;
    }
  }

  async function persistSession(next: MenuCaptureSessionState): Promise<void> {
    const savedRadioId = savedRadio.value?.id;

    if (!savedRadioId) {
      session.value = next;
      return;
    }

    session.value = next;
    await saveMenuCaptureSession(savedRadioId, next);
  }

  function warnMenuCaptureNotReady(port: string | undefined): void {
    toast.add({
      title: 'Radio not ready',
      description: !port
        ? 'Save this radio with a programming port before starting menu capture.'
        : !activeConfig.value
          ? 'Install the driver for this radio under Preferences → Drivers.'
          : 'This radio cannot be restored from HamBench because its driver has no memory write.',
      color: 'warning',
      icon: 'i-lucide-triangle-alert',
    });
  }

  async function readBaseline(): Promise<boolean> {
    const id = cardId.value;
    const savedRadioId = savedRadio.value?.id;
    const port = session.value?.serialPort ?? savedRadio.value?.serialPort;

    if (!id || !savedRadioId || !port) {
      return false;
    }

    if (
      !canStartMenuCaptureSession({ savedRadioId, serialPort: port, config: activeConfig.value }) &&
      !session.value
    ) {
      warnMenuCaptureNotReady(port);
      return false;
    }

    working.value = true;

    try {
      const baudRate = session.value?.baudRate ?? savedRadio.value?.baudRate;
      const image = await readRadioImageForMenuCapture(id, port, baudRate);

      if (!image) {
        return false;
      }

      await refreshIgnoreList();

      let stored = image;

      try {
        await saveMenuCaptureBaseline(savedRadioId, image);
      } catch (cause) {
        const message = cause instanceof Error ? cause.message : String(cause);

        if (!message.includes('already has a baseline')) {
          throw cause;
        }

        stored = await loadMenuCaptureBaseline(savedRadioId);
        toast.add({
          title: 'Baseline already saved',
          description: 'HamBench kept the original baseline image for this session.',
          color: 'neutral',
          icon: 'i-lucide-info',
        });
      }

      const hash = await sha256Hex(stored);
      const now = new Date().toISOString();
      const current = session.value;
      const next: MenuCaptureSessionState = current
        ? {
            ...current,
            updatedAt: now,
            baselineReadAt: current.baselineReadAt || now,
            baselineSha256: hash,
            baselineByteLength: stored.length,
            serialPort: current.serialPort ?? port,
            baudRate: current.baudRate ?? savedRadio.value?.baudRate,
          }
        : {
            sessionId: crypto.randomUUID(),
            savedRadioId,
            createdAt: now,
            updatedAt: now,
            baselineReadAt: now,
            baselineSha256: hash,
            baselineByteLength: stored.length,
            serialPort: port,
            baudRate: savedRadio.value?.baudRate,
            steps: [],
          };

      await persistSession(next);
      setMenuCapturePortHold(savedRadioId, port);
      return true;
    } finally {
      working.value = false;
    }
  }

  async function readStepImage(): Promise<Uint8Array | undefined> {
    const id = cardId.value;
    const port = session.value?.serialPort;

    if (!id || !port) {
      return undefined;
    }

    working.value = true;

    try {
      return await readRadioImageForMenuCapture(id, port, session.value?.baudRate);
    } finally {
      working.value = false;
    }
  }

  async function recordCapturedStep(input: {
    menuNumber: number;
    menuName: string;
    nameSource: 'map' | 'operator';
    menuCode?: string;
    from: string;
    to: string;
    note?: string;
    afterImage: Uint8Array;
    analyzed: ReturnType<typeof analyzeMenuCaptureStep>;
  }): Promise<void> {
    const savedRadioId = savedRadio.value?.id;
    const current = session.value;

    if (!savedRadioId || !current) {
      return;
    }

    const stepIndex = current.steps.length + 1;
    const fileName = menuCaptureStepImageFileName(stepIndex);
    const comparedTo = comparedToForStepIndex(stepIndex);

    await saveMenuCaptureStepImage(savedRadioId, fileName, input.afterImage);
    const sha = await sha256Hex(input.afterImage);
    const menuCode = menuCaptureMenuCodeForStep(
      input.menuNumber,
      input.menuName,
      memoryMap.value,
      input.menuCode,
    );
    const nextStep: MenuCaptureSessionState['steps'][number] = {
      index: stepIndex,
      readAt: new Date().toISOString(),
      comparedTo,
      menu: {
        number: input.menuNumber,
        name: input.menuName,
        ...(menuCode ? { code: menuCode } : {}),
        nameSource: input.nameSource,
      },
      change: {
        from: input.from,
        to: input.to,
        ...(input.note?.trim() ? { note: input.note.trim() } : {}),
      },
      flags: input.analyzed.flags,
      diff: input.analyzed.diff,
      imageFileName: fileName,
      imageSha256: sha,
      imageByteLength: input.afterImage.length,
    };

    await persistSession({
      ...current,
      updatedAt: new Date().toISOString(),
      steps: [...current.steps, nextStep],
    });
  }

  async function patchLastCapturedStep(input: {
    menuNumber: number;
    menuName: string;
    nameSource: 'map' | 'operator';
    menuCode?: string;
    from: string;
    to: string;
    note?: string;
  }): Promise<void> {
    const current = session.value;
    const last = current?.steps.at(-1);

    if (!current || !last) {
      return;
    }

    const menuCode = menuCaptureMenuCodeForStep(
      input.menuNumber,
      input.menuName,
      memoryMap.value,
      input.menuCode,
    );
    const updated: MenuCaptureSessionState['steps'][number] = {
      ...last,
      menu: {
        number: input.menuNumber,
        name: input.menuName,
        ...(menuCode ? { code: menuCode } : {}),
        nameSource: input.nameSource,
      },
      change: {
        from: input.from,
        to: input.to,
        ...(input.note?.trim() ? { note: input.note.trim() } : {}),
      },
    };

    await persistSession({
      ...current,
      updatedAt: new Date().toISOString(),
      steps: [...current.steps.slice(0, -1), updated],
    });
  }

  async function redoLastStep(): Promise<void> {
    const savedRadioId = savedRadio.value?.id;
    const current = session.value;

    if (!savedRadioId || !current || current.steps.length === 0) {
      return;
    }

    const removed = current.steps.at(-1)!;
    await deleteMenuCaptureImages(savedRadioId, [removed.imageFileName]);
    await persistSession(removeLastMenuCaptureSessionStep(current));
  }

  async function redoFromStep(stepIndex: number): Promise<void> {
    const savedRadioId = savedRadio.value?.id;
    const current = session.value;

    if (!savedRadioId || !current) {
      return;
    }

    const removed = current.steps.filter((step) => step.index >= stepIndex).map((step) => step.imageFileName);
    await deleteMenuCaptureImages(savedRadioId, removed);
    await persistSession(removeMenuCaptureSessionStepFrom(current, stepIndex));
  }

  async function applyRestoreVerification(
    id: string,
    savedRadioId: string,
    current: MenuCaptureSessionState,
    port: string,
    baseline: Uint8Array,
    writtenAt: string,
  ): Promise<{ verified: boolean }> {
    const readResult = (await readRadioImageForMenuCapture(id, port, current.baudRate, {
      waitForCloneRestart: true,
      showErrorToast: false,
    })) as MenuCaptureRestoreReadResult;

    const verifyImage = 'image' in readResult ? readResult.image : undefined;
    const readError = 'error' in readResult ? readResult.error : undefined;

    const restore = buildMenuCaptureRestoreRecord({
      writtenAt,
      verifyImage,
      readError,
      baseline,
      ignore: ignoreEntries.value,
      memoryConfig: memoryConfig.value,
    });

    const latest = await loadLatestMenuCaptureSession(savedRadioId, current);

    await persistSession(patchMenuCaptureSessionRestore(latest, restore));

    if (menuCaptureRestoreIsVerified(restore) && verifyImage) {
      await refreshCardMemoryFromVerifiedCapture(id, verifyImage, port);
    }

    return { verified: menuCaptureRestoreIsVerified(restore) };
  }

  async function restoreBaseline(): Promise<{ verified: boolean }> {
    const id = cardId.value;
    const savedRadioId = savedRadio.value?.id;
    const current = session.value;
    const port = current?.serialPort;

    if (!id || !savedRadioId || !current || !port) {
      return { verified: false };
    }

    working.value = true;
    const writtenAt = new Date().toISOString();

    try {
      const baseline = await loadMenuCaptureBaseline(savedRadioId);
      let preRestoreBackupImage: Uint8Array | undefined;

      if (current.steps.length > 0) {
        const lastStep = current.steps.at(-1)!;

        try {
          preRestoreBackupImage = await loadMenuCaptureStepImage(savedRadioId, lastStep.imageFileName);
        } catch {
          preRestoreBackupImage = undefined;
        }
      }

      const wrote = await writeRadioImageForMenuCapture(
        id,
        port,
        baseline,
        current.baudRate,
        menuCaptureUseStepImageForPrewriteBackup(current.steps, preRestoreBackupImage)
          ? { preRestoreBackupImage }
          : undefined,
      );

      if (!wrote) {
        await persistSession({
          ...current,
          updatedAt: new Date().toISOString(),
          restore: buildMenuCaptureRestoreRecord({ writtenAt, writeFailed: true, baseline, ignore: ignoreEntries.value }),
        });
        toast.add({
          title: 'Could not restore radio',
          description: 'The baseline image was not written. Check the cable and programming port, then try again.',
          color: 'error',
          icon: 'i-lucide-circle-alert',
        });
        return { verified: false };
      }

      return await applyRestoreVerification(id, savedRadioId, current, port, baseline, writtenAt);
    } finally {
      working.value = false;
    }
  }

  async function verifyRestoredBaseline(): Promise<{ verified: boolean }> {
    const id = cardId.value;
    const savedRadioId = savedRadio.value?.id;
    const current = session.value;
    const port = current?.serialPort;

    if (!id || !savedRadioId || !current || !port) {
      return { verified: false };
    }

    working.value = true;

    try {
      const baseline = await loadMenuCaptureBaseline(savedRadioId);
      const writtenAt = current.restore?.writtenAt ?? new Date().toISOString();

      return await applyRestoreVerification(id, savedRadioId, current, port, baseline, writtenAt);
    } finally {
      working.value = false;
    }
  }

  async function buildMenuCaptureExportBundle(input: {
    callsign?: string;
    notes?: string;
    firmware?: string | null;
  }): Promise<{ zip: Uint8Array; fileName: string } | undefined> {
    const savedRadioId = savedRadio.value?.id;
    const current = session.value;
    const radioId = catalogRadioId.value;
    const config = activeConfig.value;

    if (!savedRadioId || !current || !radioId || !config || current.baselineByteLength === 0) {
      return undefined;
    }

    const baseline = await loadMenuCaptureBaseline(savedRadioId);
    const images: Record<string, Uint8Array> = { 'baseline.img': baseline };
    const moduleIdentity = await resolveMenuCaptureModuleIdentity(config);
    const document = buildMenuCaptureExportDocument({
      exportedAt: new Date().toISOString(),
      app: {
        name: 'HamBench',
        version: APP_VERSION,
        build: IS_RELEASE_BUILD ? 'release' : 'local',
        commit: APP_COMMIT,
      },
      operator: {
        ...(input.callsign?.trim() ? { callsign: input.callsign.trim().toUpperCase() } : {}),
        ...(input.notes?.trim() ? { notes: input.notes.trim() } : {}),
      },
      radioId,
      savedRadioName: savedRadio.value?.name,
      ...moduleIdentity,
      memoryMapVersion: memoryMap.value?.version,
      firmware: input.firmware ?? current.firmware ?? null,
      ignore: ignoreEntries.value,
      memoryConfig: memoryConfig.value,
      baselineLength: baseline.length,
      session: current,
    });

    for (const step of current.steps) {
      images[step.imageFileName] = await loadMenuCaptureStepImage(savedRadioId, step.imageFileName);
    }

    const zip = buildMenuCaptureZip(document, images);
    const vendor = backupFileSegment(radioId.manufacturer);
    const model = backupFileSegment(String(radioId.model));
    const fileName = menuCaptureExportFileName(vendor, model);

    return { zip, fileName };
  }

  async function exportCapture(input: { callsign?: string; notes?: string; firmware?: string | null }): Promise<string | undefined> {
    const savedRadioId = savedRadio.value?.id;
    const current = session.value;
    const bundle = await buildMenuCaptureExportBundle(input);

    if (!savedRadioId || !current || !bundle) {
      return undefined;
    }

    const savedPath = await saveBinaryFileWithPicker(bundle.zip, bundle.fileName, 'Save menu capture');

    if (savedPath) {
      const completedAt = new Date().toISOString();
      await persistSession({
        ...current,
        updatedAt: completedAt,
        completedAt,
        export: { savedAt: completedAt, path: savedPath },
      });
      setMenuCapturePortHold(savedRadioId, undefined);
    }

    return savedPath;
  }

  /**
   * Writes `.hmenucap` to the user Downloads folder without marking the session completed.
   * On success the on-disk session is discarded and the port hold is released.
   */
  async function exportCaptureToDownloads(input: {
    callsign?: string;
    notes?: string;
    firmware?: string | null;
  }): Promise<string> {
    const bundle = await buildMenuCaptureExportBundle(input);

    if (!bundle) {
      throw new Error('Menu capture is not ready to export yet.');
    }

    try {
      const path = await saveMenuCaptureToDownloads(bundle.zip, bundle.fileName);
      await discardSession();
      return path;
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : String(cause);
      throw new Error(message || 'Could not save the capture file to Downloads.');
    }
  }

  function releasePortHold(): void {
    const savedRadioId = savedRadio.value?.id;

    if (savedRadioId) {
      setMenuCapturePortHold(savedRadioId, undefined);
    }
  }

  async function completeExportedSession(): Promise<void> {
    await discardSession();
  }

  async function discardSession(): Promise<void> {
    const savedRadioId = savedRadio.value?.id;

    if (!savedRadioId) {
      session.value = undefined;
      return;
    }

    await discardMenuCaptureSession(savedRadioId);
    session.value = undefined;
    setMenuCapturePortHold(savedRadioId, undefined);
  }

  function defaultCallsign(): string | undefined {
    return soleAmateurIdentity(readLicenseDirectory()).callSign;
  }

  const menuCaptureWizardExportDrafts = menuCaptureWizardExportDraftsState();

  function ensureWizardExportDraft(): void {
    const id = savedRadioId.value;

    if (!id || menuCaptureWizardExportDrafts.value[id]) {
      return;
    }

    menuCaptureWizardExportDrafts.value = {
      ...menuCaptureWizardExportDrafts.value,
      [id]: {
        callsign: defaultCallsign() ?? '',
        operatorNotes: '',
        firmware: '',
      },
    };
  }

  const callsign = wizardExportDraftField(savedRadioId, 'callsign', defaultCallsign);
  const operatorNotes = wizardExportDraftField(savedRadioId, 'operatorNotes', () => '');
  const firmware = wizardExportDraftField(savedRadioId, 'firmware', () => '');

  function resetWizardAfterStop(): void {
    const id = savedRadioId.value;

    if (!id) {
      return;
    }

    menuCaptureWizardExportDrafts.value = {
      ...menuCaptureWizardExportDrafts.value,
      [id]: {
        callsign: defaultCallsign() ?? '',
        operatorNotes: '',
        firmware: '',
      },
    };
  }

  watch(
    savedRadioId,
    (id) => {
      if (id) {
        ensureWizardExportDraft();
      }
    },
    { immediate: true },
  );

  function menuLookup(menuNumber: number) {
    if (!memoryMap.value) {
      return lookupMenuCaptureByNumber({ version: '0', structs: [] }, menuNumber);
    }

    return lookupMenuCaptureByNumber(memoryMap.value, menuNumber);
  }

  watch(
    () => savedRadio.value?.id,
    () => {
      void loadPersistedSession();
    },
    { immediate: true },
  );

  watch(
    () => [cardRadio.value?.model, configurations.value.length] as const,
    () => {
      void refreshIgnoreList();
    },
  );

  return {
    session,
    loadingSession,
    captureBusy,
    canPersist,
    hasBaseline,
    isCaptureActive: computed(() => menuCaptureActive(cardId.value)),
    cardId,
    savedRadio,
    cardRadio,
    catalogRadioId,
    wizardGate,
    configurations,
    activeConfig: activeConfig as ComputedRef<LoadedRadioConfig | undefined>,
    ignoreEntries,
    readBaseline,
    readStepImage,
    recordCapturedStep,
    patchLastCapturedStep,
    redoLastStep,
    redoFromStep,
    restoreBaseline,
    verifyRestoredBaseline,
    exportCapture,
    exportCaptureToDownloads,
    completeExportedSession,
    releasePortHold,
    discardSession,
    defaultCallsign,
    callsign,
    operatorNotes,
    firmware,
    resetWizardAfterStop,
    menuLookup,
    analyzeMenuCaptureStep,
    memoryMap,
    memoryConfig,
  };
}
