/**
 * Shared state while Radio → Sniffer runs local capture (virtual vendor port for Read/Write).
 */

export const SNIFFER_LOCAL_VENDOR_PORT_KEY = 'sniffer-local-vendor-port';

export function useSnifferLocalCaptureState() {
  const vendorPort = useState<string | undefined>(SNIFFER_LOCAL_VENDOR_PORT_KEY, () => undefined);
  const capturing = useState('sniffer-local-capturing', () => false);
  return { vendorPort, capturing };
}

export function snifferVirtualPortMenuItem(path: string) {
  return {
    label: 'Sniffer virtual port',
    value: path,
    description: path,
  };
}

export function canStartLocalCapture(input: {
  bridgeRunning: boolean;
  radioPort?: string;
  comAppPort?: string;
  comSnifferPort?: string;
  isWindows: boolean;
}): boolean {
  if (input.bridgeRunning) {
    return true;
  }

  if (!input.radioPort?.trim()) {
    return false;
  }

  if (input.isWindows) {
    return Boolean(input.comAppPort?.trim() && input.comSnifferPort?.trim());
  }

  return true;
}

export function withSnifferVirtualPort<T extends { value: string }>(items: T[]): T[] {
  const { vendorPort } = useSnifferLocalCaptureState();
  const path = vendorPort.value?.trim();

  if (!path || items.some((item) => item.value === path)) {
    return items;
  }

  return [...items, snifferVirtualPortMenuItem(path) as T];
}