<script setup lang="ts">
import type { DropdownMenuItem, TabsItem, ToggleGroupItem } from '@nuxt/ui';
import { IMPORT_EXPORT_IDS } from '~/importExport/ids';
import { useImportExportRunner } from '~/importExport/runner';
import { addRadioMenuItems, persistedBoardOpenIds, type RadioBoardLayout } from '~/utils/radio-board';
import { savedRadioModelLabel, type SavedRadio, type SavedRadioDraft } from '~/utils/saved-radios';
import { DEV_FIXTURE_SERIAL_PORT } from '~/utils/add-to-radio-dev-fixture';
import { LANDING_TM_D710_FIXTURE_MODEL } from '~/utils/landing-tm-d710-dev-fixture';
import { landingFixtureEnabled } from '~/utils/landing-fixture-guard';
import { useLandingReady } from '~/composables/useLandingReady';
import { pageNavPillsProps, pageNavPillsUi } from '~/utils/header-ui';
import type { ConnectionStatus } from '~/utils/connection-status';
import {
  buildCardConnectionStatus,
  buildCardOpenPillStatus,
  useCardConnectionLookup,
} from '~/composables/useCardConnectionLookup';
import { radioBoardConnectedCount, radioPageStatusLine } from '~/utils/radio-page-status';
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
} = useRadioBoard();
const { disconnect } = useCat();
const { confirmCloseDiscard } = useUnsavedMemoryConfirm();
const pageBody = useTemplateRef<HTMLElement>('pageBody');
const { scrolled, onScroll } = useScrolledShadow(pageBody);
const radioPillsNav = useTemplateRef<HTMLElement>('radioPillsNav');
const route = useRoute();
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

const tabbed = computed(() => layout.value === 'tabs' && openRadios.value.length > 1);

const cardConnectionLookup = useCardConnectionLookup();

const pageSubtitle = computed(() =>
  radioPageStatusLine(
    openRadios.value.length,
    radioBoardConnectedCount(cards.value, (card) =>
      buildCardConnectionStatus(card.id, cardConnectionLookup.value),
    ),
  ),
);

const activeTabId = computed({
  get(): string {
    const focused = focusedCardId.value;

    if (focused && openRadios.value.some((radio) => radio.id === focused)) {
      return focused;
    }

    return openRadios.value[0]?.id ?? '';
  },
  set(id: string | number) {
    focusCard(String(id));
  },
});

type RadioOpenPillItem = TabsItem & {
  pillBadge: ConnectionStatus;
  pillStateSuffix: string | undefined;
};

const pillItems = computed<RadioOpenPillItem[]>(() =>
  openRadios.value.map((radio) => {
    const { badge, suffix } = buildCardOpenPillStatus(
      radio.id,
      radio.name,
      cardConnectionLookup.value,
    );

    return {
      label: radio.name,
      value: radio.id,
      pillBadge: badge,
      pillStateSuffix: suffix,
    };
  }),
);

function scrollActivePillIntoView(): void {
  nextTick(() => {
    const active = radioPillsNav.value?.querySelector('[data-state="active"]');

    active?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  });
}

watch(activeTabId, scrollActivePillIntoView);
watch(
  () => openRadios.value.length,
  () => scrollActivePillIntoView(),
);

const panelClass = computed(() => {
  if (tabbed.value || openRadios.value.length <= 1) {
    return 'grid-cols-1 grid-rows-1 overflow-hidden';
  }

  return 'grid-cols-1 auto-rows-[minmax(36rem,1fr)] overflow-auto xl:grid-cols-2';
});

const layoutToggleItems: ToggleGroupItem[] = [
  {
    value: 'tabs',
    icon: 'i-lucide-gallery-horizontal',
    title: 'Tabs',
    'aria-label': 'Show radios in tabs',
  },
  {
    value: 'tile',
    icon: 'i-lucide-layout-grid',
    title: 'Tile',
    'aria-label': 'Tile radios',
  },
];

const layoutToggle = requiredToggleGroupModel(
  () => layout.value,
  (next: RadioBoardLayout) => setLayout(next),
);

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
  <AppPage
    page="radio"
    body="fill"
    :subtitle="pageSubtitle"
    :help="RADIO_PAGE_HELP"
    :scrolled="!tabbed && scrolled"
  >
    <template #secondary>
      <UToggleGroup
        v-model="layoutToggle"
        attached
        size="md"
        color="neutral"
        variant="outline"
        active-variant="subtle"
        :items="layoutToggleItems"
      />
    </template>
    <template #primary="{ compact }">
      <UDropdownMenu :items="addRadioItems">
        <UButton
          icon="i-lucide-plus"
          color="primary"
          size="md"
          :label="compact ? undefined : 'Add radio'"
          aria-label="Add radio"
        />
      </UDropdownMenu>
    </template>

    <div class="flex h-full min-h-0 flex-col">
      <ContentToolbar v-if="tabbed" background="canvas" data-test="radio-open-pills-toolbar">
        <div ref="radioPillsNav" class="min-w-0">
          <UTabs
            v-model="activeTabId"
            v-bind="pageNavPillsProps"
            :items="pillItems"
            :ui="pageNavPillsUi"
          >
            <template #default="{ item }">{{ item.label }}<span v-if="item.pillStateSuffix" class="sr-only">{{ item.pillStateSuffix }}</span></template>
            <template #trailing="{ item }">
              <span
                v-if="item.pillBadge.state !== 'disconnected'"
                aria-hidden="true"
                class="inline-flex shrink-0"
              >
                <ConnectionStatusBadge
                  :status="item.pillBadge"
                  variant="compact"
                  size="xs"
                  :live="false"
                />
              </span>
            </template>
          </UTabs>
        </div>
      </ContentToolbar>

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
        Read from a connected radio, or open one you already saved. Tabs shows one radio at a time. Tile places them side by side.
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

      <div v-else class="flex min-h-0 flex-1 flex-col overflow-hidden px-4 pt-2 pb-4">
        <div
          ref="pageBody"
          class="grid min-h-0 min-w-0 flex-1 gap-3"
          :class="panelClass"
          @scroll.passive="onScroll"
        >
          <RadioCard
            v-for="radio in openRadios"
            v-show="!tabbed || radio.id === activeTabId"
            :key="radio.id"
            :radio="radio"
            :guest="cardById(radio.id)?.guest !== undefined"
            :focused="focusedCardId === radio.id"
            :fill="tabbed || openRadios.length === 1"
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
