import { describe, expect, it, vi } from 'vitest';
import { resolveImportExportSessionId, runGlobalImportExport } from '~/importExport/runner';
import { bindImportExportAction, runImportExport } from '~/importExport/registry';
import { IMPORT_EXPORT_IDS } from '~/importExport/ids';

describe('import/export global session', () => {
  it('resolveImportExportSessionId prefers explicit session, transfer, focus, then the sole open card', () => {
    expect(
      resolveImportExportSessionId(
        { sessionId: 'explicit' },
        { transferCardId: 'transfer', focusedCardId: 'focus', openCardIds: ['first', 'second'] },
      ),
    ).toBe('explicit');

    expect(resolveImportExportSessionId({}, { transferCardId: 'transfer', focusedCardId: 'focus' })).toBe('transfer');

    expect(resolveImportExportSessionId({}, { focusedCardId: 'focus', openCardIds: ['first', 'second'] })).toBe('focus');

    expect(resolveImportExportSessionId({}, { openCardIds: ['only-card'] })).toBe('only-card');
  });

  it('resolveImportExportSessionId returns undefined when several cards are open and none is focused', () => {
    expect(
      resolveImportExportSessionId({}, { openCardIds: ['card-a', 'card-b'] }),
    ).toBeUndefined();
    expect(resolveImportExportSessionId({}, { openCardIds: [] })).toBeUndefined();
  });

  it('runGlobalImportExport passes the resolved session id to bound actions', async () => {
    const focusedCardId = { value: undefined as string | undefined };
    const transferCardId = { value: undefined as string | undefined };
    const cards = { value: [{ id: 'card-open' }] };
    const handler = vi.fn(async () => ({}));

    vi.stubGlobal('useRadioBoard', () => ({
      transferCardId,
      focusedCardId,
      cards,
    }));

    bindImportExportAction(IMPORT_EXPORT_IDS.saveMemory, handler);

    await runGlobalImportExport(IMPORT_EXPORT_IDS.saveMemory);

    expect(handler).toHaveBeenCalledWith({ sessionId: 'card-open' });
  });

  it('runGlobalImportExport does not pick a card when multiple are open without focus', async () => {
    const focusedCardId = { value: undefined as string | undefined };
    const transferCardId = { value: undefined as string | undefined };
    const cards = { value: [{ id: 'card-a' }, { id: 'card-b' }] };
    const handler = vi.fn(async () => ({}));

    vi.stubGlobal('useRadioBoard', () => ({
      transferCardId,
      focusedCardId,
      cards,
    }));

    bindImportExportAction(IMPORT_EXPORT_IDS.saveMemory, handler);

    await runGlobalImportExport(IMPORT_EXPORT_IDS.saveMemory);

    expect(handler).toHaveBeenCalledWith({});
    expect(resolveImportExportSessionId({}, { openCardIds: ['card-a', 'card-b'] })).toBeUndefined();

    await runImportExport(IMPORT_EXPORT_IDS.saveMemory);
    expect(handler).toHaveBeenLastCalledWith({});
  });
});
