<script setup lang="ts">
import type { PacketMonitorRow } from '~/utils/packet-monitor';
import { packetHexDumpCopyText, packetHexDumpLines, packetHexDumpOffset } from '~/utils/packet-hex-dump';
import {
  packetFrameBadgeTone,
  packetFrameSummary,
  packetFrameTypeLabel,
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
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex min-w-0 flex-wrap items-center gap-2">
        <p class="text-sm font-semibold text-highlighted">Frame Inspector</p>
        <span class="v4-packet-frame-pill" :class="`v4-packet-frame-pill--${packetFrameBadgeTone(row)}`">{{ packetFrameTypeLabel(row.control) }}</span>
        <p class="min-w-0 truncate font-mono tabular-nums text-muted">
          {{ summary }} · <TimeText variant="time" :value="row.at" :seconds="true" /> · {{ row.frameBytes.length }} bytes
        </p>
      </div>
      <div class="flex flex-wrap items-center gap-1.5">
        <UButton size="xs" color="neutral" variant="outline" icon="i-lucide-copy" label="Copy Hex" @click="copyHex" />
        <UButton size="xs" color="primary" variant="solid" icon="i-lucide-arrow-up-right" label="Open in Terminal" @click="emit('openTerminal')" />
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
        <div class="mb-1 flex items-center justify-between gap-2">
          <p class="v4-radio-micro-label">Raw AX.25 hex + ASCII</p>
          <p class="v4-radio-micro-label tabular-nums">{{ rangeLabel }}</p>
        </div>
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
