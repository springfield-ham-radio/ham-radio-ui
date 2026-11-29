import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { decodeAprsMonitorLine } from '../../app/utils/aprs-decode.ts';
import { createAprsFoldState, foldAprsLine } from '../../app/utils/aprs-stations.ts';
import { HOME_STATION_ID } from '../../app/utils/antenna-station.ts';
import { aprsStationHeardStatus } from '../../app/utils/aprs-heard.ts';
import { linkedNodeBadges } from '../../app/utils/linked-nodes.ts';
import {
  clearLandingDevFixtureCacheForTests,
  landingDevFixture,
  landingRadioMemoryChannelSources,
  landingRepeaterCoordinateKey,
  lookupLandingRepeaterCoordinate,
  LANDING_STATION_BUCKMAN_ID,
} from '../../app/utils/landing-dev-fixture.ts';
import { landingFixtureEnabled } from '../../app/utils/landing-fixture-guard.ts';
import { parseRepeaterImportCsv } from '../../app/utils/repeater-import.ts';
import { parseBackupFileName } from '../../app/utils/radio-image-backup.ts';
import {
  mapTripFeatures,
  MAP_TRIP_FEATURE_LINE,
} from '../../app/utils/map-page-layers.ts';
import { MAP_PAGE_ALL_STORED_GROUPS } from '../../app/utils/map-page-settings.ts';
import { stationStartPoint } from '../../app/utils/trip-channels.ts';
import { formatTripDistance, tripDistanceKm } from '../../app/utils/trip-channels.ts';

describe('landing dev fixture', () => {
  it('is disabled outside import.meta.dev', () => {
    expect(landingFixtureEnabled(false, 'landing')).toBe(false);
    expect(landingFixtureEnabled(true, 'map')).toBe(false);
    expect(landingFixtureEnabled(true, 'landing')).toBe(true);
  });

  it('builds Austin channels from the public CSV with coordinates and badge systems', () => {
    clearLandingDevFixtureCacheForTests();
    const csv = readFileSync(new URL('../fixtures/austin-repeaters.csv', import.meta.url), 'utf8');
    const parsed = parseRepeaterImportCsv(csv);

    expect(parsed.repeaters.length).toBeGreaterThan(10);

    const fixture = landingDevFixture();
    expect(fixture.channels.length).toBe(parsed.repeaters.length);

    for (const channel of fixture.channels) {
      expect(channel.latitude).toBeDefined();
      expect(channel.longitude).toBeDefined();
      expect(channel.latitude).not.toBe(0);
      expect(channel.longitude).not.toBe(0);
    }

    const labels = fixture.channels.flatMap((channel) => linkedNodeBadges(channel).map((badge) => badge.label));
    expect(labels.some((label) => label === 'AllStar' || label.startsWith('AllStar '))).toBe(true);
    expect(labels.some((label) => label === 'EchoLink' || label.startsWith('EchoLink '))).toBe(true);
    expect(labels.some((label) => label === 'WIRES' || label.startsWith('WIRES '))).toBe(true);
  });

  it('computes zero distance from the Buckman station to W5KA 146.94', () => {
    clearLandingDevFixtureCacheForTests();
    const fixture = landingDevFixture();
    const station = fixture.stations.find((entry) => entry.id === LANDING_STATION_BUCKMAN_ID);
    const start = station ? stationStartPoint(station) : undefined;

    const buckman = fixture.channels.find(
      (channel) => channel.callsign === 'W5KA' && Math.abs(channel.receiveFrequency - 146_940_000) < 1000,
    );

    expect(start).toBeDefined();
    expect(buckman).toBeDefined();
    expect(formatTripDistance(tripDistanceKm(buckman!, start), 'mi')).toBe('0.0 mi');
  });

  it('draws a trip line across located stops', () => {
    clearLandingDevFixtureCacheForTests();
    const fixture = landingDevFixture();
    const start = stationStartPoint(fixture.stations[0]!);
    const collection = mapTripFeatures(
      fixture.groups,
      fixture.channels,
      fixture.memberships,
      MAP_PAGE_ALL_STORED_GROUPS,
      start,
    );

    const line = collection.features.find((feature) => feature.properties?.featureType === MAP_TRIP_FEATURE_LINE);

    expect(line).toBeDefined();
    expect(line?.geometry.type).toBe('LineString');
    const coordinates = (line?.geometry as { coordinates: [number, number][] }).coordinates;

    const [first, last] = [coordinates[0]!, coordinates[coordinates.length - 1]!];
    const spanKm = tripDistanceKm(
      { latitude: first[1], longitude: first[0] },
      { latitude: last[1], longitude: last[0] },
    );

    expect(spanKm).toBeGreaterThan(2);
  });

  it('decodes direct and digipeated fictional APRS positions', () => {
    const fixture = landingDevFixture();
    const state = createAprsFoldState();
    const receivedAt = '2026-11-29T18:00:00.000Z';

    for (const line of fixture.aprsPacketText.split('\n')) {
      foldAprsLine(state, line, decodeAprsMonitorLine(line), receivedAt);
    }

    const w5xyz = state.stations.find((station) => station.callsign === 'W5XYZ');
    const n0call = state.stations.find((station) => station.callsign === 'N0CALL');

    expect(w5xyz).toBeDefined();
    expect(n0call).toBeDefined();
    expect(aprsStationHeardStatus(w5xyz!, Date.parse(receivedAt))).toBe('direct');
    expect(aprsStationHeardStatus(n0call!, Date.parse(receivedAt))).toBe('digipeated');

    const callsigns = state.stations.map((station) => station.callsign);
    expect(callsigns).toContain('W5XYZ');
    expect(callsigns).toContain('N0CALL');
    expect(callsigns.length).toBeGreaterThanOrEqual(3);
    expect(callsigns.some((call) => call.includes('K5KTF') || call.includes('KF5UFJ'))).toBe(false);
  });

  it('builds VHF/UHF memory sources with callsign labels', () => {
    clearLandingDevFixtureCacheForTests();
    const sources = landingRadioMemoryChannelSources();

    expect(sources.length).toBeGreaterThanOrEqual(15);

    for (const source of sources) {
      expect((source.name ?? '').length).toBeGreaterThan(0);
    }

    expect(sources.some((source) => (source.name ?? '').includes('W5KA'))).toBe(true);
  });

  it('lists read-kind backup file names', () => {
    const fixture = landingDevFixture();

    expect(fixture.backupListings.length).toBeGreaterThanOrEqual(3);

    for (const entry of fixture.backupListings) {
      const parsed = parseBackupFileName(entry.fileName);
      expect(parsed?.kind).toBe('read');
    }
  });

  it('never places a station at the map fixture Home pin', () => {
    const fixture = landingDevFixture();
    expect(fixture.stations.some((station) => station.id === HOME_STATION_ID)).toBe(false);

    const homePin = { latitude: 30.27, longitude: -97.74 };
    for (const channel of fixture.channels) {
      if (channel.latitude === undefined || channel.longitude === undefined) {
        continue;
      }

      const atHome =
        Math.abs(channel.latitude - homePin.latitude) < 0.0001 &&
        Math.abs(channel.longitude - homePin.longitude) < 0.0001;
      expect(atHome).toBe(false);
    }
  });

  it('uses RepeaterBook coordinates for the Buckman W5KA row key', () => {
    const csv = readFileSync(new URL('../fixtures/austin-repeaters.csv', import.meta.url), 'utf8');
    const w5ka = parseRepeaterImportCsv(csv).repeaters.find(
      (row) => row.callsign === 'W5KA' && row.receiveFrequency === 146_940_000,
    );

    expect(w5ka).toBeDefined();
    const key = landingRepeaterCoordinateKey(w5ka!);
    const point = lookupLandingRepeaterCoordinate(w5ka!, 0);

    expect(key).toContain('W5KA');
    expect(point.latitude).toBeCloseTo(30.3238, 3);
    expect(point.longitude).toBeCloseTo(-97.7987, 3);
  });
});