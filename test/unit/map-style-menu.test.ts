import { describe, expect, it } from 'vitest';
import { mapStyleButtonLabel, mapStyleMenuItems } from '../../app/utils/map-style-menu.ts';

describe('map style menu', () => {
  it('labels Auto with the resolved theme style', () => {
    expect(mapStyleButtonLabel('theme', 'dark')).toBe('Style: Auto (Dark)');
    expect(mapStyleButtonLabel('theme', 'light')).toBe('Style: Auto (Liberty)');
    expect(mapStyleButtonLabel('fiord', 'light')).toBe('Style: Fiord');
  });

  it('lists Auto, Liberty, Positron, Dark, and Fiord', () => {
    expect(mapStyleMenuItems(false).map((item) => item.label)).toEqual(['Auto', 'Liberty', 'Positron', 'Dark', 'Fiord']);
  });
});
