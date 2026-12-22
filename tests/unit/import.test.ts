import { describe, expect, it } from 'vitest';
import { build } from '../../src/build.js';
import { DEFAULT_CONFIG } from '../../src/config.js';
import { applyEdits } from '../../src/fix/apply.js';
import { candidates, mixOklch } from '../../src/theme/import.js';
import { parseCssVars, parseDtcg, type TokenFile } from '../../src/theme/tokens.js';

const tokens = (result: ReturnType<typeof parseDtcg>): TokenFile => {
  if ('error' in result) throw new Error(result.error);
  return result.file;
};

describe('DTCG parser', () => {
  it('reads groups, inherited $type, aliases and object values', () => {
    const file = tokens(
      parseDtcg(
        JSON.stringify({
          color: { $type: 'color', brand: { 600: { $value: '#0b5cad' } }, accent: { $value: '{color.brand.600}' }, obj: { $value: { colorSpace: 'srgb', components: [1, 0, 0], hex: '#ff0000' } } },
          space: { m: { $type: 'dimension', $value: { value: 16, unit: 'px' } }, alias: { $value: '{space.m}' } },
          font: { body: { $type: 'fontFamily', $value: ['Segoe UI', 'sans-serif'] } },
        }),
      ),
    );
    expect(file.tokens.get('color.accent')).toEqual({ name: 'color.accent', kind: 'color', value: '#0b5cad', emit: '#0b5cad' });
    expect(file.tokens.get('color.obj')?.value).toBe('#ff0000');
    expect(file.tokens.get('space.m')).toMatchObject({ kind: 'dimension', value: '16px' });
    // An alias takes the type of the token it points to.
    expect(file.tokens.get('space.alias')).toMatchObject({ kind: 'dimension', value: '16px' });
    expect(file.tokens.get('font.body')).toMatchObject({ kind: 'fontFamily', value: '"Segoe UI", sans-serif' });
  });

  it('reports broken aliases and cycles on the token, not on the file', () => {
    const file = tokens(parseDtcg(JSON.stringify({ a: { $value: '{b}' }, b: { $value: '{a}' }, c: { $value: '{nowhere}' }, d: { $value: '#fff' } })));
    expect(file.tokens.get('a')?.problem).toBe('alias cycle {a} → {b} → {a}');
    expect(file.tokens.get('c')?.problem).toBe('alias {nowhere} points to no token');
    expect(file.tokens.get('d')?.kind).toBe('color');
  });

  it('refuses a file that is not JSON or has no token', () => {
    expect(parseDtcg('{ nope')).toMatchObject({ error: expect.stringContaining('not valid JSON') });
    expect(parseDtcg('{"color": {}}')).toEqual({ error: 'it contains no token (objects with a `$value`)' });
  });
});

describe('css-vars parser', () => {
  it('references the property and resolves var() for the measures; the first declaration wins', () => {
    const result = parseCssVars(':root { /* c */ --blue: #1d4ed8; --brand: var(--blue); --x: var(--missing, 4px); --space: calc(1rem + 2px) }\n@media (prefers-color-scheme: dark) { :root { --blue: #000 } }');
    const file = tokens(result);
    expect(file.tokens.get('--brand')).toEqual({ name: '--brand', kind: 'color', emit: 'var(--brand)', value: '#1d4ed8' });
    expect(file.tokens.get('--x')).toMatchObject({ kind: 'dimension', value: '4px' });
    expect(file.tokens.get('--space')?.kind).toBe('dimension');
    expect(parseCssVars('a { color: red }')).toEqual({ error: 'it declares no custom property (`--name: value;`)' });
  });
});

describe('color-mix in OKLCH', () => {
  it('interpolates lightness and chroma, and takes the hue of the chromatic color', () => {
    expect(mixOklch({ l: 1, c: 0, h: 0 }, { l: 0.5, c: 0.2, h: 250 }, 0.5)).toEqual({ l: 0.75, c: 0.1, h: 250 });
    expect(mixOklch({ l: 0.5, c: 0.1, h: 350 }, { l: 0.5, c: 0.1, h: 10 }, 0.5).h).toBe(0);
  });
});

describe('candidates for VRN303', () => {
  const file = tokens(
    parseDtcg(JSON.stringify({ color: { $type: 'color', feedback: { error: { $value: '#b00' } }, brand: { 500: { $value: '#00f' }, 600: { $value: '#00a' } } }, spacing: { $type: 'dimension', xxl: { $value: '48px' }, md: { $value: '16px' } } })),
  );
  it('finds a clear candidate by family and step names', () => {
    expect(candidates('danger', file)).toEqual({ names: ['color.feedback.error'], clear: 'color.feedback.error' });
    expect(candidates('space.2xl', file)).toEqual({ names: ['spacing.xxl', 'spacing.md'], clear: 'spacing.xxl' });
    expect(candidates('space.m', file).clear).toBe('spacing.md');
  });
  it('lists the candidates without choosing when several fit', () => {
    expect(candidates('accent', file)).toEqual({ names: ['color.brand.500', 'color.brand.600'] });
  });
});

/** `vernis build` of an integrate-mode program; `files` holds the sources and token files. */
function run(files: Record<string, string>, entry = 'main.vrn') {
  return build({ ...DEFAULT_CONFIG, entry, mode: 'integrate' }, { readFile: (path) => files[path] });
}

const DTCG = JSON.stringify({
  color: {
    $type: 'color',
    white: { $value: '#ffffff' },
    ink: { $value: '#1b1f24' },
    brand: { $value: '#0b5cad' },
    yellow: { $value: '#ffd60a' },
    error: { $value: '#b42318' },
  },
  spacing: { $type: 'dimension', s: { $value: '8px' }, m: { $value: '16px' } },
  size: { $type: 'dimension', s: { $value: '14px' }, m: { $value: '16px' } },
});

const HEAD = 'theme from "../tokens.json" format dtcg {\n  map color.white -> bg\n  map color.ink -> fg\n  map color.brand -> accent\n  map spacing.* -> space\n}\n';

describe('integrate mode build', () => {
  it('resolves the path of theme from relative to the declaring file, and emits only --v-* variables', () => {
    const result = run({ 'style/main.vrn': `${HEAD}card { pad m; surface accent }\n`, 'tokens.json': DTCG }, 'style/main.vrn');
    expect(result.diagnostics).toEqual([]);
    const css = result.css!;
    expect(css).toContain('--v-surface-base-accent: #0b5cad;');
    expect(css).toContain('--v-surface-base-muted: color-mix(in oklch, var(--v-surface-base-fg) 70%, var(--v-surface-base-bg));');
    // On the accent surface, the text is bg or fg, whichever contrasts more with the accent.
    expect(css).toContain('--v-surface-accent-fg: var(--v-surface-base-bg);');
    expect(css).not.toContain('color-scheme');
    expect(css).not.toContain('--v-gray-');
    expect(result.theme?.params.scheme).toBe('light');
  });

  it('picks fg on a light accent, and falls back to the surface text for derived roles that miss the target', () => {
    const result = run({ 'main.vrn': HEAD.replace('../', '').replace('color.brand -> accent', 'color.yellow -> accent'), 'tokens.json': DTCG });
    expect(result.css).toContain('--v-surface-accent-fg: var(--v-surface-base-fg);');
    expect(result.css).toContain('--v-surface-accent-accent: var(--v-surface-accent-fg);');
    // A yellow accent is the design system's choice: reported on the base surface, never changed.
    expect(result.diagnostics.map((d) => [d.code, d.source?.line, d.measured])).toEqual([['VRN304', 4, 1.41]]);
    expect(result.css).toContain('--v-surface-base-accent: #ffd60a;');
  });

  it('reports a missing or unreadable token file (VRN302) and stops', () => {
    const missing = run({ 'style/main.vrn': HEAD }, 'style/main.vrn');
    expect(missing.css).toBeUndefined();
    expect(missing.diagnostics.map((d) => [d.code, d.source?.line, d.source?.col])).toEqual([['VRN302', 1, 12]]);
    expect(missing.diagnostics[0]!.message).toContain('`tokens.json`');
    expect(missing.diagnostics[0]!.message).toContain('relative to the .vrn file');
    const invalid = run({ 'main.vrn': HEAD.replace('../', ''), 'tokens.json': '{' });
    expect(invalid.diagnostics[0]!.message).toContain('not valid JSON');
  });

  it('refuses an absolute token path (VRN302) and warns when it leaves the project (VRN213, R-023)', () => {
    const absolute = run({ 'main.vrn': HEAD.replace('../tokens.json', '/etc/tokens.json') });
    expect(absolute.diagnostics.map((d) => [d.code, d.source?.line, d.source?.col])).toEqual([['VRN302', 1, 12]]);
    expect(absolute.diagnostics[0]!.message).toContain('absolute path `/etc/tokens.json`');
    const outside = run({ 'main.vrn': HEAD, '../tokens.json': DTCG });
    expect(outside.diagnostics.map((d) => [d.code, d.severity])).toEqual([['VRN213', 'warning']]);
    expect(outside.css).toBeDefined();
  });

  it('checks the kind of a mapped token and the format of the source (VRN302)', () => {
    const files = { 'main.vrn': `${HEAD.replace('../', '').replace('}', '  map spacing.m -> danger\n  map "--brand" -> success\n}')}`, 'tokens.json': DTCG };
    const messages = run(files).diagnostics.map((d) => `${d.code} ${d.message}`);
    expect(messages).toEqual([
      'VRN302 Token `spacing.m` (`16px`) is a dimension: `danger` needs a color.',
      'VRN302 `--brand` is a custom property, but `tokens.json` is read as `dtcg`: map a token path (`color.brand.600`), or use `format css-vars` with a CSS file.',
    ]);
  });

  it('refuses a wildcard to a role and a single token to a whole scale (VRN201)', () => {
    const files = { 'main.vrn': 'theme from "t.json" format dtcg {\n  map color.* -> accent\n  map spacing.m -> space\n}\n', 't.json': DTCG };
    expect(run(files).diagnostics.map((d) => [d.code, d.source?.line])).toEqual([
      ['VRN201', 2],
      ['VRN201', 3],
    ]);
  });

  it('requires bg, fg and accent (VRN303 at theme from, with the map to add)', () => {
    const files = { 'main.vrn': 'theme from "t.json" format dtcg {\n  map color.white -> bg\n  map color.ink -> fg\n}\n', 't.json': DTCG };
    const [d] = run(files).diagnostics;
    expect([d!.code, d!.source]).toEqual(['VRN303', { file: 'main.vrn', line: 1, col: 1 }]);
    expect(d!.fix[0]!.label).toBe('Add `map color.brand -> accent` to theme from');
    expect(applyEdits(files['main.vrn'], d!.fix[0]!.edits)).toBe('theme from "t.json" format dtcg {\n  map color.white -> bg\n  map color.ink -> fg\n  map color.brand -> accent\n}\n');
  });

  it('inserts the map inline in a one-line block', () => {
    const files = { 'main.vrn': 'theme from "t.json" format dtcg { map color.white -> bg; map color.ink -> fg; map color.brand -> accent }\nx { text danger }\n', 't.json': DTCG };
    const [d] = run(files).diagnostics;
    expect(applyEdits(files['main.vrn'], d!.fix[0]!.edits)).toContain('map color.brand -> accent ; map color.error -> danger }');
  });

  it('reports steps used by guarantees and styles, but not the derivable ones (VRN303)', () => {
    const files = { 'main.vrn': `${HEAD.replace('../', '')}policy { text >= s }\ncard { pad l; text muted; radius full; surface sunken; border strong }\n`, 'tokens.json': DTCG };
    expect(run(files).diagnostics.map((d) => [d.code, d.message.slice(0, 40)])).toEqual([
      ['VRN303', 'Step `space.l` is used (`pad l` in card)'],
      ['VRN303', 'Step `text.s` is used (`text >= s`) but '],
    ]);
  });

  it('raises the contrast target to the policy, without VRN305', () => {
    const files = { 'main.vrn': `${HEAD.replace('../', '')}policy { contrast AAA }\ncard { ensures { contrast AAA } }\n`, 'tokens.json': DTCG };
    const result = run(files);
    expect(result.theme?.target).toBe(7);
    // The brand blue on white, and white on the brand blue (6.4), miss AAA: reported, not modified.
    expect(result.diagnostics.map((d) => [d.code, d.expected, d.message.slice(0, 30)])).toEqual([
      ['VRN304', '>= 7', 'Imported role `accent` (`color'],
      ['VRN304', '>= 7', 'Neither `bg` nor `fg` of the i'],
    ]);
  });

  it('uses the generated theme without theme from: light values only, no color-scheme', () => {
    const result = run({ 'main.vrn': 'theme { hue 30; scheme auto }\ncard { pad m }\n' });
    expect(result.diagnostics).toEqual([]);
    expect(result.css).not.toContain('color-scheme');
    expect(result.css).not.toContain('prefers-color-scheme');
    expect(result.css).toContain('--v-gray-1: ');
  });

  it('refuses theme from in create mode (VRN900)', () => {
    const result = build({ ...DEFAULT_CONFIG, entry: 'main.vrn' }, { readFile: () => HEAD });
    expect(result.diagnostics.map((d) => d.code)).toEqual(['VRN900']);
  });

  it('leaves letter spacing to the design system (D-092)', () => {
    const result = run({
      'main.vrn': 'theme from "ds.css" format css-vars {\n  map "--white" -> bg\n  map "--ink" -> fg\n  map "--brand" -> accent\n  map "--size-*" -> text\n}\ncard { text xl }\nnote { text s }\n',
      'ds.css': ':root { --white: #fff; --ink: #1b1f24; --brand: #0b5cad; --size-xl: 2rem; --size-s: 0.875rem }',
    });
    expect(result.diagnostics).toEqual([]);
    expect(result.css).toContain('font-size: var(--v-text-xl);');
    expect(result.css).not.toMatch(/letter-spacing|tracking|clamp/);
  });

  it('reads css-vars and keeps references in the theme layer', () => {
    const files = {
      'main.vrn': 'theme from "ds.css" format css-vars {\n  map "--white" -> bg\n  map "--ink" -> fg\n  map "--brand" -> accent\n  map "--space-*" -> space\n}\ncard { pad m; text accent }\n',
      'ds.css': ':root { --white: #fff; --ink: #1b1f24; --blue: #0b5cad; --brand: var(--blue); --space-m: 1rem; --space-inline-m: 2rem }',
    };
    const result = run(files);
    expect(result.diagnostics).toEqual([]);
    expect(result.css).toContain('--v-space-m: var(--space-m);');
    expect(result.css).toContain('--v-surface-base-accent: var(--brand);');
    expect(result.theme?.tokens.space.m).toBe('1rem');
  });
});
