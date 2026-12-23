import { chromium } from 'playwright';
import { mkdirSync, readdirSync, unlinkSync } from 'node:fs';

const BASE = process.env.APRS_OBJECTS_CAPTURE_BASE ?? 'http://127.0.0.1:3456';
const OUT = process.env.APRS_OBJECTS_CAPTURE_OUT ?? '/cursor/stores/self/aprs-objects-captures';

const only = process.env.APRS_OBJECTS_CAPTURE_ONLY?.split(',');

mkdirSync(OUT, { recursive: true });
for (const name of readdirSync(OUT)) {
  if (name.endsWith('.png') && !only) {
    unlinkSync(`${OUT}/${name}`);
  }
}

async function waitLandingReady(page, token) {
  await page.waitForFunction(
    (ready) => document.documentElement.getAttribute('data-landing-ready') === ready,
    token,
    { timeout: 180_000 },
  );
}

async function settle(page) {
  await page.mouse.move(2, 890);
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  });
  await page.waitForFunction(
    () =>
      [...document.querySelectorAll('[role="tooltip"], [data-state="open"][role="dialog"]')].every(
        (element) => !(element instanceof HTMLElement) || element.offsetParent === null,
      ),
    undefined,
    { timeout: 10_000 },
  ).catch(() => {});
  await page.waitForTimeout(1500);
}

const shots = [
  {
    name: 'aprs-map-objects',
    path: '/?fixture=landing&tab=aprs&aprs=map',
    async prepare(page) {
      await waitLandingReady(page, 'aprs-map');
      await page.locator('.maplibregl-canvas').first().waitFor({ state: 'visible', timeout: 60_000 });
      await page.waitForFunction(
        () => [...document.querySelectorAll('.maplibregl-marker, .maplibregl-canvas')].length > 0,
        undefined,
        { timeout: 30_000 },
      );
      await page.getByText('SHELTER', { exact: true }).first().waitFor({ state: 'visible', timeout: 30_000 }).catch(() => {});
      await page.getByText('CHECKPT 2', { exact: true }).first().waitFor({ state: 'visible', timeout: 30_000 }).catch(() => {});
      for (let step = 0; step < 4; step += 1) {
        await page.mouse.wheel(0, -400);
        await page.waitForTimeout(800);
      }
      await page.waitForTimeout(2000);
    },
  },
  {
    name: 'aprs-stations-objects-chip',
    path: '/?fixture=landing&tab=aprs&aprs=stations',
    async prepare(page) {
      await waitLandingReady(page, 'aprs-stations');
      await page.locator('button.v4-map-layer-chip', { hasText: 'Objects' }).first().waitFor({ timeout: 30_000 });
      await page.getByText('SHELTER', { exact: true }).first().waitFor({ timeout: 30_000 });
    },
  },
  {
    name: 'aprs-object-inspector',
    path: '/?fixture=landing&tab=aprs&aprs=stations',
    async prepare(page) {
      await waitLandingReady(page, 'aprs-stations');
      const shelterRow = page.locator('button:visible', { hasText: 'SHELTER' }).first();
      await shelterRow.waitFor({ timeout: 30_000 });
      await shelterRow.click();
      await page.getByText('Object by W5XYZ').first().waitFor({ timeout: 15_000 });
      await page.waitForTimeout(1000);
    },
  },
];

async function captureOne(browser, shot, scheme) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 2,
    colorScheme: scheme,
  });
  const page = await context.newPage();
  await page.goto(BASE, { waitUntil: 'domcontentloaded' });
  await page.evaluate((mode) => localStorage.setItem('ham-radio-color-mode', mode), scheme);
  await page.goto(`${BASE}${shot.path}`, { waitUntil: 'domcontentloaded', timeout: 180_000 });
  await shot.prepare(page);
  await settle(page);

  const file = `${OUT}/${shot.name}-${scheme}.png`;
  await page.screenshot({ path: file });
  await context.close();
  console.log(`wrote ${file}`);
}

const browser = await chromium.launch({ headless: true, args: ['--enable-unsafe-swiftshader'] });

for (const scheme of ['dark', 'light']) {
  for (const shot of shots) {
    if (!only || only.includes(shot.name)) {
      await captureOne(browser, shot, scheme);
    }
  }
}

await browser.close();