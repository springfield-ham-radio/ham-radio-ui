export interface DriverWriteSupport {
  supported: boolean;
  reason?: 'read-only' | 'no-steps';
}

/** Whether memory can be written to the radio for this driver config. */
export function driverWriteSupport(config: {
  capabilities?: { memoryWrite?: boolean };
  writeMemory?: readonly unknown[];
}): DriverWriteSupport {
  if (config.capabilities?.memoryWrite === false) {
    return { supported: false, reason: 'read-only' };
  }

  const steps = config.writeMemory;

  if (!steps || steps.length === 0) {
    return { supported: false, reason: 'no-steps' };
  }

  return { supported: true };
}
