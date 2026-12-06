import type { InjectionKey } from 'vue';

export const openCardDebugCatKey: InjectionKey<() => void> = Symbol('openCardDebugCat');