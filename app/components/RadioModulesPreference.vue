<script setup lang="ts">
import type { RadioCatalogRecord } from '~/utils/radio-catalog-db';
import {
  installOfficialModule,
  switchAllToVerifiedModules,
  switchToVerifiedModule,
  installPickedLocalModuleFile,
  updateInstalledModule,
  isModuleInstallPath,
  pickLocalModuleFile,
  sha256HexForLocalFile,
} from '~/utils/radio-module-install';
import {
  buildAvailableBetaGroups,
  buildAvailableManufacturerGroups,
  groupInstalledRadiosByManufacturer,
  installedDriverVersionLabel,
  installedRadiosEligibleForVerifiedSwitch,
  radioDisplayName,
  type AvailableRadioModelItem,
  type InstalledRadioListItem,
} from '~/utils/radio-module-listing';
import { driverTrustBadges, type DriverTrustBadge } from '~/utils/driver-trust-badge';
import {
  betaDriversToggleStep,
  betaDriversWarningConfirmed,
} from '~/utils/beta-driver-toggle';
import {
  DRIVER_VERSION_CHANGE_UNSAVED_BODY,
  shouldUnloadAfterDriverVersionChange,
} from '~/utils/driver-version-change';
import {
  isBetaDriverRecord,
  isBetaZipFileName,
  moduleIdFromZipName,
  versionFromZipName,
} from '~/utils/radio-module-semver';
import { isTauriRuntime } from '~/utils/radio-memory-file-io';

const TRANSFER_BLOCKED = 'Finish or cancel the read or write on this radio first.';

const toast = useToast();
const {
  refreshCatalogState,
  uninstallRadio,
  unloadCardsForModel,
  modelHasInFlightTransfer,
  modelHasUnsavedOpenCard,
} = useRadio();
const {
  catalogRecords,
  catalogEntries,
  catalogFailure,
  catalogLoading,
  betaSettings,
  betaCatalogEntries,
  betaCatalogFailure,
  betaCatalogLoading,
  installedListItems,
  refreshInstalledRadios,
  loadOfficialCatalog,
  loadBetaCatalog,
  reload,
  setBetaDriversEnabled,
} = useRadioModuleCatalog();
const busyKey = ref<string | undefined>();
const removeConfirmOpen = ref(false);
const pendingRemoveRecord = ref<RadioCatalogRecord | undefined>();
const localWarningOpen = ref(false);
const betaInstallOpen = ref(false);
const pendingLocalFile = ref<{ path: string; kind: 'zip' | 'json' } | undefined>();
const pendingBetaSha256 = ref<string | undefined>();
const betaEnableOpen = ref(false);
const pendingBetaCatalogEntry = ref<AvailableRadioModelItem | undefined>();
const catalogBetaInstallOpen = ref(false);
const switchBetaOpen = ref(false);
const switchStableOpen = ref(false);
const pendingSwitchItem = ref<InstalledRadioListItem | undefined>();
const versionChangeConfirmOpen = ref(false);
let pendingVersionChange: (() => Promise<void>) | undefined;

const installedGroups = computed(() => groupInstalledRadiosByManufacturer(installedListItems.value));
const availableGroups = computed(() =>
  buildAvailableManufacturerGroups(catalogRecords.value, catalogEntries.value),
);
const betaAvailableGroups = computed(() =>
  buildAvailableBetaGroups(catalogRecords.value, betaCatalogEntries.value),
);
const switchToVerifiedTargets = computed(() => installedRadiosEligibleForVerifiedSwitch(installedListItems.value));

const removeConfirmMessage = computed(() => {
  const record = pendingRemoveRecord.value;

  if (!record) {
    return '';
  }

  if (record.sourcePath && (record.source === 'installed' || isModuleInstallPath(record.sourcePath))) {
    return `Remove ${record.manufacturer} ${record.name} from your catalog? This also deletes the installed module files from this computer.`;
  }

  return `Remove ${record.manufacturer} ${record.name} from your catalog? The original file on disk is not deleted.`;
});

function sourceBadge(
  record: RadioCatalogRecord,
  catalogEntry?: InstalledRadioListItem['catalogEntry'],
): DriverTrustBadge[] {
  return driverTrustBadges({ record, catalogEntry });
}

const pendingBetaVersion = computed(() => {
  const picked = pendingLocalFile.value;

  if (!picked || picked.kind !== 'zip') {
    return undefined;
  }

  const segments = picked.path.replace(/\\/g, '/').split('/');
  const fileName = segments[segments.length - 1] ?? picked.path;
  return versionFromZipName(fileName);
});

const switchBetaMessage = computed(() => {
  const item = pendingSwitchItem.value;
  const betaEntry = item?.betaEntry;

  if (!item || !betaEntry) {
    return '';
  }

  const name = radioDisplayName(item.record.manufacturer, item.record.name);
  return `Switch from stable v${item.record.version} to beta v${betaEntry.version}? ${name} ${betaEntry.version} is a beta driver. It has had little testing. It can read a radio wrongly or stop partway. Back up your radio first and report problems on GitHub. Your saved radios keep working. Open cards for this radio will unload their memory, and any unsaved edits on those cards will be discarded. Read from the radio again after the switch.`;
});

const switchStableMessage = computed(() => {
  const item = pendingSwitchItem.value;
  const stableEntry = item?.stableEntry;

  if (!item || !stableEntry) {
    return '';
  }

  return `Replace beta v${item.record.version} with stable v${stableEntry.version}? Stable is the tested driver. The beta files on this computer will be removed. Your saved radios keep working. Open cards for this radio will unload their memory, and any unsaved edits on those cards will be discarded. Read from the radio again after the switch.`;
});

const catalogBetaInstallMessage = computed(() => {
  const radio = pendingBetaCatalogEntry.value;

  if (!radio) {
    return '';
  }

  const name = radioDisplayName(radio.entry.manufacturer, radio.entry.name);
  return `${name} ${radio.entry.version} is a beta driver. It is less tested than other drivers. Radios you save with it keep working if you remove it.`;
});

const anyBusy = computed(() => busyKey.value !== undefined);

function actionBlockedReason(
  item: InstalledRadioListItem,
  catalogReason: string | undefined,
): string | undefined {
  if (catalogReason) {
    return catalogReason;
  }

  if (modelHasInFlightTransfer(item.record.modelId)) {
    return TRANSFER_BLOCKED;
  }

  return undefined;
}

function updateBlockedReason(item: InstalledRadioListItem): string | undefined {
  return actionBlockedReason(item, item.updateBlockedReason);
}

function switchToBetaBlockedReason(item: InstalledRadioListItem): string | undefined {
  if (item.switchToBetaBlockedReason) {
    return item.switchToBetaBlockedReason;
  }

  if (item.canSwitchToBeta && modelHasInFlightTransfer(item.record.modelId)) {
    return TRANSFER_BLOCKED;
  }

  return undefined;
}

function switchToStableBlockedReason(item: InstalledRadioListItem): string | undefined {
  if (item.switchToOfficialBlockedReason) {
    return item.switchToOfficialBlockedReason;
  }

  if (item.canSwitchToOfficial && modelHasInFlightTransfer(item.record.modelId)) {
    return TRANSFER_BLOCKED;
  }

  return undefined;
}

function runWithUnsavedGuard(modelIds: string | string[], action: () => Promise<void>): void {
  const ids = Array.isArray(modelIds) ? modelIds : [modelIds];

  if (ids.some((id) => modelHasUnsavedOpenCard(id))) {
    pendingVersionChange = action;
    versionChangeConfirmOpen.value = true;
    return;
  }

  void action();
}

function afterDriverVersionChange(modelId: string, previousVersion: string, nextVersion: string): void {
  if (shouldUnloadAfterDriverVersionChange(previousVersion, nextVersion)) {
    unloadCardsForModel(modelId);
  }
}

function modelIdFromPickedFile(picked: { path: string; kind: 'zip' | 'json' }): string | undefined {
  if (picked.kind !== 'zip') {
    return undefined;
  }

  return moduleIdFromZipName(localZipFileName(picked.path));
}

function isBusy(key: string): boolean {
  return busyKey.value === key;
}

function requireDesktopApp(): boolean {
  if (isTauriRuntime()) {
    return true;
  }

  toast.add({
    title: 'Desktop app required',
    description: 'Install radio modules from the Tauri desktop build.',
    color: 'warning',
    icon: 'i-lucide-monitor',
  });
  return false;
}

async function installRadio(radio: AvailableRadioModelItem): Promise<void> {
  if (!requireDesktopApp()) {
    return;
  }

  busyKey.value = radio.entry.id;

  try {
    const result = await installOfficialModule(radio.entry);
    await refreshCatalogState();
    await refreshInstalledRadios();
    const installedNames = result.radios
      .map((installed) => radioDisplayName(installed.id.manufacturer, installed.id.name))
      .join(', ');
    toast.add({
      title: 'Radio installed',
      description: installedNames || radio.name,
      color: 'success',
      icon: 'i-lucide-check',
    });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : 'Install failed';
    toast.add({
      title: 'Could not install radio',
      description: message,
      color: 'error',
      icon: 'i-lucide-circle-alert',
    });
  } finally {
    busyKey.value = undefined;
  }
}

async function switchCatalogEntryToVerified(
  entry: RadioModuleCatalogEntry,
  previousVersion: string,
): Promise<void> {
  if (!requireDesktopApp()) {
    return;
  }

  busyKey.value = `switch:${entry.id}`;

  try {
    await switchToVerifiedModule(entry);
    await refreshCatalogState();
    await refreshInstalledRadios();
    const record = catalogRecords.value.find((row) => row.modelId === entry.id);
    const nextVersion = record?.version ?? entry.version;
    afterDriverVersionChange(entry.id, previousVersion, nextVersion);
    toast.add({
      title: 'Switched to verified driver',
      description: record
        ? radioDisplayName(record.manufacturer, record.name)
        : entry.name,
      color: 'success',
      icon: 'i-lucide-check',
    });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : 'Switch failed';
    toast.add({
      title: 'Could not switch to verified driver',
      description: message,
      color: 'error',
      icon: 'i-lucide-circle-alert',
    });
  } finally {
    busyKey.value = undefined;
  }
}

function switchRadioToVerified(item: InstalledRadioListItem): void {
  if (!item.catalogEntry) {
    return;
  }

  runWithUnsavedGuard(item.record.modelId, () =>
    switchCatalogEntryToVerified(item.catalogEntry!, item.record.version),
  );
}

function switchCatalogRadioToVerified(radio: AvailableRadioModelItem): void {
  const installed = catalogRecords.value.find((row) => row.modelId === radio.entry.id);

  if (!installed) {
    void switchCatalogEntryToVerified(radio.entry, radio.entry.version);
    return;
  }

  runWithUnsavedGuard(installed.modelId, () =>
    switchCatalogEntryToVerified(radio.entry, installed.version),
  );
}

function switchAllToVerified(): void {
  if (!requireDesktopApp()) {
    return;
  }

  const targets = switchToVerifiedTargets.value;

  if (targets.length < 2) {
    return;
  }

  runWithUnsavedGuard(
    targets.map((item) => item.record.modelId),
    () => runSwitchAllToVerified(targets),
  );
}

async function runSwitchAllToVerified(targets: InstalledRadioListItem[]): Promise<void> {
  busyKey.value = 'switch-all';
  const previousVersions = new Map(targets.map((item) => [item.record.modelId, item.record.version]));

  try {
    const entries = targets.flatMap((item) => (item.catalogEntry ? [item.catalogEntry] : []));
    const result = await switchAllToVerifiedModules(entries);
    await refreshCatalogState();
    await refreshInstalledRadios();

    for (const modelId of result.switchedIds) {
      const record = catalogRecords.value.find((row) => row.modelId === modelId);
      const previousVersion = previousVersions.get(modelId);

      if (record && previousVersion) {
        afterDriverVersionChange(modelId, previousVersion, record.version);
      }
    }

    if (result.failures.length === 0) {
      toast.add({
        title: 'Switched to verified drivers',
        description: `${result.switchedIds.length} radios now use the stable catalog.`,
        color: 'success',
        icon: 'i-lucide-check',
      });
      return;
    }

    const failedNames = result.failures.map((failure) => failure.id).join(', ');
    const detail = result.failures[0]?.message ?? 'Switch failed';

    if (result.switchedIds.length === 0) {
      toast.add({
        title: 'Could not switch to verified drivers',
        description: detail,
        color: 'error',
        icon: 'i-lucide-circle-alert',
      });
      return;
    }

    toast.add({
      title: 'Some drivers stayed on the local file',
      description: `Switched ${result.switchedIds.length}. ${failedNames} stayed unverified: ${detail}`,
      color: 'warning',
      icon: 'i-lucide-circle-alert',
    });
  } finally {
    busyKey.value = undefined;
  }
}

function requestUpdateRadio(item: InstalledRadioListItem): void {
  runWithUnsavedGuard(item.record.modelId, () => runUpdateRadio(item));
}

function cancelVersionChangeConfirm(): void {
  versionChangeConfirmOpen.value = false;
  pendingVersionChange = undefined;
}

async function confirmVersionChange(): Promise<void> {
  const action = pendingVersionChange;
  versionChangeConfirmOpen.value = false;
  pendingVersionChange = undefined;

  if (action) {
    await action();
  }
}

async function runUpdateRadio(item: InstalledRadioListItem): Promise<void> {
  if (!item.catalogEntry) {
    return;
  }

  if (!requireDesktopApp()) {
    return;
  }

  const previousVersion = item.record.version;
  busyKey.value = item.catalogEntry.id;

  try {
    await updateInstalledModule(item.catalogEntry, item.record);
    afterDriverVersionChange(item.record.modelId, previousVersion, item.catalogEntry.version);

    await refreshCatalogState();
    await refreshInstalledRadios();
    toast.add({
      title: 'Radio updated',
      description: radioDisplayName(item.record.manufacturer, item.record.name),
      color: 'success',
      icon: 'i-lucide-check',
    });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : 'Update failed';
    toast.add({
      title: 'Could not update radio',
      description: message,
      color: 'error',
      icon: 'i-lucide-circle-alert',
    });
  } finally {
    busyKey.value = undefined;
  }
}

function requestRemoveRadio(record: RadioCatalogRecord): void {
  pendingRemoveRecord.value = record;
  removeConfirmOpen.value = true;
}

function cancelRemoveRadio(): void {
  removeConfirmOpen.value = false;
  pendingRemoveRecord.value = undefined;
}

async function confirmRemoveRadio(): Promise<void> {
  const record = pendingRemoveRecord.value;

  if (!record) {
    return;
  }

  busyKey.value = record.modelId;
  removeConfirmOpen.value = false;

  try {
    await uninstallRadio(record);
    await refreshInstalledRadios();
  } finally {
    busyKey.value = undefined;
    pendingRemoveRecord.value = undefined;
  }
}

function localZipFileName(path: string): string {
  const segments = path.replace(/\\/g, '/').split('/');
  return segments[segments.length - 1] ?? path;
}

async function onInstallFromFile(): Promise<void> {
  if (!requireDesktopApp()) {
    return;
  }

  try {
    const picked = await pickLocalModuleFile();

    if (!picked) {
      return;
    }

    pendingLocalFile.value = picked;
    pendingBetaSha256.value = undefined;

    if (picked.kind === 'zip' && isBetaZipFileName(localZipFileName(picked.path))) {
      try {
        pendingBetaSha256.value = await sha256HexForLocalFile(picked.path);
      } catch (cause) {
        const message = cause instanceof Error ? cause.message : 'Could not hash file';
        toast.add({
          title: 'Could not read beta zip',
          description: message,
          color: 'error',
          icon: 'i-lucide-circle-alert',
        });
        pendingLocalFile.value = undefined;
        return;
      }

      betaInstallOpen.value = true;
      return;
    }

    localWarningOpen.value = true;
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : 'Could not open file';
    toast.add({
      title: 'Could not open file',
      description: message,
      color: 'error',
      icon: 'i-lucide-circle-alert',
    });
  }
}

async function runLocalInstall(picked: { path: string; kind: 'zip' | 'json' }): Promise<void> {
  busyKey.value = picked.path;
  const previousVersions = new Map(catalogRecords.value.map((row) => [row.modelId, row.version]));

  try {
    const result = await installPickedLocalModuleFile(picked);
    for (const radio of result.radios) {
      const modelId = String(radio.id.model);
      const previousVersion = previousVersions.get(modelId);

      if (previousVersion) {
        afterDriverVersionChange(modelId, previousVersion, result.version);
      }
    }

    await refreshCatalogState();
    await refreshInstalledRadios();
    const isBeta =
      picked.kind === 'zip' && isBetaZipFileName(localZipFileName(picked.path));
    toast.add({
      title: isBeta ? 'Beta driver installed' : 'Unverified radio installed',
      description: `Added ${result.radios.map((radio) => radio.id.name).join(', ')}`,
      color: 'success',
      icon: 'i-lucide-check',
    });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : 'Install failed';
    toast.add({
      title: 'Could not install local module',
      description: message,
      color: 'error',
      icon: 'i-lucide-circle-alert',
    });
  } finally {
    busyKey.value = undefined;
  }
}

async function confirmLocalInstall(): Promise<void> {
  const picked = pendingLocalFile.value;
  localWarningOpen.value = false;
  pendingLocalFile.value = undefined;

  if (!picked) {
    return;
  }

  const modelId = modelIdFromPickedFile(picked);

  if (modelId) {
    runWithUnsavedGuard(modelId, () => runLocalInstall(picked));
    return;
  }

  await runLocalInstall(picked);
}

async function confirmBetaInstall(): Promise<void> {
  const picked = pendingLocalFile.value;
  betaInstallOpen.value = false;
  pendingLocalFile.value = undefined;
  pendingBetaSha256.value = undefined;

  if (!picked) {
    return;
  }

  const modelId = modelIdFromPickedFile(picked);

  if (modelId) {
    runWithUnsavedGuard(modelId, () => runLocalInstall(picked));
    return;
  }

  await runLocalInstall(picked);
}

function cancelLocalInstall(): void {
  localWarningOpen.value = false;
  pendingLocalFile.value = undefined;
}

function cancelBetaInstall(): void {
  betaInstallOpen.value = false;
  pendingLocalFile.value = undefined;
  pendingBetaSha256.value = undefined;
}

function onBetaDriversToggle(enabled: boolean): void {
  const step = betaDriversToggleStep(betaSettings.value, enabled);

  if (step.openWarning) {
    betaEnableOpen.value = true;
    return;
  }

  setBetaDriversEnabled(step.settings.enabled, step.settings.acknowledgedAt);
}

function cancelBetaEnable(): void {
  betaEnableOpen.value = false;
}

function confirmBetaEnable(): void {
  betaEnableOpen.value = false;
  const confirmed = betaDriversWarningConfirmed();
  setBetaDriversEnabled(true, confirmed.acknowledgedAt);
}

function requestCatalogBetaInstall(radio: AvailableRadioModelItem): void {
  pendingBetaCatalogEntry.value = radio;
  catalogBetaInstallOpen.value = true;
}

function cancelCatalogBetaInstall(): void {
  catalogBetaInstallOpen.value = false;
  pendingBetaCatalogEntry.value = undefined;
}

async function confirmCatalogBetaInstall(): Promise<void> {
  const radio = pendingBetaCatalogEntry.value;
  catalogBetaInstallOpen.value = false;
  pendingBetaCatalogEntry.value = undefined;

  if (!radio) {
    return;
  }

  await installRadio(radio);
}

function requestSwitchToBeta(item: InstalledRadioListItem): void {
  pendingSwitchItem.value = item;
  switchBetaOpen.value = true;
}

function requestSwitchToStable(item: InstalledRadioListItem): void {
  pendingSwitchItem.value = item;
  switchStableOpen.value = true;
}

function cancelSwitchBeta(): void {
  switchBetaOpen.value = false;
  pendingSwitchItem.value = undefined;
}

function cancelSwitchStable(): void {
  switchStableOpen.value = false;
  pendingSwitchItem.value = undefined;
}

async function runDriverSwitch(item: InstalledRadioListItem, target: 'beta' | 'official'): Promise<void> {
  const entry = target === 'beta' ? item.betaEntry : item.stableEntry;

  if (!entry) {
    return;
  }

  if (!requireDesktopApp()) {
    return;
  }

  if (modelHasInFlightTransfer(item.record.modelId)) {
    return;
  }

  busyKey.value = `${target === 'beta' ? 'switch-beta' : 'switch-official'}:${entry.id}`;

  try {
    const previousVersion = item.record.version;
    await updateInstalledModule(entry, item.record);
    afterDriverVersionChange(item.record.modelId, previousVersion, entry.version);
    await refreshCatalogState();
    await refreshInstalledRadios();
    toast.add({
      title: target === 'beta' ? 'Switched to beta driver' : 'Switched to stable driver',
      description: radioDisplayName(item.record.manufacturer, item.record.name),
      color: 'success',
      icon: 'i-lucide-check',
    });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : 'Switch failed';
    toast.add({
      title: 'Could not switch driver',
      description: message,
      color: 'error',
      icon: 'i-lucide-circle-alert',
    });
  } finally {
    busyKey.value = undefined;
  }
}

async function confirmSwitchBeta(): Promise<void> {
  const item = pendingSwitchItem.value;
  switchBetaOpen.value = false;
  pendingSwitchItem.value = undefined;

  if (!item) {
    return;
  }

  runWithUnsavedGuard(item.record.modelId, () => runDriverSwitch(item, 'beta'));
}

async function confirmSwitchStable(): Promise<void> {
  const item = pendingSwitchItem.value;
  switchStableOpen.value = false;
  pendingSwitchItem.value = undefined;

  if (!item) {
    return;
  }

  runWithUnsavedGuard(item.record.modelId, () => runDriverSwitch(item, 'official'));
}

onMounted(() => {
  void reload();
});
</script>

<template>
  <div class="flex flex-col gap-4">
    <div class="overflow-hidden rounded-xl bg-default shadow-sm ring-1 ring-default">
      <div class="flex flex-col gap-4 px-4 py-4">
        <div class="flex items-start justify-between gap-3">
          <div class="min-w-0">
            <p class="text-sm font-medium text-highlighted">Installed drivers</p>
            <p class="text-xs text-muted">
              Drivers on this computer, from the stable catalog, the beta catalog, community sources, or a local file.
            </p>
          </div>
          <div class="flex shrink-0 items-center gap-2">
            <UButton
              v-if="switchToVerifiedTargets.length >= 2"
              label="Switch all to verified"
              color="primary"
              variant="outline"
              size="xs"
              icon="i-lucide-shield-check"
              :loading="busyKey === 'switch-all'"
              :disabled="anyBusy"
              @click="switchAllToVerified"
            />
            <UButton
              color="neutral"
              variant="ghost"
              icon="i-lucide-refresh-cw"
              size="xs"
              aria-label="Refresh radio catalog"
              :loading="catalogLoading"
              :disabled="anyBusy"
              @click="reload"
            />
          </div>
        </div>

        <div class="flex items-center justify-between gap-3 rounded-lg bg-muted px-3 py-2.5">
          <div class="min-w-0">
            <p class="text-sm font-medium text-highlighted">Show beta drivers</p>
          </div>
          <USwitch
            :model-value="betaSettings.enabled"
            aria-label="Show beta drivers"
            @update:model-value="onBetaDriversToggle"
          />
        </div>

        <ul v-if="installedGroups.length > 0" class="divide-y divide-default rounded-lg bg-muted">
          <li
            v-for="group in installedGroups"
            :key="group.manufacturer"
            class="px-3 py-2.5"
          >
            <div class="flex items-center gap-3">
              <div class="relative flex size-9 shrink-0 items-center justify-center rounded-lg bg-default ring-1 ring-default">
                <UIcon name="i-lucide-radio" class="size-4 text-highlighted" />
                <span
                  v-if="group.radios.some((radio) => radio.updateAvailable)"
                  class="absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full bg-info ring-2 ring-muted"
                  aria-label="Update available"
                />
              </div>
              <div class="min-w-0 flex-1">
                <p class="truncate text-sm font-medium text-highlighted">{{ group.manufacturer }}</p>
              </div>
            </div>
            <ul class="mt-1">
              <li
                v-for="item in group.radios"
                :key="item.record.modelId"
                class="flex items-center gap-3 py-1.5 pl-12"
              >
                <div class="min-w-0 flex-1">
                  <p class="truncate text-sm text-highlighted">
                    {{ radioDisplayName(item.record.manufacturer, item.record.name) }}
                  </p>
                  <p class="truncate text-xs text-muted">
                    {{ installedDriverVersionLabel(item.record) }}
                    <span v-if="item.readOnlyDriver" class="text-muted"> · Read-only</span>
                  </p>
                </div>
                <div class="flex shrink-0 items-center gap-2">
                  <UTooltip
                    v-if="item.updateAvailable && (!item.canUpdate || updateBlockedReason(item))"
                    :text="updateBlockedReason(item)"
                  >
                    <span class="inline-flex">
                      <UButton
                        label="Update"
                        color="primary"
                        variant="subtle"
                        size="xs"
                        icon="i-lucide-download"
                        disabled
                      />
                    </span>
                  </UTooltip>
                  <UButton
                    v-else-if="item.canUpdate && item.catalogEntry"
                    label="Update"
                    color="primary"
                    variant="subtle"
                    size="xs"
                    icon="i-lucide-download"
                    :loading="isBusy(item.catalogEntry.id)"
                    :disabled="anyBusy"
                    @click="requestUpdateRadio(item)"
                  />
                  <UButton
                    v-if="item.canSwitchToVerified && item.catalogEntry"
                    label="Switch to verified"
                    color="primary"
                    variant="subtle"
                    size="xs"
                    icon="i-lucide-shield-check"
                    :loading="isBusy(`switch:${item.catalogEntry.id}`)"
                    :disabled="anyBusy"
                    @click="switchRadioToVerified(item)"
                  />
                  <UTooltip
                    v-if="item.showSwitchToBeta && item.betaEntry"
                    :text="switchToBetaBlockedReason(item)"
                    :disabled="!switchToBetaBlockedReason(item)"
                  >
                    <span class="inline-flex">
                      <UButton
                        :label="`Switch to beta v${item.betaEntry.version}`"
                        color="primary"
                        variant="subtle"
                        size="xs"
                        icon="i-lucide-flask-conical"
                        :loading="isBusy(`switch-beta:${item.betaEntry.id}`)"
                        :disabled="
                          !item.canSwitchToBeta ||
                          Boolean(switchToBetaBlockedReason(item)) ||
                          anyBusy
                        "
                        @click="requestSwitchToBeta(item)"
                      />
                    </span>
                  </UTooltip>
                  <UTooltip
                    v-if="item.showSwitchToStable && item.stableEntry"
                    :text="switchToStableBlockedReason(item)"
                    :disabled="!switchToStableBlockedReason(item)"
                  >
                    <span class="inline-flex">
                      <UButton
                        :label="`Switch to stable v${item.stableEntry.version}`"
                        color="primary"
                        variant="subtle"
                        size="xs"
                        icon="i-lucide-shield-check"
                        :loading="isBusy(`switch-official:${item.stableEntry.id}`)"
                        :disabled="
                          !item.canSwitchToOfficial ||
                          Boolean(switchToStableBlockedReason(item)) ||
                          anyBusy
                        "
                        @click="requestSwitchToStable(item)"
                      />
                    </span>
                  </UTooltip>
                  <UTooltip
                    v-else-if="item.record.source === 'user' && !isBetaDriverRecord(item.record) && item.catalogEntry && !item.canSwitchToVerified"
                    :text="item.switchBlockedReason"
                  >
                    <span class="inline-flex">
                      <UButton
                        label="Switch to verified"
                        color="primary"
                        variant="subtle"
                        size="xs"
                        icon="i-lucide-shield-check"
                        disabled
                      />
                    </span>
                  </UTooltip>
                  <DriverTrustBadges :badges="sourceBadge(item.record, item.catalogEntry)" />
                  <UButton
                    color="neutral"
                    variant="ghost"
                    icon="i-lucide-trash-2"
                    size="xs"
                    aria-label="Remove driver"
                    :disabled="anyBusy"
                    @click="requestRemoveRadio(item.record)"
                  />
                </div>
              </li>
            </ul>
          </li>
        </ul>
        <p v-else class="text-sm text-muted">No drivers installed yet.</p>
      </div>
    </div>

    <div class="overflow-hidden rounded-xl bg-default shadow-sm ring-1 ring-default">
      <div class="flex flex-col gap-4 px-4 py-4">
        <div class="min-w-0">
          <p class="text-sm font-medium text-highlighted">Available drivers</p>
          <p class="text-xs text-muted">
            Official modules grouped by manufacturer. Install only the models you own, then add each radio under
            Preferences → Radios.
          </p>
        </div>

        <div v-if="catalogLoading && catalogEntries.length === 0" class="flex items-center gap-2 text-sm text-muted">
          <UIcon name="i-lucide-loader-circle" class="size-4 animate-spin" />
          Loading stable catalog…
        </div>

        <div v-else-if="catalogFailure" class="rounded-lg bg-muted px-3 py-3 text-sm">
          <p class="font-medium text-highlighted">{{ catalogFailure.title }}</p>
          <p class="mt-1 text-muted">{{ catalogFailure.detail }}</p>
          <p class="mt-2 text-muted">{{ catalogFailure.guidance }}</p>
          <UButton class="mt-3" size="sm" color="neutral" variant="outline" label="Retry" @click="loadOfficialCatalog" />
        </div>

        <ul v-else-if="availableGroups.length > 0" class="divide-y divide-default rounded-lg bg-muted">
          <li
            v-for="group in availableGroups"
            :key="group.manufacturer"
            class="px-3 py-2.5"
          >
            <div class="flex items-center gap-3">
              <div class="flex size-9 shrink-0 items-center justify-center rounded-lg bg-default ring-1 ring-default">
                <UIcon name="i-lucide-radio" class="size-4 text-highlighted" />
              </div>
              <div class="min-w-0 flex-1">
                <p class="truncate text-sm font-medium text-highlighted">{{ group.manufacturer }}</p>
              </div>
            </div>
            <ul class="mt-1">
              <li
                v-for="radio in group.radios"
                :key="radio.modelId"
                class="flex items-center gap-3 py-1.5 pl-12"
              >
                <div class="min-w-0 flex-1">
                  <p class="truncate text-sm text-highlighted">{{ radio.name }}</p>
                  <p class="truncate text-xs text-muted">v{{ radio.entry.version }}</p>
                </div>
                <DriverTrustBadges :badges="driverTrustBadges({ catalogEntry: radio.entry })" />
                <UBadge
                  v-if="radio.installedOfficially"
                  label="Installed"
                  color="success"
                  variant="subtle"
                  size="sm"
                />
                <UBadge
                  v-else-if="radio.installedBeta"
                  label="Beta installed"
                  color="info"
                  variant="subtle"
                  size="sm"
                />
                <div
                  v-else-if="radio.installedUnverified && radio.canSwitchToVerified"
                  class="flex items-center gap-2"
                >
                  <UBadge
                    label="Local file installed"
                    color="warning"
                    variant="subtle"
                    size="sm"
                  />
                  <UButton
                    label="Switch to verified"
                    color="primary"
                    size="xs"
                    icon="i-lucide-shield-check"
                    :loading="isBusy(`switch:${radio.entry.id}`)"
                    :disabled="anyBusy"
                    @click="switchCatalogRadioToVerified(radio)"
                  />
                </div>
                <UBadge
                  v-else-if="radio.installedUnverified"
                  label="Local file installed"
                  color="warning"
                  variant="subtle"
                  size="sm"
                />
                <UTooltip v-else-if="!radio.canInstall" :text="radio.installBlockedReason">
                  <span class="inline-flex">
                    <UButton
                      label="Install"
                      color="primary"
                      size="xs"
                      icon="i-lucide-download"
                      disabled
                    />
                  </span>
                </UTooltip>
                <UButton
                  v-else
                  label="Install"
                  color="primary"
                  size="xs"
                  icon="i-lucide-download"
                  :loading="isBusy(radio.entry.id)"
                  :disabled="anyBusy"
                  @click="installRadio(radio)"
                />
              </li>
            </ul>
          </li>
        </ul>
        <p v-else class="text-sm text-muted">All stable drivers are installed.</p>

        <div v-if="betaSettings.enabled" class="flex flex-col gap-3 border-t border-default pt-4">
          <div class="min-w-0">
            <p class="text-sm font-medium text-highlighted">Beta drivers</p>
          </div>

          <div v-if="betaCatalogLoading && betaCatalogEntries.length === 0" class="flex items-center gap-2 text-sm text-muted">
            <UIcon name="i-lucide-loader-circle" class="size-4 animate-spin" />
            <span>Loading…</span>
          </div>

          <div v-else-if="betaCatalogFailure" class="rounded-lg bg-muted px-3 py-3 text-sm">
            <p class="font-medium text-highlighted">{{ betaCatalogFailure.title }}</p>
            <p class="mt-1 text-muted">{{ betaCatalogFailure.detail }}</p>
            <p class="mt-2 text-muted">{{ betaCatalogFailure.guidance }}</p>
            <UButton class="mt-3" size="sm" color="neutral" variant="outline" label="Retry" @click="loadBetaCatalog" />
          </div>

          <ul v-else-if="betaAvailableGroups.length > 0" class="divide-y divide-default rounded-lg bg-muted">
            <li
              v-for="group in betaAvailableGroups"
              :key="`beta-${group.manufacturer}`"
              class="px-3 py-2.5"
            >
              <div class="flex items-center gap-3">
                <div class="flex size-9 shrink-0 items-center justify-center rounded-lg bg-default ring-1 ring-default">
                  <UIcon name="i-lucide-flask-conical" class="size-4 text-highlighted" />
                </div>
                <div class="min-w-0 flex-1">
                  <p class="truncate text-sm font-medium text-highlighted">{{ group.manufacturer }}</p>
                </div>
              </div>
              <ul class="mt-1">
                <li
                  v-for="radio in group.radios"
                  :key="radio.modelId"
                  class="flex items-center gap-3 py-1.5 pl-12"
                >
                  <div class="min-w-0 flex-1">
                    <p class="truncate text-sm text-highlighted">{{ radio.name }}</p>
                    <p class="truncate text-xs text-muted">v{{ radio.entry.version }}</p>
                  </div>
                  <DriverTrustBadges :badges="driverTrustBadges({ catalogEntry: radio.entry, beta: true })" />
                  <UTooltip v-if="!radio.canInstall" :text="radio.installBlockedReason">
                    <span class="inline-flex">
                      <UButton label="Install" color="primary" size="xs" icon="i-lucide-download" disabled />
                    </span>
                  </UTooltip>
                  <UButton
                    v-else
                    label="Install"
                    color="primary"
                    size="xs"
                    icon="i-lucide-download"
                    :loading="isBusy(radio.entry.id)"
                    :disabled="anyBusy"
                    @click="requestCatalogBetaInstall(radio)"
                  />
                </li>
              </ul>
            </li>
          </ul>
        </div>

        <div>
          <UButton
            label="Install from file…"
            color="neutral"
            variant="ghost"
            icon="i-lucide-folder-open"
            :disabled="anyBusy"
            @click="onInstallFromFile"
          />
        </div>
      </div>
    </div>
  </div>

  <UModal v-model:open="removeConfirmOpen" :ui="{ content: 'sm:max-w-md' }">
    <template #content>
      <div class="flex flex-col gap-4 p-5">
        <div>
          <h2 class="text-lg font-semibold text-highlighted">Remove driver?</h2>
          <p class="mt-2 text-sm text-muted">
            {{ removeConfirmMessage }}
          </p>
        </div>
        <div class="flex justify-end gap-2">
          <UButton label="Cancel" color="neutral" variant="ghost" @click="cancelRemoveRadio" />
          <UButton
            label="Remove"
            color="error"
            :loading="pendingRemoveRecord !== undefined && anyBusy"
            @click="confirmRemoveRadio"
          />
        </div>
      </div>
    </template>
  </UModal>

  <UModal v-model:open="betaInstallOpen" :ui="{ content: 'sm:max-w-md' }">
    <template #content>
      <div class="flex flex-col gap-4 p-5">
        <div>
          <div class="flex items-center gap-2">
            <h2 class="text-lg font-semibold text-highlighted">Install beta driver?</h2>
            <DriverTrustBadges :badges="driverTrustBadges({ record: { source: 'user' }, beta: true })" />
          </div>
          <p class="mt-2 text-sm text-muted">
            Compare the SHA-256 below with the value from the author before installing. Beta drivers are listed in a
            separate beta catalog. Turn on Show beta drivers to see them.
          </p>
          <p v-if="pendingLocalFile" class="mt-2 truncate text-xs text-muted">
            {{ pendingLocalFile.path }}
          </p>
          <p v-if="pendingBetaVersion" class="mt-2 text-sm text-highlighted">
            Version {{ pendingBetaVersion }}
          </p>
          <p v-if="pendingBetaSha256" class="mt-2 break-all font-mono text-xs text-muted">
            sha256:{{ pendingBetaSha256 }}
          </p>
        </div>
        <div class="flex justify-end gap-2">
          <UButton label="Cancel" color="neutral" variant="ghost" @click="cancelBetaInstall" />
          <UButton label="Install beta" color="primary" @click="confirmBetaInstall" />
        </div>
      </div>
    </template>
  </UModal>

  <UModal v-model:open="betaEnableOpen" :ui="{ content: 'sm:max-w-md' }">
    <template #content>
      <div class="flex flex-col gap-4 p-5">
        <div>
          <h2 class="text-lg font-semibold text-highlighted">Show beta drivers?</h2>
          <p class="mt-2 text-sm text-muted">
            Beta drivers have had little testing. They can read a radio wrongly or stop partway. Back up your radio first
            and report problems on GitHub.
          </p>
        </div>
        <div class="flex justify-end gap-2">
          <UButton label="Cancel" color="neutral" variant="ghost" @click="cancelBetaEnable" />
          <UButton label="Show beta drivers" color="primary" @click="confirmBetaEnable" />
        </div>
      </div>
    </template>
  </UModal>

  <UModal v-model:open="catalogBetaInstallOpen" :ui="{ content: 'sm:max-w-md' }">
    <template #content>
      <div class="flex flex-col gap-4 p-5">
        <div>
          <div class="flex items-center gap-2">
            <h2 class="text-lg font-semibold text-highlighted">Install beta driver?</h2>
            <DriverTrustBadges
              :badges="
                pendingBetaCatalogEntry
                  ? driverTrustBadges({ catalogEntry: pendingBetaCatalogEntry.entry, beta: true })
                  : []
              "
            />
          </div>
          <p class="mt-2 text-sm text-muted">{{ catalogBetaInstallMessage }}</p>
        </div>
        <div class="flex justify-end gap-2">
          <UButton label="Cancel" color="neutral" variant="ghost" @click="cancelCatalogBetaInstall" />
          <UButton label="Install beta" color="primary" @click="confirmCatalogBetaInstall" />
        </div>
      </div>
    </template>
  </UModal>

  <UModal v-model:open="switchBetaOpen" :ui="{ content: 'sm:max-w-md' }">
    <template #content>
      <div class="flex flex-col gap-4 p-5">
        <div>
          <h2 class="text-lg font-semibold text-highlighted">Switch to the beta driver?</h2>
          <p class="mt-2 text-sm text-muted">{{ switchBetaMessage }}</p>
        </div>
        <div class="flex justify-end gap-2">
          <UButton label="Cancel" color="neutral" variant="ghost" @click="cancelSwitchBeta" />
          <UButton label="Switch to beta" color="primary" @click="confirmSwitchBeta" />
        </div>
      </div>
    </template>
  </UModal>

  <UModal v-model:open="switchStableOpen" :ui="{ content: 'sm:max-w-md' }">
    <template #content>
      <div class="flex flex-col gap-4 p-5">
        <div>
          <h2 class="text-lg font-semibold text-highlighted">Switch to the stable driver?</h2>
          <p class="mt-2 text-sm text-muted">{{ switchStableMessage }}</p>
        </div>
        <div class="flex justify-end gap-2">
          <UButton label="Cancel" color="neutral" variant="ghost" @click="cancelSwitchStable" />
          <UButton label="Switch to stable" color="primary" @click="confirmSwitchStable" />
        </div>
      </div>
    </template>
  </UModal>

  <UModal v-model:open="versionChangeConfirmOpen" :ui="{ content: 'sm:max-w-md' }">
    <template #content>
      <div class="flex flex-col gap-4 p-5">
        <p class="text-sm text-muted">
          {{ DRIVER_VERSION_CHANGE_UNSAVED_BODY }}
        </p>
        <div class="flex justify-end gap-2">
          <UButton label="Cancel" color="neutral" variant="ghost" @click="cancelVersionChangeConfirm" />
          <UButton label="Continue" color="primary" @click="confirmVersionChange" />
        </div>
      </div>
    </template>
  </UModal>

  <UModal v-model:open="localWarningOpen" :ui="{ content: 'sm:max-w-md' }">
    <template #content>
      <div class="flex flex-col gap-4 p-5">
        <div>
          <div class="flex items-center gap-2">
            <h2 class="text-lg font-semibold text-highlighted">Install unverified module?</h2>
            <DriverTrustBadges :badges="driverTrustBadges({ record: { source: 'user' } })" />
          </div>
          <p class="mt-2 text-sm text-muted">
            Springfield did not publish this file. Installing it is
            <span class="font-medium text-highlighted">at your own risk</span>. A bad module can fail to talk to
            the radio or write incorrect memory.
          </p>
          <p v-if="pendingLocalFile" class="mt-2 truncate text-xs text-muted">
            {{ pendingLocalFile.path }}
          </p>
        </div>
        <div class="flex justify-end gap-2">
          <UButton label="Cancel" color="neutral" variant="ghost" @click="cancelLocalInstall" />
          <UButton label="Install anyway" color="warning" @click="confirmLocalInstall" />
        </div>
      </div>
    </template>
  </UModal>
</template>
