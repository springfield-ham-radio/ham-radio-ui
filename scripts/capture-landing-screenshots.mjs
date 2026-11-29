import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';

const BASE = process.env.LANDING_SCREENSHOT_BASE ?? 'http://127.0.0.1:3456';

function resolveOutputDir() {
  const args = process.argv.slice(2);
  let out = process.env.LANDING_SCREENSHOT_OUT;

  for (let index = 0; index < args.length; index += 1) {
    if (args[index] === '--out' && args[index + 1]) {
      out = args[index + 1];
      index += 1;
    }
  }

  return out ?? '/opt/cursor/artifacts';
}

const OUT = resolveOutputDir();

const DEV_OVERLAY_HIDE_CSS = `
  nuxt-devtools-anchor,
  #nuxt-devtools-container,
  #nuxt-devtools-indicator,
  [data-nuxt-devtools],
  [id^="nuxt-devtools"],
  .nuxt-devtools-label,
  #vue-inspector-container,
  [data-v-inspector] {
    display: none !important;
    visibility: hidden !important;
    pointer-events: none !important;
  }
`;

/** @type {{ name: string; path: string; ready: string | null; allowHeroEditorDialog?: boolean }}[]} */
const shots = [
  { name: 'landing-radio', path: '/?fixture=landing', ready: 'radio' },
  {
    name: 'landing-radio-hero',
    path: '/?fixture=landing&hero=memory',
    ready: 'radio-hero',
    allowHeroEditorDialog: true,
  },
  { name: 'landing-channels', path: '/channels?fixture=landing', ready: 'channels' },
  { name: 'landing-map', path: '/map?fixture=landing', ready: 'map' },
  { name: 'landing-aprs-map', path: '/?fixture=landing&tab=aprs&aprs=map', ready: 'aprs-map' },
  { name: 'landing-aprs-messages', path: '/?fixture=landing&tab=aprs&aprs=messages', ready: 'aprs-messages' },
  { name: 'landing-backups', path: '/preferences?section=backups&fixture=landing', ready: 'backups' },
];

async function hideDevOverlays(page) {
  await page.addStyleTag({ content: DEV_OVERLAY_HIDE_CSS });
  await page
    .evaluate(() => {
      for (const element of document.querySelectorAll('body *')) {
        if (!(element instanceof HTMLElement)) {
          continue;
        }

        const style = window.getComputedStyle(element);

        if (style.position !== 'fixed') {
          continue;
        }

        const text = element.textContent ?? '';

        if (/\b\d+\s*ms\b/i.test(text) && Number.parseFloat(style.bottom || '0') >= 0) {
          element.style.setProperty('display', 'none', 'important');
        }
      }
    })
    .catch(() => {});
}

async function noOpenDialogs(page, options = {}) {
  const { allowHeroEditorDialog = false } = options;

  await page.waitForFunction(
    (allowEditor) => {
      const dialogs = [...document.querySelectorAll('[role="dialog"]')];

      if (dialogs.length === 0) {
        return true;
      }

      if (!allowEditor) {
        return false;
      }

      return dialogs.every((dialog) => {
        const label = (dialog.getAttribute('aria-label') ?? dialog.textContent ?? '').toLowerCase();

        return label.includes('channel') || label.includes('memory');
      });
    },
    allowHeroEditorDialog,
    { timeout: 120_000 },
  );
}

async function waitForShot(page, shot) {
  await hideDevOverlays(page);

  if (shot.ready) {
    await page.waitForFunction(
      (token) => document.documentElement.getAttribute('data-landing-ready') === token,
      shot.ready,
      { timeout: 120_000 },
    );
  }

  await noOpenDialogs(page, { allowHeroEditorDialog: Boolean(shot.allowHeroEditorDialog) });
  await hideDevOverlays(page);
  await page.waitForTimeout(shot.ready?.startsWith('aprs') ? 1500 : shot.ready === 'radio-hero' ? 800 : 400);
}

await mkdir(OUT, { recursive: true });

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 1600, height: 1000 },
  deviceScaleFactor: 1,
});

await context.addInitScript(() => {
  try {
    localStorage.setItem('nuxt-devtools-enabled', 'false');
    localStorage.setItem('nuxt-devtools-settings', JSON.stringify({ showPanel: false }));
  } catch {
    /* ignore */
  }
});

const results = [];

for (const shot of shots) {
  const page = await context.newPage();
  await page.goto(`${BASE}${shot.path}`, { waitUntil: 'domcontentloaded', timeout: 120_000 });

  try {
    await waitForShot(page, shot);
    await hideDevOverlays(page);
    const outPath = `${OUT}/${shot.name}-1600x1000.png`;
    await page.screenshot({ path: outPath, fullPage: false });
    const token = await page.evaluate(() => document.documentElement.getAttribute('data-landing-ready'));
    const dialogs = await page.evaluate(() => document.querySelectorAll('[role="dialog"]').length);
    results.push({ ...shot, outPath, token, dialogs, ok: true });
    console.log('OK', shot.name, outPath, 'ready=', token);
  } catch (error) {
    const outPath = `${OUT}/${shot.name}-1600x1000-FAILED.png`;
    await hideDevOverlays(page);
    await page.screenshot({ path: outPath, fullPage: false }).catch(() => {});
    results.push({ ...shot, outPath, error: String(error), ok: false });
    console.error('FAIL', shot.name, error);
  }

  await page.close();
}

await browser.close();

const failed = results.filter((r) => !r.ok);
if (failed.length > 0) {
  console.error('Failed shots:', failed);
  process.exit(1);
}

console.log(JSON.stringify(results, null, 2));