import { IMPORT_EXPORT_IDS } from '~/importExport/ids';
import { bindImportExportAction, importExportEntry } from '~/importExport/registry';
import { resolveImportExportSessionId } from '~/importExport/runner';
import type { ImportExportHandlerInput } from '~/importExport/types';

/**
 * Point registry ids at the existing radio and library flows.
 * Buttons and the Radio menu call `runImportExport` instead of those functions.
 */
export default defineNuxtPlugin(() => {
  const radio = useRadio();
  const channels = useSavedChannels();
  const board = useRadioBoard();

  function sessionIdFor(input: ImportExportHandlerInput): string | undefined {
    return resolveImportExportSessionId(input, {
      transferCardId: board.transferCardId.value,
      focusedCardId: board.focusedCardId.value,
      openCardIds: board.cards.value.map((card) => card.id),
    });
  }

  bindImportExportAction(IMPORT_EXPORT_IDS.readFromRadio, (input) => {
    radio.openReadFromRadio(input.sessionId);
    return {};
  });
  bindImportExportAction(IMPORT_EXPORT_IDS.writeToRadio, (input) => {
    radio.openWriteToRadio(input.sessionId);
    return {};
  });
  bindImportExportAction(IMPORT_EXPORT_IDS.openMemory, (input) => radio.openMemoryFile(input.sessionId));
  bindImportExportAction(IMPORT_EXPORT_IDS.saveMemory, (input) => radio.saveMemoryFile(sessionIdFor(input)));
  bindImportExportAction(IMPORT_EXPORT_IDS.saveMemoryAs, (input) => radio.saveMemoryFileAs(sessionIdFor(input)));
  bindImportExportAction(IMPORT_EXPORT_IDS.saveToLibrary, async (input) => ({
    count: await channels.saveChannels([...(input.channels ?? [])]),
  }));
  bindImportExportAction(IMPORT_EXPORT_IDS.addToRadio, async (input) => ({
    count: await radio.addChannels([...(input.programmedChannels ?? [])], input.sessionId),
  }));
  bindImportExportAction(IMPORT_EXPORT_IDS.addFromLibrary, async (input) => ({
    count: await radio.addChannels([...(input.programmedChannels ?? [])], input.sessionId),
  }));
  bindImportExportAction(IMPORT_EXPORT_IDS.restoreRadioImage, async (input) => {
    const fileName = input.file?.name;

    if (!fileName) {
      return { cancelled: true };
    }

    const restored = await radio.restoreRadioImageBackup(fileName);
    return { count: restored ? 1 : 0 };
  });
  bindImportExportAction(IMPORT_EXPORT_IDS.importChannelsCsv, async (input) => ({
    count: await channels.importLibraryCsv(input),
  }));
  bindImportExportAction(IMPORT_EXPORT_IDS.exportChannelsCsv, async (input) => {
    await channels.exportLibraryCsv(input);
    return {};
  });
  bindImportExportAction(IMPORT_EXPORT_IDS.exportChannelsChirpCsv, async (input) => {
    await channels.exportChirpLibraryCsv(input);
    return {};
  });
  bindImportExportAction(IMPORT_EXPORT_IDS.importChannelsPack, async (input) => {
    if (input.file?.text) {
      return importExportEntry(IMPORT_EXPORT_IDS.importChannelsPack).handler(input);
    }

    const pack = await channels.readChannelPackFile();
    return pack ? { channelPack: pack } : { cancelled: true };
  });
});
