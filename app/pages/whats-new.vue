<script setup lang="ts">
import { compareReleaseVersions, ReleaseNotesFormatError } from '~/utils/release-notes';
import {
  RELEASE_NOTES_PULL_REQUEST_BASE,
  releaseNotesBulletParts,
} from '~/utils/release-notes-display';
import { APP_NAME } from '~/utils/app-name';
import { APP_VERSION } from '~/utils/app-version';
import { openExternalUrl } from '~/utils/open-external-url';

useHead({ title: "What's new" });

const { entries, lastSeenVersion, markSeen } = useWhatsNew();

const scrollContainer = useTemplateRef<HTMLElement>('scrollContainer');
const indicatorMounted = ref(false);

onMounted(() => {
  indicatorMounted.value = true;
  markSeen();
});

function versionBadge(version: string): { label: string; color: 'primary' | 'neutral' } | undefined {
  if (version === APP_VERSION) {
    return { label: 'Installed', color: 'neutral' };
  }

  const lastSeen = lastSeenVersion.value;

  if (!lastSeen) {
    return undefined;
  }

  try {
    if (compareReleaseVersions(version, lastSeen) > 0) {
      return { label: 'New', color: 'primary' };
    }
  } catch (error) {
    if (!(error instanceof ReleaseNotesFormatError)) {
      throw error;
    }
  }

  return undefined;
}

async function openPullRequest(number: number): Promise<void> {
  await openExternalUrl(`${RELEASE_NOTES_PULL_REQUEST_BASE}${number}`);
}

function bulletFor(item: string) {
  return releaseNotesBulletParts(item);
}
</script>

<template>
  <div class="flex h-full min-h-0 flex-col">
    <AppPageHeader title="What's new" icon="i-lucide-sparkles" />

    <div ref="scrollContainer" class="min-h-0 flex-1 overflow-auto px-4 py-4">
      <p v-if="entries.length === 0" class="text-sm text-muted">
        Release notes start with the next HamBench release.
      </p>

      <UChangelogVersions
        v-else
        :indicator="indicatorMounted && scrollContainer ? { container: scrollContainer } : false"
        :ui="{ container: 'max-w-xl' }"
      >
        <UChangelogVersion
          v-for="entry in entries"
          :key="entry.version"
          :title="`${APP_NAME} ${entry.version}`"
          :date="entry.date"
          :badge="versionBadge(entry.version)"
        >
          <template #body>
            <ul class="list-disc space-y-2 pl-5 text-sm text-muted">
              <li v-for="(item, index) in entry.items" :key="`${entry.version}-${index}`">
                {{ bulletFor(item).body }}
                <UButton
                  v-if="bulletFor(item).pullRequestNumber"
                  :label="`(#${bulletFor(item).pullRequestNumber})`"
                  color="neutral"
                  variant="link"
                  size="xs"
                  class="inline px-0 align-baseline"
                  @click="openPullRequest(bulletFor(item).pullRequestNumber!)"
                />
              </li>
            </ul>
          </template>
        </UChangelogVersion>
      </UChangelogVersions>
    </div>
  </div>
</template>