import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const WORKSPACE_PATH = 'app/components/RadioWorkspace.vue';

function extractDebugTabTemplate(source: string): string {
  const match = source.match(/<template\s+#debug>\s*([\s\S]*?)\s*<\/template>\s*\n\s*<\/UTabs>/);

  if (!match?.[1]) {
    throw new Error('Debug tab template is missing from RadioWorkspace.vue');
  }

  return match[1];
}

describe('RadioWorkspace Debug tab', () => {
  it('shows pill chrome without a memory read or serial packets', () => {
    const debugTab = extractDebugTabTemplate(readFileSync(WORKSPACE_PATH, 'utf8'));

    expect(debugTab).not.toMatch(
      /^\s*<RadioMemoryEmpty\s+v-if="!activeRadioId\s+&&\s+debugPackets\.length\s+===\s+0"/,
    );
    expect(debugTab).not.toMatch(/<div\s+v-else\s+class="flex min-h-0 flex-1 flex-col overflow-hidden -mx-4 -mt-2">/);
    expect(debugTab).toContain('<RadioTabToolbar');
    expect(debugTab).toContain('<RadioCatDebugPanel');
    expect(debugTab).toMatch(
      /<RadioCatDebugPanel[\s\S]*v-show="showCardDebugCatPill\s+&&\s+cardDebugPill\s+===\s+'cat'"/,
    );
  });
});
