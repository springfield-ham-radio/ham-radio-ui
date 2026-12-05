import type { InjectionKey } from 'vue';
import type { useAprsCardConnection } from '~/composables/useAprsCardConnection';

export type AprsCardConnectionState = ReturnType<typeof useAprsCardConnection>;

export const aprsCardConnectionKey: InjectionKey<AprsCardConnectionState> = Symbol('aprs-card-connection');
