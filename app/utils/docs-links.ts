import { openExternalUrl } from '~/utils/open-external-url';

export const DOCS_BASE_URL = 'https://springfield-ham-radio.github.io/ham-radio-docs/';

export type RadioWontConnectAnchor =
  | 'port-not-found'
  | 'permission-denied'
  | 'port-busy'
  | 'no-response'
  | 'usb-cables-and-chipsets'
  | 'macos'
  | 'windows'
  | 'linux'
  | 'serial-debug-log';

export function radioWontConnectUrl(anchor?: RadioWontConnectAnchor): string {
  const hash = anchor ? `#${anchor}` : '';
  return `${DOCS_BASE_URL}guide/radio-wont-connect${hash}`;
}

export function openRadioWontConnectGuide(anchor?: RadioWontConnectAnchor): void {
  void openExternalUrl(radioWontConnectUrl(anchor));
}