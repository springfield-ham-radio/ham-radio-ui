import { describe, expect, it, vi } from 'vitest';
import { closeOpenRadioCard } from '../../app/utils/radio-card-close.ts';

describe('closeOpenRadioCard', () => {
  it('closes a clean card without prompting', async () => {
    const confirmDiscard = vi.fn();
    const clearCardSession = vi.fn();
    const closeCard = vi.fn();

    await closeOpenRadioCard('card-a', {
      memoryUnsaved: () => false,
      confirmDiscard,
      catPortForCard: () => undefined,
      disconnect: vi.fn(),
      clearCardSession,
      closeCard,
    });

    expect(confirmDiscard).not.toHaveBeenCalled();
    expect(clearCardSession).toHaveBeenCalledWith('card-a');
    expect(closeCard).toHaveBeenCalledWith('card-a');
  });

  it('keeps the card open when discard is canceled', async () => {
    const confirmDiscard = vi.fn(async () => false);
    const clearCardSession = vi.fn();
    const closeCard = vi.fn();

    await closeOpenRadioCard('card-a', {
      memoryUnsaved: () => true,
      confirmDiscard,
      catPortForCard: () => undefined,
      disconnect: vi.fn(),
      clearCardSession,
      closeCard,
    });

    expect(confirmDiscard).toHaveBeenCalledOnce();
    expect(clearCardSession).not.toHaveBeenCalled();
    expect(closeCard).not.toHaveBeenCalled();
  });

  it('closes the card after discard is confirmed', async () => {
    const confirmDiscard = vi.fn(async () => true);
    const clearCardSession = vi.fn();
    const closeCard = vi.fn();

    await closeOpenRadioCard('card-a', {
      memoryUnsaved: () => true,
      confirmDiscard,
      catPortForCard: () => undefined,
      disconnect: vi.fn(),
      clearCardSession,
      closeCard,
    });

    expect(clearCardSession).toHaveBeenCalledWith('card-a');
    expect(closeCard).toHaveBeenCalledWith('card-a');
  });
});

