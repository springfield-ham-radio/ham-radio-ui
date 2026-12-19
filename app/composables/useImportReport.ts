import { formatImportReportText, type DelimitedImportIssue } from '~/utils/delimited-text';

export interface ImportReportSummary {
  imported: number;
  skipped: number;
  issues: DelimitedImportIssue[];
}

export function useImportReport() {
  const open = useState('channel-import-report-open', () => false);
  const summary = useState<ImportReportSummary | null>('channel-import-report-summary', () => null);

  function showImportReport(next: ImportReportSummary): void {
    summary.value = next;
    open.value = true;
  }

  function closeImportReport(): void {
    open.value = false;
  }

  const reportText = computed(() => (summary.value ? formatImportReportText(summary.value) : ''));

  return {
    open,
    summary,
    reportText,
    showImportReport,
    closeImportReport,
  };
}
