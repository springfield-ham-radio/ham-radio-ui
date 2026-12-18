<script setup lang="ts">
import { IMPORT_EXPORT_IDS } from '~/importExport/ids';
import { importExportShortcut, runImportExport } from '~/importExport/registry';
import { appSectionNavItems, sectionDefinition, sectionForPath, type AppSectionId } from '~/utils/app-sections';
import { APP_NAME } from '~/utils/app-name';
import { headerVersionBadgeLabel, headerVersionBadgeTooltip } from '~/utils/app-version-label';
import { APP_COMMIT, APP_VERSION, IS_RELEASE_BUILD } from '~/utils/app-version';
import { isTauriRuntime } from '~/utils/radio-memory-file-io';
import { memoryFileDisplayName } from '~/utils/radio-memory-file';

const route = useRoute();
const router = useRouter();
const { memoryFilePath } = useRadio();
const openMemoryShortcut = importExportShortcut(IMPORT_EXPORT_IDS.openMemory);
const saveMemoryShortcut = importExportShortcut(IMPORT_EXPORT_IDS.saveMemory);
const saveMemoryAsShortcut = importExportShortcut(IMPORT_EXPORT_IDS.saveMemoryAs);
const { panels: developerPanels } = useDeveloperPanels();
const { capturing: snifferCapturing } = useSnifferLocalCaptureState();

const isPreferences = computed(() => route.path.startsWith('/preferences'));
const isWhatsNew = computed(() => route.path === '/whats-new');
const standalonePage = computed(() => isPreferences.value || isWhatsNew.value);
const standaloneTitle = computed(() => {
  if (isPreferences.value) {
    return 'Preferences';
  }

  if (isWhatsNew.value) {
    return "What's new";
  }

  return APP_NAME;
});
const isRadioPage = computed(() => route.path === '/');
const showBrowserFileActions = ref(false);
const currentFileName = computed(() => {
  return memoryFilePath.value ? memoryFileDisplayName(memoryFilePath.value) : undefined;
});

const sectionItems = computed(() =>
  appSectionNavItems({
    driverDevelopment: developerPanels.value.driverDevelopment,
    snifferTab: developerPanels.value.snifferTab,
    snifferCapturing: snifferCapturing.value,
  }),
);

const activeSection = computed({
  get: () => sectionForPath(route.path),
  set: (value: string | number) => {
    void router.push(sectionDefinition(String(value) as AppSectionId).path);
  },
});

onMounted(() => {
  showBrowserFileActions.value = !isTauriRuntime();
});

const memoryShortcuts = computed(() => {
  if (!showBrowserFileActions.value) {
    return {};
  }

  return {
    ...(openMemoryShortcut
      ? {
          [openMemoryShortcut]: {
            usingInput: true,
            handler: () => {
              if (isRadioPage.value) {
                void runImportExport(IMPORT_EXPORT_IDS.openMemory);
              }
            },
          },
        }
      : {}),
    ...(saveMemoryShortcut
      ? {
          [saveMemoryShortcut]: {
            usingInput: true,
            handler: () => {
              if (isRadioPage.value) {
                void runImportExport(IMPORT_EXPORT_IDS.saveMemory);
              }
            },
          },
        }
      : {}),
    ...(saveMemoryAsShortcut
      ? {
          [saveMemoryAsShortcut]: {
            usingInput: true,
            handler: () => {
              if (isRadioPage.value) {
                void runImportExport(IMPORT_EXPORT_IDS.saveMemoryAs);
              }
            },
          },
        }
      : {}),
  };
});

defineShortcuts(memoryShortcuts);

const versionBadgeLabel = computed(() => headerVersionBadgeLabel(IS_RELEASE_BUILD, APP_VERSION));
const versionBadgeTooltip = computed(() =>
  IS_RELEASE_BUILD ? "What's new" : headerVersionBadgeTooltip(APP_VERSION, APP_COMMIT),
);
</script>

<template>
  <header class="relative flex shrink-0 items-center justify-between border-b border-default bg-default px-3 py-2">
    <div class="flex min-w-0 flex-1 items-center gap-2">
      <UButton
        v-if="standalonePage"
        icon="i-lucide-chevron-left"
        color="neutral"
        variant="ghost"
        to="/"
        aria-label="Back"
      />
      <h1 class="truncate px-1 text-sm font-semibold text-highlighted">
        {{ standaloneTitle }}
      </h1>
      <UTooltip v-if="!standalonePage" :text="versionBadgeTooltip">
        <NuxtLink
          to="/whats-new"
          class="inline-flex shrink-0 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <UBadge
            :label="versionBadgeLabel"
            color="neutral"
            variant="subtle"
            size="sm"
          />
        </NuxtLink>
      </UTooltip>
      <UTooltip v-if="isRadioPage && currentFileName" :text="memoryFilePath">
        <UBadge
          :label="currentFileName"
          color="neutral"
          variant="outline"
          size="sm"
          icon="i-lucide-file"
          class="max-w-56 truncate"
        />
      </UTooltip>
    </div>

    <div
      v-if="!standalonePage"
      class="pointer-events-none absolute inset-x-0 flex justify-center"
    >
      <UTabs
        v-model="activeSection"
        :items="sectionItems"
        :content="false"
        color="primary"
        variant="pill"
        size="sm"
        class="pointer-events-auto max-w-full overflow-x-auto"
        :ui="{
          list: 'w-max',
          trigger: 'grow-0 data-[state=active]:text-highlighted',
          leadingIcon: 'text-current',
          indicator: 'bg-primary/35 shadow-none',
        }"
      />
    </div>

    <div v-if="!standalonePage" class="flex flex-1 items-center justify-end gap-1.5">
      <UTooltip text="Preferences">
        <UButton icon="i-lucide-settings" color="neutral" variant="ghost" to="/preferences" aria-label="Preferences" />
      </UTooltip>
    </div>
  </header>
</template>
