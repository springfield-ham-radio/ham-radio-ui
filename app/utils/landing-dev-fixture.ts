import type { RadioChannel } from '@springfield/ham-radio-api';
import { RadioChannelId } from '@springfield/ham-radio-api';
import type { ChannelGroup, ChannelGroupMembership } from '~/utils/channel-groups';
import type { AprsHostMessage } from '~/utils/aprs-host-session';
import {
  importedRepeaterNotes,
  importedRepeaterToRadioChannel,
  parseRepeaterImportCsv,
  type ParsedRepeater,
} from '~/utils/repeater-import';
import type { RadioStation } from '~/utils/antenna-station';
import type { RadioImageBackupListing } from '~/utils/radio-image-backup';
import type { SavedRadioAprsBeacon } from '~/utils/aprs-beacon';
import { radioChannelToSavedChannel, type SavedChannel } from '~/utils/saved-channels-db';
// Dev-only fixture data; not shipped when `import.meta.dev` is false.
import austinRepeatersCsv from '../../test/fixtures/austin-repeaters.csv?raw';

const LANDING_NOW = 1_700_000_000_000;

export const LANDING_GROUP_AUSTIN = 'landing-group-austin';
export const LANDING_GROUP_TRIP = 'landing-group-trip';
export const LANDING_STATION_BUCKMAN_ID = 'landing-station-buckman';

/** RepeaterBook listing coordinates (public), keyed by callsign|output MHz|location. */
const LANDING_REPEATER_COORDINATES: Record<string, { latitude: number; longitude: number }> = {
  'W5KA|146.94|Austin - Buckman Mtn': { latitude: 30.3238, longitude: -97.7987 },
  'W5KA|146.88|Austin - Pickle Research Center': { latitude: 30.388, longitude: -97.667 },
  'N5OAK|147.32|Austin - Oak Hill': { latitude: 30.229, longitude: -97.877 },
  'N5OAK|441.775|Austin - UT Austin': { latitude: 30.285, longitude: -97.739 },
  'N5ZUA|145.11|Austin - Westlake Hills': { latitude: 30.295, longitude: -97.802 },
  'KA5D|441.325|Austin - UT Austin': { latitude: 30.285, longitude: -97.739 },
  'KA5D|927.075|Austin - UT Austin': { latitude: 30.285, longitude: -97.739 },
  'AA5R|444.775|Austin': { latitude: 30.2672, longitude: -97.7431 },
  'K5TRA|927.1875|Austin': { latitude: 30.271, longitude: -97.74 },
  'K5TRA|443.075|Austin': { latitude: 30.271, longitude: -97.74 },
  'K5TRA|927.0125|Austin - Arboretum': { latitude: 30.395, longitude: -97.748 },
  'AI5A|441.35|Austin': { latitude: 30.275, longitude: -97.715 },
  'KC5WLF|444.95|Austin': { latitude: 30.26, longitude: -97.752 },
};

/** Trip stops for marketing map screenshots. */
const LANDING_TRIP_CALLS = [
  { callsign: 'W5KA', outputMhz: 146.94, location: 'Austin - Buckman Mtn' },
  { callsign: 'N5OAK', outputMhz: 147.32, location: 'Austin - Oak Hill' },
  { callsign: 'N5ZUA', outputMhz: 145.11, location: 'Austin - Westlake Hills' },
  { callsign: 'KA5D', outputMhz: 441.325, location: 'Austin - UT Austin' },
] as const;

export function landingRepeaterCoordinateKey(repeater: ParsedRepeater): string {
  const outputMhz = repeater.receiveFrequency / 1_000_000;
  const location = (repeater.city ?? '').trim();
  return `${repeater.callsign}|${roundMHz(outputMhz)}|${location}`;
}

function roundMHz(mhz: number): number {
  return Math.round(mhz * 1_000_000) / 1_000_000;
}

export function lookupLandingRepeaterCoordinate(
  repeater: ParsedRepeater,
  rowIndex: number,
): { latitude: number; longitude: number } {
  const key = landingRepeaterCoordinateKey(repeater);
  const known = LANDING_REPEATER_COORDINATES[key];

  if (known) {
    return known;
  }

  const altKey = Object.keys(LANDING_REPEATER_COORDINATES).find((candidate) => {
    const [call, mhz] = candidate.split('|');

    return call === repeater.callsign && Math.abs(Number(mhz) - repeater.receiveFrequency / 1_000_000) < 0.02;
  });

  if (altKey) {
    return LANDING_REPEATER_COORDINATES[altKey]!;
  }

  const latitude = 30.3 + ((rowIndex % 11) * 0.015);
  const longitude = -97.74 - ((rowIndex % 9) * 0.028);

  return { latitude, longitude };
}

function savedChannelFromParsedRepeater(repeater: ParsedRepeater, rowIndex: number, id: string): SavedChannel {
  const { latitude, longitude } = lookupLandingRepeaterCoordinate(repeater, rowIndex);

  return radioChannelToSavedChannel(importedRepeaterToRadioChannel(repeater), {
    id: RadioChannelId(id),
    notes: importedRepeaterNotes(repeater),
    kind: 'repeater',
    use: repeater.use,
    onAir: repeater.onAir,
    callsign: repeater.callsign || undefined,
    latitude,
    longitude,
    allstarNode: repeater.allstarNode,
    echolinkNode: repeater.echolinkNode,
    irlpNode: repeater.irlpNode,
    wiresNode: repeater.wiresNode,
    allstar: repeater.allstar,
    echolink: repeater.echolink,
    irlp: repeater.irlp,
    wires: repeater.wires,
    sourceKey: repeater.sourceKey,
    sourceFormat: repeater.sourceFormat,
    city: repeater.city,
    county: repeater.county,
    state: repeater.state,
    country: repeater.country,
    landmark: repeater.landmark,
    modes: repeater.modes,
    lastUpdate: repeater.lastUpdate,
    createdAt: LANDING_NOW,
    updatedAt: LANDING_NOW,
  });
}

function isTripRepeater(repeater: ParsedRepeater, channel: SavedChannel): boolean {
  const output = channel.receiveFrequency / 1_000_000;

  return LANDING_TRIP_CALLS.some(
    (stop) =>
      stop.callsign === repeater.callsign &&
      Math.abs(output - stop.outputMhz) < 0.01 &&
      (repeater.city ?? '').trim() === stop.location,
  );
}

export interface LandingAprsPacketLine {
  text: string;
  ageSeconds: number;
}

export interface LandingDevFixture {
  channels: SavedChannel[];
  groups: ChannelGroup[];
  memberships: ChannelGroupMembership[];
  stations: RadioStation[];
  aprsPacketText: string;
  /** Same lines as `aprsPacketText`, each with how long ago it was heard. */
  aprsPacketLines: LandingAprsPacketLine[];
  aprsMessages: AprsHostMessage[];
  aprsBeacon: SavedRadioAprsBeacon;
  backupListings: RadioImageBackupListing[];
}

let cachedLandingFixture: LandingDevFixture | undefined;

/** @internal Vitest only */
export function clearLandingDevFixtureCacheForTests(): void {
  cachedLandingFixture = undefined;
}

export function landingDevFixture(): LandingDevFixture {
  if (cachedLandingFixture) {
    return cachedLandingFixture;
  }

  const parsed = parseRepeaterImportCsv(austinRepeatersCsv);
  const channels = parsed.repeaters.map((repeater, index) =>
    savedChannelFromParsedRepeater(repeater, index, `landing-repeater-${index}`),
  );

  const channelByIndex = new Map(channels.map((channel, index) => [index, channel]));

  const groups: ChannelGroup[] = [
    {
      id: LANDING_GROUP_AUSTIN,
      name: 'Austin',
      createdAt: LANDING_NOW,
      updatedAt: LANDING_NOW,
    },
    {
      id: LANDING_GROUP_TRIP,
      name: 'Austin trip',
      kind: 'trip',
      createdAt: LANDING_NOW,
      updatedAt: LANDING_NOW,
    },
  ];

  const memberships: ChannelGroupMembership[] = [];

  for (let index = 0; index < parsed.repeaters.length; index += 1) {
    const repeater = parsed.repeaters[index]!;
    const channel = channelByIndex.get(index)!;

    memberships.push({ groupId: LANDING_GROUP_AUSTIN, channelId: channel.id });

    if (isTripRepeater(repeater, channel)) {
      memberships.push({ groupId: LANDING_GROUP_TRIP, channelId: channel.id });
    }
  }

  const buckman = lookupLandingRepeaterCoordinate(
    parsed.repeaters.find((row) => row.callsign === 'W5KA' && row.receiveFrequency === 146_940_000) ?? parsed.repeaters[0]!,
    0,
  );

  const stations: RadioStation[] = [
    {
      id: LANDING_STATION_BUCKMAN_ID,
      nickname: 'Austin - Buckman Mtn',
      latitude: buckman.latitude,
      longitude: buckman.longitude,
      createdAt: LANDING_NOW,
      updatedAt: LANDING_NOW,
    },
  ];

  const aprsPacketLines: LandingAprsPacketLine[] = [
    { text: 'K5OLD>APRS:!3036.20N/09739.90W-Club shack, Round Rock', ageSeconds: 18 * 3600 },
    { text: 'KE5WX>APRS,WIDE2-1:!3028.40N/09749.60W_090/005g010t075r000p000h55b10180', ageSeconds: 45 * 60 },
    { text: 'N0CALL>APRS,N0DIGI-1*,WIDE2-1:!3031.40N/09743.60W-Digi via N0DIGI-1', ageSeconds: 18 * 60 },
    { text: 'KF5TRK-9>APRS,N0DIGI-1*,W5DIG-2*:!3020.10N/09755.30W>Hill Country run via 2 digis', ageSeconds: 9 * 60 },
    { text: 'W5XYZ>APRS:!3029.25N/09752.80W-Westlake ops base', ageSeconds: 6 * 60 },
    { text: 'N0DIGI-1>APRS:!3032.00NI09746.50W&Club site iGate', ageSeconds: 2 * 60 },
    { text: 'N0CALL-9>APRS,N0DIGI-1:!3033.55N/09751.10W[Portable at Zilker', ageSeconds: 60 },
    { text: 'W5XYZ-7>APRS,WIDE1-1:!3027.10N/09748.20W>Autotracker on I-35', ageSeconds: 14 },
    { text: 'W5XYZ>APRS:;SHELTER  *232000z3016.03N/09744.59W-Warming shelter open', ageSeconds: 8 * 60 },
    { text: 'K5XYZ>APRS:)CHECKPT 2!3012.00N/09750.00WrCheckpoint', ageSeconds: 5 * 60 },
  ];
  const aprsPacketText = aprsPacketLines.map((line) => line.text).join('\n');

  const aprsMessages: AprsHostMessage[] = [
    {
      key: 'landing-msg-in-1',
      direction: 'in',
      other: 'W5XYZ',
      text: 'Heading to Buckman for the 2m net. You QRV on 146.94?',
      addressee: 'N0CALL',
      status: 'heard',
      at: LANDING_NOW,
    },
    {
      key: 'landing-msg-in-2',
      direction: 'in',
      other: 'W5XYZ',
      text: 'Weather looks fine on 222. Repeater is up at the site.',
      addressee: 'N0CALL',
      status: 'heard',
      at: LANDING_NOW + 45_000,
    },
    {
      key: 'landing-msg-out-acked',
      direction: 'out',
      other: 'W5XYZ',
      text: '73 — see you on the hill.',
      addressee: 'W5XYZ',
      status: 'acked',
      at: LANDING_NOW + 90_000,
    },
    {
      key: 'landing-msg-in-3',
      direction: 'in',
      other: 'W5XYZ',
      text: 'Copy that. 73 from Westlake.',
      addressee: 'N0CALL',
      status: 'heard',
      at: LANDING_NOW + 120_000,
    },
  ];

  const aprsBeacon: SavedRadioAprsBeacon = {
    latitude: 30.3012,
    longitude: -97.7481,
    symbolTable: '/',
    symbolCode: '-',
    path: 'WIDE1-1,WIDE2-1',
    comments: ['HamBench landing'],
    intervalMinutes: 30,
  };

  const backupListings: RadioImageBackupListing[] = [
    { fileName: 'Kenwood_TM-D710A_20261128-143000_read.img', modifiedAtMs: LANDING_NOW },
    { fileName: 'Icom_ID-5100_20261127-090000_read.img', modifiedAtMs: LANDING_NOW - 86_400_000 },
    { fileName: 'Yaesu_FTM-400_20261126-180000_read.img', modifiedAtMs: LANDING_NOW - 172_800_000 },
  ];

  cachedLandingFixture = {
    channels,
    groups,
    memberships,
    stations,
    aprsPacketText,
    aprsPacketLines,
    aprsMessages,
    aprsBeacon,
    backupListings,
  };

  return cachedLandingFixture;
}

export function landingAprsExampleMessages(): AprsHostMessage[] {
  return landingDevFixture().aprsMessages;
}

function landingRepeaterMemoryName(channel: SavedChannel): string {
  const place = (channel.city ?? channel.landmark ?? '')
    .replace(/^Austin - /i, '')
    .trim();

  if (channel.callsign && place) {
    return `${channel.callsign} ${place}`;
  }

  if (channel.callsign) {
    return channel.callsign;
  }

  return channel.name ?? 'Repeater';
}

/** VHF/UHF Austin repeaters for landing radio memory screenshots. */
export function landingRadioMemoryChannelSources(): Array<Partial<RadioChannel>> {
  const channels = landingDevFixture().channels;

  return channels
    .filter(
      (channel) =>
        (channel.receiveFrequency >= 144_000_000 && channel.receiveFrequency <= 148_000_000) ||
        (channel.receiveFrequency >= 420_000_000 && channel.receiveFrequency <= 450_000_000),
    )
    .map((channel) => ({
      name: landingRepeaterMemoryName(channel),
      receiveFrequency: channel.receiveFrequency,
      transmitFrequency: channel.transmitFrequency,
      receiveTone: channel.receiveTone,
      transmitTone: channel.transmitTone,
    }));
}
