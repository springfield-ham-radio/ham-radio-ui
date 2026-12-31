<script setup lang="ts">
import type { DropdownMenuItem, SplitterItem, TabsItem } from '@nuxt/ui';
import { pageNavPillsProps, pageNavPillsUi } from '~/utils/header-ui';
import { controlSubTabWhenEditorDebugHidden, driverEditorTabItems } from '~/utils/debug-sub-tabs';
import { driverDocumentStatus } from '~/utils/driver-document-state';
import { openDriverJsonFile, readInstalledDriverJson, saveDriverJsonFile } from '~/utils/driver-file-io';
import { importDriverModule } from '~/utils/driver-import';
import {
  createDriverDraft,
  DRIVER_EDITOR_SECTIONS,
  exampleDriverDraft,
  type DriverDraft,
  type DriverEditorSection,
} from '~/utils/driver-draft';
import { isOverlayOpenInDocument } from '~/utils/keyboard-typing-target';
import { driverPageShortcutAction } from '~/utils/driver-page-shortcuts';
import { radioMenuLabel } from '~/utils/radio-module-listing';
import { writeStoredDriverEditor } from '~/utils/driver-document-state';
import { isTauriRuntime, writeTextFile } from '~/utils/radio-memory-file-io';

const {
  draft,
  document,
  fileMissing,
  compiled,
  section,
  replaceDraft,
  markSaved,
  markFileMissing,
  isDirty,
} = useDriverDraft();
const { configurations } = useRadio();
const { panels: developerPanels } = useDeveloperPanels();
const { confirmDialog } = useConfirmDialog();
const { register: registerDriverActions, clear: clearDriverActions } = useDriverEditorActions();
const toast = useToast();
const router = useRouter();

const radioDebugPanel = computed(() => developerPanels.value.radioDebug);
const sectionItems = computed<TabsItem[]>(() => driverEditorTabItems(radioDebugPanel.value));

watch(radioDebugPanel, (radioDebug) => {
  const next = controlSubTabWhenEditorDebugHidden(section.value, radioDebug, 'setup');

  if (next) {
    section.value = next as DriverEditorSection;
  }
});

const activeSection = computed({
  get: () => section.value,
  set: (value: string | number) => {
    if ((DRIVER_EDITOR_SECTIONS as readonly string[]).includes(String(value))) {
      section.value = value as DriverEditorSection;
    }
  },
});

const installedItems = computed(() => {
  return configurations.value
    .map((config) => ({
      label: radioMenuLabel(config.id.manufacturer, config.id.name),
      modelId: String(config.id.model),
    }))
    .sort((left, right) => left.label.localeCompare(right.label));
});

const fieldPanes: SplitterItem[] = [
  { id: 'form', slot: 'form', defaultSize: 50, minSize: 28, class: 'min-h-0 min-w-0' },
  { id: 'guide', slot: 'guide', defaultSize: 50, minSize: 22, class: 'min-h-0 min-w-0' },
];

const DRIVER_PAGE_HELP =
  'Advanced tool for authoring radio memory read and write modules. A wrong protocol step can produce a driver that will not program the radio.';

const cautionDismissed = useState('driver-caution-dismissed', () => false);

const channelMounted = shallowRef(section.value === 'channel');
const memoryMounted = shallowRef(section.value === 'memory');
const protocolMounted = shallowRef(section.value === 'read' || section.value === 'write');
const debugMounted = shallowRef(section.value === 'debug');

const dirty = computed(() => isDirty());
const headerStatus = computed(() =>
  driverDocumentStatus(draft.value, document.value, dirty.value, fileMissing.value),
);

watch(section, (value) => {
  if (value === 'channel') {
    channelMounted.value = true;
  }

  if (value === 'memory') {
    memoryMounted.value = true;
  }

  if (value === 'read' || value === 'write') {
    protocolMounted.value = true;
  }

  if (value === 'debug') {
    debugMounted.value = true;
  }
});

function dismissCaution(): void {
  cautionDismissed.value = true;
}

function driverTitleName(): string {
  return draft.value.name.trim() || draft.value.model.trim() || 'driver';
}

function fileNameFromPath(path: string): string {
  const parts = path.split(/[/\\]/);
  return parts.at(-1) ?? path;
}

async function confirmDiscardIfDirty(targetLabel: string): Promise<boolean> {
  if (!dirty.value) {
    return true;
  }

  const action = await confirmDialog({
    title: 'Save changes before opening another driver?',
    description: `${driverTitleName()} has unsaved changes. Opening ${targetLabel} replaces what is in the editor.`,
    actions: [{ id: 'discard', label: 'Discard changes and open', color: 'error' }],
  });

  return action === 'discard';
}

async function showInvalidFileDialog(fileName: string, filePath: string, message: string, isJson = true): Promise<void> {
  const action = await confirmDialog({
    title: "Can't open this driver file",
    detail: { name: fileName, meta: filePath },
    error: {
      title: isJson ? 'The file is not valid JSON' : 'The file is not a valid driver',
      message: `${message}\n\nNothing in the editor was changed.`,
    },
    cancelLabel: 'Close',
    actions: [{ id: 'choose', label: 'Choose another file…', color: 'primary' }],
    initialFocus: 'choose',
  });

  if (action === 'choose') {
    await openDriverFile();
  }
}

function finishOpen(
  next: DriverDraft,
  options: { origin: 'new' | 'example' | 'file' | 'installed'; filePath?: string; fileName?: string },
  toastTitle: string,
  toastDescription?: string,
): void {
  replaceDraft(next, options);
  toast.add({
    title: toastTitle,
    description: toastDescription,
    color: 'success',
    icon: 'i-lucide-check',
  });
}

async function openImported(
  value: unknown,
  resolved: unknown | undefined,
  options: {
    origin: 'file' | 'installed';
    filePath?: string;
    fileName?: string;
    targetLabel: string;
    toastTitle: string;
    warnings: string[];
  },
): Promise<void> {
  const result = importDriverModule(value, resolved);

  if (result.error || !result.draft) {
    await showInvalidFileDialog(
      options.fileName ?? 'driver.json',
      options.filePath ?? options.fileName ?? '',
      result.error ?? 'The file was not a driver.',
      false,
    );
    return;
  }

  if (!(await confirmDiscardIfDirty(options.targetLabel))) {
    return;
  }

  finishOpen(result.draft, options, options.toastTitle, 'Editing a copy in the editor. The installed drivers are unchanged.');

  if (result.warnings.length > 0) {
    toast.add({
      title: result.warnings.join(' '),
      color: 'warning',
      icon: 'i-lucide-triangle-alert',
    });
  }
}

async function startBlank(): Promise<void> {
  if (!(await confirmDiscardIfDirty('a blank driver'))) {
    return;
  }

  finishOpen(createDriverDraft(), { origin: 'new' }, 'New blank driver');
}

async function startExample(): Promise<void> {
  if (!(await confirmDiscardIfDirty('the example driver'))) {
    return;
  }

  const next = exampleDriverDraft();
  finishOpen(next, { origin: 'example' }, 'Opened Example Radio');
  section.value = 'read';
}

async function loadInstalled(modelId: string): Promise<void> {
  const config = configurations.value.find((item) => String(item.id.model) === modelId);

  if (!config) {
    return;
  }

  const label = radioMenuLabel(config.id.manufacturer, config.id.name);
  const installed = await readInstalledDriverJson(modelId);

  await openImported(installed ?? config, config, {
    origin: 'installed',
    targetLabel: label,
    toastTitle: `Opened ${config.id.name}`,
    warnings: [],
  });
}

async function openDriverFile(): Promise<void> {
  try {
    const picked = await openDriverJsonFile();

    if (!picked) {
      return;
    }

    let parsed: unknown;

    try {
      parsed = JSON.parse(picked.text) as unknown;
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Could not parse JSON';
      await showInvalidFileDialog(fileNameFromPath(picked.path), picked.path, message, true);
      return;
    }

    const fileName = fileNameFromPath(picked.path);
    const result = importDriverModule(parsed);

    if (result.error || !result.draft) {
      await showInvalidFileDialog(fileName, picked.path, result.error ?? 'The file was not a driver.', false);
      return;
    }

    const driverLabel = result.draft.name.trim() || result.draft.model.trim() || fileName;

    if (!(await confirmDiscardIfDirty(fileName))) {
      return;
    }

    finishOpen(result.draft, { origin: 'file', filePath: isTauriRuntime() ? picked.path : undefined, fileName }, `Opened ${driverLabel} from ${fileName}`, 'Editing a copy in the editor. The installed drivers are unchanged.');

    if (result.warnings.length > 0) {
      toast.add({
        title: result.warnings.join(' '),
        color: 'warning',
        icon: 'i-lucide-triangle-alert',
      });
    }
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : 'Could not read that file';
    toast.add({
      title: 'Import failed',
      description: message,
      color: 'error',
      icon: 'i-lucide-circle-alert',
    });
  }
}

async function pathStillExists(path: string): Promise<boolean> {
  if (!isTauriRuntime()) {
    return true;
  }

  try {
    const { invoke } = await import('@tauri-apps/api/core');
    await invoke<string>('load_text_file', { path });
    return true;
  } catch {
    return false;
  }
}

async function writeDriverToPath(path: string): Promise<void> {
  const json = compiled.value.json;
  await writeTextFile(path, json);
  markSaved(path, fileNameFromPath(path), json);
}

async function saveDriver(alwaysDialog: boolean): Promise<void> {
  const model = draft.value.model.trim() || 'driver';
  const json = compiled.value.json;

  try {
    let path = document.value.filePath;

    if (
      !alwaysDialog &&
      path &&
      !fileMissing.value &&
      (await pathStillExists(path))
    ) {
      await writeDriverToPath(path);
    } else {
      const chosen = await saveDriverJsonFile(json, document.value.fileName ?? `${model}.json`);

      if (!chosen) {
        return;
      }

      if (isTauriRuntime()) {
        markSaved(chosen, fileNameFromPath(chosen), json);
      } else {
        document.value = {
          ...document.value,
          origin: document.value.origin === 'new' ? 'new' : document.value.origin,
          fileName: fileNameFromPath(chosen),
          savedSnapshot: json,
        };
        writeStoredDriverEditor({ draft: draft.value, document: document.value });
      }
    }

    const fileLabel = document.value.fileName ?? fileNameFromPath(path ?? `${model}.json`);
    toast.add({
      title: compiled.value.errorCount > 0 ? 'Saved with errors still to fix' : `Saved ${fileLabel}`,
      description: compiled.value.errorCount > 0 ? fileLabel : undefined,
      color: compiled.value.errorCount > 0 ? 'warning' : 'success',
      icon: compiled.value.errorCount > 0 ? 'i-lucide-triangle-alert' : 'i-lucide-check',
    });

    for (const notice of compiled.value.notices ?? []) {
      toast.add({ title: notice, color: 'warning', icon: 'i-lucide-triangle-alert' });
    }
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : 'Could not save the driver';
    toast.add({
      title: 'Save failed',
      description: message,
      color: 'error',
      icon: 'i-lucide-circle-alert',
    });
  }
}

function save(): Promise<void> {
  return saveDriver(false);
}

function saveCopyAs(): Promise<void> {
  return saveDriver(true);
}

async function copyJson(): Promise<void> {
  try {
    await navigator.clipboard.writeText(compiled.value.json);
    toast.add({ title: 'Copied driver JSON', color: 'success', icon: 'i-lucide-check' });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : 'Could not copy to the clipboard';
    toast.add({ title: 'Copy failed', description: message, color: 'error', icon: 'i-lucide-circle-alert' });
  }
}

async function verifyLinkedFile(): Promise<void> {
  const path = document.value.filePath;

  if (!path || !isTauriRuntime()) {
    return;
  }

  if (await pathStillExists(path)) {
    fileMissing.value = false;
    return;
  }

  markFileMissing();
}

const openMenuItems = computed<DropdownMenuItem[][]>(() => {
  const installedEntries: DropdownMenuItem[] = installedItems.value.map((item) => ({
    label: item.label,
    onSelect: () => loadInstalled(item.modelId),
  }));

  const installedGroup: DropdownMenuItem[] =
    installedEntries.length > 0
      ? [{ label: 'Installed driver…', children: installedEntries }]
      : [{ label: 'Installed driver…', disabled: true }];

  return [
    [{ type: 'label', label: 'Open in editor' }],
    [
      ...installedGroup,
      { label: 'Driver file…', onSelect: () => openDriverFile() },
    ],
    [
      { label: 'New blank driver', onSelect: () => startBlank() },
      { label: 'New from example', onSelect: () => startExample() },
    ],
    [
      {
        label: 'Install for radios: Preferences → Drivers',
        disabled: true,
        class: 'text-muted text-xs',
      },
    ],
  ];
});

const moreMenuItems = computed<DropdownMenuItem[][]>(() => [
  [
    { label: 'Save a copy as…', onSelect: () => saveCopyAs() },
    { label: 'Copy JSON', onSelect: () => copyJson() },
  ],
  [{ label: 'Show in Preferences → Drivers', onSelect: () => router.push('/preferences?section=drivers') }],
]);

function onBrowserKeydown(event: KeyboardEvent): void {
  if (isTauriRuntime()) {
    return;
  }

  const action = driverPageShortcutAction(event, { overlayOpen: isOverlayOpenInDocument() });

  if (!action) {
    return;
  }

  event.preventDefault();

  if (action === 'save') {
    void save();
  } else if (action === 'save-copy') {
    void saveCopyAs();
  } else {
    void openDriverFile();
  }
}

onMounted(() => {
  void verifyLinkedFile();
  registerDriverActions({ save, saveCopyAs, openDriverFile });
  window.addEventListener('keydown', onBrowserKeydown);
});

onBeforeUnmount(() => {
  clearDriverActions();
  window.removeEventListener('keydown', onBrowserKeydown);
});

</script>

<template>
  <AppPage page="driver" body="fill" :help="DRIVER_PAGE_HELP">
    <template #subtitle>
      <div class="flex min-w-0 flex-1 flex-wrap items-center gap-2">
        <DriverDocumentStatus :status="headerStatus" />
        <UBadge
          v-if="headerStatus.chip === 'unsaved'"
          label="Unsaved changes"
          color="warning"
          variant="subtle"
          size="sm"
          icon="i-lucide-circle"
          data-test="driver-unsaved-chip"
        />
        <UBadge
          v-else-if="headerStatus.chip === 'saved'"
          label="Saved to file"
          color="neutral"
          variant="subtle"
          size="sm"
          icon="i-lucide-check"
          data-test="driver-saved-chip"
        />
      </div>
    </template>

    <template #primary="{ compact }">
      <UButton
        color="primary"
        size="md"
        icon="i-lucide-save"
        :label="compact ? undefined : 'Save'"
        aria-label="Save driver"
        data-test="driver-save"
        @click="save"
      >
        <template v-if="dirty" #trailing>
          <span class="size-1.5 rounded-full bg-primary-foreground" aria-hidden="true" />
        </template>
      </UButton>
      <UDropdownMenu :items="moreMenuItems" :content="{ align: 'end' }">
        <UButton
          color="neutral"
          variant="outline"
          size="md"
          icon="i-lucide-ellipsis"
          :label="compact ? undefined : 'More'"
          aria-label="More driver actions"
          data-test="driver-more"
        />
      </UDropdownMenu>
    </template>

    <template #secondary="{ compact }">
      <UDropdownMenu :items="openMenuItems" :content="{ align: 'end' }">
        <UButton
          color="neutral"
          variant="outline"
          size="md"
          icon="i-lucide-folder-open"
          :label="compact ? undefined : 'Open'"
          trailing-icon="i-lucide-chevron-down"
          aria-label="Open driver"
          data-test="driver-open"
        />
      </UDropdownMenu>
    </template>

    <div class="flex h-full min-h-0 flex-col">
      <ContentToolbar background="canvas" data-test="driver-section-toolbar">
        <UTabs
          v-model="activeSection"
          v-bind="pageNavPillsProps"
          :items="sectionItems"
          :ui="pageNavPillsUi"
        />
      </ContentToolbar>

      <div class="flex min-h-0 flex-1 flex-col gap-3 px-4 pb-3">
        <UAlert
          v-if="!cautionDismissed"
          color="warning"
          variant="subtle"
          icon="i-lucide-triangle-alert"
          title="This is an advanced tool"
          description="You are editing the protocol a radio uses to read and write memory. A wrong step can produce a module that will not program the radio. Proceed with caution."
          close
          :ui="{ root: 'items-center', icon: 'size-12' }"
          @update:open="dismissCaution"
        />

        <USplitter
          v-show="section !== 'read' && section !== 'write'"
          id="driver-fields"
          auto-save-id="ham-radio-driver-fields"
          :items="fieldPanes"
          class="min-h-0 flex-1"
          :ui="{ handle: 'w-3' }"
        >
          <template #form>
            <div class="h-full min-h-0 w-full min-w-0 flex-1 overflow-auto px-1">
              <DriverSetupForm v-show="section === 'setup'" />
              <DriverChannelSchemaForm v-if="channelMounted" v-show="section === 'channel'" />
              <DriverMemoryMapForm v-if="memoryMounted" v-show="section === 'memory'" />
              <DriverDebugForm v-if="debugMounted" v-show="section === 'debug'" />
            </div>
          </template>
          <template #guide>
            <div class="h-full min-h-0 w-full min-w-0 flex-1 overflow-hidden pl-1">
              <DriverInspector />
            </div>
          </template>
          <template #resize-handle>
            <DriverPaneHandle />
          </template>
        </USplitter>
        <DriverProtocolEditor
          v-if="protocolMounted"
          v-show="section === 'read' || section === 'write'"
          class="min-h-0 flex-1"
        >
          <DriverInspector />
        </DriverProtocolEditor>
      </div>
    </div>
  </AppPage>
</template>