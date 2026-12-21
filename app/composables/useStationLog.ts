import {
  createStationLogQso,
  deleteStationLogQsos,
  insertStationLogQsos,
  listStationLogQsos,
  matchesStationLogSearch,
  updateStationLogQso,
  type StationLogQso,
  type StationLogQsoInput,
} from '~/utils/station-log-db';
import {
  adifInputsToStationLogQsos,
  parseStationLogAdif,
  serializeStationLogAdif,
  serializeStationLogAdifRecords,
} from '~/utils/station-log-adif';
import {
  readStationLogAdifWithPicker,
  saveStationLogAdifWithPicker,
} from '~/utils/station-log-adif-io';
import {
  DEFAULT_STATION_LOG_FILTERS,
  matchesStationLogFilters,
  type StationLogFilters,
} from '~/utils/station-log-filters';

const UNDO_TOAST_DURATION_MS = 8000;

export function useStationLog() {
  const toast = useToast();
  const qsos = useState<StationLogQso[]>('station-log-qsos', () => []);
  const isLoading = useState('station-log-loading', () => false);
  const error = useState<string | null>('station-log-error', () => null);
  const search = useState('station-log-search', () => '');
  const filters = useState<StationLogFilters>('station-log-filters', () => ({ ...DEFAULT_STATION_LOG_FILTERS }));

  const filteredQsos = computed(() => {
    return qsos.value.filter(
      (qso) => matchesStationLogSearch(qso, search.value) && matchesStationLogFilters(qso, filters.value),
    );
  });

  async function refresh(): Promise<void> {
    isLoading.value = true;
    error.value = null;

    try {
      qsos.value = await listStationLogQsos();
    } catch (cause) {
      error.value = cause instanceof Error ? cause.message : 'Failed to load station log';
      qsos.value = [];
    } finally {
      isLoading.value = false;
    }
  }

  async function createQso(input: StationLogQsoInput): Promise<StationLogQso> {
    try {
      const [saved] = await insertStationLogQsos([createStationLogQso(input)]);
      qsos.value = await listStationLogQsos();
      toast.add({
        title: 'Contact logged',
        description: 'The QSO was added to the station log.',
        color: 'success',
        icon: 'i-lucide-plus',
      });
      return saved;
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Failed to create contact';
      toast.add({
        title: 'Could not log contact',
        description: message,
        color: 'error',
        icon: 'i-lucide-circle-alert',
      });
      throw cause;
    }
  }

  async function updateQso(qso: StationLogQso): Promise<StationLogQso> {
    try {
      const updated = await updateStationLogQso(qso);
      qsos.value = await listStationLogQsos();
      toast.add({
        title: 'Contact updated',
        description: 'Station log changes were saved.',
        color: 'success',
        icon: 'i-lucide-check',
      });
      return updated;
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Failed to update contact';
      toast.add({
        title: 'Could not update contact',
        description: message,
        color: 'error',
        icon: 'i-lucide-circle-alert',
      });
      throw cause;
    }
  }

  async function setQsosQsl(
    ids: readonly string[],
    patch: { sent?: boolean; received?: boolean },
  ): Promise<number> {
    const unique = [...new Set(ids)];
    const targets = qsos.value.filter((qso) => unique.includes(qso.id));

    if (targets.length === 0) {
      return 0;
    }

    try {
      for (const qso of targets) {
        await updateStationLogQso({
          ...qso,
          qslSent: patch.sent ?? qso.qslSent,
          qslReceived: patch.received ?? qso.qslReceived,
        });
      }

      qsos.value = await listStationLogQsos();

      toast.add({
        title: 'QSL flags updated',
        description:
          targets.length === 1 ? '1 contact was updated.' : `${targets.length} contacts were updated.`,
        color: 'success',
        icon: 'i-lucide-mail-check',
      });

      return targets.length;
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Failed to update QSL flags';
      toast.add({
        title: 'Could not update QSL flags',
        description: message,
        color: 'error',
        icon: 'i-lucide-circle-alert',
      });
      throw cause;
    }
  }

  async function removeQsosWithUndo(ids: readonly string[]): Promise<number> {
    const unique = [...new Set(ids)];

    if (unique.length === 0) {
      return 0;
    }

    const snapshots = qsos.value.filter((qso) => unique.includes(qso.id));

    try {
      await deleteStationLogQsos(unique);
      const removed = new Set(unique);
      qsos.value = qsos.value.filter((qso) => !removed.has(qso.id));

      toast.add({
        title: unique.length === 1 ? 'Contact removed' : 'Contacts removed',
        description:
          unique.length === 1
            ? 'The QSO was deleted from the station log.'
            : `${unique.length} contacts were deleted from the station log.`,
        color: 'success',
        icon: 'i-lucide-trash-2',
        duration: UNDO_TOAST_DURATION_MS,
        actions: [
          {
            label: 'Undo',
            onClick: () => {
              void (async () => {
                try {
                  await insertStationLogQsos(snapshots);
                  qsos.value = await listStationLogQsos();

                  toast.add({
                    title: 'Removal undone',
                    description:
                      unique.length === 1
                        ? 'The contact was restored to the station log.'
                        : `${unique.length} contacts were restored to the station log.`,
                    color: 'success',
                    icon: 'i-lucide-undo-2',
                  });
                } catch (cause) {
                  const message = cause instanceof Error ? cause.message : 'Failed to undo removal';
                  toast.add({
                    title: 'Could not undo removal',
                    description: message,
                    color: 'error',
                    icon: 'i-lucide-circle-alert',
                  });
                }
              })();
            },
          },
        ],
      });

      return unique.length;
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Failed to delete contact';
      toast.add({
        title: 'Could not delete contact',
        description: message,
        color: 'error',
        icon: 'i-lucide-circle-alert',
      });
      throw cause;
    }
  }

  async function copyQsoAdif(qso: StationLogQso): Promise<void> {
    try {
      const text = serializeStationLogAdifRecords([qso]);

      if (!text) {
        return;
      }

      await navigator.clipboard.writeText(text);

      toast.add({
        title: 'ADIF copied',
        description: `${qso.theirCallsign} copied to the clipboard.`,
        color: 'success',
        icon: 'i-lucide-clipboard-check',
      });
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Failed to copy ADIF';
      toast.add({
        title: 'Could not copy ADIF',
        description: message,
        color: 'error',
        icon: 'i-lucide-circle-alert',
      });
      throw cause;
    }
  }

  async function exportAdif(subset?: readonly StationLogQso[]): Promise<void> {
    const rows = subset ? [...subset] : qsos.value;

    try {
      const adi = serializeStationLogAdif(rows);
      const destination = await saveStationLogAdifWithPicker(adi);

      if (!destination) {
        return;
      }

      toast.add({
        title: 'Log exported',
        description:
          rows.length === 1 ? '1 contact was exported to ADIF.' : `${rows.length} contacts were exported to ADIF.`,
        color: 'success',
        icon: 'i-lucide-file-down',
      });
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Failed to export station log';
      toast.add({
        title: 'Could not export log',
        description: message,
        color: 'error',
        icon: 'i-lucide-circle-alert',
      });
      throw cause;
    }
  }

  async function importAdifFromText(text: string): Promise<number> {
    const parsed = parseStationLogAdif(text);

    if (parsed.qsos.length === 0) {
      toast.add({
        title: 'Nothing to import',
        description:
          parsed.skipped > 0
            ? 'The ADIF file had records, but none included CALL and QSO_DATE.'
            : 'The ADIF file did not contain any contacts.',
        color: 'warning',
        icon: 'i-lucide-file-up',
      });
      return 0;
    }

    const models = adifInputsToStationLogQsos(parsed.qsos);
    await insertStationLogQsos(models);
    qsos.value = await listStationLogQsos();

    const skippedNote =
      parsed.skipped > 0
        ? ` ${parsed.skipped} incomplete record${parsed.skipped === 1 ? ' was' : 's were'} skipped.`
        : '';

    toast.add({
      title: 'Log imported',
      description:
        models.length === 1
          ? `1 contact was imported from ADIF.${skippedNote}`
          : `${models.length} contacts were imported from ADIF.${skippedNote}`,
      color: 'success',
      icon: 'i-lucide-file-up',
    });
    return models.length;
  }

  async function importAdif(): Promise<number> {
    try {
      const text = await readStationLogAdifWithPicker();

      if (text === undefined) {
        return 0;
      }

      return await importAdifFromText(text);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Failed to import station log';
      toast.add({
        title: 'Could not import log',
        description: message,
        color: 'error',
        icon: 'i-lucide-circle-alert',
      });
      throw cause;
    }
  }

  return {
    qsos,
    filteredQsos,
    isLoading,
    error,
    search,
    filters,
    refresh,
    createQso,
    updateQso,
    setQsosQsl,
    removeQsosWithUndo,
    copyQsoAdif,
    exportAdif,
    importAdif,
    importAdifFromText,
  };
}
