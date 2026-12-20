import { describe, expect, it } from 'vitest';
import {
  planOpenRadioBySidebarIndex,
  planOpenRadioCycle,
  type RadioBoardShortcutContext,
} from '../../app/utils/radio-board-open-shortcuts.ts';

function ctx(partial: Partial<RadioBoardShortcutContext> & Pick<RadioBoardShortcutContext, 'cardIds'>): RadioBoardShortcutContext {
  return {
    layout: 'single',
    split: { focus: 'left' },
    ...partial,
  };
}

describe('radio board open shortcuts', () => {
  it('no-ops for out-of-range sidebar indices', () => {
    expect(planOpenRadioBySidebarIndex(ctx({ cardIds: ['a'] }), 0).kind).toBe('noop');
    expect(planOpenRadioBySidebarIndex(ctx({ cardIds: ['a'] }), 10).kind).toBe('noop');
    expect(planOpenRadioBySidebarIndex(ctx({ cardIds: ['a'] }), 2).kind).toBe('noop');
  });

  it('focuses a card in single layout', () => {
    const plan = planOpenRadioBySidebarIndex(ctx({ cardIds: ['a', 'b'], focusedCardId: 'a' }), 2);
    expect(plan).toEqual({ kind: 'activate', cardId: 'b', navigateToRadioPage: true });
  });

  it('focuses the other split pane when the radio is already visible', () => {
    const plan = planOpenRadioBySidebarIndex(
      ctx({
        cardIds: ['a', 'b', 'c'],
        layout: 'split',
        split: { leftId: 'a', rightId: 'b', focus: 'left' },
      }),
      2,
    );

    expect(plan).toEqual({
      kind: 'activate',
      cardId: 'b',
      navigateToRadioPage: true,
      focusSplitPane: 'right',
    });
  });

  it('loads into the focused pane when the radio is not visible in split view', () => {
    const plan = planOpenRadioBySidebarIndex(
      ctx({
        cardIds: ['a', 'b', 'c'],
        layout: 'split',
        split: { leftId: 'a', rightId: 'b', focus: 'left' },
      }),
      3,
    );

    expect(plan.kind).toBe('activate');
    if (plan.kind !== 'activate') {
      return;
    }

    expect(plan.cardId).toBe('c');
    expect(plan.splitAssignment).toEqual({ leftId: 'c', rightId: 'b', focus: 'left' });
    expect(plan.focusSplitPane).toBeUndefined();
  });

  it('cycles open radios with wrap-around in split view without duplicating panes', () => {
    const context = ctx({
      cardIds: ['a', 'b'],
      layout: 'split',
      split: { leftId: 'a', rightId: 'b', focus: 'left' },
    });

    expect(planOpenRadioCycle(context, 'next')).toEqual({
      kind: 'activate',
      cardId: 'b',
      navigateToRadioPage: true,
      focusSplitPane: 'right',
    });

    expect(planOpenRadioCycle(context, 'prev')).toEqual({
      kind: 'activate',
      cardId: 'b',
      navigateToRadioPage: true,
      focusSplitPane: 'right',
    });
  });

  it('no-ops cycle when fewer than two radios are open', () => {
    expect(planOpenRadioCycle(ctx({ cardIds: ['a'] }), 'next').kind).toBe('noop');
    expect(planOpenRadioCycle(ctx({ cardIds: [] }), 'prev').kind).toBe('noop');
  });

  it('advances to a third radio into the focused pane in split view', () => {
    const plan = planOpenRadioCycle(
      ctx({
        cardIds: ['a', 'b', 'c'],
        layout: 'split',
        split: { leftId: 'a', rightId: 'b', focus: 'right' },
      }),
      'next',
    );

    expect(plan.kind).toBe('activate');
    if (plan.kind !== 'activate') {
      return;
    }

    expect(plan.cardId).toBe('c');
    expect(plan.splitAssignment).toEqual({ leftId: 'a', rightId: 'c', focus: 'right' });
  });
});
