import type { TimeDisplaySettings } from '~/utils/time-display';
import { formatDate as formatDateCore, type TimeFormatCallOptions } from '~/utils/time-format';

/** Pack `updated` timestamp for the import preview. Unparseable values stay as written. */
export function formatChannelPackUpdated(
  updated: string,
  settings: TimeDisplaySettings,
  options: TimeFormatCallOptions = {},
): string {
  const date = new Date(updated);

  if (Number.isNaN(date.getTime())) {
    return updated;
  }

  return formatDateCore(updated, settings, options);
}

/** Printed channel card date line. */
export function formatChannelPrintDate(
  date: Date,
  settings: TimeDisplaySettings,
  options: TimeFormatCallOptions = {},
): string {
  return formatDateCore(date, settings, options);
}
