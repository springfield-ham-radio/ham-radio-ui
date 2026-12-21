import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('Station log page mount', () => {
  it('links table row selection to the map without opening the editor on row click', () => {
    const source = readFileSync(new URL('../../app/pages/log.vue', import.meta.url), 'utf8');

    expect(source).toContain('onSelectContact');
    expect(source).not.toContain('@select="(row) => openEdit(row.original)"');
    expect(source).toContain('@pick="onMapPick"');
    expect(source).toContain('data-qso-row-id');
    expect(source).toContain('clearContactSelection');
    expect(source).toContain('logPageShortcutAction');
    expect(source).toContain('`Edit ${row.original.theirCallsign}`');
    expect(source).toContain(':selected-qso-ids="[...selectedQsoIds]"');
  });

  it('uses KPI strip, undo delete, bulk bar, and ADIF header menu', () => {
    const source = readFileSync(new URL('../../app/pages/log.vue', import.meta.url), 'utf8');

    expect(source).not.toContain('<StationLogSummary');
    expect(source).toContain('StationLogKpiStrip');
    expect(source).toContain('StationLogStatsDrawer');
    expect(source).toContain('removeQsosWithUndo');
    expect(source).not.toMatch(/actions-cell[\s\S]{0,400}i-lucide-trash-2/);
    expect(source).toContain('stationLogRowMenuItems');
    expect(source).toContain('Import ADIF…');
    expect(source).toContain('Export filtered ADIF');
    expect(source).toContain('Log contact');
    expect(source).toContain('No contacts match your active filters');
    expect(source).toContain('StationLogBulkBar');
    expect(source).toContain('v4-log-library-table');
    expect(source).toContain('v4-log-row-actions');
  });

  it('emits map picks for every QSO at a pin', () => {
    const source = readFileSync(new URL('../../app/components/StationLogMap.vue', import.meta.url), 'utf8');

    expect(source).toContain("emit('pick'");
    expect(source).toContain('revealLocationKey');
    expect(source).toContain('v4-log-map-legend');
  });
});
