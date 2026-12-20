import { describe, expect, it } from 'vitest';
import {
  canHideCard,
  migrateSplitToVisibility,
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
    const first = soloEyeToggle('b', ['a', 'b', 'c'], ['c'], undefined);
    expect(visibleCardIds(['a', 'b', 'c'], first.hiddenIds)).toEqual(['b']);
    expect(first.soloRestoreIds).toEqual(['c']);

    const restored = soloEyeToggle('b', ['a', 'b', 'c'], first.hiddenIds, first.soloRestoreIds);
    expect(restored.hiddenIds).toEqual(['c']);
    expect(visibleCardIds(['a', 'b', 'c'], restored.hiddenIds)).toEqual(['a', 'b']);
  });
});