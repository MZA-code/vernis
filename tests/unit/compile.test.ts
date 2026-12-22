import { readFileSync } from 'node:fs';
import { transform } from 'lightningcss';
import { describe, expect, it } from 'vitest';
import { build } from '../../src/build.js';
import { DEFAULT_CONFIG, parseConfig, type Config } from '../../src/config.js';

const CONFIG: Config = { ...DEFAULT_CONFIG, entry: 'main.vrn' };

function compileFiles(files: Record<string, string>, config: Partial<Config> = {}, minify = false) {
  return build({ ...CONFIG, ...config }, { readFile: (path) => files[path] }, { minify });
}

function compileOk(source: string, config: Partial<Config> = {}) {
  const result = compileFiles({ 'main.vrn': source }, config);
  // VRN406 (raw CSS used) is an expected warning.
  expect(result.diagnostics.filter((d) => d.code !== 'VRN406')).toEqual([]);
  return { css: result.css!, map: result.map! };
}

/** The components layer only, without indentation, for compact assertions. */
function components(css: string): string {
  const start = css.indexOf('@layer vernis.components {');
  const end = css.indexOf('\n}\n', start);
  return css
    .slice(start, end)
    .split('\n')
    .map((line) => line.trim())
    .join('\n');
}

function rule(css: string, selector: string): string {
  const text = components(css);
  const start = text.indexOf(`\n${selector} {\n`);
  if (start < 0) throw new Error(`no rule ${selector} in:\n${text}`);
  return text.slice(start + 1, text.indexOf('\n}', start + 1) + 2);
}

describe('compile: output structure', () => {
  it('declares the four layers first, in creation mode', () => {
    const { css } = compileOk('card { pad m }');
    expect(css.startsWith('@layer vernis.reset, vernis.theme, vernis.components, vernis.raw;\n\n@layer vernis.reset {')).toBe(true);
  });

  it('uses LF line endings and ends with a newline', () => {
    const { css } = compileOk('card { pad m }');
    expect(css).not.toContain('\r');
    expect(css.endsWith('}\n')).toBe(true);
  });

  it('emits the dark scheme for scheme auto, and none for scheme light', () => {
    const auto = compileOk('card { pad m }').css;
    expect(auto).toContain('color-scheme: light dark;');
    expect(auto).toContain('@media (prefers-color-scheme: dark)');
    expect(auto).toContain(':root[data-scheme="dark"]');
    const light = compileOk('theme { scheme light }\ncard { pad m }').css;
    expect(light).toContain('color-scheme: light;');
    expect(light).not.toContain('prefers-color-scheme');
    const dark = compileOk('theme { scheme dark }\ncard { pad m }').css;
    expect(dark).toContain('color-scheme: dark;');
    expect(dark).not.toContain('prefers-color-scheme');
  });

  it('emits every normative variable of docs/04 §2.4', () => {
    const { css } = compileOk('card { pad m }');
    const names = [
      ...['3xs', '2xs', 'xs', 's', 'm', 'l', 'xl', '2xl', '3xl'].map((s) => `--v-space-${s}`),
      ...['xs', 's', 'm', 'l', 'xl', '2xl', '3xl', '4xl'].map((s) => `--v-text-${s}`),
      '--v-leading-normal', '--v-leading-tight', '--v-weight-regular', '--v-weight-medium', '--v-weight-strong',
      '--v-font-body', '--v-font-display', '--v-font-mono', '--v-radius-s', '--v-radius-m', '--v-radius-l', '--v-radius-full',
      '--v-shadow-1', '--v-shadow-2', '--v-shadow-3', '--v-duration', '--v-ease', '--v-measure',
      ...Array.from({ length: 12 }, (_, i) => `--v-gray-${i + 1}`),
      '--v-surface-inverse-border-strong', '--v-surface-accent-fg',
      '--v-bg', '--v-fg', '--v-muted', '--v-accent', '--v-success', '--v-warning', '--v-danger', '--v-border-subtle', '--v-border-strong',
    ];
    for (const name of names) expect(css, name).toContain(`${name}: `);
  });

  it('keeps the source order of components, then root, parts, variants, states', () => {
    const { css } = compileOk(`zeta {
  pad m
  state hover { lift }
  variant big { pad l }
  part head { text l }
}
alpha { pad s }`);
    const text = components(css);
    const order = ['.v-zeta {', '.v-zeta__head {', '.v-zeta--big {', '.v-zeta:hover {', '.v-alpha {'].map((s) => text.indexOf(s));
    expect(order.every((index) => index >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it('places raw blocks in the raw layer and targets outside layers, at the end', () => {
    const { css, map } = compileOk(`hero {
  pad m
  raw {
    background: conic-gradient(from 90deg, var(--v-accent), var(--v-bg));
  }
}
target ".price" { text l strong accent }`);
    expect(css).toMatch(/@layer vernis\.raw \{\n {2}\.v-hero \{\n {4}background: conic-gradient/);
    expect(css.trimEnd().endsWith('.price {\n  font-size: var(--v-text-l);\n  line-height: var(--v-leading-normal);\n  letter-spacing: normal;\n  font-weight: var(--v-weight-strong);\n  color: var(--v-accent);\n}')).toBe(true);
    expect(map.raw).toEqual([{ component: 'hero', file: 'main.vrn', line: 3, col: 3, lines: 1 }]);
    expect(map.targets).toEqual([{ selector: '.price', file: 'main.vrn', line: 7, col: 1 }]);
  });

  it('reports invalid raw CSS at its .vrn position (VRN107) and writes nothing', () => {
    const result = compileFiles({ 'main.vrn': 'hero {\n  pad m\n  raw {\n    color: red;\n    margin 0;\n  }\n}\n' });
    expect(result.css).toBeUndefined();
    expect(result.diagnostics).toHaveLength(1);
    expect(result.diagnostics[0]).toMatchObject({ code: 'VRN107', source: { file: 'main.vrn', line: 5 } });
    expect(result.diagnostics[0]!.message).toContain('Invalid CSS in raw block');
  });

  it('produces CSS that Lightning CSS parses', () => {
    const { css } = compileOk(readFileSync(new URL('../../examples/landing/style/main.vrn', import.meta.url), 'utf8'));
    expect(() => transform({ filename: 'vernis.css', code: Buffer.from(css) })).not.toThrow();
  });

  it('lowers nesting in raw blocks to the targets', () => {
    const { css } = compileOk('link {\n  raw {\n    text-decoration: none;\n    &:hover { text-decoration: underline; }\n  }\n}');
    expect(css).toContain('@layer vernis.raw {\n  .v-link {\n    text-decoration: none;\n  }\n\n  .v-link:hover {\n    text-decoration: underline;\n  }\n}');
  });

  it('minifies on request', () => {
    const result = compileFiles({ 'main.vrn': 'card { pad m }' }, {}, true);
    expect(result.css).toContain('@layer vernis.reset,vernis.theme,vernis.components,vernis.raw;');
    expect(result.css).toContain('.v-card{padding:var(--v-space-m)}');
  });

  it('uses the configured prefix in classes and in the map', () => {
    const { css, map } = compileOk('card { pad m; part body { pad s } }', { prefix: 'vn-' });
    expect(css).toContain('.vn-card__body {');
    expect(Object.keys(map.classes)).toEqual(['vn-card', 'vn-card__body']);
    expect(map.prefix).toBe('vn-');
  });

  it('refuses theme from in creation mode', () => {
    const result = compileFiles({ 'main.vrn': 'theme from "./t.json" format dtcg { map color.bg -> bg }' });
    expect(result.diagnostics.map((d) => d.code)).toEqual(['VRN900']);
  });
});

describe('compile: declarations (docs/04 §2.5 and §3.3)', () => {
  it('compiles surface with color and the nine current roles', () => {
    const { css } = compileOk('card { surface raised }');
    const text = rule(css, '.v-card');
    expect(text).toContain('background: var(--v-surface-raised-bg);');
    expect(text).toContain('color: var(--v-surface-raised-fg);');
    expect(text).toContain('box-shadow: var(--v-shadow-1);');
    for (const role of ['bg', 'fg', 'muted', 'accent', 'success', 'warning', 'danger', 'border-subtle', 'border-strong']) {
      expect(text).toContain(`--v-${role}: var(--v-surface-raised-${role});`);
    }
  });

  it('compiles surface none as a return to the parent roles (D-046)', () => {
    const text = rule(compileOk('card { surface none }').css, '.v-card');
    expect(text).toContain('background: transparent;\ncolor: inherit;\nbox-shadow: none;');
    for (const role of ['bg', 'fg', 'muted', 'accent', 'border-strong']) expect(text).toContain(`--v-${role}: inherit;`);
  });

  it('lets a variant with surface none give back the roles its base surface redefined', () => {
    const { css } = compileOk('button { surface accent; text m; variant ghost { surface none; text m accent } }');
    const ghost = rule(css, '.v-button--ghost');
    expect(ghost).toContain('--v-accent: inherit;');
    // The role given by `text` wins over the color of `surface`, whatever their order.
    expect(ghost).toContain('color: var(--v-accent);');
    expect(ghost).not.toContain('color: inherit;');
  });

  it('lifts one level above the surface, capped at 3', () => {
    const { css } = compileOk(`a { surface raised; state hover { lift } }
b { state hover { lift } }
c { lift }`);
    expect(rule(css, '.v-a:hover')).toContain('box-shadow: var(--v-shadow-2);');
    expect(rule(css, '.v-b:hover')).toContain('box-shadow: var(--v-shadow-1);');
    expect(rule(css, '.v-c')).toContain('box-shadow: var(--v-shadow-1);');
  });

  it('lifts a variant from the level of its own surface', () => {
    const { css } = compileOk('plan { surface raised; variant featured { surface accent; lift } }');
    expect(rule(css, '.v-plan--featured')).toContain('box-shadow: var(--v-shadow-1);');
  });

  it('compiles layout primitives', () => {
    const { css } = compileOk(`s { stack gap m align center }
r { row wrap gap s align center justify between }
g { grid gap l }
g2 { grid min 12rem }
w { switch at 40rem gap l }
c { center max 72rem pad m }`);
    expect(rule(css, '.v-s')).toBe('.v-s {\ndisplay: flex;\nflex-direction: column;\ngap: var(--v-space-m);\nalign-items: center;\n}');
    const row = rule(css, '.v-r');
    for (const p of ['flex-wrap: wrap;', 'gap: var(--v-space-s);', 'align-items: center;', 'justify-content: space-between;']) expect(row).toContain(p);
    expect(rule(css, '.v-g')).toContain('grid-template-columns: repeat(auto-fit, minmax(min(16rem, 100%), 1fr));');
    expect(rule(css, '.v-g2')).toContain('minmax(min(12rem, 100%), 1fr)');
    expect(rule(css, '.v-w')).toContain('flex-wrap: wrap;');
    expect(rule(css, '.v-w > *')).toBe('.v-w > * {\nflex-grow: 1;\nflex-basis: calc((40rem - 100%) * 999);\n}');
    const center = rule(css, '.v-c');
    for (const p of ['margin-inline: auto;', 'max-inline-size: 72rem;', 'padding-inline: var(--v-space-m);']) expect(center).toContain(p);
  });

  it('compiles spacing, sizes and text', () => {
    const { css } = compileOk(`p { pad x l y s }
q { pad 0 }
t { text 4xl strong font display }
u { text s muted align center }
w { width fill; min 10rem; max 40rem; ratio 16/9 }
m { measure }
n { measure 40ch }
b { border subtle; radius none }
f { radius full }`);
    expect(rule(css, '.v-p')).toBe('.v-p {\npadding-inline: var(--v-space-l);\npadding-block: var(--v-space-s);\n}');
    expect(rule(css, '.v-q')).toBe('.v-q {\npadding: 0;\n}');
    expect(rule(css, '.v-t')).toBe(
      '.v-t {\nfont-size: var(--v-text-4xl);\nline-height: var(--v-leading-tight);\nletter-spacing: var(--v-tracking-tight);\nfont-weight: var(--v-weight-strong);\nfont-family: var(--v-font-display);\n}',
    );
    expect(rule(css, '.v-u')).toContain('line-height: var(--v-leading-normal);');
    expect(rule(css, '.v-q')).not.toContain('var(--v-space-0)');
    expect(rule(css, '.v-u')).toContain('color: var(--v-muted);');
    expect(rule(css, '.v-u')).toContain('text-align: center;');
    const w = rule(css, '.v-w');
    for (const p of ['inline-size: 100%;', 'min-inline-size: 10rem;', 'max-inline-size: 40rem;', 'aspect-ratio: 16 / 9;']) expect(w).toContain(p);
    expect(rule(css, '.v-m')).toContain('max-inline-size: var(--v-measure);');
    expect(rule(css, '.v-n')).toContain('max-inline-size: 40ch;');
    expect(rule(css, '.v-b')).toContain('border: 1px solid var(--v-border-subtle);');
    expect(rule(css, '.v-b')).toContain('border-radius: 0;');
    expect(rule(css, '.v-f')).toContain('border-radius: var(--v-radius-full);');
  });

  it('compiles truncate on one and several lines', () => {
    const { css } = compileOk('a { truncate }\nb { truncate lines 3 }');
    const a = rule(css, '.v-a');
    for (const p of ['overflow: hidden;', 'text-overflow: ellipsis;', 'white-space: nowrap;']) expect(a).toContain(p);
    const b = rule(css, '.v-b');
    for (const p of ['-webkit-line-clamp: 3;', '-webkit-box-orient: vertical;', 'overflow: hidden;']) expect(b).toContain(p);
  });

  it('compiles interactive with a focus ring and reduced motion', () => {
    const { css } = compileOk('button { interactive }');
    expect(rule(css, '.v-button')).toContain('cursor: pointer;');
    expect(rule(css, '.v-button')).toContain('transition: background-color var(--v-duration) var(--v-ease), color var(--v-duration) var(--v-ease)');
    expect(rule(css, '.v-button:focus-visible')).toBe('.v-button:focus-visible {\noutline: 2px solid var(--v-accent);\noutline-offset: var(--v-ring-offset);\n}');
    expect(components(css)).toContain('@media (prefers-reduced-motion: reduce) {\n.v-button {\ntransition: none;\n}\n}');
    // The offset is set on the element itself, without specificity: outside by default, never inherited (D-053, D-070).
    expect(rule(css, ':where(.v-button)')).toBe(':where(.v-button) {\n--v-ring-offset: 2px;\n}');
    expect(css).not.toContain('@property');
  });

  it('draws the focus ring inside an element that paints its own surface (R-002, D-053)', () => {
    const { css } = compileOk('button { interactive; surface accent; variant plain { surface none }; state hover { surface raised } }');
    expect(rule(css, '.v-button')).toContain('--v-ring-offset: -4px;');
    expect(rule(css, '.v-button--plain')).toContain('--v-ring-offset: 2px;');
    expect(rule(css, '.v-button:hover')).toContain('--v-ring-offset: -4px;');
  });

  it('sets the default ring offset only when a focus ring is emitted', () => {
    const { css } = compileOk('card { surface raised }');
    expect(css).not.toContain(':where(.v-card)');
  });

  it('maps every state to its selector', () => {
    const { css } = compileOk(`b {
  pad m
  state hover { pad l }
  state focus { pad l }
  state active { pad l }
  state disabled { pad l }
  state selected { pad l }
  state expanded { pad l }
}`);
    const text = components(css);
    for (const selector of ['.v-b:hover', '.v-b:focus-visible', '.v-b:active', '.v-b:disabled, .v-b[aria-disabled="true"]', '.v-b[aria-selected="true"], .v-b[aria-current]:not([aria-current="false"])', '.v-b[aria-expanded="true"], .v-b[open]']) {
      expect(text).toContain(`${selector} {`);
    }
  });

  it('overrides a part inside a variant', () => {
    const { css, map } = compileOk('card { part title { text l }; variant featured { part title { text xl } } }');
    expect(rule(css, '.v-card--featured .v-card__title')).toContain('font-size: var(--v-text-xl);');
    expect(map.classes['v-card--featured']).toEqual({ file: 'main.vrn', line: 1, col: 31, component: 'card', variant: 'featured' });
  });

  it('applies the page block to body in the reset layer', () => {
    const { css } = compileOk('page { surface base; text m }');
    const reset = css.slice(css.indexOf('@layer vernis.reset'), css.indexOf('@layer vernis.theme'));
    expect(reset).toMatch(/ {2}body \{\n {4}font-family: var\(--v-font-body\);\n {4}background: var\(--v-surface-base-bg\);/);
    expect(reset).toContain('font-size: var(--v-text-m);');
  });
});

describe('compile: determinism', () => {
  const landing = readFileSync(new URL('../../examples/landing/style/main.vrn', import.meta.url), 'utf8');

  it('produces the same bytes for the same input', () => {
    const a = compileFiles({ 'main.vrn': landing });
    const b = compileFiles({ 'main.vrn': landing });
    expect(a.css).toBeDefined();
    expect(Buffer.from(a.css!).equals(Buffer.from(b.css!))).toBe(true);
    expect(JSON.stringify(a.map)).toBe(JSON.stringify(b.map));
  });

  it('produces the same bytes with CRLF input', () => {
    const lf = compileFiles({ 'main.vrn': landing });
    const crlf = compileFiles({ 'main.vrn': landing.replace(/\r?\n/g, '\r\n') });
    expect(crlf.css).toBe(lf.css);
    expect(crlf.map).toEqual(lf.map);
  });
});

describe('config', () => {
  it('applies defaults', () => {
    const { config, diagnostics } = parseConfig('{ "entry": "style/main.vrn" }');
    expect(diagnostics).toEqual([]);
    expect(config).toMatchObject({ out: 'dist/vernis.css', mode: 'create', prefix: 'v-', viewports: [320, 375, 768, 1024, 1440, 1920], viewportHeight: 800, inject: true });
  });

  it('normalizes Windows separators', () => {
    expect(parseConfig('{ "entry": "style\\\\main.vrn", "out": "out\\\\a.css" }').config).toMatchObject({ entry: 'style/main.vrn', out: 'out/a.css' });
  });

  it.each([
    ['not json', 'not valid JSON'],
    ['[]', 'JSON object'],
    ['{}', '"entry" is missing'],
    ['{ "entry": "a.vrn", "mode": "merge" }', '"create" or "integrate"'],
    ['{ "entry": "a.vrn", "out": "a.txt" }', '.css'],
    ['{ "entry": "/abs/a.vrn" }', 'relative'],
    ['{ "entry": "a.vrn", "viewport": [320] }', 'Unknown key "viewport"'],
    ['{ "entry": "a.vrn", "schemes": ["light", "light"] }', '"light" and/or "dark"'],
  ])('rejects %s with VRN900', (text, message) => {
    const { config, diagnostics } = parseConfig(text);
    expect(config).toBeUndefined();
    expect(diagnostics[0]?.code).toBe('VRN900');
    expect(diagnostics[0]?.message).toContain(message);
  });
});

describe('emission of style keywords (docs/08 §3, D-067)', async () => {
  const { KEYWORDS } = await import('../../src/schema/keywords.js');
  const { emit } = await import('../../src/compile/emit.js');
  const { checkSource } = await import('../../src/resolve/load.js');
  const { declarations, elements } = await import('../../src/guarantees/walk.js');
  // `emit` is not a schema field: every keyword allowed in a component must have its case in emit.ts.
  const style = KEYWORDS.filter((spec) => spec.contexts.includes('component') && spec.since === 0);

  it.each(style.map((spec) => [spec.name, spec.example] as const))('%s emits CSS (%s)', (name, example) => {
    const program = checkSource(`card { ${example} }`);
    expect(program.diagnostics).toEqual([]);
    // The example may sit in a nested block (`state hover { lift }`).
    const found = [...elements(program.nodes)].flatMap((e) => declarations(e.body).map((decl) => ({ decl, context: e.context }))).find((d) => d.decl.keyword === name)!;
    const emitted = emit(found.decl, found.context, 0);
    expect(emitted).toBeDefined();
    expect(emitted!.props.length + emitted!.children.length).toBeGreaterThan(0);
  });
});
