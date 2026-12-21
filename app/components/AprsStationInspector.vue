<script setup lang="ts">
import {
  aprsCommentFrequencyHz,
  aprsRawSegments,
  formatAprsCoordinates,
} from '~/utils/aprs-inspector';
import {
  aprsHopCount,
  aprsHeardStatusForRow,
  aprsStaleBadgeVisible,
  formatAprsAge,
} from '~/utils/aprs-station-filter';
import {
  aprsHeardHeroLabel,
  aprsInspectorSubtitle,
  aprsStationSummaryLine,
} from '~/utils/aprs-station-row';
import { aprsWeatherLines } from '~/utils/aprs-display';
import { APRS_MESSAGE_TEXT_MAX } from '~/utils/aprs-message';
import { aprsHopsLabel, aprsHopTone } from '~/utils/radio-status-pill';
import type { GeoPoint } from '@springfield/ham-radio-api';
import type { DistanceUnit } from '~/utils/trip-channels';
import type { AprsStation } from '~/utils/aprs-stations';

const props = defineProps<{
  station?: AprsStation;
  nowMs: number;
  ageNowMs: number;
  mine?: boolean;
  /** Undefined when VFO A can be tuned; otherwise the reason shown on the disabled button. */
  tuneBlock?: string;
  sending?: boolean;
  home?: GeoPoint;
  distanceUnit?: DistanceUnit;
  mineCall?: string;
}>();

const emit = defineEmits<{
  message: [callsign: string];
  quickMessage: [callsign: string, text: string];
  showOnMap: [callsign: string];
  logQso: [station: AprsStation];
  tuneFrequency: [frequencyHz: number];
}>();

const { settings: timeDisplay } = useTimeDisplay();

const rawSegments = computed(() => (props.station ? aprsRawSegments(props.station.lastPacket.raw) : []));
const coordinates = computed(() => (props.station ? formatAprsCoordinates(props.station) : undefined));
const commentFrequencyHz = computed(() => aprsCommentFrequencyHz(props.station?.comment?.value));
const heardStatus = computed(() => (props.station ? aprsHeardStatusForRow(props.station, props.nowMs) : undefined));
const hopCount = computed(() => (props.station ? aprsHopCount(props.station, props.nowMs) : 0));
const heroLabel = computed(() => (props.station ? aprsHeardHeroLabel(props.station, props.nowMs) : undefined));
const subtitle = computed(() =>
  props.station
    ? aprsInspectorSubtitle({
        station: props.station,
        home: props.home,
        mineCall: props.mineCall,
        distanceUnit: props.distanceUnit ?? 'mi',
        nowMs: props.ageNowMs,
        timeDisplay: timeDisplay.value,
      })
    : undefined,
);
const summaryLine = computed(() => (props.station ? aprsStationSummaryLine(props.station) : undefined));
const weather = computed(() => (props.station?.weather ? aprsWeatherLines(props.station.weather.value) : []));
const quickMessage = ref('');
const quickMessageTarget = computed(() => props.station?.callsign ?? '');
const toast = useToast();

watch(
  () => props.station?.callsign,
  () => {
    quickMessage.value = '';
  },
);

async function copyText(text: string | undefined, label: string): Promise<void> {
  if (!text || !import.meta.client) {
    return;
  }

  try {
    await navigator.clipboard.writeText(text);
    toast.add({ title: `${label} copied`, icon: 'i-lucide-clipboard-check' });
  } catch {
    toast.add({ title: `Could not copy ${label.toLowerCase()}`, color: 'error', icon: 'i-lucide-circle-alert' });
  }
}

function submitQuickMessage(): void {
  const text = quickMessage.value.trim();

  if (!quickMessageTarget.value || text.length === 0 || props.sending) {
    return;
  }

  emit('quickMessage', quickMessageTarget.value, text);
  quickMessage.value = '';
}
</script>

<template>
  <div v-if="!station" class="text-sm text-muted">
    Select a station after a packet is decoded.
  </div>
  <div v-else class="@container flex min-h-0 flex-1 flex-col gap-3">
  <header class="v4-radio-card-frame flex flex-col gap-2 p-3">
    <div class="flex flex-wrap items-start justify-between gap-2">
      <div class="min-w-0">
        <div class="flex flex-wrap items-center gap-2">
          <h3 class="truncate font-mono text-lg font-semibold text-highlighted">{{ station.callsign }}</h3>
          <RadioStatusPill v-if="mine" kind="beacon" label="Mine" />
        </div>
        <p v-if="heroLabel" class="mt-1 text-sm font-medium text-highlighted">{{ heroLabel }}</p>
        <p v-if="subtitle" class="mt-0.5 text-xs text-muted">{{ subtitle }}</p>
      </div>
      <div class="flex flex-wrap gap-1.5">
        <UButton size="xs" color="neutral" variant="outline" icon="i-lucide-message-square" label="Message" @click="emit('message', station.callsign)" />
        <UButton size="xs" color="neutral" variant="outline" icon="i-lucide-map" label="Show on map" :disabled="!station.position" @click="emit('showOnMap', station.callsign)" />
        <UButton size="xs" color="neutral" variant="outline" icon="i-lucide-book-open" label="Log QSO" @click="emit('logQso', station)" />
      </div>
    </div>
  </header>

  <div class="grid gap-2 @min-[36rem]:grid-cols-2 @min-[52rem]:grid-cols-4">
    <div class="v4-radio-card-frame p-2 text-xs">
      <p class="v4-radio-micro-label mb-1">Position</p>
      <p class="text-sm text-highlighted">{{ station.position?.value.label ?? '—' }}</p>
      <p v-if="coordinates" class="mt-1 tabular-nums text-muted">{{ coordinates }}</p>
    </div>
    <div class="v4-radio-card-frame p-2 text-xs">
      <p class="v4-radio-micro-label mb-1">Course &amp; speed</p>
      <p class="tabular-nums text-highlighted">
        <span v-if="station.courseDegrees">{{ station.courseDegrees.value }}°</span>
        <span v-else>—</span>
        <span class="text-muted"> · </span>
        <span v-if="station.speedKnots">{{ station.speedKnots.value.toFixed(0) }} kn</span>
        <span v-else>—</span>
      </p>
    </div>
    <div class="v4-radio-card-frame p-2 text-xs">
      <p class="v4-radio-micro-label mb-1">Heard path</p>
      <div class="flex flex-wrap items-center gap-1">
        <RadioStatusPill v-if="heardStatus === 'direct'" kind="direct" label="Direct" />
        <RadioStatusPill
          v-else-if="heardStatus === 'digipeated'"
          kind="hops"
          :label="aprsHopsLabel(hopCount)"
          :tone="aprsHopTone(hopCount)"
        />
        <RadioStatusPill v-else-if="heardStatus === 'internet'" kind="neutral" label="Internet" />
        <RadioStatusPill v-if="aprsStaleBadgeVisible(station, nowMs)" kind="stale" label="Stale" />
      </div>
    </div>
    <div class="v4-radio-card-frame p-2 text-xs">
      <p class="v4-radio-micro-label mb-1">Session activity</p>
      <p class="tabular-nums text-highlighted">{{ formatAprsAge(station.lastHeardAt, ageNowMs) }} ago</p>
      <p class="text-muted">{{ station.packetCount }} packets</p>
    </div>
  </div>

  <div v-if="summaryLine || station.comment || station.positionComment || weather.length > 0" class="v4-radio-card-frame p-3 text-sm">
    <p class="v4-radio-micro-label mb-2">Summary</p>
    <p v-if="summaryLine" class="whitespace-pre-wrap text-highlighted">{{ summaryLine }}</p>
    <p v-if="station.comment && station.comment.value !== summaryLine" class="mt-1 whitespace-pre-wrap">{{ station.comment.value }}</p>
    <p v-if="station.positionComment" class="text-muted">{{ station.positionComment.value }}</p>
    <p v-for="line in weather" :key="line" class="text-muted">{{ line }}</p>
    <div class="mt-2 flex flex-wrap gap-2">
      <UTooltip v-if="commentFrequencyHz" :text="tuneBlock ?? ''" :disabled="!tuneBlock">
        <UButton
          size="xs"
          color="primary"
          variant="soft"
          class="tabular-nums"
          :label="`Tune VFO A → ${(commentFrequencyHz / 1_000_000).toFixed(3)} MHz`"
          :disabled="Boolean(tuneBlock)"
          @click="emit('tuneFrequency', commentFrequencyHz)"
        />
      </UTooltip>
      <UButton v-if="coordinates" size="xs" color="neutral" variant="outline" label="Copy coordinates" @click="copyText(coordinates, 'Coordinates')" />
    </div>
  </div>

  <div class="v4-radio-card-frame min-h-0 flex-1 p-3">
    <div class="mb-2 flex items-center justify-between gap-2">
      <p class="text-sm font-medium text-highlighted">Latest raw AX.25 frame</p>
      <UButton size="xs" color="neutral" variant="ghost" label="Copy raw" @click="copyText(station.lastPacket.raw, 'Raw frame')" />
    </div>
    <p class="v4-aprs-inspector-raw break-all">
      <span
        v-for="(segment, index) in rawSegments"
        :key="index"
        :class="{
          'v4-aprs-inspector-raw__src': segment.tone === 'src',
          'v4-aprs-inspector-raw__dst': segment.tone === 'dst',
          'v4-aprs-inspector-raw__path': segment.tone === 'path',
        }"
      >{{ segment.text }}</span>
    </p>
  </div>

  <form class="v4-radio-surface-inset mt-auto flex shrink-0 items-center gap-2 p-2" @submit.prevent="submitQuickMessage">
    <UInput
      v-model="quickMessage"
      class="flex-1 font-mono"
      :placeholder="quickMessageTarget ? `Quick message to ${quickMessageTarget}` : 'Quick message'"
      :maxlength="APRS_MESSAGE_TEXT_MAX"
      :disabled="!quickMessageTarget"
    />
    <span class="shrink-0 text-xs tabular-nums text-muted">{{ quickMessage.length }}/{{ APRS_MESSAGE_TEXT_MAX }}</span>
    <UButton
      type="submit"
      size="sm"
      color="primary"
      variant="solid"
      label="Send"
      :loading="sending"
      :disabled="!quickMessageTarget || quickMessage.trim().length === 0"
    />
  </form>
  </div>
</template>