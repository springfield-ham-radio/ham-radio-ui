import { chromium } from 'playwright';
import { mkdirSync, readdirSync, unlinkSync } from 'node:fs';
const EMPTY_CATALOG_BANNER_STORAGE_KEY = 'ham-radio-empty-catalog-banner-dismissed';

const BASE = process.env.APRS_MAP_TYPES_CAPTURE_BASE ?? 'http://127.0.0.1:3456';
const OUT = process.env.APRS_MAP_TYPES_CAPTURE_OUT ?? '/cursor/stores/self/aprs-map-type-captures';

mkdirSync(OUT, { recursive: true });
for (const name of readdirSync(OUT)) {
  if (name.endsWith('.png')) {
    unlinkSync(`${OUT}/${name}`);
  }
}

const shots = [
  {
    name: 'after-aprs-map',
    path: '/?fixture=landing&tab=aprs&aprs=map',
    ready: 'aprs-map',
    width: 1440,
    prefill(cardId) {
      return {
        key: 'hbench.aprs.type-filters',
        value: JSON.stringify({
          byCard: {
            [cardId]: { hiddenTypes: ['wx'], heard: 'any' },
          },
        }),
      };
    },
  },
  {
    name: 'after-aprs-map-narrow',
    path: '/?fixture=landing&tab=aprs&aprs=map',
    ready: 'aprs-map',
    width: 900,
  },
  {
    name: 'after-aprs-list-chips',
    path: '/?fixture=landing&tab=aprs&aprs=stations',
    ready: 'aprs-stations',
    width: 1440,
    prefill(cardId) {
      return {
        key: 'hbench.aprs.type-filters',
        value: JSON.stringify({
          byCard: {
            [cardId]: { hiddenTypes: ['wx'], heard: 'any' },
          },
        }),
      };
    },
  },
  {
    name: 'after-map-page-layers',
    path: '/map?fixture=map',
    waitMapCanvas: true,
    width: 1440,
    mapSettings: { aprs: true, aprsHiddenTypes: ['wx'] },
    dismissEmptyCatalog: true,
  },
  {
    name: 'after-aprs-map-wx-digi-hidden',
    path: '/?fixture=landing&tab=aprs&aprs=map',
    ready: 'aprs-map',
    width: 1440,
    prefill(cardId) {
      return {
        key: 'hbench.aprs.type-filters',
        value: JSON.stringify({
          byCard: {
            [cardId]: { hiddenTypes: ['wx', 'digi'], heard: 'any' },
          },
        }),
      };
    },
  },
  {
    name: 'after-aprs-map-selected',
    path: '/?fixture=landing&tab=aprs&aprs=map',
    ready: 'aprs-map',
    width: 1440,
    async selectMarker(page) {
      await page.goto(`${BASE}/?fixture=landing&tab=aprs&aprs=stations`, { waitUntil: 'domcontentloaded' });
      const row = page.locator('button', { hasText: 'W5XYZ' }).filter({ hasNotText: 'W5XYZ-' }).first();
      await row.click({ timeout: 30_000 });
      await expectSelection(page, 'W5XYZ');
      await page.getByRole('tab', { name: 'Map', exact: true }).click();
      await page
        .waitForFunction(() => document.documentElement.getAttribute('data-landing-ready') === 'aprs-map', {
          timeout: 180_000,
        })
        .catch(() => {});
      await page.waitForTimeout(4000);
    },
  },
];

async function readLandingCardId(page) {
  await page
    .waitForSelector('[data-radio-card-id]', { timeout: 120_000 })
    .catch(() => {});
  return page.evaluate(
    () => document.querySelector('[data-radio-card-id]')?.getAttribute('data-radio-card-id') ?? 'landing-home',
  );
}

async function captureOne(browser, shot, scheme) {
  const context = await browser.newContext({
    viewport: { width: shot.width, height: 900 },
    deviceScaleFactor: 2,
    colorScheme: scheme,
  });
  const page = await context.newPage();
  await page.goto(BASE, { waitUntil: 'domcontentloaded' });
  await page.evaluate((mode) => localStorage.setItem('ham-radio-color-mode', mode), scheme);

  if (shot.dismissEmptyCatalog) {
    await page.evaluate((key) => localStorage.setItem(key, 'true'), EMPTY_CATALOG_BANNER_STORAGE_KEY);
  }

  if (shot.mapSettings) {
    await page.evaluate((patch) => {
      localStorage.setItem(
        'ham-radio-map',
        JSON.stringify({
          repeaters: true,
          channels: true,
          log: true,
          stations: true,
          trips: true,
          aprs: true,
          groupSelection: 'all-stored',
          ...patch,
        }),
      );
    }, shot.mapSettings);
  }

  await page.goto(`${BASE}${shot.path}`, { waitUntil: 'domcontentloaded', timeout: 180_000 });

  if (shot.prefill) {
    const cardId = await readLandingCardId(page);
    const { key, value } = shot.prefill(cardId);
    await page.evaluate(([k, v]) => localStorage.setItem(k, v), [key, value]);
    await page.reload({ waitUntil: 'domcontentloaded' });
  }

  if (shot.ready) {
    await page
      .waitForFunction(
        (ready) => document.documentElement.getAttribute('data-landing-ready') === ready,
        shot.ready,
        { timeout: 120_000 },
      )
      .catch(() => {});
  }

  if (shot.waitMapCanvas) {
    await page.locator('.maplibregl-canvas').first().waitFor({ state: 'visible', timeout: 120_000 });
    await page.waitForTimeout(2000);
    const fit = page.getByRole('button', { name: 'Fit to data' });
    await fit.waitFor({ state: 'visible', timeout: 30_000 });
    await fit.click();
    await page.waitForTimeout(6000);
  }

  if (shot.selectMarker) {
    await shot.selectMarker(page);
  }

  await page.keyboard.press('Escape');
  await page.waitForTimeout(2000);

  const file = `${OUT}/${shot.name}-${scheme}.png`;
  await page.screenshot({ path: file });
  await context.close();
  console.log(`wrote ${file}`);
}

async function expectSelection(page, callsign) {
  await page.waitForFunction(
    (call) => Boolean(document.querySelector(`button[aria-current="true"] .font-mono`)?.textContent?.includes(call)),
    callsign,
    { timeout: 15_000 },
  ).catch(() => {});
}

const browser = await chromium.launch({ headless: true, args: ['--enable-unsafe-swiftshader'] });

for (const scheme of ['dark', 'light']) {
  for (const shot of shots) {
    await captureOne(browser, shot, scheme);
  }
}

await browser.close();