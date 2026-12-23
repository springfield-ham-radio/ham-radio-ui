import { describe, expect, it } from 'vitest';
import { MONITOR_ONLY_SWITCH_UI } from '../../app/utils/monitor-only-switch-ui';

describe('MONITOR_ONLY_SWITCH_UI', () => {
  it('should pin unchecked track colors over Nuxt UI bg-accented', () => {
    expect(MONITOR_ONLY_SWITCH_UI.base).toContain('data-[state=unchecked]:!bg-[#e3e3e9]');
    expect(MONITOR_ONLY_SWITCH_UI.base).toContain('dark:data-[state=unchecked]:!bg-[#3a3a44]');
    expect(MONITOR_ONLY_SWITCH_UI.base).toContain('data-[state=unchecked]:!border-[#7c7c88]');
    expect(MONITOR_ONLY_SWITCH_UI.base).toContain('dark:data-[state=unchecked]:!border-[#8a8a98]');
    expect(MONITOR_ONLY_SWITCH_UI.base).toContain('v4-focus-ring');
    expect(MONITOR_ONLY_SWITCH_UI.base).toContain('outline-none');
  });

  it('should hide the checked icon until the switch is on', () => {
    expect(MONITOR_ONLY_SWITCH_UI.icon).toContain('hidden');
    expect(MONITOR_ONLY_SWITCH_UI.icon).toContain('group-data-[state=checked]:inline-flex');
    expect(MONITOR_ONLY_SWITCH_UI.icon).not.toContain('opacity-0');
  });

  it('should pin checked icon color over Nuxt UI text-highlighted', () => {
    expect(MONITOR_ONLY_SWITCH_UI.icon).toContain('group-data-[state=checked]:!text-[#1d4ed8]');
    expect(MONITOR_ONLY_SWITCH_UI.icon).toContain('dark:group-data-[state=checked]:!text-[#2563eb]');
  });
});