<script setup lang="ts">
import type { SwrChartSeries } from '~/components/SwrChart.vue';
import {
  parseSwrFrequencyMHz,
  parseSwrValue,
  sortSwrReadings,
  swrDateFieldError,
  swrDuplicateFrequencyError,
  swrFrequencyFieldError,
  swrValueFieldError,
  type SwrReading,
  type SwrSweep,
} from '~/utils/antenna-swr';
import { formatFrequencyMHz } from '~/utils/channel-edit';

const props = defineProps<{
  open: boolean;
  antennaId?: string;
  /** Shown in the slideover header when set. */
  antennaLabel?: string;
}>();

const emit = defineEmits<{
  'update:open': [open: boolean];
}>();

const { listSweeps, createSweep, saveSweep, deleteSweep, todayIsoDate } = useAntennaSwr();

const sweeps = computed(() => (props.antennaId ? listSweeps(props.antennaId) : []));
const selectedId = ref<string | undefined>();
const overlayIds = ref<string[]>([]);
const deleteConfirmOpen = ref(false);
const pendingDeleteId = ref<string | undefined>();

const editingNew = ref(false);
const editDate = ref('');
const editNote = ref('');
const editDateError = ref<string | undefined>();
const freqTexts = ref<string[]>([]);
const swrTexts = ref<string[]>([]);
const rowErrors = ref<Array<{ freq?: string; swr?: string }>>([]);

const OVERLAY_COLORS = ['#0ea5e9', '#22c55e', '#eab308', '#a855f7', '#f97316', '#14b8a6'];
const PRIMARY_COLOR = '#2563eb';

const title = computed(() => 'SWR log');
const description = computed(() => props.antennaLabel?.trim() || props.antennaId || 'Antenna');

watch(
  () => [props.open, props.antennaId] as const,
  () => {
    if (!props.open) {
      return;
    }

    selectedId.value = sweeps.value[0]?.id;
    overlayIds.value = [];
    editingNew.value = false;
    loadEditor(selectedId.value);
  },
);

watch(sweeps, () => {
  if (!props.open || editingNew.value) {
    return;
  }

  if (selectedId.value && !sweeps.value.some((sweep) => sweep.id === selectedId.value)) {
    selectedId.value = sweeps.value[0]?.id;
    loadEditor(selectedId.value);
  }
});

const selectedSweep = computed(() => sweeps.value.find((sweep) => sweep.id === selectedId.value));

const chartSeries = computed((): SwrChartSeries[] => {
  const series: SwrChartSeries[] = [];
  const primary = selectedSweep.value;

  if (primary && primary.readings.length > 0) {
    series.push({
      id: primary.id,
      label: sweepLabel(primary),
      color: PRIMARY_COLOR,
      readings: primary.readings,
      primary: true,
    });
  }

  for (const id of overlayIds.value) {
    const sweep = sweeps.value.find((entry) => entry.id === id);

    if (!sweep || sweep.id === primary?.id || sweep.readings.length === 0) {
      continue;
    }

    series.push({
      id: sweep.id,
      label: sweepLabel(sweep),
      color: OVERLAY_COLORS[series.length % OVERLAY_COLORS.length]!,
      readings: sweep.readings,
    });
  }

  return series;
});

const overlayChoices = computed(() =>
  sweeps.value.filter((sweep) => sweep.id !== selectedId.value),
);

function sweepLabel(sweep: SwrSweep): string {
  const note = sweep.note?.trim();
  return note ? `${sweep.date} — ${note}` : sweep.date;
}

function close(): void {
  emit('update:open', false);
}

function selectSweep(id: string): void {
  selectedId.value = id;
  editingNew.value = false;
  loadEditor(id);
}

function startAddSweep(): void {
  editingNew.value = true;
  selectedId.value = undefined;
  editDate.value = todayIsoDate();
  editNote.value = '';
  editDateError.value = undefined;
  freqTexts.value = [''];
  swrTexts.value = [''];
  rowErrors.value = [{}];
}

function loadEditor(id: string | undefined): void {
  const sweep = sweeps.value.find((entry) => entry.id === id);

  if (!sweep) {
    editDate.value = todayIsoDate();
    editNote.value = '';
    freqTexts.value = [];
    swrTexts.value = [];
    rowErrors.value = [];
    return;
  }

  editDate.value = sweep.date;
  editNote.value = sweep.note ?? '';
  editDateError.value = undefined;
  freqTexts.value = sweep.readings.map((reading) => formatFrequencyMHz(reading.freqMHz * 1_000_000));
  swrTexts.value = sweep.readings.map((reading) => String(reading.swr));
  rowErrors.value = sweep.readings.map(() => ({}));
}

function addReadingRow(): void {
  freqTexts.value.push('');
  swrTexts.value.push('');
  rowErrors.value.push({});
}

function removeReadingRow(index: number): void {
  freqTexts.value.splice(index, 1);
  swrTexts.value.splice(index, 1);
  rowErrors.value.splice(index, 1);
}

function validateEditor(): boolean {
  editDateError.value = swrDateFieldError(editDate.value);
  let valid = editDateError.value === undefined;
  const parsed: SwrReading[] = [];
  const nextRowErrors: Array<{ freq?: string; swr?: string }> = [];

  for (let index = 0; index < freqTexts.value.length; index += 1) {
    const freqText = freqTexts.value[index] ?? '';
    const swrText = swrTexts.value[index] ?? '';
    const freqError = swrFrequencyFieldError(freqText);
    const swrError = swrValueFieldError(swrText);
    const row: { freq?: string; swr?: string } = {};

    if (freqError) {
      row.freq = freqError;
      valid = false;
    }

    if (swrError) {
      row.swr = swrError;
      valid = false;
    }

    if (!freqError && !swrError) {
      const freqMHz = parseSwrFrequencyMHz(freqText);
      const swr = parseSwrValue(swrText);

      if (freqMHz === undefined || swr === undefined) {
        valid = false;
      } else {
        const duplicate = swrDuplicateFrequencyError(freqMHz, parsed);

        if (duplicate) {
          row.freq = duplicate;
          valid = false;
        } else {
          parsed.push({ freqMHz, swr });
        }
      }
    }

    nextRowErrors.push(row);
  }

  rowErrors.value = nextRowErrors;
  return valid;
}

function persistEditor(): void {
  if (!props.antennaId || !validateEditor()) {
    return;
  }

  const readings = sortSwrReadings(
    freqTexts.value
      .map((freqText, index) => {
        const freqMHz = parseSwrFrequencyMHz(freqText);
        const swr = parseSwrValue(swrTexts.value[index] ?? '');

        if (freqMHz === undefined || swr === undefined) {
          return undefined;
        }

        return { freqMHz, swr };
      })
      .filter((reading): reading is SwrReading => reading !== undefined),
  );

  const note = editNote.value.trim();
  const payload = {
    date: editDate.value.trim(),
    note: note.length > 0 ? note : undefined,
    readings,
  };

  if (editingNew.value) {
    const created = createSweep(props.antennaId, payload);
    editingNew.value = false;
    selectedId.value = created.id;
    loadEditor(created.id);
    return;
  }

  if (selectedId.value) {
    saveSweep(selectedId.value, payload);
    loadEditor(selectedId.value);
  }
}

function requestDeleteSweep(id: string): void {
  pendingDeleteId.value = id;
  deleteConfirmOpen.value = true;
}

function confirmDeleteSweep(): void {
  const id = pendingDeleteId.value;

  if (id) {
    deleteSweep(id);
    overlayIds.value = overlayIds.value.filter((entry) => entry !== id);

    if (selectedId.value === id) {
      selectedId.value = sweeps.value[0]?.id;
      loadEditor(selectedId.value);
    }
  }

  pendingDeleteId.value = undefined;
  deleteConfirmOpen.value = false;
}

function cancelDeleteSweep(): void {
  pendingDeleteId.value = undefined;
  deleteConfirmOpen.value = false;
}

function toggleOverlay(id: string, checked: boolean): void {
  if (checked) {
    if (!overlayIds.value.includes(id)) {
      overlayIds.value = [...overlayIds.value, id];
    }
    return;
  }

  overlayIds.value = overlayIds.value.filter((entry) => entry !== id);
}
</script>

<template>
  <USlideover
    :open="open"
    :title="title"
    :description="description"
    :ui="{ content: 'max-w-3xl' }"
    @update:open="emit('update:open', $event)"
  >
    <template #body>
      <div class="flex flex-col gap-5">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <p class="text-sm font-medium text-highlighted">Sweeps</p>
          <UButton size="xs" color="primary" icon="i-lucide-plus" label="Add sweep" @click="startAddSweep" />
        </div>

        <ul v-if="sweeps.length > 0" class="divide-y divide-default overflow-hidden rounded-lg ring-1 ring-default">
          <li
            v-for="sweep in sweeps"
            :key="sweep.id"
            class="flex items-center gap-2 px-3 py-2"
            :class="sweep.id === selectedId && !editingNew ? 'bg-muted/50' : ''"
          >
            <button
              type="button"
              class="min-w-0 flex-1 text-left text-sm"
              @click="selectSweep(sweep.id)"
            >
              <span class="font-medium text-highlighted">{{ sweep.date }}</span>
              <span v-if="sweep.note" class="text-muted"> — {{ sweep.note }}</span>
              <span class="text-xs text-muted"> · {{ sweep.readings.length }} reading{{ sweep.readings.length === 1 ? '' : 's' }}</span>
            </button>
            <UButton
              size="xs"
              color="neutral"
              variant="ghost"
              icon="i-lucide-trash-2"
              aria-label="Delete sweep"
              @click="requestDeleteSweep(sweep.id)"
            />
          </li>
        </ul>
        <p v-else class="text-xs text-muted">No sweeps yet. Add one to record SWR readings.</p>

        <div v-if="editingNew || selectedSweep" class="flex flex-col gap-4 rounded-lg border border-default p-4">
          <p class="text-sm font-medium text-highlighted">{{ editingNew ? 'New sweep' : 'Edit sweep' }}</p>

          <div class="grid gap-3 sm:grid-cols-2">
            <UFormField label="Date" :error="editDateError" required>
              <UInput v-model="editDate" type="date" class="w-full tabular-nums" />
            </UFormField>
            <UFormField label="Note">
              <UInput v-model="editNote" class="w-full" placeholder="After trimming 2 cm" />
            </UFormField>
          </div>

          <div class="flex flex-col gap-2">
            <div class="flex items-center justify-between gap-2">
              <p class="text-sm font-medium text-highlighted">Readings</p>
              <UButton size="xs" color="neutral" variant="ghost" icon="i-lucide-plus" label="Add row" @click="addReadingRow" />
            </div>

            <div class="overflow-x-auto">
              <table class="min-w-full text-sm">
                <thead>
                  <tr class="text-left text-xs text-muted">
                    <th class="pb-2 pr-3 font-medium">Frequency (MHz)</th>
                    <th class="pb-2 pr-3 font-medium">SWR</th>
                    <th class="pb-2 font-medium"><span class="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="(_, index) in freqTexts" :key="index">
                    <td class="pb-2 pr-3 align-top">
                      <UInput
                        v-model="freqTexts[index]!"
                        inputmode="decimal"
                        class="w-full min-w-28 tabular-nums"
                        placeholder="146.520"
                      />
                      <p v-if="rowErrors[index]?.freq" class="mt-1 text-xs text-error">{{ rowErrors[index]?.freq }}</p>
                    </td>
                    <td class="pb-2 pr-3 align-top">
                      <UInput
                        v-model="swrTexts[index]!"
                        inputmode="decimal"
                        class="w-full min-w-20 tabular-nums"
                        placeholder="1.5"
                      />
                      <p v-if="rowErrors[index]?.swr" class="mt-1 text-xs text-error">{{ rowErrors[index]?.swr }}</p>
                    </td>
                    <td class="pb-2 align-top">
                      <UButton
                        size="xs"
                        color="neutral"
                        variant="ghost"
                        icon="i-lucide-trash-2"
                        aria-label="Remove row"
                        @click="removeReadingRow(index)"
                      />
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p v-if="freqTexts.length === 0" class="text-xs text-muted">Add at least one frequency and SWR reading.</p>
          </div>

          <div class="flex justify-end gap-2">
            <UButton
              v-if="editingNew"
              color="neutral"
              variant="ghost"
              label="Cancel"
              @click="editingNew = false; loadEditor(selectedId)"
            />
            <UButton color="primary" label="Save sweep" @click="persistEditor" />
          </div>
        </div>

        <div v-if="chartSeries.length > 0" class="flex flex-col gap-3">
          <SwrChart :series="chartSeries" />

          <ul class="flex flex-wrap gap-3 text-xs text-muted">
            <li v-for="entry in chartSeries" :key="entry.id" class="flex items-center gap-1.5">
              <span class="inline-block size-2.5 rounded-full" :style="{ backgroundColor: entry.color }" />
              {{ entry.label }}
            </li>
          </ul>

          <div v-if="overlayChoices.length > 0" class="flex flex-col gap-2">
            <p class="text-xs font-medium text-highlighted">Overlay other sweeps</p>
            <label
              v-for="sweep in overlayChoices"
              :key="sweep.id"
              class="flex items-center gap-2 text-sm text-muted"
            >
              <UCheckbox
                :model-value="overlayIds.includes(sweep.id)"
                @update:model-value="toggleOverlay(sweep.id, $event === true)"
              />
              {{ sweepLabel(sweep) }}
            </label>
          </div>
        </div>
      </div>
    </template>

    <template #footer>
      <div class="flex w-full justify-end">
        <UButton color="neutral" variant="outline" label="Close" @click="close" />
      </div>
    </template>
  </USlideover>

  <UModal v-model:open="deleteConfirmOpen" :ui="{ content: 'sm:max-w-md' }">
    <template #content>
      <div class="flex flex-col gap-4 p-5">
        <div>
          <h2 class="text-lg font-semibold text-highlighted">Delete sweep?</h2>
          <p class="mt-2 text-sm text-muted">This sweep and its readings will be removed.</p>
        </div>
        <div class="flex justify-end gap-2">
          <UButton label="Cancel" color="neutral" variant="ghost" @click="cancelDeleteSweep" />
          <UButton label="Delete" color="error" @click="confirmDeleteSweep" />
        </div>
      </div>
    </template>
  </UModal>
</template>
