import { describe, expect, it } from 'vitest';
import { driverPageStatusLine } from '../../app/utils/driver-page-status.ts';

describe('driver page status', () => {
  it('should describe the loaded module or the empty state', () => {
    expect(driverPageStatusLine('', '')).toBe('No module loaded');
    expect(driverPageStatusLine('TH-D74', '')).toBe('TH-D74');
    expect(driverPageStatusLine('TH-D74', '3')).toBe('TH-D74 · v3');
  });
});
