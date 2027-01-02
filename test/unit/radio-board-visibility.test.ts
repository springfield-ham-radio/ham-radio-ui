import { describe, expect, it } from 'vitest';
import {
  canHideCard,
  migrateSplitToVisibility,
  pruneSoloRestoreIds,
  reconcileHiddenIds,
  soloEyeToggle,
  visibleCardIds,
} from '../../app/utils/radio-board-visibility.ts';

describe('radio board visibility', () => {
  it('migrates legacy split panes into hidden ids', () => {
    expect(migrateSplitToVisibility(['a', 'b', 'c'], 'a', 'b')).toEqual(['c']);
  });

  it('keeps at least one visible pane', () => {
    expect(reconcileHiddenIds(['a', 'b'], ['a', 'b'], 'b')).toEqual(['a']);
  });

  it('prevents hiding the last visible pane', () => {
    expect(canHideCard('a', ['a'], [])).toBe(false);
    expect(canHideCard('a', ['a', 'b'], [])).toBe(true);
  });

  it('solo eye toggle restores prior hidden set', () => {
    const first = soloEyeToggle('b', ['a', 'b', 'c'], ['c'], null);
    expect(visibleCardIds(['a', 'b', 'c'], first.hiddenIds)).toEqual(['b']);
    expect(first.soloRestoreIds).toEqual(['c']);

    const restored = soloEyeToggle('b', ['a', 'b', 'c'], first.hiddenIds, first.soloRestoreIds);
    expect(restored.hiddenIds).toEqual(['c']);
    expect(restored.soloRestoreIds).toBeNull();
    expect(visibleCardIds(['a', 'b', 'c'], restored.hiddenIds)).toEqual(['a', 'b']);
  });

  it('solo from all-visible saves an empty restore list and second solo click shows all panes', () => {
    const first = soloEyeToggle('b', ['a', 'b', 'c'], [], null);
    expect(visibleCardIds(['a', 'b', 'c'], first.hiddenIds)).toEqual(['b']);
    expect(first.soloRestoreIds).toEqual([]);

    const restored = soloEyeToggle('b', ['a', 'b', 'c'], first.hiddenIds, first.soloRestoreIds);
    expect(restored.soloRestoreIds).toBeNull();
    expect(restored.hiddenIds).toEqual([]);
    expect(visibleCardIds(['a', 'b', 'c'], restored.hiddenIds)).toEqual(['a', 'b', 'c']);
  });

  it('pruneSoloRestoreIds keeps empty restore lists', () => {
    expect(pruneSoloRestoreIds([], ['a', 'b'])).toEqual([]);
    expect(pruneSoloRestoreIds(null, ['a'])).toBeNull();
  });
});
