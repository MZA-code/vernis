import { describe, expect, it } from 'vitest';
import { build } from '../../src/build.js';
import { DEFAULT_CONFIG } from '../../src/config.js';
import { applyEdits, offsetOf } from '../../src/fix/apply.js';
import { sortDiagnostics } from '../../src/report/report.js';

function run(source: string) {
  const result = build({ ...DEFAULT_CONFIG, entry: 'main.vrn' }, { readFile: (path) => (path === 'main.vrn' ? source : undefined) });
  // In the report's order: errors first, then file, line, column.
  const diagnostics = sortDiagnostics(result.diagnostics);
  return { ...result, diagnostics, codes: diagnostics.map((d) => d.code) };
}

function component(source: string, name: string) {
  const { guarantees, codes } = run(source);
  expect(codes.filter((c) => c !== 'VRN406')).toEqual([]);
  return guarantees!.components.get(name)!;
}

describe('guarantee precedence (docs/03 §1)', () => {
  it('starts from the built-in set', () => {
    const set = component('card { pad m }', 'card');
    expect(set.contrast?.value).toEqual({ ratio: 4.5, level: 'AA' });
    expect(set.fits?.value).toEqual({ min: 320, max: 1920 });
    expect(set.tap?.value).toBe(44);
    expect(set.text?.value).toBe(12);
    expect(set['only-theme-values']).toBeDefined();
    expect(set['reduced-motion']).toBeDefined();
  });

  it('lets defaults replace a rule in both directions, and remove one with relax', () => {
    const set = component('defaults { ensures { tap >= 24px; fits 375..1440; relax reduced-motion "no motion in this site" } }\ncard { pad m }', 'card');
    expect(set.tap?.value).toBe(24);
    expect(set.fits?.value).toEqual({ min: 375, max: 1440 });
    expect(set['reduced-motion']).toBeUndefined();
  });

  it('lets a component strengthen freely', () => {
    const set = component('card { pad m; ensures { tap >= 48px; contrast AA; text >= s } }', 'card');
    expect(set.tap?.value).toBe(48);
    expect(set.text?.value).toBeCloseTo(12.8);
  });

  it('lets a component weaken a rule with relax, then a new value', () => {
    const set = component('chip { pad s; ensures { relax tap "dense toolbar"; tap >= 24px } }', 'chip');
    expect(set.tap?.value).toBe(24);
    expect(run('chip { pad s; ensures { relax tap "dense toolbar"; tap >= 24px } }').guarantees!.relaxed).toMatchObject([
      { owner: 'chip', rule: 'tap', reason: 'dense toolbar' },
    ]);
  });

  it('rejects a narrower fits range without relax', () => {
    expect(run('carousel { row gap m; ensures { fits 375..1440 } }').codes).toEqual(['VRN210']);
  });

  it('applies the policy last, as a floor', () => {
    const set = component('policy { text >= 14px; fits 320..2560 }\ndefaults { ensures { text >= xs; fits 375..1440 } }\ncard { pad m }', 'card');
    expect(set.text?.value).toBe(14);
    expect(set.fits?.value).toEqual({ min: 320, max: 2560 });
  });

  it('compares contrast floors on large text too (R-020)', () => {
    // `contrast AA` asks 3 of large text: the policy's 4.5 for every text replaces it.
    expect(component('policy { contrast >= 4.5 }\ncard { pad m }', 'card').contrast?.value).toEqual({ ratio: 4.5 });
    // `contrast AAA` (7, 4.5 for large text) and `contrast >= 5`: each stricter somewhere, 7 for every text holds both.
    const both = component('theme { contrast AAA }\npolicy { contrast >= 5 }\ndefaults { ensures { contrast AAA } }\ncard { pad m }', 'card').contrast!;
    expect([both.value, both.label]).toEqual([{ ratio: 7 }, 'contrast >= 7']);
    // A numeric ratio is not weaker than the level with the same ratio.
    expect(component('policy { contrast AA }\ncard { ensures { contrast >= 4.5 }; pad m }', 'card').contrast?.value).toEqual({ ratio: 4.5 });
  });

  it('rejects relax of a policy rule in defaults too', () => {
    expect(run('policy { tap >= 44px }\ndefaults { ensures { relax tap "x" } }').codes).toEqual(['VRN211']);
  });

  it('applies the same rules to targets', () => {
    const { guarantees } = run('defaults { ensures { tap >= 32px } }\ntarget ".price" { text l strong; ensures { tap >= 48px } }');
    expect([...guarantees!.targets.values()][0]!.tap?.value).toBe(48);
    expect(guarantees!.base.tap?.value).toBe(32);
  });

  it('warns when a guarantee is stricter than the theme, and not otherwise', () => {
    expect(run('card { pad m; ensures { contrast >= 5 } }').codes).toEqual(['VRN305']);
    expect(run('theme { contrast AAA }\ncard { pad m; ensures { contrast AAA } }').codes).toEqual([]);
  });

  it('takes the smallest css-budget of policy and defaults', () => {
    const { guarantees, codes } = run('policy { css-budget 50kb }\ndefaults { ensures { css-budget 40kb } }\ncard { pad m }');
    expect(codes).toEqual([]);
    expect(guarantees!.project.cssBudget).toMatchObject({ bytes: 40000, label: 'css-budget 40kb' });
  });
});

describe('static guarantees', () => {
  it('count a space that grows with the window for its smallest size, and give both sizes (D-091)', () => {
    const [d] = run('card { pad 60px }').diagnostics;
    expect(d!.code).toBe('VRN400');
    expect(d!.fix[0]!.edits[0]!.newText).toBe('3xl');
    expect(d!.fix[0]!.result).toBe('3xl = 64px to 104px');
    expect(run('card { pad 25px }').diagnostics[0]!.fix[0]!.result).toBe('l = 24px');
  });

  it('does not report lengths in LENGTH positions (principle 5)', () => {
    expect(run('card { max 40rem; min 10rem; width 20rem; measure 60ch; grid min 12rem; switch at 40rem }').codes).toEqual([]);
  });

  it('reports literals in parts, variants, states, targets and page', () => {
    const { diagnostics } = run(`card {
  part title { text 18px }
  variant big { pad 24px }
  state hover { radius 6px }
}
target ".x" { pad 4px }
page { text m #222222 }`);
    expect(diagnostics.map((d) => [d.code, d.source?.line, d.part ?? d.variant ?? d.component ?? '-'])).toEqual([
      ['VRN400', 2, 'title'],
      ['VRN400', 3, 'big'],
      ['VRN400', 4, 'card'],
      ['VRN400', 6, '-'],
      ['VRN400', 7, '-'],
    ]);
    expect(diagnostics[3]!.fix[0]!.edits[0]!.newText).toBe('2xs');
    expect(diagnostics[4]!.fix[0]!.edits[0]!.newText).toBe('fg');
  });

  it('leaves neutralized or explicit motion alone', () => {
    expect(run('a { raw { transition: none; } }').codes).toEqual(['VRN406']);
    expect(run('a { raw {\n  transition: color 1s;\n  @media (prefers-reduced-motion: reduce) { transition: none; }\n} }').codes).toEqual(['VRN406']);
    expect(run('a { ensures { relax reduced-motion "decorative only" }; raw { animation: spin 1s infinite; } }').codes).toEqual(['VRN406']);
    expect(run('a { raw { animation-name: spin; } }').codes).toEqual(['VRN401', 'VRN406']);
  });

  it('reports a removed outline only on interactive components', () => {
    expect(run('a { raw { outline: 0; } }').codes).toEqual(['VRN406']);
    expect(run('a { interactive; part icon { raw { outline-style: none; } } }').codes).toEqual(['VRN405', 'VRN406']);
  });

  it('always allows neutral values under a policy restriction (D-045)', () => {
    expect(run('policy { space only s m; radius only m; surface only base raised }\ncard { pad 0; radius none; surface none }').codes).toEqual([]);
  });

  it('applies a scale restriction to literals, relaxed or not (R-004, D-055)', () => {
    const relaxed = run('policy { space only s m l }\ncard { ensures { relax only-theme-values "legacy" }; pad 13px }');
    expect(relaxed.codes).toEqual(['VRN600']);
    expect(relaxed.diagnostics[0]!.fix[0]!.edits[0]!.newText).toBe('s');
    // Without relax, the policy diagnostic replaces VRN400: relaxing would not help.
    expect(run('policy { space only s m l }\ncard { pad 13px }').codes).toEqual(['VRN600']);
    // A scale the policy does not restrict keeps the relaxed literal.
    expect(run('policy { radius only s m }\ncard { ensures { relax only-theme-values "legacy" }; pad 13px }').codes).toEqual([]);
  });

  it('never offers a value that the policy reserves as the fix of VRN400', () => {
    const { diagnostics } = run('policy { color fg only in heading }\ncard { text m #222222 }');
    expect(diagnostics.map((d) => d.code)).toEqual(['VRN400']);
    expect(diagnostics[0]!.fix[0]!.edits[0]!.newText).not.toBe('fg');
  });

  it('applies reservations to targets, which are never in the list', () => {
    expect(run('policy { color accent only in link }\ntarget ".price" { text l accent }').codes).toEqual(['VRN601']);
  });

  it('intersects several restrictions of one scale', () => {
    expect(run('policy { space only s m l; space only m l xl }\ncard { pad s }').codes).toEqual(['VRN600']);
  });

  it('warns once per file about raw blocks, with the position of each (A-034)', () => {
    const files: Record<string, string> = { 'main.vrn': 'use "b.vrn"\ncard {\n  raw { color: red; }\n  part a { raw { margin: 0; top: 0; } }\n}', 'b.vrn': 'box { raw { top: 0; } }' };
    const { diagnostics } = build({ ...DEFAULT_CONFIG, entry: 'main.vrn' }, { readFile: (path) => files[path.split('/').at(-1)!] });
    const raw = diagnostics.filter((d) => d.code === 'VRN406');
    expect(raw).toHaveLength(2);
    expect(raw.find((d) => d.source?.file === 'main.vrn')!.message).toContain('Raw CSS in 2 blocks (2 lines): card 3:3, card.a 4:12;');
    expect(raw.find((d) => d.source?.file === 'b.vrn')!.message).toContain('Raw CSS in box (1 line):');
  });

  it('counts raw lines of the whole component against raw max', () => {
    const source = 'policy { raw max 2 }\ncard {\n  raw {\n    color: red;\n  }\n  part a { raw {\n    color: blue;\n    margin: 0;\n  } }\n}';
    const { diagnostics } = run(source);
    expect(diagnostics.find((d) => d.code === 'VRN602')?.message).toContain('card has 3 lines of raw CSS; the policy allows 2');
  });
});

describe('applyEdits', () => {
  it('applies edits from the end, keeping CRLF', () => {
    const text = 'card {\r\n  pad 16px\r\n  radius 6px\r\n}\r\n';
    const result = applyEdits(text, [
      { file: 'main.vrn', range: { start: { line: 2, col: 7 }, end: { line: 2, col: 11 } }, newText: 'm' },
      { file: 'main.vrn', range: { start: { line: 3, col: 10 }, end: { line: 3, col: 13 } }, newText: 's' },
      { file: 'main.vrn', range: { start: { line: 2, col: 3 }, end: { line: 2, col: 3 } }, newText: 'stack; ' },
    ]);
    expect(result).toBe('card {\r\n  stack; pad m\r\n  radius s\r\n}\r\n');
  });

  it('counts columns in code points', () => {
    expect(offsetOf('a "😀" b', { line: 1, col: 6 })).toBe(6);
  });
});
