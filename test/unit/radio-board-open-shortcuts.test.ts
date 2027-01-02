import { describe, expect, it } from 'vitest';
import {
  planOpenRadioBySidebarIndex,
  planOpenRadioCycle,
  type RadioBoardShortcutContext,
} from '../../app/utils/radio-board-open-shortcuts.ts';

function ctx(partial: Partial<RadioBoardShortcutContext> & Pick<RadioBoardShortcutContext, 'cardIds'>): RadioBoardShortcutContext {
  return {
    hiddenIds: [],
    ...partial,
  };
}

describe('radio board open shortcuts', () => {
  it('no-ops for out-of-range sidebar indices', () => {
    expect(planOpenRadioBySidebarIndex(ctx({ cardIds: ['a'] }), 0).kind).toBe('noop');
    expect(planOpenRadioBySidebarIndex(ctx({ cardIds: ['a'] }), 10).kind).toBe('noop');
    expect(planOpenRadioBySidebarIndex(ctx({ cardIds: ['a'] }), 2).kind).toBe('noop');
  });

  it('unhides hidden radios and focuses with scroll', () => {
    const plan = planOpenRadioBySidebarIndex(
      ctx({ cardIds: ['a', 'b'], hiddenIds: ['b'], focusedCardId: 'a' }),
      2,
    );

    expect(plan).toEqual({
      kind: 'activate',
      cardId: 'b',
      navigateToRadioPage: true,
      hiddenIds: [],
      focusedCardId: 'b',
      scrollIntoView: true,
    });
  });

  it('cycles only visible radios with wrap-around', () => {
    const context = ctx({ cardIds: ['a', 'b', 'c'], hiddenIds: ['c'], focusedCardId: 'a' });

    expect(planOpenRadioCycle(context, 'next')).toEqual({
      kind: 'activate',
      cardId: 'b',
      navigateToRadioPage: true,
      focusedCardId: 'b',
      scrollIntoView: true,
    });

    expect(planOpenRadioCycle(ctx({ cardIds: ['a', 'b'], hiddenIds: ['a', 'b'] }), 'next').kind).toBe('noop');
  });
});
