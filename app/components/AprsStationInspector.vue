<script setup lang="ts">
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
} from '~/utils/aprs-station-filter';
import { aprsHeardDetailPrimary, aprsHeardDetailSecondary } from '~/utils/aprs-heard';
import { aprsWeatherLines } from '~/utils/aprs-display';
import { APRS_MESSAGE_TEXT_MAX } from '~/utils/aprs-message';
import { aprsHopsLabel } from '~/utils/radio-status-pill';
import type { AprsStation } from '~/utils/aprs-stations';

const props = defineProps<{
  station?: AprsStation;
  nowMs: number;
  /** Undefined when VFO A can be tuned; otherwise the reason shown on the disabled button. */
  tuneBlock?: string;
  sending?: boolean;
}>();

const emit = defineEmits<{
  message: [callsign: string];
  quickMessage: [callsign: string, text: string];
  showOnMap: [callsign: string];
  logQso: [station: AprsStation];
  tuneFrequency: [frequencyHz: number];
}>();

const rawSegments = computed(() => (props.station ? aprsRawSegments(props.station.lastPacket.raw) : []));
const coordinates = computed(() => (props.station ? formatAprsCoordinates(props.station) : undefined));
const commentFrequencyHz = computed(() => aprsCommentFrequencyHz(props.station?.comment?.value));
const heardStatus = computed(() => (props.station ? aprsHeardStatusForRow(props.station, props.nowMs) : undefined));
const heardPrimary = computed(() => (props.station ? aprsHeardDetailPrimary(props.station, props.nowMs) : undefined));
const heardSecondary = computed(() => (props.station ? aprsHeardDetailSecondary(props.station, props.nowMs) : undefined));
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
  <div v-else class="@container flex min-h-0 flex-col gap-3">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <h3 class="truncate font-mono text-base font-medium text-highlighted">{{ station.callsign }}</h3>
      <div class="flex flex-wrap gap-1.5">
        <UButton size="xs" color="neutral" variant="outline" icon="i-lucide-message-square" label="Message" @click="emit('message', station.callsign)" />
        <UButton size="xs" color="neutral" variant="outline" icon="i-lucide-map" label="Show on map" :disabled="!station.position" @click="emit('showOnMap', station.callsign)" />
        <UButton size="xs" color="neutral" variant="outline" icon="i-lucide-book-open" label="Log QSO" @click="emit('logQso', station)" />
      </div>
    </div>

    <div class="grid gap-2 @min-[36rem]:grid-cols-2 @min-[52rem]:grid-cols-4">
      <div class="v4-radio-card-frame p-2 text-xs">
        <p class="mb-1 font-medium text-muted">Position</p>
        <p class="text-sm text-highlighted">{{ station.position?.value.label ?? '—' }}</p>
        <p v-if="coordinates" class="mt-1 tabular-nums text-muted">{{ coordinates }}</p>
      </div>
      <div class="v4-radio-card-frame p-2 text-xs">
        <p class="mb-1 font-medium text-muted">Course &amp; Speed</p>
        <p class="tabular-nums text-highlighted">
          <span v-if="station.courseDegrees">{{ station.courseDegrees.value }}°</span>
          <span v-else>—</span>
          <span class="text-muted"> · </span>
          <span v-if="station.speedKnots">{{ station.speedKnots.value.toFixed(0) }} kn</span>
          <span v-else>—</span>
        </p>
      </div>
      <div class="v4-radio-card-frame p-2 text-xs">
        <p class="mb-1 font-medium text-muted">Heard path</p>
        <div class="flex flex-wrap items-center gap-1">
          <RadioStatusPill v-if="heardStatus === 'direct'" kind="direct" label="Direct" />
          <RadioStatusPill v-else-if="heardStatus === 'digipeated'" kind="hops" :label="aprsHopsLabel(aprsHopCount(station))" />
          <RadioStatusPill v-else-if="heardStatus === 'internet'" kind="neutral" label="Internet" />
          <RadioStatusPill v-if="aprsStaleBadgeVisible(station, nowMs)" kind="stale" label="Stale" />
        </div>
        <p v-if="heardPrimary" class="mt-1 text-muted">{{ heardPrimary }}</p>
        <p v-if="heardSecondary" class="text-muted">{{ heardSecondary }}</p>
      </div>
      <div class="v4-radio-card-frame p-2 text-xs">
        <p class="mb-1 font-medium text-muted">Session activity</p>
        <p class="tabular-nums text-highlighted">{{ aprsRelativeAgeMinutes(station.lastHeardAt, nowMs) }}m ago</p>
        <p class="text-muted">{{ station.packetCount }} packets</p>
      </div>
    </div>

    <div v-if="station.comment || station.positionComment || weather.length > 0" class="v4-radio-card-frame p-3 text-sm">
      <p class="mb-2 font-medium text-highlighted">Comment</p>
      <p v-if="station.comment" class="whitespace-pre-wrap">{{ station.comment.value }}</p>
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

    <div class="v4-radio-card-frame p-3">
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

    <form class="flex items-center gap-2 border-t border-default pt-2" @submit.prevent="submitQuickMessage">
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
        label="Send"
        :loading="sending"
        :disabled="!quickMessageTarget || quickMessage.trim().length === 0"
      />
    </form>
  </div>
</template>
