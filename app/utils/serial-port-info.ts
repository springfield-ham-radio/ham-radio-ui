import { SerialPort, type PortInfo } from 'tauri-plugin-serialplugin-api';
import { rememberListedSerialPortHardware } from '~/utils/serial-port-hardware-cache';

export interface SerialPortHardware {
  path: string;
  kind: 'usb' | 'bluetooth' | 'pci' | 'unknown';
  vid?: number;
  pid?: number;
  manufacturer?: string;
  product?: string;
  serialNumber?: string;
}

export interface SerialPortListResult {
  paths: string[];
  info: Record<string, SerialPortHardware>;
}

function normalizePortInfoField(value: string | undefined): string | undefined {
  if (!value || value === 'Unknown') {
    return undefined;
  }

  const trimmed = value.trim();

  return trimmed.length > 0 ? trimmed : undefined;
}

export function parseUsbVendorOrProductId(value: string | undefined): number | undefined {
  const normalized = normalizePortInfoField(value);

  if (normalized === undefined) {
    return undefined;
  }

  if (/^0x[0-9a-f]+$/i.test(normalized)) {
    const parsed = Number.parseInt(normalized.slice(2), 16);

    return Number.isFinite(parsed) ? parsed : undefined;
  }

  const parsed = Number.parseInt(normalized, 10);

  return Number.isFinite(parsed) ? parsed : undefined;
}

function hardwareKind(type: string | undefined): SerialPortHardware['kind'] {
  const normalized = (type ?? '').trim().toLowerCase();

  if (normalized === 'usb' || normalized.includes('usb')) {
    return 'usb';
  }

  if (normalized === 'bluetooth' || normalized.includes('bluetooth')) {
    return 'bluetooth';
  }

  if (normalized === 'pci') {
    return 'pci';
  }

  return 'unknown';
}

export function serialPortHardwareFromPortInfo(path: string, port: PortInfo): SerialPortHardware {
  return {
    path,
    kind: hardwareKind(port.type),
    vid: parseUsbVendorOrProductId(port.vid),
    pid: parseUsbVendorOrProductId(port.pid),
    manufacturer: normalizePortInfoField(port.manufacturer),
    product: normalizePortInfoField(port.product),
    serialNumber: normalizePortInfoField(port.serial_number),
  };
}

export async function listSerialPorts(): Promise<SerialPortListResult> {
  const available = await SerialPort.available_ports();
  const paths = Object.keys(available);
  const info: Record<string, SerialPortHardware> = {};

  for (const path of paths) {
    const port = available[path];

    if (port && typeof port === 'object') {
      info[path] = serialPortHardwareFromPortInfo(path, port);
    } else {
      info[path] = { path, kind: 'unknown' };
    }
  }

  rememberListedSerialPortHardware(info);

  return { paths, info };
}