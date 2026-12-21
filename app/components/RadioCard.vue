<script setup lang="ts">
import { computed, inject, provide, reactive, shallowRef } from 'vue';
import { useElementSize } from '@vueuse/core';
import { aprsCardConnectionKey } from '~/composables/aprs-card-connection-context';
import { useAprsCardConnection } from '~/composables/useAprsCardConnection';
import {
  radioCardIdKey,
  radioChannelFilterActiveKey,
  radioChannelTableRootKey,
} from '~/composables/radio-card-context';
import { useChannelDropHeaderPill } from '~/composables/useChannelDropHeaderPill';
import { useChannelDropPaneFeedback } from '~/composables/useChannelDropPaneFeedback';
import { useRadioWorkspaceTab } from '~/composables/useRadioWorkspaceTab';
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
import type { ConnectionStatus } from '~/utils/connection-status';
import { isEditableShortcutTarget } from '~/utils/app-keyboard-shortcuts';
import { pointerDownOnInteractiveControl } from '~/utils/radio-board-pane-drag';
import { radioCardHasLoadedMemory } from '~/utils/radio-card-memory';
import { RADIO_MODULE_CATALOG_RECORDS_KEY } from '~/composables/useRadioModuleCatalog';
import type { RadioCatalogRecord } from '~/utils/radio-catalog-db';

const props = defineProps<{
  radio: SavedRadio;
  focused: boolean;
  fill: boolean;
  guest?: boolean;
  /** Flat pane chrome for v4 workspace layout. */
  embedded?: boolean;
  /** Multi-radio workspace pane header controls. */
  workspacePane?: boolean;
  /** Muted accent header tint when focused in a multi-pane workspace. */
  multiPaneFocus?: boolean;
  /** Live/offline badge for workspace pane headers. */
  connection?: ConnectionStatus;
  /** Detached browser window for a single radio card. */
  isPopout?: boolean;
}>();

const emit = defineEmits<{
  focus: [];
  close: [];
  hide: [];
  solo: [];
  saveRadio: [];
  popout: [];
  headerReorderPointerdown: [event: PointerEvent];
  headerReorderPointermove: [event: PointerEvent];
  headerReorderPointerup: [event: PointerEvent];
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

const {
  configurations,
  memoryUnsaved,
  cardMemoryUnsavedCount,
  memory,
  activeRadioId,
  addTargets,
  programChannelsForCard,
  transferInFlightForCard,
} = useRadio();
const { radioWorkspaceTabFor } = useRadioWorkspaceTab();
const channelFilterActive = inject(radioChannelFilterActiveKey, computed(() => false));

const { headerPill: channelDropHeaderPill, headerPillMode: channelDropHeaderPillMode } = useChannelDropHeaderPill({
  cardId: () => cardId.value,
  workspacePane: () => props.workspacePane === true,
  copyTarget: () => addTargets.value.find((target) => target.id === cardId.value),
  channelFilterActive: () => channelFilterActive.value,
  targetChannelsTab: (id) => (radioWorkspaceTabFor(id) ?? 'channels') === 'channels',
  transferInFlightForCard,
  programChannels: () => programChannelsForCard(cardId.value),
  hasLoadedMemory: () => radioCardHasLoadedMemory(memory.value, activeRadioId.value),
});

const {
  feedback: channelDropPaneFeedback,
  showScrim: channelDropShowScrim,
} = useChannelDropPaneFeedback({
  cardId: () => cardId.value,
  channelFilterActive: () => channelFilterActive.value,
  targetChannelsTab: (id) => (radioWorkspaceTabFor(id) ?? 'channels') === 'channels',
  transferInFlightForCard,
  copyTarget: () => addTargets.value.find((target) => target.id === cardId.value),
  programChannels: () => programChannelsForCard(cardId.value),
  hasLoadedMemory: () => radioCardHasLoadedMemory(memory.value, activeRadioId.value),
});

const channelTableRoot = shallowRef<HTMLElement | null>(null);
provide(radioChannelTableRootKey, channelTableRoot);
const { moveCardInSidebarOrder } = useRadioBoard();
const unsavedCount = computed(() => cardMemoryUnsavedCount(cardId.value));
const paneConnection = computed(() => props.connection ?? { state: 'disconnected' as const });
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

function onWorkspaceHeaderKeydown(event: KeyboardEvent): void {
  if (!props.workspacePane || !event.altKey || event.metaKey || event.ctrlKey) {
    return;
  }

  if (isEditableShortcutTarget(event.target)) {
    return;
  }

  if (event.key === 'ArrowUp') {
    event.preventDefault();
    moveCardInSidebarOrder(cardId.value, 'up');
    return;
  }

  if (event.key === 'ArrowDown') {
    event.preventDefault();
    moveCardInSidebarOrder(cardId.value, 'down');
  }
}

function onWorkspaceHeaderPointerdown(event: PointerEvent): void {
  if (!props.workspacePane) {
    return;
  }

  if (pointerDownOnInteractiveControl(event.target, cardHeaderEl.value)) {
    return;
  }

  event.preventDefault();
  event.stopPropagation();
  cardHeaderEl.value?.setPointerCapture(event.pointerId);
  emit('headerReorderPointerdown', event);
}

function onWorkspaceHeaderPointerup(event: PointerEvent): void {
  if (!props.workspacePane) {
    return;
  }

  if (cardHeaderEl.value?.hasPointerCapture(event.pointerId)) {
    cardHeaderEl.value.releasePointerCapture(event.pointerId);
  }

  emit('headerReorderPointerup', event);
}
</script>

<template>
  <section
    :data-radio-card-id="radio.id"
    :data-channel-drop-pane="radio.id"
    class="relative flex min-h-0 min-w-0 w-full flex-col overflow-hidden bg-default"
    :class="[props.embedded ? '' : 'rounded-xl border-2 shadow-sm', cardClass]"
    @pointerdown="emit('focus')"
  >
    <header
      ref="cardHeaderEl"
      tabindex="0"
      class="flex shrink-0 items-center gap-3 border-b border-default px-3 py-2"
      :class="[
        props.embedded ? 'v4-pane-header' : '',
        props.workspacePane && props.multiPaneFocus ? 'v4-pane-header-focused' : '',
        props.workspacePane ? 'v4-pane-header-workspace v4-pane-header-reorder' : '',
      ]"
      @pointerdown="onWorkspaceHeaderPointerdown"
      @pointermove="props.workspacePane ? emit('headerReorderPointermove', $event) : undefined"
      @pointerup="onWorkspaceHeaderPointerup"
      @pointercancel="onWorkspaceHeaderPointerup"
      @keydown="onWorkspaceHeaderKeydown"
    >
      <div
        v-if="!props.embedded"
        class="flex size-8 shrink-0 items-center justify-center rounded-lg bg-elevated"
        style="background: var(--v4-card-bg, var(--ui-bg-elevated))"
      >
        <UIcon name="i-lucide-radio" class="size-4 text-highlighted" />
      </div>
      <div class="flex min-w-0 flex-1 items-center gap-2 overflow-hidden">
        <div class="min-w-0">
          <p class="truncate text-sm font-semibold text-highlighted">
            {{ radio.name }}
            <span v-if="memoryUnsaved && !props.embedded" class="font-normal text-warning">· Unsaved changes</span>
          </p>
          <p v-if="!props.embedded" class="truncate text-xs" style="color: var(--v4-muted, var(--ui-text-muted))">
            {{ detail }}
          </p>
          <p
            v-else
            class="mt-0.5 flex flex-wrap items-center gap-2 text-[11px]"
            style="color: var(--v4-muted, var(--ui-text-muted))"
          >
            <span
              v-if="paneConnection.state === 'connected'"
              class="v4-status-live v4-control-8 inline-flex items-center gap-1 px-1.5 py-px font-bold"
            >
              <UIcon name="i-lucide-check-circle" class="size-3" />
              Live
            </span>
            <span v-else class="inline-flex items-center gap-1 font-semibold">
              <UIcon name="i-lucide-circle-off" class="size-3" />
              Offline
            </span>
            <span
              v-if="unsavedCount > 0"
              class="v4-status-warning v4-control-8 inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-bold"
            >
              <UIcon name="i-lucide-triangle-alert" class="size-3" />
              {{ unsavedCount }} unsaved
            </span>
            <span v-else-if="memoryUnsaved" class="v4-status-warning text-[10px] font-bold">Unsaved</span>
            <span class="truncate font-mono">{{ modelLabel }}</span>
          </p>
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
        v-if="!props.embedded || props.workspacePane || props.isPopout"
        :radio-id="radio.id"
        :radio-model="radio.model"
        :guest="guest"
        :compact-badge="compactCardBadge"
        :compact-action="compactCardAction"
      />
      <DriverTrustBadges v-if="!props.embedded && cardDriverBadges.length > 0" :badges="cardDriverBadges" />
      <span
        v-if="channelDropHeaderPill"
        class="v4-channel-drop-header-pill v4-control-8 shrink-0"
        :class="
          channelDropHeaderPillMode === 'move'
            ? 'v4-channel-drop-header-pill-move'
            : 'v4-channel-drop-header-pill-copy'
        "
      >
        {{ channelDropHeaderPill }}
      </span>
      <template v-if="workspacePane">
        <UButton
          class="v4-focus-ring v4-touch-target v4-control-8"
          icon="i-lucide-external-link"
          color="neutral"
          variant="ghost"
          size="sm"
          aria-label="Pop out radio"
          @click.stop="emit('popout')"
        />
        <UButton
          class="v4-focus-ring v4-touch-target v4-control-8"
          icon="i-lucide-eye-off"
          color="neutral"
          variant="ghost"
          size="sm"
          aria-label="Hide pane"
          @click.stop="emit('hide')"
        />
        <UDropdownMenu
          :items="[
            [{ label: 'Solo pane', icon: 'i-lucide-eye', onSelect: () => emit('solo') }],
          ]"
        >
          <UButton
            class="v4-focus-ring v4-touch-target v4-control-8"
            icon="i-lucide-ellipsis-vertical"
            color="neutral"
            variant="ghost"
            size="sm"
            aria-label="Pane actions"
          />
        </UDropdownMenu>
      </template>
      <UButton
        v-if="!props.isPopout"
        class="v4-focus-ring v4-touch-target v4-control-8"
        icon="i-lucide-x"
        color="neutral"
        variant="ghost"
        size="sm"
        aria-label="Close radio"
        @click.stop="emit('close')"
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
    <div
      class="relative flex min-h-0 flex-1 flex-col overflow-hidden"
      :class="channelDropShowScrim ? 'v4-channel-drop-pane-blocked' : ''"
    >
      <ChannelDropPaneFeedback
        :feedback="channelDropPaneFeedback"
        :show-indicator-layers="false"
      />
      <RadioWorkspace />
    </div>
    <RadioProgressDialog />
    <MenuCaptureStopSessionDialog v-if="showMenuCaptureStopDialog" />
  </section>
</template>
