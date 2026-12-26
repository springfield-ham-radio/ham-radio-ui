import type { DropdownMenuItem } from '@nuxt/ui';
import type { StationLogQso } from '~/utils/station-log-db';

export function stationLogRowMenuItems(options: {
  qso: StationLogQso;
  onDuplicate: () => void;
  onMarkQslSent: () => void;
  onMarkQslReceived: () => void;
  onCopyAdif: () => void;
  onDelete: () => void;
  lookedUpName?: string;
  onSaveLookedUpName?: () => void;
}): DropdownMenuItem[][] {
  const primary: DropdownMenuItem[] = [];

  if (options.lookedUpName && options.onSaveLookedUpName && !options.qso.theirName?.trim()) {
    primary.push({
      label: 'Save looked-up name to contact',
      icon: 'i-lucide-user-plus',
      onSelect: () => options.onSaveLookedUpName?.(),
    });
  }

  primary.push(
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
  );

  return [
    primary,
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
