import type { SettingsLayoutCell } from '../../../app/utils/settings-layout.ts';
import { layoutCellPaths } from '../../../app/utils/settings-layout.ts';

/** Stable text lines describing how settings cells lay out (regression guard). */
export function digestSettingsLayoutCells(cells: readonly SettingsLayoutCell[]): string[] {
  const lines: string[] = [];

  for (const cell of cells) {
    if (cell.kind === 'field') {
      const menu = cell.field.ui.menu?.number;
      lines.push(`field\t${menu ?? ''}\t${cell.field.ui.label}\t${cell.field.ui.widget ?? ''}\t${cell.field.path}`);
      continue;
    }

    if (cell.kind === 'switches') {
      lines.push(
        `switches\t${cell.group.menuNumber}\t${cell.group.fields.map((field) => field.ui.label).join('|')}\t${layoutCellPaths(cell).join('|')}`,
      );
      continue;
    }

    if (cell.kind === 'coordinate') {
      lines.push(`coordinate\t${cell.menuNumber ?? ''}\t${cell.label}\t${cell.parts.map((part) => part.field.path).join('|')}`);
      continue;
    }

    if (cell.kind === 'coordinatePair') {
      lines.push(`coordinatePair\t${cell.latitude.label}|${cell.longitude.label}`);
      continue;
    }

    if (cell.kind === 'memoryTable') {
      lines.push(`memoryTable\t${cell.menuNumber}\t${cell.label}`);
      continue;
    }

    lines.push(`records\t${cell.tabs.map((tab) => tab.label).join('|')}`);
  }

  return lines;
}
