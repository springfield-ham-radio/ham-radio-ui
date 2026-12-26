<script setup lang="ts">
import { invoke } from '@tauri-apps/api/core';
import { useCallsignNames } from '~/composables/useCallsignNames';
import { isTauriRuntime } from '~/utils/radio-memory-file-io';

const { settings, hamqthUnauthorized, updateSettings, clearCache, cacheCount, bumpSettings } = useCallsignNames();

const cacheSize = ref(0);
const keyInput = ref('');
const keySaved = ref(false);
const keyAvailable = ref(true);
const hamqthTestLine = ref<string | undefined>();
const hamqthTesting = ref(false);
const clearOpen = ref(false);
const clearing = ref(false);

async function refreshKeyStatus(): Promise<void> {
  if (!isTauriRuntime()) {
    keySaved.value = false;
    keyAvailable.value = false;
    return;
  }

  try {
    const status = await invoke<{ saved: boolean; available: boolean }>('hamqth_key_status');
    keySaved.value = status.saved;
    keyAvailable.value = status.available;
  } catch {
    keySaved.value = false;
    keyAvailable.value = false;
  }
}

async function refreshCacheCount(): Promise<void> {
  cacheSize.value = await cacheCount();
}

onMounted(() => {
  void refreshKeyStatus();
  void refreshCacheCount();
});

async function saveHamqthKey(): Promise<void> {
  const trimmed = keyInput.value.trim();

  if (!trimmed) {
    return;
  }

  try {
    await invoke('hamqth_key_set', { key: trimmed });
    keyInput.value = '';
    hamqthUnauthorized.value = false;
    await refreshKeyStatus();
    hamqthTestLine.value = undefined;
  } catch (error) {
    hamqthTestLine.value = error instanceof Error ? error.message : String(error);
  }
}

async function removeHamqthKey(): Promise<void> {
  try {
    await invoke('hamqth_key_delete');
    keyInput.value = '';
    await refreshKeyStatus();
    hamqthTestLine.value = undefined;
  } catch (error) {
    hamqthTestLine.value = error instanceof Error ? error.message : String(error);
  }
}

async function testHamqth(): Promise<void> {
  if (!isTauriRuntime()) {
    hamqthTestLine.value = "Couldn't reach HamQTH";
    return;
  }

  hamqthTesting.value = true;
  hamqthTestLine.value = undefined;

  try {
    const result = await invoke<{ status: string }>('hamqth_test');

    if (result.status === 'found') {
      hamqthTestLine.value = 'Connected';
    } else if (result.status === 'unauthorized') {
      hamqthTestLine.value = 'Key rejected';
      hamqthUnauthorized.value = true;
    } else {
      hamqthTestLine.value = "Couldn't reach HamQTH";
    }
  } catch {
    hamqthTestLine.value = "Couldn't reach HamQTH";
  } finally {
    hamqthTesting.value = false;
  }
}

async function confirmClearCache(): Promise<void> {
  clearing.value = true;

  try {
    await clearCache();
    bumpSettings();
    await refreshCacheCount();
    clearOpen.value = false;
  } finally {
    clearing.value = false;
  }
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <div class="overflow-hidden rounded-xl bg-default shadow-sm ring-1 ring-default">
      <div class="flex flex-col gap-4 px-4 py-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="min-w-0">
            <p class="text-sm font-medium text-highlighted">Show operator names next to callsigns</p>
            <p class="text-xs text-muted">
              Adds the license holder's name beside callsigns in APRS stations, messages, maps, and the log.
            </p>
          </div>
          <USwitch
            :model-value="settings.enabled"
            aria-label="Show operator names next to callsigns"
            @update:model-value="updateSettings({ enabled: $event })"
          />
        </div>

        <div class="flex flex-wrap items-center justify-between gap-3 pl-4">
          <div class="min-w-0">
            <p class="text-sm font-medium text-highlighted">Show names on map labels</p>
            <p class="text-xs text-muted">
              Off by default. Adds a first name to APRS pin labels, such as K5BRY · Bryan, on the radio APRS map and the Map page.
            </p>
          </div>
          <USwitch
            :model-value="settings.mapLabels"
            :disabled="!settings.enabled"
            aria-label="Show names on map labels"
            @update:model-value="updateSettings({ mapLabels: $event })"
          />
        </div>
      </div>
    </div>

    <div class="overflow-hidden rounded-xl bg-default shadow-sm ring-1 ring-default">
      <div class="flex flex-col gap-4 px-4 py-4">
        <p class="text-sm font-medium text-highlighted">Lookup sources</p>

        <div>
          <p class="text-sm font-medium text-highlighted">Callook.info</p>
          <p class="text-xs text-muted">US licenses · free · no account needed</p>
        </div>

        <div class="flex flex-col gap-3 border-t border-default pt-4">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div class="min-w-0">
              <p class="text-sm font-medium text-highlighted">Use HamQTH for non-US callsigns</p>
              <p class="text-xs text-muted">Data provided by HamQTH.com</p>
            </div>
            <USwitch
              :model-value="settings.hamqth"
              :disabled="!settings.enabled"
              aria-label="Use HamQTH for non-US callsigns"
              @update:model-value="updateSettings({ hamqth: $event })"
            />
          </div>

          <p v-if="hamqthUnauthorized" class="text-xs text-error">HamQTH key was rejected</p>

          <UFormField label="API key" class="max-w-md">
            <div class="flex flex-wrap items-center gap-2">
              <UInput v-model="keyInput" type="password" autocomplete="off" class="min-w-[12rem] flex-1" placeholder="hqk_…" />
              <UButton label="Save" :disabled="!keyInput.trim()" @click="saveHamqthKey" />
              <UButton label="Remove key" color="neutral" variant="soft" :disabled="!keySaved" @click="removeHamqthKey" />
            </div>
          </UFormField>

          <p class="text-xs text-muted">
            <template v-if="!keyAvailable">Keychain is not available in this environment.</template>
            <template v-else-if="keySaved">API key saved in this computer's keychain.</template>
            <template v-else>No API key saved.</template>
          </p>

          <div class="flex flex-wrap items-center gap-2">
            <UButton label="Test connection" size="sm" color="neutral" variant="outline" :loading="hamqthTesting" @click="testHamqth" />
            <span v-if="hamqthTestLine" class="text-xs text-muted">{{ hamqthTestLine }}</span>
          </div>
        </div>
      </div>
    </div>

    <div class="overflow-hidden rounded-xl bg-default shadow-sm ring-1 ring-default">
      <div class="flex flex-col gap-3 px-4 py-4">
        <p class="text-sm font-medium text-highlighted">Lookup cache</p>
        <p class="text-sm text-muted">{{ cacheSize.toLocaleString('en-US') }} callsigns cached</p>
        <UButton color="neutral" variant="soft" icon="i-lucide-trash-2" @click="clearOpen = true">Clear cache</UButton>
      </div>
    </div>

    <p class="text-xs text-muted">
      Looking up a callsign sends that callsign to Callook.info or HamQTH. Nothing else is sent. Turn off "Show operator names" to stop lookups.
    </p>

    <UModal v-model:open="clearOpen" title="Clear callsign cache?" :ui="{ content: 'sm:max-w-md' }">
      <template #body>
        <p class="text-sm text-muted">Remove every cached operator name from this computer?</p>
      </template>
      <template #footer>
        <UButton variant="ghost" @click="clearOpen = false">Cancel</UButton>
        <UButton color="error" :loading="clearing" @click="confirmClearCache">Clear cache</UButton>
      </template>
    </UModal>
  </div>
</template>