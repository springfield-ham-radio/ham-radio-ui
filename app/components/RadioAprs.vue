<script setup lang="ts">
import type { TabsItem } from '@nuxt/ui';
import { useFixedVirtualRows } from '~/composables/useFixedVirtualRows';
import { APRS_PANEL_TABS } from '~/utils/aprs-panels';
import { canonicalAx25Call, encodeAx25Ui, formatAx25Call } from '~/utils/aprs-ax25';
import { APRS_MAP_EXAMPLE_TEXT } from '~/utils/aprs-map-example';
import {
  APRS_STATION_DIGI_MARKER_COLOR,
  APRS_STATION_DIRECT_MARKER_COLOR,
  aprsHeardBadgeText,
  aprsHeardDetailPrimary,
  aprsHeardDetailSecondary,
  APRS_STATION_STALE_OPACITY,
  isAprsStationStale,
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
import { aprsWeatherLines } from '~/utils/aprs-display';
import { callsignError } from '~/utils/aprs-message';
import type { AprsConnectionMode } from '~/utils/aprs-connection';
import { serialEventHeadline } from '~/utils/aprs-serial-trace';
import { radioErrorReportFromMessage } from '~/utils/serial-connection-diagnosis';
import { aprsMyCallField } from '~/utils/aprs-my-call';
import { landingDevFixture } from '~/utils/landing-dev-fixture';
import { landingFixtureEnabled } from '~/utils/landing-fixture-guard';
import { useAprsSharedStations } from '~/composables/useAprsShared';
import { useLandingReady } from '~/composables/useLandingReady';
import { readAprsStationSettings } from '~/utils/aprs-station-settings';
import { useScrolledShadow } from '~/composables/useScrolledShadow';
import { useAprsBeaconActions } from '~/composables/useAprsBeaconActions';
import {
  aprsCommentFrequencyHz,
  aprsRawSegments,
  formatAprsCoordinates,
} from '~/utils/aprs-inspector';
import {
  aprsHopCount,
  aprsHeardStatusForRow,
  aprsRelativeAgeMinutes,
  aprsStaleBadgeVisible,
  filterAprsStations,
  type AprsStationFilterChip,
} from '~/utils/aprs-station-filter';

const props = defineProps<{
  cardId?: string;
  model?: string;
  radioName?: string;
}>();

const { snapshots, watchCard, receiveText, ingestAx25Ui } = useAprs();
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
const sharedStations = useAprsSharedStations();
const stations = computed(() => sharedStations.value);
const aprsNowMs = ref(Date.now());
const stationQuery = ref('');
const stationFilterChip = ref<AprsStationFilterChip>('all');

const filterChipItems: Array<{ label: string; value: AprsStationFilterChip }> = [
  { label: 'All', value: 'all' },
  { label: 'Direct', value: 'direct' },
  { label: 'Digi', value: 'digi' },
  { label: 'WX', value: 'wx' },
];

const { lastBeaconLabel } = useAprsBeaconActions(toRef(props, 'cardId'), mine);

watch(stations, (list) => {
  if (selectedCall.value && !list.some((station) => station.callsign === selectedCall.value)) {
    selectedCall.value = undefined;
    detailsCall.value = undefined;
  }
});

let aprsNowTimer: ReturnType<typeof setInterval> | undefined;

onBeforeUnmount(() => {
  if (aprsNowTimer !== undefined) {
    clearInterval(aprsNowTimer);
  }
});

const filteredStations = computed(() =>
  filterAprsStations(stations.value, {
    query: stationQuery.value,
    chip: stationFilterChip.value,
    nowMs: aprsNowMs.value,
  }),
);

const selected = computed(() => {
  if (!selectedCall.value) {
    return undefined;
  }

  return filteredStations.value.find((station) => station.callsign === selectedCall.value)
    ?? stations.value.find((station) => station.callsign === selectedCall.value);
});
const selectedRawSegments = computed(() =>
  selected.value ? aprsRawSegments(selected.value.lastPacket.raw) : [],
);
const selectedCommentFrequencyHz = computed(() => aprsCommentFrequencyHz(selected.value?.comment?.value));
const selectedCoordinates = computed(() => (selected.value ? formatAprsCoordinates(selected.value) : undefined));
const selectedHeardStatus = computed(() =>
  selected.value ? aprsHeardStatusForRow(selected.value, aprsNowMs.value) : undefined,
);
const stationCount = computed(() => filteredStations.value.length);
const heardDetailPrimary = computed(() => (selected.value ? aprsHeardDetailPrimary(selected.value, aprsNowMs.value) : undefined));
const heardDetailSecondary = computed(() => (selected.value ? aprsHeardDetailSecondary(selected.value, aprsNowMs.value) : undefined));
const { virtualRows: stationRows, paddingTop: stationPadTop, paddingBottom: stationPadBottom } = useFixedVirtualRows(
  stationCount,
  stationScroller,
  56,
);
const tabs = computed<TabsItem[]>(() => APRS_PANEL_TABS.map((tab) => ({ ...tab })));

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
  resolveAprsMapOwnBeaconPosition(
    mine.value,
    landingBeacon.value ?? savedRadio.value?.aprsBeacon,
    antennaStore.value,
    savedRadio.value?.stationId,
  ),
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

const aprsSettingsRevision = useState('aprs-station-settings-revision', () => 0);

const mapHelp = computed(() => {
  void aprsSettingsRevision.value;
  return aprsMapHelpText(mapCaptionInput.value, readAprsStationSettings(localStorage));
});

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

const aprsComErrorReport = computed(() => {
  const message = hostSnapshot.value?.error ?? snapshot.value?.error;

  if (!message) {
    return undefined;
  }

  return radioErrorReportFromMessage(message, {
    operation: 'aprs',
    step: 'connect',
    port: hostSnapshot.value?.path,
  });
});

const detectFailureReport = computed(() => {
  if (hostSnapshot.value?.detectPhase !== 'failed') {
    return undefined;
  }

  const detail = hostSnapshot.value.detectDetail ?? '';

  if (detail.trim().length === 0) {
    return undefined;
  }

  return radioErrorReportFromMessage(detail, {
    operation: 'aprs',
    step: 'detect',
    port: hostSnapshot.value.path,
  });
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

watch([stations, stationQuery, stationFilterChip, aprsNowMs], () => {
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

</script>

<template>
  <!-- -mx-4 and -mt-2 cancel the workspace tab content padding and UTabs gap. -->
  <div class="flex min-h-0 flex-1 flex-col overflow-hidden -mx-4 -mt-2">
    <AprsConnectionBar
      v-model:tab="activeTab"
      :tabs="tabs"
      :scrolled="scrolled"
    >
      <template v-if="kissListening && lastBeaconLabel !== 'Last —'" #identity>
        <RadioStatusPill kind="neutral" :label="lastBeaconLabel" />
      </template>
    </AprsConnectionBar>
    <div
      ref="contentPane"
      class="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 pt-3"
      @scroll.passive="onScroll"
    >
      <div v-if="activeMode === 'host'" class="@container mb-2 shrink-0">
        <div class="grid gap-2 @min-[42rem]:grid-cols-2">
          <div class="rounded-md border border-default p-2">
            <h3 class="mb-2 text-sm font-medium text-highlighted">My station</h3>
            <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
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
          </div>
          <AprsBeacon :card-id="cardId" :mine="mine" class="shrink-0" />
        </div>
      </div>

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
        <SerialConnectionDiagnosisBlock v-if="detectFailureReport" :report="detectFailureReport" />
      </template>
      </UAlert>

      <UAlert
      v-if="snapshot?.error || hostSnapshot?.error"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      title="APRS COM"
      class="mb-2 shrink-0"
      >
      <template #description>
        <p class="text-sm">{{ hostSnapshot?.error ?? snapshot?.error }}</p>
        <SerialConnectionDiagnosisBlock v-if="aprsComErrorReport" :report="aprsComErrorReport" />
      </template>
      </UAlert>

      <div v-show="activeTab === 'stations'" class="flex min-h-0 flex-1 flex-col overflow-hidden">
        <div class="@container flex min-h-0 flex-1 flex-col overflow-hidden pb-2">
          <div class="flex min-h-0 flex-1 flex-col @min-[42rem]:flex-row">
            <div
              ref="stationScroller"
              class="max-h-72 min-h-0 shrink-0 overflow-auto border-b border-default @min-[42rem]:max-h-none @min-[42rem]:w-80 @min-[42rem]:self-stretch @min-[42rem]:border-r @min-[42rem]:border-b-0"
              @scroll.passive="onScroll"
            >
              <div class="flex flex-col gap-2 border-b border-default px-2 py-2">
                <UInput
                  v-model="stationQuery"
                  placeholder="Filter stations…"
                  icon="i-lucide-search"
                  size="sm"
                  class="w-full"
                  autocapitalize="characters"
                />
                <UiSegmented
                  v-model="stationFilterChip"
                  :items="filterChipItems"
                  aria-label="APRS station filters"
                />
              </div>
              <p v-if="stations.length === 0" class="px-1 py-6 text-sm text-muted">
                No stations yet.
              </p>
              <p v-else-if="filteredStations.length === 0" class="px-1 py-6 text-sm text-muted">
                No stations match this filter.
              </p>
              <div v-else :style="{ paddingTop: `${stationPadTop}px`, paddingBottom: `${stationPadBottom}px` }">
                <button
                  v-for="row in stationRows"
                  :key="filteredStations[row.index]?.callsign ?? row.key"
                  type="button"
                  class="flex h-14 w-full flex-col justify-center gap-0.5 border-b border-default px-2 text-left"
                  :class="selected?.callsign === filteredStations[row.index]?.callsign ? 'bg-elevated' : ''"
                  :style="
                    filteredStations[row.index]
                    && isAprsStationStale(filteredStations[row.index]!.lastHeardAt, aprsNowMs)
                    && selected?.callsign !== filteredStations[row.index]!.callsign
                      ? { opacity: APRS_STATION_STALE_OPACITY }
                      : undefined
                  "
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
                      <span class="shrink-0 text-xs tabular-nums text-muted">
                        {{ aprsRelativeAgeMinutes(filteredStations[row.index]!.lastHeardAt, aprsNowMs) }}m
                      </span>
                    </span>
                    <span class="truncate text-xs text-muted">
                      {{ filteredStations[row.index]!.position?.value.label ?? 'No position in the packets decoded so far' }}
                    </span>
                  </template>
                </button>
              </div>
            </div>
            <div class="min-h-0 flex-1 overflow-auto px-1 py-3 @min-[42rem]:px-4">
              <div class="mb-3 flex flex-wrap items-center gap-2">
                <h3 class="text-sm font-medium text-highlighted">Station details</h3>
                <RadioStatusPill
                  v-if="selectedHeardStatus === 'direct'"
                  kind="direct"
                  label="Direct"
                />
                <RadioStatusPill
                  v-else-if="selectedHeardStatus === 'digipeated'"
                  kind="hops"
                  :label="`${aprsHopCount(selected!)} hop${aprsHopCount(selected!) === 1 ? '' : 's'}`"
                />
                <RadioStatusPill
                  v-else-if="selectedHeardStatus === 'internet'"
                  kind="neutral"
                  label="Internet"
                />
                <RadioStatusPill
                  v-if="selected && aprsStaleBadgeVisible(selected, aprsNowMs)"
                  kind="stale"
                  label="Stale"
                />
              </div>
              <p v-if="!selected" class="text-sm text-muted">Select a station after a packet is decoded.</p>
              <dl v-else class="grid max-w-3xl grid-cols-[10rem_1fr] gap-x-3 gap-y-2 text-sm">
                <dt class="text-muted">Callsign</dt>
                <dd class="font-mono text-highlighted">{{ selected.callsign }}</dd>
                <template v-if="selectedCoordinates">
                  <dt class="text-muted">Coordinates</dt>
                  <dd>{{ selectedCoordinates }}</dd>
                </template>
                <template v-if="selectedCommentFrequencyHz">
                  <dt class="text-muted">Comment frequency</dt>
                  <dd class="font-mono tabular-nums">{{ (selectedCommentFrequencyHz / 1_000_000).toFixed(3) }} MHz</dd>
                </template>
                <dt class="text-muted">First heard</dt>
                <dd><TimeText :value="selected.firstHeardAt ?? selected.lastHeardAt" :seconds="true" /></dd>
                <dt class="text-muted">Last heard</dt>
                <dd><TimeText :value="selected.lastHeardAt" :seconds="true" /></dd>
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
                    <span class="text-muted">· <TimeText :value="selected.position.heardAt" :seconds="true" /></span>
                  </dd>
                </template>
                <template v-if="selected.courseDegrees">
                  <dt class="text-muted">Course</dt>
                  <dd>{{ selected.courseDegrees.value }}° · <TimeText :value="selected.courseDegrees.heardAt" :seconds="true" /></dd>
                </template>
                <template v-if="selected.speedKnots">
                  <dt class="text-muted">Speed</dt>
                  <dd>{{ selected.speedKnots.value.toFixed(0) }} kn · <TimeText :value="selected.speedKnots.heardAt" :seconds="true" /></dd>
                </template>
                <template v-if="selected.altitude">
                  <dt class="text-muted">Altitude</dt>
                  <dd>{{ selected.altitude.value }} · <TimeText :value="selected.altitude.heardAt" :seconds="true" /></dd>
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
                    <span class="text-muted">· <TimeText :value="selected.message.heardAt" :seconds="true" /></span>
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
                    <p class="text-muted"><TimeText :value="selected.weather.heardAt" :seconds="true" /></p>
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
                <dd>
                  <p class="v4-aprs-inspector-raw break-all">
                    <span
                      v-for="(segment, index) in selectedRawSegments"
                      :key="index"
                      :class="{
                        'v4-aprs-inspector-raw__src': segment.tone === 'src',
                        'v4-aprs-inspector-raw__dst': segment.tone === 'dst',
                        'v4-aprs-inspector-raw__path': segment.tone === 'path',
                      }"
                    >{{ segment.text }}</span>
                  </p>
                </dd>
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
