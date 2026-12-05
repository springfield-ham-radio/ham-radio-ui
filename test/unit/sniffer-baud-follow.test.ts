import { readFileSync } from 'node:fs';
import { computed } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearSnifferBaudFollow,
  followSnifferBaud,
  isSnifferBaudApiUnsupported,
  registerSnifferBaudFollow,
  snifferBaudFollowActive,
} from '../../app/utils/sniffer-baud-follow.ts';

describe('sniffer baud follow wiring', () => {
  it('registers follow from the Sniffer tab and clears on session end', () => {
    const sniffer = readFileSync('app/components/RadioSniffer.vue', 'utf8');
    const capture = readFileSync('app/composables/useSnifferCapture.ts', 'utf8');

    expect(sniffer).toContain('registerSnifferBaudFollow');
    expect(sniffer).toContain('registerLocalBaudFollow(pairStatus.vendorPath');
    expect(capture).toContain('clearSnifferBaudFollow');
  });
});

describe('followSnifferBaud', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    clearSnifferBaudFollow();
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockReset();
  });

  afterEach(() => {
    clearSnifferBaudFollow();
    vi.unstubAllGlobals();
  });

  it('should not call fetch without registration or for unrelated paths', async () => {
    await followSnifferBaud('/dev/cu.radio', 57600);
    expect(fetchMock).not.toHaveBeenCalled();

    registerSnifferBaudFollow({
      baseUrl: 'http://127.0.0.1:3010',
      vendorPath: '/install/ports/vendor',
      startBaudRate: 9600,
      snifferVersion: '0.2.0',
    });

    await followSnifferBaud('/dev/cu.other', 57600);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('should normalize Windows COM paths and canonical aliases', async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ radioBaudRate: 57600 }), { status: 200 }),
    );

    registerSnifferBaudFollow({
      baseUrl: 'http://127.0.0.1:3010',
      vendorPath: 'COM20',
      canonicalPath: '/dev/ttys001',
      startBaudRate: 9600,
      snifferVersion: '0.2.0',
    });

    await followSnifferBaud('\\\\.\\COM20', 57600);
    await followSnifferBaud('/dev/ttys001', 57600);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    const body = JSON.parse(String(fetchMock.mock.calls[0]![1]?.body));
    expect(body).toEqual({ port: 'both', baudRate: 57600 });
  });

  it('should throw on 404 when the requested baud differs from the start rate', async () => {
    registerSnifferBaudFollow({
      baseUrl: 'http://127.0.0.1:3010',
      vendorPath: '/install/ports/vendor',
      startBaudRate: 9600,
      snifferVersion: '0.2.0',
    });

    fetchMock.mockResolvedValue(new Response('', { status: 404 }));

    await expect(followSnifferBaud('/install/ports/vendor', 57600)).rejects.toThrow(/needs 0\.2\.0/);
  });

  it('should flip baudApiUnsupported reactively after a 404 from the baud API', async () => {
    registerSnifferBaudFollow({
      baseUrl: 'http://127.0.0.1:3010',
      vendorPath: '/install/ports/vendor',
      startBaudRate: 9600,
      snifferVersion: '0.1.1',
    });

    const showAlert = computed(() => isSnifferBaudApiUnsupported());
    expect(showAlert.value).toBe(false);

    fetchMock.mockResolvedValue(new Response('', { status: 404 }));
    await expect(followSnifferBaud('/install/ports/vendor', 57600)).rejects.toThrow(/needs 0\.2\.0/);
    expect(showAlert.value).toBe(true);

    clearSnifferBaudFollow();
    expect(showAlert.value).toBe(false);
  });

  it('should allow 404 when the requested baud matches the known radio rate', async () => {
    registerSnifferBaudFollow({
      baseUrl: 'http://127.0.0.1:3010',
      vendorPath: '/install/ports/vendor',
      startBaudRate: 9600,
      snifferVersion: '0.2.0',
    });

    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ radioBaudRate: 57600 }), { status: 200 }),
    );
    await followSnifferBaud('/install/ports/vendor', 57600);

    fetchMock.mockResolvedValue(new Response('', { status: 404 }));
    await followSnifferBaud('/install/ports/vendor', 57600);
  });

  it('should call the baud API even when health reports 0.1.1', async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ radioBaudRate: 57600 }), { status: 200 }),
    );

    registerSnifferBaudFollow({
      baseUrl: 'http://127.0.0.1:3010',
      vendorPath: '/install/ports/vendor',
      startBaudRate: 9600,
      snifferVersion: '0.1.1',
    });

    await followSnifferBaud('/install/ports/vendor', 57600);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('should map 409 and 500 to clear errors', async () => {
    registerSnifferBaudFollow({
      baseUrl: 'http://127.0.0.1:3010',
      vendorPath: '/install/ports/vendor',
      startBaudRate: 9600,
      snifferVersion: '0.2.0',
    });

    fetchMock.mockResolvedValue(new Response('', { status: 409 }));
    await expect(followSnifferBaud('/install/ports/vendor', 57600)).rejects.toThrow(/Start capture/);

    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ statusMessage: 'ioctl failed' }), { status: 500 }),
    );
    await expect(followSnifferBaud('/install/ports/vendor', 57600)).rejects.toThrow(/ioctl failed/);
  });

  it('should time out when the baud request does not complete', async () => {
    vi.useFakeTimers();

    registerSnifferBaudFollow({
      baseUrl: 'http://127.0.0.1:3010',
      vendorPath: '/install/ports/vendor',
      startBaudRate: 9600,
      snifferVersion: '0.2.0',
    });

    fetchMock.mockImplementation(
      (_input, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new DOMException('The operation was aborted.', 'AbortError'));
          });
        }),
    );

    const pending = followSnifferBaud('/install/ports/vendor', 57600, { reason: 'open' });
    const rejection = expect(pending).rejects.toThrow(/before open within 3s/);
    await vi.advanceTimersByTimeAsync(3001);
    await rejection;
    vi.useRealTimers();
  });

  it('should treat Windows COM paths as case-insensitive without lowercasing Unix paths', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ radioBaudRate: 57600 }), { status: 200 }));

    registerSnifferBaudFollow({
      baseUrl: 'http://127.0.0.1:3010',
      vendorPath: '/dev/ttyS000',
      startBaudRate: 9600,
    });

    await followSnifferBaud('/dev/ttys000', 57600);
    expect(fetchMock).not.toHaveBeenCalled();

    registerSnifferBaudFollow({
      baseUrl: 'http://127.0.0.1:3010',
      vendorPath: 'COM20',
      startBaudRate: 9600,
    });

    await followSnifferBaud('\\\\.\\com20', 57600);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('should clear active registration', () => {
    registerSnifferBaudFollow({
      baseUrl: 'http://127.0.0.1:3010',
      vendorPath: '/install/ports/vendor',
      startBaudRate: 9600,
    });
    expect(snifferBaudFollowActive()).toBe(true);
    clearSnifferBaudFollow();
    expect(snifferBaudFollowActive()).toBe(false);
  });
});