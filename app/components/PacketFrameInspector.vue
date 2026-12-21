<script setup lang="ts">
import type { PacketMonitorRow } from '~/utils/packet-monitor';
import { packetHexDumpCopyText, packetHexDumpLines } from '~/utils/packet-hex-dump';
import { packetMonitorRowSeq } from '~/utils/packet-monitor-ui';

const props = defineProps<{
  row: PacketMonitorRow;
}>();

const emit = defineEmits<{
  openTerminal: [];
}>();

const dumpLines = computed(() => packetHexDumpLines(props.row.frameBytes));

async function copyHex(): Promise<void> {
  if (!import.meta.client) {
    return;
  }

  const text = packetHexDumpCopyText(dumpLines.value);

  if (text.length > 0) {
    await navigator.clipboard.writeText(text);
  }
}
</script>

<template>
  <div class="v4-packet-frame-inspector flex shrink-0 flex-col gap-2 px-3 py-2 text-xs">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <p class="font-medium text-highlighted">Frame inspector</p>
      <div class="flex flex-wrap gap-1.5">
        <UButton size="xs" color="neutral" variant="outline" label="Copy Hex" @click="copyHex" />
        <UButton size="xs" color="neutral" variant="outline" label="Open in Terminal" @click="emit('openTerminal')" />
      </div>
    </div>
    <dl class="grid grid-cols-[5.5rem_1fr] gap-x-3 gap-y-1 font-mono tabular-nums">
      <dt class="text-muted">Control</dt>
      <dd>{{ row.control }} {{ row.cr }}</dd>
      <dt class="text-muted">Sequence</dt>
      <dd>{{ packetMonitorRowSeq(row) }}</dd>
      <dt class="text-muted">P/F · PID</dt>
      <dd>{{ row.pf || '—' }} · {{ row.pid || '—' }}</dd>
      <dt class="text-muted">Path</dt>
      <dd class="break-all">{{ row.path || '—' }}</dd>
    </dl>
    <div class="v4-packet-hex-dump font-mono text-[11px] leading-relaxed tabular-nums">
      <div
        v-for="line in dumpLines"
        :key="line.offset"
        class="grid grid-cols-[3.5rem_1fr_5rem] gap-2"
      >
        <span class="text-muted">{{ line.offset.toString(16).padStart(4, '0').toUpperCase() }}</span>
        <span class="break-all">{{ line.hex }}</span>
        <span class="text-muted">{{ line.ascii }}</span>
      </div>
    </div>
  </div>
</template>