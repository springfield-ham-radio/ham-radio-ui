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

  function withSettings(options?: TimeFormatCallOptions) {
    return { settings: settings.value, options: options ?? {} };
  }

  function formatDateTime(input: TimeInput, options?: TimeFormatCallOptions): string {
    const { settings: current, options: call } = withSettings(options);

    return formatDateTimeCore(input, current, call);
  }

  function formatTime(input: TimeInput, options?: TimeFormatCallOptions): string {
    const { settings: current, options: call } = withSettings(options);

    return formatTimeCore(input, current, call);
  }

  function formatDate(input: TimeInput, options?: TimeFormatCallOptions): string {
    const { settings: current, options: call } = withSettings(options);

    return formatDateCore(input, current, call);
  }

  function zoneLabel(at?: TimeInput, options?: TimeFormatCallOptions): string {
    const { settings: current, options: call } = withSettings(options);

    return zoneLabelCore(current, call, at);
  }

  function tooltip(input: TimeInput, options?: TimeFormatCallOptions): string {
    const { settings: current, options: call } = withSettings(options);

    return tooltipCore(input, current, call);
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