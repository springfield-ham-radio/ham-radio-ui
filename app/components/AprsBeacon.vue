<script setup lang="ts">
import {
  APRS_BEACON_INTERVAL_DEFAULT,
  APRS_BEACON_INTERVAL_MIN,
  APRS_BEACON_MAX_MESSAGES,
  APRS_BEACON_PATH_DEFAULT,
  APRS_BEACON_SYMBOLS,
  beaconMessageRowError,
  normalizeBeaconComments,
  aprsBeaconSettingsError,
  beaconAltitudeError,
  beaconCommentError,
  beaconCommentLengthHint,
  beaconCommentMaxLength,
  capBeaconCommentInput,
  beaconPathError,
  normalizeBeaconComment,
  applyBeaconFormSharedFields,
  clampBeaconIntervalMinutes,
  defaultSavedRadioAprsBeacon,
  parseBeaconAltitudeFeet,
  type SavedRadioAprsBeacon,
} from '~/utils/aprs-beacon';
import {
  formatAprsBeaconSummaryPosition,
  resolveAprsBeaconStationPoint,
  resolveBeaconForSend,
} from '~/utils/aprs-beacon-location';
import { landingDevFixture } from '~/utils/landing-dev-fixture';
import { landingFixtureActiveOnClient } from '~/utils/landing-fixture-guard';
import { canonicalAx25Call } from '~/utils/aprs-ax25';
import { callsignError } from '~/utils/aprs-message';
import {
  dmsInputFromDecimal,
  emptyDmsInput,
  formatLatitude,
  formatLongitude,
  parseDmsInput,
  type DmsInput,
  type DmsParseResult,
} from '~/utils/location-format';

const props = defineProps<{
  cardId?: string;
  mine: string;
}>();

const host = useAprsHost();
const { formatDateTime } = useTimeFormat();
const { radioById, rememberSavedRadioAprsBeacon } = useSavedRadios();
const { store: antennaStore, selectedStationId } = useStationAntennas();
const landingFixture = computed(() => landingFixtureActiveOnClient());

if (props.cardId) {
  host.watchCard(props.cardId);
}

const snapshot = computed(() => (props.cardId ? host.snapshots.value[props.cardId] : undefined));
const modalOpen = ref(false);
const modalValidated = ref(false);
const latTouched = ref(false);
const lonTouched = ref(false);
const altTouched = ref(false);

const STATIONS_PREFERENCES_PATH = '/preferences?section=stations';
const STATION_LOCATION_PICK_HINT = 'No station location set';
const STATION_LOCATION_SEND_HINT = 'Station location is not set. Set it in Preferences → Stations or choose Custom.';

const settings = ref<SavedRadioAprsBeacon>(defaultSavedRadioAprsBeacon());
const locationMode = ref<'station' | 'custom'>('custom');
const latitudeDms = ref<DmsInput>(emptyDmsInput('latitude'));
const longitudeDms = ref<DmsInput>(emptyDmsInput('longitude'));
const altitudeText = ref('');
const symbolKey = ref('/-');
const intervalArmed = ref(false);
const messageRows = ref<string[]>(['']);
const lastCustomDms = ref<{ latitude: DmsInput; longitude: DmsInput } | undefined>(undefined);

function parsedDecimal(result: DmsParseResult): number | undefined {
  return 'value' in result ? result.value : undefined;
}

interface FormSnapshot {
  settings: SavedRadioAprsBeacon;
  latitudeDms: DmsInput;
  longitudeDms: DmsInput;
  altitudeText: string;
  symbolKey: string;
  intervalArmed: boolean;
  locationMode: 'station' | 'custom';
  messageRows: string[];
}

function captureFormSnapshot(): FormSnapshot {
  return {
    settings: { ...settings.value },
    latitudeDms: { ...latitudeDms.value },
    longitudeDms: { ...longitudeDms.value },
    altitudeText: altitudeText.value,
    symbolKey: symbolKey.value,
    intervalArmed: intervalArmed.value,
    locationMode: locationMode.value,
    messageRows: [...messageRows.value],
  };
}

let modalBaseline: FormSnapshot = captureFormSnapshot();

function applySnapshot(snapshot: FormSnapshot): void {
  settings.value = { ...snapshot.settings };
  latitudeDms.value = { ...snapshot.latitudeDms };
  longitudeDms.value = { ...snapshot.longitudeDms };
  altitudeText.value = snapshot.altitudeText;
  symbolKey.value = snapshot.symbolKey;
  intervalArmed.value = snapshot.intervalArmed;
  locationMode.value = snapshot.locationMode;
  messageRows.value = snapshot.messageRows.length > 0 ? [...snapshot.messageRows] : [''];
}

const linkedStationId = computed(() => radioById(props.cardId)?.stationId);

const stationPoint = computed(() => resolveAprsBeaconStationPoint(antennaStore.value, linkedStationId.value));

const canPickStationLocation = computed(() => stationPoint.value !== undefined);

const stationLocationMissing = computed(() => locationMode.value === 'station' && !stationPoint.value);

const stationLocationSummary = computed(() => {
  const point = stationPoint.value;

  if (!point) {
    return undefined;
  }

  const position = `${formatLatitude(point.latitude)} ${formatLongitude(point.longitude)}`;

  return [point.nickname, position, ...(point.gridsquare ? [point.gridsquare] : [])].join(' · ');
});

function customCoordinateInputsEmpty(): boolean {
  const latitude = parseDmsInput(latitudeDms.value, 'latitude');
  const longitude = parseDmsInput(longitudeDms.value, 'longitude');

  return latitude.empty && longitude.empty;
}

const badgeLocationSourceLabel = computed(() =>
  ((settings.value.locationSource ?? 'custom') === 'station' ? 'Station' : 'Custom'));

function applyStored(stored: SavedRadioAprsBeacon): void {
  const mode = stored.locationSource === 'station' ? 'station' : 'custom';
  locationMode.value = mode;
  settings.value = { ...stored };
  messageRows.value = stored.comments?.length ? [...stored.comments] : [''];
  altitudeText.value = stored.altitudeFt !== undefined ? String(stored.altitudeFt) : '';
  symbolKey.value = `${stored.symbolTable}${stored.symbolCode}`;

  if (mode === 'custom') {
    latitudeDms.value = dmsInputFromDecimal(stored.latitude, 'latitude');
    longitudeDms.value = dmsInputFromDecimal(stored.longitude, 'longitude');
    return;
  }

  latitudeDms.value = emptyDmsInput('latitude');
  longitudeDms.value = emptyDmsInput('longitude');
}

function initializeNewRadioBeacon(): void {
  const point = stationPoint.value;
  settings.value = defaultSavedRadioAprsBeacon();
  messageRows.value = [''];
  altitudeText.value = '';
  symbolKey.value = '/-';

  if (point) {
    locationMode.value = 'station';
    settings.value = {
      ...settings.value,
      locationSource: 'station',
      latitude: point.latitude,
      longitude: point.longitude,
    };
    latitudeDms.value = emptyDmsInput('latitude');
    longitudeDms.value = emptyDmsInput('longitude');
    return;
  }

  locationMode.value = 'custom';
  latitudeDms.value = emptyDmsInput('latitude');
  longitudeDms.value = emptyDmsInput('longitude');
  messageRows.value = [''];
}

function onCoordinateInput(axis: 'latitude' | 'longitude'): void {
  if (axis === 'latitude') {
    latTouched.value = true;
    return;
  }

  lonTouched.value = true;
}

function draftFromParts(
  settingsBase: SavedRadioAprsBeacon,
  latDms: DmsInput,
  lonDms: DmsInput,
  altText: string,
): SavedRadioAprsBeacon | undefined {
  const latitude = parsedDecimal(parseDmsInput(latDms, 'latitude'));
  const longitude = parsedDecimal(parseDmsInput(lonDms, 'longitude'));

  if (latitude === undefined || longitude === undefined) {
    return undefined;
  }

  const altitude = parseBeaconAltitudeFeet(altText);

  if (altitude.error) {
    return undefined;
  }

  const { altitudeFt: _dropped, comments: _comments, ...settingsRest } = settingsBase;

  const altitudeFt = altitude.feet;
  const comments = normalizeBeaconComments(messageRows.value, altitudeFt);

  return {
    ...settingsRest,
    latitude,
    longitude,
    ...(comments ? { comments } : {}),
    ...(altitudeFt !== undefined ? { altitudeFt } : {}),
  };
}

watch(
  () => [landingFixture.value, radioById(props.cardId)?.aprsBeacon] as const,
  ([landing, stored]) => {
    if (landing) {
      applyStored(landingDevFixture().aprsBeacon);
      return;
    }

    if (stored) {
      applyStored(stored);
      return;
    }

    initializeNewRadioBeacon();
  },
  { immediate: true },
);

watch([selectedStationId, linkedStationId, stationPoint, canPickStationLocation], () => {
  if (modalOpen.value) {
    return;
  }

  if (landingFixture.value) {
    applyStored(landingDevFixture().aprsBeacon);
    return;
  }

  if (!radioById(props.cardId)?.aprsBeacon) {
    initializeNewRadioBeacon();
  }
});

watch(locationMode, (mode, previous) => {
  if (mode === previous) {
    return;
  }

  if (previous === 'custom' && mode === 'station') {
    lastCustomDms.value = {
      latitude: { ...latitudeDms.value },
      longitude: { ...longitudeDms.value },
    };
    return;
  }

  if (mode !== 'custom') {
    return;
  }

  if (lastCustomDms.value) {
    latitudeDms.value = { ...lastCustomDms.value.latitude };
    longitudeDms.value = { ...lastCustomDms.value.longitude };
    return;
  }

  const point = stationPoint.value;

  if (customCoordinateInputsEmpty() && point) {
    latitudeDms.value = dmsInputFromDecimal(point.latitude, 'latitude');
    longitudeDms.value = dmsInputFromDecimal(point.longitude, 'longitude');
    return;
  }

  const useSavedCustom = (settings.value.locationSource ?? 'custom') === 'custom';
  const latitude = useSavedCustom ? settings.value.latitude : (point?.latitude ?? settings.value.latitude);
  const longitude = useSavedCustom ? settings.value.longitude : (point?.longitude ?? settings.value.longitude);
  latitudeDms.value = dmsInputFromDecimal(latitude, 'latitude');
  longitudeDms.value = dmsInputFromDecimal(longitude, 'longitude');
});

watch(altitudeText, () => {
  const feet = parseBeaconAltitudeFeet(altitudeText.value).feet;
  let changed = false;
  const next = messageRows.value.map((row) => {
    const normalized = normalizeBeaconComment(row, feet);

    if (normalized !== row) {
      changed = true;
    }

    return normalized;
  });

  if (changed) {
    messageRows.value = next;
  }
});

const symbolItems = APRS_BEACON_SYMBOLS.map((entry) => ({
  label: entry.label,
  value: `${entry.table}${entry.code}`,
}));

function showLatFieldError(): boolean {
  return latTouched.value || modalValidated.value;
}

function showLonFieldError(): boolean {
  return lonTouched.value || modalValidated.value;
}

function showAltFieldError(): boolean {
  return altTouched.value || modalValidated.value;
}

function coordinateFieldError(axis: 'latitude' | 'longitude', touched: boolean): string | undefined {
  if (!touched && !modalValidated.value) {
    return undefined;
  }

  const parsed = parseDmsInput(axis === 'latitude' ? latitudeDms.value : longitudeDms.value, axis);

  if ('error' in parsed) {
    return parsed.error;
  }

  if (parsed.empty) {
    return axis === 'latitude'
      ? 'Enter latitude in degrees, minutes, and seconds.'
      : 'Enter longitude in degrees, minutes, and seconds.';
  }

  return undefined;
}

const latitudeError = computed(() =>
  (locationMode.value === 'custom' ? coordinateFieldError('latitude', latTouched.value) : undefined));

const longitudeError = computed(() =>
  (locationMode.value === 'custom' ? coordinateFieldError('longitude', lonTouched.value) : undefined));

const messageAltitudeFt = computed(() => parseBeaconAltitudeFeet(altitudeText.value).feet);

const messageMaxLength = computed(() => beaconCommentMaxLength(messageAltitudeFt.value));

const canAddMessage = computed(() => messageRows.value.length < APRS_BEACON_MAX_MESSAGES);

function messageLengthHint(index: number): string {
  return beaconCommentLengthHint(messageRows.value[index] ?? '', messageAltitudeFt.value);
}

function messageRowError(index: number): string | undefined {
  if (!modalValidated.value) {
    return undefined;
  }

  return beaconMessageRowError(index + 1, messageRows.value[index] ?? '', messageAltitudeFt.value);
}

function messageRowsSaveError(): string | undefined {
  for (let index = 0; index < messageRows.value.length; index += 1) {
    const row = messageRows.value[index] ?? '';

    if (row.trim().length === 0) {
      continue;
    }

    const error = beaconMessageRowError(index + 1, row, messageAltitudeFt.value);

    if (error) {
      return error;
    }
  }

  return undefined;
}

const altitudeError = computed(() => (showAltFieldError() ? beaconAltitudeError(altitudeText.value) : undefined));
const pathError = computed(() => (modalValidated.value ? beaconPathError(settings.value.path) : undefined));

const draftFromForm = computed((): SavedRadioAprsBeacon | undefined =>
  draftFromParts(settings.value, latitudeDms.value, longitudeDms.value, altitudeText.value));

const formError = computed(() => {
  const altitude = parseBeaconAltitudeFeet(altitudeText.value);

  if (altitude.error) {
    return altitude.error;
  }

  if (locationMode.value === 'station') {
    const altitude = parseBeaconAltitudeFeet(altitudeText.value);

    if (altitude.error) {
      return altitude.error;
    }

    if (modalValidated.value && pathError.value) {
      return pathError.value;
    }

    if (modalValidated.value) {
      const resolved = resolvedBeaconSettings();

      return resolved ? aprsBeaconSettingsError(resolved) : undefined;
    }

    return undefined;
  }

  const latitude = parseDmsInput(latitudeDms.value, 'latitude');
  const longitude = parseDmsInput(longitudeDms.value, 'longitude');

  if ('error' in latitude) {
    return latitude.error;
  }

  if ('error' in longitude) {
    return longitude.error;
  }

  if (latitude.empty || longitude.empty) {
    return 'Enter latitude and longitude in degrees, minutes, and seconds.';
  }

  if (!draftFromForm.value) {
    return 'Enter a valid latitude and longitude';
  }

  return aprsBeaconSettingsError(draftFromForm.value);
});

function buildSettings(): SavedRadioAprsBeacon | undefined {
  const altitudeFt = parseBeaconAltitudeFeet(altitudeText.value).feet;
  const comments = normalizeBeaconComments(messageRows.value, altitudeFt);
  const { comments: _stored, ...settingsWithoutMessages } = settings.value;
  const shared = applyBeaconFormSharedFields(
    {
      ...settingsWithoutMessages,
      ...(comments ? { comments } : {}),
    },
    {
      altitudeText: altitudeText.value,
      symbolTable: settings.value.symbolTable,
      symbolCode: settings.value.symbolCode,
    },
  );

  if (!shared) {
    return undefined;
  }

  if (locationMode.value === 'station') {
    const point = stationPoint.value;

    return {
      ...shared,
      locationSource: 'station',
      latitude: point?.latitude ?? settings.value.latitude,
      longitude: point?.longitude ?? settings.value.longitude,
    };
  }

  const draft = draftFromParts(shared, latitudeDms.value, longitudeDms.value, altitudeText.value);

  if (!draft || aprsBeaconSettingsError(draft)) {
    return undefined;
  }

  const { locationSource: _removed, ...custom } = draft;

  return custom;
}

function resolvedBeaconSettings(source?: SavedRadioAprsBeacon): SavedRadioAprsBeacon | undefined {
  const draft = source ?? buildSettings();

  if (!draft) {
    return undefined;
  }

  return resolveBeaconForSend(draft, stationPoint.value);
}

const mineReady = computed(() => canonicalAx25Call(props.mine) !== undefined);
const mineBlock = computed(() => (mineReady.value ? undefined : callsignError(props.mine) ?? 'Set My callsign to beacon'));

const kissBlock = computed(() => {
  if (!snapshot.value?.connected) {
    return 'Listen is not open. Nothing was sent.';
  }

  if (!snapshot.value.hardwareTransmit) {
    return 'This session does not transmit.';
  }

  if (!snapshot.value.kissConfirmed) {
    return 'This Listen has no AX.25 UI frame. A KISS frame that is not a UI frame does not count. Nothing was sent.';
  }

  return undefined;
});

const stationLocationBlock = computed(() => {
  const draft = buildSettings();

  if (!draft) {
    return undefined;
  }

  if ((draft.locationSource ?? 'custom') !== 'station') {
    return undefined;
  }

  return resolvedBeaconSettings(draft) ? undefined : STATION_LOCATION_SEND_HINT;
});

const sendBlock = computed(() => mineBlock.value ?? formError.value ?? stationLocationBlock.value ?? kissBlock.value);

const intervalFormGateError = computed(() => {
  const resolved = resolvedBeaconSettings();

  if (resolved) {
    return aprsBeaconSettingsError(resolved);
  }

  if (locationMode.value === 'station') {
    return formError.value;
  }

  return formError.value ?? 'Enter latitude and longitude in degrees, minutes, and seconds.';
});

const intervalDisarmBlocked = computed(() => Boolean(mineBlock.value ?? intervalFormGateError.value));

const intervalBlocked = computed(() => intervalDisarmBlocked.value || Boolean(stationLocationBlock.value));

const intervalSwitchDisabled = computed(() => {
  if (intervalDisarmBlocked.value) {
    return true;
  }

  return Boolean(stationLocationBlock.value && !intervalArmed.value);
});

const beaconLastSentAt = computed((): number | null => {
  const detail = snapshot.value?.lastBeaconDetail;
  const at = snapshot.value?.lastBeaconAt;

  if (at !== undefined && detail === 'Sent') {
    return at;
  }

  return null;
});

const beaconLastMessage = computed(() => snapshot.value?.lastBeaconMessage);

const beaconStatusText = computed(() => {
  const detail = snapshot.value?.lastBeaconDetail;

  if (!detail) {
    return 'Not sent this connection';
  }

  if (beaconLastSentAt.value !== null) {
    return '';
  }

  return detail;
});

const beaconStatusSummary = computed(() => {
  const at = beaconLastSentAt.value;

  if (at === null) {
    return beaconStatusText.value;
  }

  const msg = beaconLastMessage.value;
  const time = formatDateTime(at, { seconds: true });

  if (msg && msg.total > 1) {
    return `Sent ${time} · message ${msg.position} of ${msg.total}`;
  }

  return `Sent ${time}`;
});

const savedMessageCount = computed(() => {
  const comments = settings.value.comments;

  return comments?.length ?? 0;
});

const beaconSendFailed = computed(() => snapshot.value?.lastBeaconDetail?.startsWith('Not sent') === true);

const beaconNeedsSetup = computed(() => !mineReady.value || !resolvedBeaconSettings());

const intervalWaitingForKiss = computed(() =>
  snapshot.value?.beaconIntervalArmed === true && snapshot.value.kissConfirmed !== true);

const beaconNowTooltip = computed(() => {
  const block = sendBlock.value;

  if (!block) {
    return undefined;
  }

  if (kissBlock.value && block === kissBlock.value) {
    return 'Waiting for KISS confirmation';
  }

  return block;
});

const badgeLabel = computed(() => {
  const sourceSuffix = ` · ${badgeLocationSourceLabel.value}`;

  if (beaconNeedsSetup.value) {
    return 'Beacon: Set up';
  }

  if (intervalWaitingForKiss.value) {
    return 'Beacon: Interval on · waiting for KISS';
  }

  const messageSuffix = savedMessageCount.value > 1 ? ` · ${savedMessageCount.value} messages` : '';

  if (snapshot.value?.beaconIntervalArmed) {
    return `Beacon: Interval on · every ${settings.value.intervalMinutes} min${messageSuffix}${sourceSuffix}`;
  }

  return `Beacon: Interval off${sourceSuffix}`;
});

const badgeColor = computed((): 'neutral' | 'success' | 'warning' => {
  if (beaconSendFailed.value) {
    return 'warning';
  }

  if (intervalWaitingForKiss.value) {
    return 'neutral';
  }

  if (snapshot.value?.beaconIntervalArmed) {
    return 'success';
  }

  return 'neutral';
});

const badgeTooltip = computed(() => {
  if (intervalWaitingForKiss.value) {
    return 'Beacons start when HamBench confirms the radio is in KISS mode.';
  }

  const status = beaconStatusSummary.value;

  if (!snapshot.value?.beaconIntervalArmed) {
    return `${status}. Off each Connect.`;
  }

  return status;
});

const modalSettingsSummary = computed(() => {
  const draft = buildSettings();
  const resolved = draft ? resolvedBeaconSettings(draft) : undefined;
  const position = resolved
    ? formatAprsBeaconSummaryPosition(resolved.latitude, resolved.longitude)
    : 'No position';
  const summarySettings = resolved ?? draft;

  if (!summarySettings) {
    return undefined;
  }

  const symbol = APRS_BEACON_SYMBOLS.find(
    (entry) => entry.table === summarySettings.symbolTable && entry.code === summarySettings.symbolCode,
  )?.label ?? `${summarySettings.symbolTable}${summarySettings.symbolCode}`;
  const path = summarySettings.path.trim() || 'direct';

  return `${position} · ${symbol} · ${path.toUpperCase()}`;
});

const intervalHint = `Min ${APRS_BEACON_INTERVAL_MIN}, default ${APRS_BEACON_INTERVAL_DEFAULT}. Off each Connect.`;

function onSymbol(value: string | number): void {
  const key = String(value);

  if (key.length !== 2) {
    return;
  }

  symbolKey.value = key;
  settings.value.symbolTable = key[0] ?? '/';
  settings.value.symbolCode = key[1] ?? '-';
}

function persistSettings(draftOverride?: SavedRadioAprsBeacon): void {
  const draft = draftOverride ?? buildSettings();

  if (!props.cardId || !draft) {
    return;
  }

  settings.value = draft;
  rememberSavedRadioAprsBeacon(props.cardId, draft);
}

function onPath(value: string | number): void {
  settings.value.path = String(value).toUpperCase();
}

function onMessageInput(index: number, value: string | number): void {
  const text = capBeaconCommentInput(String(value), messageAltitudeFt.value);
  const next = [...messageRows.value];

  next[index] = text;
  messageRows.value = next;
}

function addMessageRow(): void {
  if (!canAddMessage.value) {
    return;
  }

  messageRows.value = [...messageRows.value, ''];
}

function removeMessageRow(index: number): void {
  if (messageRows.value.length <= 1) {
    messageRows.value = [''];
    return;
  }

  messageRows.value = messageRows.value.filter((_row, rowIndex) => rowIndex !== index);
}

function onIntervalMinutes(value: string | number): void {
  settings.value.intervalMinutes = clampBeaconIntervalMinutes(Number(value));
}

async function onBeaconNow(): Promise<void> {
  if (!props.cardId || sendBlock.value) {
    return;
  }

  const draft = buildSettings();
  const resolved = draft ? resolvedBeaconSettings(draft) : undefined;

  if (!draft || !resolved) {
    return;
  }

  settings.value = draft;
  persistSettings();
  await host.sendBeacon(props.cardId, { mine: props.mine, settings: draft });
}

function onIntervalForm(armed: boolean): void {
  if (intervalBlocked.value) {
    return;
  }

  intervalArmed.value = Boolean(armed);
}

watch(() => snapshot.value?.beaconIntervalArmed, (armed) => {
  if (!modalOpen.value) {
    intervalArmed.value = armed === true;
  }
});

function disarmInterval(): void {
  if (!props.cardId || !intervalArmed.value) {
    return;
  }

  intervalArmed.value = false;
  host.setBeaconInterval(props.cardId, {
    armed: false,
    minutes: settings.value.intervalMinutes,
    mine: props.mine,
    settings: buildSettings() ?? { ...settings.value },
  });
}

watch(intervalDisarmBlocked, (blocked) => {
  if (blocked && !modalOpen.value) {
    disarmInterval();
  }
});

watch(
  () => snapshot.value?.hardwareTransmit,
  (on) => {
    if (on === false) {
      disarmInterval();
    }
  },
);

function applySavedInterval(draft: SavedRadioAprsBeacon): void {
  if (!props.cardId) {
    return;
  }

  const sessionArmed = snapshot.value?.beaconIntervalArmed === true;

  if (!intervalArmed.value) {
    host.setBeaconInterval(props.cardId, {
      armed: false,
      minutes: draft.intervalMinutes,
      mine: props.mine,
      settings: draft,
    });
    return;
  }

  if (intervalBlocked.value && !sessionArmed) {
    return;
  }

  host.setBeaconInterval(props.cardId, {
    armed: true,
    minutes: draft.intervalMinutes,
    mine: props.mine,
    settings: draft,
  });
}

function openModal(): void {
  modalValidated.value = false;
  latTouched.value = false;
  lonTouched.value = false;
  altTouched.value = false;
  intervalArmed.value = snapshot.value?.beaconIntervalArmed === true;
  lastCustomDms.value = undefined;
  modalBaseline = captureFormSnapshot();
  modalOpen.value = true;
}

function cancelModal(): void {
  lastCustomDms.value = undefined;
  applySnapshot(modalBaseline);
  modalValidated.value = false;
  modalOpen.value = false;
}

function saveModal(): void {
  modalValidated.value = true;

  const rejected = locationMode.value === 'station'
    ? [formError.value, pathError.value, altitudeError.value, messageRowsSaveError()]
    : [formError.value, pathError.value, latitudeError.value, longitudeError.value, altitudeError.value, messageRowsSaveError()];

  if (rejected.some(Boolean)) {
    return;
  }

  const draft = buildSettings();

  if (!draft) {
    return;
  }

  settings.value = draft;
  messageRows.value = draft.comments?.length ? [...draft.comments] : [''];
  persistSettings(draft);
  applySavedInterval(draft);
  modalOpen.value = false;
}
</script>

<template>
  <section class="rounded-md border border-default p-2">
    <h3 class="mb-2 text-sm font-medium text-highlighted">Beacon</h3>
    <div class="flex flex-wrap items-center gap-2">
      <UTooltip :text="badgeTooltip">
        <UButton
          size="sm"
          :color="badgeColor"
          variant="subtle"
          :label="badgeLabel"
          :trailing-icon="beaconSendFailed ? 'i-lucide-alert-triangle' : undefined"
          aria-haspopup="dialog"
          @click="openModal"
        />
      </UTooltip>
      <UTooltip v-if="sendBlock" :text="beaconNowTooltip">
        <UButton color="neutral" variant="solid" label="Beacon now" disabled />
      </UTooltip>
      <UButton
        v-else
        color="neutral"
        variant="solid"
        label="Beacon now"
        @click="onBeaconNow"
      />
    </div>

    <UModal
      :open="modalOpen"
      title="Position beacon"
      description="Position beacon for KISS from station coordinates or custom WGS84. The radio GPS is not read while KISS is on."
      class="max-w-lg"
      @update:open="(open) => { if (!open) cancelModal(); }"
    >
      <template #body>
        <p class="mb-3 text-xs text-muted">
          <span v-if="beaconLastSentAt == null">{{ beaconStatusText }}</span>
          <span v-else>
            Sent <TimeText :value="beaconLastSentAt" :seconds="true" />
            <template v-if="beaconLastMessage && beaconLastMessage.total > 1">
              · message {{ beaconLastMessage.position }} of {{ beaconLastMessage.total }}
            </template>
          </span>
          <template v-if="modalSettingsSummary">
            <span class="text-muted"> · </span>
            <span :class="stationLocationMissing ? 'text-warning' : undefined">{{ modalSettingsSummary }}</span>
          </template>
        </p>
        <div class="grid gap-3">
          <div class="flex flex-wrap items-end gap-2">
            <USwitch
              :model-value="intervalArmed"
              label="Interval"
              :description="intervalHint"
              :disabled="intervalSwitchDisabled"
              @update:model-value="onIntervalForm"
            />
            <UFormField label="Every min" class="w-16 shrink-0">
              <UInput
                :model-value="String(settings.intervalMinutes)"
                inputmode="numeric"
                @update:model-value="onIntervalMinutes"
              />
            </UFormField>
          </div>
          <div class="grid gap-2">
            <div>
              <p class="text-sm font-medium text-highlighted">Messages</p>
              <p class="text-xs text-muted">Sent in order, then repeat. Position, symbol and path are the same for every message.</p>
            </div>
            <div
              v-for="(_row, index) in messageRows"
              :key="index"
              class="flex items-start gap-2"
            >
              <span class="mt-2 w-6 shrink-0 text-xs text-muted">{{ index + 1 }}</span>
              <UFormField
                class="min-w-0 flex-1"
                :label="index === 0 ? 'Message' : '\u00a0'"
                :error="messageRowError(index)"
                :hint="messageLengthHint(index)"
              >
                <UInput
                  :model-value="messageRows[index] ?? ''"
                  class="w-full"
                  :maxlength="messageMaxLength"
                  @update:model-value="(value) => onMessageInput(index, value)"
                />
              </UFormField>
              <UButton
                class="mt-0.5 shrink-0"
                color="neutral"
                variant="ghost"
                icon="i-lucide-trash-2"
                :aria-label="`Remove message ${index + 1}`"
                @click="removeMessageRow(index)"
              />
            </div>
            <UButton
              color="neutral"
              variant="outline"
              size="sm"
              label="Add message"
              icon="i-lucide-plus"
              class="w-fit"
              :disabled="!canAddMessage"
              @click="addMessageRow"
            />
          </div>
          <fieldset class="grid gap-2 border-0 p-0">
            <legend class="mb-1 text-sm font-medium text-highlighted">Location</legend>
            <div
              data-test="beacon-location-station"
              class="space-y-2 rounded-md border px-3 py-2.5"
              :class="[
                locationMode === 'station' ? 'border-primary ring-1 ring-primary' : 'border-default',
                !canPickStationLocation ? 'opacity-60' : '',
              ]"
            >
              <label
                class="flex w-full gap-3"
                :class="canPickStationLocation ? 'cursor-pointer' : 'cursor-not-allowed'"
              >
                <input
                  v-model="locationMode"
                  type="radio"
                  class="mt-0.5 size-4 shrink-0 accent-primary"
                  name="beacon-location-mode"
                  value="station"
                  :disabled="!canPickStationLocation"
                >
                <span class="min-w-0 flex-1 space-y-1 text-sm">
                  <span class="block font-medium text-highlighted">Station location</span>
                  <span v-if="stationLocationSummary" class="block text-xs text-muted">{{ stationLocationSummary }}</span>
                  <span v-else class="block text-xs text-muted">{{ STATION_LOCATION_PICK_HINT }}</span>
                </span>
              </label>
              <NuxtLink :to="STATIONS_PREFERENCES_PATH" class="text-primary pl-7 text-xs underline">
                Edit station
              </NuxtLink>
            </div>
            <div
              data-test="beacon-location-custom"
              class="space-y-3 rounded-md border px-3 py-2.5"
              :class="locationMode === 'custom' ? 'border-primary ring-1 ring-primary' : 'border-default'"
            >
              <label class="flex w-full cursor-pointer gap-3">
                <input
                  v-model="locationMode"
                  type="radio"
                  class="mt-0.5 size-4 shrink-0 accent-primary"
                  name="beacon-location-mode"
                  value="custom"
                >
                <span class="block text-sm font-medium text-highlighted">Custom</span>
              </label>
              <div v-if="locationMode === 'custom'" class="grid gap-3 pl-7">
                <DmsCoordinateInput
                  v-model="latitudeDms"
                  name="latitude"
                  axis="latitude"
                  label="Latitude"
                  required
                  :error="latitudeError"
                  @change="onCoordinateInput('latitude')"
                />
                <DmsCoordinateInput
                  v-model="longitudeDms"
                  name="longitude"
                  axis="longitude"
                  label="Longitude"
                  required
                  :error="longitudeError"
                  @change="onCoordinateInput('longitude')"
                />
              </div>
            </div>
          </fieldset>
          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <UFormField label="Altitude (feet)" :error="altitudeError">
              <UInput
                v-model="altitudeText"
                class="w-full"
                inputmode="numeric"
                @change="altTouched = true"
              />
            </UFormField>
            <UFormField label="Symbol">
              <USelect :model-value="symbolKey" :items="symbolItems" class="w-full" @update:model-value="onSymbol" />
            </UFormField>
          </div>
          <UFormField label="Digipeater path" :error="pathError" :hint="`Default ${APRS_BEACON_PATH_DEFAULT}. Empty = direct.`">
            <UInput :model-value="settings.path" class="w-full uppercase" :placeholder="APRS_BEACON_PATH_DEFAULT" @update:model-value="onPath" />
          </UFormField>
          <p class="text-xs text-muted">Connect does not beacon. Beacon now keys once after a UI frame is heard.</p>
        </div>
      </template>
      <template #footer>
        <div class="flex justify-end gap-2">
          <UButton color="neutral" variant="ghost" label="Cancel" @click="cancelModal" />
          <UButton color="primary" variant="solid" label="Save" @click="saveModal" />
        </div>
      </template>
    </UModal>
  </section>
</template>
