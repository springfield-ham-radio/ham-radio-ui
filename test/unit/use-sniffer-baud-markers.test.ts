import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('useSniffer baud marker session', () => {
  it('should keep baud markers when status reports zero packets', () => {
    const source = readFileSync('app/composables/useSniffer.ts', 'utf8');
    const packetZeroBlock = source.slice(
      source.indexOf('if (nextStatus.packetCount === 0)'),
      source.indexOf('if (snifferPacketsNeedReload'),
    );

    expect(packetZeroBlock).toContain('clearedThroughPacketId.value = 0');
    expect(packetZeroBlock).not.toContain('baudMarkers.value = []');
  });

  it('should allocate baud marker ids from shared state across composable calls', () => {
    const source = readFileSync('app/composables/useSniffer.ts', 'utf8');

    expect(source).toContain("useState('sniffer-next-baud-marker-id'");
    expect(source).not.toMatch(/let nextBaudMarkerId = 1;/);
  });
});