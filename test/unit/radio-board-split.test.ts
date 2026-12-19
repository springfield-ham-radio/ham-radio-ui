import { describe, expect, it } from 'vitest';
import {
  assignCardToFocusedPane,
  cardIdInSplitPane,
  initialSplitFromFocused,
  reconcileSplitAssignment,
  splitPaneLabel,
} from '../../app/utils/radio-board-split.ts';

describe('radio board split', () => {
  it('labels panes for sidebar status text', () => {
    expect(splitPaneLabel('left')).toBe('Left pane');
    expect(splitPaneLabel('right')).toBe('Right pane');
  });

  it('assigns a radio to the focused pane without duplicating ids', () => {
    const next = assignCardToFocusedPane(
      { leftId: 'a', rightId: 'b', focus: 'right' },
      'c',
    );

    expect(next.rightId).toBe('c');
    expect(next.leftId).toBe('a');
    expect(cardIdInSplitPane('c', next)).toBe('right');
  });

  it('reconciles split panes when cards close', () => {
    const next = reconcileSplitAssignment(
      { leftId: 'gone', rightId: 'keep', focus: 'left' },
      ['keep'],
    );

    expect(next.leftId).toBe('keep');
    expect(next.rightId).toBeUndefined();
    expect(next.focus).toBe('left');
  });

  it('seeds split panes from the focused card', () => {
    expect(initialSplitFromFocused('b', ['a', 'b', 'c'])).toEqual({
      leftId: 'b',
      rightId: 'a',
      focus: 'left',
    });
  });
});
