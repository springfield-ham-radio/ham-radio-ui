import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';

const BASE = process.env.RADIO_TABS_SCREENSHOT_BASE ?? 'http://127.0.0.1:3456';
const OUT = process.env.RADIO_TABS_SCREENSHOT_OUT ?? '/opt/cursor/artifacts';
const COLOR_MODE_KEY = 'ham-radio-color-mode';
const DRIVER_VIEWPORT = { width: 1440, height: 1100 };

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
    file: 'driver-settings',
    path: '/?fixture=driver-codec&tab=driver&driverTab=settings',
    viewport: DRIVER_VIEWPORT,
    async prepare(page) {
      await openDriverSettings(page);
      await expectDriverElements(page, [
        ['struct header', '[data-test="driver-struct-header"]', 'pm0'],
        ['span line', '[data-test="driver-struct-header"]', '6 copies · stride 0x200 (512) · spans 0x0350–0x0D81'],
        ['address marker', '[data-test="driver-address-marker"]', '▾ pm0 · Copy 0 0x0350'],
        ['copy picker', '[data-test="driver-copy-picker"]', 'Copy 5'],
        ['byte strip', '[data-test="driver-byte-strip"]', '+49'],
        ['legend', '[data-test="driver-byte-legend"]', 'Reserved / padding'],
        ['group by', '[data-test="driver-group-by"]', '50 fields · 45 with menu numbers · 2 reserved'],
        ['type column', '[data-test="driver-field-table"]', 'u8 · enum'],
      ]);
      await scrollDriverPane(page, '[data-test="driver-settings-scroll"]', 'top');
    },
    measureDriverContrast: true,
  },
  {
    file: 'driver-settings-selected',
    path: '/?fixture=driver-codec&tab=driver&driverTab=settings',
    viewport: { width: DRIVER_VIEWPORT.width, height: 1500 },
    async prepare(page) {
      await openDriverSettings(page);
      const row = page.locator('[data-test="driver-field-table"] tr[data-field-id="pf1key"]').first();
      await row.click();
      await expectDriverElements(page, [
        ['selected row', '[data-test="driver-field-table"] tr[aria-selected="true"]', 'WX CH'],
        ['selected marker', '[data-test="driver-field-table"] tr[aria-selected="true"]', '◂ selected'],
        ['selected byte', '[data-test="driver-byte-strip"] .v4-driver-byte-cell--selected', '+27'],
      ]);
      await scrollDriverPane(page, '[data-test="driver-settings-scroll"]', 'top');
      await page.mouse.move(0, 0);
    },
    measureDriverContrast: true,
  },
  {
    file: 'driver-channels',
    path: '/?fixture=driver-codec&tab=driver&driverTab=channels',
    viewport: DRIVER_VIEWPORT,
    async prepare(page) {
      await page.evaluate(() => localStorage.removeItem('ham-radio-driver-codec-view'));
      await page.locator('[data-test="driver-channels-map"]').waitFor({ state: 'visible', timeout: 120_000 });
      await page.locator('[data-test="driver-field-table"] tr[data-field-id="duplex"]').first().click();
      await expectDriverElements(page, [
        ['record header', '[data-test="driver-record-header"]', 'Ch 001'],
        ['record name', '[data-test="driver-record-header"]', 'PTOWNV'],
        ['in use badge', '[data-test="driver-record-header"]', 'In use'],
        ['summary receive', '[data-test="driver-channel-summary"]', '145.150 MHz'],
        ['summary tone', '[data-test="driver-channel-summary"]', 'None'],
        ['flags strip', '[data-test="driver-byte-strip"]', 'flags (2 B)'],
        ['channels strip', '[data-test="driver-byte-strip"]', 'channels (16 B)'],
        ['names strip', '[data-test="driver-byte-strip"]', 'names (8 B)'],
        ['bit view', '[data-test="driver-bit-view"]', 'Byte +6 · 0x1716'],
        ['records count', '[data-test="driver-record-rail"]', '1 of 1,032 used'],
      ]);
      await scrollDriverPane(page, '[data-test="driver-channels-scroll"]', 'top');
      await page.mouse.move(0, 0);
    },
    measureDriverContrast: true,
  },
  {
    file: 'driver-settings-empty',
    path: '/?fixture=driver-codec&driverEmpty=1&tab=driver&driverTab=settings',
    viewport: DRIVER_VIEWPORT,
    async prepare(page) {
      await page.locator('[data-test="driver-settings-empty"]').waitFor({ state: 'visible', timeout: 120_000 });
    },
  },

  {
    file: 'driver-rail-picker-used',
    path: '/?fixture=driver-codec&tab=driver&driverTab=channels',
    railElement: '[data-test="driver-record-rail"]',
    async prepare(page) {
      await page.evaluate(() => localStorage.removeItem('ham-radio-driver-codec-view'));
      await page.locator('[data-test="driver-channels-map"]').waitFor({ state: 'visible', timeout: 120_000 });
      await page.locator('[data-test="driver-record-filter-used"]').waitFor({ state: 'visible', timeout: 30_000 });
      await page.getByText('PTOWNV', { exact: false }).first().waitFor({ state: 'visible', timeout: 30_000 });
    },
    measureRailContrast: true,
  },
  {
    file: 'driver-rail-picker-all',
    path: '/?fixture=driver-codec&tab=driver&driverTab=channels',
    railElement: '[data-test="driver-record-rail"]',
    async prepare(page) {
      await page.evaluate(() => localStorage.removeItem('ham-radio-driver-codec-view'));
      await page.locator('[data-test="driver-channels-map"]').waitFor({ state: 'visible', timeout: 120_000 });
      await page.locator('[data-test="driver-record-filter-all"]').click();
      await page.getByText('1 used', { exact: false }).first().waitFor({ state: 'visible', timeout: 30_000 });
      await page.locator('[data-test="driver-record-rail-list"]').evaluate((node) => {
        node.scrollTop = node.scrollHeight;
      });
      await page.getByText('Empty', { exact: true }).first().waitFor({ state: 'visible', timeout: 15_000 });
    },
    measureRailContrast: true,
  },
  {
    file: 'driver-rail-settings',
    path: '/?fixture=driver-codec&tab=driver&driverTab=settings',
    railElement: '[data-test="driver-settings-rail"]',
    async prepare(page) {
      await openDriverSettings(page);
      await page.getByText('21 structs', { exact: false }).first().waitFor({ state: 'visible', timeout: 30_000 });
      await page.getByText('PM memories', { exact: false }).first().waitFor({ state: 'visible', timeout: 30_000 });
      await page.getByText('×6', { exact: false }).first().waitFor({ state: 'visible', timeout: 15_000 });
    },
    measureRailContrast: true,
  },
  {
    file: 'driver-rail-empty-records',
    path: '/?fixture=driver-codec&tab=driver&driverTab=channels',
    railElement: '[data-test="driver-record-rail"]',
    railMinRows: 8,
    async prepare(page) {
      await page.evaluate(() => localStorage.removeItem('ham-radio-driver-codec-view'));
      await page.locator('[data-test="driver-channels-map"]').waitFor({ state: 'visible', timeout: 120_000 });
      await page.locator('[data-test="driver-codec-search"]').first().fill('rpt2');
      await page.locator('[data-test="driver-record-rail-empty"]').waitFor({ state: 'visible', timeout: 15_000 });
    },
    measureRailContrast: true,
  },
  {
    file: 'driver-rail-empty-settings',
    path: '/?fixture=driver-codec&tab=driver&driverTab=settings',
    railElement: '[data-test="driver-settings-rail"]',
    railMinRows: 8,
    async prepare(page) {
      await openDriverSettings(page);
      await page.locator('[data-test="driver-codec-search"]').first().fill('xyz');
      await page.locator('[data-test="driver-settings-rail-empty"]').waitFor({ state: 'visible', timeout: 15_000 });
    },
    measureRailContrast: true,
  },
  {
    file: 'driver-rail-channels-context',
    path: '/?fixture=driver-codec&tab=driver&driverTab=channels',
    viewport: DRIVER_VIEWPORT,
    async prepare(page) {
      await page.evaluate(() => localStorage.removeItem('ham-radio-driver-codec-view'));
      await page.locator('[data-test="driver-channels-map"]').waitFor({ state: 'visible', timeout: 120_000 });
      await page.locator('[data-test="driver-record-rail"]').waitFor({ state: 'visible', timeout: 30_000 });
    },
  },
  {
    file: 'driver-rail-settings-context',
    path: '/?fixture=driver-codec&tab=driver&driverTab=settings',
    viewport: DRIVER_VIEWPORT,
    async prepare(page) {
      await openDriverSettings(page);
      await page.locator('[data-test="driver-settings-rail"]').waitFor({ state: 'visible', timeout: 30_000 });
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

/**
 * Card header session states. Each shot waits for its chip labels and action, and
 * fails the run when the header does not match, so a blank or stale page cannot pass.
 * `overlay` adds room below the header for a tooltip, popover, or menu.
 *
 * @type {{
 *   file: string;
 *   path: string;
 *   chips: string[];
 *   action: string;
 *   menu: boolean;
 *   overlay?: { open: (page: import('playwright').Page) => Promise<void>; text: string };
 * }[]}
 */
const sessionShots = [
  {
    file: 'card-session-kiss-live',
    path: '/?fixture=landing&session=kiss&tab=channels',
    chips: ['✓ KISS'],
    action: 'Disconnect',
    menu: false,
  },
  {
    file: 'card-session-two-live',
    path: '/?fixture=landing&session=both&tab=channels',
    chips: ['✓ CAT', '✓ KISS'],
    action: 'Disconnect',
    menu: true,
  },
  {
    file: 'card-session-cat-only',
    path: '/?fixture=landing&session=cat&tab=channels',
    chips: ['✓ CAT', '○ APRS'],
    action: 'Disconnect',
    menu: false,
  },
  {
    file: 'card-session-offline',
    path: '/?fixture=landing&session=offline&tab=channels',
    chips: ['○ Offline'],
    action: 'Connect',
    menu: true,
  },
  {
    file: 'card-session-shared',
    path: '/?fixture=landing&session=shared&tab=packet',
    chips: ['✓ CAT'],
    action: 'Disconnect',
    menu: true,
  },
  {
    file: 'card-session-tooltip',
    path: '/?fixture=landing&session=cat&tab=channels',
    chips: ['✓ CAT', '○ APRS'],
    action: 'Disconnect',
    menu: false,
    overlay: {
      text: 'Connect from the APRS tab.',
      async open(page) {
        await page.locator('[data-test="session-chip"][data-state="idle"]').first().hover();
      },
    },
  },
  {
    file: 'card-session-chip-popover',
    path: '/?fixture=landing&session=both&tab=channels',
    chips: ['✓ CAT', '✓ KISS'],
    action: 'Disconnect',
    menu: true,
    overlay: {
      text: 'Copy diagnostics',
      async open(page) {
        await page.locator('[data-test="session-chip"]').filter({ hasText: 'KISS' }).first().click();
      },
    },
  },
  {
    file: 'card-session-disconnect-menu',
    path: '/?fixture=landing&session=both&tab=channels',
    chips: ['✓ CAT', '✓ KISS'],
    action: 'Disconnect',
    menu: true,
    overlay: {
      text: 'Disconnect both',
      async open(page) {
        await page.locator('.v4-session-actions [data-test="action"]').first().click();
      },
    },
  },
  {
    file: 'card-session-shared-menu',
    path: '/?fixture=landing&session=shared&tab=packet',
    chips: ['✓ CAT'],
    action: 'Disconnect',
    menu: true,
    overlay: {
      text: 'Switch to APRS',
      async open(page) {
        await page.locator('.v4-session-actions [data-test="action"]').first().click();
      },
    },
  },
];

const SESSION_OVERLAY_HEIGHT_PX = 260;

async function openDriverSettings(page) {
  await page.evaluate(() => localStorage.removeItem('ham-radio-driver-codec-view'));
  await page.locator('[data-test="driver-settings-map"]').waitFor({ state: 'visible', timeout: 120_000 });
  await page.locator('[data-test="driver-field-table"] tr[data-field-id="pf1key"]').first().waitFor({ timeout: 30_000 });
}

/** Fails the shot unless each `[name, selector, text]` element is visible and contains `text`. */
async function expectDriverElements(page, checks) {
  for (const [name, selector, text] of checks) {
    const node = page.locator(selector).filter({ hasText: text }).first();
    try {
      await node.waitFor({ state: 'visible', timeout: 15_000 });
    } catch {
      throw new Error(`${name}: no visible ${selector} containing "${text}"`);
    }
  }
}

async function scrollDriverPane(page, selector, where) {
  await page.locator(selector).first().evaluate((node, edge) => {
    node.scrollTop = edge === 'top' ? 0 : node.scrollHeight;
  }, where);
}

const DRIVER_RAIL_MIN_ROWS = 20;

/** Clip the full 288px rail from its header through at least `minRows` list rows (device pixels). */
async function screenshotDriverRail(page, selector, path, minRows = DRIVER_RAIL_MIN_ROWS) {
  const rail = page.locator(selector).first();
  await rail.scrollIntoViewIfNeeded();

  const clip = await rail.evaluate((node, rows) => {
    const rect = node.getBoundingClientRect();
    const list = node.querySelector('[data-test="driver-record-rail-list"], [data-test="driver-settings-rail-list"]');
    const sample =
      node.querySelector('.v4-driver-rail-record-row') ?? node.querySelector('.v4-driver-rail-settings-row');
    const rowHeight = sample?.getBoundingClientRect().height ?? 30;
    const listTop = list?.getBoundingClientRect().top ?? rect.top + 140;
    const height = Math.max(rect.height, listTop - rect.top + rowHeight * rows + 16);

    return {
      x: rect.left,
      y: rect.top,
      width: rect.width,
      height,
    };
  }, minRows);

  if (clip.width < 272) {
    throw new Error(`rail clip width ${clip.width.toFixed(1)}px < 288px expected (is the rail inside the viewport?)`);
  }

  await page.screenshot({
    path,
    clip: {
      x: clip.x,
      y: clip.y,
      width: Math.max(clip.width, 288),
      height: Math.min(clip.height, 920),
    },
  });
}

async function hideDevOverlays(page) {
  await page.addStyleTag({ content: DEV_OVERLAY_HIDE_CSS });
}

/**
 * Border and text pairs on the driver map, each resolved to sRGB in the page (canvas handles
 * oklch and color-mix) and composited over the first opaque ancestor background.
 */
async function measureDriverContrast(page) {
  return page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const rgba = (color) => {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = '#000';
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
      return [r, g, b, a / 255];
    };
    const over = (top, bottom) => top.slice(0, 3).map((c, i) => c * top[3] + bottom[i] * (1 - top[3]));
    const surface = (node) => {
      const layers = [];
      for (let el = node; el; el = el.parentElement) {
        const color = rgba(getComputedStyle(el).backgroundColor);
        if (color[3] > 0) {
          layers.push(color);
          if (color[3] >= 1) {
            break;
          }
        }
      }
      let result = [255, 255, 255];
      for (const layer of layers.reverse()) {
        result = over(layer, result);
      }
      return result;
    };
    const luminance = (rgb) => {
      const [r, g, b] = rgb.map((c) => {
        const v = c / 255;
        return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const ratio = (fg, bg) => {
      const [hi, lo] = [luminance(fg), luminance(bg)].sort((x, y) => y - x);
      return (hi + 0.05) / (lo + 0.05);
    };
    const pairs = [];
    const add = (target, node, fgColor, bgNode) => {
      const bg = surface(bgNode);
      const fg = over(rgba(fgColor), bg);
      pairs.push({ target, ratio: Number(ratio(fg, bg).toFixed(2)), fg: fg.map(Math.round), bg: bg.map(Math.round) });
    };
    const cell = document.querySelector('.v4-driver-byte-cell:not(.v4-driver-byte-cell--selected)');
    if (cell) {
      add('byte cell border / cell', cell, getComputedStyle(cell).borderTopColor, cell);
      add('byte cell border / strip', cell, getComputedStyle(cell).borderTopColor, cell.parentElement);
    }
    const chip = document.querySelector('[data-test="driver-menu-chip"]');
    if (chip) {
      add('menu chip border / row', chip, getComputedStyle(chip).borderTopColor, chip.parentElement);
      add('menu chip text / chip', chip, getComputedStyle(chip).color, chip);
    }
    return pairs;
  });
}

async function measureRailSearchContrast(page) {
  return page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const rgba = (color) => {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = '#000';
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
      return [r, g, b, a / 255];
    };
    const over = (top, bottom) => top.slice(0, 3).map((c, i) => c * top[3] + bottom[i] * (1 - top[3]));
    const surface = (node) => {
      const layers = [];
      for (let el = node; el; el = el.parentElement) {
        const color = rgba(getComputedStyle(el).backgroundColor);
        if (color[3] > 0) {
          layers.push(color);
          if (color[3] >= 1) {
            break;
          }
        }
      }
      let result = [255, 255, 255];
      for (const layer of layers.reverse()) {
        result = over(layer, result);
      }
      return result;
    };
    const luminance = (rgb) => {
      const [r, g, b] = rgb.map((c) => {
        const v = c / 255;
        return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const ratio = (fg, bg) => {
      const [hi, lo] = [luminance(fg), luminance(bg)].sort((x, y) => y - x);
      return (hi + 0.05) / (lo + 0.05);
    };
    const pairs = [];
    const add = (target, node, fgColor, bgNode) => {
      const bg = surface(bgNode);
      const fg = over(rgba(fgColor), bg);
      pairs.push({ target, ratio: Number(ratio(fg, bg).toFixed(2)), fg: fg.map(Math.round), bg: bg.map(Math.round) });
    };
    const search = document.querySelector('.v4-driver-rail-search');
    const input = search?.querySelector('input');
    if (search) {
      add('rail search border / field', search, getComputedStyle(search).borderTopColor, search);
    }
    if (input) {
      add('rail search text / input', input, getComputedStyle(input).color, input);
    }
    return pairs;
  });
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

/** Chip labels and the action button as rendered in the first card header. */
async function readSessionHeader(page) {
  return page.evaluate(() => {
    const row = document.querySelector('.v4-session-actions');
    if (!row) {
      return undefined;
    }

    const chips = [...row.querySelectorAll('[data-test="session-chip"]')].map((node) => node.textContent?.trim() ?? '');
    const action = row.querySelector('[data-test="action"]');
    return {
      chips,
      action: action?.getAttribute('data-label') ?? '',
      menu: action?.getAttribute('aria-haspopup') === 'menu',
      name: document.querySelector('[data-test="card-name"]')?.textContent?.trim() ?? '',
      model: document.querySelector('[data-test="card-model"]')?.textContent?.trim() ?? '',
      liveBadge: Boolean(document.querySelector('header .v4-status-live, header .v4-session-connected')),
    };
  });
}

async function waitSessionHeader(page, shot) {
  const want = JSON.stringify({ chips: shot.chips, action: shot.action, menu: shot.menu });
  const deadline = Date.now() + 90_000;
  let seen;

  while (Date.now() < deadline) {
    seen = await readSessionHeader(page);
    if (seen && JSON.stringify({ chips: seen.chips, action: seen.action, menu: seen.menu }) === want) {
      return seen;
    }
    await page.waitForTimeout(500);
  }

  throw new Error(`${shot.file}: header ${JSON.stringify(seen)} never matched ${want}`);
}

async function sessionHeaderClip(page, overlay) {
  const box = await page.locator('.v4-session-actions').first().evaluate((row) => {
    const header = row.closest('header');
    const rect = (header ?? row).getBoundingClientRect();
    return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
  });
  const top = Math.max(0, box.y - 8);

  return {
    x: Math.max(0, box.x - 8),
    y: top,
    width: box.width + 16,
    height: box.y - top + box.height + 8 + (overlay ? SESSION_OVERLAY_HEIGHT_PX : 0),
  };
}

await mkdir(OUT, { recursive: true });

const browser = await chromium.launch({ headless: true, args: ['--enable-unsafe-swiftshader'] });
const failures = [];
/** @type {{ file: string; scheme: string; target: string; ratio: number; fg: number[]; bg: number[] }[]} */
const driverContrastLog = [];

async function captureShot(context, shot, scheme, session) {
  const page = await context.newPage();
  if (shot.viewport) {
    await page.setViewportSize(shot.viewport);
  }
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

  let header;
  try {
    if (session) {
      header = await waitSessionHeader(page, shot);
      if (header.name !== 'Home' || header.model !== 'Kenwood TM-D710A') {
        problems.push(`header: expected name Home over model Kenwood TM-D710A ${JSON.stringify(header)}`);
      }
      if (header.liveBadge) {
        problems.push('header: Live pill or Connected pseudo-button still rendered');
      }
      if (shot.overlay) {
        await shot.overlay.open(page);
        await page.getByText(shot.overlay.text, { exact: false }).first().waitFor({ state: 'visible', timeout: 15_000 });
      }
    } else {
      if (shot.ready) {
        await waitReady(page, shot.ready);
      }
      if (shot.prepare) {
        await shot.prepare(page);
      }
      if (shot.measureRailContrast) {
        const pairs = await measureRailSearchContrast(page);
        for (const entry of pairs) {
          driverContrastLog.push({ file: shot.file, scheme, ...entry });
          const min = entry.target.includes('text') ? 4.5 : 3;
          if (entry.ratio < min) {
            problems.push(`driver rail contrast: ${entry.target} ${entry.ratio} < ${min}`);
          }
        }
      }
      if (shot.measureDriverContrast) {
        const pairs = await measureDriverContrast(page);
        for (const target of ['byte cell border / cell', 'byte cell border / strip', 'menu chip border / row', 'menu chip text / chip']) {
          const pair = pairs.find((entry) => entry.target === target);
          if (!pair) {
            problems.push(`driver contrast: ${target} not found`);
            continue;
          }
          driverContrastLog.push({ file: shot.file, scheme, ...pair });
          if (pair.ratio < 3) {
            problems.push(`driver contrast: ${target} ${pair.ratio} < 3 (${JSON.stringify(pair)})`);
          }
        }
      }
    }
  } catch (error) {
    problems.push(`capture: ${error instanceof Error ? error.message : String(error)}`);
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

  if (session && header) {
    await page.screenshot({ path: outPath, clip: await sessionHeaderClip(page, Boolean(shot.overlay)) });
  } else if (shot.railElement) {
    await screenshotDriverRail(page, shot.railElement, outPath, shot.railMinRows ?? DRIVER_RAIL_MIN_ROWS);
  } else {
    await page.screenshot({ path: outPath, fullPage: false });
  }

  if (problems.length > 0) {
    failures.push({ outPath, problems });
    console.log('PROBLEMS', outPath, problems);
  } else {
    console.log('OK', outPath, header ? JSON.stringify(header) : '');
  }
  await page.close();
}

/**
 * Saved radios on a two-pane board without `?fixture=landing`: a TM-D710A with saved
 * CAT and APRS ports (focused) beside a clone-only UV-5R, nothing connected.
 * Driver configs are added to `useState('radio-configurations')` as an install would.
 */
const REAL_SEED_NOW = 1_700_000_000_000;
const realBoardSeed = {
  'ham-radio-saved-radios': JSON.stringify({
    radios: [
      {
        id: 'radio-home',
        name: 'Home',
        manufacturer: 'Kenwood',
        model: 'kenwood-tm-d710a',
        serialPort: '/dev/cu.usbserial-cat',
        aprsSerialPort: '/dev/cu.usbserial-aprs',
        createdAt: REAL_SEED_NOW,
        updatedAt: REAL_SEED_NOW,
      },
      {
        id: 'radio-ht',
        name: "Bryan's HT",
        manufacturer: 'Baofeng',
        model: 'baofeng-uv5r',
        serialPort: '/dev/cu.usbserial-ht',
        createdAt: REAL_SEED_NOW,
        updatedAt: REAL_SEED_NOW,
      },
    ],
  }),
  'ham-radio-board': JSON.stringify({
    arrangement: 'columns',
    openIds: ['radio-home', 'radio-ht'],
    hiddenIds: [],
    focusedId: 'radio-home',
  }),
  'ham-radio-onboarding': JSON.stringify({ version: 1, status: 'completed', completedReason: 'existing-data', steps: {} }),
};

const realShots = [
  { file: 'card-session-offline-real', tabs: ['Channels', 'CAT', 'APRS', 'Packet'] },
];

async function readRealHeaders(page) {
  return page.evaluate(() =>
    [...document.querySelectorAll('.v4-session-actions')].map((row) => {
      const header = row.closest('header');
      const action = row.querySelector('[data-test="action"]');
      const style = action ? getComputedStyle(action) : undefined;
      return {
        name: header?.querySelector('[data-test="card-name"]')?.textContent?.trim() ?? '',
        focused: header?.classList.contains('v4-pane-header-focused') ?? false,
        chips: [...row.querySelectorAll('[data-test="session-chip"]')].map((node) => node.textContent?.trim() ?? ''),
        action: action?.getAttribute('data-label') ?? '',
        text: action?.textContent?.trim() ?? '',
        background: style?.backgroundColor ?? '',
        color: style?.color ?? '',
      };
    }),
  );
}

async function captureRealShot(context, shot, scheme) {
  const page = await context.newPage();
  if (shot.viewport) {
    await page.setViewportSize(shot.viewport);
  }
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

  await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded', timeout: 180_000 });
  await hideDevOverlays(page);
  const seen = [];

  try {
    await page.locator('.v4-session-actions').nth(1).waitFor({ state: 'visible', timeout: 90_000 });
    await page.evaluate(async () => {
      const [{ landingTmD710FixtureConfig }, { addToRadioFixtureConfig }] = await Promise.all([
        import('/_nuxt/utils/landing-tm-d710-dev-fixture.ts'),
        import('/_nuxt/utils/add-to-radio-dev-radio.ts'),
      ]);
      const state = document.querySelector('#__nuxt').__vue_app__.$nuxt.payload.state;
      const key = Object.keys(state).find((name) => name.endsWith('radio-configurations'));
      state[key] = [...state[key], landingTmD710FixtureConfig(), addToRadioFixtureConfig()];
    });

    for (const tab of shot.tabs) {
      await page.locator('.v4-radio-card-pane').first().getByRole('tab', { name: new RegExp(`^${tab}$`) }).first().click();
      const deadline = Date.now() + 30_000;
      let headers;

      while (Date.now() < deadline) {
        headers = await readRealHeaders(page);
        const [home, ht] = headers;
        if (
          home?.name === 'Home' &&
          home.focused &&
          home.chips.join(' ') === '○ Offline' &&
          home.action === 'Connect' &&
          home.text === 'Connect' &&
          ht?.name === "Bryan's HT" &&
          ht.chips.join(' ') === '○ Offline' &&
          ht.action === ''
        ) {
          break;
        }
        await page.waitForTimeout(250);
      }

      const [home, ht] = headers ?? [];
      seen.push({ tab, home, ht });

      if (home?.action !== 'Connect' || home.text !== 'Connect' || ht?.action !== '') {
        problems.push(`header on ${tab}: ${JSON.stringify(headers)}`);
      }

      const fill = await page.locator('header.v4-pane-header-focused').first().evaluate((node) =>
        getComputedStyle(node).getPropertyValue('--header-control-bg').trim(),
      );
      if (!home?.background || home.background === home.color || home.background.replace(/\s/g, '') === fill.replace(/\s/g, '')) {
        problems.push(`Connect not visible on ${tab}: background ${home?.background} color ${home?.color} header fill ${fill}`);
      }
    }

    await page.locator('.v4-radio-card-pane').first().getByRole('tab', { name: /^Channels$/ }).first().click();
    await page.waitForTimeout(800);
  } catch (error) {
    problems.push(`capture: ${error instanceof Error ? error.message : String(error)}`);
  }

  await hideDevOverlays(page);
  const toasts = await page.locator('[data-slot="toast"], [role="alert"]').allInnerTexts();

  for (const toast of toasts) {
    problems.push(`toast: ${toast.replace(/\s+/g, ' ').trim()}`);
  }

  const box = await page.evaluate(() => {
    const headers = [...document.querySelectorAll('.v4-session-actions')].map((row) => (row.closest('header') ?? row).getBoundingClientRect());
    if (headers.length === 0) {
      return undefined;
    }
    const left = Math.min(...headers.map((rect) => rect.left));
    const top = Math.min(...headers.map((rect) => rect.top));
    const right = Math.max(...headers.map((rect) => rect.right));
    const bottom = Math.max(...headers.map((rect) => rect.bottom));
    return { x: Math.max(0, left - 8), y: Math.max(0, top - 8), width: right - left + 16, height: bottom - top + 16 };
  });

  await page.screenshot({ path: outPath, ...(box ? { clip: box } : {}) });

  if (problems.length > 0) {
    failures.push({ outPath, problems });
    console.log('PROBLEMS', outPath, problems);
  } else {
    console.log('OK', outPath, JSON.stringify(seen.map(({ tab, home }) => [tab, home.action, home.background])));
  }
  await page.close();
}

const only = process.env.RADIO_TABS_SCREENSHOT_ONLY;

for (const scheme of ['dark', 'light']) {
  for (const [list, session] of [[shots, false], [sessionShots, true]]) {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 2,
      colorScheme: scheme,
    });

    await context.addInitScript(({ key, value }) => {
      try {
        localStorage.setItem(key, value);
        localStorage.setItem('nuxt-devtools-enabled', 'false');
        localStorage.setItem('ham-radio-driver-rail-width', '288');
      } catch {
        /* ignore */
      }
    }, { key: COLOR_MODE_KEY, value: scheme });

    for (const shot of list) {
      if (only && shot.file !== only) {
        continue;
      }
      await captureShot(context, shot, scheme, session);
    }

    await context.close();
  }

  const realContext = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 2,
    colorScheme: scheme,
  });
  await realContext.addInitScript((seed) => {
    for (const [key, value] of Object.entries(seed)) {
      localStorage.setItem(key, value);
    }
  }, { ...realBoardSeed, [COLOR_MODE_KEY]: scheme, 'nuxt-devtools-enabled': 'false' });

  for (const shot of realShots) {
    if (only && shot.file !== only) {
      continue;
    }
    await captureRealShot(realContext, shot, scheme);
  }

  await realContext.close();
}

await browser.close();

if (driverContrastLog.length > 0) {
  for (const entry of driverContrastLog) {
    console.log('DRIVER_CONTRAST', entry.file, entry.scheme, entry.target, entry.ratio, `fg=rgb(${entry.fg})`, `bg=rgb(${entry.bg})`);
  }
}

if (failures.length > 0) {
  process.exitCode = 1;
}
