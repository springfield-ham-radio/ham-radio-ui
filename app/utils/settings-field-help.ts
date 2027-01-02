import type { RadioMemoryMapFieldUi } from '@springfield/ham-radio-api';
import type { RadioMemoryMapUiField } from '@springfield/ham-radio-utils';
import { settingsIntegerConstraintText } from '~/utils/settings-integer-display';

/** Front-panel menu item. Mirrors the memory-map `ui.menu` object. */
export interface SettingsFieldMenu {
  number: number;
  code?: string;
}

/** Text blocks rendered in a settings help tooltip. */
export interface SettingsFieldHelp {
  menuLabel?: string;
  description?: string;
  constraint?: string;
  ariaLabel: string;
}

const CHOICE_LIMIT = 8;

function fieldMenu(ui: RadioMemoryMapFieldUi): SettingsFieldMenu | undefined {
  const menu = ui.menu;

  if (!menu || typeof menu.number !== 'number' || !Number.isInteger(menu.number) || menu.number < 0) {
    return undefined;
  }

  const code = typeof menu.code === 'string' ? menu.code.trim() : '';

  return code ? { number: menu.number, code } : { number: menu.number };
}

function fieldConstraint(field: Pick<RadioMemoryMapUiField, 'value' | 'ui'>): string | undefined {
  const value = field.value;

  if (!value) {
    return undefined;
  }

  const integerRange = settingsIntegerConstraintText(field);

  if (integerRange) {
    return integerRange;
  }

  if (value.kind === 'enum' && value.values.length > 0 && value.values.length <= CHOICE_LIMIT) {
    const choices = value.values.map((entry) => (entry === '' ? 'None' : entry));
    return `Choices: ${choices.join(', ')}`;
  }

  if ((value.kind === 'ascii' || value.kind === 'dtmf') && value.length > 0) {
    return `Up to ${value.length} characters`;
  }

  return undefined;
}

/**
 * Front-panel menu index from `ui.menu.number`.
 *
 * `@springfield/ham-radio-api` types this as `RadioMemoryMapFieldMenu.number`, and
 * `collectMemoryMapUiFields` copies `ui` onto each settings field. A missing or
 * invalid menu stays undefined so the label is unchanged.
 */
export function settingsFieldMenuNumber(field: RadioMemoryMapUiField): number | undefined {
  return fieldMenu(field.ui)?.number;
}

/**
 * Settings label, optionally prefixed with the radio menu number (`500 My Callsign`).
 * Does not change section grouping. Fields without a menu number keep `ui.label`.
 */
export function settingsFieldLabel(field: RadioMemoryMapUiField, showMenuNumbers: boolean): string {
  if (!showMenuNumbers) {
    return field.ui.label;
  }

  const number = settingsFieldMenuNumber(field);

  if (number === undefined) {
    return field.ui.label;
  }

  return `${number} ${field.ui.label}`;
}

/**
 * Help shown for a settings field. Returns undefined when the field has no description and no menu reference.
 * Range and short choice lists are added only when there is already something to explain.
 */
export function settingsFieldHelp(
  field: RadioMemoryMapUiField,
  options?: { omitMenuLabel?: boolean },
): SettingsFieldHelp | undefined {
  const menu = fieldMenu(field.ui);
  const description = field.ui.description?.trim() || undefined;
  const menuLabel =
    menu && !options?.omitMenuLabel ? `Menu ${menu.number}${menu.code ? ` · ${menu.code}` : ''}` : undefined;

  if (!menuLabel && !description) {
    return undefined;
  }

  const constraint = fieldConstraint(field);
  const ariaLabel = [menuLabel, description, constraint]
    .filter((part): part is string => Boolean(part && part.length > 0))
    .map((part) => part.replace(/\.+$/, ''))
    .join('. ');

  return {
    menuLabel,
    description,
    constraint,
    ariaLabel,
  };
}
