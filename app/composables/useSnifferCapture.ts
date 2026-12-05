/**
 * App-level sniffer capture session: survives route changes while capture runs.
 */

import { isCapturingBridge } from '~/utils/sniffer-local';
import type { SnifferStatus } from '~/utils/sniffer-api';
import { clearSnifferBaudFollow } from '~/utils/sniffer-baud-follow';
import {
  setSnifferCapturePinned,
  useSnifferCaptureSession,
  useSnifferLocalCaptureState,
} from '~/utils/sniffer-local-capture';

export function useSnifferCapture() {
  const session = useSnifferCaptureSession();
  const { capturing, vendorPort } = useSnifferLocalCaptureState();

  function markCaptureActive(active: boolean): void {
    setSnifferCapturePinned(active);
  }

  function syncCapturingFromBridgeStatus(status: SnifferStatus): void {
    if (!isCapturingBridge(status)) {
      return;
    }

    capturing.value = true;
    setSnifferCapturePinned(true);
  }

  function clearCaptureSession(): void {
    clearSnifferBaudFollow();
    setSnifferCapturePinned(false);
    capturing.value = false;
    vendorPort.value = undefined;
    session.appPortPath.value = '';
    session.snifferComputerPath.value = '';
    session.lastCaptureLogFile.value = undefined;
    session.lastCaptureLogFileMode.value = undefined;
    session.lastSnifferProcessLog.value = undefined;
  }

  return {
    session,
    capturing,
    vendorPort,
    markCaptureActive,
    syncCapturingFromBridgeStatus,
    clearCaptureSession,
  };
}