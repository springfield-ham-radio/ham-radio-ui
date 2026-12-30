import type {
  RadioChannel,
  RadioMemoryMap,
  RadioProgram,
  RadioProgrammedChannel,
  RadioSettings,
  RadioSettingValue,
  RadioTone,
} from '@springfield/ham-radio-api';
import { RadioToneType } from '@springfield/ham-radio-api';
import {
  collectChannelMemoryMapUiFields,
  formatMemoryMapFieldValue,
  type RadioMemoryMapUiField,
} from '@springfield/ham-radio-utils';
import { memoryMapChannelDisplayLabel } from '@springfield/ham-radio-utils';
import { duplexFromFrequencies, formatFrequencyMHz } from '~/utils/channel-edit';
import { formatRadioToneDisplay } from '~/utils/tone-display';
import {
  validateChannelForRadio,
  type ChannelValidationFinding,
  type ChannelValidationLicense,
  type ChannelValidationRadio,
} from '~/utils/channel-validation';
import { formatCoordinate, fieldComposite, type SettingsCoordinateComposite } from '~/utils/settings-coordinate';
import { collectMemoryMapUiGroups, fieldSubgroup, type SettingsUiGroup } from '~/utils/settings-groups';
import { memoryTableReviewLabel } from '~/utils/settings-memory-table';
import { fieldRecord, recordFieldLabel } from '~/utils/settings-record';
import { isMemoryMapEmptySlotSentinel } from '~/utils/settings-empty-slot';
import { formatSettingsReviewFieldValue } from '~/utils/settings-integer-display';
import { getSettingAtPath } from '~/utils/settings-path';

/** Shown through the frequency, offset, and tone rows, or filled in by the codec. */
const SUMMARIZED_CHANNEL_FIELD_IDS = new Set([
  'band',
  'cross_mode',
  'ctcss_mode',
  'dtcs_code',
  'dtcs_mode',
  'duplex',
  'offset',
  'split',
  'tone_mode',
  'used',
  'isuhf',
]);

const EMPTY_VALUE = '—';

export interface WriteReviewFieldChange {
  id: string;
  label: string;
  before: string;
  after: string;
}

export type WriteReviewChannelKind = 'added' | 'cleared' | 'changed';

export interface WriteReviewChannel {
  channelNumber: number;
  kind: WriteReviewChannelKind;
  /** Name that will be on the radio after the write, or the name being cleared. */
  name: string;
  fields: WriteReviewFieldChange[];
}

export interface WriteReviewSettingsGroup {
  id: string;
  label: string;
  fields: WriteReviewFieldChange[];
}

export interface WriteReviewDiff {
  channels: WriteReviewChannel[];
  settingsGroups: WriteReviewSettingsGroup[];
}

export interface WriteReviewCapabilityRow {
  channelNumber: number;
  slotLabel: string;
  name: string;
  findings: ChannelValidationFinding[];
}

export interface WriteReviewCapabilitySummary {
  rows: WriteReviewCapabilityRow[];
  allFit: boolean;
  hasErrors: boolean;
  /** True when there is no memory map, so name and tone encode checks were skipped. */
  limitedChecks: boolean;
}

interface VisibleChannel {
  channelNumber: number;
  radioChannel: RadioChannel;
  settings?: RadioSettings;
}

interface ReviewField {
  id: string;
  label: string;
  value: string;
}

/**
 * Channel and settings differences between the image on the radio and the image about to be written.
 * `before` is the decoded radio image. Slots present only in `after` are added; slots missing from `after` are cleared.
 */
export function diffRadioPrograms(
  before: RadioProgram | undefined,
  after: RadioProgram,
  memoryMap?: RadioMemoryMap,
): WriteReviewDiff {
  const extras = memoryMap ? collectChannelMemoryMapUiFields(memoryMap) : [];
  const beforeChannels = visibleChannels(before);
  const afterChannels = visibleChannels(after);
  const numbers = [...new Set([...beforeChannels.keys(), ...afterChannels.keys()])].sort((left, right) => left - right);
  const channels: WriteReviewChannel[] = [];

  for (const channelNumber of numbers) {
    const previous = beforeChannels.get(channelNumber);
    const next = afterChannels.get(channelNumber);
    const change = diffChannel(channelNumber, previous, next, extras);

    if (change) {
      channels.push(change);
    }
  }

  return {
    channels,
    settingsGroups: diffSettings(before?.settings ?? {}, after.settings ?? {}, memoryMap),
  };
}

/**
 * Validation findings for every programmed channel in the image about to be written.
 */
export function writeReviewCapabilityFindings(
  program: RadioProgram,
  radio: ChannelValidationRadio,
  license?: ChannelValidationLicense,
): WriteReviewCapabilitySummary {
  const limitedChecks = !radio.memoryMap;
  const rows: WriteReviewCapabilityRow[] = [];

  for (const channel of program.channels) {
    const visible = asVisibleChannel(channel);

    if (!visible) {
      continue;
    }

    const findings = validateChannelForRadio(visible.radioChannel, radio, license);

    if (findings.length > 0) {
      rows.push({
        channelNumber: visible.channelNumber,
        slotLabel: memoryMapChannelDisplayLabel(radio.memoryMap, visible.channelNumber),
        name: visible.radioChannel.name?.trim() ?? '',
        findings,
      });
    }
  }

  rows.sort((left, right) => left.channelNumber - right.channelNumber);

  return {
    rows,
    allFit: rows.length === 0,
    hasErrors: rows.some((row) => row.findings.some((finding) => finding.level === 'error')),
    limitedChecks,
  };
}

export function summarizeWriteReview(diff: WriteReviewDiff): string {
  const added = diff.channels.filter((channel) => channel.kind === 'added').length;
  const cleared = diff.channels.filter((channel) => channel.kind === 'cleared').length;
  const changed = diff.channels.filter((channel) => channel.kind === 'changed').length;
  const settings = diff.settingsGroups.reduce((count, group) => count + group.fields.length, 0);
  const channelParts: string[] = [];

  if (changed > 0) {
    channelParts.push(`${changed} ${changed === 1 ? 'channel' : 'channels'} changed`);
  }

  if (added > 0) {
    channelParts.push(`${added} ${added === 1 ? 'channel' : 'channels'} added`);
  }

  if (cleared > 0) {
    channelParts.push(`${cleared} ${cleared === 1 ? 'channel' : 'channels'} cleared`);
  }

  const channelSentence = joinClauses(channelParts);
  const settingsSentence = settings > 0 ? `${settings} ${settings === 1 ? 'setting' : 'settings'} changed` : '';

  if (!channelSentence && !settingsSentence) {
    return 'No channel or setting changes.';
  }

  if (channelSentence && settingsSentence) {
    return `${channelSentence}. ${settingsSentence}.`;
  }

  return `${channelSentence || settingsSentence}.`;
}

function diffChannel(
  channelNumber: number,
  before: VisibleChannel | undefined,
  after: VisibleChannel | undefined,
  extras: RadioMemoryMapUiField[],
): WriteReviewChannel | undefined {
  if (!before && !after) {
    return undefined;
  }

  const kind: WriteReviewChannelKind = !before ? 'added' : !after ? 'cleared' : 'changed';
  const beforeFields = before ? channelFields(before, extras) : [];
  const afterFields = after ? channelFields(after, extras) : [];
  const fields = diffFields(beforeFields, afterFields, kind);

  if (fields.length === 0) {
    return undefined;
  }

  const named = kind === 'cleared' ? before : after;

  return {
    channelNumber,
    kind,
    name: named?.radioChannel.name?.trim() ?? '',
    fields,
  };
}

function channelFields(channel: VisibleChannel, extras: RadioMemoryMapUiField[]): ReviewField[] {
  const radioChannel = channel.radioChannel;
  const fields: ReviewField[] = [
    { id: 'name', label: 'Name', value: radioChannel.name?.trim() ?? '' },
    { id: 'frequency', label: 'Frequency', value: formatReviewFrequency(radioChannel.receiveFrequency) },
    { id: 'offset', label: 'Offset', value: formatOffset(radioChannel, channel.settings) },
    { id: 'receiveTone', label: 'Receive tone', value: formatReviewTone(radioChannel.receiveTone) },
    { id: 'transmitTone', label: 'Transmit tone', value: formatReviewTone(radioChannel.transmitTone) },
  ];

  for (const field of extras) {
    if (SUMMARIZED_CHANNEL_FIELD_IDS.has(field.fieldId)) {
      continue;
    }

    const raw = channel.settings ? getSettingAtPath(channel.settings, field.path) : undefined;
    fields.push({
      id: `channel.${field.path}`,
      label: field.ui.label,
      value: formatMemoryMapFieldValue(raw, field),
    });
  }

  return fields;
}

function diffFields(before: ReviewField[], after: ReviewField[], kind: WriteReviewChannelKind): WriteReviewFieldChange[] {
  const count = Math.max(before.length, after.length);
  const changes: WriteReviewFieldChange[] = [];

  for (let index = 0; index < count; index += 1) {
    const left = before[index];
    const right = after[index];
    const id = left?.id ?? right?.id ?? String(index);
    const beforeValue = left?.value ?? '';
    const afterValue = right?.value ?? '';

    if (kind === 'changed' && beforeValue === afterValue) {
      continue;
    }

    if (kind === 'added' && isBlankReviewValue(id, afterValue)) {
      continue;
    }

    if (kind === 'cleared' && isBlankReviewValue(id, beforeValue)) {
      continue;
    }

    changes.push({
      id,
      label: left?.label ?? right?.label ?? id,
      before: beforeValue || EMPTY_VALUE,
      after: afterValue || EMPTY_VALUE,
    });
  }

  return changes;
}

function fieldSectionName(field: RadioMemoryMapUiField): string | undefined {
  const section = (field.ui as RadioMemoryMapUiField['ui'] & { section?: unknown }).section;

  if (typeof section !== 'string') {
    return undefined;
  }

  const trimmed = section.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

/**
 * Section pages already use the section as the review heading.
 * A subgroup heading on that page is prefixed onto the setting label.
 * Legacy groups keep the field label alone.
 */
function reviewRecordLabel(field: RadioMemoryMapUiField, label: string): string {
  const record = fieldRecord(field);
  return record ? `${record.label} · ${label}` : label;
}

function reviewSubgroupPrefix(group: SettingsUiGroup, field: RadioMemoryMapUiField, label: string): string {
  if (!fieldSectionName(field)) {
    return label;
  }

  const subgroupId = fieldSubgroup(field);

  if (!subgroupId) {
    return label;
  }

  const subgroup = group.groups.find((entry) => entry.id === subgroupId);

  if (!subgroup) {
    return label;
  }

  return `${subgroup.label} · ${label}`;
}

function reviewSettingLabel(group: SettingsUiGroup, field: RadioMemoryMapUiField): string {
  const tableLabel = memoryTableReviewLabel(group.fields, field);

  if (tableLabel) {
    return reviewSubgroupPrefix(group, field, tableLabel);
  }

  return reviewSubgroupPrefix(group, field, reviewRecordLabel(field, recordFieldLabel(field)));
}

function reviewCompositeLabel(group: SettingsUiGroup, field: RadioMemoryMapUiField, composite: SettingsCoordinateComposite): string {
  return reviewSubgroupPrefix(group, field, reviewRecordLabel(field, composite.label));
}

function coordinatePartValue(
  settings: RadioSettings,
  members: readonly RadioMemoryMapUiField[],
  part: SettingsCoordinateComposite['part'],
): number {
  const field = members.find((entry) => fieldComposite(entry)?.part === part);
  const value = field ? getSettingAtPath(settings, field.path) : undefined;
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

function compositeHemispherePrefix(members: readonly RadioMemoryMapUiField[], settings: RadioSettings): string {
  const field = members.find((entry) => fieldComposite(entry)?.part === 'hemisphere');

  if (!field) {
    return '';
  }

  const value = getSettingAtPath(settings, field.path);
  const text = typeof value === 'string' ? value.trim() : '';

  return text.length > 0 ? `${text} ` : '';
}

function formatCompositeSettings(
  composite: SettingsCoordinateComposite,
  members: readonly RadioMemoryMapUiField[],
  settings: RadioSettings,
): string {
  return (
    compositeHemispherePrefix(members, settings) +
    formatCoordinate(
      coordinatePartValue(settings, members, 'degrees'),
      coordinatePartValue(settings, members, 'minutes'),
      coordinatePartValue(settings, members, 'fraction'),
      composite.fractionScale,
      composite.axis,
    )
  );
}

function diffSettings(
  before: RadioSettings,
  after: RadioSettings,
  memoryMap: RadioMemoryMap | undefined,
): WriteReviewSettingsGroup[] {
  if (!memoryMap) {
    return [];
  }

  const groups: WriteReviewSettingsGroup[] = [];

  for (const group of collectMemoryMapUiGroups(memoryMap)) {
    const compositeMembers = new Map<string, RadioMemoryMapUiField[]>();

    for (const field of group.fields) {
      const composite = fieldComposite(field);

      if (!composite) {
        continue;
      }

      const members = compositeMembers.get(composite.id);

      if (members) {
        members.push(field);
      } else {
        compositeMembers.set(composite.id, [field]);
      }
    }

    const emittedComposites = new Set<string>();
    const fields: WriteReviewFieldChange[] = [];

    for (const field of group.fields) {
      const composite = fieldComposite(field);

      if (composite) {
        if (emittedComposites.has(composite.id)) {
          continue;
        }

        emittedComposites.add(composite.id);
        const members = compositeMembers.get(composite.id) ?? [];
        const changed = members.some(
          (member) => !settingValuesEqual(getSettingAtPath(before, member.path), getSettingAtPath(after, member.path)),
        );

        if (!changed) {
          continue;
        }

        fields.push({
          id: `composite:${composite.id}`,
          label: reviewCompositeLabel(group, members[0] ?? field, composite),
          before: formatCompositeSettings(composite, members, before),
          after: formatCompositeSettings(composite, members, after),
        });
        continue;
      }

      const left = getSettingAtPath(before, field.path);
      const right = getSettingAtPath(after, field.path);

      if (settingValuesEqual(left, right)) {
        continue;
      }

      const beforeValue = formatSettingsReviewFieldValue(left, field);
      const afterValue = formatSettingsReviewFieldValue(right, field);
      fields.push({
        id: field.path,
        label: reviewSettingLabel(group, field),
        before: beforeValue || EMPTY_VALUE,
        after: afterValue || EMPTY_VALUE,
      });
    }

    if (fields.length > 0) {
      groups.push({ id: group.id, label: group.label, fields });
    }
  }

  return groups;
}

function visibleChannels(program: RadioProgram | undefined): Map<number, VisibleChannel> {
  const channels = new Map<number, VisibleChannel>();

  for (const channel of program?.channels ?? []) {
    const visible = asVisibleChannel(channel);

    if (visible) {
      channels.set(visible.channelNumber, visible);
    }
  }

  return channels;
}

function asVisibleChannel(channel: RadioProgrammedChannel): VisibleChannel | undefined {
  if (typeof channel.radioChannel === 'string') {
    return undefined;
  }

  return {
    channelNumber: channel.channelNumber,
    radioChannel: channel.radioChannel,
    settings: channel.settings,
  };
}

function formatReviewFrequency(frequencyHz: number | undefined): string {
  const text = formatFrequencyMHz(frequencyHz);
  return text ? `${text} MHz` : '';
}

function formatOffset(channel: RadioChannel, settings?: RadioSettings): string {
  const duplex = duplexFromFrequencies(channel.receiveFrequency, channel.transmitFrequency, settings);

  if (duplex === 'split') {
    const transmit = formatReviewFrequency(channel.transmitFrequency);
    return transmit ? `Split ${transmit}` : 'Split';
  }

  if (!duplex) {
    return 'Off';
  }

  const offsetHz = Math.abs(channel.transmitFrequency - channel.receiveFrequency);
  const offset = formatReviewFrequency(offsetHz);
  return offset ? `${duplex} ${offset}` : duplex;
}

function formatReviewTone(tone: RadioTone | undefined): string {
  return formatRadioToneDisplay(tone, 'review');
}

function isBlankReviewValue(id: string, value: string): boolean {
  if (!value) {
    return true;
  }

  if (id === 'offset' && value === 'Off') {
    return true;
  }

  if ((id === 'receiveTone' || id === 'transmitTone') && value === 'None') {
    return true;
  }

  return false;
}

function isBlankStoredInteger(value: RadioSettingValue | undefined): boolean {
  return value == null || isMemoryMapEmptySlotSentinel(value);
}

function settingValuesEqual(left: RadioSettingValue | undefined, right: RadioSettingValue | undefined): boolean {
  if (Object.is(left, right)) {
    return true;
  }

  if (left == null && right == null) {
    return true;
  }

  if (isBlankStoredInteger(left) && isBlankStoredInteger(right)) {
    return true;
  }

  if (typeof left === 'object' || typeof right === 'object') {
    return JSON.stringify(left ?? null) === JSON.stringify(right ?? null);
  }

  return false;
}

function joinClauses(parts: string[]): string {
  if (parts.length <= 1) {
    return parts[0] ?? '';
  }

  if (parts.length === 2) {
    return `${parts[0]} and ${parts[1]}`;
  }

  return `${parts.slice(0, -1).join(', ')}, and ${parts[parts.length - 1]}`;
}
