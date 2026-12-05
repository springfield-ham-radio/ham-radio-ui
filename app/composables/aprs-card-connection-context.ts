import type { InjectionKey, Reactive, UnwrapNestedRefs } from 'vue';
import type { useAprsCardConnection } from '~/composables/useAprsCardConnection';

export type AprsCardConnectionState = UnwrapNestedRefs<ReturnType<typeof useAprsCardConnection>>;

export const aprsCardConnectionKey: InjectionKey<Reactive<AprsCardConnectionState>> = Symbol('aprs-card-connection');
