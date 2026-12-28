// @vitest-environment happy-dom
import { computed, ref, useTemplateRef } from 'vue';
import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const fixedNow = Date.UTC(2026, 11, 28, 16, 44, 12);

let widthRef = ref(800);
let actionsWidthRef = ref(40);
let elementSizeCall = 0;
let headerClockSecondsRef = ref(true);

vi.mock('../../app/composables/useTimeDisplay.ts', () => ({
  useTimeDisplay: () => ({
    headerClock: computed(() => true),
    headerClockSeconds: headerClockSecondsRef,
    settings: ref({ zone: 'local', clock: '24h', headerClock: true, headerClockSeconds: true }),
  }),
}));

vi.mock('../../app/composables/useUtcClockNow.ts', () => ({
  useUtcClockNow: () => ({ now: ref(fixedNow) }),
}));

vi.mock('@vueuse/core', () => ({
  useElementSize: () => {
    elementSizeCall += 1;

    return elementSizeCall % 2 === 1
      ? { width: widthRef, height: ref(0) }
      : { width: actionsWidthRef, height: ref(0) };
  },
}));

import AppUnifiedPageHeader from '../../app/components/shell/AppUnifiedPageHeader.vue';
import HeaderUtcClock from '../../app/components/shell/HeaderUtcClock.vue';

describe('AppUnifiedPageHeader UTC clock', () => {
  beforeEach(() => {
    elementSizeCall = 0;
    widthRef = ref(800);
    actionsWidthRef = ref(40);
    headerClockSecondsRef = ref(true);
    vi.stubGlobal('computed', computed);
    vi.stubGlobal('useTemplateRef', useTemplateRef);
    vi.stubGlobal('useTimeDisplay', () => ({
      headerClock: computed(() => true),
      headerClockSeconds: headerClockSecondsRef,
    }));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function mountHeader(slots: Record<string, string> = {}) {
    return mount(AppUnifiedPageHeader, {
      props: { title: 'Radio' },
      slots: {
        primary: '<button type="button">Add</button>',
        ...slots,
      },
      global: {
        components: { HeaderUtcClock },
        stubs: {
          UBadge: true,
          UTooltip: {
            props: ['text'],
            template: '<span :data-tooltip="text"><slot /></span>',
          },
          HelpTooltip: true,
          ConnectionStatusBadge: true,
        },
      },
    });
  }

  it('should render HH:MM:SS at full width with seconds on', () => {
    const wrapper = mountHeader();
    const clock = wrapper.find('[data-test="header-utc-clock"]');

    expect(clock.exists()).toBe(true);
    expect(clock.find('.v4-header-utc-divider').exists()).toBe(true);
    expect(clock.find('time').attributes('datetime')).toBe('2026-12-28T16:44:12Z');
    expect(clock.find('time').attributes('aria-live')).toBe('off');
    expect(clock.find('time').attributes('tabindex')).toBeUndefined();
    expect(clock.find('.v4-header-utc-digits').text()).toBe('16:44:12');
  });

  it('should hide the clock below 560px and omit the divider without actions', () => {
    widthRef.value = 500;
    actionsWidthRef.value = 0;

    const wrapper = mount(AppUnifiedPageHeader, {
      props: { title: 'Pop-out' },
      global: {
        components: { HeaderUtcClock },
        stubs: {
          UBadge: true,
          UTooltip: { template: '<span><slot /></span>' },
          HelpTooltip: true,
          ConnectionStatusBadge: true,
        },
      },
    });

    expect(wrapper.find('[data-test="header-utc-clock"]').exists()).toBe(false);
  });

  it('should keep the clock but omit the divider when the header has no actions', () => {
    actionsWidthRef.value = 0;

    const wrapper = mountHeader({ primary: '' });
    const clock = wrapper.find('[data-test="header-utc-clock"]');

    expect(clock.exists()).toBe(true);
    expect(clock.find('.v4-header-utc-divider').exists()).toBe(false);
    expect(clock.attributes('data-tauri-drag-region')).toBeDefined();
    expect(clock.find('time').attributes('data-tauri-drag-region')).toBeDefined();
    expect(clock.find('time').attributes('aria-label')).toBe('UTC time 16:44:12');
    expect(clock.find('[data-tooltip]').attributes('data-tooltip')).toMatch(/^Mon Dec 28, 2026 · 16:44:12 UTC · /);
    expect(wrapper.find('.v4-no-drag [data-test="header-utc-clock"]').exists()).toBe(false);
  });

  it('should show HH:MM without seconds between 560 and 719px', () => {
    widthRef.value = 600;

    const wrapper = mountHeader();
    expect(wrapper.find('.v4-header-utc-digits').text()).toBe('16:44');
  });
});