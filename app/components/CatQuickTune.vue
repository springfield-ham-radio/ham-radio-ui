<script setup lang="ts">
import { formatFrequencyMHz } from '~/utils/channel-edit';
import type { SavedChannel } from '~/utils/saved-channels-db';

defineProps<{
  channels: readonly SavedChannel[];
}>();

const emit = defineEmits<{
  tune: [channel: SavedChannel];
}>();
</script>

<template>
  <section class="v4-radio-card-frame p-3">
    <h3 class="mb-2 text-xs font-semibold tracking-wide text-muted uppercase">Quick Tune · Saved Channels</h3>
    <div v-if="channels.length === 0" class="text-sm text-muted">No saved channels in this band yet.</div>
    <nav
      v-else
      class="grid gap-2 sm:grid-cols-2 lg:grid-cols-4"
      aria-label="Quick tune saved channels"
    >
      <button
        v-for="channel in channels"
        :key="String(channel.id)"
        type="button"
        class="v4-radio-card-frame flex flex-col gap-1 p-2 text-left transition hover:bg-elevated"
        @click="emit('tune', channel)"
      >
        <span class="truncate text-sm font-medium text-highlighted">{{ channel.name || channel.callsign }}</span>
        <span class="font-mono text-xs text-muted tabular-nums">{{ formatFrequencyMHz(channel.receiveFrequency) }} MHz</span>
      </button>
    </nav>
  </section>
</template>
