<script setup lang="ts">
import {
  APP_SHELL_DEVELOPER_GROUP,
  APP_SHELL_OPERATE_GROUP,
  APP_SHELL_TOOLS_GROUP,
  sectionDefinition,
  sectionForPath,
  sectionShortcutLabel,
  type AppSectionId,
} from '~/utils/app-sections';
import { APP_NAME } from '~/utils/app-name';
import { headerVersionBadgeTooltip } from '~/utils/app-version-label';
import { APP_COMMIT, APP_VERSION, IS_RELEASE_BUILD } from '~/utils/app-version';
import { runtimePlatform } from '~/utils/runtime-platform';
import { isTauriRuntime } from '~/utils/radio-memory-file-io';
import {
  buildCardConnectionStatus,
  useCardConnectionLookup,
} from '~/composables/useCardConnectionLookup';
import { openRadioPopoutWindow } from '~/utils/radio-popout-window';
import { savedRadioModelLabel } from '~/utils/saved-radios';
import { sidebarOpenRadioShortcutHint } from '~/utils/keyboard-shortcuts-reference';
import { canHideCard } from '~/utils/radio-board-visibility';
import { isPaneReorderDrag } from '~/utils/radio-board-pane-drag';
import type { RadioBoardDragState } from '~/utils/radio-board-pane-drag';
import { applyPaneReorderAtPoint, SIDEBAR_RADIO_ID_ATTR } from '~/utils/radio-board-pane-reorder';

const router = useRouter();
const route = useRoute();
const { collapsed, toggle } = useShellSidebar();
const { show: showCommandPalette } = useCommandPalette();
const { panels: developerPanels } = useDeveloperPanels();
const { capturing: snifferCapturing } = useSnifferLocalCaptureState();
const {
  cards,
  hiddenIds,
  soloRestoreIds,
  selectCardFromSidebar,
  toggleCardVisibility,
  soloCard,
  focusedCardId,
  isVisible,
  reorderCards,
  moveCardInSidebarOrder,
} = useRadioBoard();
const boardDrag = useState<RadioBoardDragState>('radio-board-drag', () => undefined);
const { radios } = useSavedRadios();
const { configurations, cardMemoryUnsavedCount } = useRadio();
const cardConnectionLookup = useCardConnectionLookup();

const macUi = computed(() => runtimePlatform() === 'macos' || (!isTauriRuntime() && navigator.platform.includes('Mac')));
const shortcutPrefs = computed(() => (macUi.value ? '⌘,' : 'Ctrl+,'));

const activeSection = computed(() => sectionForPath(route.path));

const versionBadgeLabel = computed(() =>
  IS_RELEASE_BUILD ? `v${APP_VERSION}` : `Local · ${APP_VERSION}`,
);
const versionBadgeTooltip = computed(() =>
  IS_RELEASE_BUILD ? "What's new" : headerVersionBadgeTooltip(APP_VERSION, APP_COMMIT),
);

const groups = computed(() => {
  const list = [APP_SHELL_OPERATE_GROUP, APP_SHELL_TOOLS_GROUP];

  if (developerPanels.value.driverDevelopment || developerPanels.value.snifferTab) {
    list.push(APP_SHELL_DEVELOPER_GROUP);
  }

  return list;
});

const openRadiosForSidebar = computed(() => {
  return cards.value.flatMap((card, cardIndex) => {
    let name = '';
    let model = '';

    if (card.guest) {
      name = card.guest.name;
      model = card.guest.model;
    } else if (card.savedRadioId) {
      const radio = radios.value.find((entry) => entry.id === card.savedRadioId);

      if (!radio) {
        return [];
      }

      name = radio.name;
      model = savedRadioModelLabel(radio, configurations.value);
    } else {
      return [];
    }

    const connection = buildCardConnectionStatus(card.id, cardConnectionLookup.value);
    const unsavedCount = cardMemoryUnsavedCount(card.id);
    const visible = isVisible(card.id);
    const focused = focusedCardId.value === card.id;
    const sidebarIndex = cardIndex + 1;
    let rowState: 'focused' | 'visible' | 'hidden' = 'visible';

    if (!visible) {
      rowState = 'hidden';
    } else if (focused && route.path === '/') {
      rowState = 'focused';
    }

    return [
      {
        id: card.id,
        name,
        model,
        live: connection.state === 'connected',
        unsavedCount,
        shortcutHint: sidebarOpenRadioShortcutHint(sidebarIndex, macUi.value),
        rowState,
        visibilityLabel: rowState === 'focused' ? 'Focused' : rowState === 'hidden' ? 'Hidden' : 'Visible',
        canHide: canHideCard(card.id, cards.value.map((entry) => entry.id), hiddenIds.value),
        soloRestoreActive: soloRestoreIds.value !== null,
      },
    ];
  });
});

const soloRestoreActive = computed(() => soloRestoreIds.value !== null);

function navigateSection(sectionId: AppSectionId): void {
  void router.push(sectionDefinition(sectionId).path);
}

function onRadioRowClick(cardId: string): void {
  if (route.path !== '/') {
    void router.push('/');
  }

  selectCardFromSidebar(cardId);
}

function onEyeClick(cardId: string, event: MouseEvent): void {
  if (event.altKey) {
    soloCard(cardId);
    return;
  }

  toggleCardVisibility(cardId);
}

function onGripPointerDown(cardId: string, event: PointerEvent): void {
  boardDrag.value = {
    kind: 'pane-reorder',
    cardId,
    targetAttribute: SIDEBAR_RADIO_ID_ATTR,
  };
  (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
}

function onGripPointerMove(cardId: string, event: PointerEvent): void {
  const drag = boardDrag.value;

  if (!isPaneReorderDrag(drag) || drag.cardId !== cardId) {
    return;
  }

  applyPaneReorderAtPoint(
    drag,
    event.clientX,
    event.clientY,
    (draggedId, targetId) => reorderCards(draggedId, targetId, true),
  );
}

function onGripPointerEnd(cardId: string, event: PointerEvent): void {
  if (!isPaneReorderDrag(boardDrag.value) || boardDrag.value.cardId !== cardId) {
    return;
  }

  boardDrag.value = undefined;

  if (event.currentTarget instanceof HTMLElement && event.currentTarget.hasPointerCapture(event.pointerId)) {
    event.currentTarget.releasePointerCapture(event.pointerId);
  }
}

function onSidebarRadioKeydown(cardId: string, event: KeyboardEvent): void {
  if (!event.altKey || event.metaKey || event.ctrlKey) {
    return;
  }

  if (event.key === 'ArrowUp') {
    event.preventDefault();
    moveCardInSidebarOrder(cardId, 'up');
    return;
  }

  if (event.key === 'ArrowDown') {
    event.preventDefault();
    moveCardInSidebarOrder(cardId, 'down');
  }
}

async function popoutRadio(cardId: string, title: string): Promise<void> {
  await openRadioPopoutWindow(cardId, title);
}

function sectionRowClass(sectionId: AppSectionId): string {
  return activeSection.value === sectionId && route.path === sectionDefinition(sectionId).path
    ? 'v4-sidebar-nav-active'
    : 'text-highlighted hover:bg-default/60';
}

function showSection(sectionId: AppSectionId): boolean {
  if (sectionId === 'driver') {
    return developerPanels.value.driverDevelopment;
  }

  if (sectionId === 'sniffer') {
    return developerPanels.value.snifferTab;
  }

  return true;
}
</script>

<template>
  <aside
    v-show="!collapsed"
    class="v4-sidebar flex h-full shrink-0 flex-col border-r"
    aria-label="Main"
    data-test="app-shell-sidebar"
  >
    <div
      class="v4-sidebar-titlebar-row flex h-[52px] shrink-0 items-center justify-between px-3"
      data-tauri-drag-region
    >
      <div class="min-w-0 flex-1" data-tauri-drag-region />
      <UButton
        class="v4-focus-ring v4-no-drag"
        icon="i-lucide-panel-left"
        color="neutral"
        variant="ghost"
        size="md"
        aria-label="Toggle sidebar"
        @click="toggle"
      />
    </div>

    <div class="px-3 pb-2">
      <button
        type="button"
        class="v4-focus-ring flex h-[34px] w-full items-center justify-between rounded-lg border px-2.5 text-xs font-medium text-muted"
        style="border-color: var(--v4-control-border); background: var(--v4-main-bg)"
        @click="showCommandPalette"
      >
        <span class="inline-flex items-center gap-2">
          <UIcon name="i-lucide-search" class="size-3.5" />
          Jump to…
        </span>
        <span class="rounded border px-1 text-[11px] font-semibold" style="border-color: var(--v4-control-border)">
          {{ macUi ? '⌘K' : 'Ctrl+K' }}
        </span>
      </button>
    </div>

    <nav class="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-2.5 pb-2">
      <div v-for="group in groups" :key="group.id">
        <p class="px-2 pb-1 text-[11px] font-bold uppercase tracking-wide text-muted">{{ group.label }}</p>
        <ul class="flex flex-col gap-0.5">
          <li v-for="sectionId in group.sectionIds" :key="sectionId">
            <template v-if="showSection(sectionId)">
              <button
                type="button"
                class="v4-focus-ring flex h-[34px] w-full items-center justify-between rounded-lg px-2 text-[13px] font-medium"
                :class="sectionRowClass(sectionId)"
                @click="navigateSection(sectionId)"
              >
                <span class="inline-flex items-center gap-2">
                  <UIcon :name="sectionDefinition(sectionId).icon" class="size-4 text-muted" />
                  {{ sectionDefinition(sectionId).label }}
                  <span
                    v-if="sectionId === 'sniffer' && snifferCapturing"
                    class="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold uppercase"
                    :class="'v4-status-warning'"
                  >
                    <UIcon name="i-lucide-square" class="size-2.5" />
                    REC
                  </span>
                </span>
                <span v-if="sectionShortcutLabel(sectionId, macUi)" class="text-[11px] text-muted">
                  {{ sectionShortcutLabel(sectionId, macUi) }}
                </span>
              </button>

              <ul
                v-if="sectionId === 'radio' && openRadiosForSidebar.length > 0"
                class="ms-4 mt-0.5 flex flex-col gap-0.5 border-s ps-2"
                style="border-color: color-mix(in srgb, var(--v4-control-border) 70%, transparent)"
                aria-label="Open radios"
              >
                <li v-for="radio in openRadiosForSidebar" :key="radio.id">
                  <div
                    class="v4-sidebar-open-radio-row group relative flex min-h-10 items-center gap-1 rounded-lg px-1.5 py-1"
                    :class="{
                      'v4-sidebar-radio-row-focused': radio.rowState === 'focused',
                      'v4-sidebar-radio-row-visible': radio.rowState === 'visible',
                      'v4-sidebar-radio-row-hidden': radio.rowState === 'hidden',
                    }"
                    :data-sidebar-radio-id="radio.id"
                  >
                    <button
                      type="button"
                      class="v4-sidebar-radio-grip v4-focus-ring shrink-0 rounded p-1 text-muted"
                      aria-label="Reorder radio"
                      @pointerdown="onGripPointerDown(radio.id, $event)"
                      @pointermove="onGripPointerMove(radio.id, $event)"
                      @pointerup="onGripPointerEnd(radio.id, $event)"
                      @pointercancel="onGripPointerEnd(radio.id, $event)"
                    >
                      <UIcon name="i-lucide-grip-vertical" class="size-3.5" />
                    </button>
                    <button
                      type="button"
                      class="v4-focus-ring flex min-w-0 flex-1 items-center gap-2 text-left"
                      :aria-current="radio.rowState === 'focused' ? 'true' : undefined"
                      @click="onRadioRowClick(radio.id)"
                      @keydown="onSidebarRadioKeydown(radio.id, $event)"
                    >
                      <UIcon
                        :name="radio.rowState === 'hidden' ? 'i-lucide-eye-off' : 'i-lucide-eye'"
                        class="size-4 shrink-0"
                        :class="radio.rowState === 'hidden' ? 'text-muted' : ''"
                      />
                      <span class="min-w-0 flex-1">
                        <span class="block truncate text-[13px] font-medium">{{ radio.name }}</span>
                        <span class="mt-0.5 inline-flex flex-wrap items-center gap-1 text-[11px] font-semibold">
                          <span v-if="radio.live" class="v4-status-live inline-flex items-center gap-1 rounded-full px-1.5 py-px">
                            <UIcon name="i-lucide-check-circle" class="size-3" />
                            Live
                          </span>
                          <span v-else class="inline-flex items-center gap-1 text-muted">
                            <UIcon name="i-lucide-circle-off" class="size-3" />
                            Offline
                          </span>
                          <span class="text-muted">· {{ radio.visibilityLabel }}</span>
                        </span>
                      </span>
                      <span
                        v-if="radio.unsavedCount > 0"
                        class="v4-status-warning inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold tabular-nums"
                        :title="`${radio.unsavedCount} unsaved changes`"
                      >
                        <span class="size-1.5 rounded-full bg-current" />
                        {{ radio.unsavedCount }}
                      </span>
                    </button>
                    <UTooltip
                      :text="
                        radio.soloRestoreActive && radio.rowState !== 'hidden'
                          ? '⌥-click to restore visibility'
                          : radio.canHide
                            ? 'Hide pane (⌥-click to solo)'
                            : 'At least one pane must stay visible'
                      "
                    >
                      <UButton
                        class="v4-focus-ring v4-touch-target shrink-0"
                        :icon="radio.rowState === 'hidden' ? 'i-lucide-eye-off' : 'i-lucide-eye'"
                        color="neutral"
                        variant="ghost"
                        size="sm"
                        :disabled="!radio.canHide && radio.rowState !== 'hidden' && !soloRestoreActive"
                        :aria-label="radio.rowState === 'hidden' ? 'Show pane' : 'Hide pane'"
                        @click.stop="onEyeClick(radio.id, $event)"
                      />
                    </UTooltip>
                    <div class="v4-sidebar-open-radio-trailing shrink-0">
                      <span
                        v-if="radio.shortcutHint"
                        class="v4-sidebar-radio-shortcut-hint text-[11px] font-medium tabular-nums text-muted"
                      >
                        {{ radio.shortcutHint }}
                      </span>
                      <div class="v4-sidebar-radio-popout-slot">
                        <UTooltip text="Pop out radio">
                          <UButton
                            class="v4-sidebar-radio-popout v4-focus-ring v4-touch-target"
                            icon="i-lucide-external-link"
                            color="neutral"
                            variant="ghost"
                            size="sm"
                            aria-label="Pop out radio"
                            @click.stop="void popoutRadio(radio.id, radio.name)"
                          />
                        </UTooltip>
                      </div>
                    </div>
                  </div>
                </li>
              </ul>
            </template>
          </li>
        </ul>
      </div>
    </nav>

    <footer class="shrink-0 border-t px-2.5 py-2.5" style="border-color: color-mix(in srgb, var(--v4-control-border) 55%, transparent)">
      <button
        type="button"
        class="v4-focus-ring flex h-[34px] w-full items-center justify-between rounded-lg px-2 text-[13px] font-medium text-highlighted hover:bg-default/60"
        @click="void router.push('/preferences')"
      >
        <span class="inline-flex items-center gap-2">
          <UIcon name="i-lucide-settings" class="size-4" />
          Preferences
        </span>
        <span class="text-[11px] text-muted">{{ shortcutPrefs }}</span>
      </button>
      <div class="mt-1 flex items-center justify-between px-2 text-[11.5px] text-muted">
        <span class="font-semibold text-highlighted">{{ APP_NAME }}</span>
        <UTooltip :text="versionBadgeTooltip">
          <NuxtLink
            to="/whats-new"
            class="v4-focus-ring rounded border px-1.5 py-0.5 text-[11px] font-semibold text-highlighted"
            style="border-color: var(--v4-control-border); background: var(--v4-main-bg)"
          >
            {{ versionBadgeLabel }}
          </NuxtLink>
        </UTooltip>
      </div>
    </footer>
  </aside>
</template>
