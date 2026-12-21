<script setup lang="ts">
import { formatFrequencyMHz } from '~/utils/channel-edit';
import type { SavedChannel } from '~/utils/saved-channels-db';
import { bandNameForFrequency } from '~/utils/transmit-privileges';
import type { RadioPrivilegeChoice } from '~/utils/license-people';

const props = defineProps<{
  frequencyHz: number;
  privilege?: RadioPrivilegeChoice;
  channels?: readonly SavedChannel[];
}>();

const { getTransmitPrivilegeWarning } = useOperatorLicense();

const warning = computed(() => getTransmitPrivilegeWarning(props.frequencyHz, props.privilege));
const band = computed(() => bandNameForFrequency(props.frequencyHz));
const message = computed(() => {
  if (warning.value) {
    return warning.value.title;
  }

  return band.value ? `Transmit OK on ${band.value}` : 'Transmit OK';
});
</script>

<template>
  <footer class="v4-radio-surface-inset flex min-h-10 flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-xs" role="status">
    <span class="font-medium" :class="warning ? 'text-warning' : 'text-success'">{{ message }}</span>
    <span class="font-mono tabular-nums text-muted">{{ formatFrequencyMHz(frequencyHz) }} MHz</span>
    <template v-if="channels && channels.length > 0">
      <span class="text-muted">·</span>
      <span class="text-muted">Quick channels:</span>
      <span
        v-for="channel in channels"
        :key="String(channel.id)"
        class="truncate font-medium text-highlighted"
      >
        {{ channel.name || channel.callsign }}
      </span>
    </template>
  </footer>
</template>