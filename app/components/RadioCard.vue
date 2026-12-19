<script setup lang="ts">
import { computed, provide, reactive } from 'vue';
import { useElementSize } from '@vueuse/core';
import { aprsCardConnectionKey } from '~/composables/aprs-card-connection-context';
import { useAprsCardConnection } from '~/composables/useAprsCardConnection';
import { radioCardIdKey } from '~/composables/radio-card-context';
import {
  CONNECTION_BADGE_COMPACT_BELOW_PX,
  HEADER_ACTION_COMPACT_BELOW_PX,
} from '~/utils/connection-status';
import { useMenuCaptureSessionVisible } from '~/utils/menu-capture-shared-state';
import { useMenuCaptureStopSessionState } from '~/utils/menu-capture-stop-session';
import { serialPortLabel } from '~/utils/serial-port-list';
import { readSerialPortSettings } from '~/utils/serial-port-settings';
import { savedRadioAntennaDetailNames } from '~/utils/antenna-station';
import { savedRadioModelLabel, type SavedRadio } from '~/utils/saved-radios';
import { isDevFixtureSerialPort } from '~/utils/add-to-radio-dev-fixture';
import { cardHeaderBetaBadges } from '~/utils/driver-trust-badge';
import { RADIO_MODULE_CATALOG_RECORDS_KEY } from '~/composables/useRadioModuleCatalog';
import type { RadioCatalogRecord } from '~/utils/radio-catalog-db';

const props = defineProps<{
  radio: SavedRadio;
  focused: boolean;
  fill: boolean;
  guest?: boolean;
  /** Flat pane chrome for v4 split layout (no card header ring). */
  embedded?: boolean;
}>();

const emit = defineEmits<{
  focus: [];
  close: [];
  saveRadio: [];
}>();

const canSaveRadio = computed(
  () => props.guest === true && !isDevFixtureSerialPort(props.radio.serialPort),
);

const cardId = computed(() => props.radio.id);
provide(radioCardIdKey, cardId);

const aprsCardConnection = reactive(useAprsCardConnection(
  () => cardId.value,
  () => props.radio.model,
  () => props.radio.name,
));
provide(aprsCardConnectionKey, aprsCardConnection);

const { configurations, memoryUnsaved } = useRadio();
const catalogRecords = useState<RadioCatalogRecord[]>(RADIO_MODULE_CATALOG_RECORDS_KEY, () => []);

const cardDriverBadges = computed(() => {
  const record = catalogRecords.value.find((row) => row.modelId === props.radio.model);

  return record ? cardHeaderBetaBadges(record) : [];
});
const { stations, store: stationAntennaStore } = useStationAntennas();
const driverInstalled = computed(() => {
  if (import.meta.dev && isDevFixtureSerialPort(props.radio.serialPort)) {
    return true;
  }

  return configurations.value.some((config) => String(config.id.model) === props.radio.model);
});
const modelLabel = computed(() => savedRadioModelLabel(props.radio, configurations.value));
const detail = computed(() => {
  const parts = [
    modelLabel.value,
    serialPortLabel(props.radio.serialPort, readSerialPortSettings().portAliases),
  ];

  const stationNickname = props.radio.stationId
    ? stations.value.find((entry) => entry.id === props.radio.stationId)?.nickname
    : undefined;

  if (stationNickname) {
    parts.push(stationNickname);
  }

  const antennaNames = savedRadioAntennaDetailNames(stationAntennaStore.value, props.radio.id);

  if (antennaNames.length > 0) {
    parts.push(antennaNames.join(', '));
  }

  return parts.join(' · ');
});
const cardClass = computed(() => ({
  'v4-radio-card-pane': props.embedded,
  'border-primary': props.focused && !props.embedded,
  'border-default': !props.focused && !props.embedded,
  'h-full min-h-0 flex-1': props.fill,
  'min-h-[36rem]': !props.fill && !props.embedded,
}));

const { menuCaptureActive } = useRadio();
const menuCaptureOnCard = computed(() => menuCaptureActive(cardId.value));
const menuCaptureSessionVisible = useMenuCaptureSessionVisible(() => cardId.value);
const { dialogOpen: menuCaptureStopDialogOpen } = useMenuCaptureStopSessionState(cardId);

const showMenuCaptureStopDialog = computed(
  () => menuCaptureOnCard.value || menuCaptureSessionVisible.value || menuCaptureStopDialogOpen.value,
);

const cardHeaderEl = useTemplateRef<HTMLElement>('cardHeaderEl');
const { width: cardHeaderWidth } = useElementSize(cardHeaderEl);

const compactCardBadge = computed(
  () => cardHeaderWidth.value > 0 && cardHeaderWidth.value < CONNECTION_BADGE_COMPACT_BELOW_PX,
);
const compactCardAction = computed(
  () => cardHeaderWidth.value > 0 && cardHeaderWidth.value < HEADER_ACTION_COMPACT_BELOW_PX,
);
</script>

<template>
  <section
    class="relative flex min-h-0 min-w-0 w-full flex-col overflow-hidden bg-default"
    :class="[props.embedded ? '' : 'rounded-xl border-2 shadow-sm', cardClass]"
    @pointerdown="emit('focus')"
  >
    <header
      v-if="!props.embedded"
      ref="cardHeaderEl"
      class="flex shrink-0 items-center gap-3 border-b border-default px-3 py-2"
    >
      <div class="flex size-8 shrink-0 items-center justify-center rounded-lg bg-elevated">
        <UIcon name="i-lucide-radio" class="size-4 text-highlighted" />
      </div>
      <div class="flex min-w-0 flex-1 items-center gap-3">
        <div class="min-w-0">
          <p class="truncate text-sm font-medium text-highlighted">
            {{ radio.name }}
            <span v-if="memoryUnsaved" class="font-normal text-warning">· Unsaved changes</span>
          </p>
          <p class="truncate text-xs text-muted">{{ detail }}</p>
        </div>
        <UButton
          v-if="canSaveRadio"
          icon="i-lucide-bookmark-plus"
          label="Save radio"
          color="primary"
          variant="solid"
          size="md"
          class="shrink-0"
          @click="emit('saveRadio')"
        />
      </div>
      <RadioCardSessionControl
        :radio-id="radio.id"
        :radio-model="radio.model"
        :guest="guest"
        :compact-badge="compactCardBadge"
        :compact-action="compactCardAction"
      />
      <DriverTrustBadges v-if="cardDriverBadges.length > 0" :badges="cardDriverBadges" />
      <UButton
        icon="i-lucide-x"
        color="neutral"
        variant="ghost"
        size="xs"
        aria-label="Close radio"
        @click="emit('close')"
      />
    </header>
    <UAlert
      v-if="!driverInstalled"
      class="m-3 mb-0"
      color="warning"
      variant="subtle"
      icon="i-lucide-triangle-alert"
      title="Driver not installed"
      :description="`Install the ${modelLabel} driver under Preferences → Drivers.`"
    />
    <div class="flex min-h-0 flex-1 flex-col overflow-hidden">
      <RadioWorkspace />
    </div>
    <RadioProgressDialog />
    <MenuCaptureStopSessionDialog v-if="showMenuCaptureStopDialog" />
  </section>
</template>
