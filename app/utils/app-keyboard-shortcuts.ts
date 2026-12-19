import type { AppSectionId } from '~/utils/app-sections';

/** Section id for each digit accelerator (⌘/Ctrl+1 … 8). */
export const SECTION_SHORTCUT_INDEX: readonly (AppSectionId | undefined)[] = [
  'radio',
  'channels',
  'log',
  'map',
  'propagation',
  'wavebench',
  'reference',
  'driver',
];

export function sectionIdForDigit(digit: number): AppSectionId | undefined {
  if (!Number.isInteger(digit) || digit < 1 || digit > SECTION_SHORTCUT_INDEX.length) {
    return undefined;
  }

  return SECTION_SHORTCUT_INDEX[digit - 1];
}

export function shortcutDigitKey(index: number, mac: boolean): string {
  const prefix = mac ? 'meta_' : 'ctrl_';
  return `${prefix}${index}`;
}

export function shortcutKeysForSections(mac: boolean): Record<string, AppSectionId> {
  const keys: Record<string, AppSectionId> = {};

  SECTION_SHORTCUT_INDEX.forEach((sectionId, index) => {
    if (sectionId) {
      keys[shortcutDigitKey(index + 1, mac)] = sectionId;
    }
  });

  return keys;
}

export function isEditableShortcutTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }

  const tag = target.tagName;

  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
    return true;
  }

  if (target.isContentEditable) {
    return true;
  }

  return Boolean(target.closest('[contenteditable="true"]'));
}

/** ⌘K and ⌘\ still fire while typing in fields. */
export function shouldIgnoreFieldShortcuts(event: KeyboardEvent): boolean {
  if (event.metaKey && (event.key === 'k' || event.key === 'K')) {
    return false;
  }

  if (event.metaKey && event.key === '\\') {
    return false;
  }

  if (event.ctrlKey && (event.key === 'k' || event.key === 'K')) {
    return false;
  }

  if (event.ctrlKey && event.key === '\\') {
    return false;
  }

  return isEditableShortcutTarget(event.target);
}