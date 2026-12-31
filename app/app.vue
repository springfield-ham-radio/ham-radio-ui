<template>
  <UApp>
    <div
      v-if="isRadioPopout"
      class="v4-radio-popout flex h-dvh min-h-0 flex-col overflow-hidden bg-muted text-highlighted"
      :class="{ [V4_MACOS_OVERLAY_TITLEBAR_CLASS]: macOverlayTitlebar }"
    >
      <main class="min-h-0 flex-1 overflow-hidden">
        <NuxtPage />
      </main>
    </div>
    <div
      v-else
      class="v4-shell flex h-dvh min-h-0 overflow-hidden text-highlighted"
      :class="{
        'v4-sidebar-collapsed': sidebarCollapsed,
        'v4-settings-mode': isSettingsMode,
        [V4_MACOS_OVERLAY_TITLEBAR_CLASS]: macOverlayTitlebar,
      }"
    >
      <AppPreferencesShell v-if="isSettingsMode" class="min-h-0 min-w-0 flex-1">
        <main class="h-full min-h-0 overflow-hidden">
          <NuxtPage />
        </main>
      </AppPreferencesShell>
      <template v-else>
        <AppShellSidebar />
        <div class="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden" data-tauri-drag-region>
          <button
            v-if="sidebarCollapsed"
            type="button"
            class="v4-collapsed-sidebar-expand v4-focus-ring v4-no-drag"
            aria-label="Show sidebar"
            @click="toggleSidebar"
          >
            <UIcon name="i-lucide-panel-left-open" class="size-[18px]" />
          </button>
          <div class="v4-no-drag shrink-0">
            <DriverModuleUpdateAlert />
            <EmptyCatalogBanner />
          </div>
          <main class="min-h-0 flex-1 overflow-hidden">
            <NuxtPage />
          </main>
        </div>
      </template>
    </div>
    <CommandPaletteModal />
    <RadioReadDialog />
    <RadioDirectReadDialog v-model:open="directReadOpen" @confirm="readIntoGuestCard" />
    <RadioWriteDialog />
    <RadioModulesInstallDialog
      v-model:open="modulesDialogOpen"
      :required="modulesInstallRequired"
      @installed="onModulesInstalled"
    />
    <ChannelPrintDialog />
    <OnboardingStepper />
    <UnsavedMemoryConfirmModal />
    <ConfirmDialog />
    <PendingUpdateNotesDialog />
    <ChannelImportReportModal />
  </UApp>
</template>

<script setup lang="ts">
import { APP_NAME } from '~/utils/app-name';
import { memoryFileDisplayName } from '~/utils/radio-memory-file';
import { isMacOverlayTitlebarUi, V4_MACOS_OVERLAY_TITLEBAR_CLASS } from '~/utils/v4-macos-titlebar';
import { isTauriRuntime } from '~/utils/radio-memory-file-io';
import { runtimePlatform } from '~/utils/runtime-platform';

const {
  initialize,
  activeRadioId,
  memoryFilePath,
  modulesInstallOpen,
  modulesInstallRequired,
  refreshCatalogState,
  directReadOpen,
  readIntoGuestCard,
} = useRadio();
const { settle: settleOnboarding, shellOpen: onboardingOpen, blocksModuleInstall } = useOnboarding();
const { announceIfNeeded } = useWhatsNew();
const { start: startAppUpdater } = useAppUpdater();
const router = useRouter();
const route = useRoute();
const { collapsed: sidebarCollapsed, toggle: toggleSidebar } = useShellSidebar();
useV4Accent();
const isRadioPopout = computed(
  () => route.path === '/' && typeof route.query.popout === 'string' && route.query.popout.length > 0,
);

const isSettingsMode = computed(() => route.path.startsWith('/preferences'));

const macOverlayTitlebar = computed(() =>
  isMacOverlayTitlebarUi({
    platform: runtimePlatform(),
    tauri: isTauriRuntime(),
    navigatorPlatform: import.meta.client ? navigator.platform : undefined,
  }),
);

const modulesDialogOpen = computed({
  get: () => {
    if (onboardingOpen.value || !modulesInstallOpen.value) {
      return false;
    }

    if (route.path.startsWith('/wavebench')) {
      return false;
    }

    if (route.path.startsWith('/reference')) {
      return false;
    }

    if (route.path.startsWith('/propagation')) {
      return false;
    }

    if (route.path.startsWith('/preferences')) {
      return false;
    }

    if (route.path.startsWith('/driver')) {
      return false;
    }

    if (route.path === '/' && route.query.tab === 'cat' && modulesInstallRequired.value) {
      return false;
    }

    return true;
  },
  set: (open: boolean) => {
    if (!open && onboardingOpen.value) {
      return;
    }

    modulesInstallOpen.value = open;
  },
});

watch(blocksModuleInstall, (block) => {
  if (block) {
    modulesInstallOpen.value = false;
  }
});

watch(onboardingOpen, (open, wasOpen) => {
  if (wasOpen && !open) {
    announceIfNeeded();
  }
});

useHead({
  titleTemplate: (title) => (title && title !== APP_NAME ? `${title} · ${APP_NAME}` : APP_NAME),
  title: computed(() => {
    const radioName = activeRadioId.value?.name;
    const fileName = memoryFilePath.value ? memoryFileDisplayName(memoryFilePath.value) : undefined;

    if (fileName && radioName) {
      return `${fileName} · ${radioName}`;
    }

    return radioName ?? APP_NAME;
  }),
});

async function onModulesInstalled(): Promise<void> {
  modulesInstallRequired.value = false;
  await refreshCatalogState();
}

onMounted(() => {
  void initialize().then(() => settleOnboarding()).then(() => announceIfNeeded());
  startAppUpdater();
});
</script>
