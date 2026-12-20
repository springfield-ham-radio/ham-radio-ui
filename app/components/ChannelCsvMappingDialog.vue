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

const txModeItems = [
  { label: 'TX frequency column', value: 'tx-column' as const },
  { label: 'Duplex + Offset', value: 'chirp-duplex' as const },
  { label: 'Input Freq', value: 'repeaterbook-input' as const },
];

const rowKindItems = [
  { label: 'Channel', value: 'channel' as const },
  { label: 'Repeater', value: 'repeater' as const },
];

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

function loadFromText(): void {
  inspectError.value = undefined;
  presetName.value = '';
  renameName.value = '';
  presets.value = readCsvColumnMappingPresets();

  try {
    const table = inspectCsvTable(props.text);
    headers.value = table.headers;
    sampleRows.value = table.sampleRows;
    headerSignature.value = table.headerSignature;
    const matched = matchCsvColumnMappingPreset(table.headerSignature, presets.value);

    if (matched) {
      applyPreset(matched);
      return;
    }

    const guessed = guessCsvColumnMap(table.headers);
    columnMap.value = guessed.columnMap;
    txMode.value = guessed.txMode;
    rowKind.value = 'channel';
    selectedPresetId.value = NONE;
  } catch (cause) {
    headers.value = [];
    sampleRows.value = [];
    headerSignature.value = '';
    inspectError.value = cause instanceof Error ? cause.message : 'Could not read this file';
  }
}

function applyPreset(preset: CsvColumnMappingPreset): void {
  selectedPresetId.value = preset.id;
  columnMap.value = { ...preset.columnMap };
  txMode.value = preset.txMode;
  rowKind.value = preset.rowKind;
  renameName.value = preset.name;
}

function mappedSelectValue(value: string | undefined): string {
  return value?.trim() ? value : NONE;
}

function onPresetChange(id: string): void {
  if (!id || id === NONE) {
    selectedPresetId.value = NONE;
    return;
  }

  selectedPresetId.value = id;
  const preset = presets.value.find((entry) => entry.id === id);

  if (preset) {
    applyPreset(preset);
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
}

function renamePreset(): void {
  if (!selectedPreset.value || !renameName.value.trim()) {
    return;
  }

  presets.value = renameCsvColumnMappingPreset(selectedPreset.value.id, renameName.value);
}

function deletePreset(): void {
  if (!selectedPreset.value) {
    return;
  }

  presets.value = deleteCsvColumnMappingPreset(selectedPreset.value.id);
  selectedPresetId.value = NONE;
  renameName.value = '';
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
</script>

<template>
  <UModal
    v-model:open="open"
    title="Column mapping"
    :description="fileName ? `Map columns in ${fileName}` : 'Map CSV columns to HamBench fields'"
    modal
    dismissible
    :ui="{ content: 'sm:max-w-3xl', footer: 'justify-end' }"
  >
    <template #body>
      <div class="space-y-4">
        <UAlert
          v-if="inspectError"
          color="error"
          variant="subtle"
          icon="i-lucide-circle-alert"
          title="Could not read this file"
          :description="inspectError"
        />
        <div class="grid gap-3 sm:grid-cols-2">
          <UFormField label="Saved mapping">
            <USelect
              :model-value="selectedPresetId"
              :items="presetItems"
              value-key="value"
              class="w-full"
              @update:model-value="onPresetChange(String($event ?? NONE))"
            />
          </UFormField>
          <UFormField label="Save as">
            <div class="flex gap-2">
              <UInput v-model="presetName" class="w-full" placeholder="My OEM CSV" />
              <UButton color="neutral" variant="outline" label="Save" :disabled="Boolean(mappingError)" @click="savePreset" />
            </div>
          </UFormField>
        </div>
        <div v-if="selectedPreset" class="flex flex-wrap items-end gap-2">
          <UFormField label="Rename" class="min-w-48 flex-1">
            <UInput v-model="renameName" class="w-full" />
          </UFormField>
          <UButton
            color="neutral"
            variant="outline"
            label="Rename"
            :disabled="!renameName.trim()"
            @click="renamePreset"
          />
          <UButton color="error" variant="outline" label="Delete" @click="deletePreset" />
        </div>
        <div class="grid gap-3 sm:grid-cols-2">
          <UFormField label="TX frequency">
            <USelect v-model="txMode" :items="txModeItems" value-key="value" class="w-full" />
          </UFormField>
          <UFormField label="Row kind">
            <USelect v-model="rowKind" :items="rowKindItems" value-key="value" class="w-full" />
          </UFormField>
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
            <UFormField label="Duplex" required>
              <USelect
                :model-value="mappedSelectValue(columnMap.duplex)"
                :items="headerItems"
                value-key="value"
                class="w-full"
                @update:model-value="setMapped('duplex', String($event ?? NONE))"
              />
            </UFormField>
            <UFormField label="Offset" required>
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
          <UFormField label="Name">
            <USelect
              :model-value="mappedSelectValue(columnMap.name)"
              :items="headerItems"
              value-key="value"
              class="w-full"
              @update:model-value="setMapped('name', String($event ?? NONE))"
            />
          </UFormField>
          <UFormField label="Callsign">
            <USelect
              :model-value="mappedSelectValue(columnMap.callsign)"
              :items="headerItems"
              value-key="value"
              class="w-full"
              @update:model-value="setMapped('callsign', String($event ?? NONE))"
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
          <UFormField label="TX tone">
            <USelect
              :model-value="mappedSelectValue(columnMap.txTone)"
              :items="headerItems"
              value-key="value"
              class="w-full"
              @update:model-value="setMapped('txTone', String($event ?? NONE))"
            />
          </UFormField>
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
          <UFormField label="RX tone">
            <USelect
              :model-value="mappedSelectValue(columnMap.rxTone)"
              :items="headerItems"
              value-key="value"
              class="w-full"
              @update:model-value="setMapped('rxTone', String($event ?? NONE))"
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
          <UFormField label="Maidenhead grid">
            <USelect
              :model-value="mappedSelectValue(columnMap.grid)"
              :items="headerItems"
              value-key="value"
              class="w-full"
              @update:model-value="setMapped('grid', String($event ?? NONE))"
            />
          </UFormField>
          <UFormField label="Use">
            <USelect
              :model-value="mappedSelectValue(columnMap.use)"
              :items="headerItems"
              value-key="value"
              class="w-full"
              @update:model-value="setMapped('use', String($event ?? NONE))"
            />
          </UFormField>
          <UFormField label="On-air">
            <USelect
              :model-value="mappedSelectValue(columnMap.onAir)"
              :items="headerItems"
              value-key="value"
              class="w-full"
              @update:model-value="setMapped('onAir', String($event ?? NONE))"
            />
          </UFormField>
        </div>
        <p v-if="mappingError" class="text-sm text-error">{{ mappingError }}</p>
        <section v-if="sampleRows.length > 0" class="space-y-2">
          <p class="text-xs font-medium text-muted">Sample rows</p>
          <div class="max-h-48 overflow-auto rounded-md border border-default">
            <table class="min-w-full text-left text-xs">
              <thead class="sticky top-0 bg-elevated text-muted">
                <tr>
                  <th v-for="header in headers" :key="header" class="px-2 py-1 font-medium">{{ header }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="(row, rowIndex) in sampleRows" :key="rowIndex">
                  <td v-for="(header, columnIndex) in headers" :key="`${rowIndex}-${header}`" class="border-t border-default px-2 py-1">
                    {{ row[columnIndex] ?? '' }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </template>
    <template #footer="{ close }">
      <UButton color="neutral" variant="outline" label="Cancel" @click="close" />
      <UButton color="primary" label="Continue" :disabled="!canContinue" @click="confirm" />
    </template>
  </UModal>
</template>
