import { openRadioCycleShortcutLabels, openRadioDirectShortcutLabel } from '~/utils/app-keyboard-shortcuts';

/** Lines for command palette / in-app shortcut hints. */
export function navigationShortcutSummaryLines(mac: boolean): readonly string[] {
  const section = mac ? '⌘1–⌘9 — sidebar sections' : 'Ctrl+1–9 — sidebar sections';
  const openRadio = mac ? '⌥⌘1–⌥⌘9 — open radios' : 'Ctrl+Alt+1–9 — open radios';
  const { next, prev } = openRadioCycleShortcutLabels();

  return [section, openRadio, `${next} / ${prev} — cycle open radios`];
}

export function sidebarOpenRadioShortcutHint(sidebarIndexOneBased: number, mac: boolean): string | undefined {
  return openRadioDirectShortcutLabel(sidebarIndexOneBased, mac);
}
