import { describe, expect, it } from 'vitest';
import { appSectionIdFromPath, appSectionMeta, appSectionNavItems } from '../../app/utils/app-sections.ts';

describe('app sections', () => {
  it('should map routes to section ids', () => {
    expect(appSectionIdFromPath('/')).toBe('radio');
    expect(appSectionIdFromPath('/channels')).toBe('channels');
    expect(appSectionIdFromPath('/log')).toBe('log');
    expect(appSectionIdFromPath('/map')).toBe('map');
    expect(appSectionIdFromPath('/propagation')).toBe('propagation');
    expect(appSectionIdFromPath('/wavebench')).toBe('wavebench');
    expect(appSectionIdFromPath('/reference')).toBe('reference');
    expect(appSectionIdFromPath('/driver')).toBe('driver');
    expect(appSectionIdFromPath('/sniffer')).toBe('sniffer');
  });

  it('should return nav labels and icons for each section', () => {
    expect(appSectionMeta('radio')).toEqual({ label: 'Radio', icon: 'i-lucide-radio', value: 'radio' });
    expect(appSectionMeta('channels')).toEqual({
      label: 'Channels',
      icon: 'i-lucide-library',
      value: 'channels',
    });
  });

  it('should append developer sections and a sniffer capture badge when enabled', () => {
    const items = appSectionNavItems({
      driverDevelopment: true,
      snifferTab: true,
      snifferCapturing: true,
    });

    expect(items.map((item) => item.value)).toEqual([
      'radio',
      'channels',
      'log',
      'map',
      'propagation',
      'wavebench',
      'reference',
      'driver',
      'sniffer',
    ]);
    expect(items.find((item) => item.value === 'sniffer')?.badge).toBe('●');
  });
});