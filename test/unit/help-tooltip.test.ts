// @vitest-environment happy-dom
import { defineComponent, h } from 'vue';
import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import HelpTooltip from '../../app/components/HelpTooltip.vue';

const UTooltip = defineComponent({
  template: '<span class="u-tooltip"><slot /></span>',
});

const UIcon = defineComponent({
  props: ['name'],
  setup(props) {
    return () => h('span', { class: 'u-icon', 'data-name': props.name });
  },
});

describe('HelpTooltip', () => {
  it('should remove the help trigger from the tab order', () => {
    const description = 'Beat Shift enables manual frequency adjustment.';

    const wrapper = mount(HelpTooltip, {
      props: {
        menu: 'Menu 101',
        text: description,
      },
      global: {
        stubs: {
          UTooltip,
          UIcon,
        },
      },
    });

    const button = wrapper.find('button');

    expect(button.attributes('tabindex')).toBe('-1');
    expect(button.attributes('aria-label')).toContain('Beat Shift enables manual frequency adjustment');
  });
});