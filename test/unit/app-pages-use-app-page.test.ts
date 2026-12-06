import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { APP_SECTIONS, type AppSectionId } from '../../app/utils/app-sections.ts';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));

/** Host files for each main section. index uses RadioBoard; driver and sniffer use page shells. */
const SECTION_HOSTS: Record<AppSectionId, string> = {
  radio: 'app/components/RadioBoard.vue',
  channels: 'app/pages/channels.vue',
  log: 'app/pages/log.vue',
  map: 'app/pages/map.vue',
  propagation: 'app/pages/propagation.vue',
  wavebench: 'app/pages/wavebench.vue',
  reference: 'app/pages/reference.vue',
  driver: 'app/components/DriverEditor.vue',
  sniffer: 'app/components/RadioSniffer.vue',
};

/** P2–P6 remove their hosts from this list. */
const PENDING_APP_PAGE: readonly AppSectionId[] = [
  'channels',
  'log',
  'map',
  'propagation',
  'wavebench',
  'reference',
  'driver',
  'sniffer',
];

/** Routes that are not main AppPage sections. */
const EXEMPT_PAGE_FILES = ['preferences', 'cat', 'whats-new'] as const;

/** Every Nuxt page file under app/pages maps to a section id (or is exempt). */
const PAGE_FILE_SECTION: Record<string, AppSectionId> = {
  index: 'radio',
  channels: 'channels',
  log: 'log',
  map: 'map',
  propagation: 'propagation',
  wavebench: 'wavebench',
  reference: 'reference',
  driver: 'driver',
  sniffer: 'sniffer',
};

function stripVueComments(source: string): string {
  return source.replace(/<!--[\s\S]*?-->/g, '');
}

function readHost(section: AppSectionId): string {
  return stripVueComments(readFileSync(join(ROOT, SECTION_HOSTS[section]), 'utf8'));
}

function vueFilesUnder(dir: string): string[] {
  const entries = readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];

  for (const entry of entries) {
    const path = join(dir, entry.name);

    if (entry.isDirectory()) {
      files.push(...vueFilesUnder(path));
      continue;
    }

    if (entry.name.endsWith('.vue')) {
      files.push(path);
    }
  }

  return files;
}

describe('main pages use AppPage', () => {
  it('maps every section id to a host file', () => {
    for (const section of APP_SECTIONS) {
      expect(SECTION_HOSTS[section.id], section.id).toBeDefined();
    }
  });

  it('requires AppPage on every section host not in pending', () => {
    for (const section of Object.keys(SECTION_HOSTS) as AppSectionId[]) {
      if (PENDING_APP_PAGE.includes(section)) {
        continue;
      }

      const source = readHost(section);
      expect(source, SECTION_HOSTS[section]).toMatch(new RegExp(`<AppPage[^>]*page="${section}"`));
    }
  });

  it('accounts for every app/pages file as host, exempt, or pending', () => {
    const pagesDir = join(ROOT, 'app/pages');
    const pageFiles = readdirSync(pagesDir).filter((name) => name.endsWith('.vue'));

    for (const file of pageFiles) {
      const stem = file.replace(/\.vue$/, '');

      if (EXEMPT_PAGE_FILES.includes(stem as (typeof EXEMPT_PAGE_FILES)[number])) {
        continue;
      }

      const section = PAGE_FILE_SECTION[stem];
      expect(section, stem).toBeDefined();
      expect(PENDING_APP_PAGE.includes(section) || section === 'radio', stem).toBe(true);
    }
  });

  it('allows only AppPage.vue to reference AppPageHeader', () => {
    const appDir = join(ROOT, 'app');
    const offenders = vueFilesUnder(appDir).filter((file) => {
      if (file.endsWith('app/components/AppPage.vue') || file.endsWith('app/pages/whats-new.vue')) {
        return false;
      }

      return stripVueComments(readFileSync(file, 'utf8')).includes('<AppPageHeader');
    });

    expect(offenders).toEqual([]);
  });
});
