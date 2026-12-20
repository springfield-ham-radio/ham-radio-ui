import type { ComputedRef, InjectionKey } from 'vue';

/**
 * Saved-radio id of the card that contains the current component.
 *
 * Absent outside a radio card, where radio actions follow the focused card.
 */
export const radioCardIdKey: InjectionKey<ComputedRef<string | undefined>> = Symbol('radioCardId');

/** Whether the channels table in this card is filtered (search / warnings). */
export const radioChannelFilterActiveKey: InjectionKey<ComputedRef<boolean>> = Symbol('radioChannelFilterActive');
