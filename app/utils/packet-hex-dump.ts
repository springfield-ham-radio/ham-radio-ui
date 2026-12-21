export interface PacketHexDumpLine {
  offset: number;
  hex: string;
  ascii: string;
}

export function packetHexDumpLines(payload: Uint8Array, bytesPerLine = 16): PacketHexDumpLine[] {
  const lines: PacketHexDumpLine[] = [];

  for (let offset = 0; offset < payload.length; offset += bytesPerLine) {
    const slice = payload.subarray(offset, offset + bytesPerLine);
    const hex = [...slice].map((byte) => byte.toString(16).padStart(2, '0').toUpperCase()).join(' ');
    const paddedHex = `${hex}${'   '.repeat(Math.max(0, bytesPerLine - slice.length))}`;
    const ascii = [...slice].map((byte) => (byte >= 0x20 && byte <= 0x7e ? String.fromCharCode(byte) : '.')).join('');

    lines.push({ offset, hex: paddedHex.trimEnd(), ascii });
  }

  return lines;
}

export function packetHexDumpCopyText(lines: readonly PacketHexDumpLine[]): string {
  return lines.map((line) => `${line.offset.toString(16).padStart(4, '0').toUpperCase()}  ${line.hex.padEnd(bytesPerLineHexWidth())}  ${line.ascii}`).join('\n');
}

function bytesPerLineHexWidth(bytesPerLine = 16): number {
  return bytesPerLine * 3 - 1;
}