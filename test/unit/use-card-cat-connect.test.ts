import { computed, ref, toValue, type Ref } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CAT_CONNECTING_CARD_ID_KEY,
  CAT_FAILED_CONNECT_CARD_ID_KEY,
  useCardCatConnectScope,
} from '../../app/composables/useCardCatConnect';

const stateStore = vi.hoisted(() => new Map<string, Ref<unknown>>());

vi.hoisted(() => {
  vi.stubGlobal('useState', (key: string, init?: () => unknown) => {
    if (!stateStore.has(key)) {
      stateStore.set(key, ref(typeof init === 'function' ? init() : undefined));
    }

    return stateStore.get(key)!;
  });
});

const connecting = ref(false);
const error = ref<string | null>(null);

describe('useCardCatConnectScope', () => {
  beforeEach(() => {
    stateStore.clear();
    connecting.value = false;
    error.value = null;
    vi.stubGlobal('computed', computed);
    vi.stubGlobal('toValue', toValue);
    vi.stubGlobal('watch', vi.fn());
    vi.stubGlobal('useCat', () => ({ connecting, error }));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('should scope connecting and failed state to one card id', () => {
    connecting.value = false;
    stateStore.set(CAT_CONNECTING_CARD_ID_KEY, ref('card-a'));
    stateStore.set(CAT_FAILED_CONNECT_CARD_ID_KEY, ref('card-b'));
    error.value = 'Port busy';

    const cardA = useCardCatConnectScope(() => 'card-a');
    const cardB = useCardCatConnectScope(() => 'card-b');

    expect(cardA.connectingForCard.value).toBe(false);
    expect(cardA.connectFailedForCard.value).toBe(false);
    expect(cardB.connectingForCard.value).toBe(false);
    expect(cardB.connectFailedForCard.value).toBe(true);
  });
});
