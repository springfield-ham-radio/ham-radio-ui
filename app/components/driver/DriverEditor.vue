<script setup lang="ts">
import type { DropdownMenuItem, SplitterItem, TabsItem } from '@nuxt/ui';
import { pageNavPillsProps, pageNavPillsUi } from '~/utils/header-ui';
import { driverPageStatusLine } from '~/utils/driver-page-status';
import { controlSubTabWhenEditorDebugHidden, driverEditorTabItems } from '~/utils/debug-sub-tabs';
import { openDriverJsonFile, readInstalledDriverJson, saveDriverJsonFile } from '~/utils/driver-file-io';
import { importDriverModule } from '~/utils/driver-import';
import { createDriverDraft, DRIVER_EDITOR_SECTIONS, exampleDriverDraft, type DriverEditorSection } from '~/utils/driver-draft';
import { radioMenuLabel } from '~/utils/radio-module-listing';

const { draft, compiled, section, replaceDraft } = useDriverDraft();
const { configurations } = useRadio();
const { panels: developerPanels } = useDeveloperPanels();
const toast = useToast();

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
      value: String(config.id.model),
    }))
    .sort((left, right) => left.label.localeCompare(right.label));
});

const fieldPanes: SplitterItem[] = [
  { id: 'form', slot: 'form', defaultSize: 50, minSize: 28, class: 'min-h-0 min-w-0' },
  { id: 'guide', slot: 'guide', defaultSize: 50, minSize: 22, class: 'min-h-0 min-w-0' },
];

const DRIVER_PAGE_HELP =
  'Advanced tool for authoring radio memory read and write modules. A wrong protocol step can produce a driver that will not program the radio.';

const installedModel = shallowRef<string | undefined>();
const cautionDismissed = useState('driver-caution-dismissed', () => false);

const channelMounted = shallowRef(section.value === 'channel');
const memoryMounted = shallowRef(section.value === 'memory');
const protocolMounted = shallowRef(section.value === 'read' || section.value === 'write');
const debugMounted = shallowRef(section.value === 'debug');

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

function confirmReplace(): boolean | Promise<boolean> {
  const dirty =
    draft.value.model.trim().length > 0 ||
    draft.value.readSteps.length > 0 ||
    draft.value.writeSteps.length > 0 ||
    draft.value.segments.length > 0;

  if (!dirty) {
    return true;
  }

  return window.confirm('Replace the current driver draft?');
}

function applyImport(value: unknown, title: string, resolved?: unknown): void {
  const result = importDriverModule(value, resolved);

  if (result.error || !result.draft) {
    toast.add({
      title: 'Could not load driver',
      description: result.error ?? 'The file was not a driver.',
      color: 'error',
      icon: 'i-lucide-circle-alert',
    });
    return;
  }

  replaceDraft(result.draft);
  toast.add({
    title,
    description: result.warnings.length > 0 ? result.warnings.join(' ') : undefined,
    color: result.warnings.length > 0 ? 'warning' : 'success',
    icon: result.warnings.length > 0 ? 'i-lucide-triangle-alert' : 'i-lucide-check',
  });
}

async function startBlank(): Promise<void> {
  if (!(await confirmReplace())) {
    return;
  }

  replaceDraft(createDriverDraft());
}

async function startExample(): Promise<void> {
  if (!(await confirmReplace())) {
    return;
  }

  replaceDraft(exampleDriverDraft());
  section.value = 'read';
}

const startFromMenuItems: DropdownMenuItem[][] = [
  [
    { label: 'New', onSelect: () => startBlank() },
    { label: 'Example', onSelect: () => startExample() },
  ],
];

const driverPageSubtitle = computed(() => driverPageStatusLine(draft.value.model, draft.value.version));

async function loadInstalled(modelId: unknown): Promise<void> {
  installedModel.value = undefined;

  if (typeof modelId !== 'string' || !(await confirmReplace())) {
    return;
  }

  const config = configurations.value.find((item) => String(item.id.model) === modelId);

  if (!config) {
    return;
  }

  const installed = await readInstalledDriverJson(modelId);
  applyImport(installed ?? config, `Loaded ${config.id.name}`, config);
}

async function importFile(): Promise<void> {
  if (!(await confirmReplace())) {
    return;
  }

  try {
    const text = await openDriverJsonFile();

    if (text === undefined) {
      return;
    }

    applyImport(JSON.parse(text) as unknown, 'Imported driver');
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

async function exportFile(): Promise<void> {
  const model = draft.value.model.trim() || 'driver';

  try {
    const path = await saveDriverJsonFile(compiled.value.json, `${model}.json`);

    if (!path) {
      return;
    }

    toast.add({
      title: compiled.value.errorCount > 0 ? 'Saved with errors still to fix' : 'Saved driver',
      description: path,
      color: compiled.value.errorCount > 0 ? 'warning' : 'success',
      icon: 'i-lucide-check',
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

</script>

<template>
  <AppPage page="driver" body="fill" :subtitle="driverPageSubtitle" :help="DRIVER_PAGE_HELP">
    <template #secondary="{ compact }">
      <UDropdownMenu :items="startFromMenuItems" :content="{ align: 'end' }">
        <UButton
          color="neutral"
          variant="outline"
          size="md"
          icon="i-lucide-file-plus"
          :label="compact ? undefined : 'Start from'"
          aria-label="Start from"
        />
      </UDropdownMenu>
      <USelectMenu
        v-model="installedModel"
        :items="installedItems"
        value-key="value"
        placeholder="Load installed"
        :disabled="installedItems.length === 0"
        class="w-44"
        :ui="{
          content: 'w-72 max-w-[var(--reka-combobox-content-available-width)]',
          itemLabel: 'overflow-visible text-clip whitespace-nowrap',
        }"
        @update:model-value="loadInstalled"
      />
      <UButton
        :label="compact ? undefined : 'Import'"
        color="neutral"
        variant="outline"
        size="md"
        icon="i-lucide-folder-open"
        aria-label="Import driver"
        @click="importFile"
      />
      <UButton
        :label="compact ? undefined : 'Export'"
        color="neutral"
        variant="outline"
        size="md"
        icon="i-lucide-save"
        aria-label="Export driver"
        @click="exportFile"
      />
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
