// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import RadioSessionChip from '../../app/components/RadioSessionChip.vue';
import type { CardSessionChipView } from '../../app/utils/card-session-chips';

const chip: CardSessionChipView = {
  session: 'cat',
  state: 'live',
  label: '✓ CAT',
  icon: 'i-lucide-check',
  ariaLabel: 'CAT connected',
  tooltip: 'CAT · PC jack · 19200 baud',
  popoverTitle: 'CAT session',
  portRow: 'PC jack',
  deviceRow: '/dev/ttyUSB0',
  baudRow: '19200 baud',
  statusRow: 'Connected',
  diagnostics: 'CAT session\nPort: PC jack',
  canDisconnect: true,
};

describe('RadioSessionChip', () => {
  it('should render the chip label and expose session state for tests', () => {
    const wrapper = mount(RadioSessionChip, {
      props: { chip },
      global: {
        stubs: {
          UPopover: { template: '<div><slot /><slot name="content" /></div>' },
          UTooltip: { template: '<div><slot /></div>' },
          UIcon: true,
          UButton: true,
        },
      },
    });

    expect(wrapper.find('[data-test="session-chip"]').attributes('data-state')).toBe('live');
    expect(wrapper.text()).toContain('✓ CAT');
  });
});