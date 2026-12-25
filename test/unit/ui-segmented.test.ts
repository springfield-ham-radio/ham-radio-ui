// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import UiSegmented from '~/components/UiSegmented.vue';

describe('UiSegmented keyboard', () => {
  it('moves selection with arrow keys and updates v-model', async () => {
    const wrapper = mount(UiSegmented, {
      props: {
        modelValue: 'a',
        items: [
          { label: 'A', value: 'a' },
          { label: 'B', value: 'b' },
          { label: 'C', value: 'c' },
        ],
        ariaLabel: 'Test',
      },
      global: {
        stubs: { UIcon: true },
      },
    });

    const group = wrapper.get('[role="radiogroup"]');
    await group.trigger('keydown', { key: 'ArrowRight' });
    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual(['b']);

    await wrapper.setProps({ modelValue: 'b' });
    await group.trigger('keydown', { key: 'ArrowRight' });
    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual(['c']);
  });

  it('exposes one tab stop in the radiogroup', () => {
    const wrapper = mount(UiSegmented, {
      props: {
        modelValue: 'b',
        items: [
          { label: 'A', value: 'a' },
          { label: 'B', value: 'b' },
        ],
      },
      global: {
        stubs: { UIcon: true },
      },
    });

    const radios = wrapper.findAll('[role="radio"]');
    const tabStops = radios.filter((btn) => btn.attributes('tabindex') === '0');

    expect(tabStops).toHaveLength(1);
    expect(tabStops[0]?.text()).toContain('B');
  });
});