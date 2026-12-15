// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import TimeText from '../../app/components/TimeText.vue';

describe('TimeText', () => {
  it('renders a semantic time element with datetime and a zone label', () => {
    const wrapper = mount(TimeText, {
      props: {
        value: '2026-12-12T21:05:42.000Z',
        variant: 'time',
        seconds: true,
      },
    });

    const time = wrapper.find('time');

    expect(time.exists()).toBe(true);
    expect(time.attributes('datetime')).toBe('2026-12-12T21:05:42.000Z');
    expect(time.text()).toMatch(/21:05:42 UTC/);
  });

  it('renders nothing when value is null or invalid', () => {
    expect(mount(TimeText, { props: { value: null } }).find('time').exists()).toBe(false);
    expect(mount(TimeText, { props: { value: 'not-a-date' } }).find('time').exists()).toBe(false);
  });
});