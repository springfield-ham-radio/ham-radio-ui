<script setup lang="ts">
import { APP_NAME } from '~/utils/app-name';
import { APP_VERSION, IS_RELEASE_BUILD } from '~/utils/app-version';

useHead({ title: "What's new" });

const { entries, isNew, markSeen } = useWhatsNew();

const scrollContainer = useTemplateRef<HTMLElement>('scrollContainer');

onMounted(() => {
  if (IS_RELEASE_BUILD) {
    markSeen();
  }
});

function versionBadge(version: string): { label: string; color: 'primary' | 'neutral' } | undefined {
  if (version === APP_VERSION) {
    return { label: IS_RELEASE_BUILD ? 'Installed' : 'Local', color: 'neutral' };
  }

  if (isNew(version)) {
    return { label: 'New', color: 'primary' };
  }

  return undefined;
}
</script>

<template>
  <div class="flex h-full min-h-0 flex-col">
    <div ref="scrollContainer" class="min-h-0 flex-1 overflow-auto px-4 py-4">
      <p v-if="entries.length === 0" class="text-sm text-muted">
        Release notes start with the next HamBench release.
      </p>

      <UChangelogVersions
        v-else-if="scrollContainer"
        :indicator="{ container: scrollContainer }"
      >
        <UChangelogVersion
          v-for="entry in entries"
          :key="entry.version"
          :title="`${APP_NAME} ${entry.version}`"
          :date="entry.date"
          :badge="versionBadge(entry.version)"
          :ui="{ container: 'max-w-xl' }"
        >
          <template #body>
            <ul class="list-disc space-y-2 pl-5 text-sm text-muted">
              <li v-for="(item, index) in entry.items" :key="`${entry.version}-${index}`">
                {{ item }}
              </li>
            </ul>
          </template>
        </UChangelogVersion>
      </UChangelogVersions>
    </div>
  </div>
</template>
