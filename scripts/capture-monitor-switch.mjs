import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

const BASE = process.env.HBENCH_CAPTURE_BASE ?? 'http://127.0.0.1:3456';
const OUT = process.env.MONITOR_SWITCH_CAPTURE_OUT ?? '/cursor/stores/self/monitor-switch-captures';

mkdirSync(OUT, { recursive: true });

async function waitMonitorSwitchSettled(page) {
  await page.locator('[data-test="monitor-only"]').evaluate((el) =>
    new Promise((resolve) => {
      let done = false;
      const finish = () => {
        if (done) {
          return;
        }
        done = true;
        el.removeEventListener('transitionend', onEnd);
        resolve(undefined);
      };
      const onEnd = (event) => {
        if (event.target === el && event.propertyName === 'background-color') {
          finish();
        }
      };
      el.addEventListener('transitionend', onEnd);
      window.setTimeout(finish, 300);
    }),
  );
}

async function keyboardFocusMonitorSwitch(page) {
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  });
  await page.locator('header.v4-pane-header').first().focus();
  await page.waitForTimeout(50);

  for (let tab = 0; tab < 12; tab += 1) {
    await page.keyboard.press('Tab');
    const onSwitch = await page.evaluate(
      () => document.activeElement?.getAttribute('data-test') === 'monitor-only',
    );
    if (onSwitch) {
      const visible = await page.evaluate(() => {
        const el = document.activeElement;
        return el instanceof HTMLElement && el.matches(':focus-visible');
      });
      if (!visible) {
        throw new Error('Monitor switch focused but :focus-visible is false after keyboard Tab');
      }
      return;
    }
  }

  throw new Error('Monitor switch not reached via keyboard Tab');
}

async function setMonitorSwitch(page, checked) {
  const sw = page.locator('[data-test="monitor-only"]');
  const state = await sw.getAttribute('data-state');
  if ((checked && state !== 'checked') || (!checked && state === 'checked')) {
    await sw.click();
    await waitMonitorSwitchSettled(page);
  }
  await page.waitForFunction(
    (want) => document.querySelector('[data-test="monitor-only"]')?.getAttribute('data-state') === want,
    checked ? 'checked' : 'unchecked',
    { timeout: 10_000 },
  );
}

const shots = [
  {
    file: 'after-monitor-header-cat-live-off',
    path: '/?fixture=landing&session=cat&tab=aprs',
    async prepare(page) {
      await setMonitorSwitch(page, false);
      await page.waitForSelector('[data-test="session-chip"]', { timeout: 90_000 });
    },
  },
  {
    file: 'after-monitor-switch-on-rx-hint',
    path: '/?fixture=landing&session=cat&tab=aprs',
    async prepare(page) {
      await setMonitorSwitch(page, true);
      await page.locator('[data-test="monitor-rx-only-hint"]').waitFor({ state: 'visible', timeout: 30_000 });
    },
  },
  {
    file: 'after-monitor-switch-focused',
    path: '/?fixture=landing&session=cat&tab=aprs',
    async prepare(page) {
      await setMonitorSwitch(page, true);
      await page.locator('[data-test="monitor-rx-only-hint"]').waitFor({ state: 'visible', timeout: 30_000 });
      await keyboardFocusMonitorSwitch(page);
    },
  },
  {
    file: 'after-monitor-switch-focused-off',
    path: '/?fixture=landing&session=cat&tab=aprs',
    async prepare(page) {
      await setMonitorSwitch(page, false);
      await keyboardFocusMonitorSwitch(page);
    },
  },
];

async function landingReady(page) {
  await page.waitForSelector('[data-test="monitor-only"], .v4-session-actions', { timeout: 90_000 });
  await page.waitForTimeout(1_500);
}

async function clipHeader(page) {
  return page.locator('header.v4-pane-header').first().evaluate((header) => {
    const rect = header.getBoundingClientRect();
    return {
      x: Math.max(0, rect.x - 8),
      y: Math.max(0, rect.y - 6),
      width: rect.width + 16,
      height: rect.height + 14,
    };
  });
}

async function assertNoHeaderScrollbar(page, label) {
  const scroll = await page.locator('header.v4-pane-header').first().evaluate((header) => ({
    sw: header.scrollWidth,
    cw: header.clientWidth,
    sh: header.scrollHeight,
    ch: header.clientHeight,
    ox: getComputedStyle(header).overflowX,
  }));
  if (scroll.sw > scroll.cw + 1 || scroll.sh > scroll.ch + 1) {
    throw new Error(`${label}: header overflow ${JSON.stringify(scroll)}`);
  }
}

const browser = await chromium.launch({ headless: true, args: ['--enable-unsafe-swiftshader'] });

for (const scheme of ['dark', 'light']) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 2,
    colorScheme: scheme,
  });

  for (const shot of shots) {
    const page = await context.newPage();
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto(`${BASE}${shot.path}`, { waitUntil: 'domcontentloaded', timeout: 90_000 });
    await landingReady(page);
    if (scheme === 'dark') {
      await page.evaluate(() => document.documentElement.classList.add('dark'));
    } else {
      await page.evaluate(() => document.documentElement.classList.remove('dark'));
    }
    await shot.prepare(page);
    await assertNoHeaderScrollbar(page, shot.file);
    const clip = await clipHeader(page);
    const outPath = `${OUT}/${shot.file}-${scheme}.png`;
    await page.screenshot({ path: outPath, clip });
    console.log(`wrote ${outPath}`);
    await page.close();
  }

  await context.close();
}

await browser.close();