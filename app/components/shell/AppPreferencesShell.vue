<script setup lang="ts">
import { computed } from 'vue';
import { isMacOverlayTitlebarUi } from '~/utils/v4-macos-titlebar';
import { isTauriRuntime } from '~/utils/radio-memory-file-io';
import { runtimePlatform } from '~/utils/runtime-platform';
import {
  PREFERENCE_NAV_ITEMS,
  preferenceSectionLocation,
  resolvePreferenceSection,
  type PreferenceSectionId,
} from '~/utils/preference-sections';
import { exitPreferences } from '~/utils/preferences-toggle';
import { preferencesReturnFullPathRef, resolvePreferencesReturnTarget } from '~/utils/preferences-return';

const route = useRoute();
const router = useRouter();

const macOverlayTitlebar = computed(() =>
  isMacOverlayTitlebarUi({
    platform: runtimePlatform(),
    tauri: isTauriRuntime(),
    navigatorPlatform: import.meta.client ? navigator.platform : undefined,
  }),
);

const currentSection = computed<PreferenceSectionId>(() => {
  const value = route.query.section;
  const section = Array.isArray(value) ? value[0] : value;

  return resolvePreferenceSection(section);
});

const backTarget = computed(() => resolvePreferencesReturnTarget(preferencesReturnFullPathRef.value));

function selectSection(section: PreferenceSectionId): void {
  void router.replace(preferenceSectionLocation(section));
}

function goBack(): void {
  exitPreferences(router);
}
</script>

<template>
  <div
    class="v4-preferences-shell flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
    :class="{ 'v4-preferences-shell-macos': macOverlayTitlebar }"
  >
    <div
      v-if="macOverlayTitlebar"
      class="v4-preferences-titleband shrink-0 border-b border-default"
      data-tauri-drag-region
    >
      <p class="v4-preferences-titleband-label text-sm font-medium">Preferences</p>
    </div>

    <div
      class="v4-preferences-back-row v4-no-drag shrink-0 border-b border-default"
      :class="macOverlayTitlebar ? 'v4-preferences-back-row-macos' : 'v4-preferences-back-row-desktop'"
    >
      <button
        type="button"
        class="v4-preferences-back-button v4-focus-ring flex min-h-9 w-full items-center justify-between gap-2 px-3 text-sm font-medium text-highlighted"
        @click="goBack"
      >
        <span class="truncate">{{ backTarget.label }}</span>
        <kbd class="v4-preferences-esc-kbd shrink-0 rounded border px-1.5 py-0.5 text-[11px] font-medium text-muted">
          Esc
        </kbd>
      </button>
    </div>

    <div class="flex min-h-0 min-w-0 flex-1 overflow-hidden">
      <nav
        class="v4-preferences-nav v4-no-drag flex w-[232px] shrink-0 flex-col gap-0.5 overflow-y-auto border-r border-default p-3"
        aria-label="Preferences sections"
      >
        <button
          v-for="section in PREFERENCE_NAV_ITEMS"
          :key="section.id"
          type="button"
          class="v4-preferences-nav-item v4-focus-ring flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-sm font-medium transition-colors"
          :class="
            currentSection === section.id
              ? 'bg-[var(--v4-sidebar-active-bg)] text-[var(--v4-sidebar-active-text)]'
              : 'text-muted hover:bg-default/60 hover:text-highlighted'
          "
          :aria-current="currentSection === section.id ? 'page' : undefined"
          @click="selectSection(section.id)"
        >
          <UIcon :name="section.icon" class="size-4 shrink-0 opacity-90" />
          {{ section.label }}
        </button>
      </nav>

      <div class="min-h-0 min-w-0 flex-1 overflow-hidden">
        <slot />
      </div>
    </div>
  </div>
</template>
