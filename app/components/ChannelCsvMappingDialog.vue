<script setup lang="ts">
import {
  csvColumnMappingError,
  deleteCsvColumnMappingPreset,
  guessCsvColumnMap,
  inspectCsvTable,
  matchCsvColumnMappingPreset,
  readCsvColumnMappingPresets,
  renameCsvColumnMappingPreset,
  saveCsvColumnMappingPreset,
  type CsvColumnMap,
  type CsvColumnMappingPreset,
  type CsvTxMode,
} from '~/utils/csv-column-mapping';
import type { SavedChannelKind } from '~/utils/saved-channels-db';

const open = defineModel<boolean>('open', { required: true });

const props = defineProps<{
  text: string;
  fileName?: string;
}>();

const emit = defineEmits<{
  confirm: [mapping: { columnMap: CsvColumnMap; txMode: CsvTxMode; rowKind: SavedChannelKind }];
}>();

const NONE = '__none__';
const SAMPLE_PREVIEW_ROWS = 2;

const FIELD_PILL_LABELS: Record<keyof CsvColumnMap, string> = {
  rxFrequency: 'RX frequency',
  txFrequency: 'TX frequency',
  duplex: 'Shift',
  offset: 'Offset',
  inputFrequency: 'Input Freq',
  name: 'Name',
  callsign: 'Callsign',
  notes: 'Notes',
  txTone: 'TX tone',
  txToneType: 'TX tone type',
  txToneValue: 'TX tone value',
  rxTone: 'RX tone',
  rxToneType: 'RX tone type',
  rxToneValue: 'RX tone value',
  latitude: 'Latitude',
  longitude: 'Longitude',
  grid: 'Maidenhead grid',
  use: 'Use',
  onAir: 'On-air',
};

const SPLIT_TONE_KEYS = ['txToneType', 'txToneValue', 'rxToneType', 'rxToneValue'] as const;
const LOCATION_KEYS = ['grid', 'latitude', 'longitude', 'notes', 'callsign', 'use', 'onAir'] as const;
const DETAIL_KEYS = ['name', 'txTone', 'rxTone', ...SPLIT_TONE_KEYS] as const;

const headers = ref<string[]>([]);
const sampleRows = ref<string[][]>([]);
const headerSignature = ref('');
const inspectError = ref<string>();
const columnMap = ref<CsvColumnMap>({});
const txMode = ref<CsvTxMode>('tx-column');
const rowKind = ref<SavedChannelKind>('channel');
const presets = ref<CsvColumnMappingPreset[]>([]);
const selectedPresetId = ref(NONE);
const presetName = ref('');
const renameName = ref('');
const savePresetOpen = ref(false);
const renameOpen = ref(false);
const splitTonesOpen = ref(false);
const splitTonesTouched = ref(false);
const locationOpen = ref(false);
const locationTouched = ref(false);

const headerItems = computed(() => [
  { label: 'Not mapped', value: NONE },
  ...headers.value
    .filter((header) => header.trim().length > 0)
    .map((header) => ({ label: header, value: header })),
]);

const presetItems = computed(() => [
  { label: 'Custom mapping', value: NONE },
  ...presets.value.map((preset) => ({ label: preset.name, value: preset.id })),
]);

const mappingError = computed(() => csvColumnMappingError(columnMap.value, txMode.value) ?? inspectError.value);
const canContinue = computed(() => !mappingError.value);
const selectedPreset = computed(() => presets.value.find((preset) => preset.id === selectedPresetId.value));
const fileBasename = computed(() => csvFileBasename(props.fileName));
const fileHasPath = computed(() => Boolean(props.fileName && /[/\\]/.test(props.fileName)));
const modalDescription = computed(() =>
  fileBasename.value ? `Map columns in ${fileBasename.value}` : 'Map CSV columns to HamBench fields',
);
const previewSampleRows = computed(() => sampleRows.value.slice(0, SAMPLE_PREVIEW_ROWS));
const mappedColumnCount = computed(() => mappedCsvHeaders(headers.value, columnMap.value).size);
const csvColumnCount = computed(() => headers.value.filter((header) => header.trim().length > 0).length);
const mappedSummary = computed(() => {
  const mapped = mappedColumnCount.value;
  const total = csvColumnCount.value;
  return mapped === total && total > 0
    ? `✓ ${mapped} of ${total} CSV columns mapped`
    : `${mapped} of ${total} CSV columns mapped`;
});
const detailsMappedCount = computed(() => countMappedKeys(columnMap.value, DETAIL_KEYS));
const splitToneMappedCount = computed(() => countMappedKeys(columnMap.value, SPLIT_TONE_KEYS));
const locationMappedCount = computed(() => countMappedKeys(columnMap.value, LOCATION_KEYS));
const frequencyHelper = computed(() => {
  if (txMode.value === 'chirp-duplex') {
    return 'TX is computed from RX, Shift, and Offset';
  }

  if (txMode.value === 'repeaterbook-input') {
    return 'TX is read from Input Freq, or RX when Input Freq is blank';
  }

  return 'TX is read directly from the TX column';
});
const footerStatus = computed(() => {
  if (mappingError.value) {
    return mappingError.value;
  }

  return `✓ Required fields mapped · ${mappedColumnCount.value} of ${csvColumnCount.value} CSV columns used`;
});

watch(
  () => [open.value, props.text] as const,
  ([isOpen]) => {
    if (!isOpen) {
      return;
    }

    loadFromText();
  },
  { immediate: true },
);

watch(splitToneMappedCount, (count) => {
  if (!splitTonesTouched.value) {
    splitTonesOpen.value = count > 0;
  }
});

watch(locationMappedCount, (count) => {
  if (!locationTouched.value) {
    locationOpen.value = count > 0;
  }
});

function loadFromText(): void {
  inspectError.value = undefined;
  presetName.value = '';
  renameName.value = '';
  savePresetOpen.value = false;
  renameOpen.value = false;
  splitTonesTouched.value = false;
  locationTouched.value = false;
  presets.value = readCsvColumnMappingPresets();

  try {
    const table = inspectCsvTable(props.text);
    headers.value = table.headers;
    sampleRows.value = table.sampleRows;
    headerSignature.value = table.headerSignature;
    const matched = matchCsvColumnMappingPreset(table.headerSignature, presets.value);

    if (matched) {
      applyPreset(matched);
      syncDisclosureDefaults();
      return;
    }

    const guessed = guessCsvColumnMap(table.headers);
    columnMap.value = guessed.columnMap;
    txMode.value = guessed.txMode;
    rowKind.value = 'channel';
    selectedPresetId.value = NONE;
    syncDisclosureDefaults();
  } catch (cause) {
    headers.value = [];
    sampleRows.value = [];
    headerSignature.value = '';
    inspectError.value = cause instanceof Error ? cause.message : 'Could not read this file';
    syncDisclosureDefaults();
  }
}

function applyPreset(preset: CsvColumnMappingPreset): void {
  selectedPresetId.value = preset.id;
  columnMap.value = { ...preset.columnMap };
  txMode.value = preset.txMode;
  rowKind.value = preset.rowKind;
  renameName.value = preset.name;
}

function syncDisclosureDefaults(): void {
  splitTonesOpen.value = splitToneMappedCount.value > 0;
  locationOpen.value = locationMappedCount.value > 0;
}

function mappedSelectValue(value: string | undefined): string {
  return value?.trim() ? value : NONE;
}

function onPresetChange(id: string): void {
  if (!id || id === NONE) {
    selectedPresetId.value = NONE;
    renameOpen.value = false;
    return;
  }

  selectedPresetId.value = id;
  const preset = presets.value.find((entry) => entry.id === id);

  if (preset) {
    applyPreset(preset);
    splitTonesTouched.value = false;
    locationTouched.value = false;
    syncDisclosureDefaults();
  }
}

function setMapped(key: keyof CsvColumnMap, value: string): void {
  const next = { ...columnMap.value };

  if (!value || value === NONE) {
    delete next[key];
  } else {
    next[key] = value;
  }

  columnMap.value = next;
  selectedPresetId.value = NONE;
  renameOpen.value = false;
}

function setTxMode(mode: 'tx-column' | 'chirp-duplex'): void {
  txMode.value = mode;
  selectedPresetId.value = NONE;
}

function setRowKind(kind: SavedChannelKind): void {
  rowKind.value = kind;
  selectedPresetId.value = NONE;
}

function onTxModeKeydown(event: KeyboardEvent): void {
  if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) {
    return;
  }

  event.preventDefault();
  setTxMode(txMode.value === 'chirp-duplex' ? 'tx-column' : 'chirp-duplex');
}

function onRowKindKeydown(event: KeyboardEvent): void {
  if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) {
    return;
  }

  event.preventDefault();
  setRowKind(rowKind.value === 'repeater' ? 'channel' : 'repeater');
}

function openSavePreset(): void {
  savePresetOpen.value = true;
  presetName.value = selectedPreset.value?.name ?? '';
}

function cancelSavePreset(): void {
  savePresetOpen.value = false;
  presetName.value = '';
}

function savePreset(): void {
  const name = presetName.value.trim() || selectedPreset.value?.name || '';

  if (!name || mappingError.value) {
    return;
  }

  presets.value = saveCsvColumnMappingPreset({
    id: selectedPreset.value?.id,
    name,
    headerSignature: headerSignature.value,
    columnMap: columnMap.value,
    txMode: txMode.value,
    rowKind: rowKind.value,
  });
  const saved = presets.value.find((preset) => preset.name === name && preset.headerSignature === headerSignature.value);
  selectedPresetId.value = saved?.id ?? NONE;
  presetName.value = '';
  savePresetOpen.value = false;
}

function startRename(): void {
  if (!selectedPreset.value) {
    return;
  }

  renameOpen.value = true;
  renameName.value = selectedPreset.value.name;
}

function cancelRename(): void {
  renameOpen.value = false;
  renameName.value = selectedPreset.value?.name ?? '';
}

function renamePreset(): void {
  if (!selectedPreset.value || !renameName.value.trim()) {
    return;
  }

  presets.value = renameCsvColumnMappingPreset(selectedPreset.value.id, renameName.value);
  renameOpen.value = false;
}

function deletePreset(): void {
  if (!selectedPreset.value) {
    return;
  }

  presets.value = deleteCsvColumnMappingPreset(selectedPreset.value.id);
  selectedPresetId.value = NONE;
  renameName.value = '';
  renameOpen.value = false;
}

function toggleSplitTones(): void {
  splitTonesTouched.value = true;
  splitTonesOpen.value = !splitTonesOpen.value;
}

function toggleLocation(): void {
  locationTouched.value = true;
  locationOpen.value = !locationOpen.value;
}

function headerPill(header: string): string {
  const match = (Object.entries(columnMap.value) as Array<[keyof CsvColumnMap, string | undefined]>).find(
    ([, value]) => value && normalizeHeader(value) === normalizeHeader(header),
  );

  return match ? `✓ ${FIELD_PILL_LABELS[match[0]]}` : 'Unused';
}

function confirm(): void {
  if (!canContinue.value) {
    return;
  }

  emit('confirm', {
    columnMap: { ...columnMap.value },
    txMode: txMode.value,
    rowKind: rowKind.value,
  });
}

function csvFileBasename(path: string | undefined): string | undefined {
  if (!path) {
    return undefined;
  }

  const parts = path.split(/[/\\]/);
  return parts[parts.length - 1] || path;
}

function normalizeHeader(value: string): string {
  return value.trim().toLowerCase();
}

function countMappedKeys(map: CsvColumnMap, keys: readonly (keyof CsvColumnMap)[]): number {
  return keys.filter((key) => Boolean(map[key]?.trim())).length;
}

function mappedCsvHeaders(fileHeaders: readonly string[], map: CsvColumnMap): Set<string> {
  const mapped = new Set(
    Object.values(map)
      .filter((value): value is string => Boolean(value?.trim()))
      .map((value) => normalizeHeader(value)),
  );

  return new Set(fileHeaders.filter((header) => header.trim() && mapped.has(normalizeHeader(header))));
}
</script>

<template>
  <UModal
    v-model:open="open"
    title="Column mapping"
    :description="modalDescription"
    modal
    dismissible
    :ui="{
      content: 'max-w-[800px] sm:max-w-[800px] max-h-[90vh]',
      body: 'max-h-[90vh] overflow-y-auto',
      footer: 'justify-between gap-3',
    }"
  >
    <template #description>
      <UTooltip v-if="fileHasPath" :text="fileName">
        <span class="truncate" tabindex="0">{{ modalDescription }}</span>
      </UTooltip>
      <span v-else>{{ modalDescription }}</span>
    </template>
    <template #body>
      <div class="space-y-3">
        <UAlert
          v-if="inspectError"
          color="error"
          variant="subtle"
          icon="i-lucide-circle-alert"
          title="Could not read this file"
          :description="inspectError"
        />

        <div class="flex flex-wrap items-center gap-2">
          <UFormField label="Saved mapping" class="min-w-48 flex-1">
            <USelect
              :model-value="selectedPresetId"
              :items="presetItems"
              value-key="value"
              class="w-full"
              @update:model-value="onPresetChange(String($event ?? NONE))"
            />
          </UFormField>
          <UButton
            v-if="!savePresetOpen"
            color="neutral"
            variant="outline"
            size="sm"
            label="+ Save preset…"
            class="mt-5"
            @click="openSavePreset"
          />
          <div v-else class="mt-5 flex flex-wrap items-center gap-2">
            <UInput v-model="presetName" class="w-40" placeholder="My OEM CSV" />
            <UButton color="primary" variant="solid" size="sm" label="Save" :disabled="Boolean(mappingError) || !presetName.trim()" @click="savePreset" />
            <UButton color="neutral" variant="outline" size="sm" label="Cancel" @click="cancelSavePreset" />
          </div>
          <div v-if="selectedPreset" class="mt-5 flex flex-wrap items-center gap-2">
            <template v-if="renameOpen">
              <UInput v-model="renameName" class="w-40" />
              <UButton
                color="neutral"
                variant="outline"
                size="sm"
                label="Rename"
                :disabled="!renameName.trim()"
                @click="renamePreset"
              />
              <UButton color="neutral" variant="ghost" size="sm" label="Cancel" @click="cancelRename" />
            </template>
            <UButton v-else color="neutral" variant="outline" size="sm" label="Rename" @click="startRename" />
            <UButton color="error" variant="outline" size="sm" label="Delete" @click="deletePreset" />
          </div>
        </div>

        <section v-if="headers.length > 0" class="space-y-2 rounded-lg border border-accented bg-elevated p-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <p class="text-xs font-medium text-highlighted">Sample rows · first 2 of file</p>
            <p class="text-xs" :class="mappedColumnCount === csvColumnCount && csvColumnCount > 0 ? 'text-success' : 'text-muted'">
              {{ mappedSummary }}
            </p>
          </div>
          <div class="overflow-x-auto rounded-md border border-default bg-default">
            <table class="min-w-full text-left text-xs">
              <thead class="bg-muted text-muted">
                <tr>
                  <th v-for="(header, columnIndex) in headers" :key="`${header}-${columnIndex}`" class="px-2 py-1 font-medium">
                    <div class="space-y-1">
                      <div class="text-highlighted">{{ header || '(blank)' }}</div>
                      <span
                        class="inline-flex rounded-full px-1.5 py-0.5 text-[10px] font-medium"
                        :class="headerPill(header) === 'Unused' ? 'bg-muted text-muted' : 'bg-success/15 text-success'"
                      >
                        {{ headerPill(header) }}
                      </span>
                    </div>
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="(row, rowIndex) in previewSampleRows" :key="rowIndex">
                  <td
                    v-for="(header, columnIndex) in headers"
                    :key="`${rowIndex}-${header}-${columnIndex}`"
                    class="border-t border-default px-2 py-1 text-highlighted"
                  >
                    {{ row[columnIndex] ?? '' }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <div class="grid gap-3 sm:grid-cols-2">
          <div>
            <p class="mb-1 text-xs font-medium text-highlighted">TX frequency mode</p>
            <div
              class="inline-flex rounded-md border border-accented bg-muted p-0.5"
              role="radiogroup"
              aria-label="TX frequency mode"
              @keydown="onTxModeKeydown"
            >
              <UButton
                role="radio"
                size="xs"
                :color="txMode === 'tx-column' ? 'primary' : 'neutral'"
                :variant="txMode === 'tx-column' ? 'solid' : 'ghost'"
                :aria-checked="txMode === 'tx-column'"
                :label="txMode === 'tx-column' ? '✓ TX frequency column' : 'TX frequency column'"
                @click="setTxMode('tx-column')"
              />
              <UButton
                role="radio"
                size="xs"
                :color="txMode === 'chirp-duplex' ? 'primary' : 'neutral'"
                :variant="txMode === 'chirp-duplex' ? 'solid' : 'ghost'"
                :aria-checked="txMode === 'chirp-duplex'"
                :label="txMode === 'chirp-duplex' ? '✓ Shift + offset' : 'Shift + offset'"
                @click="setTxMode('chirp-duplex')"
              />
            </div>
            <p v-if="txMode === 'repeaterbook-input'" class="mt-1 text-xs text-muted">
              This file uses Input Freq for TX. Choose a mode above to remap it.
            </p>
          </div>
          <div>
            <p class="mb-1 text-xs font-medium text-highlighted">Row kind</p>
            <div
              class="inline-flex rounded-md border border-accented bg-muted p-0.5"
              role="radiogroup"
              aria-label="Row kind"
              @keydown="onRowKindKeydown"
            >
              <UButton
                role="radio"
                size="xs"
                :color="rowKind === 'channel' ? 'primary' : 'neutral'"
                :variant="rowKind === 'channel' ? 'solid' : 'ghost'"
                :aria-checked="rowKind === 'channel'"
                :label="rowKind === 'channel' ? '✓ Channel' : 'Channel'"
                @click="setRowKind('channel')"
              />
              <UButton
                role="radio"
                size="xs"
                :color="rowKind === 'repeater' ? 'primary' : 'neutral'"
                :variant="rowKind === 'repeater' ? 'solid' : 'ghost'"
                :aria-checked="rowKind === 'repeater'"
                :label="rowKind === 'repeater' ? '✓ Repeater' : 'Repeater'"
                @click="setRowKind('repeater')"
              />
            </div>
          </div>
        </div>

        <section class="space-y-3 rounded-lg border border-accented bg-default p-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-2">
              <h3 class="text-sm font-medium text-highlighted">Frequencies</h3>
              <UBadge color="primary" variant="subtle" label="Required" />
            </div>
            <p class="text-xs text-muted">{{ frequencyHelper }}</p>
          </div>
          <div class="grid gap-3 sm:grid-cols-2">
            <UFormField label="RX frequency (MHz)" required>
              <USelect
                :model-value="mappedSelectValue(columnMap.rxFrequency)"
                :items="headerItems"
                value-key="value"
                class="w-full"
                @update:model-value="setMapped('rxFrequency', String($event ?? NONE))"
              />
            </UFormField>
            <UFormField v-if="txMode === 'tx-column'" label="TX frequency (MHz)" required>
              <USelect
                :model-value="mappedSelectValue(columnMap.txFrequency)"
                :items="headerItems"
                value-key="value"
                class="w-full"
                @update:model-value="setMapped('txFrequency', String($event ?? NONE))"
              />
            </UFormField>
            <template v-else-if="txMode === 'chirp-duplex'">
              <UFormField label="Shift / Duplex" required hint="+, −, split or blank (simplex)">
                <USelect
                  :model-value="mappedSelectValue(columnMap.duplex)"
                  :items="headerItems"
                  value-key="value"
                  class="w-full"
                  @update:model-value="setMapped('duplex', String($event ?? NONE))"
                />
              </UFormField>
              <UFormField label="Offset (MHz)" required>
                <USelect
                  :model-value="mappedSelectValue(columnMap.offset)"
                  :items="headerItems"
                  value-key="value"
                  class="w-full"
                  @update:model-value="setMapped('offset', String($event ?? NONE))"
                />
              </UFormField>
            </template>
            <UFormField v-else label="Input Freq" required>
              <USelect
                :model-value="mappedSelectValue(columnMap.inputFrequency)"
                :items="headerItems"
                value-key="value"
                class="w-full"
                @update:model-value="setMapped('inputFrequency', String($event ?? NONE))"
              />
            </UFormField>
          </div>
        </section>

        <section class="space-y-3 rounded-lg border border-accented bg-default p-3">
          <div class="flex items-center gap-2">
            <h3 class="text-sm font-medium text-highlighted">Channel details & tones</h3>
            <UBadge color="neutral" variant="subtle" :label="`${detailsMappedCount} mapped`" />
          </div>
          <div class="grid gap-3 sm:grid-cols-3">
            <UFormField label="Name">
              <USelect
                :model-value="mappedSelectValue(columnMap.name)"
                :items="headerItems"
                value-key="value"
                class="w-full"
                @update:model-value="setMapped('name', String($event ?? NONE))"
              />
            </UFormField>
            <UFormField label="TX tone" description="Combined, e.g. 103.5 or D023N">
              <USelect
                :model-value="mappedSelectValue(columnMap.txTone)"
                :items="headerItems"
                value-key="value"
                class="w-full"
                @update:model-value="setMapped('txTone', String($event ?? NONE))"
              />
            </UFormField>
            <UFormField label="RX tone">
              <USelect
                :model-value="mappedSelectValue(columnMap.rxTone)"
                :items="headerItems"
                value-key="value"
                class="w-full"
                @update:model-value="setMapped('rxTone', String($event ?? NONE))"
              />
            </UFormField>
          </div>
          <button
            type="button"
            class="flex w-full flex-wrap items-center justify-between gap-2 rounded-md border border-accented bg-muted px-2 py-1.5 text-left text-xs font-medium text-highlighted"
            :aria-expanded="splitTonesOpen"
            @click="toggleSplitTones"
          >
            <span class="flex min-w-0 items-center gap-1.5">
              <UIcon :name="splitTonesOpen ? 'i-lucide-chevron-down' : 'i-lucide-chevron-right'" class="size-3.5 shrink-0 text-muted" />
              Split tone columns (type + value)
            </span>
            <span class="shrink-0 text-muted">{{ splitToneMappedCount > 0 ? `${splitToneMappedCount} mapped` : 'none mapped' }}</span>
          </button>
          <div v-if="splitTonesOpen" class="grid gap-3 sm:grid-cols-2">
            <UFormField label="TX tone type">
              <USelect
                :model-value="mappedSelectValue(columnMap.txToneType)"
                :items="headerItems"
                value-key="value"
                class="w-full"
                @update:model-value="setMapped('txToneType', String($event ?? NONE))"
              />
            </UFormField>
            <UFormField label="TX tone value">
              <USelect
                :model-value="mappedSelectValue(columnMap.txToneValue)"
                :items="headerItems"
                value-key="value"
                class="w-full"
                @update:model-value="setMapped('txToneValue', String($event ?? NONE))"
              />
            </UFormField>
            <UFormField label="RX tone type">
              <USelect
                :model-value="mappedSelectValue(columnMap.rxToneType)"
                :items="headerItems"
                value-key="value"
                class="w-full"
                @update:model-value="setMapped('rxToneType', String($event ?? NONE))"
              />
            </UFormField>
            <UFormField label="RX tone value">
              <USelect
                :model-value="mappedSelectValue(columnMap.rxToneValue)"
                :items="headerItems"
                value-key="value"
                class="w-full"
                @update:model-value="setMapped('rxToneValue', String($event ?? NONE))"
              />
            </UFormField>
          </div>
        </section>

        <section class="space-y-3 rounded-lg border border-accented bg-default p-3">
          <button
            type="button"
            class="flex w-full items-center justify-between text-left"
            :aria-expanded="locationOpen"
            @click="toggleLocation"
          >
            <span class="flex items-center gap-2">
              <UIcon :name="locationOpen ? 'i-lucide-chevron-down' : 'i-lucide-chevron-right'" class="size-3.5 text-muted" />
              <h3 class="text-sm font-medium text-highlighted">Location & metadata</h3>
              <UBadge color="neutral" variant="subtle" :label="`${locationMappedCount} mapped`" />
            </span>
            <span class="text-xs text-muted">{{ locationOpen ? 'Hide' : 'Show' }}</span>
          </button>
          <div v-if="locationOpen" class="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-4">
            <UFormField label="Maidenhead grid">
              <USelect
                :model-value="mappedSelectValue(columnMap.grid)"
                :items="headerItems"
                value-key="value"
                class="w-full"
                @update:model-value="setMapped('grid', String($event ?? NONE))"
              />
            </UFormField>
            <UFormField label="Latitude">
              <USelect
                :model-value="mappedSelectValue(columnMap.latitude)"
                :items="headerItems"
                value-key="value"
                class="w-full"
                @update:model-value="setMapped('latitude', String($event ?? NONE))"
              />
            </UFormField>
            <UFormField label="Longitude">
              <USelect
                :model-value="mappedSelectValue(columnMap.longitude)"
                :items="headerItems"
                value-key="value"
                class="w-full"
                @update:model-value="setMapped('longitude', String($event ?? NONE))"
              />
            </UFormField>
            <UFormField label="Notes">
              <USelect
                :model-value="mappedSelectValue(columnMap.notes)"
                :items="headerItems"
                value-key="value"
                class="w-full"
                @update:model-value="setMapped('notes', String($event ?? NONE))"
              />
            </UFormField>
            <UFormField>
              <template #label>
                Callsign <span class="font-normal text-muted">· Repeaters only</span>
              </template>
              <USelect
                :model-value="mappedSelectValue(columnMap.callsign)"
                :items="headerItems"
                value-key="value"
                class="w-full"
                @update:model-value="setMapped('callsign', String($event ?? NONE))"
              />
            </UFormField>
            <UFormField>
              <template #label>
                Use <span class="font-normal text-muted">· Repeaters only</span>
              </template>
              <USelect
                :model-value="mappedSelectValue(columnMap.use)"
                :items="headerItems"
                value-key="value"
                class="w-full"
                @update:model-value="setMapped('use', String($event ?? NONE))"
              />
            </UFormField>
            <UFormField>
              <template #label>
                On-air <span class="font-normal text-muted">· Repeaters only</span>
              </template>
              <USelect
                :model-value="mappedSelectValue(columnMap.onAir)"
                :items="headerItems"
                value-key="value"
                class="w-full"
                @update:model-value="setMapped('onAir', String($event ?? NONE))"
              />
            </UFormField>
          </div>
        </section>
      </div>
    </template>
    <template #footer="{ close }">
      <p class="text-xs" :class="mappingError ? 'text-error' : 'text-success'">{{ footerStatus }}</p>
      <div class="flex gap-2">
        <UButton color="neutral" variant="outline" label="Cancel" @click="close" />
        <UButton color="primary" variant="solid" label="Continue" :disabled="!canContinue" @click="confirm" />
      </div>
    </template>
  </UModal>
</template>
