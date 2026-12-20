<script setup lang="ts">
import type { DropdownMenuItem, ToggleGroupItem } from '@nuxt/ui';
import { IMPORT_EXPORT_IDS } from '~/importExport/ids';
import { useImportExportRunner } from '~/importExport/runner';
import { addRadioMenuItems, persistedBoardOpenIds, type RadioBoardLayout } from '~/utils/radio-board';
import { savedRadioModelLabel, type SavedRadio, type SavedRadioDraft } from '~/utils/saved-radios';
import { DEV_FIXTURE_SERIAL_PORT } from '~/utils/add-to-radio-dev-fixture';
import { LANDING_TM_D710_FIXTURE_MODEL } from '~/utils/landing-tm-d710-dev-fixture';
import { landingFixtureEnabled } from '~/utils/landing-fixture-guard';
import { useLandingReady } from '~/composables/useLandingReady';
import { layoutUsesSplit } from '~/utils/radio-board-split';
import { openRadioPopoutWindow } from '~/utils/radio-popout-window';
import { serialPortLabel } from '~/utils/serial-port-list';
import { readSerialPortSettings } from '~/utils/serial-port-settings';
import { buildCardConnectionStatus, useCardConnectionLookup } from '~/composables/useCardConnectionLookup';
import { closeOpenRadioCard } from '~/utils/radio-card-close';

const RADIO_PAGE_HELP =
  'Open a saved radio to read, write, or control it. Each card keeps its own memory.';

const { radios } = useSavedRadios();
const {
  configurations,
  cardMemoryUnsaved,
  clearCardSession,
  modulesInstallOpen,
  openModulesInstall,
  seedLandingDevFixture,
  landingFixtureProgrammed,
  landingFixtureChannelCount,
  landingFixtureHeroReady,
} = useRadio();
const { addSavedRadio } = useAddSavedRadio();
const landingHeroEditorReady = useState('landing-hero-editor-ready', () => false);
const { entry, run } = useImportExportRunner();
const readFromRadio = entry(IMPORT_EXPORT_IDS.readFromRadio);
const {
  cards,
  layout,
  focusedCardId,
  hydrate,
  focusCard,
  openCard,
  openGuestCard,
  promoteGuestCard,
  closeCard,
  setLayout,
  cardById,
  splitLeftId,
  splitRightId,
  splitFocus,
  focusSplitPane,
  closeSplitPane,
} = useRadioBoard();
const { disconnect } = useCat();
const { confirmCloseDiscard } = useUnsavedMemoryConfirm();
const pageBody = useTemplateRef<HTMLElement>('pageBody');
const { scrolled, onScroll } = useScrolledShadow(pageBody);
const cardConnectionLookup = useCardConnectionLookup();
const route = useRoute();
const isPopout = computed(() => typeof route.query.popout === 'string' && route.query.popout.length > 0);
const { close: closeOnboarding, settled: onboardingSettled } = useOnboarding();
const packetFixtureOpened = ref(false);
const landingFixtureOpened = ref(false);
const newRadioOpen = shallowRef(false);
const landingFixtureActive = computed(() => landingFixtureEnabled(import.meta.dev, route.query.fixture));

const landingRadioReady = computed(() => {
  if (route.query.hero === 'memory') {
    return false;
  }

  if (
    !landingFixtureActive.value ||
    !landingFixtureOpened.value ||
    !landingFixtureProgrammed.value ||
    !onboardingSettled.value ||
    modulesInstallOpen.value ||
    route.query.tab === 'aprs'
  ) {
    return false;
  }

  return landingFixtureChannelCount.value >= 15;
});

const landingHeroRadioReady = computed(() => {
  if (route.query.hero !== 'memory') {
    return false;
  }

  if (
    !landingFixtureActive.value ||
    !landingFixtureOpened.value ||
    !landingFixtureProgrammed.value ||
    !landingFixtureHeroReady.value ||
    !landingHeroEditorReady.value ||
    !onboardingSettled.value ||
    modulesInstallOpen.value ||
    route.query.tab === 'aprs'
  ) {
    return false;
  }

  return landingFixtureChannelCount.value >= 15;
});

useLandingReady(() => 'radio', () => landingRadioReady.value);
useLandingReady(() => 'radio-hero', () => landingHeroRadioReady.value);
const {
  seedWriteReviewDevFixture,
  seedUndoMemoryDevFixture,
  seedDialogMessageDevFixture,
  seedErrorReportDevFixture,
  seedWriteFailedDevFixture,
  seedChannelPrintDevFixture,
  seedThD74SettingsDevFixture,
} = useRadio();
const thD74SettingsFixtureOpened = ref(false);

function maybeOpenWriteReviewFixture(): void {
  if (import.meta.dev && route.query.fixture === 'write-review') {
    void seedWriteReviewDevFixture();
  }
}

function maybeOpenUndoMemoryFixture(): void {
  if (import.meta.dev && route.query.fixture === 'undo-memory') {
    modulesInstallOpen.value = false;
    closeOnboarding();
    void seedUndoMemoryDevFixture();
  }
}

function maybeOpenDialogMessageFixture(): void {
  if (import.meta.dev && route.query.fixture === 'dialog-message') {
    void seedDialogMessageDevFixture();
  }
}

function maybeOpenErrorReportFixture(): void {
  if (import.meta.dev && route.query.fixture === 'error-report') {
    modulesInstallOpen.value = false;
    closeOnboarding();
    void seedErrorReportDevFixture();
  }
}

function maybeOpenWriteFailedFixture(): void {
  if (import.meta.dev && route.query.fixture === 'write-failed') {
    void seedWriteFailedDevFixture();
  }
}

function maybeOpenChannelPrintFixture(): void {
  if (import.meta.dev && route.query.fixture === 'channel-print') {
    void seedChannelPrintDevFixture();
  }
}

function hideLandingGuides(): void {
  modulesInstallOpen.value = false;
  closeOnboarding();
}

function maybeOpenThD74SettingsFixture(): void {
  if (!import.meta.dev || route.query.fixture !== 'th-d74-settings' || thD74SettingsFixtureOpened.value) {
    return;
  }

  thD74SettingsFixtureOpened.value = true;
  modulesInstallOpen.value = false;
  closeOnboarding();
  void seedThD74SettingsDevFixture();
}

function maybeOpenLandingFixture(): void {
  if (!landingFixtureEnabled(import.meta.dev, route.query.fixture) || landingFixtureOpened.value) {
    return;
  }

  landingFixtureOpened.value = true;
  const id = openGuestCard({
    name: 'TM-D710A',
    manufacturer: 'Kenwood',
    model: LANDING_TM_D710_FIXTURE_MODEL,
    serialPort: DEV_FIXTURE_SERIAL_PORT,
  });
  void seedLandingDevFixture(id, { heroMemoryEdit: route.query.hero === 'memory' });

  if (onboardingSettled.value) {
    hideLandingGuides();
    return;
  }

  const stop = watch(onboardingSettled, (ready) => {
    if (!ready) {
      return;
    }

    hideLandingGuides();
    stop();
  });
}

function maybeOpenPacketFixture(): void {
  if (!import.meta.dev || (route.query.fixture !== 'packet' && route.query.fixture !== 'aprs-tnc-badge') || packetFixtureOpened.value) {
    return;
  }

  packetFixtureOpened.value = true;
  const id = openGuestCard({
    name: 'TM-D710A',
    manufacturer: 'Kenwood',
    model: LANDING_TM_D710_FIXTURE_MODEL,
    serialPort: DEV_FIXTURE_SERIAL_PORT,
  });
  focusCard(id);

  const hideGuides = (): void => {
    modulesInstallOpen.value = false;
    closeOnboarding();
  };

  if (onboardingSettled.value) {
    hideGuides();
    return;
  }

  const stop = watch(onboardingSettled, (ready) => {
    if (!ready) {
      return;
    }

    hideGuides();
    stop();
  });
}

onMounted(() => {
  maybeOpenWriteReviewFixture();
  maybeOpenUndoMemoryFixture();
  maybeOpenDialogMessageFixture();
  maybeOpenErrorReportFixture();
  maybeOpenWriteFailedFixture();
  maybeOpenChannelPrintFixture();
  maybeOpenPacketFixture();
  maybeOpenThD74SettingsFixture();
  maybeOpenLandingFixture();
});

watch(() => route.query.fixture, () => {
  maybeOpenWriteReviewFixture();
  maybeOpenUndoMemoryFixture();
  maybeOpenDialogMessageFixture();
  maybeOpenErrorReportFixture();
  maybeOpenWriteFailedFixture();
  maybeOpenChannelPrintFixture();
  maybeOpenPacketFixture();
  maybeOpenThD74SettingsFixture();
  maybeOpenLandingFixture();
});

watch(
  radios,
  (list) => {
    hydrate(list.map((radio) => radio.id));
  },
  { immediate: true },
);

const openRadios = computed(() => {
  return cards.value.flatMap((card) => {
    if (card.guest) {
      const radio: SavedRadio = {
        id: card.id,
        name: card.guest.name,
        manufacturer: card.guest.manufacturer,
        model: card.guest.model,
        serialPort: card.guest.serialPort,
        createdAt: 0,
        updatedAt: 0,
      };

      if (card.guest.baudRate !== undefined) {
        radio.baudRate = card.guest.baudRate;
      }

      return [radio];
    }

    const radio = radios.value.find((candidate) => candidate.id === card.savedRadioId);
    return radio ? [radio] : [];
  });
});

function openNewRadio(): void {
  if (configurations.value.length === 0) {
    openModulesInstall();
    return;
  }

  newRadioOpen.value = true;
}

function onNewRadioSave(draft: SavedRadioDraft, stationAntennaIds: string[]): void {
  const saved = addSavedRadio(draft, stationAntennaIds);

  if (!saved) {
    return;
  }

  newRadioOpen.value = false;
  openCard(saved.id);
}

const savingGuestCardId = shallowRef<string | undefined>();
const savingGuest = computed(() => cardById(savingGuestCardId.value)?.guest);
const saveRadioOpen = computed({
  get: () => savingGuest.value !== undefined,
  set: (open: boolean) => {
    if (!open) {
      savingGuestCardId.value = undefined;
    }
  },
});

function onGuestRadioSave(draft: SavedRadioDraft, stationAntennaIds: string[]): void {
  const id = savingGuestCardId.value;

  if (!id || !savingGuest.value) {
    return;
  }

  const saved = addSavedRadio(draft, stationAntennaIds, { id });

  if (!saved) {
    return;
  }

  promoteGuestCard(id);
  savingGuestCardId.value = undefined;
}

const addRadioItems = computed<DropdownMenuItem[][]>(() =>
  addRadioMenuItems({
    radios: radios.value,
    openSavedRadioIds: persistedBoardOpenIds(cards.value),
    modelLabel: (radio) => savedRadioModelLabel(radio, configurations.value),
    onOpen: openCard,
    onNew: openNewRadio,
  }),
);

const splitMode = computed(() => layoutUsesSplit(layout.value) && openRadios.value.length > 0 && !isPopout.value);

const contextRadioId = computed(() => {
  if (isPopout.value) {
    return String(route.query.popout);
  }

  return focusedCardId.value ?? openRadios.value[0]?.id;
});

const contextRadio = computed(() => openRadios.value.find((radio) => radio.id === contextRadioId.value));

const contextConnection = computed(() =>
  contextRadio.value
    ? buildCardConnectionStatus(contextRadio.value.id, cardConnectionLookup.value)
    : undefined,
);

const contextPortLabel = computed(() => {
  const radio = contextRadio.value;

  if (!radio) {
    return undefined;
  }

  return serialPortLabel(radio.serialPort, readSerialPortSettings().portAliases);
});

const singleVisibleId = computed(() => contextRadioId.value);

function radioForCardId(id: string | undefined) {
  return id ? openRadios.value.find((radio) => radio.id === id) : undefined;
}

const layoutToggleItems: ToggleGroupItem[] = [
  {
    value: 'single',
    label: 'Single',
    icon: 'i-lucide-list',
    'aria-label': 'Single pane',
  },
  {
    value: 'split',
    label: 'Split',
    icon: 'i-lucide-columns-2',
    'aria-label': 'Split panes',
  },
];

const layoutToggle = requiredToggleGroupModel(
  () => layout.value,
  (next: RadioBoardLayout) => setLayout(next),
);

async function popOutFocusedRadio(): Promise<void> {
  const radio = contextRadio.value;

  if (!radio) {
    return;
  }

  await openRadioPopoutWindow(radio.id, radio.name);
}

async function closeRadio(id: string): Promise<void> {
  await closeOpenRadioCard(id, {
    memoryUnsaved: cardMemoryUnsaved,
    confirmDiscard: confirmCloseDiscard,
    catPortForCard: (cardId) => cardById(cardId)?.catPort,
    disconnect,
    clearCardSession,
    closeCard,
  });
}
</script>

<template>
  <AppPage page="radio" body="fill" :help="RADIO_PAGE_HELP" :scrolled="scrolled">
    <template #breadcrumb>
      <template v-if="contextRadio">
        <span class="text-sm text-muted">/</span>
        <span class="truncate text-sm font-semibold text-highlighted">{{ contextRadio.name }}</span>
        <span
          v-if="contextConnection?.state === 'connected'"
          class="v4-status-live v4-control-8 inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-bold"
        >
          <UIcon name="i-lucide-check-circle" class="size-3" />
          Live
        </span>
        <span v-if="contextPortLabel" class="truncate font-mono text-xs text-muted">{{ contextPortLabel }}</span>
      </template>
    </template>
    <template #secondary>
      <UToggleGroup
        v-if="!isPopout"
        v-model="layoutToggle"
        class="v4-layout-toggle v4-control-8"
        attached
        size="md"
        color="neutral"
        variant="outline"
        active-color="neutral"
        active-variant="subtle"
        :items="layoutToggleItems"
      />
      <UButton
        v-if="!isPopout && contextRadio"
        icon="i-lucide-external-link"
        color="neutral"
        variant="outline"
        size="md"
        class="v4-control-8"
        label="Pop out"
        @click="void popOutFocusedRadio()"
      />
    </template>
    <template #primary="{ compact }">
      <UDropdownMenu v-if="!isPopout" :items="addRadioItems">
        <UButton
          icon="i-lucide-plus"
          color="neutral"
          variant="outline"
          size="md"
          class="v4-control-8"
          :label="compact ? undefined : 'Add radio'"
          aria-label="Add radio"
        />
      </UDropdownMenu>
    </template>

    <div class="flex h-full min-h-0 flex-col">

      <div
        v-if="openRadios.length === 0 && radios.length === 0"
        class="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 px-4"
      >
      <p class="max-w-md text-center text-sm text-muted">
        Read from a connected radio, or add a radio you use. Each saved radio keeps a name, model, baud rate, and default serial port.
      </p>
      <div class="flex flex-wrap items-center justify-center gap-2">
        <UButton
          :label="readFromRadio.label"
          color="primary"
          :icon="readFromRadio.icon"
          @click="run(readFromRadio.id)"
        />
        <UButton
          label="New radio"
          color="neutral"
          variant="outline"
          icon="i-lucide-plus"
          @click="openNewRadio"
        />
      </div>
      </div>

      <div
        v-else-if="openRadios.length === 0"
        class="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 px-4"
      >
      <p class="max-w-md text-center text-sm text-muted">
        Read from a connected radio, or open one you already saved. Single shows one radio. Split places two radios side by side.
      </p>
      <div class="flex flex-wrap items-center justify-center gap-2">
        <UButton
          :label="readFromRadio.label"
          color="primary"
          :icon="readFromRadio.icon"
          @click="run(readFromRadio.id)"
        />
        <UButton
          v-for="radio in radios"
          :key="radio.id"
          :label="radio.name"
          color="neutral"
          variant="outline"
          icon="i-lucide-radio"
          @click="openCard(radio.id)"
        />
        <UButton
          label="New radio"
          color="neutral"
          variant="outline"
          icon="i-lucide-plus"
          @click="openNewRadio"
        />
      </div>
      </div>

      <div v-else class="flex min-h-0 flex-1 flex-col overflow-hidden">
        <div
          v-if="splitMode"
          ref="pageBody"
          class="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
          @scroll.passive="onScroll"
        >
          <RadioBoardSplitPanes
            :left-focused="splitFocus === 'left'"
            :right-focused="splitFocus === 'right'"
            @focus-left="focusSplitPane('left')"
            @focus-right="focusSplitPane('right')"
          >
            <template #left>
              <RadioCard
                v-if="radioForCardId(splitLeftId)"
                :key="splitLeftId"
                :radio="radioForCardId(splitLeftId)!"
                :guest="cardById(splitLeftId!)?.guest !== undefined"
                :focused="splitFocus === 'left'"
                embedded
                show-popout
                fill
                :connection="buildCardConnectionStatus(splitLeftId!, cardConnectionLookup)"
                @focus="focusSplitPane('left')"
                @close="closeSplitPane('left')"
                @popout="void openRadioPopoutWindow(splitLeftId!, radioForCardId(splitLeftId)!.name)"
                @save-radio="savingGuestCardId = splitLeftId"
              />
              <div v-else class="flex flex-1 items-center justify-center text-sm text-muted">
                Select a radio in the sidebar for the left pane.
              </div>
            </template>
            <template #right>
              <RadioCard
                v-if="radioForCardId(splitRightId)"
                :key="splitRightId"
                :radio="radioForCardId(splitRightId)!"
                :guest="cardById(splitRightId!)?.guest !== undefined"
                :focused="splitFocus === 'right'"
                embedded
                show-popout
                fill
                :connection="buildCardConnectionStatus(splitRightId!, cardConnectionLookup)"
                @focus="focusSplitPane('right')"
                @close="closeSplitPane('right')"
                @popout="void openRadioPopoutWindow(splitRightId!, radioForCardId(splitRightId)!.name)"
                @save-radio="savingGuestCardId = splitRightId"
              />
              <div v-else class="flex flex-1 items-center justify-center text-sm text-muted">
                Select a radio in the sidebar for the right pane.
              </div>
            </template>
          </RadioBoardSplitPanes>
        </div>
        <div
          v-else
          ref="pageBody"
          class="min-h-0 min-w-0 flex-1 overflow-hidden"
          @scroll.passive="onScroll"
        >
          <RadioCard
            v-for="radio in openRadios"
            v-show="isPopout ? radio.id === String(route.query.popout) : radio.id === singleVisibleId"
            :key="radio.id"
            :radio="radio"
            :guest="cardById(radio.id)?.guest !== undefined"
            :focused="focusedCardId === radio.id"
            :embedded="splitMode"
            fill
            @focus="focusCard(radio.id)"
            @close="closeRadio(radio.id)"
            @save-radio="savingGuestCardId = radio.id"
          />
        </div>
      </div>
    </div>
  </AppPage>

  <SavedRadioEditor v-model:open="newRadioOpen" @save="onNewRadioSave" />
  <SavedRadioEditor
    v-model:open="saveRadioOpen"
    lock-model
    :initial-name="savingGuest?.name"
    :initial-manufacturer="savingGuest?.manufacturer"
    :initial-model="savingGuest?.model"
    :initial-baud-rate="savingGuest?.baudRate"
    :initial-serial-port="savingGuest?.serialPort"
    @save="onGuestRadioSave"
  />
</template>
