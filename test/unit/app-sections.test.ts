import { describe, expect, it } from 'vitest';
import {
  APP_SECTIONS,
  appSectionNavItems,
  sectionDefinition,
  sectionForPath,
} from '../../app/utils/app-sections.ts';

describe('app sections', () => {
  it('should list id, label, icon, and path for every section', () => {
    expect(APP_SECTIONS.map((section) => section.id)).toEqual([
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

    for (const section of APP_SECTIONS) {
      expect(section.label.length).toBeGreaterThan(0);
      expect(section.icon.startsWith('i-lucide-')).toBe(true);
      expect(section.path.startsWith('/')).toBe(true);
    }
  });

  it('should map every main route path to its section', () => {
    expect(sectionForPath('/')).toBe('radio');
    expect(sectionForPath('/channels')).toBe('channels');
    expect(sectionForPath('/log')).toBe('log');
    expect(sectionForPath('/map')).toBe('map');
    expect(sectionForPath('/propagation')).toBe('propagation');
    expect(sectionForPath('/wavebench')).toBe('wavebench');
    expect(sectionForPath('/reference')).toBe('reference');
    expect(sectionForPath('/driver')).toBe('driver');
    expect(sectionForPath('/sniffer')).toBe('sniffer');
  });

  it('should return nav labels that match the section table', () => {
    const items = appSectionNavItems({ driverDevelopment: true, snifferTab: true });
    const labels = items.map((item) => item.label);

    expect(labels).toEqual([
      'Radio',
      'Channels',
      'Log',
      'Map',
      'Propagation',
      'WaveBench',
      'Reference',
      'Driver',
      'Sniffer',
    ]);
  });

  it('should resolve section metadata by id', () => {
    expect(sectionDefinition('radio')).toEqual({
      id: 'radio',
      label: 'Radio',
      icon: 'i-lucide-radio',
      path: '/',
    });
    expect(sectionDefinition('channels').path).toBe('/channels');
  });
});
