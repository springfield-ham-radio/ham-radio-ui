<script setup lang="ts">
import { canonicalAx25Call } from '~/utils/aprs-ax25';
import { aprsReceiveProfile } from '~/utils/aprs-capability';
import { packetNeedsHostNotice } from '~/utils/aprs-connection';
import { packetFixturePayloads } from '~/utils/packet-monitor';
import { packetMyCallLabel } from '~/utils/packet-settings';
import {
  packetCallStationTooltip,
  packetCallTransmitNote,
  packetLinkStatus,
  packetTerminalView,
  packetToolbarStatusLine,
} from '~/utils/packet-terminal';
import type { PacketMonitorRow } from '~/utils/packet-monitor';
import {
  PACKET_MONITOR_CHIP_ITEMS,
  packetFrameBadgeTone,
  packetFramePillLabel,
  packetMonitorRowSeq,
  packetRowConnectTarget,
  type PacketMonitorChipFilter,
} from '~/utils/packet-monitor-ui';
import { landingFixtureEnabled } from '~/utils/landing-fixture-guard';
import { useLandingReady } from '~/composables/useLandingReady';
import { aprsCardConnectionKey } from '~/composables/aprs-card-connection-context';
import { useScrolledShadow } from '~/composables/useScrolledShadow';

const props = defineProps<{
  cardId?: string;
  model?: string;
  radioName?: string;
}>();

const host = useAprsHost();
const monitor = useAprs();
const packet = usePacket();
const aprsCard = inject(aprsCardConnectionKey);
const { requestedModes } = useAprsTncMode();
const { radioById } = useSavedRadios();
const { configurations } = useRadio();
const { choiceForRadio, identityFor } = useOperatorLicense();
const route = useRoute();
const toast = useToast();
const landingFixture = computed(() => landingFixtureEnabled(import.meta.dev, route.query.fixture));
const fixture = computed(() => import.meta.dev && (route.query.fixture === 'packet' || (landingFixture.value && route.query.tab === 'packet')));
const pane = ref<'monitor' | 'terminal'>('monitor');
const peer = ref('');
const path = ref('');
const line = ref('');
const terminalAutoscroll = ref(true);
const terminalStream = useTemplateRef<HTMLElement>('terminalStream');
const lineHistory = ref<string[]>([]);
const historyPointer = ref(-1);
const savedRadio = computed(() => (props.cardId ? radioById(props.cardId) : undefined));
const profile = computed(() => {
  const config = configurations.value.find((item) => String(item.id.model) === props.model);
  return aprsReceiveProfile({ config, model: props.model, name: props.radioName ?? savedRadio.value?.name });
});
const hostSnapshot = computed(() => (props.cardId ? host.snapshots.value[props.cardId] : undefined));
const state = computed(() => (props.cardId ? packet.states.value[props.cardId] : undefined));
const scrollbackLines = computed(() => state.value?.scrollbackLines ?? []);
const selectedMonitorRow = ref<PacketMonitorRow | undefined>();
const baseCall = computed(() => identityFor(choiceForRadio(savedRadio.value)).callSign);
const ssidLocked = computed(() => baseCall.value?.includes('-') === true);
const myCall = computed(() => packetMyCallLabel(baseCall.value, state.value?.settings.ssid ?? 0));
const portOpen = computed(() => hostSnapshot.value?.connected === true);
const liveStreaming = computed(() => portOpen.value || aprsCard?.kissListening === true);
const terminal = computed(() => packetTerminalView({
  portOpen: portOpen.value,
  detectPhase: hostSnapshot.value?.detectPhase ?? 'idle',
  kissConfirmed: hostSnapshot.value?.kissConfirmed === true,
  hardwareTransmit: hostSnapshot.value?.hardwareTransmit !== false,
  phase: state.value?.phase ?? 'none',
  myCall: myCall.value,
  peer: state.value?.peer ?? (peer.value.trim() || undefined),
  connectAttempt: state.value?.connectAttempt,
  n2: state.value?.n2,
  noAnswer: state.value?.noAnswer,
  detectDetail: hostSnapshot.value?.detectDetail,
}));
const callTransmitNote = computed(() =>
  packetCallTransmitNote(state.value?.settings.t1Ms ?? 3000, state.value?.settings.n2 ?? 10),
);
const packetPanes = computed(() => {
  const frames = state.value?.visible.length ?? 0;

  return [
    { label: 'Monitor', value: 'monitor', slot: 'monitor', badge: frames > 0 ? frames : undefined },
    { label: 'Terminal', value: 'terminal', slot: 'terminal' },
  ];
});
const ssidItems = Array.from({ length: 16 }, (_, ssid) => ({ label: String(ssid), value: ssid }));
const monitorChip = computed({
  get: (): PacketMonitorChipFilter => state.value?.filterChip ?? 'all',
  set: (value: PacketMonitorChipFilter) => {
    if (props.cardId) {
      packet.setMonitorChip(props.cardId, value);
    }
  },
});
const frameCounterLabel = computed(() => {
  const shown = state.value?.visible.length ?? 0;
  const held = state.value?.heldCount ?? 0;

  return `${shown} frames · ${held} held`;
});

const hostNotice = computed(() => packetNeedsHostNotice({
  hostOpen: portOpen.value,
  passiveOpen: props.cardId ? monitor.snapshots.value[props.cardId]?.connected === true : false,
  selected: profile.value?.passive === false
    ? 'host'
    : (props.cardId ? requestedModes.value[props.cardId] : undefined) ?? (profile.value?.host ? 'host' : 'passive'),
}));

if (props.cardId) {
  host.watchCard(props.cardId);
}

watch(
  () => [props.cardId, profile.value?.host?.link] as const,
  () => {
    if (!props.cardId) {
      return;
    }

    host.setHostLink(props.cardId, profile.value?.host?.link);
    packet.attach(props.cardId);
  },
  { immediate: true },
);

watchPacketStation(
  () => props.cardId,
  () => baseCall.value,
  packet,
);

watch(hostSnapshot, (snapshot) => {
  if (props.cardId) {
    packet.notePort(props.cardId, snapshot);
  }
});

const landingPacketReady = useState('landing-radio-packet-ready', () => false);

watch(
  () => [fixture.value, state.value?.visible.length] as const,
  ([active, count]) => {
    landingPacketReady.value = Boolean(active && (count ?? 0) >= 3);
  },
  { immediate: true },
);

useLandingReady(() => 'radio-packet', () => landingPacketReady.value);

onMounted(() => {
  if (!fixture.value || !props.cardId) {
    return;
  }

  packet.showFixture(props.cardId, packetFixturePayloads(), Date.parse('2026-11-11T18:00:00Z'));
});

onUnmounted(() => {
  if (props.cardId) {
    void packet.endLink(props.cardId);
  }
});

function onFilterCall(value: string | number): void {
  if (!props.cardId) {
    return;
  }

  packet.setFilter(props.cardId, String(value), state.value?.filterType ?? 'all');
}

function onPacketSettings(patch: Partial<import('~/utils/packet-settings').PacketSettings>): void {
  if (props.cardId) {
    packet.updateSettings(props.cardId, patch);
  }
}

function onSsid(value: unknown): void {
  if (!props.cardId) {
    return;
  }

  const ssid = Number(value);

  if (!Number.isInteger(ssid)) {
    return;
  }

  packet.updateSettings(props.cardId, { ssid });
}

async function onLinkConnect(): Promise<void> {
  if (!props.cardId || !terminal.value.canConnect) {
    return;
  }

  await packet.connectLink(props.cardId, baseCall.value, peer.value, path.value);
}

async function onLinkDisconnect(): Promise<void> {
  if (!props.cardId) {
    return;
  }

  await packet.disconnectLink(props.cardId);
}

async function onSend(): Promise<void> {
  if (!props.cardId || !terminal.value.canSend) {
    return;
  }

  const text = line.value;

  if (text.trim().length > 0) {
    lineHistory.value = [...lineHistory.value, text].slice(-50);
  }

  line.value = '';
  historyPointer.value = -1;
  await packet.sendLine(props.cardId, text);
}

function onLineKeydown(event: KeyboardEvent): void {
  if ((event.key !== 'ArrowUp' && event.key !== 'ArrowDown') || lineHistory.value.length === 0 || event.isComposing) {
    return;
  }

  if (event.key === 'ArrowDown' && historyPointer.value < 0) {
    return;
  }

  event.preventDefault();

  if (event.key === 'ArrowUp') {
    const nextIndex = historyPointer.value < 0
      ? lineHistory.value.length - 1
      : Math.max(0, historyPointer.value - 1);
    historyPointer.value = nextIndex;
    line.value = lineHistory.value[nextIndex] ?? '';
    return;
  }

  const nextIndex = historyPointer.value + 1;

  if (nextIndex >= lineHistory.value.length) {
    historyPointer.value = -1;
    line.value = '';
    return;
  }

  historyPointer.value = nextIndex;
  line.value = lineHistory.value[nextIndex] ?? '';
}

function connectFromRow(row: PacketMonitorRow): void {
  const target = packetRowConnectTarget(row);

  if (!target) {
    return;
  }

  peer.value = target;
  pane.value = 'terminal';
  void onLinkConnect();
}

function openInspectorInTerminal(): void {
  if (!selectedMonitorRow.value) {
    return;
  }

  peer.value = packetRowConnectTarget(selectedMonitorRow.value) ?? selectedMonitorRow.value.source;
  pane.value = 'terminal';
}

function requestPacketConnect(): void {
  void aprsCard?.connectAprs('host');
}

watch(
  () => [scrollbackLines.value.length, scrollbackLines.value.at(-1)?.at] as const,
  () => {
    if (!terminalAutoscroll.value) {
      return;
    }

    void nextTick(() => {
      const stream = terminalStream.value;

      if (stream) {
        stream.scrollTop = stream.scrollHeight;
      }
    });
  },
);

async function onCopy(): Promise<void> {
  if (!props.cardId || !import.meta.client) {
    return;
  }

  const text = packet.copyText(props.cardId);

  if (text.length === 0) {
    return;
  }

  try {
    await navigator.clipboard.writeText(text);
    toast.add({ title: 'Frames copied', icon: 'i-lucide-clipboard-check' });
  } catch {
    toast.add({ title: 'Could not copy frames', color: 'error', icon: 'i-lucide-circle-alert' });
  }
}

const peerReady = computed(() => canonicalAx25Call(peer.value) !== undefined);
const contentPane = useTemplateRef<HTMLElement>('contentPane');
const { scrolled, onScroll } = useScrolledShadow(contentPane);

watch(pane, () => {
  void nextTick(onScroll);
});

watch(
  () => state.value?.visible,
  (rows) => {
    const selected = selectedMonitorRow.value;

    if (!selected || !rows?.some((row) => row.id === selected.id)) {
      selectedMonitorRow.value = undefined;
    }
  },
);

function selectMonitorRow(row: PacketMonitorRow): void {
  selectedMonitorRow.value = selectedMonitorRow.value?.id === row.id ? undefined : row;
}

const packetToolbarStatus = computed(() =>
  packetToolbarStatusLine({
    portOpen: portOpen.value,
    myCall: myCall.value,
    frameCount: hostSnapshot.value?.frames,
  }),
);
const packetLinkConnection = computed(() => packetLinkStatus({
  phase: state.value?.phase ?? 'none',
  peer: state.value?.peer ?? (peer.value.trim() || undefined),
  connectAttempt: state.value?.connectAttempt,
  n2: state.value?.n2,
  noAnswer: state.value?.noAnswer,
}));
const callStationTooltip = computed(() => packetCallStationTooltip({
  portOpen: portOpen.value,
  phase: state.value?.phase ?? 'none',
  detectPhase: hostSnapshot.value?.detectPhase ?? 'idle',
  kissConfirmed: hostSnapshot.value?.kissConfirmed === true,
  hardwareTransmit: hostSnapshot.value?.hardwareTransmit !== false,
  myCall: myCall.value,
  station: peer.value,
  detectDetail: hostSnapshot.value?.detectDetail,
}));
</script>

<template>
  <!-- -mx-4 and -mt-2 cancel the workspace tab content padding and UTabs gap. -->
  <div class="flex min-h-0 flex-1 flex-col overflow-hidden -mx-4 -mt-2">
    <AprsConnectionBar
      v-model:tab="pane"
      kiss-pill-end
      :tabs="packetPanes"
      :status="packetToolbarStatus"
      :host-notice="hostNotice"
      :scrolled="scrolled"
    >
      <template #after-tabs>
        <RadioStatusPill
          v-if="pane === 'monitor' && (state?.paused || liveStreaming)"
          :kind="state?.paused ? 'warning' : 'cat-active'"
          :label="state?.paused ? 'Paused' : 'Live Stream'"
          :tone="state?.paused ? 'warning' : 'success'"
        />
      </template>
      <template #identity>
        <div class="flex min-w-0 items-center gap-2">
          <UPopover :content="{ side: 'bottom', align: 'start' }">
            <UButton size="xs" color="neutral" variant="outline" :label="`${myCall ?? 'My Call'} ▾`" class="max-w-[10rem] shrink-0 font-mono tabular-nums" />
            <template #content>
              <div class="v4-radio-popover w-56 p-3">
                <p class="v4-radio-popover__section-title">My call</p>
                <p class="mb-2 font-mono text-sm text-highlighted">{{ myCall ?? 'No callsign' }}</p>
                <UFormField v-if="!ssidLocked" label="SSID">
                  <USelect
                    :model-value="state?.settings.ssid ?? 0"
                    :items="ssidItems"
                    value-key="value"
                    class="w-full"
                    @update:model-value="onSsid"
                  />
                </UFormField>
              </div>
            </template>
          </UPopover>
          <PacketAx25SettingsPopover
            v-if="state?.settings"
            :card-id="cardId"
            :settings="state.settings"
            @update="onPacketSettings"
          />
        </div>
      </template>
    </AprsConnectionBar>
    <div
      ref="contentPane"
      class="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 pt-3"
      @scroll.passive="onScroll"
    >
      <RadioOfflineConnect
        v-if="savedRadio && aprsCard && !portOpen && !fixture"
        compact
        :radio-name="savedRadio.name"
        :port-label="aprsCard.portLabel"
        :loading="aprsCard.connecting"
        :disabled="Boolean(aprsCard.connectTooltip)"
        :disabled-reason="aprsCard.connectTooltip"
        description="Connect the KISS host session to monitor AX.25 frames and use the terminal."
        @connect="requestPacketConnect"
      >
        <template #before-connect>
          <RadioAprsConnectMode />
        </template>
      </RadioOfflineConnect>

      <div v-show="pane === 'monitor'" class="v4-packet-monitor-wrap flex min-h-0 flex-1 flex-col overflow-hidden">
        <div class="flex shrink-0 flex-wrap items-center gap-x-2 gap-y-1 border-b border-default pb-2">
          <UInput
            :model-value="state?.filterCall ?? ''"
            placeholder="Filter callsign or payload…"
            aria-label="Filter callsign or payload"
            class="w-64 font-mono"
            size="sm"
            @update:model-value="onFilterCall"
          />
          <UiSegmented v-model="monitorChip" :items="PACKET_MONITOR_CHIP_ITEMS" aria-label="AX.25 frame filter" />
          <span class="ms-auto text-xs tabular-nums text-muted">{{ frameCounterLabel }}</span>
          <UButton
            size="xs"
            color="neutral"
            :variant="state?.paused ? 'soft' : 'outline'"
            :label="state?.paused ? '▶ Resume' : '∥ Pause'"
            :aria-pressed="state?.paused === true"
            @click="props.cardId && packet.togglePause(props.cardId)"
          />
          <UButton size="xs" color="neutral" variant="outline" label="Copy" icon="i-lucide-copy" @click="onCopy" />
          <UButton size="xs" color="neutral" variant="outline" label="× Clear" @click="props.cardId && packet.clearMonitor(props.cardId)" />
        </div>
        <div class="min-h-0 flex-1 overflow-auto rounded-lg border border-default bg-default">
          <table class="w-full border-collapse text-left text-xs">
            <thead class="sticky top-0 z-[1] bg-elevated text-muted">
              <tr>
                <th class="px-2 py-1 font-medium">Time</th>
                <th class="px-2 py-1 font-medium">Dir</th>
                <th class="px-2 py-1 font-medium">From</th>
                <th class="px-2 py-1 font-medium">To</th>
                <th class="px-2 py-1 font-medium">Path</th>
                <th class="px-2 py-1 font-medium">Frame</th>
                <th class="px-2 py-1 font-medium">Seq</th>
                <th class="px-2 py-1 font-medium">Info Payload</th>
                <th class="px-2 py-1 font-medium">Action</th>
              </tr>
            </thead>
            <tbody class="font-mono tabular-nums">
              <tr
                v-for="row in state?.visible ?? []"
                :key="row.id"
                class="cursor-pointer border-t border-default align-top"
                :class="selectedMonitorRow?.id === row.id ? 'v4-radio-row--selected' : undefined"
                @click="selectMonitorRow(row)"
              >
                <td class="px-2 py-1 whitespace-nowrap text-muted"><TimeText variant="time" :value="row.at" :seconds="true" /></td>
                <td class="px-2 py-1 whitespace-nowrap">
                  <RadioStatusPill :kind="row.dir" :label="row.dir === 'tx' ? 'TX' : 'RX'" :tone="row.dir === 'tx' ? 'primary' : 'neutral'" />
                </td>
                <td class="px-2 py-1 whitespace-nowrap">{{ row.source }}</td>
                <td class="px-2 py-1 whitespace-nowrap">{{ row.destination }}</td>
                <td class="px-2 py-1 whitespace-nowrap">{{ row.path }}</td>
                <td class="px-2 py-1 whitespace-nowrap">
                  <span class="v4-packet-frame-pill" :class="`v4-packet-frame-pill--${packetFrameBadgeTone(row)}`">{{ packetFramePillLabel(row.control) }}</span>
                </td>
                <td class="px-2 py-1 whitespace-nowrap">{{ packetMonitorRowSeq(row) }}</td>
                <td class="max-w-[12rem] px-2 py-1 break-all">{{ row.text }}</td>
                <td class="px-2 py-1 whitespace-nowrap">
                  <UButton
                    v-if="packetRowConnectTarget(row)"
                    size="xs"
                    color="neutral"
                    variant="outline"
                    label="Connect →"
                    @click.stop="connectFromRow(row)"
                  />
                </td>
              </tr>
              <tr v-if="(state?.visible.length ?? 0) === 0">
                <td colspan="9" class="px-2 py-4 text-sm text-muted">No frames yet. KISS traffic from the shared host session is listed here.</td>
              </tr>
            </tbody>
          </table>
        </div>
        <PacketFrameInspector
          v-if="selectedMonitorRow"
          :row="selectedMonitorRow"
          @open-terminal="openInspectorInTerminal"
          @close="selectedMonitorRow = undefined"
        />
      </div>

      <div v-show="pane === 'terminal'" class="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden">
        <div class="v4-packet-terminal-bar items-center gap-2 overflow-x-auto">
          <ConnectionStatusBadge :status="packetLinkConnection" size="sm" />
          <UInput
            v-model="peer"
            placeholder="Station (W1AW-1)"
            aria-label="Station callsign"
            class="w-36 shrink-0 font-mono"
            size="xs"
            :color="peer.length > 0 && !peerReady ? 'error' : undefined"
            :highlight="peer.length > 0 && !peerReady"
            :aria-invalid="peer.length > 0 && !peerReady"
            :disabled="terminal.canDisconnect"
          />
          <UInput
            v-model="path"
            placeholder="Path (optional)"
            aria-label="Digipeater path"
            class="w-36 shrink-0 font-mono"
            size="xs"
            :disabled="terminal.canDisconnect"
          />
          <UTooltip :text="callStationTooltip ?? ''" :disabled="!callStationTooltip">
            <UButton
              size="xs"
              label="Call station"
              icon="i-lucide-link"
              class="shrink-0"
              :color="portOpen && terminal.canConnect ? 'primary' : 'neutral'"
              :variant="portOpen && terminal.canConnect ? 'solid' : 'outline'"
              :disabled="!portOpen || !terminal.canConnect || !peerReady"
              @click="onLinkConnect"
            />
          </UTooltip>
          <HelpTooltip v-if="callTransmitNote" :text="callTransmitNote" />
          <UButton size="xs" color="neutral" variant="outline" label="Disconnect" class="shrink-0" :disabled="!terminal.canDisconnect" @click="onLinkDisconnect" />
          <div class="min-w-0 flex-1" />
          <USwitch v-model="terminalAutoscroll" size="xs" label="Autoscroll" class="shrink-0" />
        </div>
        <p v-if="portOpen && terminal.connectBlocked && !terminal.canDisconnect" class="text-xs text-muted">{{ terminal.connectBlocked }}</p>
        <p v-else-if="state?.error" class="text-xs text-error">{{ state.error }}</p>
        <div ref="terminalStream" class="v4-packet-terminal-stream min-h-0 flex-1">
          <div
            v-for="(entry, index) in scrollbackLines"
            :key="`${entry.at}-${index}`"
            class="v4-packet-terminal-stream__line"
          >
            <TimeText variant="time" class="text-muted tabular-nums" :value="entry.at" :seconds="true" />
            <RadioStatusPill
              :kind="entry.dir === 'status' ? 'neutral' : entry.dir"
              :label="entry.dir === 'tx' ? 'TX' : entry.dir === 'rx' ? 'RX' : 'Link'"
            />
            <span class="min-w-0 break-words">{{ entry.text }}</span>
          </div>
          <p v-if="scrollbackLines.length === 0" class="px-3 py-4 text-sm text-muted">
            Connect and call a station to see link traffic here.
          </p>
        </div>
        <form class="flex shrink-0 gap-2" @submit.prevent="onSend">
          <UInput
            v-model="line"
            class="flex-1 font-mono"
            placeholder="Line to send (Enter · ↑↓ history)"
            aria-label="Line to send"
            :disabled="!terminal.canSend"
            @keydown="onLineKeydown"
          />
          <UButton type="submit" label="Send" :disabled="!terminal.canSend" />
          <UButton color="neutral" variant="ghost" label="Clear" @click="props.cardId && packet.clearScrollback(props.cardId)" />
        </form>
      </div>
    </div>
  </div>
</template>
