<script setup lang="ts">
import type { RadioMemoryMap, RadioSettings } from '@springfield/ham-radio-api';
import { type RadioMemoryMapUiField } from '@springfield/ham-radio-utils';
import { resolveModuleIcon } from '~/utils/module-icons';
import { collectMemoryMapUiGroups, fieldSubgroup, type SettingsUiGroup } from '~/utils/settings-groups';
import { settingsFieldHelp } from '~/utils/settings-field-help';
import { layoutMenuItems, type SettingsMenuLayoutRow } from '~/utils/settings-menu-layout';
import { layoutSettingsSection } from '~/utils/settings-layout';
import {
  filterMemoryMapUiGroupsByProfileSlots,
  initialSelectedSlotsByProfile,
  memoryMapProfiles,
  profileSlotPillLabel,
  resolveProfileSlotIndex,
} from '~/utils/settings-memory-map-profiles';

const props = withDefaults(
  defineProps<{
    memoryMap: RadioMemoryMap;
    settings: RadioSettings;
    /** Setting paths that differ from the radio or loaded memory. */
    changedPaths?: readonly string[];
  }>(),
  {
    changedPaths: () => [],
  },
);

const emit = defineEmits<{
  'update:settings': [settings: RadioSettings];
}>();

const contentPane = useTemplateRef<HTMLElement>('contentPane');

const profiles = computed(() => memoryMapProfiles(props.memoryMap));

const selectedSlotByProfile = ref<Record<string, number>>({});

watch(
  () => props.memoryMap,
  (memoryMap) => {
    const mapProfiles = memoryMapProfiles(memoryMap);

    if (mapProfiles.length === 0) {
      selectedSlotByProfile.value = {};
      return;
    }

    selectedSlotByProfile.value = initialSelectedSlotsByProfile(mapProfiles, props.settings);
  },
  { immediate: true },
);

const activeSlotByProfileId = computed(() => {
  const active: Record<string, number> = {};

  for (const profile of profiles.value) {
    active[profile.id] = resolveProfileSlotIndex(profile, props.settings);
  }

  return active;
});

const groupEntries = computed(() => {
  const groups = collectMemoryMapUiGroups(props.memoryMap);

  if (profiles.value.length === 0) {
    return groups;
  }

  return filterMemoryMapUiGroupsByProfileSlots(groups, selectedSlotByProfile.value);
});

const selectedGroup = ref<string | undefined>();

watch(
  groupEntries,
  (entries) => {
    const values = entries.map((entry) => entry.id);

    if (values.length === 0) {
      selectedGroup.value = undefined;
      return;
    }

    if (!selectedGroup.value || !values.includes(selectedGroup.value)) {
      selectedGroup.value = values[0];
    }
  },
  { immediate: true },
);

const { scrolled: contentScrolled, onScroll: onContentScroll, reset: resetContentScroll } =
  useScrolledShadow(contentPane);

watch(selectedGroup, () => {
  resetContentScroll();
});

const selectedEntry = computed(() => {
  return groupEntries.value.find((entry) => entry.id === selectedGroup.value) ?? groupEntries.value[0];
});

function allFieldsInGroup(entry: SettingsUiGroup): RadioMemoryMapUiField[] {
  return [...entry.fields, ...entry.groups.flatMap((subgroup) => subgroup.fields)];
}

const helpByPath = computed(() => {
  const help = new Map<string, NonNullable<ReturnType<typeof settingsFieldHelp>>>();

  for (const entry of groupEntries.value) {
    const omitMenuLabel = entry.layout === 'menu';

    for (const field of allFieldsInGroup(entry)) {
      const fieldHelp = settingsFieldHelp(field, omitMenuLabel ? { omitMenuLabel: true } : undefined);

      if (fieldHelp) {
        help.set(field.path, fieldHelp);
      }
    }
  }

  return help;
});

const selectedSections = computed(() => {
  const entry = selectedEntry.value;

  if (!entry) {
    return [];
  }

  if (entry.layout === 'menu') {
    const fields = allFieldsInGroup(entry);

    return [
      {
        id: entry.id,
        fields,
        menuRows: layoutMenuItems(fields, entry.menuItems ?? []),
      },
    ];
  }

  if (entry.groups.length === 0) {
    return [{ id: entry.id, fields: entry.fields }];
  }

  const sections: {
    id: string;
    label?: string;
    description?: string;
    fields: RadioMemoryMapUiField[];
    menuRows?: SettingsMenuLayoutRow[];
  }[] = [];
  const ungrouped = entry.fields.filter((field) => !fieldSubgroup(field));

  if (ungrouped.length > 0) {
    sections.push({ id: `${entry.id}-ungrouped`, fields: ungrouped });
  }

  for (const subgroup of entry.groups) {
    sections.push(subgroup);
  }

  return sections;
});

const changedPathSet = computed(() => new Set(props.changedPaths));

function groupHasChanges(entry: { fields: { path: string }[] }): boolean {
  return entry.fields.some((field) => changedPathSet.value.has(field.path));
}

const groupSelectItems = computed(() => {
  return groupEntries.value.map((entry) => ({
    label: groupHasChanges(entry) ? `${entry.label} · Changed` : entry.label,
    value: entry.id,
  }));
});

function groupIcon(entry: { icon?: string }): string {
  return resolveModuleIcon(entry.icon);
}

function selectGroup(group: string): void {
  selectedGroup.value = group;
}

function selectProfileSlot(profileId: string, slotIndex: number): void {
  selectedSlotByProfile.value = {
    ...selectedSlotByProfile.value,
    [profileId]: slotIndex,
  };
}

function profileSlotLabel(profile: (typeof profiles.value)[number], slotIndex: number): string {
  return profileSlotPillLabel(profile, slotIndex, props.settings);
}

function onProfileSlotKeydown(profileId: string, event: KeyboardEvent): void {
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') {
    return;
  }

  event.preventDefault();

  const profile = profiles.value.find((entry) => entry.id === profileId);

  if (!profile) {
    return;
  }

  const current = selectedSlotByProfile.value[profileId] ?? 0;
  const delta = event.key === 'ArrowRight' ? 1 : -1;
  const next = Math.max(0, Math.min(profile.slots.length - 1, current + delta));

  selectProfileSlot(profileId, next);
}
</script>

<template>
  <p v-if="groupEntries.length === 0" class="text-sm text-muted">No settings are defined for this radio.</p>

  <div v-else class="flex min-h-0 flex-1 flex-col overflow-hidden md:flex-row">
    <USelect
      v-model="selectedGroup"
      :items="groupSelectItems"
      value-key="value"
      class="mb-3 w-full shrink-0 md:hidden"
    />

    <nav
      class="mb-3 hidden min-h-0 w-52 shrink-0 flex-col gap-0.5 overflow-y-auto border-default md:mb-0 md:flex md:border-r md:pr-3"
      aria-label="Settings sections"
    >
      <button
        v-for="entry in groupEntries"
        :key="entry.id"
        type="button"
        class="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm font-medium transition-colors"
        :class="
          selectedGroup === entry.id
            ? 'bg-primary text-inverted'
            : 'text-highlighted hover:bg-elevated/80'
        "
        :aria-current="selectedGroup === entry.id ? 'true' : undefined"
        @click="selectGroup(entry.id)"
      >
        <UIcon :name="groupIcon(entry)" class="size-4 shrink-0" />
        <span class="min-w-0 flex-1 truncate">{{ entry.label }}</span>
        <UTooltip v-if="groupHasChanges(entry)" text="Changed">
          <UBadge
            color="warning"
            variant="solid"
            class="size-1.5 shrink-0 rounded-full p-0"
            aria-label="Changed"
          />
        </UTooltip>
      </button>
    </nav>

    <div class="flex min-h-0 min-w-0 flex-1 flex-col md:pl-6">
      <div class="relative z-20 shrink-0 bg-default">
        <div
          v-if="profiles.length > 0"
          class="v4-settings-profile-bar border-b border-default pb-2 pt-1 dark:border-muted"
          role="toolbar"
          aria-label="Memory profile slots"
        >
          <div
            v-for="profile in profiles"
            :key="profile.id"
            class="flex flex-col gap-1.5"
          >
            <span class="text-xs font-semibold uppercase tracking-wide text-muted">{{ profile.label }}</span>
            <div
              class="flex flex-wrap gap-1"
              role="group"
              :aria-label="`${profile.label} slots`"
            >
              <button
                v-for="(_slotLabel, slotIndex) in profile.slots"
                :key="`${profile.id}-${slotIndex}`"
                type="button"
                class="v4-settings-profile-slot v4-focus-ring inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs font-medium transition-colors"
                :class="
                  selectedSlotByProfile[profile.id] === slotIndex
                    ? 'v4-settings-profile-slot-selected'
                    : 'border-default text-highlighted hover:bg-elevated/80'
                "
                :aria-pressed="selectedSlotByProfile[profile.id] === slotIndex"
                @click="selectProfileSlot(profile.id, slotIndex)"
                @keydown="onProfileSlotKeydown(profile.id, $event)"
              >
                <span>{{ profileSlotLabel(profile, slotIndex) }}</span>
                <span
                  v-if="activeSlotByProfileId[profile.id] === slotIndex"
                  class="v4-settings-profile-active-badge"
                >
                  Active
                </span>
              </button>
            </div>
          </div>
        </div>

        <header
          class="flex shrink-0 items-center gap-1 border-b border-default bg-default pb-2 dark:border-muted"
          :class="{ 'shadow-sm': contentScrolled }"
        >
          <div class="flex items-center gap-2">
            <UIcon v-if="selectedEntry" :name="groupIcon(selectedEntry)" class="size-4 text-muted" />
            <h2 class="text-sm font-semibold text-highlighted">{{ selectedEntry?.label }}</h2>
          </div>
          <HelpTooltip v-if="selectedEntry?.description" :text="selectedEntry.description" />
        </header>
      </div>

      <div ref="contentPane" class="min-h-0 flex-1 overflow-y-auto pb-8" @scroll.passive="onContentScroll">
        <div :key="selectedGroup" class="space-y-5 pt-3">
          <UAlert
            v-if="selectedEntry?.warning"
            color="warning"
            variant="subtle"
            icon="i-lucide-triangle-alert"
            :title="selectedEntry.warning.title"
            :description="selectedEntry.warning.description"
          />

          <section
            v-for="section in selectedSections"
            :key="section.id"
            class="space-y-3"
          >
            <div v-if="section.label" class="sticky top-0 z-10 bg-default">
              <header class="flex items-center gap-1 rounded-lg bg-primary/5 px-3 py-1.5 dark:bg-primary/10">
                <h3 class="text-sm font-semibold text-highlighted">{{ section.label }}</h3>
                <HelpTooltip v-if="section.description" :text="section.description" />
              </header>
            </div>

            <SettingsFieldGrid
              :cells="section.menuRows ? [] : layoutSettingsSection(section.fields)"
              :menu-rows="section.menuRows"
              :settings="settings"
              :memory-map="memoryMap"
              :changed-paths="changedPaths"
              :help-by-path="helpByPath"
              @update:settings="emit('update:settings', $event)"
            />
          </section>
        </div>
      </div>
    </div>
  </div>
</template>
