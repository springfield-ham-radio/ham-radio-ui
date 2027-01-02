import { describe, expect, it } from 'vitest';
import { reorderCardIds, reorderPlaceAfter } from '../../app/utils/radio-board-reorder.ts';

describe('reorderCardIds', () => {
  it('places the dragged card after the target when moving down', () => {
    expect(reorderCardIds(['radio-a', 'radio-b'], 'radio-a', 'radio-b', true)).toEqual(['radio-b', 'radio-a']);
    expect(reorderPlaceAfter(['radio-a', 'radio-b'], 'radio-a', 'radio-b')).toBe(true);
  });

  it('places the dragged card before the target when moving up', () => {
    expect(reorderCardIds(['radio-a', 'radio-b'], 'radio-b', 'radio-a', false)).toEqual(['radio-b', 'radio-a']);
    expect(reorderPlaceAfter(['radio-a', 'radio-b'], 'radio-b', 'radio-a')).toBe(false);
  });

  it('moves the first card to the end when dragging onto the last slot', () => {
    const order = ['a', 'b', 'c'];
    expect(reorderPlaceAfter(order, 'a', 'c')).toBe(true);
    expect(reorderCardIds(order, 'a', 'c', true)).toEqual(['b', 'c', 'a']);
  });

  it('moves the last card to the start when dragging onto the first slot', () => {
    const order = ['a', 'b', 'c'];
    expect(reorderPlaceAfter(order, 'c', 'a')).toBe(false);
    expect(reorderCardIds(order, 'c', 'a', false)).toEqual(['c', 'a', 'b']);
  });
});
