import { serialPortMatchKey } from '~/utils/serial-port-list';
import type { SerialPortHardware } from '~/utils/serial-port-info';

let hardwareByPath: Record<string, SerialPortHardware> = {};

export function rememberListedSerialPortHardware(info: Readonly<Record<string, SerialPortHardware>>): void {
  hardwareByPath = { ...hardwareByPath, ...info };
}

export function lookupSerialPortHardware(path: string | undefined): SerialPortHardware | undefined {
  if (!path) {
    return undefined;
  }

  if (hardwareByPath[path]) {
    return hardwareByPath[path];
  }

  const key = serialPortMatchKey(path);

  if (key.length === 0) {
    return undefined;
  }

  return Object.values(hardwareByPath).find((hardware) => serialPortMatchKey(hardware.path) === key);
}

/** @internal Test helper */
export function resetSerialPortHardwareCache(): void {
  hardwareByPath = {};
}