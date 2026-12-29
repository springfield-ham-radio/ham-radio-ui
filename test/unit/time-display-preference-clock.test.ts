// @vitest-environment happy-dom
import { computed, ref } from 'vue';
import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const headerClock = ref(false);
const headerClockSeconds = ref(false);
const setHeaderClockSeconds = vi.fn();
const fixedNow = Date.UTC(2026, 11, 28, 16, 44, 12);

vi.mock('../../app/composables/useTimeDisplay.ts', () => ({
  useTimeDisplay: () => ({
    zone: computed(() => 'local'),
    clock: computed(() => '24h'),
    headerClock: computed(() => headerClock.value),
    headerClockSeconds: computed(() => headerClockSeconds.value),
    setZone: vi.fn(),
    setClock: vi.fn(),
    setHeaderClock: vi.fn(),
    setHeaderClockSeconds,
  }),
}));

vi.mock('../../app/composables/useUtcClockNow.ts', () => ({
  useUtcClockNow: () => ({ now: ref(fixedNow) }),
}));

import TimeDisplayPreference from '../../app/components/TimeDisplayPreference.vue';

describe('TimeDisplayPreference header clock card', () => {
  beforeEach(() => {
    headerClock.value = false;
    headerClockSeconds.value = false;
    setHeaderClockSeconds.mockClear();
    vi.stubGlobal('computed', computed);
    vi.stubGlobal('ref', ref);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function mountPref() {
    return mount(TimeDisplayPreference, {
      global: {
        stubs: {
          ClientOnly: { template: '<slot />' },
          UToggleGroup: { template: '<div />' },
          USwitch: {
            props: ['modelValue', 'ariaDisabled'],
            emits: ['update:modelValue'],
            template:
              '<button type="button" data-test="switch" :aria-disabled="ariaDisabled" @click="$emit(\'update:modelValue\', !modelValue)" />',
          },
        },
      },
    });
  }

  it('should render a live preview and gate the seconds switch when the header clock is off', async () => {
    const wrapper = mountPref();

    expect(wrapper.find('[data-test="header-clock-preview"]').exists()).toBe(true);
    expect(wrapper.find('.v4-time-pref-preview-digits').text()).toBe('16:44');
    expect(wrapper.text()).toContain('Turn on Header UTC clock to change this');

    const switches = wrapper.findAll('[data-test="switch"]');
    const secondsSwitch = switches[1]!;
    expect(secondsSwitch.attributes('aria-disabled')).toBe('true');

    await secondsSwitch.trigger('click');
    expect(setHeaderClockSeconds).not.toHaveBeenCalled();
  });

  it('should show seconds in preview and accept seconds changes when the header clock is on', async () => {
    headerClock.value = true;
    headerClockSeconds.value = true;

    const wrapper = mountPref();
    expect(wrapper.find('.v4-time-pref-preview-digits').text()).toBe('16:44:12');
    expect(wrapper.text()).toContain('Show HH:MM:SS UTC instead of HH:MM UTC');

    const switches = wrapper.findAll('[data-test="switch"]');
    const secondsSwitch = switches[1]!;
    expect(secondsSwitch.attributes('aria-disabled')).toBeUndefined();

    await secondsSwitch.trigger('click');
    expect(setHeaderClockSeconds).toHaveBeenCalledWith(false);
  });
});