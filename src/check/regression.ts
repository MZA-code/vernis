/**
 * Non-regression of integrate mode (docs/06 J7, D-034, D-048): a page renders identically with and
 * without vernis.css once the roots of the Vernis components and the `target` elements are masked.
 * The masked elements get, in both captures, the size measured with vernis.css, so that the
 * feature's own height does not move the rest of the page. Used by the J7 test and by experiment E3
 * (experiments/e3-design-system); not part of the CLI.
 */
import { chromium, type Browser } from 'playwright';
import type { SourceMap } from '../compile/compile.js';
import type { Config } from '../config.js';
import { decodePng, diffPixels } from '../util/png.js';
import { startServer, type PageServer } from './server.js';

type Boxes = { width: number; height: number }[][];

export interface Comparison {
  sameSize: boolean;
  /** Differing pixels; -1 when the sizes differ. */
  differing: number;
  first?: { x: number; y: number };
}

export interface RegressionChecker {
  /** Selectors masked in both captures. */
  masks: string[];
  /** Compares `path` (relative to `root`) at `width`, with `css` as vernis.css and without it. */
  compare(path: string, width: number, css: string): Promise<Comparison>;
  close(): Promise<void>;
}

/** Masked elements: the roots of the Vernis components, and every element a `target` selects. */
export function regressionMasks(map: SourceMap): string[] {
  return [
    ...Object.entries(map.classes)
      .filter(([, entry]) => !entry.part && !entry.variant)
      .map(([cls]) => `.${cls}`),
    ...map.targets.map((t) => t.selector),
  ];
}

/** Starts Chromium and a page server on `rootDir` (absolute); `css` is served at `config.out`. */
export async function regressionChecker(rootDir: string, config: Config, map: SourceMap, css: string): Promise<RegressionChecker> {
  const masks = regressionMasks(map);
  const browser: Browser = await chromium.launch();
  let server: PageServer;
  try {
    server = await startServer(rootDir, new Map([[`/${config.out}`, css]]));
  } catch (error) {
    await browser.close();
    throw error;
  }

  const capture = async (path: string, width: number, sheet: string, boxes?: Boxes): Promise<{ png: Buffer; boxes: Boxes }> => {
    const context = await browser.newContext({ viewport: { width, height: config.viewportHeight }, deviceScaleFactor: 1 });
    try {
      const page = await context.newPage();
      await page.route(`**/${config.out}`, (route) => route.fulfill({ status: 200, contentType: 'text/css', body: sheet }));
      await page.goto(`${server.origin}/${path}`, { waitUntil: 'load' });
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
      const measured: Boxes = await page.evaluate(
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
  };

  return {
    masks,
    async compare(path, width, withCss) {
      const a = await capture(path, width, withCss);
      const b = await capture(path, width, '', a.boxes);
      if (a.png.equals(b.png)) return { sameSize: true, differing: 0 };
      return diffPixels(decodePng(a.png), decodePng(b.png));
    },
    async close() {
      await browser.close();
      await server.close();
    },
  };
}
