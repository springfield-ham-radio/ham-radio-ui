import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('CSV mapping and preview dialogs', () => {
  it('wires the mapping dialog to sample rows, TX modes, presets, and required RX', () => {
    const source = readFileSync(new URL('../../app/components/ChannelCsvMappingDialog.vue', import.meta.url), 'utf8');

    expect(source).toContain('title="Column mapping"');
    expect(source).toContain('inspectCsvTable');
    expect(source).toContain('sampleRows');
    expect(source).toContain('Shift + offset');
    expect(source).toContain('Input Freq');
    expect(source).toContain('TX frequency column');
    expect(source).toContain('role="radiogroup"');
    expect(source).toContain('Sample rows · first 2 of file');
    expect(source).toContain('Split tone columns (type + value)');
    expect(source).toContain('Location & metadata');
    expect(source).toContain('Maidenhead grid');
    expect(source).toContain('saveCsvColumnMappingPreset');
    expect(source).toContain('renameCsvColumnMappingPreset');
    expect(source).toContain('deleteCsvColumnMappingPreset');
    expect(source).toContain('matchCsvColumnMappingPreset');
    expect(source).toContain('RX frequency (MHz)');
    expect(source).toContain('required');
  });

  it('disables Apply with 0 valid rows and shows skipped rows with Copy report', () => {
    const source = readFileSync(new URL('../../app/components/ChannelCsvPreviewDialog.vue', import.meta.url), 'utf8');

    expect(source).toContain('title="CSV Import Preview"');
    expect(source).toContain('CHANNEL_PACK_DIFF_PREVIEW_LIMIT');
    expect(source).toContain('added ·');
    expect(source).toContain('updated ·');
    expect(source).toContain('unchanged');
    expect(source).toContain('skipped');
    expect(source).toContain('Existing names and notes are preserved on updates.');
    expect(source).toContain('and {{ hiddenDiffCount }} more');
    expect(source).toContain('Line');
    expect(source).toContain('Column');
    expect(source).toContain('Problem');
    expect(source).toContain('Copy report');
    expect(source).toContain('Map columns…');
    expect(source).toContain('validCount > 0');
    expect(source).toContain(':disabled="!canApply"');
    expect(source).toContain('label="Apply"');
  });

  it('opens mapping for unrecognized CSV and preview for every CSV import', () => {
    const channels = readFileSync(new URL('../../app/composables/useSavedChannels.ts', import.meta.url), 'utf8');
    const page = readFileSync(new URL('../../app/pages/channels.vue', import.meta.url), 'utf8');

    expect(channels).toContain('isUnrecognizedCsvFormat');
    expect(channels).toContain('csvMappingOpen.value = true');
    expect(channels).toContain('openCsvImportPreview');
    expect(channels).toContain('commitSqlTransaction');
    expect(channels).toContain('parseMappedChannelsCsv');
    expect(page).toContain('<ChannelCsvMappingDialog');
    expect(page).toContain('<ChannelCsvPreviewDialog');
    expect(page).toContain('@map-columns="remapLibraryCsvImport"');
    expect(page).toContain('label="Within range"');
    expect(page).toContain('matchesLibraryRadiusFilter');
    expect(page).toContain('withinRangeAvailable');
  });
});
