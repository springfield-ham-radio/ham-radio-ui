import { describe, expect, it } from 'vitest';
import { driverWriteSupport } from '../../app/utils/driver-write-capability.ts';

describe('driver write capability', () => {
  it('should treat memoryWrite false as read-only even when write steps exist', () => {
    expect(
      driverWriteSupport({
        capabilities: { memoryWrite: false },
        writeMemory: [{ write: 'x' }],
      }),
    ).toEqual({ supported: false, reason: 'read-only' });
  });

  it('should treat an empty writeMemory list as unsupported', () => {
    expect(driverWriteSupport({ writeMemory: [] })).toEqual({ supported: false, reason: 'no-steps' });
  });
});
