<script setup lang="ts">
import type { DropdownMenuItem, SplitterItem, TabsItem } from '@nuxt/ui';
import type { ReplaceDraftOptions } from '~/composables/useDriverDraft';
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
import { loadRadioConfigFromFile } from '~/utils/load-radio-config';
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

const OPENED_COPY_NOTE = 'Editing a copy in the editor. The installed drivers are unchanged.';

function fileNameFromPath(path: string): string {
  return path.split(/[/\\]/).at(-1) ?? path;
}

function errorMessage(cause: unknown, fallback: string): string {
  return cause instanceof Error ? cause.message : fallback;
}

async function confirmDiscardIfDirty(targetLabel: string): Promise<boolean> {
  if (!dirty.value) {
    return true;
  }

  const action = await confirmDialog({
    title: 'Save changes before opening another driver?',
    description: `${headerStatus.value.name ?? 'This driver'} has unsaved changes. Opening ${targetLabel} replaces what is in the editor.`,
    actions: [{ id: 'discard', label: 'Discard changes and open', color: 'error' }],
    initialFocus: 'cancel',
  });

  return action === 'discard';
}

async function showInvalidFileDialog(path: string, error: { title: string; message?: string }): Promise<void> {
  const action = await confirmDialog({
    title: "Can't open this driver file",
    detail: { name: fileNameFromPath(path), meta: isTauriRuntime() ? path : undefined },
    error: {
      title: error.title,
      message: [error.message, 'Nothing in the editor was changed.'].filter(Boolean).join('\n\n'),
    },
    cancelLabel: 'Close',
    actions: [{ id: 'choose', label: 'Choose another file…', color: 'primary' }],
    initialFocus: 'choose',
  });

  if (action === 'choose') {
    await openDriverFile();
  }
}

function openDraft(next: DriverDraft, options: ReplaceDraftOptions, title: string, warnings: string[] = []): void {
  replaceDraft(next, options);
  toast.add({ title, description: OPENED_COPY_NOTE, color: 'success', icon: 'i-lucide-check' });

  if (warnings.length > 0) {
    toast.add({ title: warnings.join(' '), color: 'warning', icon: 'i-lucide-triangle-alert' });
  }
}

async function startBlank(): Promise<void> {
  if (await confirmDiscardIfDirty('a blank driver')) {
    replaceDraft(createDriverDraft(), { origin: 'new' });
  }
}

async function startExample(): Promise<void> {
  if (await confirmDiscardIfDirty('the example driver')) {
    replaceDraft(exampleDriverDraft(), { origin: 'example' });
    section.value = 'read';
  }
}

async function loadInstalled(modelId: string): Promise<void> {
  const config = configurations.value.find((item) => String(item.id.model) === modelId);

  if (!config) {
    return;
  }

  const label = radioMenuLabel(config.id.manufacturer, config.id.name);
  const result = importDriverModule((await readInstalledDriverJson(modelId)) ?? config, config);

  if (result.error || !result.draft) {
    toast.add({
      title: 'Could not load driver',
      description: result.error ?? 'The file was not a driver.',
      color: 'error',
      icon: 'i-lucide-circle-alert',
    });
    return;
  }

  if (await confirmDiscardIfDirty(label)) {
    openDraft(result.draft, { origin: 'installed' }, `Opened ${label}`, result.warnings);
  }
}

async function openDriverFile(): Promise<void> {
  let picked: Awaited<ReturnType<typeof openDriverJsonFile>>;

  try {
    picked = await openDriverJsonFile();
  } catch (cause) {
    toast.add({
      title: 'Import failed',
      description: errorMessage(cause, 'Could not read that file'),
      color: 'error',
      icon: 'i-lucide-circle-alert',
    });
    return;
  }

  if (!picked) {
    return;
  }

  let parsed: unknown;

  try {
    parsed = JSON.parse(picked.text);
  } catch (cause) {
    await showInvalidFileDialog(picked.path, {
      title: 'The file is not valid JSON',
      message: errorMessage(cause, 'Could not parse JSON'),
    });
    return;
  }

  let resolved: unknown;

  if (isTauriRuntime()) {
    try {
      resolved = await loadRadioConfigFromFile(picked.path, picked.text);
    } catch {
      resolved = undefined;
    }
  }

  const result = importDriverModule(parsed, resolved);

  if (result.error || !result.draft) {
    await showInvalidFileDialog(picked.path, { title: result.error ?? 'The file was not a driver.' });
    return;
  }

  const fileName = fileNameFromPath(picked.path);

  if (!(await confirmDiscardIfDirty(fileName))) {
    return;
  }

  const label = radioMenuLabel(result.draft.manufacturer, result.draft.name || result.draft.model) || fileName;
  openDraft(
    result.draft,
    { origin: 'file', filePath: isTauriRuntime() ? picked.path : undefined, fileName },
    `Opened ${label} from ${fileName}`,
    result.warnings,
  );
}

async function linkedFileExists(path: string): Promise<boolean> {
  try {
    const { invoke } = await import('@tauri-apps/api/core');
    await invoke<string>('load_text_file', { path });
    return true;
  } catch {
    markFileMissing();
    return false;
  }
}

async function saveDriver(alwaysAsk: boolean): Promise<void> {
  const { json, errorCount, notices } = compiled.value;
  const linkedPath = document.value.filePath;

  try {
    if (!alwaysAsk && linkedPath && isTauriRuntime() && (await linkedFileExists(linkedPath))) {
      await writeTextFile(linkedPath, json);
      markSaved(json, fileNameFromPath(linkedPath), linkedPath);
    } else {
      const defaultName = document.value.fileName ?? `${draft.value.model.trim() || 'driver'}.json`;
      const chosen = await saveDriverJsonFile(json, defaultName);

      if (!chosen) {
        return;
      }

      markSaved(json, fileNameFromPath(chosen), isTauriRuntime() ? chosen : undefined);
    }
  } catch (cause) {
    toast.add({
      title: 'Save failed',
      description: errorMessage(cause, 'Could not save the driver'),
      color: 'error',
      icon: 'i-lucide-circle-alert',
    });
    return;
  }

  const fileName = document.value.fileName;
  toast.add(
    errorCount > 0
      ? { title: 'Saved with errors still to fix', description: fileName, color: 'warning', icon: 'i-lucide-triangle-alert' }
      : { title: `Saved ${fileName}`, color: 'success', icon: 'i-lucide-check' },
  );

  for (const notice of notices ?? []) {
    toast.add({ title: notice, color: 'warning', icon: 'i-lucide-triangle-alert' });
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
    toast.add({
      title: 'Copy failed',
      description: errorMessage(cause, 'Could not copy to the clipboard'),
      color: 'error',
      icon: 'i-lucide-circle-alert',
    });
  }
}

const openMenuItems = computed<DropdownMenuItem[][]>(() => {
  const installed: DropdownMenuItem[] = installedItems.value.map((item) => ({
    label: item.label,
    onSelect: () => loadInstalled(item.modelId),
  }));

  return [
    [{ type: 'label', label: 'Open in editor' }],
    [
      installed.length > 0
        ? { label: 'Installed driver…', children: installed }
        : { label: 'Installed driver…', disabled: true },
      { label: 'Driver file…', slot: 'driver-file', onSelect: () => openDriverFile() },
    ],
    [
      { label: 'New blank driver', onSelect: () => startBlank() },
      { label: 'New from example', onSelect: () => startExample() },
    ],
    [{ label: 'Install for radios: Preferences → Drivers', disabled: true, class: 'text-muted text-xs' }],
  ];
});

const moreMenuItems = computed<DropdownMenuItem[][]>(() => [
  [
    { label: 'Save a copy as…', onSelect: () => saveCopyAs() },
    { label: 'Copy JSON', onSelect: () => copyJson() },
  ],
  [{ label: 'Show in Preferences → Drivers', onSelect: () => router.push('/preferences?section=drivers') }],
]);

const editorActions = { save, saveCopyAs, openDriverFile };

function onBrowserKeydown(event: KeyboardEvent): void {
  const action = driverPageShortcutAction(event, { overlayOpen: isOverlayOpenInDocument() });

  if (action) {
    event.preventDefault();
    void editorActions[action]();
  }
}

onMounted(() => {
  registerDriverActions(editorActions);

  if (isTauriRuntime()) {
    if (document.value.filePath) {
      void linkedFileExists(document.value.filePath);
    }
  } else {
    window.addEventListener('keydown', onBrowserKeydown);
  }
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
        <template #driver-file-trailing>
          <span class="text-xs text-muted">JSON</span>
        </template>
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
