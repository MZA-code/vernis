/**
 * R-002 (D-053): the focus ring of every focusable element contrasts with the color around it
 * (WCAG 1.4.11, >= 3), in light and dark mode. The ring sits outside an element that has no surface
 * of its own (on the color of its nearest painted ancestor) and inside an element that paints its own
 * surface (on that surface).
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parse, wcagContrast } from 'culori';
import { chromium, type Browser } from 'playwright';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { build } from '../../src/build.js';
import { resolvePages } from '../../src/check/pages.js';
import { parseConfig } from '../../src/config.js';
import { copyToTemp } from './helpers.js';

const EXAMPLES = fileURLToPath(new URL('../../examples/', import.meta.url));

interface Ring {
  selector: string;
  ring: string;
  around: string;
  offset: number;
  /** The ring comes from Vernis (the element carries a generated class), not from the site's CSS. */
  vernis: boolean;
}

/** Builds an example into a temporary copy, so that its page links the freshly compiled CSS. */
function builtCopy(example: string): { dir: string; pages: string[] } {
  const dir = copyToTemp(join(EXAMPLES, example));
  const parsed = parseConfig(readFileSync(join(dir, 'vernis.config.json'), 'utf8'));
  if (!parsed.config) throw new Error(JSON.stringify(parsed.diagnostics));
  const config = parsed.config;
  const result = build(config, { readFile: (path) => readFileSync(join(dir, path), 'utf8') });
  if (!result.css) throw new Error(JSON.stringify(result.diagnostics));
  const out = join(dir, config.out);
  mkdirSync(join(out, '..'), { recursive: true });
  writeFileSync(out, result.css);
  const files = resolvePages(config.pages, dir, config.root).pages.flatMap((p) => (p.file ? [p.file] : []));
  return { dir, pages: files };
}

let browser: Browser;
const copies: string[] = [];

beforeAll(async () => {
  browser = await chromium.launch();
});

afterAll(async () => {
  await browser.close();
  for (const dir of copies) rmSync(dir, { recursive: true, force: true });
});

async function rings(file: string, colorScheme: 'light' | 'dark'): Promise<Ring[]> {
  const context = await browser.newContext({ colorScheme, viewport: { width: 1024, height: 800 } });
  const page = await context.newPage();
  await page.goto(pathToFileURL(file).href);
  const found: Ring[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < 60; i++) {
    await page.keyboard.press('Tab');
    const ring = await page.evaluate(() => {
      const element = document.activeElement;
      if (!element || element === document.body) return null;
      const style = getComputedStyle(element);
      if (style.outlineStyle === 'none' || parseFloat(style.outlineWidth) === 0) return null;
      const painted = (e: Element) => {
        const bg = getComputedStyle(e).backgroundColor;
        return bg !== 'transparent' && !/^rgba\(.*,\s*0\)$/.test(bg);
      };
      const offset = parseFloat(style.outlineOffset);
      // Inside: the ring is on the element's own background; outside: on its nearest painted ancestor.
      let around: Element | null = offset < 0 ? element : element.parentElement;
      while (around && !painted(around)) around = around.parentElement;
      const selector = `${element.tagName.toLowerCase()}.${[...element.classList].join('.')}:${(element.textContent ?? '').trim().slice(0, 20)}`;
      return {
        selector,
        ring: style.outlineColor,
        around: around ? getComputedStyle(around).backgroundColor : 'Canvas',
        offset,
        vernis: [...element.classList].some((c) => c.startsWith('v-')),
      };
    });
    if (!ring) continue;
    if (seen.has(ring.selector)) break;
    seen.add(ring.selector);
    found.push(ring);
  }
  await context.close();
  return found;
}

describe('focus ring contrast (R-002, D-053)', () => {
  for (const example of ['landing', 'ds-integration']) {
    for (const scheme of ['light', 'dark'] as const) {
      it(`every focus ring of examples/${example} contrasts >= 3 with what surrounds it (${scheme})`, async () => {
        const { dir, pages } = builtCopy(example);
        copies.push(dir);
        const all: Ring[] = [];
        for (const page of pages) all.push(...(await rings(page, scheme)).filter((r) => r.vernis));
        expect(all.length).toBeGreaterThan(0);
        const failures = all
          .filter((r) => r.around !== 'Canvas')
          .map((r) => ({ ...r, contrast: Math.round(wcagContrast(parse(r.ring)!, parse(r.around)!) * 100) / 100 }))
          .filter((r) => r.contrast < 3);
        expect(failures).toEqual([]);
        // The case of R-002: the hero button (`surface accent`) of landing gets its ring inside.
        if (example === 'landing') expect(all.some((r) => r.offset < 0)).toBe(true);
      }, 60_000);
    }
  }
});
