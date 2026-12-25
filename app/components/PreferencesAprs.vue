<script setup lang="ts">
import {
  applyAprsStationSettingsChange,
  clearSavedAprsStations,
  countAprsStationsBeforeCutoff,
  countSavedAprsStations,
  cutoffMsForSettings,
} from '~/utils/aprs-station-persist';
import { subscribeAprsSavedStationCount } from '~/utils/aprs-shared-stations';
import {
  normalizeAprsStationExpireDays,
  readAprsStationSettings,
  writeAprsStationSettings,
  type AprsStationSettings,
} from '~/utils/aprs-station-settings';
import { expireDayLabel } from '~/utils/aprs-station-ui';

const toast = useToast();
const settingsRevision = useState('aprs-station-settings-revision', () => 0);

const saved = readAprsStationSettings(localStorage);
const expireEnabled = ref(saved.expireEnabled);
const expireDaysInput = ref(String(saved.expireDays));
const daysError = ref<string | undefined>();
const savedCount = ref(0);
const lowerDaysOpen = ref(false);
const clearOpen = ref(false);
const pendingDays = ref(saved.expireDays);
const pendingRemoved = ref(0);
const clearing = ref(false);

const parsedDays = computed(() => normalizeAprsStationExpireDays(expireDaysInput.value.trim()));

async function refreshSavedCount(): Promise<void> {
  savedCount.value = await countSavedAprsStations();
}

onMounted(() => {
  void refreshSavedCount();
  const unsubscribe = subscribeAprsSavedStationCount(() => {
    void refreshSavedCount();
  });
  onUnmounted(unsubscribe);
});

function rejectDaysInput(): void {
  daysError.value = 'Enter a whole number from 1 to 365.';
  expireDaysInput.value = String(readAprsStationSettings(localStorage).expireDays);
}

async function commitSettings(next: AprsStationSettings): Promise<void> {
  writeAprsStationSettings(localStorage, next);
  settingsRevision.value += 1;
  await applyAprsStationSettingsChange(next);
  await refreshSavedCount();
}

async function onExpireEnabledChange(enabled: boolean): Promise<void> {
  expireEnabled.value = enabled;
  const days = normalizeAprsStationExpireDays(expireDaysInput.value.trim()) ?? readAprsStationSettings(localStorage).expireDays;
  await commitSettings({ expireEnabled: enabled, expireDays: days });
}

async function saveExpireDays(): Promise<void> {
  const days = normalizeAprsStationExpireDays(expireDaysInput.value.trim());

  if (days === undefined) {
    rejectDaysInput();
    return;
  }

  daysError.value = undefined;
  const current = readAprsStationSettings(localStorage);

  if (expireEnabled.value && days < current.expireDays) {
    const removed = countAprsStationsBeforeCutoff(cutoffMsForSettings({ expireEnabled: true, expireDays: days }));

    if (removed > 0) {
      pendingDays.value = days;
      pendingRemoved.value = removed;
      lowerDaysOpen.value = true;
      return;
    }
  }

  await commitSettings({ expireEnabled: expireEnabled.value, expireDays: days });
}

async function confirmLowerDays(): Promise<void> {
  lowerDaysOpen.value = false;
  expireDaysInput.value = String(pendingDays.value);
  await commitSettings({ expireEnabled: true, expireDays: pendingDays.value });
}

function cancelLowerDays(): void {
  lowerDaysOpen.value = false;
  expireDaysInput.value = String(readAprsStationSettings(localStorage).expireDays);
}

async function confirmClearSaved(): Promise<void> {
  clearOpen.value = false;
  clearing.value = true;

  try {
    await clearSavedAprsStations();
    await refreshSavedCount();
    toast.add({ title: 'Saved APRS stations cleared', color: 'success', icon: 'i-lucide-check' });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : 'Could not clear saved stations';
    toast.add({ title: 'Clear failed', description: message, color: 'error', icon: 'i-lucide-circle-alert' });
  } finally {
    clearing.value = false;
  }
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <div class="overflow-hidden rounded-xl bg-default shadow-sm ring-1 ring-default">
      <div class="px-4 py-4 text-sm text-muted">
        HamBench saves heard APRS stations and object/item entries on this computer so they survive restarts. Message text is not saved.
      </div>
    </div>

    <div class="overflow-hidden rounded-xl bg-default shadow-sm ring-1 ring-default">
      <div class="flex flex-col gap-4 px-4 py-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="min-w-0">
            <p class="text-sm font-medium text-highlighted">Delete saved stations not heard for</p>
            <p class="text-xs text-muted">When off, the day count is kept for when you turn expiry back on. The two-thousand station cap still applies.</p>
          </div>
          <USwitch
            :model-value="expireEnabled"
            aria-label="Delete saved stations not heard for"
            @update:model-value="onExpireEnabledChange"
          />
        </div>

        <UFormField label="Days" :error="daysError" class="max-w-xs">
          <UInput
            v-model="expireDaysInput"
            inputmode="numeric"
            :disabled="!expireEnabled"
            @blur="saveExpireDays"
            @keydown.enter.prevent="saveExpireDays"
          />
        </UFormField>

        <p class="text-sm text-muted">{{ savedCount.toLocaleString('en-US') }} saved stations and objects</p>

        <UButton color="error" variant="soft" icon="i-lucide-trash-2" :loading="clearing" @click="clearOpen = true">
          Clear saved stations and objects
        </UButton>
      </div>
    </div>

    <UModal v-model:open="lowerDaysOpen" title="Delete older stations?" :ui="{ content: 'sm:max-w-md' }">
      <template #body>
        <p class="text-sm text-muted">
          {{ pendingRemoved }} stations will be removed because they were not heard within the new {{ expireDayLabel(pendingDays) }} limit.
        </p>
      </template>
      <template #footer>
        <UButton variant="ghost" @click="cancelLowerDays">Cancel</UButton>
        <UButton color="error" @click="confirmLowerDays">Remove stations</UButton>
      </template>
    </UModal>

    <UModal v-model:open="clearOpen" title="Clear saved stations?" :ui="{ content: 'sm:max-w-md' }">
      <template #body>
        <p class="text-sm text-muted">
          Remove every saved APRS station and object from this computer? They will not return after restart.
        </p>
      </template>
      <template #footer>
        <UButton variant="ghost" @click="clearOpen = false">Cancel</UButton>
        <UButton color="error" :loading="clearing" @click="confirmClearSaved">Clear saved stations</UButton>
      </template>
    </UModal>
  </div>
</template>
