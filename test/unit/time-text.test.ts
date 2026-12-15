// @vitest-environment happy-dom
import { computed, nextTick, ref } from 'vue';
import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import TimeText from '../../app/components/TimeText.vue';
import { useTimeDisplay } from '../../app/composables/useTimeDisplay.ts';
import { useTimeFormat } from '../../app/composables/useTimeFormat.ts';

const stateStore = new Map<string, ReturnType<typeof ref>>();
const decInstant = '2026-12-12T21:05:42.000Z';

const tooltipStub = {
  stubs: {
    UTooltip: {
      props: ['text'],
      template: '<span class="u-tooltip" :data-tooltip="text"><slot /></span>',
    },
  },
};

const tooltipStubPlain = { stubs: { UTooltip: { template: '<span><slot /></span>' } } };

describe('TimeText', () => {
  beforeEach(() => {
    localStorage.clear();
    stateStore.clear();
    vi.stubGlobal('computed', computed);
    vi.stubGlobal('useState', (key: string, init?: () => unknown) => {
      if (!stateStore.has(key)) {
        stateStore.set(key, ref(typeof init === 'function' ? init() : undefined));
      }

      return stateStore.get(key)!;
    });
    vi.stubGlobal('useTimeDisplay', useTimeDisplay);
    vi.stubGlobal('useTimeFormat', useTimeFormat);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('renders a semantic time element with datetime and a zone label', () => {
    useTimeDisplay().setZone('utc');

    const wrapper = mount(TimeText, {
      props: {
        value: decInstant,
        variant: 'time',
        seconds: true,
      },
      global: tooltipStub,
    });

    const time = wrapper.find('time');

    expect(time.exists()).toBe(true);
    expect(time.attributes('datetime')).toBe('2026-12-12T21:05:42.000Z');
    expect(time.text()).toBe('21:05:42 UTC');
  });

  it('renders nothing when value is null or invalid', () => {
    expect(mount(TimeText, { props: { value: null }, global: tooltipStubPlain }).find('time').exists()).toBe(false);
    expect(mount(TimeText, { props: { value: 'not-a-date' }, global: tooltipStubPlain }).find('time').exists()).toBe(false);
  });

  it('updates when display settings change', async () => {
    const { setClock, setZone, settings } = useTimeDisplay();
    settings.value = { zone: 'utc', clock: '24h' };

    const wrapper = mount(TimeText, {
      props: { value: decInstant, variant: 'time', seconds: true },
      global: tooltipStub,
    });

    expect(wrapper.find('time').text()).toBe('21:05:42 UTC');

    setClock('12h');
    await nextTick();

    expect(wrapper.find('time').text()).toBe('9:05:42 PM UTC');

    setClock('24h');
    await nextTick();

    expect(wrapper.find('time').text()).toBe('21:05:42 UTC');
  });

  it('wraps clock times in a zone tooltip', async () => {
    useTimeDisplay().setZone('local');

    const wrapper = mount(TimeText, {
      props: { value: decInstant, variant: 'datetime', seconds: true },
      global: tooltipStub,
    });

    expect(wrapper.find('.u-tooltip').attributes('data-tooltip')).toBe('2026-12-12 21:05:42 UTC');
    expect(wrapper.find('time').exists()).toBe(true);
  });

  it('skips tooltips on date-only values', () => {
    useTimeDisplay().setZone('utc');

    const wrapper = mount(TimeText, {
      props: { value: decInstant, variant: 'date' },
      global: tooltipStub,
    });

    expect(wrapper.find('.u-tooltip').exists()).toBe(false);
    expect(wrapper.find('time').text()).toBe('2026-12-12');
  });
});
