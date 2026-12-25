import type { ComputedRef, InjectionKey, Ref } from 'vue';

/**
 * Saved-radio id of the card that contains the current component.
 *
 * Absent outside a radio card, where radio actions follow the focused card.
 */
export const radioCardIdKey: InjectionKey<ComputedRef<string | undefined>> = Symbol('radioCardId');

/** Whether the channels table in this card is filtered (search / warnings). */
export const radioChannelFilterActiveKey: InjectionKey<ComputedRef<boolean>> = Symbol('radioChannelFilterActive');

/** Channels table mount root inside this card (for drop indicator layout). */
export const radioChannelTableRootKey: InjectionKey<Ref<HTMLElement | null | undefined>> =
  Symbol('radioChannelTableRoot');
