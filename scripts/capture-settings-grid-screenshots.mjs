import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
const root = process.env.HAM_RADIO_UI_ROOT ?? join(dirname(fileURLToPath(import.meta.url)), '..');
const { collectMemoryMapUiGroups, fieldSubgroup } = await import(
  join(root, 'app/utils/settings-groups.ts').replace(/\\/g, '/')
);
const { layoutSettingsSection } = await import(join(root, 'app/utils/settings-layout.ts').replace(/\\/g, '/'));
const artifacts = '/opt/cursor/artifacts';
const viewport = { width: 1280, height: 900 };

function sectionHtml(memoryMap, groupId, sectionKey) {
  const group = collectMemoryMapUiGroups(memoryMap).find((entry) => entry.id === groupId);

  if (!group) {
    throw new Error(`missing group ${groupId}`);
  }

  let fields = group.fields;

  if (sectionKey.includes('/')) {
    const subgroupId = sectionKey.split('/')[1];
    fields = group.groups.find((subgroup) => subgroup.id === subgroupId)?.fields ?? [];
  } else if (group.groups.length > 0) {
    const ungrouped = group.fields.filter((field) => !fieldSubgroup(field));

    if (ungrouped.length > 0) {
      fields = ungrouped;
    }
  }

  const cells = layoutSettingsSection(fields);
  const rows = cells
    .map((cell) => {
      if (cell.kind === 'field') {
        const menu = cell.field.ui.menu?.number;
        return `<div class="row"><span class="num">${menu ?? ''}</span><span class="label">${cell.field.ui.label}</span><span class="control">…</span></div>`;
      }

      if (cell.kind === 'switches') {
        return `<div class="row switches"><span class="num">${cell.group.menuNumber}</span><span class="label">${cell.group.label}</span><div class="subs">${cell.group.fields
          .map((field) => `<div class="sub">${field.ui.label}</div>`)
          .join('')}</div></div>`;
      }

      return `<div class="row">${cell.kind}</div>`;
    })
    .join('');

  return `<!DOCTYPE html><html><head><meta charset="utf-8" /><style>
  body { font-family: ui-sans-serif, system-ui, sans-serif; margin: 24px; background: #fff; color: #111; }
  h1 { font-size: 14px; margin: 0 0 12px; }
  .grid { display: grid; grid-template-columns: repeat(var(--settings-columns, 2), minmax(0, 1fr)); gap: 12px; max-width: 960px; }
  .row { border: 1px solid #e5e7eb; border-radius: 8px; padding: 10px 12px; font-size: 13px; display: flex; gap: 8px; align-items: flex-start; }
  .num { font-family: ui-monospace, monospace; font-size: 12px; color: #6b7280; min-width: 2rem; }
  .label { flex: 1; }
  .control { color: #9ca3af; }
  .switches .subs { display: flex; flex-direction: column; gap: 6px; margin-top: 6px; width: 100%; }
  .sub { padding-left: 1.5rem; }
  </style></head><body><h1>${group.label}${sectionKey.includes('/') ? ` / ${sectionKey.split('/')[1]}` : ''}</h1><div class="grid" style="--settings-columns: 2">${rows}</div></body></html>`;
}

async function capture(label, memoryMap, groupId, sectionKey, outfile) {
  const html = sectionHtml(memoryMap, groupId, sectionKey);
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport });
  await page.setContent(html, { waitUntil: 'load' });
  mkdirSync(dirname(outfile), { recursive: true });
  await page.screenshot({ path: outfile });
  await browser.close();
  return outfile;
}

async function pixelDiff(beforePath, afterPath, diffPath) {
  const { PNG } = await import('pngjs');
  const before = PNG.sync.read(readFileSync(beforePath));
  const after = PNG.sync.read(readFileSync(afterPath));
  const { width, height } = before;
  const diff = new PNG({ width, height });
  let mismatch = 0;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const index = (width * y + x) << 2;
      const same =
        before.data[index] === after.data[index] &&
        before.data[index + 1] === after.data[index + 1] &&
        before.data[index + 2] === after.data[index + 2];

      if (!same) {
        mismatch += 1;
        diff.data[index] = 255;
        diff.data[index + 1] = 0;
        diff.data[index + 2] = 0;
        diff.data[index + 3] = 255;
      } else {
        diff.data[index] = before.data[index];
        diff.data[index + 1] = before.data[index + 1];
        diff.data[index + 2] = before.data[index + 2];
        diff.data[index + 3] = 120;
      }
    }
  }

  writeFileSync(diffPath, PNG.sync.write(diff));
  const ratio = mismatch / (width * height);

  return { mismatch, ratio };
}

const tag = process.argv[2] ?? 'after';
const tmD710 = JSON.parse(readFileSync(join(root, 'test/fixtures/kenwood/tm-d710a-settings.json'), 'utf8'));
const uv5r = JSON.parse(readFileSync(join(root, 'test/fixtures/baofeng/uv5r-settings.json'), 'utf8'));

const shots = [
  ['tm-d710a-vfo-channel', tmD710, 'vfo', 'vfo/channel'],
  ['uv5r-advanced-vfo', uv5r, 'advanced', 'advanced/vfo'],
];

for (const [name, map, groupId, section] of shots) {
  const path = join(artifacts, `settings-${name}-${tag}.png`);
  await capture(name, map, groupId, section, path);
  console.log(path);
}

if (tag === 'after') {
  const results = [];

  for (const [name] of shots) {
    const beforePath = join(artifacts, `settings-${name}-before.png`);
    const afterPath = join(artifacts, `settings-${name}-after.png`);
    const diffPath = join(artifacts, `settings-${name}-diff.png`);

    try {
      results.push({ name, ...(await pixelDiff(beforePath, afterPath, diffPath)) });
      console.log(diffPath);
    } catch (error) {
      results.push({ name, error: String(error) });
    }
  }

  writeFileSync(join(artifacts, 'settings-grid-pixel-diff.json'), `${JSON.stringify(results, null, 2)}\n`);
  console.log(join(artifacts, 'settings-grid-pixel-diff.json'));
}