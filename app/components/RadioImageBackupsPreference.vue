<script setup lang="ts">
import {
  backupKindLabel,
  backupTimestampInstant,
  defaultRadioImageBackupSettings,
  parseBackupFileName,
  parseRadioImageBackupSettings,
  readRadioImageBackupSettings,
  serializeRadioImageBackupSettings,
  sortBackupsNewestFirst,
  writeRadioImageBackupSettings,
  type RadioImageBackupListing,
  type RadioImageBackupSettings,
} from '~/utils/radio-image-backup';
import { readWriteVerifyEnabled, writeWriteVerifyEnabled } from '~/utils/radio-write-verify';
import { IMPORT_EXPORT_IDS } from '~/importExport/ids';
import { useImportExportRunner } from '~/importExport/runner';
import { listRadioImageBackups, showRadioImageBackups } from '~/utils/radio-image-backup-io';
import { isTauriRuntime } from '~/utils/radio-memory-file-io';
import { landingDevFixture } from '~/utils/landing-dev-fixture';
import { landingFixtureEnabled } from '~/utils/landing-fixture-guard';
import { useLandingReady } from '~/composables/useLandingReady';

const route = useRoute();
const landingFixture = computed(() => landingFixtureEnabled(import.meta.dev, route.query.fixture));

const router = useRouter();
const toast = useToast();
const { entry, run } = useImportExportRunner();
const restoreRadioImage = entry(IMPORT_EXPORT_IDS.restoreRadioImage);

const desktop = isTauriRuntime();
const settings = ref<RadioImageBackupSettings>(readRadioImageBackupSettings());
const writeVerifyEnabled = ref(readWriteVerifyEnabled());
const backups = ref<RadioImageBackupListing[]>([]);
const listError = ref('');
const loading = ref(false);
const restoring = ref<string>();
const openingFolder = ref(false);

const rows = computed(() =>
  sortBackupsNewestFirst(backups.value).map((backup) => {
    const parsed = parseBackupFileName(backup.fileName);

    const stamp = parsed ? backupTimestampInstant(parsed.timestamp) : undefined;

    return {
      fileName: backup.fileName,
      title: parsed ? `${parsed.manufacturer} ${parsed.model}` : backup.fileName,
      at: stamp?.at,
      suffix: stamp?.duplicate ? ` (${stamp.duplicate})` : '',
      kind: parsed ? backupKindLabel(parsed.kind) : undefined,
    };
  }),
);

function persist(next: RadioImageBackupSettings): void {
  if (landingFixture.value) {
    settings.value = next;
    return;
  }

  const stored = parseRadioImageBackupSettings(serializeRadioImageBackupSettings(next));
  settings.value = stored;
  writeRadioImageBackupSettings(stored);
}

function setEnabled(enabled: boolean): void {
  persist({ ...settings.value, enabled });
}

function setWriteVerifyEnabled(enabled: boolean): void {
  if (landingFixture.value) {
    writeVerifyEnabled.value = enabled;
    return;
  }

  writeVerifyEnabled.value = enabled;
  writeWriteVerifyEnabled(enabled);
}

function setMaxAgeDays(value: string | number | undefined): void {
  persist({ ...settings.value, maxAgeDays: retentionInput(value, settings.value.maxAgeDays) });
}

function setMaxCount(value: string | number | undefined): void {
  persist({ ...settings.value, maxCount: retentionInput(value, settings.value.maxCount) });
}

function retentionInput(value: string | number | undefined, current: number): number {
  if (value === '' || value === undefined) {
    return current;
  }

  const parsed = typeof value === 'number' ? value : Number(value);

  if (!Number.isFinite(parsed)) {
    return current;
  }

  return Math.trunc(parsed);
}

async function refreshBackups(): Promise<void> {
  if (landingFixture.value) {
    backups.value = landingDevFixture().backupListings;
    loading.value = false;
    listError.value = '';
    return;
  }

  if (!desktop) {
    backups.value = [];
    return;
  }

  loading.value = true;
  listError.value = '';

  try {
    backups.value = await listRadioImageBackups();
  } catch (cause) {
    listError.value = cause instanceof Error ? cause.message : 'Could not list radio image backups';
    backups.value = [];
  } finally {
    loading.value = false;
  }
}

async function openFolder(): Promise<void> {
  openingFolder.value = true;

  try {
    await showRadioImageBackups();
  } catch (cause) {
    toast.add({
      title: 'Could not open backups',
      description: cause instanceof Error ? cause.message : 'Failed to open the backup folder',
      color: 'error',
      icon: 'i-lucide-circle-alert',
    });
  } finally {
    openingFolder.value = false;
  }
}

async function restore(fileName: string): Promise<void> {
  if (landingFixture.value) {
    return;
  }

  restoring.value = fileName;

  try {
    const restored = await run(restoreRadioImage.id, { file: { name: fileName } });

    if ((restored.count ?? 0) > 0) {
      await router.push('/');
    }
  } finally {
    restoring.value = undefined;
  }
}

useLandingReady(
  () => 'backups',
  () =>
    landingFixture.value &&
    rows.value.length >= 3 &&
    rows.value.every((row) => row.detail.includes('Read from radio')),
);

onMounted(() => {
  void refreshBackups();
});

const defaults = defaultRadioImageBackupSettings();
</script>

<template>
  <div class="flex flex-col gap-4">
    <div class="overflow-hidden rounded-xl bg-default shadow-sm ring-1 ring-default">
      <div class="flex items-center justify-between gap-4 px-4 py-3">
        <div class="min-w-0">
          <p class="text-sm font-medium text-highlighted">Automatically back up radio images</p>
          <p class="text-xs text-muted">
            Save a timestamped copy after every successful read, and of the image already on the radio before every write.
          </p>
        </div>
        <USwitch
          :model-value="settings.enabled"
          aria-label="Automatically back up radio images"
          @update:model-value="setEnabled"
        />
      </div>
      <div class="border-t border-default" />
      <div class="flex items-center justify-between gap-4 px-4 py-3">
        <div class="min-w-0">
          <p class="text-sm font-medium text-highlighted">Verify writes (read back each block)</p>
          <p class="text-xs text-muted">
            When on, the driver reads back each block after writing. Turn off for faster writes on slow links.
          </p>
        </div>
        <USwitch
          :model-value="writeVerifyEnabled"
          aria-label="Verify writes (read back each block)"
          @update:model-value="setWriteVerifyEnabled"
        />
      </div>
    </div>

    <div class="overflow-hidden rounded-xl bg-default shadow-sm ring-1 ring-default">
      <div class="flex flex-col gap-4 px-4 py-4">
        <div class="min-w-0">
          <p class="text-sm font-medium text-highlighted">Retention</p>
          <p class="text-xs text-muted">
            Old backups are removed after the next read or write. Use 0 for no limit. Defaults are
            {{ defaults.maxAgeDays }} days and {{ defaults.maxCount }} files.
          </p>
        </div>
        <div class="grid gap-4 sm:grid-cols-2">
          <UFormField label="Keep for days" description="Delete backups older than this.">
            <UInput
              :model-value="String(settings.maxAgeDays)"
              type="number"
              min="0"
              :disabled="!settings.enabled"
              @update:model-value="setMaxAgeDays"
            />
          </UFormField>
          <UFormField label="Maximum files" description="Keep at most this many backups.">
            <UInput
              :model-value="String(settings.maxCount)"
              type="number"
              min="0"
              :disabled="!settings.enabled"
              @update:model-value="setMaxCount"
            />
          </UFormField>
        </div>
      </div>
    </div>

    <div class="overflow-hidden rounded-xl bg-default shadow-sm ring-1 ring-default">
      <div class="flex flex-col gap-3 px-4 py-4">
        <div class="flex items-start justify-between gap-4">
          <div class="min-w-0">
            <p class="text-sm font-medium text-highlighted">Saved backups</p>
            <p class="text-xs text-muted">
              Restore loads an image into the open radio. Write it to the radio to put that image back.
              File → Show Backups opens this folder.
            </p>
          </div>
          <UButton
            label="Show folder"
            color="neutral"
            variant="outline"
            icon="i-lucide-folder-open"
            :loading="openingFolder"
            :disabled="!desktop || landingFixture"
            @click="openFolder"
          />
        </div>

        <p v-if="!desktop && !landingFixture" class="text-sm text-muted">
          Backup files are stored in the HamBench desktop app. The switch above still applies the next time you use it.
        </p>
        <p v-else-if="listError" class="text-sm text-error">{{ listError }}</p>
        <p v-else-if="loading" class="text-sm text-muted">Loading backups…</p>
        <p v-else-if="rows.length === 0" class="text-sm text-muted">
          No backups yet. With automatic backups on, one is saved after each read and before each write.
        </p>
        <ul v-else class="flex flex-col divide-y divide-default">
          <li v-for="row in rows" :key="row.fileName" class="flex items-center justify-between gap-3 py-2">
            <div class="min-w-0">
              <p class="truncate text-sm font-medium text-highlighted">{{ row.title }}</p>
              <p v-if="row.at" class="truncate text-xs text-muted">
                <TimeText :value="row.at" :seconds="true" />{{ row.suffix }} · {{ row.kind }}
              </p>
              <p v-else class="truncate text-xs text-muted">Radio image backup</p>
            </div>
            <UButton
              :label="restoreRadioImage.label"
              color="neutral"
              variant="outline"
              size="sm"
              :icon="restoreRadioImage.icon"
              :loading="restoring === row.fileName"
              :disabled="restoring !== undefined"
              @click="restore(row.fileName)"
            />
          </li>
        </ul>
      </div>
    </div>
  </div>
</template>
