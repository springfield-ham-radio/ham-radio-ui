// @vitest-environment happy-dom
import { computed, defineComponent, h, nextTick, ref, watch } from 'vue';
import { mount, flushPromises } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AprsBeacon from '../../app/components/AprsBeacon.vue';
import DmsCoordinateInput from '../../app/components/DmsCoordinateInput.vue';
import {
  HOME_STATION_ID,
  defaultStationAntennaStore,
  replaceStationInStore,
  updateRadioStation,
} from '../../app/utils/antenna-station.ts';
import { dmsInputFromDecimal, emptyDmsInput } from '../../app/utils/location-format.ts';
import { readSavedRadioStore, SAVED_RADIOS_STORAGE_KEY } from '../../app/utils/saved-radios.ts';
import { useAprsHost } from '../../app/composables/useAprsHost.ts';
import { useSavedRadios } from '../../app/composables/useSavedRadios.ts';
import { useStationAntennas } from '../../app/composables/useStationAntennas.ts';
import { useTimeDisplay } from '../../app/composables/useTimeDisplay.ts';
import { useTimeFormat } from '../../app/composables/useTimeFormat.ts';

const stateStore = new Map<string, ReturnType<typeof ref>>();
const HOME_STATION_LABEL_SNIPPET = 'Home ·';

const hostStub = {
  snapshots: ref<Record<string, unknown>>({}),
  watchCard: vi.fn(),
  sendBeacon: vi.fn(async () => ({ ok: true, detail: 'Sent' })),
  setBeaconInterval: vi.fn(),
};

function kissReadySnapshot(armed = false, extra: Record<string, unknown> = {}) {
  return {
    connected: true,
    hardwareTransmit: true,
    kissConfirmed: true,
    beaconIntervalArmed: armed,
    ...extra,
  };
}

function homeStoreWithCoords() {
  let store = defaultStationAntennaStore();
  const home = store.stations.find((entry) => entry.id === HOME_STATION_ID);

  if (!home) {
    throw new Error('home');
  }

  store = replaceStationInStore(
    store,
    updateRadioStation(home, {
      nickname: 'Home',
      latitude: 30.5187,
      longitude: -97.879,
      locationSource: 'coordinates',
    }),
  );

  return store;
}

const stubs = {
  UModal: defineComponent({
    name: 'UModal',
    props: ['open', 'title', 'description'],
    emits: ['update:open'],
    setup(props, { slots }) {
      return () => (props.open
        ? h(
          'div',
          {
            class: 'u-modal',
            onClick: (event: Event) => event.stopPropagation(),
          },
          [slots.body?.(), slots.footer?.()],
        )
        : null);
    },
  }),
  UButton: defineComponent({
    name: 'UButton',
    props: ['label', 'disabled'],
    emits: ['click'],
    setup(props, { attrs, emit }) {
      return () =>
        h(
          'button',
          {
            type: 'button',
            disabled: props.disabled === true,
            ...attrs,
            onClick: () => emit('click'),
          },
          props.label as string,
        );
    },
  }),
  USwitch: defineComponent({
    name: 'USwitch',
    props: ['disabled', 'label', 'modelValue'],
    emits: ['update:model-value'],
    setup(props, { emit }) {
      return () =>
        h(
          'button',
          {
            type: 'button',
            class: 'u-switch',
            disabled: props.disabled === true,
            onClick: () => emit('update:model-value', !props.modelValue),
          },
          props.label as string,
        );
    },
  }),
  UFormField: defineComponent({
    props: ['label', 'error', 'hint', 'required', 'name'],
    template: '<label class="u-form-field"><span class="field-label">{{ label }}<span v-if="required" class="field-required">*</span></span><span v-if="hint" class="field-hint">{{ hint }}</span><span v-if="error" class="field-error">{{ error }}</span><slot /></label>',
  }),
  UInput: defineComponent({
    props: ['modelValue', 'maxlength'],
    emits: ['update:modelValue', 'change'],
    setup(props, { emit }) {
      return () =>
        h('input', {
          class: 'u-input',
          value: props.modelValue as string,
          maxlength: props.maxlength,
          onInput: (event: Event) => {
            const input = event.target as HTMLInputElement;
            let value = input.value;
            const limit = props.maxlength !== undefined ? Number(props.maxlength) : undefined;

            if (limit !== undefined && value.length > limit) {
              value = value.slice(0, limit);
              input.value = value;
            }

            emit('update:modelValue', value);
          },
          onChange: () => emit('change'),
        });
    },
  }),
  USelect: defineComponent({
    props: ['modelValue', 'items'],
    emits: ['update:model-value'],
    setup(props, { emit }) {
      return () =>
        h(
          'select',
          {
            class: 'u-select',
            value: props.modelValue as string,
            onChange: (event: Event) => emit('update:model-value', (event.target as HTMLSelectElement).value),
          },
          (props.items as string[]).map((item) => h('option', { value: item }, item)),
        );
    },
  }),
  UTooltip: defineComponent({
    props: ['text'],
    template: '<span class="u-tooltip" :title="text"><slot /></span>',
  }),
};

function mountBeacon() {
  return mount(AprsBeacon, {
    props: { cardId: 'radio-1', mine: 'KF5UFJ-1' },
    global: {
      components: { DmsCoordinateInput },
      stubs,
    },
  });
}

function beaconBadgeButton(wrapper: ReturnType<typeof mountBeacon>) {
  return wrapper.findAll('button').find((button) => (button.text() ?? '').startsWith('Beacon:'))!;
}

async function openBeaconModal(wrapper: ReturnType<typeof mountBeacon>) {
  await beaconBadgeButton(wrapper).trigger('click');
  await nextTick();
}

async function chooseStationLocation(wrapper: ReturnType<typeof mountBeacon>) {
  const radio = wrapper.get('[data-test="beacon-location-station"] input[type="radio"]');
  await radio.setValue('station');
  await nextTick();
  await flushPromises();
}

async function chooseCustomLocation(wrapper: ReturnType<typeof mountBeacon>) {
  const radio = wrapper.get('[data-test="beacon-location-custom"] input[type="radio"]');
  await radio.setValue('custom');
  await nextTick();
  await flushPromises();
}

function locationRadio(
  wrapper: ReturnType<typeof mountBeacon>,
  testId: 'beacon-location-station' | 'beacon-location-custom',
) {
  return wrapper.get(`[data-test="${testId}"] input[type="radio"]`).element as HTMLInputElement;
}

function storedBeacon() {
  return JSON.parse(localStorage.getItem(SAVED_RADIOS_STORAGE_KEY) ?? '{}').radios[0]?.aprsBeacon;
}

function findAltitudeInput(wrapper: ReturnType<typeof mountBeacon>) {
  return wrapper.findAll('input.u-input').find((input) => {
    const field = input.element.closest('.u-form-field');
    return field?.textContent?.includes('Altitude');
  })!;
}

function messageFieldInputs(wrapper: ReturnType<typeof mountBeacon>) {
  return wrapper.findAll('input.u-input').filter((input) => {
    const field = input.element.closest('.u-form-field');
    return field?.textContent?.includes('Message') || /\/\d+/.test(field?.textContent ?? '');
  });
}

function findMessageInput(wrapper: ReturnType<typeof mountBeacon>, index = 0) {
  return messageFieldInputs(wrapper)[index]!;
}

function messageRowLengthHints(wrapper: ReturnType<typeof mountBeacon>): string[] {
  return messageFieldInputs(wrapper).map((input) => {
    const field = input.element.closest('.u-form-field');
    return field?.querySelector('.field-hint')?.textContent ?? '';
  });
}

function findIntervalMinutesInput(wrapper: ReturnType<typeof mountBeacon>) {
  return wrapper.findAll('input.u-input').find((input) => {
    const field = input.element.closest('.u-form-field');
    return field?.textContent?.includes('Every min');
  })!;
}

function latitudeCoordinate(wrapper: ReturnType<typeof mountBeacon>) {
  return wrapper.findAllComponents(DmsCoordinateInput).find((component) => component.props('axis') === 'latitude');
}

function findLatitudeDegreesInput(wrapper: ReturnType<typeof mountBeacon>) {
  return latitudeCoordinate(wrapper)!.findAll('input.u-input')[0]!;
}

async function fillDmsCoordinate(
  wrapper: ReturnType<typeof mountBeacon>,
  axis: 'latitude' | 'longitude',
  decimal: number,
) {
  const dms = dmsInputFromDecimal(decimal, axis);
  const coordinate = wrapper.findAllComponents(DmsCoordinateInput).find((component) => component.props('axis') === axis)!;
  const inputs = coordinate.findAll('input.u-input');
  const selects = coordinate.findAll('select.u-select');

  await inputs[0]!.setValue(dms.degrees);
  await inputs[0]!.trigger('input');
  await inputs[1]!.setValue(dms.minutes);
  await inputs[1]!.trigger('input');
  await inputs[2]!.setValue(dms.seconds);
  await inputs[2]!.trigger('input');
  await selects[0]!.setValue(dms.hemisphere);
  await selects[0]!.trigger('change');
  await nextTick();
}

function formFields(wrapper: ReturnType<typeof mountBeacon>) {
  return wrapper.findAll('.u-form-field');
}

function fieldShowsRequired(wrapper: ReturnType<typeof mountBeacon>, label: string): boolean {
  const field = formFields(wrapper).find((element) => element.text().includes(label));
  return field?.find('.field-required').exists() ?? false;
}

describe('AprsBeacon layout', () => {
  beforeEach(() => {
    stateStore.clear();
    localStorage.clear();
    hostStub.watchCard.mockClear();
    hostStub.sendBeacon.mockClear();
    hostStub.setBeaconInterval.mockClear();
    hostStub.snapshots.value = { 'radio-1': kissReadySnapshot() };

    localStorage.setItem(
      SAVED_RADIOS_STORAGE_KEY,
      JSON.stringify({
        radios: [{
          id: 'radio-1',
          name: 'Mobile',
          manufacturer: 'Kenwood',
          model: 'TM-D710',
          serialPort: '/dev/ttyUSB0',
          createdAt: 1,
          updatedAt: 1,
        }],
      }),
    );

    vi.stubGlobal('computed', computed);
    vi.stubGlobal('useState', (key: string, init?: () => unknown) => {
      if (!stateStore.has(key)) {
        if (key === 'station-antenna-store') {
          stateStore.set(key, ref(homeStoreWithCoords()));
        } else if (key === 'saved-radios') {
          stateStore.set(key, ref(readSavedRadioStore()));
        } else if (key === 'station-antenna-store-hydrated') {
          stateStore.set(key, ref(true));
        } else {
          stateStore.set(key, ref(typeof init === 'function' ? init() : undefined));
        }
      }

      return stateStore.get(key)!;
    });
    vi.stubGlobal('useAprsHost', () => hostStub);
    vi.stubGlobal('useSavedRadios', useSavedRadios);
    vi.stubGlobal('useStationAntennas', useStationAntennas);
    vi.stubGlobal('useOperatorLicense', () => ({ homeGridsquare: ref(undefined) }));
    vi.stubGlobal('useTimeDisplay', useTimeDisplay);
    vi.stubGlobal('useTimeFormat', useTimeFormat);
    vi.stubGlobal('onScopeDispose', () => undefined);
    vi.stubGlobal('watch', watch);
    vi.stubGlobal('ref', ref);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('shows a waiting-for-KISS badge when the interval is armed before confirmation', async () => {
    hostStub.snapshots.value = {
      'radio-1': kissReadySnapshot(true, { kissConfirmed: false }),
    };
    await nextTick();
    const wrapper = mountBeacon();

    expect(beaconBadgeButton(wrapper).text()).toBe('Beacon: Interval on · waiting for KISS');
    expect(beaconBadgeButton(wrapper).attributes('color')).toBe('neutral');
    expect(wrapper.find('.u-tooltip').attributes('title')).toContain('Beacons start when HamBench confirms the radio is in KISS mode.');
    expect(wrapper.text()).toContain('Beacon now');
    const disabledBeaconNowTooltip = wrapper.findAll('.u-tooltip').find((tip) => tip.attributes('title')?.includes('Waiting for KISS confirmation'));
    expect(disabledBeaconNowTooltip).toBeDefined();
  });

  it('shows one panel row with a badge and Beacon now, without inline position summary', () => {
    const wrapper = mountBeacon();

    expect(beaconBadgeButton(wrapper).text()).toBe('Beacon: Interval off · Station');
    expect(wrapper.findAll('button').some((button) => button.text() === 'Beacon now')).toBe(true);
    expect(wrapper.text()).not.toContain(`30° 31' 07.32" N`);
    expect(wrapper.find('.u-switch').exists()).toBe(false);
  });

  it('shows Interval off on a fresh connection and Set up without a callsign', async () => {
    const wrapper = mount(AprsBeacon, {
      props: { cardId: 'radio-1', mine: '' },
      global: { components: { DmsCoordinateInput }, stubs },
    });

    expect(beaconBadgeButton(wrapper).text()).toBe('Beacon: Set up');
    expect(wrapper.find('.u-tooltip').attributes('title')).toContain('Not sent this connection');
    expect(wrapper.find('.u-tooltip').attributes('title')).toContain('Off each Connect');
  });

  it('marks required beacon fields, drops bare Optional, and pairs altitude with symbol', async () => {
    const wrapper = mountBeacon();

    await openBeaconModal(wrapper);
    await chooseCustomLocation(wrapper);

    expect(wrapper.text()).not.toContain('Optional');
    expect(fieldShowsRequired(wrapper, 'Latitude')).toBe(true);
    expect(fieldShowsRequired(wrapper, 'Longitude')).toBe(true);
    expect(fieldShowsRequired(wrapper, 'Altitude (feet)')).toBe(false);
    expect(fieldShowsRequired(wrapper, 'Symbol')).toBe(false);
    expect(fieldShowsRequired(wrapper, 'Digipeater path')).toBe(false);
    expect(fieldShowsRequired(wrapper, 'Message')).toBe(false);
    expect(wrapper.text()).toContain('Empty = direct.');
    expect(wrapper.text()).toContain('Interval');
    expect(findIntervalMinutesInput(wrapper)).toBeDefined();

    const altitudeField = formFields(wrapper).find((element) => element.text().includes('Altitude (feet)'));
    const symbolField = formFields(wrapper).find((element) => element.text().includes('Symbol'));
    expect(altitudeField).toBeDefined();
    expect(symbolField).toBeDefined();

    const row = altitudeField!.element.parentElement;
    expect(row).toBe(symbolField!.element.parentElement);
    expect(row?.className).toMatch(/grid-cols-1/);
    expect(row?.className).toMatch(/sm:grid-cols-2/);

    const ordered = Array.from(row!.querySelectorAll('.u-form-field'));
    expect(ordered[0]?.textContent).toContain('Altitude');
    expect(ordered[1]?.textContent).toContain('Symbol');
  });

  it('defaults a new radio to Station location and opens the modal from the badge', async () => {
    const wrapper = mountBeacon();

    expect(wrapper.text()).not.toContain(`30° 31' 07.32" N`);
    expect(wrapper.find('.u-modal').exists()).toBe(false);
    expect(wrapper.find('.field-error').exists()).toBe(false);

    await openBeaconModal(wrapper);

    expect(wrapper.find('.u-modal').exists()).toBe(true);
    expect(wrapper.text()).toContain(HOME_STATION_LABEL_SNIPPET);
    expect(wrapper.text()).toContain('Edit station');
    expect(locationRadio(wrapper, 'beacon-location-station').checked).toBe(true);
    expect(latitudeCoordinate(wrapper)).toBeUndefined();
    await chooseCustomLocation(wrapper);
    expect(wrapper.text()).toContain(HOME_STATION_LABEL_SNIPPET);
    expect(latitudeCoordinate(wrapper)).toBeDefined();
    await chooseStationLocation(wrapper);
    expect(latitudeCoordinate(wrapper)).toBeUndefined();
  });

  it('opens saved custom beacons on Custom location with the same coordinates', async () => {
    localStorage.setItem(
      SAVED_RADIOS_STORAGE_KEY,
      JSON.stringify({
        radios: [{
          id: 'radio-1',
          name: 'Mobile',
          manufacturer: 'Kenwood',
          model: 'TM-D710',
          serialPort: '/dev/ttyUSB0',
          createdAt: 1,
          updatedAt: 1,
          aprsBeacon: {
            latitude: 31.1,
            longitude: -96.2,
            symbolTable: '/',
            symbolCode: '-',
            path: 'WIDE1-1,WIDE2-1',
            intervalMinutes: 30,
          },
        }],
      }),
    );
    stateStore.set('saved-radios', ref(readSavedRadioStore()));

    const wrapper = mountBeacon();

    await openBeaconModal(wrapper);
    expect(locationRadio(wrapper, 'beacon-location-custom').disabled).toBe(false);
    expect(locationRadio(wrapper, 'beacon-location-custom').checked).toBe(true);
    const latDegrees = dmsInputFromDecimal(31.1, 'latitude').degrees;
    expect((findLatitudeDegreesInput(wrapper).element as HTMLInputElement).value).toBe(latDegrees);
  });

  it('persists on Save with west longitude after choosing Custom location', async () => {
    const wrapper = mountBeacon();

    await openBeaconModal(wrapper);
    await chooseCustomLocation(wrapper);

    expect((wrapper.findAll('select.u-select')[1]!.element as HTMLSelectElement).value).toBe('W');

    await wrapper.findAll('button').find((button) => button.text() === 'Save')!.trigger('click');
    await nextTick();

    const beacon = storedBeacon();
    expect(beacon?.latitude).toBeCloseTo(30.5187, 4);
    expect(beacon?.longitude).toBeCloseTo(-97.879, 4);
    expect(wrapper.find('.u-modal').exists()).toBe(false);
  });

  it('restores the form on Cancel without persisting', async () => {
    const wrapper = mountBeacon();

    await openBeaconModal(wrapper);
    await chooseCustomLocation(wrapper);

    const degrees = findLatitudeDegreesInput(wrapper);
    await degrees.setValue('12');
    await degrees.trigger('input');
    expect((degrees.element as HTMLInputElement).value).toBe('12');

    await wrapper.findAll('button').find((button) => button.text() === 'Cancel')!.trigger('click');
    await nextTick();

    expect(storedBeacon()).toBeUndefined();
    await openBeaconModal(wrapper);
    await chooseCustomLocation(wrapper);
    expect((findLatitudeDegreesInput(wrapper).element as HTMLInputElement).value).toBe(
      dmsInputFromDecimal(30.5187, 'latitude').degrees,
    );
  });

  it('enables the interval switch from a valid in-modal position before Save', async () => {
    stateStore.set('station-antenna-store', ref(defaultStationAntennaStore()));
    const wrapper = mountBeacon();

    await openBeaconModal(wrapper);
    await chooseCustomLocation(wrapper);

    const intervalSwitch = wrapper.find('.u-switch');
    expect((intervalSwitch.element as HTMLButtonElement).disabled).toBe(true);

    await fillDmsCoordinate(wrapper, 'latitude', 30.5187);
    await fillDmsCoordinate(wrapper, 'longitude', -97.879);

    expect((intervalSwitch.element as HTMLButtonElement).disabled).toBe(false);
  });

  it('arms the interval only after Save and restores the switch on Cancel', async () => {
    const wrapper = mountBeacon();

    await openBeaconModal(wrapper);
    await wrapper.findAll('button').find((button) => button.text() === 'Save')!.trigger('click');
    await nextTick();

    hostStub.setBeaconInterval.mockClear();
    await openBeaconModal(wrapper);
    await wrapper.find('.u-switch').trigger('click');
    await nextTick();
    expect(hostStub.setBeaconInterval).not.toHaveBeenCalled();

    await wrapper.findAll('button').find((button) => button.text() === 'Cancel')!.trigger('click');
    await nextTick();
    expect(hostStub.setBeaconInterval).not.toHaveBeenCalled();

    await openBeaconModal(wrapper);
    await wrapper.find('.u-switch').trigger('click');
    await wrapper.findAll('button').find((button) => button.text() === 'Save')!.trigger('click');
    await nextTick();
    expect(hostStub.setBeaconInterval).toHaveBeenCalledWith('radio-1', expect.objectContaining({ armed: true }));
  });

  it('updates armed interval settings on Save without re-arm clicks', async () => {
    const wrapper = mountBeacon();

    await openBeaconModal(wrapper);
    await wrapper.find('.u-switch').trigger('click');
    await wrapper.findAll('button').find((button) => button.text() === 'Save')!.trigger('click');
    await nextTick();

    hostStub.snapshots.value = { 'radio-1': kissReadySnapshot(true) };
    hostStub.setBeaconInterval.mockClear();

    await openBeaconModal(wrapper);
    const message = findMessageInput(wrapper);
    await message.setValue('rotator');
    await message.trigger('input');
    await wrapper.findAll('button').find((button) => button.text() === 'Save')!.trigger('click');
    await nextTick();

    expect(hostStub.setBeaconInterval).toHaveBeenCalledTimes(1);
    expect(hostStub.setBeaconInterval).toHaveBeenCalledWith(
      'radio-1',
      expect.objectContaining({ armed: true, settings: expect.objectContaining({ comments: ['rotator'] }) }),
    );
  });

  it('shows an interval-on badge after Save arms the interval', async () => {
    const wrapper = mountBeacon();

    await openBeaconModal(wrapper);
    await wrapper.find('.u-switch').trigger('click');
    await wrapper.findAll('button').find((button) => button.text() === 'Save')!.trigger('click');
    await flushPromises();

    expect(hostStub.setBeaconInterval).toHaveBeenCalledWith('radio-1', expect.objectContaining({ armed: true }));
    hostStub.snapshots.value = { 'radio-1': kissReadySnapshot(true, { lastBeaconDetail: 'Sent' }) };
    await nextTick();
    expect(beaconBadgeButton(wrapper).text()).toContain('Beacon: Interval on');
    expect(beaconBadgeButton(wrapper).text()).toContain('every 30 min');
    expect(beaconBadgeButton(wrapper).text()).toContain('· Station');
  });

  it('clears altitudeFt on Save and omits it when Beacon now runs after a clear', async () => {
    const wrapper = mountBeacon();

    await openBeaconModal(wrapper);
    await chooseCustomLocation(wrapper);

    let altitude = findAltitudeInput(wrapper);
    await altitude.setValue('1180');
    await altitude.trigger('input');
    await altitude.trigger('change');

    await wrapper.findAll('button').find((button) => button.text() === 'Save')!.trigger('click');
    await nextTick();
    expect(storedBeacon()?.altitudeFt).toBe(1180);

    await openBeaconModal(wrapper);
    await chooseCustomLocation(wrapper);
    altitude = findAltitudeInput(wrapper);
    await altitude.setValue('');
    await altitude.trigger('input');
    await altitude.trigger('change');
    await wrapper.findAll('button').find((button) => button.text() === 'Save')!.trigger('click');
    await nextTick();

    expect(storedBeacon()?.altitudeFt).toBeUndefined();

    hostStub.sendBeacon.mockClear();
    await wrapper.findAll('button').find((button) => button.text() === 'Beacon now')!.trigger('click');
    await nextTick();

    expect(hostStub.sendBeacon).toHaveBeenCalledTimes(1);
    const payload = hostStub.sendBeacon.mock.calls[0]?.[1] as { settings: { altitudeFt?: number } };
    expect(payload.settings.altitudeFt).toBeUndefined();
  });

  it('does not persist when altitude text is invalid', async () => {
    const wrapper = mountBeacon();

    await openBeaconModal(wrapper);
    await chooseCustomLocation(wrapper);

    const altitude = findAltitudeInput(wrapper);
    await altitude.setValue('abc');
    await altitude.trigger('input');
    await altitude.trigger('change');

    await wrapper.findAll('button').find((button) => button.text() === 'Save')!.trigger('click');
    await nextTick();

    expect(storedBeacon()).toBeUndefined();
    expect(wrapper.find('.u-modal').exists()).toBe(true);
    expect(wrapper.text()).toContain('Enter altitude in feet');
  });

  it('blocks Beacon now when altitude text is invalid', async () => {
    const wrapper = mountBeacon();

    await openBeaconModal(wrapper);
    await wrapper.findAll('button').find((button) => button.text() === 'Save')!.trigger('click');
    await nextTick();

    await openBeaconModal(wrapper);
    await chooseCustomLocation(wrapper);
    const altitude = findAltitudeInput(wrapper);
    await altitude.setValue('abc');
    await altitude.trigger('input');
    await altitude.trigger('change');
    await nextTick();

    const beaconNow = wrapper.findAll('button').find((button) => button.text() === 'Beacon now')!;
    await beaconNow.trigger('click');
    await nextTick();
    expect(hostStub.sendBeacon).not.toHaveBeenCalled();
  });

  it('blocks Save and Beacon now when latitude DMS is invalid', async () => {
    const wrapper = mountBeacon();

    await openBeaconModal(wrapper);
    await chooseCustomLocation(wrapper);

    const degrees = findLatitudeDegreesInput(wrapper);
    await degrees.setValue('999');
    await degrees.trigger('input');
    await degrees.trigger('change');

    await wrapper.findAll('button').find((button) => button.text() === 'Save')!.trigger('click');
    await nextTick();

    expect(storedBeacon()).toBeUndefined();
    expect(wrapper.find('.u-modal').exists()).toBe(true);
    expect(wrapper.text()).toMatch(/Latitude|Degrees/);

    const beaconNow = wrapper.findAll('button').find((button) => button.text() === 'Beacon now');
    await beaconNow?.trigger('click');
    await nextTick();
    expect(hostStub.sendBeacon).not.toHaveBeenCalled();
  });

  it('blocks Save when latitude seconds are 60 or more', async () => {
    const wrapper = mountBeacon();

    await openBeaconModal(wrapper);
    await chooseCustomLocation(wrapper);

    const seconds = latitudeCoordinate(wrapper).findAll('input.u-input')[2]!;
    await seconds.setValue('60');
    await seconds.trigger('input');
    await seconds.trigger('change');

    await wrapper.findAll('button').find((button) => button.text() === 'Save')!.trigger('click');
    await nextTick();

    expect(storedBeacon()).toBeUndefined();
    expect(wrapper.find('.u-modal').exists()).toBe(true);
    expect(wrapper.text()).toMatch(/Seconds must be from 0 up to \(but not including\) 60/);
  });

  it('shows a live character count on every message row, including under altitude limits', async () => {
    const wrapper = mountBeacon();

    await openBeaconModal(wrapper);
    await chooseCustomLocation(wrapper);
    await wrapper.findAll('button').find((button) => button.text() === 'Add message')!.trigger('click');
    await nextTick();

    const first = findMessageInput(wrapper, 0);
    const second = findMessageInput(wrapper, 1);
    expect(first.attributes('maxlength')).toBe('43');
    expect(second.attributes('maxlength')).toBe('43');
    expect(messageRowLengthHints(wrapper)).toEqual(['0/43', '0/43']);

    await first.setValue('c'.repeat(50));
    await first.trigger('input');
    await second.setValue('ab');
    await second.trigger('input');
    expect((first.element as HTMLInputElement).value.length).toBe(43);
    expect(messageRowLengthHints(wrapper)).toEqual(['43/43', '2/43']);

    await findAltitudeInput(wrapper).setValue('1180');
    await findAltitudeInput(wrapper).trigger('input');
    await nextTick();

    expect(first.attributes('maxlength')).toBe('34');
    expect(second.attributes('maxlength')).toBe('34');
    expect((first.element as HTMLInputElement).value.length).toBeLessThanOrEqual(34);
    expect((second.element as HTMLInputElement).value.length).toBeLessThanOrEqual(34);
    expect(messageRowLengthHints(wrapper)).toEqual([
      `${(first.element as HTMLInputElement).value.length}/34`,
      `${(second.element as HTMLInputElement).value.length}/34`,
    ]);
  });

  it('loads a legacy saved comment as the first message row', async () => {
    localStorage.setItem(
      SAVED_RADIOS_STORAGE_KEY,
      JSON.stringify({
        radios: [{
          id: 'radio-1',
          name: 'Mobile',
          manufacturer: 'Kenwood',
          model: 'TM-D710',
          serialPort: '/dev/ttyUSB0',
          createdAt: 1,
          updatedAt: 1,
          aprsBeacon: {
            latitude: 30.5187,
            longitude: -97.879,
            symbolTable: '/',
            symbolCode: '-',
            path: 'WIDE1-1,WIDE2-1',
            intervalMinutes: 30,
            comment: 'legacy text',
          },
        }],
      }),
    );

    const wrapper = mountBeacon();
    await openBeaconModal(wrapper);

    expect((findMessageInput(wrapper).element as HTMLInputElement).value).toBe('legacy text');
  });

  it('disables Add message at ten rows', async () => {
    const wrapper = mountBeacon();
    await openBeaconModal(wrapper);

    for (let count = messageFieldInputs(wrapper).length; count < 10; count += 1) {
      await wrapper.findAll('button').find((button) => button.text() === 'Add message')!.trigger('click');
      await nextTick();
    }

    const add = wrapper.findAll('button').find((button) => button.text() === 'Add message')!;
    expect(add.attributes('disabled')).toBeDefined();
  });

  it('blocks Save in station mode without station location when a message row is invalid', async () => {
    const storeRef = ref(defaultStationAntennaStore());
    stateStore.set('station-antenna-store', storeRef);
    localStorage.setItem(
      SAVED_RADIOS_STORAGE_KEY,
      JSON.stringify({
        radios: [{
          id: 'radio-1',
          name: 'Mobile',
          manufacturer: 'Kenwood',
          model: 'TM-D710',
          serialPort: '/dev/ttyUSB0',
          createdAt: 1,
          updatedAt: 1,
          stationId: HOME_STATION_ID,
          aprsBeacon: {
            latitude: 0,
            longitude: 0,
            symbolTable: '/',
            symbolCode: '-',
            path: 'WIDE1-1,WIDE2-1',
            intervalMinutes: 30,
            locationSource: 'station',
          },
        }],
      }),
    );
    stateStore.set('saved-radios', ref(readSavedRadioStore()));

    const wrapper = mountBeacon();
    await openBeaconModal(wrapper);
    await wrapper.findAll('button').find((button) => button.text() === 'Add message')!.trigger('click');
    await nextTick();
    const second = findMessageInput(wrapper, 1);
    await second.setValue('bad{');
    await second.trigger('input');

    await wrapper.findAll('button').find((button) => button.text() === 'Save')!.trigger('click');
    await nextTick();

    expect(wrapper.find('.u-modal').exists()).toBe(true);
    expect(wrapper.text()).toContain('Message 2:');
    expect(storedBeacon()?.comments).toBeUndefined();
  });

  it('removes a message row from the modal', async () => {
    const wrapper = mountBeacon();
    await openBeaconModal(wrapper);
    await wrapper.findAll('button').find((button) => button.text() === 'Add message')!.trigger('click');
    await nextTick();
    expect(messageFieldInputs(wrapper)).toHaveLength(2);
    await wrapper.find('button[aria-label="Remove message 2"]').trigger('click');
    await nextTick();
    expect(messageFieldInputs(wrapper)).toHaveLength(1);
  });

  it('Cancel restores message rows after add, edit, and delete', async () => {
    const wrapper = mountBeacon();
    await openBeaconModal(wrapper);
    const first = findMessageInput(wrapper);
    await first.setValue('keep');
    await first.trigger('input');
    await wrapper.findAll('button').find((button) => button.text() === 'Add message')!.trigger('click');
    await nextTick();
    await findMessageInput(wrapper, 1).setValue('temp');
    await findMessageInput(wrapper, 1).trigger('input');
    await wrapper.find('button[aria-label="Remove message 2"]').trigger('click');
    await nextTick();
    await wrapper.findAll('button').find((button) => button.text() === 'Cancel')!.trigger('click');
    await nextTick();

    await openBeaconModal(wrapper);
    expect(messageFieldInputs(wrapper)).toHaveLength(1);
    expect((findMessageInput(wrapper).element as HTMLInputElement).value).toBe('');
  });

  it('truncates every message row when altitude is set', async () => {
    const wrapper = mountBeacon();
    await openBeaconModal(wrapper);
    await chooseCustomLocation(wrapper);
    await wrapper.findAll('button').find((button) => button.text() === 'Add message')!.trigger('click');
    await nextTick();
    const first = findMessageInput(wrapper, 0);
    const second = findMessageInput(wrapper, 1);
    await first.setValue('c'.repeat(50));
    await first.trigger('input');
    await second.setValue('d'.repeat(50));
    await second.trigger('input');
    await findAltitudeInput(wrapper).setValue('1180');
    await findAltitudeInput(wrapper).trigger('input');
    await nextTick();
    expect((first.element as HTMLInputElement).value.length).toBeLessThanOrEqual(34);
    expect((second.element as HTMLInputElement).value.length).toBeLessThanOrEqual(34);
  });

  it('drops blank message rows on Save', async () => {
    const wrapper = mountBeacon();
    await openBeaconModal(wrapper);
    await chooseCustomLocation(wrapper);
    await fillDmsCoordinate(wrapper, 'latitude', 30.5187);
    await fillDmsCoordinate(wrapper, 'longitude', -97.879);
    await findMessageInput(wrapper).setValue('only');
    await findMessageInput(wrapper).trigger('input');
    await wrapper.findAll('button').find((button) => button.text() === 'Add message')!.trigger('click');
    await nextTick();
    await wrapper.findAll('button').find((button) => button.text() === 'Save')!.trigger('click');
    await nextTick();
    expect(storedBeacon()?.comments).toEqual(['only']);
  });

  it('shows message count on the badge and rotation detail in the tooltip', async () => {
    const wrapper = mountBeacon();
    await openBeaconModal(wrapper);
    await chooseCustomLocation(wrapper);
    await fillDmsCoordinate(wrapper, 'latitude', 30.5187);
    await fillDmsCoordinate(wrapper, 'longitude', -97.879);
    await findMessageInput(wrapper).setValue('one');
    await findMessageInput(wrapper).trigger('input');
    await wrapper.findAll('button').find((button) => button.text() === 'Add message')!.trigger('click');
    await nextTick();
    await findMessageInput(wrapper, 1).setValue('two');
    await findMessageInput(wrapper, 1).trigger('input');
    await wrapper.findAll('button').find((button) => button.text() === 'Add message')!.trigger('click');
    await nextTick();
    await findMessageInput(wrapper, 2).setValue('three');
    await findMessageInput(wrapper, 2).trigger('input');
    await wrapper.find('.u-switch').trigger('click');
    await wrapper.findAll('button').find((button) => button.text() === 'Save')!.trigger('click');
    await flushPromises();

    hostStub.snapshots.value = {
      'radio-1': kissReadySnapshot(true, {
        lastBeaconAt: 1_700_000_000_000,
        lastBeaconDetail: 'Sent',
        lastBeaconMessage: { position: 2, total: 3 },
      }),
    };
    await nextTick();
    expect(beaconBadgeButton(wrapper).text()).toContain('· 3 messages');
    const tooltip = wrapper.find('.u-tooltip').attributes('title');
    expect(tooltip).toContain('message 2 of 3');
  });

  it('keeps an armed interval when station location is removed and shows a warning after a skipped send', async () => {
    localStorage.setItem(
      SAVED_RADIOS_STORAGE_KEY,
      JSON.stringify({
        radios: [{
          id: 'radio-1',
          name: 'Mobile',
          manufacturer: 'Kenwood',
          model: 'TM-D710',
          serialPort: '/dev/ttyUSB0',
          createdAt: 1,
          updatedAt: 1,
          aprsBeacon: {
            latitude: 30.5187,
            longitude: -97.879,
            symbolTable: '/',
            symbolCode: '-',
            path: 'WIDE1-1,WIDE2-1',
            intervalMinutes: 30,
            locationSource: 'station',
          },
        }],
      }),
    );
    const storeRef = ref(homeStoreWithCoords());
    stateStore.set('station-antenna-store', storeRef);
    stateStore.set('saved-radios', ref(readSavedRadioStore()));

    hostStub.snapshots.value = { 'radio-1': kissReadySnapshot(true) };
    const wrapper = mountBeacon();

    hostStub.setBeaconInterval.mockClear();
    const home = storeRef.value.stations.find((entry) => entry.id === HOME_STATION_ID)!;
    storeRef.value = replaceStationInStore(
      storeRef.value,
      updateRadioStation(home, {
        nickname: 'Home',
        locationSource: 'coordinates',
      }),
    );
    await flushPromises();

    const disarmCalls = hostStub.setBeaconInterval.mock.calls.filter((call) => call[1]?.armed === false);
    expect(disarmCalls).toHaveLength(0);

    hostStub.snapshots.value = {
      'radio-1': kissReadySnapshot(true, { lastBeaconDetail: 'Not sent. Station location is not set.' }),
    };
    await nextTick();
    expect(beaconBadgeButton(wrapper).attributes('color')).toBe('warning');
  });

  it('saves altitude from Station location mode', async () => {
    const wrapper = mountBeacon();

    await openBeaconModal(wrapper);
    const altitude = findAltitudeInput(wrapper);
    await altitude.setValue('2000');
    await altitude.trigger('input');
    await altitude.trigger('change');
    await wrapper.findAll('button').find((button) => button.text() === 'Save')!.trigger('click');
    await nextTick();

    expect(storedBeacon()?.altitudeFt).toBe(2000);
  });

  it('omits altitudeFt on Save when Station mode altitude text is cleared', async () => {
    localStorage.setItem(
      SAVED_RADIOS_STORAGE_KEY,
      JSON.stringify({
        radios: [{
          id: 'radio-1',
          name: 'Mobile',
          manufacturer: 'Kenwood',
          model: 'TM-D710',
          serialPort: '/dev/ttyUSB0',
          createdAt: 1,
          updatedAt: 1,
          aprsBeacon: {
            latitude: 30.5187,
            longitude: -97.879,
            symbolTable: '/',
            symbolCode: '-',
            path: 'WIDE1-1,WIDE2-1',
            intervalMinutes: 30,
            locationSource: 'station',
            altitudeFt: 1180,
          },
        }],
      }),
    );
    stateStore.set('saved-radios', ref(readSavedRadioStore()));

    const wrapper = mountBeacon();
    await openBeaconModal(wrapper);
    const altitude = findAltitudeInput(wrapper);
    await altitude.setValue('');
    await altitude.trigger('input');
    await altitude.trigger('change');
    await wrapper.findAll('button').find((button) => button.text() === 'Save')!.trigger('click');
    await nextTick();

    expect(storedBeacon()?.altitudeFt).toBeUndefined();
  });

  it('does not arm the interval on Save when station location is missing', async () => {
    stateStore.set('station-antenna-store', ref(defaultStationAntennaStore()));
    localStorage.setItem(
      SAVED_RADIOS_STORAGE_KEY,
      JSON.stringify({
        radios: [{
          id: 'radio-1',
          name: 'Mobile',
          manufacturer: 'Kenwood',
          model: 'TM-D710',
          serialPort: '/dev/ttyUSB0',
          createdAt: 1,
          updatedAt: 1,
          aprsBeacon: {
            latitude: 30.5187,
            longitude: -97.879,
            symbolTable: '/',
            symbolCode: '-',
            path: 'WIDE1-1,WIDE2-1',
            intervalMinutes: 30,
            locationSource: 'station',
          },
        }],
      }),
    );
    stateStore.set('saved-radios', ref(readSavedRadioStore()));
    hostStub.snapshots.value = { 'radio-1': kissReadySnapshot(false) };

    const wrapper = mountBeacon();
    await openBeaconModal(wrapper);
    await wrapper.find('.u-switch').trigger('click');
    hostStub.setBeaconInterval.mockClear();
    await wrapper.findAll('button').find((button) => button.text() === 'Save')!.trigger('click');
    await flushPromises();

    const armedCalls = hostStub.setBeaconInterval.mock.calls.filter((call) => call[1]?.armed === true);
    expect(armedCalls).toHaveLength(0);
  });

  it('restores Custom coordinates after Station and back without Save', async () => {
    const wrapper = mountBeacon();

    await openBeaconModal(wrapper);
    await chooseCustomLocation(wrapper);
    await fillDmsCoordinate(wrapper, 'latitude', 12.25);
    await fillDmsCoordinate(wrapper, 'longitude', -45.5);
    await chooseStationLocation(wrapper);
    await chooseCustomLocation(wrapper);
    await flushPromises();

    expect((findLatitudeDegreesInput(wrapper).element as HTMLInputElement).value).toBe(
      dmsInputFromDecimal(12.25, 'latitude').degrees,
    );
  });

  it('defaults a new radio without any station location to Custom and disables Station', async () => {
    stateStore.set('station-antenna-store', ref(defaultStationAntennaStore()));
    const wrapper = mountBeacon();

    await openBeaconModal(wrapper);
    expect(locationRadio(wrapper, 'beacon-location-custom').checked).toBe(true);
    expect(locationRadio(wrapper, 'beacon-location-station').disabled).toBe(true);
    expect(wrapper.text()).toContain('No station location set');
    expect(wrapper.text()).toContain('Edit station');
  });

  it('shows Custom on the badge after saving a custom location', async () => {
    const wrapper = mountBeacon();

    await openBeaconModal(wrapper);
    await chooseCustomLocation(wrapper);
    await wrapper.findAll('button').find((button) => button.text() === 'Save')!.trigger('click');
    await flushPromises();

    expect(beaconBadgeButton(wrapper).text()).toContain('· Custom');
  });

  it('keeps coordinate fields outside the Custom row header label', async () => {
    const wrapper = mountBeacon();

    await openBeaconModal(wrapper);
    await chooseCustomLocation(wrapper);

    const customRow = wrapper.get('[data-test="beacon-location-custom"]');
    const headerLabel = customRow.get('label');
    expect(headerLabel.findComponent(DmsCoordinateInput).exists()).toBe(false);
    expect(customRow.findAllComponents(DmsCoordinateInput)).toHaveLength(2);
  });

  it('outlines the selected location row with accent border, not a solid fill', async () => {
    const wrapper = mountBeacon();

    await openBeaconModal(wrapper);
    const stationRow = wrapper.get('[data-test="beacon-location-station"]');
    expect(stationRow.classes()).toContain('border-primary');
    expect(stationRow.classes()).not.toContain('bg-primary');
    await chooseCustomLocation(wrapper);
    const customRow = wrapper.get('[data-test="beacon-location-custom"]');
    expect(customRow.classes()).toContain('border-primary');
    expect(customRow.classes()).not.toContain('bg-primary');
    expect(wrapper.get('[data-test="beacon-location-station"]').classes()).not.toContain('border-primary');
  });

  it('does not disarm the interval when the modal has invalid altitude before Save', async () => {
    const wrapper = mountBeacon();

    await openBeaconModal(wrapper);
    await wrapper.findAll('button').find((button) => button.text() === 'Save')!.trigger('click');
    await nextTick();

    hostStub.setBeaconInterval.mockClear();
    await openBeaconModal(wrapper);
    await wrapper.find('.u-switch').trigger('click');
    await wrapper.findAll('button').find((button) => button.text() === 'Save')!.trigger('click');
    await nextTick();
    expect(hostStub.setBeaconInterval).toHaveBeenCalledWith('radio-1', expect.objectContaining({ armed: true }));

    hostStub.snapshots.value = { 'radio-1': kissReadySnapshot(true) };
    hostStub.setBeaconInterval.mockClear();

    await openBeaconModal(wrapper);
    await chooseCustomLocation(wrapper);
    const altitude = findAltitudeInput(wrapper);
    await altitude.setValue('abc');
    await altitude.trigger('input');
    await altitude.trigger('change');
    await nextTick();

    const disarmCalls = hostStub.setBeaconInterval.mock.calls.filter((call) => call[1]?.armed === false);
    expect(disarmCalls).toHaveLength(0);
  });
});

describe('DmsCoordinateInput', () => {
  beforeEach(() => {
    vi.stubGlobal('computed', computed);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('omits the default Optional hint and forwards required to UFormField', () => {
    const wrapper = mount(DmsCoordinateInput, {
      props: {
        axis: 'latitude',
        modelValue: emptyDmsInput('latitude'),
        label: 'Latitude',
        name: 'latitude',
        required: true,
      },
      global: {
        stubs: {
          UFormField: stubs.UFormField,
          USelect: stubs.USelect,
          UInput: stubs.UInput,
        },
      },
    });

    expect(wrapper.text()).not.toContain('Optional');
    expect(wrapper.find('.field-required').exists()).toBe(true);
    expect(wrapper.find('.field-hint').exists()).toBe(false);
  });
});
