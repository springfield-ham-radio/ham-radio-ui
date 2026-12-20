<script setup lang="ts">
import {
  filterPaletteItems,
  openRadioPaletteItems,
  preferencesPaletteItems,
  sectionPaletteItems,
  type CommandPaletteItem,
} from '~/utils/command-palette';
import { sectionDefinition } from '~/utils/app-sections';
import { navigationShortcutSummaryLines } from '~/utils/keyboard-shortcuts-reference';
import { runtimePlatform } from '~/utils/runtime-platform';
import { isTauriRuntime } from '~/utils/radio-memory-file-io';

const router = useRouter();
const { open, hide } = useCommandPalette();
const { cards, selectCardFromSidebar } = useRadioBoard();
const { radios } = useSavedRadios();
const { panels: developerPanels } = useDeveloperPanels();

const query = ref('');
const activeIndex = ref(0);

const macUi = computed(
  () => runtimePlatform() === 'macos' || (!isTauriRuntime() && navigator.platform.includes('Mac')),
);
const shortcutSummary = computed(() => navigationShortcutSummaryLines(macUi.value));

const openRadios = computed(() => {
  return cards.value.flatMap((card) => {
    if (card.savedRadioId) {
      const radio = radios.value.find((entry) => entry.id === card.savedRadioId);
      return radio ? [radio] : [];
    }

    if (card.guest) {
      return [
        {
          id: card.id,
          name: card.guest.name,
          model: card.guest.model,
        },
      ];
    }

    return [];
  });
});

const allItems = computed<CommandPaletteItem[]>(() => {
  const items = [...sectionPaletteItems(macUi.value), ...preferencesPaletteItems()];

  items.push(
    ...openRadioPaletteItems(openRadios.value, (radioId) => {
      hide();
      void router.push('/');
      selectCardFromSidebar(radioId);
    }),
  );

  if (developerPanels.value.driverDevelopment) {
    const driver = sectionDefinition('driver');
    items.push({
      id: 'section-driver',
      label: driver.label,
      group: 'Sections',
      to: driver.path,
    });
  }

  if (developerPanels.value.snifferTab) {
    const sniffer = sectionDefinition('sniffer');
    items.push({
      id: 'section-sniffer',
      label: sniffer.label,
      group: 'Sections',
      to: sniffer.path,
    });
  }

  return items;
});

const filtered = computed(() => filterPaletteItems(allItems.value, query.value));

watch(open, (isOpen) => {
  if (isOpen) {
    query.value = '';
    activeIndex.value = 0;
  }
});

watch(filtered, () => {
  activeIndex.value = 0;
});

function runItem(item: CommandPaletteItem | undefined): void {
  if (!item) {
    return;
  }

  hide();

  if (item.action) {
    item.action();
    return;
  }

  if (item.to) {
    void router.push(item.to);
  }
}

function onKeydown(event: KeyboardEvent): void {
  if (!open.value) {
    return;
  }

  if (event.key === 'ArrowDown') {
    event.preventDefault();
    activeIndex.value = Math.min(activeIndex.value + 1, Math.max(filtered.value.length - 1, 0));
    return;
  }

  if (event.key === 'ArrowUp') {
    event.preventDefault();
    activeIndex.value = Math.max(activeIndex.value - 1, 0);
    return;
  }

  if (event.key === 'Enter') {
    event.preventDefault();
    runItem(filtered.value[activeIndex.value]);
  }
}

onMounted(() => {
  window.addEventListener('keydown', onKeydown);
});

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown);
});
</script>

<template>
  <UModal v-model:open="open" :ui="{ width: 'sm:max-w-lg' }">
    <template #content>
      <div class="flex flex-col gap-2 p-3">
        <UInput
          v-model="query"
          autofocus
          icon="i-lucide-search"
          placeholder="Jump to…"
          color="neutral"
          size="md"
          aria-label="Command palette search"
        />
        <ul class="max-h-80 overflow-y-auto rounded-lg border border-default" role="listbox">
          <li
            v-for="(item, index) in filtered"
            :key="item.id"
            role="option"
            :aria-selected="index === activeIndex"
          >
            <button
              type="button"
              class="v4-focus-ring flex w-full flex-col gap-0.5 px-3 py-2 text-left text-sm transition-colors"
              :class="index === activeIndex ? 'bg-elevated' : 'hover:bg-elevated/70'"
              @click="runItem(item)"
            >
              <span class="font-medium text-highlighted">{{ item.label }}</span>
              <span v-if="item.description" class="text-xs text-muted">{{ item.description }}</span>
              <span class="text-[11px] font-semibold uppercase tracking-wide text-muted">{{ item.group }}</span>
            </button>
          </li>
          <li v-if="filtered.length === 0" class="px-3 py-6 text-center text-sm text-muted">No matches</li>
        </ul>
        <p
          v-if="!query.trim()"
          class="border-t border-default px-1 pt-2 text-[11px] leading-relaxed text-muted"
          data-test="command-palette-shortcut-hints"
        >
          <span v-for="(line, lineIndex) in shortcutSummary" :key="line">
            {{ line }}<template v-if="lineIndex < shortcutSummary.length - 1"> · </template>
          </span>
        </p>
      </div>
    </template>
  </UModal>
</template>
