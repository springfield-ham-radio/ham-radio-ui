// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import ContentToolbar from '../../app/components/ContentToolbar.vue';

describe('ContentToolbar', () => {
  it('should render the default slot and the end slot', () => {
    const wrapper = mount(ContentToolbar, {
      slots: {
        default: '<span data-test="left">Pills</span>',
        end: '<span data-test="right">Status</span>',
      },
    });

    expect(wrapper.find('[data-test="left"]').text()).toBe('Pills');
    expect(wrapper.find('[data-test="right"]').text()).toBe('Status');
  });

  it('should use the default surface background by default', () => {
    const wrapper = mount(ContentToolbar, {
      slots: { default: '<span>Pills</span>' },
    });

    expect(wrapper.classes()).toContain('bg-default');
    expect(wrapper.classes()).not.toContain('bg-muted');
  });

  it('should use the canvas background when requested', () => {
    const wrapper = mount(ContentToolbar, {
      props: { background: 'canvas' },
      slots: { default: '<span>Pills</span>' },
    });

    expect(wrapper.classes()).toContain('bg-muted');
  });
});
