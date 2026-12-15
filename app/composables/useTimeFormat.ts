import { useTimeDisplay } from '~/composables/useTimeDisplay';
import {
  formatDate as formatDateCore,
  formatDateTime as formatDateTimeCore,
  formatTime as formatTimeCore,
  tooltip as tooltipCore,
  zoneLabel as zoneLabelCore,
  type TimeFormatCallOptions,
  type TimeInput,
} from '~/utils/time-format';

export function useTimeFormat() {
  const { settings } = useTimeDisplay();

  function formatDateTime(input: TimeInput, options?: TimeFormatCallOptions): string {
    return formatDateTimeCore(input, settings.value, options);
  }

  function formatTime(input: TimeInput, options?: TimeFormatCallOptions): string {
    return formatTimeCore(input, settings.value, options);
  }

  function formatDate(input: TimeInput, options?: TimeFormatCallOptions): string {
    return formatDateCore(input, settings.value, options);
  }

  function zoneLabel(at?: TimeInput, options?: TimeFormatCallOptions): string {
    return zoneLabelCore(settings.value, options, at);
  }

  function tooltip(input: TimeInput, options?: TimeFormatCallOptions): string {
    return tooltipCore(input, settings.value, options);
  }

  return {
    settings,
    formatDateTime,
    formatTime,
    formatDate,
    zoneLabel,
    tooltip,
  };
}
