import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';

const BASE = process.env.RADIO_TABS_SCREENSHOT_BASE ?? 'http://127.0.0.1:3456';
const OUT = process.env.RADIO_TABS_SCREENSHOT_OUT ?? '/opt/cursor/artifacts';
const COLOR_MODE_KEY = 'ham-radio-color-mode';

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

/** @type {{ file: string; path: string; ready?: string; prepare?: import('playwright').Page => Promise<void> }[]} */
const shots = [
  {
    file: 'radio-tabs-aprs',
    path: '/?fixture=landing&tab=aprs',
    ready: 'aprs-stations',
    async prepare(page) {
      await page.locator('.v4-radio-row--selected, .font-mono.text-sm.font-medium.text-highlighted').first().waitFor({
        state: 'visible',
        timeout: 30_000,
      });
    },
  },
  {
    file: 'radio-tabs-packet',
    path: '/?fixture=landing&tab=packet',
    ready: 'radio-packet',
    async prepare(page) {
      const row = page.locator('.v4-packet-monitor-wrap tbody tr').filter({ hasNotText: 'No frames yet' }).first();
      await row.waitFor({ state: 'visible', timeout: 30_000 });
      await row.click({ timeout: 15_000 });
    },
  },
  {
    file: 'radio-tabs-cat',
    path: '/?fixture=landing&tab=cat',
    async prepare(page) {
      const catTab = page.getByRole('tab', { name: /^CAT$/i }).first();
      await catTab.waitFor({ state: 'visible', timeout: 60_000 });
      if ((await catTab.getAttribute('data-state')) !== 'active') {
        await catTab.click();
      }

      try {
        await page.waitForFunction(
          () => document.documentElement.getAttribute('data-landing-ready') === 'radio-cat',
          null,
          { timeout: 90_000 },
        );
      } catch {
        await page.locator('.v4-vfo-card').first().waitFor({ state: 'visible', timeout: 60_000 });
      }
    },
  },
];

const sessionShots = [
  { file: 'card-session-kiss-live', path: '/?fixture=landing&session=kiss&tab=channels' },
  { file: 'card-session-two-live', path: '/?fixture=landing&session=both&tab=channels' },
  { file: 'card-session-cat-only', path: '/?fixture=landing&session=cat&tab=channels' },
  { file: 'card-session-offline', path: '/?fixture=landing&session=offline&tab=channels' },
  { file: 'card-session-shared', path: '/?fixture=landing&session=shared&tab=channels' },
  {
    file: 'card-session-tooltip',
    path: '/?fixture=landing&session=both&tab=channels',
    async prepare(page) {
      await page.locator('.v4-session-chip').first().hover();
    },
  },
  {
    file: 'card-session-chip-popover',
    path: '/?fixture=landing&session=both&tab=channels',
    async prepare(page) {
      await page.locator('.v4-session-chip--live').first().click();
      await page.locator('.v4-radio-popover').first().waitFor({ state: 'visible', timeout: 15_000 });
    },
  },
  {
    file: 'card-session-disconnect-menu',
    path: '/?fixture=landing&session=both&tab=channels',
    async prepare(page) {
      await page.locator('.v4-session-actions [data-test="connect-menu"] button, .v4-session-actions button').first().click();
      await page.waitForTimeout(400);
    },
  },
  {
    file: 'card-session-shared-menu',
    path: '/?fixture=landing&session=shared&tab=channels',
    async prepare(page) {
      await page.locator('.v4-session-actions button').filter({ hasText: 'Disconnect' }).first().click();
      await page.waitForTimeout(400);
    },
  },
];

async function hideDevOverlays(page) {
  await page.addStyleTag({ content: DEV_OVERLAY_HIDE_CSS });
}

async function waitReady(page, token) {
  try {
    await page.waitForFunction(
      (ready) => document.documentElement.getAttribute('data-landing-ready') === ready,
      token,
      { timeout: 90_000 },
    );
  } catch {
    await page.waitForSelector('.v4-radio-subbar, [data-slot="toolbar"]', { timeout: 30_000 });
    await page.waitForTimeout(8_000);
  }
}

await mkdir(OUT, { recursive: true });

const browser = await chromium.launch({ headless: true, args: ['--enable-unsafe-swiftshader'] });
const failures = [];

for (const scheme of ['dark', 'light']) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    colorScheme: scheme,
  });

  await context.addInitScript(({ key, value }) => {
    try {
      localStorage.setItem(key, value);
      localStorage.setItem('nuxt-devtools-enabled', 'false');
    } catch {
      /* ignore */
    }
  }, { key: COLOR_MODE_KEY, value: scheme });

  for (const shot of [...shots, ...sessionShots]) {
    const page = await context.newPage();
    const outPath = `${OUT}/${shot.file}-${scheme}.png`;
    const problems = [];

    page.on('console', (message) => {
      if (message.type() === 'error' || message.type() === 'warning') {
        problems.push(`${message.type()}: ${message.text()}`);
      }
    });
    page.on('pageerror', (error) => {
      problems.push(`pageerror: ${error.message}`);
    });

    await page.goto(`${BASE}${shot.path}`, { waitUntil: 'domcontentloaded', timeout: 180_000 });
    await hideDevOverlays(page);
    if (shot.ready) {
      await waitReady(page, shot.ready);
    }
    if (shot.prepare) {
      await shot.prepare(page);
    }
    await page.waitForTimeout(800);
    await hideDevOverlays(page);
    const toasts = await page.locator('[data-slot="toast"], [role="alert"]').allInnerTexts();

    for (const toast of toasts) {
      problems.push(`toast: ${toast.replace(/\s+/g, ' ').trim()}`);
    }

    const overlayCounts = await page.evaluate(() => {
      const root = document.querySelector('nuxt-error-overlay-badge')?.shadowRoot;
      return root ? [...root.querySelectorAll('.mb-count')].map((node) => node.textContent?.trim() ?? '').filter(Boolean) : [];
    });

    for (const count of overlayCounts) {
      problems.push(`nuxt overlay: ${count}`);
    }

    await page.screenshot({ path: outPath, fullPage: false });

    if (problems.length > 0) {
      failures.push({ outPath, problems });
      console.log('PROBLEMS', outPath, problems);
    } else {
      console.log('OK', outPath);
    }
    await page.close();
  }

  await context.close();
}

await browser.close();

if (failures.length > 0) {
  process.exitCode = 1;
}
