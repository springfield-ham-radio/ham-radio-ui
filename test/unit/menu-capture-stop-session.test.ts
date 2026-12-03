import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ref } from 'vue';

import type { MenuCaptureSessionState } from '../../app/utils/menu-capture';
import { menuCaptureStopExportAllowed } from '../../app/utils/menu-capture-restore';
import { menuCaptureExportFileName } from '../../app/utils/menu-capture-export';
import {
  openMenuCaptureStopDialogAfterWrite,
  openMenuCaptureStopDialogIfRequested,
  requestMenuCaptureStopSession,
} from '../../app/utils/menu-capture-stop-session';

const wizard = readFileSync(new URL('../../app/components/RadioMenuCapture.vue', import.meta.url), 'utf8');
const progressDialog = readFileSync(new URL('../../app/components/RadioProgressDialog.vue', import.meta.url), 'utf8');
const useMenuCapture = readFileSync(new URL('../../app/composables/useMenuCapture.ts', import.meta.url), 'utf8');

function minimalSession(overrides: Partial<MenuCaptureSessionState> = {}): MenuCaptureSessionState {
  return {
    sessionId: 's1',
    savedRadioId: 'radio-1',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    baselineReadAt: '',
    baselineSha256: '',
    baselineByteLength: 0,
    steps: [],
    ...overrides,
  };
}

describe('menuCaptureStopExportAllowed', () => {
  it('requires a baseline before stop export', () => {
    expect(menuCaptureStopExportAllowed(minimalSession())).toBe(false);
    expect(menuCaptureStopExportAllowed(minimalSession({ baselineByteLength: 128 }))).toBe(true);
  });
});

describe('menuCaptureExportFileName', () => {
  it('includes milliseconds in the stamp', () => {
    const name = menuCaptureExportFileName('Kenwood', 'TH-D74', new Date('2026-12-03T22:01:02.123Z'));
    expect(name).toBe('Kenwood_TH-D74_20261203T220102123.hmenucap');
  });
});

describe('requestMenuCaptureStopSession', () => {
  it('defers stop during an in-flight write', () => {
    const dialogOpen = ref(false);
    const stopAfterTransfer = ref(false);
    const openDialogWhenIdle = ref(false);

    requestMenuCaptureStopSession({
      captureBusy: true,
      progressOpen: true,
      progressKind: 'write',
      cancelTransfer: () => {
        throw new Error('cancelTransfer must not run');
      },
      dialogOpen,
      stopAfterTransfer,
      openDialogWhenIdle,
    });

    expect(stopAfterTransfer.value).toBe(true);
    expect(dialogOpen.value).toBe(false);
    expect(openDialogWhenIdle.value).toBe(false);
  });

  it('cancels capture reads and opens the dialog when idle', () => {
    const dialogOpen = ref(false);
    const stopAfterTransfer = ref(false);
    const openDialogWhenIdle = ref(false);
    let canceled = false;

    requestMenuCaptureStopSession({
      captureBusy: true,
      progressOpen: true,
      progressKind: 'capture',
      cancelTransfer: () => {
        canceled = true;
      },
      dialogOpen,
      stopAfterTransfer,
      openDialogWhenIdle,
    });

    expect(canceled).toBe(true);
    expect(openDialogWhenIdle.value).toBe(true);
    expect(dialogOpen.value).toBe(false);

    openMenuCaptureStopDialogIfRequested({
      wasBusy: true,
      captureBusy: false,
      openDialogWhenIdle,
      dialogOpen,
    });

    expect(dialogOpen.value).toBe(true);
    expect(openDialogWhenIdle.value).toBe(false);
  });

  it('opens the dialog after a deferred write', () => {
    const dialogOpen = ref(false);
    const stopAfterTransfer = ref(true);

    openMenuCaptureStopDialogAfterWrite({ stopAfterTransfer, dialogOpen });

    expect(dialogOpen.value).toBe(true);
    expect(stopAfterTransfer.value).toBe(false);
  });
});

describe('menu capture stop session UI', () => {
  it('exposes one global Stop session control without captureBusy gate', () => {
    expect(wizard.match(/@click="onStopSessionClick"/g) ?? []).toHaveLength(1);
    const headerStop = wizard.match(
      /<UButton\s+label="Stop session"[\s\S]*?@click="onStopSessionClick"\s*\/>/,
    )?.[0];
    expect(headerStop).toBeDefined();
    expect(headerStop).not.toMatch(/:disabled/);
  });

  it('stop dialog does not discard via write helpers', () => {
    expect(wizard).toContain('label="Discard everything"');
    expect(wizard).toContain('label="Save to Downloads and stop"');
    expect(wizard).toContain('onStopDialogRestore');
    expect(wizard).not.toMatch(/onStopDiscardEverything[\s\S]*writeRadioImageForMenuCapture/);
    expect(wizard).not.toMatch(/onStopSaveToDownloads[\s\S]*writeRadioImageForMenuCapture/);
    expect(useMenuCapture).toContain('exportCaptureToDownloads');
    expect(useMenuCapture).toContain('saveMenuCaptureToDownloads');
  });

  it('progress overlay offers Stop session during menu capture transfers', () => {
    expect(progressDialog).toContain('onStopMenuCaptureSession');
    expect(progressDialog).toContain('requestMenuCaptureStopSession');
    expect(progressDialog).toContain('Stop session after write');
    expect(progressDialog).toContain('progressKind === \'write\'');
  });
});