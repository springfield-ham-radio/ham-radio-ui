const selectDropdownContent =
  'bg-elevated ring-2 ring-accented shadow-xl dark:shadow-2xl';

export default defineAppConfig({
  ui: {
    colors: {
      primary: 'amber',
      secondary: 'stone',
      success: 'emerald',
      info: 'sky',
      warning: 'amber',
      error: 'red',
      neutral: 'neutral',
      teal: 'teal',
      violet: 'violet',
    },
    badge: {
      slots: {
        base: 'cursor-default',
      },
    },
    select: {
      slots: {
        content: selectDropdownContent,
      },
    },
    selectMenu: {
      slots: {
        content: selectDropdownContent,
      },
    },
    inputMenu: {
      slots: {
        content: selectDropdownContent,
      },
    },
    tooltip: {
      slots: {
        content: selectDropdownContent,
      },
    },
  },
});
