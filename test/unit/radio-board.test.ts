import { readFileSync } from 'node:fs';
import { computed, shallowRef } from 'vue';
import { describe, expect, it, vi } from 'vitest';
import {
  addRadioMenuItems,
  focusedCardAfterHydrate,
  hydratedBoardCards,
  parseRadioBoardSettings,
  persistedBoardOpenIds,
  reconcileOpenRadioIds,
  serializeRadioBoardSettings,
} from '../../app/utils/radio-board.ts';
import type { SavedRadio } from '../../app/utils/saved-radios.ts';

function sliceFunction(source: string, signature: string): string {
  const start = source.indexOf(signature);

  if (start === -1) {
    throw new Error(`Missing ${signature}`);
  }

  const brace = source.indexOf('{', start);
  let depth = 0;

  for (let index = brace; index < source.length; index++) {
    if (source[index] === '{') {
      depth++;
    } else if (source[index] === '}') {
      depth--;

      if (depth === 0) {
        return source.slice(start, index + 1);
      }
    }
  }

  throw new Error(`Unclosed block for ${signature}`);
}

describe('radio board', () => {
  const emptyBoard = {
    arrangement: 'columns' as const,
    openIds: [],
    focusedId: undefined,
    hiddenIds: [],
    soloRestoreIds: null,
  };

  it('should fall back to columns when storage is empty, invalid, or the old stacked layout', () => {
    expect(parseRadioBoardSettings(null)).toEqual(emptyBoard);
    expect(parseRadioBoardSettings('{')).toEqual(emptyBoard);
    expect(parseRadioBoardSettings('[]')).toEqual(emptyBoard);
    expect(parseRadioBoardSettings(JSON.stringify({ layout: 'stack', openIds: ['base'] }))).toEqual({
      ...emptyBoard,
      openIds: ['base'],
    });
  });

  it('should migrate split panes to hidden ids and unique open ids', () => {
    expect(
      parseRadioBoardSettings(
        JSON.stringify({
          layout: 'split',
          openIds: ['base', ' ', 'mobile', 'base', 'other', 3],
          splitLeftId: 'base',
          splitRightId: 'mobile',
        }),
      ),
    ).toEqual({
      ...emptyBoard,
      openIds: ['base', 'mobile', 'other'],
      hiddenIds: ['other'],
    });
  });

  it('should round-trip board settings', () => {
    const settings = {
      arrangement: 'grid' as const,
      openIds: ['mobile', 'base'],
      focusedId: 'mobile',
      hiddenIds: ['base'],
      soloRestoreIds: ['mobile'],
    };

    expect(parseRadioBoardSettings(serializeRadioBoardSettings(settings))).toEqual(settings);
  });

  it('persists solo restore when soloed from all-visible panes', () => {
    const settings = {
      arrangement: 'columns' as const,
      openIds: ['a', 'b'],
      focusedId: 'a',
      hiddenIds: ['b'],
      soloRestoreIds: [] as string[],
    };

    const raw = serializeRadioBoardSettings(settings);
    expect(raw).toContain('"soloRestoreIds":[]');
    expect(parseRadioBoardSettings(raw)).toEqual(settings);
  });

  it('restores the last focused radio after restart', () => {
    const stored = parseRadioBoardSettings(
      JSON.stringify({ arrangement: 'columns', openIds: ['uv5r', 'thd74'], focusedId: 'thd74', hiddenIds: [] }),
    );
    const open = reconcileOpenRadioIds(stored.openIds, ['uv5r', 'thd74']);
    const cards = hydratedBoardCards([], open);

    expect(focusedCardAfterHydrate(stored.focusedId, cards)).toBe('thd74');
  });

  it('falls back to the first open radio when the saved focus was deleted', () => {
    const stored = parseRadioBoardSettings(
      JSON.stringify({ arrangement: 'columns', openIds: ['uv5r', 'gone'], focusedId: 'gone', hiddenIds: [] }),
    );
    const open = reconcileOpenRadioIds(stored.openIds, ['uv5r']);
    const cards = hydratedBoardCards([], open);

    expect(focusedCardAfterHydrate(stored.focusedId, cards, stored.hiddenIds)).toBe('uv5r');
  });

  it('focuses the only configured radio when nothing was saved', () => {
    const cards = hydratedBoardCards([], ['handheld']);

    expect(focusedCardAfterHydrate(undefined, cards)).toBe('handheld');
  });

  it('should drop open cards whose radio was deleted', () => {
    expect(reconcileOpenRadioIds(['mobile', 'gone', 'base'], ['base', 'mobile'])).toEqual(['mobile', 'base']);
  });

  it('keeps guest clones that were opened before the board hydrates', () => {
    const guest = {
      id: 'guest-1',
      guest: { name: 'Fixture UV-5R', manufacturer: 'Baofeng', model: 'baofeng-uv5r', serialPort: 'fixture' },
    };
    const cards = hydratedBoardCards([guest], ['base']);

    expect(cards).toEqual([guest, { id: 'base', savedRadioId: 'base' }]);
    expect(focusedCardAfterHydrate('guest-1', cards)).toBe('guest-1');
    expect(focusedCardAfterHydrate(undefined, cards)).toBe('guest-1');
  });

  it('should keep saved radios on the board and drop guest clones', () => {
    expect(
      persistedBoardOpenIds([
        { savedRadioId: 'base' },
        { guest: { name: 'UV-5R', manufacturer: 'Baofeng', model: 'UV-5R', serialPort: '/dev/cu.usb' } },
        { savedRadioId: 'mobile' },
      ]),
    ).toEqual(['base', 'mobile']);
  });

  it('opens the undo-memory dev fixture without calling read from radio', () => {
    const source = readFileSync(new URL('../../app/components/RadioBoard.vue', import.meta.url), 'utf8');
    const fixtureBlock = source.slice(
      source.indexOf('function maybeOpenUndoMemoryFixture'),
      source.indexOf('function maybeOpenUndoMemoryFixture') + 280,
    );

    expect(fixtureBlock).toContain("fixture === 'undo-memory'");
    expect(fixtureBlock).toContain('seedUndoMemoryDevFixture');
    expect(fixtureBlock).not.toContain('readFromRadio');
    expect(fixtureBlock).not.toContain('writeToRadio');
  });

  it('opens the write-failed dev fixture without calling writeToRadio', () => {
    const source = readFileSync(new URL('../../app/components/RadioBoard.vue', import.meta.url), 'utf8');
    const fixtureBlock = source.slice(
      source.indexOf('function maybeOpenWriteFailedFixture'),
      source.indexOf('function maybeOpenWriteFailedFixture') + 260,
    );

    expect(fixtureBlock).toContain("fixture === 'write-failed'");
    expect(fixtureBlock).toContain('seedWriteFailedDevFixture');
    expect(fixtureBlock).not.toContain('writeToRadio');
  });

  it('uses AppPage for the Radio page frame', () => {
    const board = readFileSync(new URL('../../app/components/RadioBoard.vue', import.meta.url), 'utf8');

    expect(board).toMatch(/<AppPage[^>]*page="radio"/);
    expect(board).toContain('body="fill"');
    expect(board).toContain(':scrolled="scrolled"');
    expect(board).not.toContain('<AppPageHeader');
    expect(board).toContain('#breadcrumb');
    expect(board).not.toContain('radio-open-pills-toolbar');
    expect(board).not.toContain('<ContentToolbar');
    expect(board).not.toContain('#nav');
    expect(board).toContain('RADIO_PAGE_HELP');
    expect(board).toContain(':help="RADIO_PAGE_HELP"');
    expect(board).not.toMatch(/<p[^>]*>[^<]*Open a saved radio to read/);
  });

  it('wires new radio from the board without preferences links', () => {
    const board = readFileSync(new URL('../../app/components/RadioBoard.vue', import.meta.url), 'utf8');
    const prefs = readFileSync(new URL('../../app/components/SavedRadiosPreference.vue', import.meta.url), 'utf8');

    expect(board).not.toContain('Add radios in Preferences');
    expect(board).not.toContain('Open radio preferences');
    expect(board).toContain('<SavedRadioEditor');
    expect(board).toContain('useAddSavedRadio');
    expect(board).toContain('label="New radio"');
    expect(board).toContain('openSavedRadioIds: persistedBoardOpenIds(cards.value)');
    expect(board).not.toContain('addRadio(');
    expect(prefs).toContain('useAddSavedRadio');
    expect(prefs).not.toContain('addRadio(');

    const openNew = board.slice(board.indexOf('function openNewRadio'), board.indexOf('function openNewRadio') + 220);
    expect(openNew).toContain('configurations.value.length === 0');
    expect(openNew).toContain('openModulesInstall()');
  });
});

describe('RadioBoard Save radio wiring', () => {
  const boardPath = new URL('../../app/components/RadioBoard.vue', import.meta.url);
  const workspacePath = new URL('../../app/components/RadioWorkspace.vue', import.meta.url);

  it('wires Save radio on guest cards', () => {
    const board = readFileSync(boardPath, 'utf8');
    const card = readFileSync(new URL('../../app/components/RadioCard.vue', import.meta.url), 'utf8');
    const workspace = readFileSync(workspacePath, 'utf8');

    expect(workspace).toContain("'Save memory file'");
    expect(workspace).toContain('aria-label="Save memory file"');
    expect(board).toContain('promoteGuestCard(');
    expect(board).toContain('addSavedRadio(draft, stationAntennaIds, { id })');
    expect(board).toContain('@save-radio');
    expect(board).toContain('RadioBoardWorkspace');
    expect(workspace).toContain('guest');
    expect(board).toContain('lock-model');
    expect(card).not.toContain('Not saved');
    expect(card).toContain('label="Save radio"');
    expect(card).toContain('size="md"');
    expect(card).toContain('color="primary"');
    expect(card).toContain('variant="solid"');
    expect(card).toContain('class="flex min-w-0 flex-1 items-center gap-2 overflow-hidden"');
    expect(card).toMatch(/<div class="min-w-0">\s*\n\s*<p class="truncate text-sm font-semibold/);

    const guestSave = sliceFunction(board, 'function onGuestRadioSave');
    expect(guestSave).toContain('promoteGuestCard(id)');
    expect(guestSave).not.toContain('clearCardSession');
  });

  it('clears savingGuestCardId when the Save radio editor closes', () => {
    const board = readFileSync(boardPath, 'utf8');
    const saveRadioOpen = board.slice(
      board.indexOf('const saveRadioOpen = computed'),
      board.indexOf('function onGuestRadioSave'),
    );

    expect(saveRadioOpen).toContain('if (!open)');
    expect(saveRadioOpen).toContain('savingGuestCardId.value = undefined');
  });

  it('closes the editor on Cancel via saveRadioOpen', () => {
    const savingGuestCardId = shallowRef<string | undefined>('guest-1');
    const savingGuest = computed(() => (savingGuestCardId.value ? { name: 'HT' } : undefined));
    const saveRadioOpen = computed({
      get: () => savingGuest.value !== undefined,
      set: (open: boolean) => {
        if (!open) {
          savingGuestCardId.value = undefined;
        }
      },
    });

    expect(saveRadioOpen.value).toBe(true);
    saveRadioOpen.value = false;
    expect(savingGuestCardId.value).toBeUndefined();
    expect(saveRadioOpen.value).toBe(false);
  });
});

describe('addRadioMenuItems', () => {
  const sample = (id: string, name: string): SavedRadio => ({
    id,
    name,
    manufacturer: 'Baofeng',
    model: 'baofeng-uv5r',
    serialPort: '/dev/ttyUSB0',
    createdAt: 1,
    updatedAt: 1,
  });

  it('shows only New radio when no radios are saved', () => {
    const onNew = vi.fn();
    const groups = addRadioMenuItems({
      radios: [],
      openSavedRadioIds: [],
      modelLabel: () => 'UV-5R',
      onOpen: vi.fn(),
      onNew,
    });

    expect(groups).toHaveLength(1);
    expect(groups[0]).toEqual([{ label: 'New radio…', icon: 'i-lucide-plus', onSelect: onNew }]);
    const serialized = JSON.stringify(groups);
    expect(serialized).not.toContain('Add radios in Preferences');
  });

  it('lists closed saved radios then New radio', () => {
    const onOpen = vi.fn();
    const onNew = vi.fn();
    const groups = addRadioMenuItems({
      radios: [sample('a', 'Alpha'), sample('b', 'Beta')],
      openSavedRadioIds: ['a'],
      modelLabel: (radio) => `Model ${radio.name}`,
      onOpen,
      onNew,
    });

    expect(groups).toHaveLength(2);
    expect(groups[0]).toHaveLength(1);
    expect(groups[0][0]).toMatchObject({ label: 'Beta', description: 'Model Beta' });
    groups[0][0].onSelect?.({} as never);
    expect(onOpen).toHaveBeenCalledWith('b');
    expect(groups[1][0]).toMatchObject({ label: 'New radio…', icon: 'i-lucide-plus' });
    groups[1][0].onSelect?.({} as never);
    expect(onNew).toHaveBeenCalled();
  });

  it('shows every saved radio is open with New radio below', () => {
    const groups = addRadioMenuItems({
      radios: [sample('a', 'Alpha')],
      openSavedRadioIds: ['a'],
      modelLabel: () => 'UV-5R',
      onOpen: vi.fn(),
      onNew: vi.fn(),
    });

    expect(groups[0][0]).toMatchObject({ label: 'Every saved radio is open', disabled: true });
    expect(groups[1][0]).toMatchObject({ label: 'New radio…' });
  });

  it('does not treat a guest card as an open saved radio', () => {
    const onOpen = vi.fn();
    const groups = addRadioMenuItems({
      radios: [sample('saved-1', 'HT')],
      openSavedRadioIds: persistedBoardOpenIds([
        { guest: { name: 'HT', manufacturer: 'Baofeng', model: 'baofeng-uv5r', serialPort: '/dev/ttyUSB0' } },
      ]),
      modelLabel: () => 'UV-5R',
      onOpen,
      onNew: vi.fn(),
    });

    expect(groups[0]).toHaveLength(1);
    groups[0][0].onSelect?.({} as never);
    expect(onOpen).toHaveBeenCalledWith('saved-1');
  });
});
