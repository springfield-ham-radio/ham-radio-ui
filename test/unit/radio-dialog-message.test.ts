import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  radioDialogMessage,
  radioMemoryPortHint,
} from '../../app/utils/radio-dialog-message.ts';
import type { Radio } from '@springfield/ham-radio-api';

const configWithMessages: Pick<Radio, 'readMessage' | 'writeMessage' | 'catMessage'> = {
  readMessage: {
    title: 'Read title',
    body: 'Read\nbody',
    severity: 'info',
  },
  writeMessage: {
    title: 'Write title',
    body: 'Write body',
    severity: 'warning',
  },
  catMessage: {
    title: 'CAT title',
    body: 'CAT body',
    severity: 'info',
  },
};

describe('radioDialogMessage', () => {
  it('returns undefined when the config or field is missing', () => {
    expect(radioDialogMessage(undefined, 'read')).toBeUndefined();
    expect(radioDialogMessage({}, 'read')).toBeUndefined();
    expect(radioDialogMessage({ readMessage: configWithMessages.readMessage }, 'write')).toBeUndefined();
    expect(radioDialogMessage({ readMessage: configWithMessages.readMessage }, 'cat')).toEqual({
      title: 'Read title',
      body: 'Read\nbody',
      color: 'info',
      icon: 'i-lucide-info',
    });
  });

  it('maps read and write messages independently', () => {
    expect(radioDialogMessage(configWithMessages, 'read')).toEqual({
      title: 'Read title',
      body: 'Read\nbody',
      color: 'info',
      icon: 'i-lucide-info',
    });
    expect(radioDialogMessage(configWithMessages, 'write')).toEqual({
      title: 'Write title',
      body: 'Write body',
      color: 'warning',
      icon: 'i-lucide-triangle-alert',
    });
  });

  it('uses catMessage when present and falls back to readMessage for cat', () => {
    expect(radioDialogMessage(configWithMessages, 'cat')).toEqual({
      title: 'CAT title',
      body: 'CAT body',
      color: 'info',
      icon: 'i-lucide-info',
    });
    expect(
      radioDialogMessage({ readMessage: { title: 'Read only for CAT' } }, 'cat'),
    ).toEqual({
      title: 'Read only for CAT',
      color: 'info',
      icon: 'i-lucide-info',
    });
  });

  it('omits body when the driver message has no body', () => {
    expect(radioDialogMessage({ readMessage: { title: 'Use the body PC port.' } }, 'read')).toEqual({
      title: 'Use the body PC port.',
      color: 'info',
      icon: 'i-lucide-info',
    });
    expect(radioDialogMessage({ readMessage: { title: 'Use the body PC port.' } }, 'read')?.body).toBeUndefined();
  });

  it('defaults severity to info', () => {
    expect(
      radioDialogMessage(
        {
          readMessage: { title: 'T', body: 'B' },
        },
        'read',
      )?.color,
    ).toBe('info');
  });
});

describe('radioMemoryPortHint', () => {
  it('uses the read title when body is omitted', () => {
    expect(radioMemoryPortHint({ readMessage: { title: 'Use the body PC port.' } })).toBe(
      'Use the body PC port.',
    );
  });

  it('uses the first sentence or line of read body when present', () => {
    expect(
      radioMemoryPortHint({
        readMessage: {
          title: 'Micro-USB programming port',
          body: 'Use the micro-USB data port.\nNot the Kenwood charging-only cable.',
        },
      }),
    ).toBe('Use the micro-USB data port.');
  });

  it('falls back to generic wording when readMessage is missing', () => {
    expect(radioMemoryPortHint(undefined)).toBe(
      'Used when you connect. You can pick a different port at that time.',
    );
    expect(radioMemoryPortHint({})).toBe(
      'Used when you connect. You can pick a different port at that time.',
    );
  });
});

describe('dialog wiring', () => {
  it('passes setup alerts into port and direct read dialogs above the serial port', () => {
    const portDialog = readFileSync('app/components/RadioPortDialog.vue', 'utf8');
    const readDialog = readFileSync('app/components/RadioReadDialog.vue', 'utf8');
    const writeDialog = readFileSync('app/components/RadioWriteDialog.vue', 'utf8');
    const directRead = readFileSync('app/components/RadioDirectReadDialog.vue', 'utf8');
    const connectionDialog = readFileSync('app/components/RadioConnectionDialog.vue', 'utf8');
    const radioCat = readFileSync('app/components/RadioCat.vue', 'utf8');
    const sessionControl = readFileSync('app/components/RadioCardSessionControl.vue', 'utf8');
    const savedEditor = readFileSync('app/components/SavedRadioEditor.vue', 'utf8');

    expect(portDialog).toContain('setupAlert');
    expect(radioCat).toContain(':setup-alert="catSetupAlert"');
    expect(sessionControl).toContain(':setup-alert="catSetupAlert"');
    expect(savedEditor).toContain('radioMemoryPortHint');
    expect(portDialog).toContain('v-if="setupAlert.body"');
    expect(portDialog).toContain('whitespace-pre-line');
    expect(readDialog).toContain(':setup-alert="setupAlert"');
    expect(writeDialog).toContain(':setup-alert="setupAlert"');
    expect(directRead).toContain('radioDialogMessage');
    expect(directRead).toContain('v-if="setupAlert.body"');
    expect(connectionDialog).toContain("radioDialogMessage(selectedConfig.value, 'cat')");
    expect(connectionDialog).toContain('v-if="setupAlert.body"');

    const reviewIndex = portDialog.indexOf('name="review"');
    const setupAlertBlock = portDialog.indexOf('v-if="setupAlert"');
    const serialIndex = portDialog.indexOf('label="Serial port"');
    expect(setupAlertBlock).toBeGreaterThan(reviewIndex);
    expect(serialIndex).toBeGreaterThan(setupAlertBlock);

    const warningIndex = portDialog.indexOf('v-if="warningTitle"');
    expect(warningIndex).toBeLessThan(reviewIndex);
  });
});