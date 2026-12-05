<script setup lang="ts">
import { aprsDecodedStationsResetKey } from '~/composables/aprs-decoded-clear-context';
import { useFixedVirtualRows } from '~/composables/useFixedVirtualRows';
import { formatAprsHeardAt } from '~/utils/aprs-display';
import { APRS_HOST_TRACE_FIXTURE, formatTrace, serialTranscript } from '~/utils/aprs-serial-trace';

const props = defineProps<{
  cardId?: string;
}>();

const monitor = useAprs();
const host = useAprsHost();
const resetDecodedStationSelection = inject(aprsDecodedStationsResetKey, undefined);
const route = useRoute();

const traceFixture = computed(() => import.meta.dev && route.query.fixture === 'aprs-host-trace');
const snapshot = computed(() => (props.cardId ? monitor.snapshots.value[props.cardId] : undefined));
const hostSnapshot = computed(() => (props.cardId ? host.snapshots.value[props.cardId] : undefined));
const traceLines = computed(() => (traceFixture.value ? APRS_HOST_TRACE_FIXTURE : (hostSnapshot.value?.trace ?? [])));
const traceText = computed(() => formatTrace(traceLines.value));
const transcript = computed(() => serialTranscript(traceLines.value));
const showTraceHex = ref(false);
const isConnected = computed(() => snapshot.value?.connected === true);
const kissListening = computed(() => hostSnapshot.value?.connected === true);
const log = computed(() => snapshot.value?.log ?? []);
const stations = computed(() => snapshot.value?.stations ?? []);
const logScroller = useTemplateRef<HTMLElement>('logScroller');
const logCount = computed(() => log.value.length);
const { virtualRows: logRows, paddingTop: logPadTop, paddingBottom: logPadBottom } = useFixedVirtualRows(logCount, logScroller, 24);

if (props.cardId) {
  monitor.watchCard(props.cardId);
  host.watchCard(props.cardId);
}

const traceCounters = computed(() => {
  const snap = hostSnapshot.value;

  if (!snap) {
    return '';
  }

  const dropped = snap.traceDropped > 0 ? ` · dropped ${snap.traceDropped}` : '';

  return `RX ${snap.rxBytes} B in ${snap.rxChunks} · text ${snap.commandTextBytes} · KISS ${snap.frames} · written ${snap.bytesWritten} · held ${snap.incompleteBytes} · invalid ${snap.invalidBytes}${dropped}`;
});

async function onCopyTrace(): Promise<void> {
  const body = traceText.value;

  if (!body || !import.meta.client) {
    return;
  }

  await navigator.clipboard.writeText(body);
}

function onClearTrace(): void {
  if (!props.cardId || traceFixture.value) {
    return;
  }

  host.clearTrace(props.cardId);
}

function onClear(): void {
  if (!props.cardId) {
    return;
  }

  monitor.clear(props.cardId);
  resetDecodedStationSelection?.();
}
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden px-4 pt-3">
    <section class="flex min-h-48 min-w-0 flex-1 flex-col gap-2">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h3 class="text-sm font-medium text-highlighted">Serial reply</h3>
        <div class="flex items-center gap-1.5">
          <UButton size="xs" color="neutral" variant="outline" :label="showTraceHex ? 'Hide hex' : 'Show hex'" @click="showTraceHex = !showTraceHex" />
          <UButton size="xs" color="neutral" variant="outline" label="Copy" :disabled="traceText.length === 0" @click="onCopyTrace" />
          <UButton size="xs" color="neutral" variant="outline" label="Clear serial reply" :disabled="!cardId || traceFixture || traceLines.length === 0" @click="onClearTrace" />
        </div>
      </div>
      <p class="text-xs text-muted">
        <template v-if="kissListening">Host session. {{ traceCounters }}</template>
        <template v-else-if="isConnected">Passive monitor. The byte log fills on a host session.</template>
        <template v-else>No Listen is open. ← radio, → HamBench. Copy includes hex. Clear keeps the counters and does not write.</template>
      </p>
      <div class="min-h-0 flex-1 overflow-auto font-mono text-xs leading-5">
        <p v-if="transcript.length === 0" class="text-muted">No serial bytes yet.</p>
        <div v-for="row in transcript" :key="row.key" class="py-0.5" :class="row.echo ? 'opacity-60' : ''">
          <div class="flex gap-2">
            <span class="w-16 shrink-0 text-muted">{{ row.time }}</span>
            <span class="w-4 shrink-0 text-muted" :title="row.who === 'radio' ? 'radio' : row.who === 'HamBench' ? 'HamBench' : 'note'">{{ row.arrow }}</span>
            <span class="min-w-0 whitespace-pre-wrap break-all" :class="row.echo ? 'text-muted' : 'text-highlighted'">{{ row.text }}</span>
            <span v-if="row.echo" class="shrink-0 text-muted">echo</span>
          </div>
          <p v-if="showTraceHex && row.hex" class="ps-20 break-all text-muted">{{ row.hex }}</p>
          <UCollapsible v-if="row.detail" :unmount-on-hide="false" class="ps-20">
            <UButton color="neutral" variant="link" size="xs" label="Details" trailing-icon="i-lucide-chevron-down" class="px-0" />
            <template #content>
              <p class="pb-1 whitespace-pre-wrap text-muted">{{ row.detail }}</p>
            </template>
          </UCollapsible>
        </div>
      </div>
    </section>
    <div class="flex shrink-0 items-center justify-between gap-2">
      <h3 class="text-sm font-medium text-highlighted">Decoded lines</h3>
      <UButton
        icon="i-lucide-eraser"
        color="neutral"
        variant="outline"
        size="sm"
        label="Clear decoded lines"
        :disabled="log.length === 0 && stations.length === 0"
        @click="onClear"
      />
    </div>
    <p class="shrink-0 text-xs text-muted">Passive text and KISS UI frames land here. Clear decoded lines also clears the station list. It does not write.</p>
    <div ref="logScroller" class="max-h-36 shrink-0 overflow-auto font-mono text-xs leading-6">
      <p v-if="log.length === 0" class="py-3 text-muted">Raw lines stay here even when the packet is malformed or not decoded.</p>
      <div v-else :style="{ paddingTop: `${logPadTop}px`, paddingBottom: `${logPadBottom}px` }">
        <div v-for="row in logRows" :key="log[row.index]?.id ?? row.key" class="flex h-6 gap-3 whitespace-nowrap">
          <template v-if="log[row.index]">
            <span class="text-muted">{{ formatAprsHeardAt(log[row.index]!.receivedAt) }}</span>
            <span class="w-24 shrink-0 uppercase text-muted">{{ log[row.index]!.disposition }}</span>
            <span class="text-highlighted">{{ log[row.index]!.text }}</span>
            <span v-if="log[row.index]!.note" class="text-muted">{{ log[row.index]!.note }}</span>
          </template>
        </div>
      </div>
    </div>
  </div>
</template>
