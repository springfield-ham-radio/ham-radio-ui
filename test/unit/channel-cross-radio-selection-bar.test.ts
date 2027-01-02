import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('cross-radio copy/move selection bar', () => {
  const workspaceSource = readFileSync(join(process.cwd(), 'app/components/RadioWorkspace.vue'), 'utf8');

  it('shows Copy and Move dropdowns when one other radio is available (two radios open)', () => {
    expect(workspaceSource).toContain('v-if="copyTargets.length > 0"');
    expect(workspaceSource).not.toMatch(/crossRadioMenuItems\('copy'[\s\S]{0,400}copyTargets\.length > 1/);
    expect(workspaceSource).toContain('label="Copy to radio ▾"');
    expect(workspaceSource).toContain('label="Move to radio ▾"');

    const copyRegion = workspaceSource.match(
      /label="Copy to radio ▾"[\s\S]{0,280}?\/>\s*\n\s*<\/UDropdownMenu>/,
    )?.[0];
    const moveRegion = workspaceSource.match(
      /label="Move to radio ▾"[\s\S]{0,280}?\/>\s*\n\s*<\/UDropdownMenu>/,
    )?.[0];

    expect(copyRegion).toBeTruthy();
    expect(moveRegion).toBeTruthy();
    expect(copyRegion).not.toContain('@max-[760px]:hidden');
    expect(moveRegion).not.toContain('@max-[760px]:hidden');
  });

  it('labels Copy and Move sections in the row overflow menu', () => {
    const dragSource = readFileSync(
      join(process.cwd(), 'app/composables/useRadioWorkspaceChannelDrag.ts'),
      'utf8',
    );

    expect(dragSource).toContain("const sectionLabel = mode === 'copy' ? 'Copy to radio' : 'Move to radio'");
    expect(dragSource).toContain("{ label: sectionLabel, type: 'label' }");
  });
});
