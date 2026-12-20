import { describe, expect, it } from 'vitest';
import {
  channelsForLibraryExport,
  libraryRadiusFilterAvailable,
  matchesLibraryBandFilter,
  matchesLibraryLinkedFilter,
  matchesLibraryOnAirFilter,
  matchesLibraryRadiusFilter,
  selectionVisibleOnly,
  uniqueLibraryBandTokens,
} from '../../app/utils/channel-library-filters.ts';
import { tripDistanceKm } from '../../app/utils/trip-channels.ts';
import { parseChannelLibraryFilterSettings } from '../../app/utils/channel-library-filter-settings.ts';

describe('channel-library-filters', () => {
  it('lists ADIF band tokens in ham order', () => {
    const tokens = uniqueLibraryBandTokens([
      { transmitFrequency: 446_000_000 },
      { transmitFrequency: 146_520_000 },
      { transmitFrequency: 28_400_000 },
    ]);

    expect(tokens).toEqual(['10m', '2m', '70cm']);
  });

  it('filters by selected bands and treats empty selection as all', () => {
    const channel = { transmitFrequency: 146_520_000 };

    expect(matchesLibraryBandFilter(channel, [])).toBe(true);
    expect(matchesLibraryBandFilter(channel, ['2m'])).toBe(true);
    expect(matchesLibraryBandFilter(channel, ['70cm'])).toBe(false);
    expect(matchesLibraryBandFilter({ transmitFrequency: 999 }, ['2m'])).toBe(false);
  });

  it('filters linked repeaters when Linked only is selected', () => {
    const linked = { echolink: true };

    expect(matchesLibraryLinkedFilter(linked, 'all')).toBe(true);
    expect(matchesLibraryLinkedFilter(linked, 'linked-only')).toBe(true);
    expect(matchesLibraryLinkedFilter({}, 'linked-only')).toBe(false);
  });

  it('filters on-air status and keeps unknown status on All only', () => {
    expect(matchesLibraryOnAirFilter({ onAir: true }, 'all')).toBe(true);
    expect(matchesLibraryOnAirFilter({ onAir: false }, 'all')).toBe(true);
    expect(matchesLibraryOnAirFilter({}, 'all')).toBe(true);
    expect(matchesLibraryOnAirFilter({ onAir: true }, 'on-air')).toBe(true);
    expect(matchesLibraryOnAirFilter({ onAir: false }, 'on-air')).toBe(false);
    expect(matchesLibraryOnAirFilter({}, 'on-air')).toBe(false);
    expect(matchesLibraryOnAirFilter({ onAir: false }, 'off-air')).toBe(true);
    expect(matchesLibraryOnAirFilter({}, 'off-air')).toBe(false);
  });

  it('drops filtered-out rows from the selection used by bulk delete', () => {
    const visible = selectionVisibleOnly({ 'on-2m': true, 'hidden-70cm': true, 'unchecked': false }, ['on-2m']);

    expect(visible).toEqual({ 'on-2m': true });
    expect(Object.keys(visible)).toEqual(['on-2m']);
  });

  it('exports the visible library rows, or the visible selection, and skips hidden rows', () => {
    const library = [
      { id: '2m' },
      { id: '70cm' },
      { id: 'hidden' },
    ];
    const visible = library.filter((channel) => channel.id !== 'hidden');
    const libraryIds = library.map((channel) => channel.id);

    expect(channelsForLibraryExport({ selected: [], visible, libraryIds })).toEqual(visible);
    expect(
      channelsForLibraryExport({
        selected: [{ id: '2m' }, { id: 'fixture-only' }],
        visible: [...visible, { id: 'fixture-only' }],
        libraryIds,
      }),
    ).toEqual([{ id: '2m' }]);
    expect(
      channelsForLibraryExport({
        selected: [{ id: 'hidden' }],
        visible,
        libraryIds,
      }),
    ).toEqual([]);
  });

  it('filters located rows within range and hides unlocated rows while active', () => {
    const start = { latitude: 30.2672, longitude: -97.7431 };
    const nearby = { latitude: 30.3072, longitude: -97.7431 };
    const far = { latitude: 31.5, longitude: -97.7431 };
    const unlocated = {};
    const rangeRadiusKm = 25 * 1.609344;
    const nearbyKm = tripDistanceKm(nearby, start)!;
    const farKm = tripDistanceKm(far, start)!;

    expect(nearbyKm).toBeLessThanOrEqual(rangeRadiusKm);
    expect(farKm).toBeGreaterThan(rangeRadiusKm);
    expect(libraryRadiusFilterAvailable(start, rangeRadiusKm)).toBe(true);
    expect(libraryRadiusFilterAvailable(undefined, rangeRadiusKm)).toBe(false);
    expect(libraryRadiusFilterAvailable(start, 0)).toBe(false);
    expect(libraryRadiusFilterAvailable(start, undefined)).toBe(false);

    expect(matchesLibraryRadiusFilter(nearby, { active: false, start, rangeRadiusKm })).toBe(true);
    expect(matchesLibraryRadiusFilter(far, { active: false, start, rangeRadiusKm })).toBe(true);
    expect(matchesLibraryRadiusFilter(unlocated, { active: false, start, rangeRadiusKm })).toBe(true);

    expect(matchesLibraryRadiusFilter(nearby, { active: true, start, rangeRadiusKm })).toBe(true);
    expect(matchesLibraryRadiusFilter(far, { active: true, start, rangeRadiusKm })).toBe(false);
    expect(matchesLibraryRadiusFilter(unlocated, { active: true, start, rangeRadiusKm })).toBe(false);

    const boundary = { latitude: start.latitude, longitude: start.longitude };
    expect(matchesLibraryRadiusFilter(boundary, { active: true, start, rangeRadiusKm: 0.001 })).toBe(true);

    expect(matchesLibraryRadiusFilter(far, { active: true, start: undefined, rangeRadiusKm })).toBe(true);
    expect(matchesLibraryRadiusFilter(far, { active: true, start, rangeRadiusKm: 0 })).toBe(true);
  });
});

describe('channel-library-filter-settings', () => {
  it('round-trips persisted band and on-air choices', () => {
    const parsed = parseChannelLibraryFilterSettings(
      JSON.stringify({ bands: ['2m', '70cm'], onAir: 'on-air' }),
    );

    expect(parsed).toEqual({ bands: ['2m', '70cm'], onAir: 'on-air' });
    expect(parseChannelLibraryFilterSettings('{"onAir":"bad"}').onAir).toBe('all');
  });
});
