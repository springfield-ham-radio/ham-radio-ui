/**
 * Tauri commands for local sniffer capture (virtual pairs and classification).
 */

import { isTauriRuntime } from '~/utils/radio-memory-file-io';
import type { ClassifySerialPathResult, SnifferSettings } from '~/utils/sniffer-settings';
import type { SnifferStatus } from '~/utils/sniffer-api';
import { startRemoteSniffer } from '~/utils/sniffer-remote';

export interface LocalSnifferPairPaths {
  vendorPath: string;
  snifferPath: string;
}

export interface LocalSnifferPairStatus {
  active: boolean;
  vendorPath?: string;
  snifferPath?: string;
}

export interface SnifferBridgeStartBody {
  computerPort: string;
  radioPort: string;
  baudRate: number;
  logFile?: string;
  rts?: boolean;
  dtr?: boolean;
}

async function invoke<T>(command: string, args?: Record<string, unknown>): Promise<T> {
  if (!isTauriRuntime()) {
    throw new Error('Local sniffer capture requires the desktop app.');
  }

  const { invoke: invokeCommand } = await import('@tauri-apps/api/core');
  return invokeCommand<T>(command, args);
}

export async function classifySerialPath(path: string): Promise<ClassifySerialPathResult> {
  return invoke<ClassifySerialPathResult>('classify_serial_path_command', { path });
}

export async function createLocalSnifferPair(installDirectory: string): Promise<LocalSnifferPairPaths> {
  return invoke<LocalSnifferPairPaths>('create_local_sniffer_pair', { installDirectory });
}

export async function destroyLocalSnifferPair(): Promise<void> {
  await invoke('destroy_local_sniffer_pair');
}

export async function localSnifferPairStatus(): Promise<LocalSnifferPairStatus> {
  return invoke<LocalSnifferPairStatus>('local_sniffer_pair_status');
}

/**
 * Join paths under the expanded sniffer install directory using the platform separator.
 */
export function joinSnifferInstallPath(expandedInstallDir: string, ...parts: string[]): string {
  const base = expandedInstallDir.trim().replace(/[\\/]+$/, '');
  const separator = base.includes('\\') ? '\\' : '/';
  const joined = parts.map((part) => part.replace(/^[/\\]+/, '').replace(/[/\\]+$/, ''));
  return [base, ...joined].join(separator);
}

export async function resolveLocalCaptureLogFile(installDirectory: string, timestamp = new Date()): Promise<string> {
  await invoke('ensure_sniffer_capture_dir', { installDirectory });
  const stamp = timestamp.toISOString().replace(/[:.]/g, '-');
  const base = await invoke<string>('expand_user_path', { path: installDirectory });
  return joinSnifferInstallPath(base, 'captures', `sniffer-${stamp}.json`);
}

export function buildSnifferBridgeStartBody(input: {
  computerPort: string;
  radioPort: string;
  baudRate: number;
  logFile: string;
  rts: boolean;
  dtr: boolean;
}): SnifferBridgeStartBody {
  return {
    computerPort: input.computerPort,
    radioPort: input.radioPort,
    baudRate: input.baudRate,
    logFile: input.logFile,
    rts: input.rts,
    dtr: input.dtr,
  };
}

export function isCapturingBridge(status: SnifferStatus): boolean {
  return (
    status.running === true &&
    status.computerPortOpen === true &&
    status.radioPortOpen === true
  );
}

export async function ensureLocalSnifferProcess(settings: SnifferSettings): Promise<{ started: boolean }> {
  const result = await startRemoteSniffer(settings);
  if (!result.ok) {
    throw new Error(result.message);
  }

  const started = !result.message.toLowerCase().includes('already running');
  if (!started) {
    const ownsChild = await invoke<boolean>('hambench_owns_sniffer_child_command');
    if (!ownsChild) {
      await invoke('mark_sniffer_process_external', {
        installDirectory: settings.installDirectory,
      });
    }
  }

  return { started };
}