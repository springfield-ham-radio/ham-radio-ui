import type { RadioWontConnectAnchor } from '~/utils/docs-links';
import type { RadioErrorContext, RadioErrorReport, SerializedError } from '~/utils/radio-error-report';
import { runtimePlatform } from '~/utils/runtime-platform';
import { radioReportIsFirmwareMismatch } from '~/utils/radio-firmware-gate-ui';
import type { SerialPortHardware } from '~/utils/serial-port-info';
import { lookupSerialPortHardware } from '~/utils/serial-port-hardware-cache';
import { prolificWindowsHint } from '~/utils/usb-serial-chipset';

export type SerialDiagnosisCause =
  | 'permission-denied'
  | 'port-busy'
  | 'port-not-found'
  | 'port-lost'
  | 'no-response';

export interface SerialDiagnosis {
  cause: SerialDiagnosisCause;
  title: string;
  steps: string[];
  docAnchor: RadioWontConnectAnchor;
}

interface DiagnoseSerialErrorOptions {
  platform?: string;
  port?: string;
  portHardware?: SerialPortHardware;
}

function collectDiagnosisText(report: RadioErrorReport): string {
  const parts: string[] = [report.summary, report.context.operation, report.context.step];

  let current: SerializedError | undefined = report.errors;

  while (current) {
    parts.push(current.name, current.message);
    current = current.cause;
  }

  return parts.join(' ').toLowerCase();
}

function isWriteVerifyFailure(text: string, report: RadioErrorReport): boolean {
  if (report.context.operation === 'write' && /\bverify\b/.test(text)) {
    return true;
  }

  return /\bwrite.?verify\b|\bverification failed\b|\bverify failed\b|\bread.?back\b/.test(text);
}

function isUserCancel(text: string, report: RadioErrorReport): boolean {
  if (/\bcancel(?:ed|led)?\b/.test(text)) {
    return true;
  }

  return report.context.step.toLowerCase().includes('cancel');
}

function matchesAny(text: string, patterns: RegExp[]): boolean {
  return patterns.some((pattern) => pattern.test(text));
}

function diagnosisForCause(
  cause: SerialDiagnosisCause,
  options: DiagnoseSerialErrorOptions,
): SerialDiagnosis {
  const prolificHint = prolificWindowsHint(options.portHardware, options.platform);

  if (cause === 'permission-denied') {
    const steps =
      options.platform?.toLowerCase() === 'linux'
        ? [
            'Unplug the programming cable, then plug it back in.',
            'Confirm your Linux user is in the dialout group:',
            'sudo usermod -aG dialout "$USER"',
            'Sign out and back in (or reboot), then try again.',
          ]
        : [
            'Unplug the programming cable, then plug it back in.',
            'Close other apps that may have opened the port.',
            'Try another USB port or cable, then connect again.',
          ];

    return {
      cause,
      title: 'Serial port permission denied',
      steps,
      docAnchor: 'permission-denied',
    };
  }

  if (cause === 'port-busy') {
    return {
      cause,
      title: 'Serial port is busy',
      steps: [
        'Disconnect CAT, APRS, or another HamBench session using this port.',
        'Close other programming software that may have the port open.',
        'Unplug the cable for a few seconds, plug it back in, then try again.',
      ],
      docAnchor: 'port-busy',
    };
  }

  if (cause === 'port-not-found') {
    return {
      cause,
      title: 'Serial port not found',
      steps: [
        'Check that the programming cable is plugged in securely.',
        'On macOS, pick the cu.* call-out device, not the tty.* twin.',
        'Refresh the port list and select the cable again.',
      ],
      docAnchor: 'port-not-found',
    };
  }

  if (cause === 'port-lost') {
    const steps = [
      'Wait for the radio to finish rebooting after a write or firmware change.',
      'Unplug and replug the programming cable if the port disappeared.',
      'Refresh the port list once the cable shows up again.',
    ];

    if (prolificHint) {
      steps.push(prolificHint);
    }

    return {
      cause,
      title: 'Serial port disconnected',
      steps,
      docAnchor: 'no-response',
    };
  }

  const noResponseSteps = [
    'Confirm the radio is powered on and in programming or clone mode.',
    'Check the selected radio model and baud rate match your radio.',
    'Try another USB port or a data-capable programming cable.',
  ];

  if (prolificHint) {
    noResponseSteps.push(prolificHint);
  }

  return {
    cause,
    title: 'Radio did not respond',
    steps: noResponseSteps,
    docAnchor: 'no-response',
  };
}

export function radioErrorReportFromMessage(summary: string, context: RadioErrorContext): RadioErrorReport {
  return {
    context,
    summary,
    errors: { name: 'Error', message: summary },
    environment: {
      appVersion: '0.0.0',
      build: 'local',
      commit: '',
      apiVersion: '0.0.0',
      driverVersion: '0.0.0',
      os: runtimePlatform() ?? 'unknown',
    },
  };
}

export function diagnoseSerialError(
  report: RadioErrorReport,
  options: DiagnoseSerialErrorOptions = {},
): SerialDiagnosis | undefined {
  if (radioReportIsFirmwareMismatch(report)) {
    return undefined;
  }

  const text = collectDiagnosisText(report);

  if (isUserCancel(text, report) || isWriteVerifyFailure(text, report)) {
    return undefined;
  }

  const permissionPatterns = [/permission denied/, /access denied/, /\beacces\b/, /not permitted/, /dialout/];
  const busyPatterns = [
    /port is busy/,
    /\bbusy\b/,
    /\bebusy\b/,
    /already open/,
    /in use/,
    /resource busy/,
  ];
  const notFoundPatterns = [
    /port not found/,
    /\benoent\b/,
    /no such file/,
    /cannot find/,
    /could not open port/,
    /system cannot find/,
    /unplugged/,
    /does not exist/,
  ];
  const lostPatterns = [/port lost/, /disconnected/, /did not reappear/, /no longer available/, /removed/];
  const noResponsePatterns = [
    /did not respond/,
    /no response/,
    /not responding/,
    /\btimed out\b/,
    /\btimeout\b/,
    /radio did not/,
  ];

  let cause: SerialDiagnosisCause | undefined;

  if (matchesAny(text, permissionPatterns)) {
    cause = 'permission-denied';
  } else if (matchesAny(text, busyPatterns)) {
    cause = 'port-busy';
  } else if (matchesAny(text, notFoundPatterns)) {
    cause = 'port-not-found';
  } else if (matchesAny(text, lostPatterns)) {
    cause = 'port-lost';
  } else if (matchesAny(text, noResponsePatterns)) {
    cause = 'no-response';
  }

  if (!cause) {
    return undefined;
  }

  const portPath = options.port ?? report.context.port;
  const portHardware = options.portHardware ?? lookupSerialPortHardware(portPath);

  return diagnosisForCause(cause, { ...options, port: portPath, portHardware });
}