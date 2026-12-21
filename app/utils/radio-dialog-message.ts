import type { Radio, RadioDialogMessage } from '@springfield/ham-radio-api';

export type RadioDialogMessageKind = 'read' | 'write' | 'cat';

export interface RadioDialogMessageAlert {
  title: string;
  body?: string;
  color: 'info' | 'warning';
  icon: string;
}

const GENERIC_MEMORY_PORT_HINT = 'Used when you connect. You can pick a different port at that time.';

function dialogMessageForKind(
  config: Pick<Radio, 'readMessage' | 'writeMessage' | 'catMessage'> | undefined | null,
  kind: RadioDialogMessageKind,
): RadioDialogMessage | undefined {
  if (!config) {
    return undefined;
  }

  if (kind === 'read') {
    return config.readMessage;
  }

  if (kind === 'write') {
    return config.writeMessage;
  }

  return config.catMessage ?? config.readMessage;
}

function firstSentenceOrLine(body: string): string {
  const firstLine = body.split('\n')[0]?.trim() ?? '';

  if (!firstLine) {
    return body.trim();
  }

  const sentenceEnd = firstLine.search(/[.!?](?:\s|$)/);

  if (sentenceEnd === -1) {
    return firstLine;
  }

  return firstLine.slice(0, sentenceEnd + 1).trim();
}

/** One-line form-field hint for saved-radio memory/programming serial port. */
export function radioMemoryPortHint(
  config: Pick<Radio, 'readMessage'> | undefined | null,
): string {
  const message = config?.readMessage;

  if (!message) {
    return GENERIC_MEMORY_PORT_HINT;
  }

  if (message.body === undefined) {
    return message.title;
  }

  return firstSentenceOrLine(message.body);
}

/** Map optional config read/write/CAT setup text to Nuxt UI UAlert props. */
export function radioDialogMessage(
  config: Pick<Radio, 'readMessage' | 'writeMessage' | 'catMessage'> | undefined | null,
  kind: RadioDialogMessageKind,
): RadioDialogMessageAlert | undefined {
  const message = dialogMessageForKind(config, kind);

  if (!message) {
    return undefined;
  }

  const severity = message.severity ?? 'info';
  const alert: RadioDialogMessageAlert = {
    title: message.title,
    color: severity === 'warning' ? 'warning' : 'info',
    icon: severity === 'warning' ? 'i-lucide-triangle-alert' : 'i-lucide-info',
  };

  if (message.body !== undefined) {
    alert.body = message.body;
  }

  return alert;
}