// @vitest-environment happy-dom
import { effectScope } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetUtcClockNowForTests, useUtcClockNow } from '../../app/composables/useUtcClockNow.ts';

describe('useUtcClockNow', () => {
  beforeEach(() => {
    resetUtcClockNowForTests();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    vi.setSystemTime(Date.UTC(2026, 11, 28, 16, 44, 12, 300));
  });

  afterEach(() => {
    resetUtcClockNowForTests();
    vi.useRealTimers();
  });

  it('should align the first tick to the next whole second with a small buffer', () => {
    const start = Date.now();
    const scope = effectScope();
    const clock = scope.run(() => useUtcClockNow())!;

    expect(clock.now.value).toBe(start);
    expect(vi.getTimerCount()).toBe(1);

    vi.advanceTimersByTime(704);
    expect(clock.now.value).toBe(start);

    vi.advanceTimersByTime(1);
    expect(clock.now.value).toBe(start + 705);
    expect(vi.getTimerCount()).toBe(1);

    vi.advanceTimersByTime(1000);
    expect(clock.now.value).toBe(start + 1705);

    scope.stop();
  });

  it('should make release idempotent per subscriber', () => {
    const first = useUtcClockNow();
    useUtcClockNow();

    first.release();
    first.release();
    expect(vi.getTimerCount()).toBe(1);
  });

  it('should share one timer across subscribers until the last scope disposes', () => {
    const scopeA = effectScope();
    const scopeB = effectScope();

    scopeA.run(() => useUtcClockNow());
    scopeB.run(() => useUtcClockNow());
    expect(vi.getTimerCount()).toBe(1);

    scopeB.stop();
    expect(vi.getTimerCount()).toBe(1);

    scopeA.stop();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('should pause on hidden visibility and resume on visible', () => {
    const scope = effectScope();
    const clock = scope.run(() => useUtcClockNow())!;

    expect(vi.getTimerCount()).toBe(1);

    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => 'hidden',
    });
    document.dispatchEvent(new Event('visibilitychange'));
    expect(vi.getTimerCount()).toBe(0);

    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => 'visible',
    });
    vi.setSystemTime(Date.UTC(2026, 11, 28, 16, 50, 0, 100));
    document.dispatchEvent(new Event('visibilitychange'));
    expect(clock.now.value).toBe(Date.UTC(2026, 11, 28, 16, 50, 0, 100));
    expect(vi.getTimerCount()).toBe(1);

    scope.stop();
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      writable: true,
      value: 'visible',
    });
  });
});