import type { DropdownMenuItem } from '@nuxt/ui';

export interface ChannelGroupTabMenuHandlers {
  onRename: () => void;
  onDelete: () => void;
}

export function channelGroupTabMenuItems(handlers: ChannelGroupTabMenuHandlers): DropdownMenuItem[][] {
  return [
    [
      {
        label: 'Rename group…',
        icon: 'i-lucide-pencil',
        onSelect: handlers.onRename,
      },
    ],
    [
      {
        label: 'Delete group',
        icon: 'i-lucide-trash-2',
        color: 'error' as const,
        onSelect: handlers.onDelete,
      },
    ],
  ];
}