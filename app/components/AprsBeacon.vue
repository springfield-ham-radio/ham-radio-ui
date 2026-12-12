<script setup lang="ts">
import {
  APRS_BEACON_INTERVAL_DEFAULT,
  APRS_BEACON_INTERVAL_MIN,
  APRS_BEACON_PATH_DEFAULT,
  APRS_BEACON_SYMBOLS,
  aprsBeaconSettingsError,
  beaconAltitudeError,
  beaconCommentError,
  beaconCommentLengthHint,
  beaconCommentMaxLength,
  capBeaconCommentInput,
  beaconPathError,
  normalizeBeaconComment,
  clampBeaconIntervalMinutes,
  defaultSavedRadioAprsBeacon,
  parseBeaconAltitudeFeet,
  type SavedRadioAprsBeacon,
} from '~/utils/aprs-beacon';
import {
  formatAprsBeaconSummaryPosition,
  resolveAprsBeaconLocation,
} from '~/utils/aprs-beacon-location';
import { landingDevFixture } from '~/utils/landing-dev-fixture';
import { landingFixtureActiveOnClient } from '~/utils/landing-fixture-guard';
import { canonicalAx25Call } from '~/utils/aprs-ax25';
import { callsignError } from '~/utils/aprs-message';
import { formatAprsHeardAt } from '~/utils/aprs-display';
import {
  dmsInputFromDecimal,
  emptyDmsInput,
  parseDmsInput,
  type DmsInput,
  type DmsParseResult,
} from '~/utils/location-format';

const props = defineProps<{
  cardId?: string;
  mine: string;
}>();

const host = useAprsHost();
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
const prefillSourceLabel = ref<string | undefined>();

const settings = ref<SavedRadioAprsBeacon>(defaultSavedRadioAprsBeacon());
const latitudeDms = ref<DmsInput>(emptyDmsInput('latitude'));
const longitudeDms = ref<DmsInput>(emptyDmsInput('longitude'));
const altitudeText = ref('');
const symbolKey = ref('/-');
const intervalArmed = ref(false);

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
}

function captureFormSnapshot(): FormSnapshot {
  return {
    settings: { ...settings.value },
    latitudeDms: { ...latitudeDms.value },
    longitudeDms: { ...longitudeDms.value },
    altitudeText: altitudeText.value,
    symbolKey: symbolKey.value,
    intervalArmed: intervalArmed.value,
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
}

function applyStored(stored: SavedRadioAprsBeacon): void {
  prefillSourceLabel.value = undefined;
  settings.value = { ...stored };
  latitudeDms.value = dmsInputFromDecimal(stored.latitude, 'latitude');
  longitudeDms.value = dmsInputFromDecimal(stored.longitude, 'longitude');
  altitudeText.value = stored.altitudeFt !== undefined ? String(stored.altitudeFt) : '';
  symbolKey.value = `${stored.symbolTable}${stored.symbolCode}`;
}

function applyPrefill(): void {
  const prefill = resolveAprsBeaconLocation(antennaStore.value);

  if (!prefill) {
    latitudeDms.value = emptyDmsInput('latitude');
    longitudeDms.value = emptyDmsInput('longitude');
    altitudeText.value = '';
    prefillSourceLabel.value = undefined;
    settings.value = defaultSavedRadioAprsBeacon();
    symbolKey.value = '/-';
    return;
  }

  prefillSourceLabel.value = prefill.label;
  settings.value = defaultSavedRadioAprsBeacon();
  latitudeDms.value = dmsInputFromDecimal(prefill.latitude, 'latitude');
  longitudeDms.value = dmsInputFromDecimal(prefill.longitude, 'longitude');
  altitudeText.value = '';
  symbolKey.value = '/-';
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

  const { altitudeFt: _dropped, ...settingsRest } = settingsBase;

  const altitudeFt = altitude.feet;
  const comment = settingsRest.comment
    ? normalizeBeaconComment(settingsRest.comment, altitudeFt)
    : undefined;

  return {
    ...settingsRest,
    latitude,
    longitude,
    ...(comment ? { comment } : {}),
    ...(altitudeFt !== undefined ? { altitudeFt } : {}),
  };
}

function buildSettingsFromFormSnapshot(snapshot: FormSnapshot): SavedRadioAprsBeacon | undefined {
  const draft = draftFromParts(snapshot.settings, snapshot.latitudeDms, snapshot.longitudeDms, snapshot.altitudeText);

  if (!draft || aprsBeaconSettingsError(draft)) {
    return undefined;
  }

  return draft;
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

    applyPrefill();
  },
  { immediate: true },
);

watch(selectedStationId, () => {
  if (landingFixture.value) {
    applyStored(landingDevFixture().aprsBeacon);
    return;
  }

  if (!radioById(props.cardId)?.aprsBeacon) {
    applyPrefill();
  }
});

watch(altitudeText, () => {
  const comment = settings.value.comment;

  if (!comment) {
    return;
  }

  const feet = parseBeaconAltitudeFeet(altitudeText.value).feet;
  const normalized = normalizeBeaconComment(comment, feet);

  if (normalized !== comment) {
    settings.value.comment = normalized.length > 0 ? normalized : undefined;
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

const latitudeError = computed(() => coordinateFieldError('latitude', latTouched.value));

const longitudeError = computed(() => coordinateFieldError('longitude', lonTouched.value));

const commentAltitudeFt = computed(() => parseBeaconAltitudeFeet(altitudeText.value).feet);

const commentMaxLength = computed(() => beaconCommentMaxLength(commentAltitudeFt.value));

const commentLengthHint = computed(() => beaconCommentLengthHint(settings.value.comment ?? '', commentAltitudeFt.value));

const commentError = computed(() =>
  (modalValidated.value ? beaconCommentError(settings.value.comment ?? '', commentAltitudeFt.value) : undefined));
const altitudeError = computed(() => (showAltFieldError() ? beaconAltitudeError(altitudeText.value) : undefined));
const pathError = computed(() => (modalValidated.value ? beaconPathError(settings.value.path) : undefined));

const draftFromForm = computed((): SavedRadioAprsBeacon | undefined =>
  draftFromParts(settings.value, latitudeDms.value, longitudeDms.value, altitudeText.value));

const formError = computed(() => {
  const altitude = parseBeaconAltitudeFeet(altitudeText.value);

  if (altitude.error) {
    return altitude.error;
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
  const draft = draftFromForm.value;

  if (!draft || aprsBeaconSettingsError(draft)) {
    return undefined;
  }

  return draft;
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

const sendBlock = computed(() => mineBlock.value ?? formError.value ?? kissBlock.value);

/** Interval gate ignores in-modal field edits until Save (baseline while modal is open). */
const intervalGateSettings = computed((): SavedRadioAprsBeacon | undefined => {
  if (modalOpen.value) {
    return buildSettingsFromFormSnapshot(modalBaseline);
  }

  return buildSettings();
});

const intervalGateError = computed(() => {
  const draft = intervalGateSettings.value;

  if (!draft) {
    return formError.value ?? 'Enter latitude and longitude in degrees, minutes, and seconds.';
  }

  return aprsBeaconSettingsError(draft);
});

const intervalBlocked = computed(() => Boolean(mineBlock.value ?? intervalGateError.value ?? kissBlock.value));

const beaconStatus = computed(() => {
  const detail = snapshot.value?.lastBeaconDetail;
  const at = snapshot.value?.lastBeaconAt;

  if (!detail) {
    return 'Not sent this connection';
  }

  if (at !== undefined && detail === 'Sent') {
    return `Sent ${formatAprsHeardAt(at)}`;
  }

  return detail;
});

const beaconSendFailed = computed(() => snapshot.value?.lastBeaconDetail?.startsWith('Not sent') === true);

const beaconNeedsSetup = computed(() => !mineReady.value || !buildSettings());

const badgeLabel = computed(() => {
  if (beaconNeedsSetup.value) {
    return 'Beacon: Set up';
  }

  if (snapshot.value?.beaconIntervalArmed) {
    return `Beacon: Interval on · every ${settings.value.intervalMinutes} min`;
  }

  return 'Beacon: Interval off';
});

const badgeColor = computed((): 'neutral' | 'success' | 'warning' => {
  if (beaconSendFailed.value) {
    return 'warning';
  }

  if (snapshot.value?.beaconIntervalArmed) {
    return 'success';
  }

  return 'neutral';
});

const badgeTooltip = computed(() => {
  const status = beaconStatus.value;

  if (!snapshot.value?.beaconIntervalArmed) {
    return `${status}. Off each Connect.`;
  }

  return status;
});

const modalSettingsSummary = computed(() => {
  const draft = draftFromForm.value;

  if (!draft) {
    return undefined;
  }

  const position = formatAprsBeaconSummaryPosition(draft.latitude, draft.longitude);
  const symbol = APRS_BEACON_SYMBOLS.find(
    (entry) => entry.table === draft.symbolTable && entry.code === draft.symbolCode,
  )?.label ?? `${draft.symbolTable}${draft.symbolCode}`;
  const path = draft.path.trim() || 'direct';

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
  prefillSourceLabel.value = undefined;
  rememberSavedRadioAprsBeacon(props.cardId, draft);
}

function onPath(value: string | number): void {
  settings.value.path = String(value).toUpperCase();
}

function onComment(value: string | number): void {
  const text = capBeaconCommentInput(String(value), commentAltitudeFt.value);

  settings.value.comment = text.length > 0 ? text : undefined;
}

function onIntervalMinutes(value: string | number): void {
  settings.value.intervalMinutes = clampBeaconIntervalMinutes(Number(value));
}

async function onBeaconNow(): Promise<void> {
  if (!props.cardId || sendBlock.value) {
    return;
  }

  const draft = buildSettings();

  if (!draft) {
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
    settings: intervalGateSettings.value ?? { ...settings.value },
  });
}

watch(intervalBlocked, (blocked) => {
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
  modalBaseline = captureFormSnapshot();
  modalOpen.value = true;
}

function cancelModal(): void {
  applySnapshot(modalBaseline);
  modalValidated.value = false;
  modalOpen.value = false;
}

function saveModal(): void {
  modalValidated.value = true;

  if (formError.value || pathError.value || commentError.value || latitudeError.value || longitudeError.value || altitudeError.value) {
    return;
  }

  const draft = buildSettings();

  if (!draft) {
    return;
  }

  settings.value = draft;
  persistSettings(draft);
  applySavedInterval(draft);
  modalOpen.value = false;
}
</script>

<template>
  <section class="w-full rounded-md border border-default p-2">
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
      <UTooltip v-if="sendBlock" :text="sendBlock">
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
      description="Manual WGS84 position for KISS. The radio GPS is not read while KISS is on."
      class="max-w-lg"
      @update:open="(open) => { if (!open) cancelModal(); }"
    >
      <template #body>
        <p class="mb-3 text-xs text-muted">
          <span>{{ beaconStatus }}</span>
          <template v-if="prefillSourceLabel">
            <span class="text-muted"> · </span>
            <span>From {{ prefillSourceLabel }}</span>
          </template>
          <template v-if="modalSettingsSummary">
            <span class="text-muted"> · </span>
            <span>{{ modalSettingsSummary }}</span>
          </template>
        </p>
        <div class="grid gap-3">
          <div class="flex flex-wrap items-end gap-2">
            <USwitch
              :model-value="intervalArmed"
              label="Interval"
              :description="intervalHint"
              :disabled="intervalBlocked"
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
          <UFormField label="Comment" :error="commentError" :hint="commentLengthHint">
            <UInput
              :model-value="settings.comment ?? ''"
              class="w-full"
              :maxlength="commentMaxLength"
              @update:model-value="onComment"
            />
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