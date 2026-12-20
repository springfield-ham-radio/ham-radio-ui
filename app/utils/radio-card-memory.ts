import type { RadioId } from '@springfield/ham-radio-api';

/** Whether this radio card session has memory loaded and an active radio binding. */
export function radioCardHasLoadedMemory(
  memory: unknown,
  activeRadioId: RadioId | undefined,
): boolean {
  return Boolean(memory && activeRadioId);
}
