import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const BASE = process.env.APRS_MAP_TYPES_CAPTURE_BASE ?? 'http://127.0.0.1:3456';
const OUT = process.env.APRS_MAP_TYPES_CAPTURE_OUT ?? '/cursor/stores/self/aprs-map-type-captures';

mkdirSync(OUT, { recursive: true });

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
    ready: null,
    width: 1440,
    mapSettings: { aprs: true, aprsHiddenTypes: ['wx'] },
  },
  {
    name: 'after-aprs-map-two-types-hidden',
    path: '/?fixture=landing&tab=aprs&aprs=map',
    ready: 'aprs-map',
    width: 1440,
    prefill(cardId) {
      return {
        key: 'hbench.aprs.type-filters',
        value: JSON.stringify({
          byCard: {
            [cardId]: { hiddenTypes: ['wx', 'other'], heard: 'any' },
          },
        }),
      };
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

  if (shot.mapSettings) {
    await page.evaluate((patch) => {
      const current = JSON.parse(localStorage.getItem('ham-radio-map') ?? '{}');
      localStorage.setItem(
        'ham-radio-map',
        JSON.stringify({
          repeaters: true,
          channels: true,
          log: true,
          stations: true,
          trips: true,
          groupSelection: 'all-stored',
          ...current,
          ...patch,
        }),
      );
    }, shot.mapSettings);
  }

  const landingCardId = 'landing-home';

  if (shot.prefill) {
    const { key, value } = shot.prefill(landingCardId);
    await page.evaluate(([k, v]) => localStorage.setItem(k, v), [key, value]);
  }

  await page.goto(`${BASE}${shot.path}`, { waitUntil: 'domcontentloaded', timeout: 180_000 });

  if (shot.ready) {
    await page
      .waitForFunction(
        (ready) => document.documentElement.getAttribute('data-landing-ready') === ready,
        shot.ready,
        { timeout: 120_000 },
      )
      .catch(() => {});
  }

  await page.keyboard.press('Escape');
  await page.waitForTimeout(1500);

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