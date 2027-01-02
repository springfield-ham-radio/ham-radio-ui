import { WebviewWindow } from '@tauri-apps/api/webviewWindow';
import { isTauriRuntime } from '~/utils/radio-memory-file-io';
import {
  publishRadioPopoutCard,
} from '~/utils/radio-popout-sync';

export const RADIO_POPOUT_WINDOW_LABEL_PREFIX = 'radio-popout-';

export function radioPopoutWindowLabel(cardId: string): string {
  return `${RADIO_POPOUT_WINDOW_LABEL_PREFIX}${cardId}`;
}

export function radioPopoutUrl(cardId: string): string {
  const params = new URLSearchParams({ popout: cardId });
  return `${window.location.origin}/?${params.toString()}`;
}

let opening = false;

export async function openRadioPopoutWindow(cardId: string, title: string): Promise<void> {
  if (opening || !import.meta.client) {
    return;
  }

  opening = true;

  try {
    const { cardById } = useRadioBoard();
    const { primePopoutSync } = useRadio();
    const card = cardById(cardId);

    if (card) {
      publishRadioPopoutCard(card);
    }

    primePopoutSync(cardId);

    const label = radioPopoutWindowLabel(cardId);
    const url = radioPopoutUrl(cardId);

    if (isTauriRuntime()) {
      const existing = await WebviewWindow.getByLabel(label);

      if (existing) {
        await existing.setFocus().catch(() => undefined);
        return;
      }

      new WebviewWindow(label, {
        url,
        title,
        width: 1100,
        height: 820,
        center: true,
        resizable: true,
        decorations: true,
      });

      return;
    }

    const popup = window.open(url, label, 'width=1100,height=820');

    if (!popup) {
      throw new Error('Allow pop-ups to open a radio in a separate window.');
    }
  } finally {
    opening = false;
  }
}
