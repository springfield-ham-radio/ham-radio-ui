<script setup lang="ts">
import type { RadioMemoryMap, RadioSettings, RadioSettingValue } from '@springfield/ham-radio-api';
import type { RadioMemoryMapUiField } from '@springfield/ham-radio-utils';
import { fieldHasStringChoices, settingsStringChoices, stringChoiceSelectItems } from '~/utils/settings-field-choices';
import { settingsFieldMenuNumber, type SettingsFieldHelp } from '~/utils/settings-field-help';
import {
  coordinateDegreeMax,
  partsFromCoordinate,
  type SettingsCoordinatePart,
} from '~/utils/settings-coordinate';
import {
  layoutCellPaths,
  type SettingsCoordinateCell,
  type SettingsLayoutCell,
  type SettingsRecordCell,
  type SettingsRecordTab,
} from '~/utils/settings-layout';
import { recordFieldLabel } from '~/utils/settings-record';
import {
  buildEmptyWhenStructRecord,
  fieldClearsEmptyWhenSlot,
  memoryMapStruct,
  setSettingArraySlot,
} from '~/utils/settings-empty-slot';
import { getSettingAtPath, setSettingAtPath } from '~/utils/settings-path';
import {
  settingsIntegerDisplayStep,
  settingsIntegerDisplayUnit,
  settingsIntegerDisplayMax,
  settingsIntegerDisplayMin,
  settingsIntegerFormatOptions,
  settingsIntegerModelUpdate,
  settingsIntegerModelValue,
  settingsIntegerUsesDisplayUnits,
} from '~/utils/settings-integer-display';
import { memoryTableFieldAt, type SettingsMemoryTableCell } from '~/utils/settings-memory-table';
import { menuLayoutRowKey, type SettingsMenuLayoutRow } from '~/utils/settings-menu-layout';
import { settingsSwitchCheckboxHelp, type SettingsSwitchGroup } from '~/utils/settings-switch-groups';

const props = defineProps<{
  cells: SettingsLayoutCell[];
  menuRows?: SettingsMenuLayoutRow[];
  settings: RadioSettings;
  memoryMap?: RadioMemoryMap;
  changedPaths: readonly string[];
  helpByPath: ReadonlyMap<string, SettingsFieldHelp>;
}>();

const emit = defineEmits<{
  'update:settings': [settings: RadioSettings];
}>();

const EMPTY_SELECT_VALUE = '__empty__';

const { settingsFieldsGridStyle, showMenuNumbers } = useAppearanceSettings();
const menuGridStyle = computed(() => ({
  ...settingsFieldsGridStyle.value,
  '--settings-columns': '1',
}));
const changedPathSet = computed(() => new Set(props.changedPaths));
const selectedRecordTab = ref<Record<string, number>>({});
const coordinateDraft = ref<Record<string, { degrees: number | null; minutes: number | null }>>({});
const coordinateError = ref<Record<string, string | undefined>>({});

function fieldChanged(path: string): boolean {
  return changedPathSet.value.has(path);
}

function changedControlBindings(path: string): { color: 'warning'; highlight: true } | undefined {
  if (!fieldChanged(path)) {
    return undefined;
  }

  return { color: 'warning', highlight: true };
}

function changedCoordinateBindings(cell: SettingsCoordinateCell): { color: 'warning'; highlight: true } | undefined {
  if (!cell.parts.some((part) => fieldChanged(part.field.path))) {
    return undefined;
  }

  return { color: 'warning', highlight: true };
}

function fieldValue(field: RadioMemoryMapUiField): RadioSettingValue | undefined {
  return getSettingAtPath(props.settings, field.path);
}

function updateSettings(next: RadioSettings): void {
  emit('update:settings', next);
}

function updateField(field: RadioMemoryMapUiField, value: RadioSettingValue): void {
  if (Object.is(fieldValue(field), value)) {
    return;
  }

  updateSettings(setSettingAtPath(props.settings, field.path, value));
}

function selectValue(field: RadioMemoryMapUiField): string {
  const value = fieldValue(field);

  if (value === undefined || value === null || value === '') {
    return EMPTY_SELECT_VALUE;
  }

  return String(value);
}

function enumSelectItems(field: RadioMemoryMapUiField): { label: string; value: string }[] {
  if (field.value?.kind !== 'enum') {
    return [];
  }

  const items: { label: string; value: string }[] = [];
  const seen = new Set<string>();

  for (const entry of field.value.values) {
    const value = entry === '' ? EMPTY_SELECT_VALUE : entry;

    if (seen.has(value)) {
      continue;
    }

    seen.add(value);
    items.push({
      label: entry === '' ? 'None' : entry,
      value,
    });
  }

  return items;
}

function selectItems(field: RadioMemoryMapUiField): { label: string; value: string }[] {
  const choices = settingsStringChoices(field.value);

  if (choices) {
    return stringChoiceSelectItems(choices, fieldValue(field), EMPTY_SELECT_VALUE);
  }

  return enumSelectItems(field);
}

function showsSelect(field: RadioMemoryMapUiField): boolean {
  return field.ui.widget === 'select' || fieldHasStringChoices(field);
}

function updateSelect(field: RadioMemoryMapUiField, value: unknown): void {
  const next = value === EMPTY_SELECT_VALUE || value === undefined || value === null ? '' : String(value);
  updateField(field, next);
}

function numberValue(field: RadioMemoryMapUiField): number {
  const value = fieldValue(field);
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

function integerModelValue(field: RadioMemoryMapUiField): number | null {
  return settingsIntegerModelValue(field, fieldValue(field));
}

function integerInputMin(field: RadioMemoryMapUiField): number | undefined {
  if (settingsIntegerUsesDisplayUnits(field)) {
    return settingsIntegerDisplayMin(field);
  }

  return field.value?.kind === 'integer' ? field.value.min : undefined;
}

function integerInputMax(field: RadioMemoryMapUiField): number | undefined {
  if (settingsIntegerUsesDisplayUnits(field)) {
    return settingsIntegerDisplayMax(field);
  }

  return field.value?.kind === 'integer' ? field.value.max : undefined;
}

function integerInputStep(field: RadioMemoryMapUiField): number | undefined {
  return settingsIntegerDisplayStep(field);
}

function integerUsesDisplayScale(field: RadioMemoryMapUiField): boolean {
  return settingsIntegerUsesDisplayUnits(field);
}

function slotObject(
  settings: RadioSettings,
  structId: string,
  index: number,
): Record<string, RadioSettingValue> | undefined {
  const slot = getSettingAtPath(settings as Record<string, RadioSettingValue>, `${structId}.${index}`);

  if (slot && typeof slot === 'object' && !Array.isArray(slot)) {
    return slot as Record<string, RadioSettingValue>;
  }

  return undefined;
}

function normalizeUsedOnFrequencyWrite(
  prior: RadioSettings,
  updated: RadioSettings,
  field: RadioMemoryMapUiField,
): RadioSettings {
  const index = field.arrayIndex;

  if (index === undefined) {
    return updated;
  }

  const slot = slotObject(prior, field.structId, index);

  if (!slot || slot.used !== 0xff) {
    return updated;
  }

  return setSettingAtPath(updated as Record<string, RadioSettingValue>, `${field.structId}.${index}.used`, 0) as RadioSettings;
}

function updateNumber(field: RadioMemoryMapUiField, value: number | null | undefined): void {
  const clearsSlot = props.memoryMap ? fieldClearsEmptyWhenSlot(props.memoryMap, field) : false;

  if (clearsSlot && (value === null || value === undefined)) {
    const struct = memoryMapStruct(props.memoryMap!, field.structId);

    if (!struct || field.arrayIndex === undefined) {
      return;
    }

    updateSettings(setSettingArraySlot(props.settings, field.structId, field.arrayIndex, buildEmptyWhenStructRecord(struct)));
    return;
  }

  const next = settingsIntegerModelUpdate(field, value);

  if (next === undefined) {
    return;
  }

  let settings = setSettingAtPath(props.settings, field.path, next) as RadioSettings;

  if (clearsSlot) {
    settings = normalizeUsedOnFrequencyWrite(props.settings, settings, field);
  }

  updateSettings(settings);
}

function textValue(field: RadioMemoryMapUiField): string {
  const value = fieldValue(field);

  if (typeof value === 'string') {
    return value;
  }

  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }

  return '';
}

function isWritable(field: RadioMemoryMapUiField): boolean {
  return field.ui.writable !== false;
}

function visibleMenuNumber(field: RadioMemoryMapUiField): number | undefined {
  if (!showMenuNumbers.value) {
    return undefined;
  }

  return settingsFieldMenuNumber(field);
}

function menuItemNumber(number: number | undefined): number | undefined {
  return number;
}

function menuRowLabel(row: SettingsMenuLayoutRow): string {
  return row.label.length > 0 ? row.label : ' ';
}

function visibleCoordinateMenu(cell: SettingsCoordinateCell): number | undefined {
  if (!showMenuNumbers.value) {
    return undefined;
  }

  return cell.menuNumber;
}

function fieldFormUi(field: RadioMemoryMapUiField) {
  const isSwitch = field.ui.widget === 'switch';
  const hasHelp = props.helpByPath.has(field.path);

  if (!isSwitch && !hasHelp) {
    return undefined;
  }

  return {
    ...(isSwitch
      ? {
          root: 'flex items-center justify-between gap-3',
          wrapper: 'min-w-0 flex-1',
          container: 'mt-0 shrink-0',
        }
      : {}),
    ...(hasHelp ? { labelWrapper: 'justify-start' } : {}),
  };
}

function switchGroupFormUi(group: SettingsSwitchGroup) {
  if (!group.help) {
    return undefined;
  }

  return { labelWrapper: 'justify-start' };
}

function groupChanged(group: SettingsSwitchGroup): boolean {
  return group.fields.some((field) => fieldChanged(field.path));
}

function checkboxHelp(field: RadioMemoryMapUiField, group: SettingsSwitchGroup) {
  return settingsSwitchCheckboxHelp(field, group);
}

function activeRecordTab(cell: SettingsRecordCell): SettingsRecordTab | undefined {
  const selected = selectedRecordTab.value[cell.key];
  return cell.tabs.find((tab) => tab.index === selected) ?? cell.tabs[0];
}

function selectRecordTab(cell: SettingsRecordCell, index: number): void {
  selectedRecordTab.value = { ...selectedRecordTab.value, [cell.key]: index };
}

function tabChanged(tab: SettingsRecordTab): boolean {
  return tab.cells.some((cell) => layoutCellPaths(cell).some((path) => fieldChanged(path)));
}

function memoryTableChanged(cell: SettingsMemoryTableCell): boolean {
  return cell.columns.some((column) =>
    [...column.fieldsByIndex.values()].some((field) => fieldChanged(field.path)),
  );
}

function memoryTableColumnHelp(column: SettingsMemoryTableCell['columns'][number]): SettingsFieldHelp | undefined {
  const sample = column.fieldsByIndex.values().next().value;

  if (!sample) {
    return undefined;
  }

  return props.helpByPath.get(sample.path);
}

function coordinatePartValue(cell: SettingsCoordinateCell, part: SettingsCoordinatePart): number {
  const match = cell.parts.find((entry) => entry.part === part);
  return match ? numberValue(match.field) : 0;
}

function storedCoordinateMinutes(cell: SettingsCoordinateCell): number {
  const scale = cell.fractionScale > 0 ? cell.fractionScale : 1;
  return coordinatePartValue(cell, 'minutes') + coordinatePartValue(cell, 'fraction') / scale;
}

function coordinateDegrees(cell: SettingsCoordinateCell): number | null {
  return coordinateDraft.value[cell.key]?.degrees ?? coordinatePartValue(cell, 'degrees');
}

function coordinateMinutes(cell: SettingsCoordinateCell): number | null {
  return coordinateDraft.value[cell.key]?.minutes ?? storedCoordinateMinutes(cell);
}

function editCoordinate(cell: SettingsCoordinateCell, side: 'degrees' | 'minutes', value: number | null | undefined): void {
  const nextValue = typeof value === 'number' && Number.isFinite(value) ? value : null;
  const draft = {
    degrees: side === 'degrees' ? nextValue : coordinateDegrees(cell),
    minutes: side === 'minutes' ? nextValue : coordinateMinutes(cell),
  };
  const parsed = partsFromCoordinate(draft.degrees, draft.minutes, cell.axis, cell.fractionScale);

  if ('error' in parsed) {
    coordinateDraft.value = { ...coordinateDraft.value, [cell.key]: draft };
    coordinateError.value = { ...coordinateError.value, [cell.key]: parsed.error };
    return;
  }

  const drafts = { ...coordinateDraft.value };
  const errors = { ...coordinateError.value };
  delete drafts[cell.key];
  delete errors[cell.key];
  coordinateDraft.value = drafts;
  coordinateError.value = errors;

  let next = props.settings;

  for (const part of cell.parts) {
    if (part.part === 'hemisphere') {
      continue;
    }

    const stored = part.part === 'degrees' ? parsed.degrees : part.part === 'minutes' ? parsed.minutes : parsed.fraction;
    const current = getSettingAtPath(next, part.field.path);

    if (Object.is(current, stored)) {
      continue;
    }

    next = setSettingAtPath(next, part.field.path, stored);
  }

  if (next !== props.settings) {
    updateSettings(next);
  }
}

function coordinateHemispherePart(cell: SettingsCoordinateCell): SettingsCoordinateCell['parts'][number] | undefined {
  return cell.parts.find((entry) => entry.part === 'hemisphere');
}

function coordinateWritable(cell: SettingsCoordinateCell): boolean {
  return cell.parts
    .filter((part) => part.part !== 'hemisphere')
    .every((part) => isWritable(part.field));
}

function coordinateHemisphereWritable(cell: SettingsCoordinateCell): boolean {
  const hemisphere = coordinateHemispherePart(cell);
  return hemisphere ? isWritable(hemisphere.field) : false;
}

function coordinateHelp(cell: SettingsCoordinateCell): SettingsFieldHelp | undefined {
  for (const part of cell.parts) {
    const help = props.helpByPath.get(part.field.path);

    if (help) {
      return help;
    }
  }

  return undefined;
}

</script>

<template>
  <div v-if="menuRows" class="settings-fields-grid settings-menu-grid" :style="menuGridStyle">
    <template v-for="(row, rowIndex) in menuRows" :key="menuLayoutRowKey(row, rowIndex)">
      <div
        v-if="row.placeholder"
        class="settings-menu-row flex min-w-0 flex-wrap items-baseline gap-x-1.5 gap-y-0.5 text-sm text-muted"
      >
        <span class="shrink-0 font-mono text-xs tabular-nums">{{ row.number }}</span>
        <span>{{ row.label }}</span>
        <span v-if="row.placeholder === 'notDecoded'" class="text-xs">Not decoded yet</span>
      </div>

      <UFormField
        v-else-if="row.field"
        class="settings-menu-row min-w-0"
        :label="recordFieldLabel(row.field)"
        :ui="fieldFormUi(row.field)"
      >
        <template v-if="fieldChanged(row.field.path) || menuItemNumber(row.number) !== undefined" #label>
          <span class="inline-flex min-w-0 items-center gap-1.5">
            <span
              v-if="menuItemNumber(row.number) !== undefined"
              class="shrink-0 font-mono text-xs tabular-nums text-muted"
            >{{ row.number }}</span>
            <span>{{ recordFieldLabel(row.field) }}</span>
            <UTooltip v-if="fieldChanged(row.field.path)" text="Changed">
              <UBadge color="warning" variant="subtle" size="xs" class="size-1.5 rounded-full p-0" aria-label="Changed" />
            </UTooltip>
          </span>
        </template>
        <template v-if="helpByPath.get(row.field.path)" #hint>
          <HelpTooltip
            :text="helpByPath.get(row.field.path)?.description"
            :constraint="helpByPath.get(row.field.path)?.constraint"
          />
        </template>

        <span
          v-if="row.field.ui.widget === 'integer' || row.field.ui.widget === 'number'"
          class="settings-menu-control"
          :class="settingsIntegerDisplayUnit(row.field) ? 'flex w-full items-center gap-2' : 'contents'"
        >
          <UInputNumber
            v-bind="changedControlBindings(row.field.path)"
            :model-value="integerUsesDisplayScale(row.field) ? integerModelValue(row.field) : numberValue(row.field)"
            :min="integerInputMin(row.field)"
            :max="integerInputMax(row.field)"
            :step="integerInputStep(row.field)"
            :step-snapping="integerUsesDisplayScale(row.field) ? false : undefined"
            :format-options="settingsIntegerFormatOptions(row.field)"
            :disabled="!isWritable(row.field)"
            :class="settingsIntegerDisplayUnit(row.field) ? 'min-w-0 flex-1' : 'w-full'"
            @update:model-value="updateNumber(row.field, $event)"
          />
          <span v-if="settingsIntegerDisplayUnit(row.field)" class="shrink-0 text-sm text-muted">{{
            settingsIntegerDisplayUnit(row.field)
          }}</span>
        </span>

        <USelect
          v-else-if="showsSelect(row.field)"
          v-bind="changedControlBindings(row.field.path)"
          :model-value="selectValue(row.field)"
          :items="selectItems(row.field)"
          :disabled="!isWritable(row.field)"
          class="settings-menu-control w-full"
          @update:model-value="updateSelect(row.field, $event)"
        />

        <USwitch
          v-else-if="row.field.ui.widget === 'switch'"
          v-bind="changedControlBindings(row.field.path)"
          :model-value="Boolean(fieldValue(row.field))"
          :disabled="!isWritable(row.field)"
          class="settings-menu-control"
          @update:model-value="updateField(row.field, Boolean($event))"
        />

        <UInput
          v-else
          v-bind="changedControlBindings(row.field.path)"
          :model-value="textValue(row.field)"
          :disabled="!isWritable(row.field)"
          class="settings-menu-control w-full"
          @update:model-value="updateField(row.field, String($event ?? ''))"
        />
      </UFormField>

      <UFormField
        v-else
        class="settings-menu-row min-w-0"
        :label="menuRowLabel(row)"
        :ui="{ labelWrapper: 'justify-start' }"
      >
        <template #label>
          <span class="inline-flex min-w-0 items-center gap-1.5 text-sm text-default">
            <span
              v-if="row.number !== undefined"
              class="shrink-0 font-mono text-xs tabular-nums text-muted"
            >{{ row.number }}</span>
            <span v-if="row.label.length > 0">{{ row.label }}</span>
          </span>
        </template>
      </UFormField>

      <UFormField
        v-for="child in row.children"
        :key="child.path"
        class="settings-menu-row settings-menu-child min-w-0 ps-6"
        :label="recordFieldLabel(child)"
        :ui="fieldFormUi(child)"
      >
          <template v-if="fieldChanged(child.path)" #label>
            <span class="inline-flex min-w-0 items-center gap-1.5">
              <span>{{ recordFieldLabel(child) }}</span>
              <UTooltip v-if="fieldChanged(child.path)" text="Changed">
                <UBadge color="warning" variant="subtle" size="xs" class="size-1.5 rounded-full p-0" aria-label="Changed" />
              </UTooltip>
            </span>
          </template>
          <template v-if="helpByPath.get(child.path)" #hint>
            <HelpTooltip
              :text="helpByPath.get(child.path)?.description"
              :constraint="helpByPath.get(child.path)?.constraint"
            />
          </template>

          <span
            v-if="child.ui.widget === 'integer' || child.ui.widget === 'number'"
            class="settings-menu-control"
            :class="settingsIntegerDisplayUnit(child) ? 'flex w-full items-center gap-2' : 'contents'"
          >
            <UInputNumber
              v-bind="changedControlBindings(child.path)"
              :model-value="integerUsesDisplayScale(child) ? integerModelValue(child) : numberValue(child)"
              :min="integerInputMin(child)"
              :max="integerInputMax(child)"
              :step="integerInputStep(child)"
              :step-snapping="integerUsesDisplayScale(child) ? false : undefined"
              :format-options="settingsIntegerFormatOptions(child)"
              :disabled="!isWritable(child)"
              :class="settingsIntegerDisplayUnit(child) ? 'min-w-0 flex-1' : 'w-full'"
              @update:model-value="updateNumber(child, $event)"
            />
            <span v-if="settingsIntegerDisplayUnit(child)" class="shrink-0 text-sm text-muted">{{
              settingsIntegerDisplayUnit(child)
            }}</span>
          </span>

          <USelect
            v-else-if="showsSelect(child)"
            v-bind="changedControlBindings(child.path)"
            :model-value="selectValue(child)"
            :items="selectItems(child)"
            :disabled="!isWritable(child)"
            class="settings-menu-control w-full"
            @update:model-value="updateSelect(child, $event)"
          />

          <USwitch
            v-else-if="child.ui.widget === 'switch'"
            v-bind="changedControlBindings(child.path)"
            :model-value="Boolean(fieldValue(child))"
            :disabled="!isWritable(child)"
            class="settings-menu-control"
            @update:model-value="updateField(child, Boolean($event))"
          />

          <UInput
            v-else
            v-bind="changedControlBindings(child.path)"
            :model-value="textValue(child)"
            :disabled="!isWritable(child)"
            class="settings-menu-control w-full"
          @update:model-value="updateField(child, String($event ?? ''))"
        />
      </UFormField>
    </template>
  </div>

  <div v-else class="settings-fields-grid" :style="settingsFieldsGridStyle">
    <template v-for="cell in cells" :key="cell.key">
      <UFormField v-if="cell.kind === 'field'" :label="recordFieldLabel(cell.field)" :ui="fieldFormUi(cell.field)">
        <template v-if="fieldChanged(cell.field.path) || visibleMenuNumber(cell.field) !== undefined" #label>
          <span class="inline-flex min-w-0 items-center gap-1.5">
            <span
              v-if="visibleMenuNumber(cell.field) !== undefined"
              class="shrink-0 font-mono text-xs tabular-nums text-muted"
            >{{ visibleMenuNumber(cell.field) }}</span>
            <span>{{ recordFieldLabel(cell.field) }}</span>
            <UTooltip v-if="fieldChanged(cell.field.path)" text="Changed">
              <UBadge color="warning" variant="subtle" size="xs" class="size-1.5 rounded-full p-0" aria-label="Changed" />
            </UTooltip>
          </span>
        </template>
        <template v-if="helpByPath.get(cell.field.path)" #hint>
          <HelpTooltip
            :menu="helpByPath.get(cell.field.path)?.menuLabel"
            :text="helpByPath.get(cell.field.path)?.description"
            :constraint="helpByPath.get(cell.field.path)?.constraint"
          />
        </template>

        <span
          v-if="cell.field.ui.widget === 'integer' || cell.field.ui.widget === 'number'"
          :class="settingsIntegerDisplayUnit(cell.field) ? 'flex w-full items-center gap-2' : 'contents'"
        >
          <UInputNumber
            v-bind="changedControlBindings(cell.field.path)"
            :model-value="integerUsesDisplayScale(cell.field) ? integerModelValue(cell.field) : numberValue(cell.field)"
            :min="integerInputMin(cell.field)"
            :max="integerInputMax(cell.field)"
            :step="integerInputStep(cell.field)"
            :step-snapping="integerUsesDisplayScale(cell.field) ? false : undefined"
            :format-options="settingsIntegerFormatOptions(cell.field)"
            :disabled="!isWritable(cell.field)"
            :class="settingsIntegerDisplayUnit(cell.field) ? 'min-w-0 flex-1' : 'w-full'"
            @update:model-value="updateNumber(cell.field, $event)"
          />
          <span
            v-if="settingsIntegerDisplayUnit(cell.field)"
            class="shrink-0 text-sm text-muted"
          >{{ settingsIntegerDisplayUnit(cell.field) }}</span>
        </span>

        <USelect
          v-else-if="showsSelect(cell.field)"
          v-bind="changedControlBindings(cell.field.path)"
          :model-value="selectValue(cell.field)"
          :items="selectItems(cell.field)"
          :disabled="!isWritable(cell.field)"
          class="w-full"
          @update:model-value="updateSelect(cell.field, $event)"
        />

        <USwitch
          v-else-if="cell.field.ui.widget === 'switch'"
          v-bind="changedControlBindings(cell.field.path)"
          :model-value="Boolean(fieldValue(cell.field))"
          :disabled="!isWritable(cell.field)"
          @update:model-value="updateField(cell.field, Boolean($event))"
        />

        <UInput
          v-else
          v-bind="changedControlBindings(cell.field.path)"
          :model-value="textValue(cell.field)"
          :disabled="!isWritable(cell.field)"
          class="w-full"
          @update:model-value="updateField(cell.field, String($event ?? ''))"
        />
      </UFormField>

      <UFormField v-else-if="cell.kind === 'switches'" class="min-w-0" :label="cell.group.label" :ui="switchGroupFormUi(cell.group)">
        <template #label>
          <span class="inline-flex min-w-0 items-center gap-1.5">
            <span class="shrink-0 font-mono text-xs tabular-nums text-muted">{{ cell.group.menuNumber }}</span>
            <span v-if="cell.group.code">{{ cell.group.code }}</span>
            <UTooltip v-if="groupChanged(cell.group)" text="Changed">
              <UBadge color="warning" variant="subtle" size="xs" class="size-1.5 rounded-full p-0" aria-label="Changed" />
            </UTooltip>
          </span>
        </template>
        <template v-if="cell.group.help" #hint>
          <HelpTooltip
            :menu="cell.group.help.menuLabel"
            :text="cell.group.help.description"
            :constraint="cell.group.help.constraint"
          />
        </template>

        <div class="flex flex-col gap-2">
          <div v-for="field in cell.group.fields" :key="field.path" class="flex items-center justify-between gap-3">
            <span class="inline-flex min-w-0 items-center gap-1.5 text-sm text-default">
              <span>{{ recordFieldLabel(field) }}</span>
              <HelpTooltip
                v-if="checkboxHelp(field, cell.group)"
                :menu="checkboxHelp(field, cell.group)?.menuLabel"
                :text="checkboxHelp(field, cell.group)?.description"
                :constraint="checkboxHelp(field, cell.group)?.constraint"
              />
              <UTooltip v-if="fieldChanged(field.path)" text="Changed">
                <UBadge color="warning" variant="subtle" size="xs" class="size-1.5 rounded-full p-0" aria-label="Changed" />
              </UTooltip>
            </span>
            <USwitch
              v-bind="changedControlBindings(field.path)"
              :model-value="Boolean(fieldValue(field))"
              :disabled="!isWritable(field)"
              :aria-label="recordFieldLabel(field)"
              class="shrink-0"
              @update:model-value="updateField(field, Boolean($event))"
            />
          </div>
        </div>
      </UFormField>

      <UFormField
        v-else-if="cell.kind === 'coordinate'"
        :label="cell.label"
        :error="coordinateError[cell.key]"
        :ui="coordinateHelp(cell) ? { labelWrapper: 'justify-start' } : undefined"
      >
        <template v-if="changedCoordinateBindings(cell) || visibleCoordinateMenu(cell) !== undefined" #label>
          <span class="inline-flex min-w-0 items-center gap-1.5">
            <span
              v-if="visibleCoordinateMenu(cell) !== undefined"
              class="shrink-0 font-mono text-xs tabular-nums text-muted"
            >{{ visibleCoordinateMenu(cell) }}</span>
            <span>{{ cell.label }}</span>
            <UTooltip v-if="changedCoordinateBindings(cell)" text="Changed">
              <UBadge color="warning" variant="subtle" size="xs" class="size-1.5 rounded-full p-0" aria-label="Changed" />
            </UTooltip>
          </span>
        </template>
        <template v-if="coordinateHelp(cell)" #hint>
          <HelpTooltip
            :menu="coordinateHelp(cell)?.menuLabel"
            :text="coordinateHelp(cell)?.description"
            :constraint="coordinateHelp(cell)?.constraint"
          />
        </template>
        <div class="flex flex-wrap items-center gap-x-1.5 gap-y-1">
          <USelect
            v-if="coordinateHemispherePart(cell)"
            v-bind="changedControlBindings(coordinateHemispherePart(cell)!.field.path)"
            :model-value="selectValue(coordinateHemispherePart(cell)!.field)"
            :items="selectItems(coordinateHemispherePart(cell)!.field)"
            :disabled="!coordinateHemisphereWritable(cell)"
            class="w-16 shrink-0"
            :aria-label="cell.axis === 'lat' ? 'North or south' : 'East or west'"
            @update:model-value="updateSelect(coordinateHemispherePart(cell)!.field, $event)"
          />
          <UInputNumber
            v-bind="changedCoordinateBindings(cell)"
            :model-value="coordinateDegrees(cell)"
            :min="0"
            :max="coordinateDegreeMax(cell.axis)"
            :step="1"
            :step-snapping="false"
            :allow-invalid="true"
            :format-options="{ maximumFractionDigits: 0, useGrouping: false }"
            :increment="false"
            :decrement="false"
            disable-wheel-change
            :disabled="!coordinateWritable(cell)"
            class="w-20"
            :aria-label="`${cell.label} degrees`"
            @update:model-value="editCoordinate(cell, 'degrees', $event)"
          />
          <span class="text-base leading-none text-default" aria-hidden="true">°</span>
          <UInputNumber
            v-bind="changedCoordinateBindings(cell)"
            :model-value="coordinateMinutes(cell)"
            :min="0"
            :max="59.99"
            :step="0.01"
            :step-snapping="false"
            :allow-invalid="true"
            :format-options="{ minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: false }"
            :increment="false"
            :decrement="false"
            disable-wheel-change
            :disabled="!coordinateWritable(cell)"
            class="w-24"
            :aria-label="`${cell.label} minutes`"
            @update:model-value="editCoordinate(cell, 'minutes', $event)"
          />
          <span class="text-base leading-none text-default" aria-hidden="true">′</span>
        </div>
      </UFormField>

      <div v-else-if="cell.kind === 'memoryTable'" class="col-span-full">
        <UFormField class="min-w-0" :label="cell.label" :ui="cell.help ? { labelWrapper: 'justify-start' } : undefined">
          <template #label>
            <span class="inline-flex min-w-0 items-center gap-1.5">
              <span class="shrink-0 font-mono text-xs tabular-nums text-muted">{{ cell.menuNumber }}</span>
              <span v-if="cell.code">{{ cell.code }}</span>
              <UTooltip v-if="memoryTableChanged(cell)" text="Changed">
                <UBadge color="warning" variant="subtle" size="xs" class="size-1.5 rounded-full p-0" aria-label="Changed" />
              </UTooltip>
            </span>
          </template>
          <template v-if="cell.help" #hint>
            <HelpTooltip
              :menu="cell.help.menuLabel"
              :text="cell.help.description"
              :constraint="cell.help.constraint"
            />
          </template>

          <table class="settings-memory-table w-full text-sm">
            <thead>
              <tr class="text-left text-muted">
                <th scope="col" class="w-16 px-2 py-1 font-medium">Ch</th>
                <th
                  v-for="column in cell.columns"
                  :key="column.key"
                  scope="col"
                  class="min-w-0 px-2 py-1 font-medium"
                >
                  <span class="inline-flex items-center gap-1">
                    <span>{{ column.header }}</span>
                    <HelpTooltip
                      v-if="memoryTableColumnHelp(column)"
                      :menu="memoryTableColumnHelp(column)?.menuLabel"
                      :text="memoryTableColumnHelp(column)?.description"
                      :constraint="memoryTableColumnHelp(column)?.constraint"
                    />
                  </span>
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="channelIndex in cell.channelIndices"
                :key="`${cell.key}-ch-${channelIndex}`"
                class="border-t border-default"
              >
                <th scope="row" class="whitespace-nowrap px-2 py-1 font-mono text-xs tabular-nums text-muted">
                  Ch {{ channelIndex }}
                </th>
                <td v-for="column in cell.columns" :key="`${cell.key}-${channelIndex}-${column.key}`" class="px-2 py-1">
                  <UInput
                    v-if="memoryTableFieldAt(cell, channelIndex, column)"
                    v-bind="changedControlBindings(memoryTableFieldAt(cell, channelIndex, column)!.path)"
                    :model-value="textValue(memoryTableFieldAt(cell, channelIndex, column)!)"
                    :disabled="!isWritable(memoryTableFieldAt(cell, channelIndex, column)!)"
                    class="w-full"
                    :aria-label="`${cell.label} Ch ${channelIndex} ${column.header}`"
                    @update:model-value="updateField(memoryTableFieldAt(cell, channelIndex, column)!, String($event ?? ''))"
                  />
                </td>
              </tr>
            </tbody>
          </table>
        </UFormField>
      </div>

      <div v-else-if="cell.kind === 'coordinatePair'" class="col-span-full">
        <SettingsFieldGrid
          :style="{ ...settingsFieldsGridStyle, '--settings-columns': '1' }"
          :cells="[cell.latitude, cell.longitude]"
          :settings="settings"
          :memory-map="memoryMap"
          :changed-paths="changedPaths"
          :help-by-path="helpByPath"
          @update:settings="updateSettings"
        />
      </div>

      <div v-else class="col-span-full space-y-3">
        <div class="flex flex-wrap gap-1 border-b border-default" role="tablist" :aria-label="cell.tabs[0]?.label ?? 'Records'">
          <button
            v-for="tab in cell.tabs"
            :key="tab.index"
            type="button"
            role="tab"
            class="inline-flex items-center gap-1.5 border-b-2 px-3 py-1.5 text-sm font-medium"
            :class="
              activeRecordTab(cell)?.index === tab.index
                ? 'border-primary text-primary'
                : 'border-transparent text-muted hover:text-highlighted'
            "
            :aria-selected="activeRecordTab(cell)?.index === tab.index"
            @click="selectRecordTab(cell, tab.index)"
          >
            <span>{{ tab.label }}</span>
            <UTooltip v-if="tabChanged(tab)" text="Changed">
              <UBadge color="warning" variant="subtle" size="xs" class="size-1.5 rounded-full p-0" aria-label="Changed" />
            </UTooltip>
          </button>
        </div>
        <SettingsFieldGrid
          v-if="activeRecordTab(cell)"
          :cells="activeRecordTab(cell)?.cells ?? []"
          :settings="settings"
          :memory-map="memoryMap"
          :changed-paths="changedPaths"
          :help-by-path="helpByPath"
          @update:settings="updateSettings"
        />
      </div>
    </template>
  </div>
</template>
