import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';

const BASE = process.env.LANDING_SCREENSHOT_BASE ?? 'http://127.0.0.1:3456';
const OUT = '/opt/cursor/artifacts';

/** @type {{ name: string; path: string; ready: string | null }}[]} */
const shots = [
  { name: 'landing-radio', path: '/?fixture=landing', ready: 'radio' },
  {
    name: 'landing-radio-hero',
    path: '/?fixture=landing&hero=memory',
    ready: 'radio',
  },
  { name: 'landing-channels', path: '/channels?fixture=landing', ready: 'channels' },
  { name: 'landing-map', path: '/map?fixture=landing', ready: 'map' },
  { name: 'landing-aprs-map', path: '/?fixture=landing&tab=aprs&aprs=map', ready: 'aprs-map' },
  { name: 'landing-aprs-messages', path: '/?fixture=landing&tab=aprs&aprs=messages', ready: 'aprs-messages' },
  { name: 'landing-backups', path: '/preferences?section=backups&fixture=landing', ready: 'backups' },
];

async function noOpenDialogs(page) {
  await page.waitForFunction(
    () => document.querySelectorAll('[role="dialog"]').length === 0,
    { timeout: 120_000 },
  );
}

async function waitForShot(page, shot) {
  if (shot.ready) {
    await page.waitForFunction(
      (token) => document.documentElement.getAttribute('data-landing-ready') === token,
      shot.ready,
      { timeout: 120_000 },
    );
  }

  await noOpenDialogs(page);
  await page.waitForTimeout(shot.ready?.startsWith('aprs') ? 1500 : 400);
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
  await page.addStyleTag({
    content: `
      nuxt-devtools-anchor, #nuxt-devtools-container, [data-nuxt-devtools] { display: none !important; }
    `,
  });

  try {
    await waitForShot(page, shot);
    const outPath = `${OUT}/${shot.name}-1600x1000.png`;
    await page.screenshot({ path: outPath, fullPage: false });
    const token = await page.evaluate(() => document.documentElement.getAttribute('data-landing-ready'));
  const dialogs = await page.evaluate(() => document.querySelectorAll('[role="dialog"]').length);
    results.push({ ...shot, outPath, token, dialogs, ok: true });
    console.log('OK', shot.name, outPath, 'ready=', token);
  } catch (error) {
    const outPath = `${OUT}/${shot.name}-1600x1000-FAILED.png`;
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