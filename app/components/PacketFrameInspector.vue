<script setup lang="ts">
import type { PacketMonitorRow } from '~/utils/packet-monitor';
import { packetHexDumpCopyText, packetHexDumpLines, packetHexDumpOffset } from '~/utils/packet-hex-dump';
import {
  packetFrameBadgeTone,
  packetFramePillLabel,
  packetFrameSummary,
  packetHexDumpRangeLabel,
  packetMonitorRowSeq,
} from '~/utils/packet-monitor-ui';

const props = defineProps<{
  row: PacketMonitorRow;
}>();

const emit = defineEmits<{
  openTerminal: [];
  close: [];
}>();

const toast = useToast();

const dumpLines = computed(() => packetHexDumpLines(props.row.frameBytes));
const summary = computed(() => packetFrameSummary(props.row));
const rangeLabel = computed(() => packetHexDumpRangeLabel(props.row.frameBytes.length));

async function copyHex(): Promise<void> {
  if (!import.meta.client) {
    return;
  }

  const text = packetHexDumpCopyText(dumpLines.value);

  if (text.length === 0) {
    return;
  }

  try {
    await navigator.clipboard.writeText(text);
    toast.add({ title: 'Frame hex copied', icon: 'i-lucide-clipboard-check' });
  } catch {
    toast.add({ title: 'Could not copy frame hex', color: 'error', icon: 'i-lucide-circle-alert' });
  }
}
</script>

<template>
  <section class="v4-packet-frame-inspector flex shrink-0 flex-col gap-2 px-3 py-2 text-xs" aria-label="Frame inspector">
    <div class="flex flex-wrap items-start justify-between gap-2">
      <div class="min-w-0">
        <p class="font-medium text-highlighted">Frame inspector</p>
        <p class="mt-0.5 text-muted">{{ summary }}</p>
      </div>
      <div class="flex flex-wrap items-center gap-1.5">
        <span class="v4-packet-frame-pill" :class="`v4-packet-frame-pill--${packetFrameBadgeTone(row)}`">{{ packetFramePillLabel(row.control) }}</span>
        <UButton size="xs" color="neutral" variant="outline" label="Copy Hex" @click="copyHex" />
        <UButton size="xs" color="neutral" variant="outline" label="Open in Terminal" @click="emit('openTerminal')" />
        <UButton size="xs" color="neutral" variant="ghost" icon="i-lucide-x" aria-label="Close frame inspector" @click="emit('close')" />
      </div>
    </div>

    <div class="grid gap-3 md:grid-cols-2">
      <dl class="grid grid-cols-[5.5rem_1fr] gap-x-3 gap-y-1 font-mono tabular-nums">
        <dt class="text-muted">Control</dt>
        <dd>{{ row.control }} {{ row.cr }}</dd>
        <dt class="text-muted">Sequence</dt>
        <dd>{{ packetMonitorRowSeq(row) }}</dd>
        <dt class="text-muted">P/F · PID</dt>
        <dd>{{ row.pf || '—' }} · {{ row.pid || '—' }}</dd>
        <dt class="text-muted">Path</dt>
        <dd class="break-all">{{ row.path || '—' }}</dd>
        <dt class="text-muted">Payload</dt>
        <dd class="break-all">{{ row.text || '—' }}</dd>
      </dl>
      <div>
        <p class="mb-1 text-muted">{{ rangeLabel }}</p>
        <div class="v4-packet-hex-dump overflow-x-auto font-mono text-[11px] leading-relaxed tabular-nums">
          <div
            v-for="line in dumpLines"
            :key="line.offset"
            class="grid w-max grid-cols-[auto_auto_auto] gap-3 whitespace-pre"
          >
            <span class="text-muted">{{ packetHexDumpOffset(line.offset) }}</span>
            <span>{{ line.hex.padEnd(47) }}</span>
            <span class="text-muted">{{ line.ascii }}</span>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>