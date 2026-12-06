import { describe, expect, it, vi } from 'vitest';
import { resolveImportExportSessionId, runGlobalImportExport } from '~/importExport/runner';
import { bindImportExportAction, runImportExport } from '~/importExport/registry';
import { IMPORT_EXPORT_IDS } from '~/importExport/ids';

describe('import/export global session', () => {
  it('resolveImportExportSessionId prefers explicit session, then transfer, then focus, then first open card', () => {
    expect(
      resolveImportExportSessionId(
        { sessionId: 'explicit' },
        { transferCardId: 'transfer', focusedCardId: 'focus', openCardIds: ['first', 'second'] },
      ),
    ).toBe('explicit');

    expect(
      resolveImportExportSessionId(
        {},
        { injectedCardId: 'injected', transferCardId: 'transfer', focusedCardId: 'focus', openCardIds: ['first'] },
      ),
    ).toBe('injected');

    expect(resolveImportExportSessionId({}, { transferCardId: 'transfer', focusedCardId: 'focus' })).toBe('transfer');

    expect(resolveImportExportSessionId({}, { focusedCardId: 'focus', openCardIds: ['first', 'second'] })).toBe('focus');

    expect(resolveImportExportSessionId({}, { openCardIds: ['first', 'second'] })).toBe('first');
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

    await runImportExport(IMPORT_EXPORT_IDS.saveMemory);
    expect(handler).toHaveBeenLastCalledWith({});
  });
});