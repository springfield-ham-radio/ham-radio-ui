<script setup lang="ts">
import type { TabsItem } from '@nuxt/ui';
import { IMPORT_EXPORT_IDS } from '~/importExport/ids';
import { importExportShortcut, runImportExport } from '~/importExport/registry';
import { APP_NAME } from '~/utils/app-name';
import { APP_VERSION } from '~/utils/app-version';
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
const isRadioPage = computed(() => route.path === '/');
const showBrowserFileActions = ref(false);
const currentFileName = computed(() => {
  return memoryFilePath.value ? memoryFileDisplayName(memoryFilePath.value) : undefined;
});

const sectionItems = computed<TabsItem[]>(() => {
  const items: TabsItem[] = [
    { label: 'Radio', icon: 'i-lucide-radio', value: 'radio' },
    { label: 'Channels', icon: 'i-lucide-library', value: 'channels' },
    { label: 'Log', icon: 'i-lucide-notebook-pen', value: 'log' },
    { label: 'Map', icon: 'i-lucide-map', value: 'map' },
    { label: 'Propagation', icon: 'i-lucide-sun', value: 'propagation' },
    { label: 'WaveBench', icon: 'i-lucide-audio-waveform', value: 'wavebench' },
    { label: 'Reference', icon: 'i-lucide-book-open', value: 'reference' },
  ];

  if (developerPanels.value.driverDevelopment) {
    items.push({ label: 'Driver', icon: 'i-lucide-cpu', value: 'driver' });
  }

  if (developerPanels.value.snifferTab) {
    items.push({
      label: 'Sniffer',
      icon: 'i-lucide-audio-lines',
      value: 'sniffer',
      ...(snifferCapturing.value ? { badge: '●' } : {}),
    });
  }

  return items;
});

const activeSection = computed({
  get: () => {
    if (route.path.startsWith('/channels')) {
      return 'channels';
    }

    if (route.path.startsWith('/log')) {
      return 'log';
    }

    if (route.path.startsWith('/map')) {
      return 'map';
    }

    if (route.path.startsWith('/propagation')) {
      return 'propagation';
    }

    if (route.path.startsWith('/wavebench')) {
      return 'wavebench';
    }

    if (route.path.startsWith('/reference')) {
      return 'reference';
    }

    if (route.path.startsWith('/driver')) {
      return 'driver';
    }

    if (route.path.startsWith('/sniffer')) {
      return 'sniffer';
    }

    return 'radio';
  },
  set: (value: string | number) => {
    if (value === 'channels') {
      void router.push('/channels');
      return;
    }

    if (value === 'log') {
      void router.push('/log');
      return;
    }

    if (value === 'map') {
      void router.push('/map');
      return;
    }

    if (value === 'propagation') {
      void router.push('/propagation');
      return;
    }

    if (value === 'wavebench') {
      void router.push('/wavebench');
      return;
    }

    if (value === 'reference') {
      void router.push('/reference');
      return;
    }

    if (value === 'driver') {
      void router.push('/driver');
      return;
    }

    if (value === 'sniffer') {
      void router.push('/sniffer');
      return;
    }

    void router.push('/');
  },
});

onMounted(() => {
  showBrowserFileActions.value = !isTauriRuntime();
});

const memoryShortcuts = {
  ...(openMemoryShortcut
    ? {
        [openMemoryShortcut]: {
          usingInput: true,
          handler: () => {
            if (showBrowserFileActions.value && isRadioPage.value) {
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
            if (showBrowserFileActions.value && isRadioPage.value) {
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
            if (showBrowserFileActions.value && isRadioPage.value) {
              void runImportExport(IMPORT_EXPORT_IDS.saveMemoryAs);
            }
          },
        },
      }
    : {}),
};

defineShortcuts(memoryShortcuts);
</script>

<template>
  <header class="relative flex shrink-0 items-center justify-between border-b border-default bg-default px-3 py-2">
    <div class="flex min-w-0 flex-1 items-center gap-2">
      <UButton
        v-if="isPreferences"
        icon="i-lucide-chevron-left"
        color="neutral"
        variant="ghost"
        to="/"
        aria-label="Back"
      />
      <h1 class="truncate px-1 text-sm font-semibold text-highlighted">
        {{ isPreferences ? 'Preferences' : APP_NAME }}
      </h1>
      <UBadge
        v-if="!isPreferences"
        :label="`v${APP_VERSION}`"
        color="neutral"
        variant="subtle"
        size="sm"
        class="shrink-0"
      />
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
      v-if="!isPreferences"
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

    <div v-if="!isPreferences" class="flex flex-1 items-center justify-end gap-1.5">
      <UTooltip text="Preferences">
        <UButton icon="i-lucide-settings" color="neutral" variant="ghost" to="/preferences" aria-label="Preferences" />
      </UTooltip>
    </div>
  </header>
</template>
