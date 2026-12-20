import type { AppSectionId } from '~/utils/app-sections';

/** Fixed section id for each sidebar digit accelerator (⌘/Ctrl+1 … 9). */
export const SECTION_SHORTCUT_INDEX: readonly (AppSectionId | undefined)[] = [
  'radio',
  'channels',
  'log',
  'map',
  'propagation',
  'wavebench',
  'reference',
  'driver',
  'sniffer',
];

export interface DeveloperSectionShortcutOptions {
  driverDevelopment: boolean;
  snifferTab: boolean;
}

export function sectionIdForDigit(digit: number): AppSectionId | undefined {
  if (!Number.isInteger(digit) || digit < 1 || digit > SECTION_SHORTCUT_INDEX.length) {
    return undefined;
  }

  return SECTION_SHORTCUT_INDEX[digit - 1];
}

/** Whether ⌘/Ctrl+digit may navigate (hidden Developer pages stay mapped but no-op). */
export function canNavigateSectionByDigit(
  digit: number,
  developer: DeveloperSectionShortcutOptions,
): AppSectionId | undefined {
  const sectionId = sectionIdForDigit(digit);

  if (!sectionId) {
    return undefined;
  }

  if (sectionId === 'driver' && !developer.driverDevelopment) {
    return undefined;
  }

  if (sectionId === 'sniffer' && !developer.snifferTab) {
    return undefined;
  }

  return sectionId;
}

const DIGIT_CODE_RE = /^Digit([1-9])$/;

/** Digit 1–9 from KeyboardEvent (`event.code` first for macOS Option+Command shortcuts). */
export function keyboardShortcutDigit(event: Pick<KeyboardEvent, 'code' | 'key'>): number | undefined {
  const codeMatch = event.code.match(DIGIT_CODE_RE);

  if (codeMatch) {
    return Number(codeMatch[1]);
  }

  if (/^[1-9]$/.test(event.key)) {
    return Number(event.key);
  }

  return undefined;
}

export function openRadioDirectShortcutLabel(oneBasedIndex: number, mac: boolean): string | undefined {
  if (!Number.isInteger(oneBasedIndex) || oneBasedIndex < 1 || oneBasedIndex > 9) {
    return undefined;
  }

  return mac ? `⌥⌘${oneBasedIndex}` : `Ctrl+Alt+${oneBasedIndex}`;
}

export function openRadioCycleShortcutLabels(): { next: string; prev: string } {
  return { next: 'Ctrl+Tab', prev: 'Ctrl+Shift+Tab' };
}

export function shortcutDigitKey(index: number, mac: boolean): string {
  const prefix = mac ? 'meta_' : 'ctrl_';
  return `${prefix}${index}`;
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
