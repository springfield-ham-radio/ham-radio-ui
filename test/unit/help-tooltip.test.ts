// @vitest-environment happy-dom
import { defineComponent, h, nextTick } from 'vue';
import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import HelpTooltip from '../../app/components/HelpTooltip.vue';
import {
  HELP_TOOLTIP_CONTENT_TEST_ID,
  createHelpTooltipUTooltipStub,
} from '../helpers/help-tooltip-utooltip-stub';

const UIcon = defineComponent({
  props: ['name'],
  setup(props) {
    return () => h('span', { class: 'u-icon', 'data-name': props.name });
  },
});

function mountHelpTooltip(props: { menu?: string; text?: string; constraint?: string } = {}) {
  return mount(HelpTooltip, {
    props: {
      menu: 'Menu 101',
      text: 'Beat Shift enables manual frequency adjustment.',
      ...props,
    },
    global: {
      stubs: {
        UTooltip: createHelpTooltipUTooltipStub(),
        UIcon,
      },
    },
  });
}

function helpContent(wrapper: ReturnType<typeof mountHelpTooltip>) {
  return wrapper.find(`[data-testid="${HELP_TOOLTIP_CONTENT_TEST_ID}"]`);
}

describe('HelpTooltip', () => {
  it('should remove the help trigger from the tab order', () => {
    const wrapper = mountHelpTooltip();

    const button = wrapper.find('button');

    expect(button.attributes('tabindex')).toBe('-1');
    expect(button.attributes('aria-label')).toContain('Beat Shift enables manual frequency adjustment');
  });

  it('should open on click when closed', async () => {
    const wrapper = mountHelpTooltip();
    const button = wrapper.find('button');

    expect(helpContent(wrapper).exists()).toBe(false);

    await button.trigger('click');
    await nextTick();

    expect(helpContent(wrapper).exists()).toBe(true);
    expect(wrapper.text()).toContain('Beat Shift enables manual frequency adjustment');
  });

  it('should stay open when clicked after hover already opened it', async () => {
    const wrapper = mountHelpTooltip();
    const tooltipRoot = wrapper.find('.u-tooltip-stub');
    const button = wrapper.find('button');

    await tooltipRoot.trigger('pointerenter');
    await nextTick();

    expect(helpContent(wrapper).exists()).toBe(true);

    await button.trigger('click');
    await nextTick();

    expect(helpContent(wrapper).exists()).toBe(true);
    expect(wrapper.text()).toContain('Beat Shift enables manual frequency adjustment');
  });
});
