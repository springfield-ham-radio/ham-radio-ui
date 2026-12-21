import type { DropdownMenuItem } from '@nuxt/ui';
import type { StationLogQso } from '~/utils/station-log-db';

export function stationLogRowMenuItems(options: {
  qso: StationLogQso;
  onDuplicate: () => void;
  onMarkQslSent: () => void;
  onMarkQslReceived: () => void;
  onCopyAdif: () => void;
  onDelete: () => void;
}): DropdownMenuItem[][] {
  return [
    [
      {
        label: 'Duplicate QSO',
        icon: 'i-lucide-copy',
        onSelect: () => options.onDuplicate(),
      },
      {
        label: 'Mark QSL Sent',
        icon: 'i-lucide-arrow-up',
        onSelect: () => options.onMarkQslSent(),
      },
      {
        label: 'Mark QSL Received',
        icon: 'i-lucide-arrow-down',
        onSelect: () => options.onMarkQslReceived(),
      },
      {
        label: 'Copy ADIF',
        icon: 'i-lucide-clipboard-copy',
        onSelect: () => options.onCopyAdif(),
      },
    ],
    [
      {
        label: 'Delete',
        icon: 'i-lucide-trash-2',
        color: 'error',
        onSelect: () => options.onDelete(),
      },
    ],
  ];
}
