// @vitest-environment happy-dom
import { computed, ref, type Ref } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { writeRadioBoardSettings, type GuestRadio } from '../../app/utils/radio-board.ts';

const stateStore = vi.hoisted(() => new Map<string, Ref<unknown>>());

vi.hoisted(() => {
  vi.stubGlobal('useState', (key: string, init?: () => unknown) => {
    if (!stateStore.has(key)) {
      stateStore.set(key, ref(typeof init === 'function' ? init() : undefined));
    }

    return stateStore.get(key)!;
  });
});

import { useRadioBoard } from '../../app/composables/useRadioBoard.ts';

vi.mock('../../app/utils/radio-board.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../app/utils/radio-board.ts')>()),
  writeRadioBoardSettings: vi.fn(),
}));

function installTestState(): void {
  stateStore.clear();
  vi.stubGlobal('useState', (key: string, init?: () => unknown) => {
    if (!stateStore.has(key)) {
      stateStore.set(key, ref(typeof init === 'function' ? init() : undefined));
    }

    return stateStore.get(key)!;
  });
  vi.stubGlobal('computed', computed);
}

const guestRadio: GuestRadio = {
  name: 'UV-5R',
  manufacturer: 'Baofeng',
  model: 'baofeng-uv5r',
  serialPort: '/dev/ttyUSB0',
};

describe('useRadioBoard promoteGuestCard', () => {
  beforeEach(() => {
    installTestState();
    vi.mocked(writeRadioBoardSettings).mockClear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('promotes a guest card in place and records the id in openIds', () => {
    const { openGuestCard, setCatPort, promoteGuestCard, cards, focusedCardId, openIds } = useRadioBoard();
    const id = openGuestCard(guestRadio);
    setCatPort(id, '/dev/cu.usbserial-1');
    promoteGuestCard(id);

    expect(cards.value).toEqual([
      { id, savedRadioId: id, catPort: '/dev/cu.usbserial-1' },
    ]);
    expect(focusedCardId.value).toBe(id);
    expect(openIds.value).toContain(id);
    expect(writeRadioBoardSettings).toHaveBeenLastCalledWith(expect.objectContaining({ openIds: [id] }));
  });

  it('leaves other cards unchanged', () => {
    const { promoteGuestCard, cards } = useRadioBoard();
    const savedId = 'saved-1';
    const guestId = 'guest-a';
    const guest2Id = 'guest-b';

    cards.value = [
      { id: guestId, guest: guestRadio },
      { id: savedId, savedRadioId: savedId },
      { id: guest2Id, guest: { ...guestRadio, name: 'HT-2' } },
    ];

    promoteGuestCard(guestId);

    expect(cards.value).toEqual([
      { id: guestId, savedRadioId: guestId },
      { id: savedId, savedRadioId: savedId },
      { id: guest2Id, guest: { ...guestRadio, name: 'HT-2' } },
    ]);
  });

  it('ignores an unknown id or a card that is already saved', () => {
    const { openGuestCard, promoteGuestCard, cards } = useRadioBoard();
    const guestId = openGuestCard(guestRadio);
    const before = JSON.parse(JSON.stringify(cards.value));

    promoteGuestCard('missing');
    expect(cards.value).toEqual(before);

    promoteGuestCard(guestId);
    const promoted = JSON.parse(JSON.stringify(cards.value));

    promoteGuestCard(guestId);
    expect(cards.value).toEqual(promoted);
  });
});