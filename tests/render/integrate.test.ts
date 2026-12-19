import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { build } from '../../src/build.js';
import { regressionChecker, type RegressionChecker } from '../../src/check/regression.js';
import { parseConfig } from '../../src/config.js';
import { checkDir } from './helpers.js';

/**
 * Integrate mode on examples/ds-integration (docs/06 J7): `vernis check` passes with a scope limited
 * to Vernis elements, and the site renders identically with and without vernis.css once the
 * feature and the `target` elements are masked (D-034, D-048; comparison in src/check/regression.ts).
 */
const DS = fileURLToPath(new URL('../../examples/ds-integration/', import.meta.url));
const PAGES = ['site/index.html', 'site/compare.html'];

const parsed = parseConfig(readFileSync(join(DS, 'vernis.config.json'), 'utf8'));
const config = parsed.config!;
const built = build(config, { readFile: (path) => readFileSync(join(DS, path), 'utf8') });

let checker: RegressionChecker;
beforeAll(async () => {
  checker = await regressionChecker(DS, config, built.map!, built.css!);
});
afterAll(async () => {
  await checker?.close();
});

const compare = (path: string, width: number, css: string) => checker.compare(path, width, css);

describe('integrate mode: examples/ds-integration', { timeout: 180_000 }, () => {
  it('compiles with an imported DTCG theme, a policy and a target', () => {
    expect(built.diagnostics).toEqual([]);
    expect(checker.masks).toEqual(['.v-compare-table', '.product-card .price']);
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
