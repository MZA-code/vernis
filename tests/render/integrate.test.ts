import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, type Browser } from 'playwright';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { build } from '../../src/build.js';
import { startServer, type PageServer } from '../../src/check/server.js';
import { parseConfig } from '../../src/config.js';
import { checkDir } from './helpers.js';
import { decodePng, diffPixels } from './png.js';

/**
 * Integrate mode on examples/ds-integration (docs/06 J7): `vernis check` passes with a scope limited
 * to Vernis elements, and the site renders identically with and without vernis.css once the
 * feature and the `target` elements are masked (D-034, D-048).
 */
const DS = fileURLToPath(new URL('../../examples/ds-integration/', import.meta.url));
const PAGES = ['site/index.html', 'site/compare.html'];

const parsed = parseConfig(readFileSync(join(DS, 'vernis.config.json'), 'utf8'));
const config = parsed.config!;
const built = build(config, { readFile: (path) => readFileSync(join(DS, path), 'utf8') });

/** Masked elements: the roots of the Vernis components, and every element a `target` selects. */
const masks = [
  ...Object.entries(built.map!.classes)
    .filter(([, entry]) => !entry.part && !entry.variant)
    .map(([cls]) => `.${cls}`),
  ...built.map!.targets.map((t) => t.selector),
];

let browser: Browser;
let server: PageServer;
beforeAll(async () => {
  browser = await chromium.launch();
  server = await startServer(DS, new Map([[`/${config.out}`, built.css!]]));
});
afterAll(async () => {
  await browser?.close();
  await server?.close();
});

type Box = { width: number; height: number }[][];

/**
 * A full-page screenshot, masked. `css` replaces vernis.css (empty: the page without it). The masked
 * elements get the size measured with vernis.css (`boxes`) in both captures, so that a feature
 * whose own height changes does not move the rest of the page: what remains compared is exactly
 * the existing site outside the feature and the targets.
 */
async function capture(path: string, width: number, css: string, boxes?: Box): Promise<{ png: Buffer; boxes: Box }> {
  const context = await browser.newContext({ viewport: { width, height: config.viewportHeight }, deviceScaleFactor: 1 });
  try {
    const page = await context.newPage();
    await page.route(`**/${config.out}`, (route) => route.fulfill({ status: 200, contentType: 'text/css', body: css }));
    await page.goto(`${server.origin}/${path}`, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    const measured: Box = await page.evaluate(
      (selectors) => selectors.map((s) => [...document.querySelectorAll(s)].map((e) => ({ width: e.getBoundingClientRect().width, height: e.getBoundingClientRect().height }))),
      masks,
    );
    const sizes = boxes ?? measured;
    await page.evaluate(
      ({ selectors, sizes }) =>
        selectors.forEach((s, i) =>
          document.querySelectorAll<HTMLElement>(s).forEach((e, j) => {
            const box = sizes[i]?.[j];
            if (!box) return;
            for (const [property, value] of [
              ['box-sizing', 'border-box'],
              ['width', `${box.width}px`],
              ['height', `${box.height}px`],
              ['overflow', 'hidden'],
            ]) {
              e.style.setProperty(property!, value!, 'important');
            }
          }),
        ),
      { selectors: masks, sizes },
    );
    const png = await page.screenshot({ fullPage: true, animations: 'disabled', caret: 'hide', mask: masks.map((s) => page.locator(s)), maskColor: '#ff00ff' });
    return { png, boxes: measured };
  } finally {
    await context.close();
  }
}

async function compare(path: string, width: number, withCss: string): Promise<ReturnType<typeof diffPixels>> {
  const a = await capture(path, width, withCss);
  const b = await capture(path, width, '', a.boxes);
  if (a.png.equals(b.png)) return { sameSize: true, differing: 0 };
  return diffPixels(decodePng(a.png), decodePng(b.png));
}

describe('integrate mode: examples/ds-integration', { timeout: 180_000 }, () => {
  it('compiles with an imported DTCG theme, a policy and a target', () => {
    expect(built.diagnostics).toEqual([]);
    expect(masks).toEqual(['.v-compare-table', '.product-card .price']);
    // docs/04 §3.2: no reset, no color-scheme, only --v-* variables in the theme layer; target unlayered at the end.
    const css = built.css!;
    expect(css.startsWith('@layer vernis.theme, vernis.components, vernis.raw;\n')).toBe(true);
    expect(css).not.toContain('color-scheme');
    expect(css).not.toContain('vernis.reset');
    const themeLayer = css.slice(css.indexOf('@layer vernis.theme {'), css.indexOf('@layer vernis.components {'));
    expect(themeLayer.split('\n').filter((l) => l.includes(':') && !l.includes(':root')).every((l) => l.trim().startsWith('--v-'))).toBe(true);
    expect(css.trimEnd().endsWith('.product-card .price {\n  font-size: var(--v-text-l);\n  line-height: var(--v-leading-normal);\n  font-weight: var(--v-weight-strong);\n  color: var(--v-accent);\n}')).toBe(true);
  });

  it('passes vernis check; the defects of the existing site are only counted (docs/03 §3.4)', async () => {
    const result = await checkDir(DS);
    expect(result.diagnostics).toEqual([]);
    expect(result.summary).toMatchObject({ pages: 2, schemes: ['light'] });
    // The footer's 11px light text (contrast and size) and the logo link (tap) belong to the site.
    expect(result.summary.outsideScope).toBe(3);
  });

  it.each(PAGES.flatMap((page) => config.viewports.map((width) => [page, width] as const)))('renders %s identically with and without vernis.css at %ipx', async (page, width) => {
    expect(await compare(page, width, built.css!)).toEqual({ sameSize: true, differing: 0 });
  });

  it('detects a change of the existing site (the comparison can fail)', async () => {
    const leaking = `${built.css!}\nh1 { letter-spacing: 1px; }\n`;
    const result = await compare('site/compare.html', 1024, leaking);
    expect(result.sameSize).toBe(true);
    expect(result.differing).toBeGreaterThan(0);
  });
});
