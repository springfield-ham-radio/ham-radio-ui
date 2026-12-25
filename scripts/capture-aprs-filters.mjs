import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const EMPTY_CATALOG_BANNER_STORAGE_KEY = 'ham-radio-empty-catalog-banner-dismissed';
const BASE = process.env.APRS_FILTERS_CAPTURE_BASE ?? 'http://127.0.0.1:3456';
const OUT = process.env.APRS_FILTERS_CAPTURE_OUT ?? '/opt/cursor/artifacts/aprs-filters-captures';

const MAP_PAGE_APRS_CAMERA = { longitude: -97.775, latitude: 30.5, zoom: 11.7 };

mkdirSync(OUT, { recursive: true });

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
  await page.waitForTimeout(2000);
}

const shots = [
  {
    name: 'radio-aprs-stations',
    path: '/?fixture=landing&tab=aprs&aprs=stations',
    async prepare(page) {
      await waitLandingReady(page, 'aprs-stations');
      await page.getByText('All 7 shown').waitFor({ timeout: 30_000 });
      await page.getByRole('button', { name: /Last heard: 24 hours/ }).waitFor({ timeout: 15_000 });
      await page.getByRole('radio', { name: /Direct/ }).click();
      await page.getByText('Showing 9 of 11 stations').waitFor({ timeout: 30_000 });
    },
  },
  {
    name: 'radio-aprs-map',
    path: '/?fixture=landing&tab=aprs&aprs=map',
    async prepare(page) {
      await waitLandingReady(page, 'aprs-map');
      await page.getByRole('button', { name: /Last heard: 24 hours/ }).waitFor({ timeout: 30_000 });
      await page.getByText('Showing 11 of 11 on the map').first().waitFor({ timeout: 30_000 });
      await page.getByRole('button', { name: 'Reset filters' }).waitFor({ state: 'visible', timeout: 15_000 });
      await page.getByText('Filters this map only').waitFor({ timeout: 15_000 });
    },
  },
  {
    name: 'map-page-aprs',
    path: '/map?fixture=map',
    async setup(page) {
      await page.evaluate(
        ({ bannerKey, camera }) => {
          localStorage.setItem(bannerKey, 'true');
          localStorage.setItem(
            'ham-radio-map',
            JSON.stringify({
              repeaters: true,
              channels: true,
              log: false,
              stations: false,
              trips: false,
              aprs: true,
              groupSelection: 'all-stored',
              aprsHiddenTypes: [],
              aprsHeard: 'direct',
              aprsLastHeardMs: 86_400_000,
              camera,
            }),
          );
        },
        { bannerKey: EMPTY_CATALOG_BANNER_STORAGE_KEY, camera: MAP_PAGE_APRS_CAMERA },
      );
    },
    async prepare(page) {
      await page.locator('.maplibregl-canvas').first().waitFor({ state: 'visible', timeout: 120_000 });
      await page.getByText(/Showing \d+ of \d+ APRS stations/).waitFor({ timeout: 30_000 });
      await page.getByText('Filters APRS on the Map page only').waitFor({ timeout: 15_000 });
      await page.waitForTimeout(6000);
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

  if (shot.setup) {
    await shot.setup(page);
  }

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
    await captureOne(browser, shot, scheme);
  }
}

await browser.close();