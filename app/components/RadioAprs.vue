<script setup lang="ts">
import type { TabsItem } from '@nuxt/ui';
import { useFixedVirtualRows } from '~/composables/useFixedVirtualRows';
import { aprsPanelTabs } from '~/utils/aprs-panels';
import { canonicalAx25Call, encodeAx25Ui, formatAx25Call } from '~/utils/aprs-ax25';
import { APRS_MAP_EXAMPLE_TEXT } from '~/utils/aprs-map-example';
import {
  APRS_STATION_DIGI_MARKER_COLOR,
  APRS_STATION_DIRECT_MARKER_COLOR,
  aprsHeardBadgeText,
  aprsHeardDetailPrimary,
  aprsHeardDetailSecondary,
  aprsStationPassesDirectOnlyFilter,
} from '~/utils/aprs-heard';
import {
  APRS_OWN_BEACON_MARKER_COLOR,
  APRS_OWN_BEACON_RING_COLOR,
  APRS_STATION_SELECTED_COLOR,
  APRS_STATION_SENT_MARKER_COLOR,
  aprsMapCaption,
  aprsMapHelpText,
  aprsMapDetailsCall,
  aprsMapDismissSelection,
  aprsMapSelectedCallAfterListChange,
  aprsMapFeatures,
  aprsMapOwnBeaconFeature,
  aprsMapUnlocatedCount,
  resolveAprsMapOwnBeaconPosition,
} from '~/utils/aprs-map';
import { aprsReceiveProfile } from '~/utils/aprs-capability';
import { aprsWeatherLines, formatAprsHeardAt } from '~/utils/aprs-display';
import { callsignError } from '~/utils/aprs-message';
import type { AprsConnectionMode } from '~/utils/aprs-connection';
import { APRS_HOST_TRACE_FIXTURE, formatTrace, serialEventHeadline, serialTranscript } from '~/utils/aprs-serial-trace';
import { aprsMyCallField } from '~/utils/aprs-my-call';
import { landingDevFixture } from '~/utils/landing-dev-fixture';
import { landingFixtureEnabled } from '~/utils/landing-fixture-guard';
import { useLandingReady } from '~/composables/useLandingReady';
import { useScrolledShadow } from '~/composables/useScrolledShadow';

const props = defineProps<{
  cardId?: string;
  model?: string;
  radioName?: string;
}>();

const { snapshots, watchCard, receiveText, ingestAx25Ui, clear } = useAprs();
const { panels: developerPanels } = useDeveloperPanels();
const host = useAprsHost();
const { requestedModes } = useAprsTncMode();
const { radioById, rememberAprsMyCall } = useSavedRadios();
const { store: antennaStore } = useStationAntennas();
const { configurations } = useRadio();
const { choiceForRadio, identityFor } = useOperatorLicense();
const route = useRoute();
const landingFixture = computed(() => landingFixtureEnabled(import.meta.dev, route.query.fixture));
const examplePackets = computed(() => import.meta.dev && route.query.fixture === 'aprs-map');
const landingPackets = computed(() => landingFixture.value);
const kissFixture = computed(() => import.meta.dev && route.query.fixture === 'aprs-kiss-feed');
const traceFixture = computed(() => import.meta.dev && route.query.fixture === 'aprs-host-trace');
const tncPreview = computed(() => {
  if (!import.meta.dev || route.query.fixture !== 'aprs-tnc-badge') {
    return undefined;
  }

  return typeof route.query.tnc === 'string' ? route.query.tnc : 'confirmed';
});
const activeTab = ref('stations');
const aprsMap = useTemplateRef('aprsMap');
const selectedCall = ref<string | undefined>();
const detailsCall = ref<string | undefined>();
const stationScroller = useTemplateRef<HTMLElement>('stationScroller');
const logScroller = useTemplateRef<HTMLElement>('logScroller');
const contentPane = useTemplateRef<HTMLElement>('contentPane');
const { scrolled, onScroll } = useScrolledShadow(contentPane);

if (props.cardId) {
  watchCard(props.cardId);
  host.watchCard(props.cardId);
}

const savedRadio = computed(() => radioById(props.cardId));
const profile = computed(() => {
  const config = configurations.value.find((item) => String(item.id.model) === props.model);

  return aprsReceiveProfile({ config, model: props.model, name: props.radioName ?? savedRadio.value?.name });
});

const snapshot = computed(() => (props.cardId ? snapshots.value[props.cardId] : undefined));
const hostSnapshot = computed(() => (props.cardId ? host.snapshots.value[props.cardId] : undefined));
const traceLines = computed(() => (traceFixture.value ? APRS_HOST_TRACE_FIXTURE : (hostSnapshot.value?.trace ?? [])));
const traceText = computed(() => formatTrace(traceLines.value));
const transcript = computed(() => serialTranscript(traceLines.value));
const showTraceHex = ref(false);
const isConnected = computed(() => snapshot.value?.connected === true || tncPreview.value === 'monitor');
const kissListening = computed(() => hostSnapshot.value?.connected === true || (tncPreview.value !== undefined && tncPreview.value !== 'monitor'));
const operatorCall = computed(() => identityFor(choiceForRadio(savedRadio.value)).callSign);
const mine = ref(aprsMyCallField(savedRadio.value?.aprsMyCall, operatorCall.value));
const mineError = computed(() => callsignError(mine.value));

if (props.cardId) {
  host.setIdentity(props.cardId, mine.value);
}

const landingAprsPacketsSeeded = ref(false);

function seedLandingAprsPackets(): void {
  if (!landingPackets.value || !props.cardId || landingAprsPacketsSeeded.value) {
    return;
  }

  landingAprsPacketsSeeded.value = true;
  receiveText(props.cardId, `${landingDevFixture().aprsPacketText}\n`);
  mine.value = 'N0CALL';
  host.setIdentity(props.cardId, 'N0CALL');
}

watch(
  () => props.cardId,
  () => {
    seedLandingAprsPackets();
  },
  { immediate: true },
);

onMounted(() => {
  aprsNowTimer = setInterval(() => {
    aprsNowMs.value = Date.now();
  }, 60_000);

  if (examplePackets.value && props.cardId) {
    receiveText(props.cardId, `${APRS_MAP_EXAMPLE_TEXT}\n`);
  }

  seedLandingAprsPackets();

  if (!kissFixture.value || !props.cardId) {
    return;
  }

  const source = canonicalAx25Call('K5KTF-4');
  const via = canonicalAx25Call('WIDE1-1');
  const frame = source && via ? encodeAx25Ui(source, '!3031.12NI09752.74W&K5KTF TX/RX-iGate', [via]) : undefined;

  if (frame) {
    ingestAx25Ui(props.cardId, frame);
  }
});

const mineInput = useTemplateRef<{ inputRef?: HTMLInputElement }>('mineInput');
const selectedMode = computed<AprsConnectionMode>(() => {
  const chosen = props.cardId ? requestedModes.value[props.cardId] : undefined;

  if (chosen) {
    return chosen;
  }

  return profile.value?.host ? 'host' : 'passive';
});
const activeMode = computed<AprsConnectionMode>(() => {
  if (kissListening.value) {
    return 'host';
  }

  if (isConnected.value) {
    return 'passive';
  }

  return selectedMode.value;
});
const stations = computed(() => snapshot.value?.stations ?? []);
const log = computed(() => snapshot.value?.log ?? []);
const aprsNowMs = ref(Date.now());
const directOnlyFilter = ref(false);

let aprsNowTimer: ReturnType<typeof setInterval> | undefined;

onBeforeUnmount(() => {
  if (aprsNowTimer !== undefined) {
    clearInterval(aprsNowTimer);
  }
});

const filteredStations = computed(() => {
  if (!directOnlyFilter.value) {
    return stations.value;
  }

  return stations.value.filter((station) => aprsStationPassesDirectOnlyFilter(station, aprsNowMs.value));
});

const selected = computed(() => {
  if (!selectedCall.value) {
    return undefined;
  }

  const pool = directOnlyFilter.value ? filteredStations.value : stations.value;

  return pool.find((station) => station.callsign === selectedCall.value);
});
const stationCount = computed(() => filteredStations.value.length);
const heardDetailPrimary = computed(() => (selected.value ? aprsHeardDetailPrimary(selected.value, aprsNowMs.value) : undefined));
const heardDetailSecondary = computed(() => (selected.value ? aprsHeardDetailSecondary(selected.value, aprsNowMs.value) : undefined));
const logCount = computed(() => log.value.length);
const { virtualRows: stationRows, paddingTop: stationPadTop, paddingBottom: stationPadBottom } = useFixedVirtualRows(
  stationCount,
  stationScroller,
  56,
);
const { virtualRows: logRows, paddingTop: logPadTop, paddingBottom: logPadBottom } = useFixedVirtualRows(logCount, logScroller, 24);

const tabs = computed<TabsItem[]>(() => aprsPanelTabs(developerPanels.value.aprsRawLog).map((tab) => ({ ...tab })));

watch(activeTab, () => {
  void nextTick(onScroll);
});

watch(
  () => route.query.aprs,
  (view) => {
    if (!landingFixture.value) {
      return;
    }

    if (view === 'map') {
      activeTab.value = 'map';
    } else if (view === 'messages') {
      activeTab.value = 'messages';
    }
  },
  { immediate: true },
);

const landingBeacon = computed(() => (landingFixture.value ? landingDevFixture().aprsBeacon : undefined));

const ownMapBeacon = computed(() =>
  resolveAprsMapOwnBeaconPosition(mine.value, landingBeacon.value ?? savedRadio.value?.aprsBeacon, antennaStore.value),
);
const heardPlottedCount = computed(() => aprsMapFeatures(filteredStations.value, undefined, aprsNowMs.value).features.length);
const hasOwnMapBeacon = computed(() => aprsMapOwnBeaconFeature(ownMapBeacon.value) !== undefined);
const plottedCount = computed(() => heardPlottedCount.value + (hasOwnMapBeacon.value ? 1 : 0));
const unlocatedCount = computed(() => aprsMapUnlocatedCount(filteredStations.value));
const mapCaptionInput = computed(() => ({
  plottedCount: plottedCount.value,
  heardPlottedCount: heardPlottedCount.value,
  hasOwnBeacon: hasOwnMapBeacon.value,
  unlocatedCount: unlocatedCount.value,
}));

const mapCaption = computed(() => aprsMapCaption(mapCaptionInput.value));

const mapHelp = computed(() => aprsMapHelpText(mapCaptionInput.value));

const landingAprsMessagesReady = useState('landing-aprs-messages-ready', () => false);
const landingAprsMapIdle = useState('landing-aprs-map-idle', () => false);

watch(
  () => [landingFixture.value, activeTab.value, heardPlottedCount.value, hasOwnMapBeacon.value] as const,
  ([landing, tab, plotted]) => {
    if (!landing || tab !== 'map' || plotted < 4) {
      landingAprsMapIdle.value = false;
      return;
    }

    nextTick(() => {
      aprsMap.value?.fit();
    });
  },
);

useLandingReady(
  () => (route.query.aprs === 'messages' ? 'aprs-messages' : 'aprs-map'),
  () => {
    if (!landingFixture.value) {
      return false;
    }

    if (route.query.aprs === 'messages') {
      return landingAprsMessagesReady.value;
    }

    return activeTab.value === 'map' && heardPlottedCount.value >= 4 && hasOwnMapBeacon.value && landingAprsMapIdle.value;
  },
);

const detectFailure = computed(() => {
  const detail = hostSnapshot.value?.detectDetail ?? '';
  const setup = profile.value?.host?.setup ?? [];
  const recovery = profile.value?.host?.recovery ?? [];
  return [detail, ...setup, ...recovery].filter((line) => line.length > 0).join(' ');
});
const failureHeadline = computed(() => serialEventHeadline(hostSnapshot.value?.detectDetail ?? 'The TNC is not answering'));
const traceCounters = computed(() => {
  const snap = hostSnapshot.value;

  if (!snap) {
    return '';
  }

  const dropped = snap.traceDropped > 0 ? ` · dropped ${snap.traceDropped}` : '';

  return `RX ${snap.rxBytes} B in ${snap.rxChunks} · text ${snap.commandTextBytes} · KISS ${snap.frames} · written ${snap.bytesWritten} · held ${snap.incompleteBytes} · invalid ${snap.invalidBytes}${dropped}`;
});

const weather = computed(() => (selected.value?.weather ? aprsWeatherLines(selected.value.weather.value) : []));

watch(
  () => [props.cardId, profile.value?.host?.link] as const,
  () => {
    if (!props.cardId) {
      return;
    }

    host.setHostLink(props.cardId, profile.value?.host?.link);
  },
  { immediate: true },
);

watch([stations, directOnlyFilter, aprsNowMs], () => {
  const rows = filteredStations.value;
  detailsCall.value = aprsMapDetailsCall(detailsCall.value, {
    type: 'retain',
    callsigns: rows.map((station) => station.callsign),
  });

  selectedCall.value = aprsMapSelectedCallAfterListChange(
    selectedCall.value,
    rows.map((station) => station.callsign),
  );
});

const ackCall = computed(() => {
  const call = canonicalAx25Call(mine.value);

  return call ? formatAx25Call(call) : undefined;
});
const ackDetail = computed(() => {
  if (!ackCall.value) {
    return 'Off until My callsign is set. Not a read receipt.';
  }

  const live = kissListening.value ? '' : ' Resets each Connect.';

  return hostSnapshot.value?.ackOptIn
    ? `On for ${ackCall.value}. Answers later messages to that callsign only.${live}`
    : `Off for ${ackCall.value}. Turn on to send acks to later matching traffic.${live}`;
});

function onMine(value: string | number): void {
  const text = String(value);
  mine.value = text;

  if (!props.cardId) {
    return;
  }

  host.setIdentity(props.cardId, text);

  if (!landingFixture.value) {
    rememberAprsMyCall(props.cardId, text);
  }
}

function focusMineCallsign(): void {
  mineInput.value?.inputRef?.focus();
}

function onAck(next: boolean): void {
  if (!props.cardId) {
    return;
  }

  host.setAckOptIn(props.cardId, Boolean(next));
}

watch(kissListening, (open) => {
  if (open && props.cardId && mine.value) {
    host.setIdentity(props.cardId, mine.value);
  }
});

function selectStation(callsign: string | undefined): void {
  if (!callsign) {
    return;
  }

  selectedCall.value = callsign;
  detailsCall.value = aprsMapDetailsCall(detailsCall.value, { type: 'choose', callsign });
  aprsMap.value?.focus(callsign);
}

function dismissMapDetails(): void {
  const next = aprsMapDismissSelection(detailsCall.value);
  selectedCall.value = next.selectedCall;
  detailsCall.value = next.detailsCall;
}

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

  clear(props.cardId);
  selectedCall.value = undefined;
  detailsCall.value = undefined;
}
</script>

<template>
  <!-- -mx-4 and -mt-2 cancel the workspace tab content padding and UTabs gap. -->
  <div class="flex min-h-0 flex-1 flex-col overflow-hidden -mx-4 -mt-2">
    <AprsConnectionBar
      v-model:tab="activeTab"
      :card-id="cardId"
      :model="model"
      :radio-name="radioName"
      :tabs="tabs"
      :scrolled="scrolled"
    />
    <div
      ref="contentPane"
      class="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 pt-3"
      @scroll.passive="onScroll"
    >
      <div v-if="activeMode === 'host'" class="mb-2 flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2">
      <UFormField label="My callsign" :error="mineError" class="w-40">
        <UInput ref="mineInput" :model-value="mine" class="w-full" placeholder="N0CALL" autocapitalize="characters" @update:model-value="onMine" />
      </UFormField>
      <USwitch
        :model-value="hostSnapshot?.ackOptIn === true"
        label="Automatically acknowledge messages addressed to my callsign"
        :description="ackDetail"
        @update:model-value="onAck"
      />
      </div>
      <AprsBeacon v-if="activeMode === 'host'" :card-id="cardId" :mine="mine" class="mb-2 shrink-0" />

      <UAlert
      v-if="tncPreview"
      color="neutral"
      variant="subtle"
      icon="i-lucide-tags"
      title="Fixture TNC mode"
      description="The mode pill is sample detection state. No port was opened and nothing was written."
      class="mb-2 shrink-0"
      />

      <UAlert
      v-if="examplePackets"
      color="neutral"
      variant="subtle"
      icon="i-lucide-map"
      title="Example packets"
      :description="`These stations are sample monitor lines for the map layout, not a live radio. ${profile?.monitorNote ?? ''}`"
      class="mb-2 shrink-0"
      />

      <UAlert
      v-if="hostSnapshot?.detectPhase === 'failed'"
      color="warning"
      variant="subtle"
      icon="i-lucide-radio"
      :title="failureHeadline"
      class="mb-2 shrink-0"
      >
      <template #description>
        <UCollapsible :unmount-on-hide="false">
          <UButton color="neutral" variant="ghost" size="xs" label="Details" trailing-icon="i-lucide-chevron-down" />
          <template #content>
            <p class="mt-2 text-sm whitespace-pre-wrap">{{ detectFailure }}</p>
          </template>
        </UCollapsible>
      </template>
      </UAlert>

      <UAlert
      v-if="snapshot?.error || hostSnapshot?.error"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      title="APRS COM"
      :description="hostSnapshot?.error ?? snapshot?.error"
      class="mb-2 shrink-0"
      />

      <div v-show="activeTab === 'stations'" class="flex min-h-0 flex-1 flex-col overflow-hidden">
        <div class="@container flex min-h-0 flex-1 flex-col overflow-hidden pb-2">
          <div class="flex min-h-0 flex-1 flex-col @min-[42rem]:flex-row">
            <div
              ref="stationScroller"
              class="max-h-72 min-h-0 shrink-0 overflow-auto border-b border-default @min-[42rem]:max-h-none @min-[42rem]:w-80 @min-[42rem]:self-stretch @min-[42rem]:border-r @min-[42rem]:border-b-0"
              @scroll.passive="onScroll"
            >
              <div class="flex flex-wrap items-center justify-between gap-2 px-2 pb-2">
                <UCheckbox v-model="directOnlyFilter" label="Direct only" />
              </div>
              <p v-if="stations.length === 0" class="px-1 py-6 text-sm text-muted">
                No stations yet.
              </p>
              <p v-else-if="filteredStations.length === 0" class="px-1 py-6 text-sm text-muted">
                No stations heard direct.
              </p>
              <div v-else :style="{ paddingTop: `${stationPadTop}px`, paddingBottom: `${stationPadBottom}px` }">
                <button
                  v-for="row in stationRows"
                  :key="filteredStations[row.index]?.callsign ?? row.key"
                  type="button"
                  class="flex h-14 w-full flex-col justify-center gap-0.5 border-b border-default px-2 text-left"
                  :class="selected?.callsign === filteredStations[row.index]?.callsign ? 'bg-elevated' : ''"
                  :aria-current="selected?.callsign === filteredStations[row.index]?.callsign ? 'true' : undefined"
                  @click="selectStation(filteredStations[row.index]?.callsign)"
                >
                  <template v-if="filteredStations[row.index]">
                    <span class="flex items-baseline justify-between gap-2">
                      <span class="flex min-w-0 items-baseline gap-1.5">
                        <span class="truncate font-mono text-sm text-highlighted">{{ filteredStations[row.index]!.callsign }}</span>
                        <span
                          v-if="aprsHeardBadgeText(filteredStations[row.index]!, aprsNowMs)"
                          class="shrink-0 rounded px-1 py-0.5 text-[10px] font-medium text-muted ring-1 ring-default"
                        >
                          {{ aprsHeardBadgeText(filteredStations[row.index]!, aprsNowMs) }}
                        </span>
                      </span>
                      <span class="shrink-0 text-xs text-muted">{{ formatAprsHeardAt(filteredStations[row.index]!.lastHeardAt) }}</span>
                    </span>
                    <span class="truncate text-xs text-muted">
                      {{ filteredStations[row.index]!.position?.value.label ?? 'No position in the packets decoded so far' }}
                    </span>
                  </template>
                </button>
              </div>
            </div>
            <div class="min-h-0 flex-1 overflow-auto px-1 py-3 @min-[42rem]:px-4">
              <h3 class="mb-3 text-sm font-medium text-highlighted">Station details</h3>
              <p v-if="!selected" class="text-sm text-muted">Select a station after a packet is decoded.</p>
              <dl v-else class="grid max-w-3xl grid-cols-[10rem_1fr] gap-x-3 gap-y-2 text-sm">
                <dt class="text-muted">Callsign</dt>
                <dd class="font-mono text-highlighted">{{ selected.callsign }}</dd>
                <dt class="text-muted">Last heard</dt>
                <dd>{{ formatAprsHeardAt(selected.lastHeardAt) }}</dd>
                <template v-if="heardDetailPrimary">
                  <dt class="text-muted">Heard</dt>
                  <dd>{{ heardDetailPrimary }}</dd>
                </template>
                <template v-if="heardDetailSecondary">
                  <dt class="text-muted">&nbsp;</dt>
                  <dd class="text-muted">{{ heardDetailSecondary }}</dd>
                </template>
                <dt class="text-muted">Packets</dt>
                <dd>{{ selected.packetCount }}</dd>
                <template v-if="selected.position">
                  <dt class="text-muted">Position</dt>
                  <dd>
                    {{ selected.position.value.label }}
                    <span class="text-muted">· {{ formatAprsHeardAt(selected.position.heardAt) }}</span>
                  </dd>
                </template>
                <template v-if="selected.courseDegrees">
                  <dt class="text-muted">Course</dt>
                  <dd>{{ selected.courseDegrees.value }}° · {{ formatAprsHeardAt(selected.courseDegrees.heardAt) }}</dd>
                </template>
                <template v-if="selected.speedKnots">
                  <dt class="text-muted">Speed</dt>
                  <dd>{{ selected.speedKnots.value.toFixed(0) }} kn · {{ formatAprsHeardAt(selected.speedKnots.heardAt) }}</dd>
                </template>
                <template v-if="selected.altitude">
                  <dt class="text-muted">Altitude</dt>
                  <dd>{{ selected.altitude.value }} · {{ formatAprsHeardAt(selected.altitude.heardAt) }}</dd>
                </template>
                <template v-if="selected.positionComment">
                  <dt class="text-muted">Position comment</dt>
                  <dd>{{ selected.positionComment.value }}</dd>
                </template>
                <template v-if="selected.comment">
                  <dt class="text-muted">Comment</dt>
                  <dd class="whitespace-pre-wrap">{{ selected.comment.value }}</dd>
                </template>
                <template v-if="selected.message">
                  <dt class="text-muted">Message</dt>
                  <dd>
                    <span class="font-mono">{{ selected.message.value.addressee }}</span>
                    · {{ selected.message.value.kind }} · {{ selected.message.value.text }}
                    <span class="text-muted">· {{ formatAprsHeardAt(selected.message.heardAt) }}</span>
                  </dd>
                </template>
                <template v-if="selected.statusText">
                  <dt class="text-muted">Status</dt>
                  <dd>{{ selected.statusText.value }}</dd>
                </template>
                <template v-if="weather.length > 0 && selected.weather">
                  <dt class="text-muted">Weather</dt>
                  <dd>
                    <p v-for="line in weather" :key="line">{{ line }}</p>
                    <p class="text-muted">{{ formatAprsHeardAt(selected.weather.heardAt) }}</p>
                  </dd>
                </template>
                <template v-if="selected.reportedName">
                  <dt class="text-muted">Reported object</dt>
                  <dd>
                    {{ selected.reportedName.value }}
                    <template v-if="selected.reportedPosition"> · {{ selected.reportedPosition.value.label }}</template>
                  </dd>
                </template>
                <template v-if="selected.lastPacket.packetTime">
                  <dt class="text-muted">Packet time</dt>
                  <dd>{{ selected.lastPacket.packetTime }}</dd>
                </template>
                <template v-if="selected.lastPacket.unsupportedReason">
                  <dt class="text-muted">Not decoded</dt>
                  <dd>{{ selected.lastPacket.unsupportedReason }}</dd>
                </template>
                <dt class="text-muted">Latest raw</dt>
                <dd class="font-mono text-xs break-all">{{ selected.lastPacket.raw }}</dd>
              </dl>
            </div>
          </div>
        </div>
      </div>

      <div v-show="activeTab === 'map'" class="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden pb-2">
          <div class="flex shrink-0 flex-wrap items-center justify-between gap-2">
            <p class="flex min-w-0 items-center gap-1 text-xs text-muted">
              <span>{{ mapCaption }}</span>
              <HelpTooltip :text="mapHelp" />
            </p>
            <UButton
              icon="i-lucide-locate"
              color="neutral"
              variant="outline"
              size="sm"
              label="Fit stations"
              :disabled="plottedCount === 0"
              @click="aprsMap?.fit()"
            />
          </div>
          <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
            <span class="font-medium text-muted">Heard</span>
            <span class="inline-flex items-center gap-1.5">
              <span class="aprs-map__swatch" :style="{ backgroundColor: APRS_STATION_DIRECT_MARKER_COLOR }" />
              Direct
            </span>
            <span class="inline-flex items-center gap-1.5">
              <span class="aprs-map__swatch" :style="{ backgroundColor: APRS_STATION_DIGI_MARKER_COLOR }" />
              Via digipeater
            </span>
            <span class="inline-flex items-center gap-1.5">
              <span class="aprs-map__swatch" :style="{ backgroundColor: APRS_STATION_SENT_MARKER_COLOR }" />
              Sent
            </span>
            <span class="inline-flex items-center gap-1.5">
              <span class="aprs-map__swatch" :style="{ backgroundColor: APRS_STATION_SELECTED_COLOR }" />
              Selected
            </span>
            <span v-if="hasOwnMapBeacon" class="inline-flex items-center gap-1.5">
              <span
                class="aprs-map__swatch aprs-map__swatch--beacon"
                :style="{ backgroundColor: APRS_OWN_BEACON_MARKER_COLOR, boxShadow: `0 0 0 2px ${APRS_OWN_BEACON_RING_COLOR}` }"
              />
              My beacon
            </span>
          </div>
          <AprsMap
            ref="aprsMap"
            class="min-h-64 flex-1"
            :stations="filteredStations"
            :selected-call="selectedCall"
            :details-call="detailsCall"
            :own-beacon="ownMapBeacon"
            :now-ms="aprsNowMs"
            @select="selectStation"
            @dismiss="dismissMapDetails"
          />
          <p v-if="plottedCount === 0" class="shrink-0 text-sm text-muted">
            No decoded positions yet. Stations without a position stay in the list.
          </p>
      </div>

      <div v-show="activeTab === 'messages'" class="flex min-h-0 flex-1 flex-col overflow-hidden">
        <AprsMessages :card-id="cardId" :mine="mine" @focus-mine="focusMineCallsign" />
      </div>

      <div v-show="activeTab === 'log'" class="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden pb-2">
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
    </div>
  </div>
</template>

<style scoped>
.aprs-map__swatch {
  display: inline-block;
  height: 0.65rem;
  width: 0.65rem;
  border-radius: 9999px;
  border: 1px solid rgb(255 255 255 / 0.9);
}

.aprs-map__swatch--beacon {
  height: 0.75rem;
  width: 0.75rem;
}
</style>
