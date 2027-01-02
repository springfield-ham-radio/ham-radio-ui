import { chromium } from 'playwright';
import { mkdirSync, readdirSync, unlinkSync } from 'node:fs';

const EMPTY_CATALOG_BANNER_STORAGE_KEY = 'ham-radio-empty-catalog-banner-dismissed';
const BASE = process.env.APRS_MAP_TYPES_CAPTURE_BASE ?? 'http://127.0.0.1:3456';
const OUT = process.env.APRS_MAP_TYPES_CAPTURE_OUT ?? '/cursor/stores/self/aprs-map-type-captures';

/** Austin stations of the `?fixture=map` APRS layer (W5XYZ, N5DIGI, K5KTF-4). */
const MAP_PAGE_APRS_CAMERA = { longitude: -97.775, latitude: 30.5, zoom: 11.7 };

const only = process.env.APRS_MAP_TYPES_CAPTURE_ONLY?.split(',');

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
    () => [...document.querySelectorAll('[role="tooltip"], [data-state="open"][role="dialog"]')].every(
      (element) => !(element instanceof HTMLElement) || element.offsetParent === null,
    ),
    undefined,
    { timeout: 10_000 },
  ).catch(() => {});
  await page.waitForTimeout(1500);
}

async function toggleTypeChipOff(page, label) {
  const chip = page.locator(`button[aria-label="Hide ${label}"]:visible`).first();
  await chip.click();
  await page.locator(`button[aria-label="Show ${label}"]:visible`).first().waitFor({ timeout: 10_000 });
}

async function visibleStatusLine(page) {
  return page.getByText(/on the map/).filter({ visible: true }).first().textContent();
}

async function legendShapeCount(page) {
  return page.locator('[data-test="map-legend-pill"]:visible svg').count();
}

const shots = [
  {
    name: 'after-aprs-map',
    path: '/?fixture=landing&tab=aprs&aprs=map',
    width: 1440,
    async prepare(page) {
      await waitLandingReady(page, 'aprs-map');
    },
  },
  {
    name: 'after-aprs-map-narrow',
    path: '/?fixture=landing&tab=aprs&aprs=map',
    width: 900,
    async prepare(page) {
      await waitLandingReady(page, 'aprs-map');
    },
  },
  {
    name: 'after-aprs-list-chips',
    path: '/?fixture=landing&tab=aprs&aprs=stations',
    width: 1440,
    async prepare(page) {
      await waitLandingReady(page, 'aprs-stations');
      await toggleTypeChipOff(page, 'WX');
    },
  },
  {
    name: 'after-aprs-map-wx-digi-hidden',
    path: '/?fixture=landing&tab=aprs&aprs=map',
    width: 1440,
    async prepare(page) {
      await waitLandingReady(page, 'aprs-map');
      const before = await visibleStatusLine(page);
      const legendBefore = await legendShapeCount(page);
      await toggleTypeChipOff(page, 'WX');
      await toggleTypeChipOff(page, 'Digipeater');
      await page.waitForTimeout(1500);
      const after = await visibleStatusLine(page);
      const legendAfter = await legendShapeCount(page);
      const pressed = await page.locator('button.v4-map-layer-chip:visible').evaluateAll(
        (buttons) => buttons.map((button) => `${button.textContent?.trim()}=${button.getAttribute('aria-pressed')}`),
      );

      if (before === after || legendAfter >= legendBefore) {
        throw new Error(`hidden state did not apply: status "${before}" -> "${after}", legend ${legendBefore} -> ${legendAfter}`);
      }

      console.log(`  status "${before?.trim()}" -> "${after?.trim()}"; legend ${legendBefore} -> ${legendAfter}; chips ${pressed.join(', ')}`);
    },
  },
  {
    name: 'after-aprs-map-selected',
    path: '/?fixture=landing&tab=aprs&aprs=map',
    width: 1440,
    async prepare(page) {
      // The map must lay out while visible first; a map first sized inside a hidden tab centers off-screen.
      await waitLandingReady(page, 'aprs-map');
      await page.getByRole('tab', { name: /^Stations/ }).click();
      await page.locator('button:visible', { hasText: 'W5XYZ' }).filter({ hasNotText: 'W5XYZ-' }).first().click();
      await page.waitForFunction(
        () => document.querySelector('button[aria-current="true"] .font-mono')?.textContent?.trim() === 'W5XYZ',
        undefined,
        { timeout: 15_000 },
      );
      await page.getByRole('tab', { name: 'Map', exact: true }).click();
      const tip = page.locator('.maplibregl-popup-tip:visible').first();
      await tip.waitFor({ timeout: 30_000 });
      await page.waitForTimeout(1500);

      for (let step = 0; step < 6; step += 1) {
        const box = await tip.boundingBox();

        if (!box) {
          throw new Error('selected marker popup is not anchored on the map');
        }

        await page.mouse.move(box.x + box.width / 2, box.y - 14);
        await page.mouse.wheel(0, -600);
        await page.waitForTimeout(1000);
      }

      await page.waitForTimeout(3000);
    },
  },
  {
    name: 'after-map-page-layers',
    path: '/map?fixture=map',
    width: 1440,
    async setup(page) {
      await page.evaluate(
        ({ bannerKey, camera }) => {
          localStorage.setItem(bannerKey, 'true');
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
              aprsHiddenTypes: [],
              camera,
            }),
          );
        },
        { bannerKey: EMPTY_CATALOG_BANNER_STORAGE_KEY, camera: MAP_PAGE_APRS_CAMERA },
      );
    },
    async prepare(page) {
      await page.locator('.maplibregl-canvas').first().waitFor({ state: 'visible', timeout: 120_000 });
      await page.waitForTimeout(8000);

      if (await page.getByText('No radio modules installed').isVisible()) {
        throw new Error('empty-catalog banner is still showing');
      }
    },
  },
];

async function captureOne(browser, shot, scheme) {
  const context = await browser.newContext({
    viewport: { width: shot.width, height: 900 },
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
    if (!only || only.includes(shot.name)) {
      await captureOne(browser, shot, scheme);
    }
  }
}

await browser.close();
