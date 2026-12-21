<script setup lang="ts">
import { canonicalAx25Call } from '~/utils/aprs-ax25';
import { aprsReceiveProfile } from '~/utils/aprs-capability';
import { packetNeedsHostNotice } from '~/utils/aprs-connection';
import { packetFixturePayloads } from '~/utils/packet-monitor';
import type { PacketTypeFilter } from '~/utils/packet-monitor';
import { packetMyCallLabel } from '~/utils/packet-settings';
import {
  packetCallStationTooltip,
  packetCallTransmitNote,
  packetLinkStatus,
  packetTerminalView,
  packetToolbarStatusLine,
} from '~/utils/packet-terminal';
import type { PacketMonitorRow } from '~/utils/packet-monitor';
import { useScrolledShadow } from '~/composables/useScrolledShadow';

const props = defineProps<{
  cardId?: string;
  model?: string;
  radioName?: string;
}>();

const host = useAprsHost();
const monitor = useAprs();
const packet = usePacket();
const { requestedModes } = useAprsTncMode();
const { radioById } = useSavedRadios();
const { configurations } = useRadio();
const { choiceForRadio, identityFor } = useOperatorLicense();
const route = useRoute();
const fixture = computed(() => import.meta.dev && route.query.fixture === 'packet');
const pane = ref<'monitor' | 'terminal'>('monitor');
const peer = ref('');
const path = ref('');
const line = ref('');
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
const packetPanes = [
  { label: 'Monitor', value: 'monitor', slot: 'monitor' },
  { label: 'Terminal', value: 'terminal', slot: 'terminal' },
];
const typeItems: Array<{ label: string; value: PacketTypeFilter }> = [
  { label: 'All frames', value: 'all' },
  { label: 'I', value: 'I' },
  { label: 'S', value: 'S' },
  { label: 'U', value: 'U' },
  { label: 'UI', value: 'UI' },
  { label: 'RR', value: 'RR' },
  { label: 'RNR', value: 'RNR' },
  { label: 'REJ', value: 'REJ' },
  { label: 'SREJ', value: 'SREJ' },
  { label: 'SABM', value: 'SABM' },
  { label: 'SABME', value: 'SABME' },
  { label: 'UA', value: 'UA' },
  { label: 'DM', value: 'DM' },
  { label: 'DISC', value: 'DISC' },
  { label: 'FRMR', value: 'FRMR' },
  { label: 'XID', value: 'XID' },
  { label: 'TEST', value: 'TEST' },
];
const ssidItems = Array.from({ length: 16 }, (_, ssid) => ({ label: String(ssid), value: ssid }));
const moduloItems = [
  { label: '8 (AX.25 2.0)', value: 8 },
  { label: '128 (AX.25 2.2)', value: 128 },
];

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

function onFilterType(value: unknown): void {
  if (!props.cardId || typeof value !== 'string') {
    return;
  }

  packet.setFilter(props.cardId, state.value?.filterCall ?? '', value as PacketTypeFilter);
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

function onModulo(value: unknown): void {
  const modulo = Number(value);

  if (!props.cardId || (modulo !== 8 && modulo !== 128)) {
    return;
  }

  packet.updateSettings(props.cardId, { modulo });
}

function onNumber(key: 'paclen' | 'maxframe' | 't1Ms' | 't3Ms' | 'n2', value: string | number): void {
  if (!props.cardId) {
    return;
  }

  packet.updateSettings(props.cardId, { [key]: Number(value) });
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
  line.value = '';
  await packet.sendLine(props.cardId, text);
}

async function onCopy(): Promise<void> {
  if (!props.cardId || !import.meta.client) {
    return;
  }

  const text = packet.copyText(props.cardId);

  if (text.length > 0) {
    await navigator.clipboard.writeText(text);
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
      :tabs="packetPanes"
      :status="packetToolbarStatus"
      :host-notice="hostNotice"
      :scrolled="scrolled"
    />
    <div
      ref="contentPane"
      class="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 pt-3"
      @scroll.passive="onScroll"
    >
      <div class="mb-2 flex shrink-0 flex-wrap items-end gap-2">
      <p class="pb-1.5 font-mono text-sm text-highlighted">{{ myCall ?? 'No callsign' }}</p>
      <UFormField v-if="!ssidLocked" label="SSID" class="w-20">
        <USelect
          :model-value="state?.settings.ssid ?? 0"
          :items="ssidItems"
          value-key="value"
          class="w-full"
          @update:model-value="onSsid"
        />
      </UFormField>
      </div>

      <div v-show="pane === 'monitor'" class="v4-packet-monitor-wrap flex min-h-0 flex-1 flex-col gap-2 overflow-hidden">
      <div class="flex shrink-0 flex-wrap items-end gap-2">
        <UFormField label="Callsign" class="w-40">
          <UInput
            :model-value="state?.filterCall ?? ''"
            placeholder="Filter"
            class="w-full font-mono"
            @update:model-value="onFilterCall"
          />
        </UFormField>
        <UFormField label="Frame" class="w-36">
          <USelect
            :model-value="state?.filterType ?? 'all'"
            :items="typeItems"
            value-key="value"
            class="w-full"
            @update:model-value="onFilterType"
          />
        </UFormField>
        <UButton size="sm" color="neutral" variant="outline" :label="state?.paused ? 'Resume' : 'Pause'" @click="props.cardId && packet.togglePause(props.cardId)" />
        <UButton size="sm" color="neutral" variant="outline" label="Clear" @click="props.cardId && packet.clearMonitor(props.cardId)" />
        <UButton size="sm" color="neutral" variant="outline" label="Copy" icon="i-lucide-copy" @click="onCopy" />
        <p class="pb-1.5 text-xs text-muted">
          {{ state?.visible.length ?? 0 }} shown
          <span v-if="state?.paused"> · paused, {{ state.heldCount }} held</span>
        </p>
      </div>
      <div class="min-h-0 flex-1 overflow-auto rounded-xl bg-default shadow-sm ring-1 ring-default">
        <table class="w-full border-collapse text-left text-xs">
          <thead class="sticky top-0 z-[1] bg-elevated text-muted">
            <tr>
              <th class="px-2 py-1 font-medium">Time</th>
              <th class="px-2 py-1 font-medium">From</th>
              <th class="px-2 py-1 font-medium">To</th>
              <th class="px-2 py-1 font-medium">Type</th>
              <th class="px-2 py-1 font-medium">Path</th>
              <th class="px-2 py-1 font-medium">Info</th>
            </tr>
          </thead>
          <tbody class="font-mono">
            <tr
              v-for="row in state?.visible ?? []"
              :key="row.id"
              class="cursor-pointer border-t border-default align-top"
              :class="selectedMonitorRow?.id === row.id ? 'bg-elevated' : undefined"
              @click="selectMonitorRow(row)"
            >
              <td class="px-2 py-1 whitespace-nowrap text-muted"><TimeText variant="time" :value="row.at" :seconds="true" /></td>
              <td class="px-2 py-1 whitespace-nowrap">{{ row.source }}</td>
              <td class="px-2 py-1 whitespace-nowrap">{{ row.destination }}</td>
              <td class="px-2 py-1 whitespace-nowrap">
                <span class="v4-packet-frame-pill">{{ row.control }}</span>
              </td>
              <td class="px-2 py-1 whitespace-nowrap">{{ row.path }}</td>
              <td class="px-2 py-1 break-all">{{ row.text }}</td>
            </tr>
            <tr v-if="(state?.visible.length ?? 0) === 0">
              <td colspan="6" class="px-2 py-4 text-sm text-muted">No frames yet. KISS traffic from the shared host session is listed here, including frames that are not APRS.</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div v-if="selectedMonitorRow" class="v4-packet-frame-inspector px-3 py-2 text-xs">
        <p class="mb-2 font-medium text-highlighted">Frame inspector</p>
        <dl class="grid grid-cols-[5rem_1fr] gap-x-3 gap-y-1 font-mono">
          <dt class="text-muted">Ctl</dt>
          <dd>{{ selectedMonitorRow.control }} {{ selectedMonitorRow.cr }}</dd>
          <dt class="text-muted">N(S)/N(R)</dt>
          <dd>{{ selectedMonitorRow.ns || '—' }} / {{ selectedMonitorRow.nr || '—' }}</dd>
          <dt class="text-muted">P/F · PID</dt>
          <dd>{{ selectedMonitorRow.pf || '—' }} · {{ selectedMonitorRow.pid || '—' }}</dd>
          <dt class="text-muted">Hex</dt>
          <dd class="break-all text-muted">{{ selectedMonitorRow.hex }}</dd>
        </dl>
      </div>
      </div>

      <div v-show="pane === 'terminal'" class="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden">
      <div class="flex shrink-0 flex-wrap items-end gap-2">
        <ConnectionStatusBadge :status="packetLinkConnection" size="sm" />
        <UFormField label="Station" class="w-36" :error="peer.length > 0 && !peerReady ? 'Enter a callsign' : undefined">
          <UInput v-model="peer" placeholder="W1AW-1" class="w-full font-mono" :disabled="terminal.canDisconnect" />
        </UFormField>
        <UFormField label="Path" class="w-48">
          <UInput v-model="path" class="w-full font-mono" :disabled="terminal.canDisconnect" />
        </UFormField>
        <UTooltip :text="callStationTooltip ?? ''" :disabled="!callStationTooltip">
          <span class="inline-flex">
            <UButton
              size="sm"
              label="Call station"
              icon="i-lucide-link"
              :color="portOpen && terminal.canConnect ? 'primary' : 'neutral'"
              :variant="portOpen && terminal.canConnect ? 'solid' : 'outline'"
              :disabled="!portOpen || !terminal.canConnect || !peerReady"
              @click="onLinkConnect"
            />
          </span>
        </UTooltip>
        <UButton size="sm" color="neutral" variant="outline" label="Disconnect" :disabled="!terminal.canDisconnect" @click="onLinkDisconnect" />
        <p v-if="portOpen && terminal.connectBlocked && !terminal.canDisconnect" class="pb-1.5 text-xs text-muted">{{ terminal.connectBlocked }}</p>
        <p v-else-if="state?.error" class="pb-1.5 text-xs text-error">{{ state.error }}</p>
        <p class="w-full basis-full text-xs text-muted">{{ callTransmitNote }}</p>
      </div>
      <div class="flex shrink-0 flex-wrap items-end gap-2">
        <UFormField label="Modulo" class="w-40">
          <USelect :model-value="state?.settings.modulo ?? 8" :items="moduloItems" value-key="value" @update:model-value="onModulo" />
        </UFormField>
        <UFormField label="Paclen" class="w-24">
          <UInput :model-value="state?.settings.paclen ?? 128" type="number" @update:model-value="onNumber('paclen', $event)" />
        </UFormField>
        <UFormField label="Maxframe" class="w-24">
          <UInput :model-value="state?.settings.maxframe ?? 4" type="number" @update:model-value="onNumber('maxframe', $event)" />
        </UFormField>
        <UFormField label="T1 ms" class="w-28">
          <UInput :model-value="state?.settings.t1Ms ?? 3000" type="number" @update:model-value="onNumber('t1Ms', $event)" />
        </UFormField>
        <UFormField label="N2" class="w-20">
          <UInput :model-value="state?.settings.n2 ?? 10" type="number" @update:model-value="onNumber('n2', $event)" />
        </UFormField>
        <USwitch
          :model-value="state?.settings.acceptIncoming === true"
          label="Accept incoming connections"
          @update:model-value="props.cardId && packet.updateSettings(props.cardId, { acceptIncoming: Boolean($event) })"
        />
      </div>
      <p class="shrink-0 text-xs text-muted">
        Defaults are paclen 128, maxframe 4, T1 3 s, T3 3 min, N2 10, modulo 8. An unsolicited SABM is ignored while Accept incoming connections is off, so the radio stays silent. SSID and Accept incoming are saved on this radio. Other settings apply on the next link. Leaving this tab sends DISC and stops the timers.
      </p>
      <div class="v4-packet-terminal-stream min-h-0 flex-1 shadow-sm ring-1 ring-default">
        <div
          v-for="(line, index) in scrollbackLines"
          :key="`${line.at}-${index}`"
          class="v4-packet-terminal-stream__line"
        >
          <TimeText variant="time" class="text-muted" :value="line.at" :seconds="true" />
          <span class="text-muted">rx</span>
          <span class="min-w-0 break-words">{{ line.text }}</span>
        </div>
        <p v-if="scrollbackLines.length === 0" class="px-3 py-4 text-sm text-muted">
          Connect and call a station to see link traffic here.
        </p>
      </div>
      <form class="flex shrink-0 gap-2" @submit.prevent="onSend">
        <UInput v-model="line" class="flex-1 font-mono" placeholder="Line to send" :disabled="!terminal.canSend" />
        <UButton type="submit" label="Send" :disabled="!terminal.canSend" />
        <UButton color="neutral" variant="ghost" label="Clear" @click="props.cardId && packet.clearScrollback(props.cardId)" />
      </form>
      </div>
    </div>
  </div>
</template>
