/** Approved Monitor only USwitch `ui` overrides (hex spec — do not map to --ui-* tokens). */
export const MONITOR_ONLY_SWITCH_UI = {
  base:
    'outline-none border !border-[#7c7c88] !bg-[#e3e3e9] dark:!border-[#8a8a98] dark:!bg-[#3a3a44] data-[state=unchecked]:!border-[#7c7c88] data-[state=unchecked]:!bg-[#e3e3e9] dark:data-[state=unchecked]:!border-[#8a8a98] dark:data-[state=unchecked]:!bg-[#3a3a44] data-[state=checked]:!border-[#1d4ed8] data-[state=checked]:!bg-[#1d4ed8] dark:data-[state=checked]:!border-[#60a5fa] dark:data-[state=checked]:!bg-[#2563eb] hover:!border-[#5c5c68] hover:!bg-[#d6d6de] dark:hover:!border-[#a1a1ad] dark:hover:!bg-[#46464f] data-[state=checked]:hover:!border-[#1e40af] data-[state=checked]:hover:!bg-[#1e40af] dark:data-[state=checked]:hover:!border-[#3b82f6] dark:data-[state=checked]:hover:!bg-[#3b82f6] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d4ed8] dark:focus-visible:outline-[#60a5fa] w-8 h-[18px] rounded-full shrink-0 transition-[background,border-color] duration-200 ease-out',
  thumb:
    '!shadow-none shadow-[0_1px_2px_rgba(0,0,0,0.28)] size-3.5 !bg-white ring-1 ring-[#7c7c88] dark:!bg-[#f4f4f6] dark:ring-0 transition-transform duration-200 ease-out motion-reduce:transition-none',
  icon:
    'hidden size-2.5 shrink-0 group-data-[state=checked]:inline-flex text-[#1d4ed8] dark:text-[#2563eb]',
  container: 'h-[18px] flex items-center',
} as const;