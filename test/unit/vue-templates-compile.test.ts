import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compileTemplate, parse } from 'vue/compiler-sfc';

function vueFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);

    if (entry.isDirectory()) {
      return vueFiles(path);
    }

    return entry.name.endsWith('.vue') ? [path] : [];
  });
}

// `yarn typecheck` does not compile templates, so a mismatched tag only fails at build time.
describe('Vue templates', () => {
  it('compile without syntax errors', () => {
    const failures: string[] = [];

    for (const file of vueFiles(resolve(process.cwd(), 'app'))) {
      const { descriptor, errors } = parse(readFileSync(file, 'utf8'), { filename: file });
      const templateErrors = descriptor.template
        ? compileTemplate({
            source: descriptor.template.content,
            filename: file,
            id: 'template-check',
            compilerOptions: { isTS: true },
          }).errors
        : [];

      for (const error of [...errors, ...templateErrors]) {
        failures.push(`${file}: ${String(error)}`);
      }
    }

    expect(failures).toEqual([]);
  });
});
