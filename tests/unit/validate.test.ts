import { describe, expect, it } from 'vitest';
import { checkSource, loadProgram } from '../../src/resolve/load.js';
import { KEYWORDS } from '../../src/schema/keywords.js';

const codes = (src: string) => checkSource(src).diagnostics.map((d) => d.code);

describe('schema', () => {
  it.each(KEYWORDS.filter((k) => k.since === 0).map((k) => [k.name, k.contexts[0]!, k.example] as const))(
    '%s: example is valid in %s',
    (_name, context, example) => {
      const wrap: Record<string, (s: string) => string> = {
        theme: (s) => `theme { ${s} }`,
        fonts: (s) => `theme { fonts { ${s} } }`,
        'theme-from': (s) => `theme from "t.json" format dtcg { ${s} }`,
        policy: (s) => `policy { ${s} }`,
        defaults: (s) => `defaults { ensures { ${s} } }`,
        ensures: (s) => `card { ensures { ${s} } }`,
        page: (s) => `page { ${s} }`,
        component: (s) => `card {\n${s}\n}`,
        part: (s) => `card { part p { ${s} } }`,
        variant: (s) => `card { variant v { ${s} } }`,
        state: (s) => `card { state hover { ${s} } }`,
        target: (s) => `target ".x" { ${s} }`,
      };
      expect(codes(wrap[context]!(example))).toEqual([]);
    },
  );
});

describe('validator', () => {
  it('accepts arguments in any order', () => {
    expect(codes('card { text strong xl muted align center font display }')).toEqual([]);
    expect(codes('card { row wrap justify between gap s }')).toEqual([]);
  });

  it('checks signatures per context', () => {
    expect(codes('theme { radius soft }')).toEqual([]);
    expect(codes('card { radius m }')).toEqual([]);
    expect(codes('policy { radius only s m }')).toEqual([]);
    expect(codes('card { radius soft }')).toEqual(['VRN201']);
    expect(codes('theme { radius m }')).toEqual(['VRN300']);
  });

  it('reports keywords used in the wrong context', () => {
    expect(codes('card { hue 20 }')).toEqual(['VRN209']);
    expect(codes('card { ensures { css-budget 30kb } }')).toEqual(['VRN209']);
    expect(codes('card { raw max 0 }')).toEqual(['VRN209']);
    expect(codes('card { state hover { part x { text m } } }')).toEqual(['VRN209']);
    expect(codes('defaults { contrast AA }')).toEqual(['VRN209']);
  });

  it('suggests the closest keyword or value as a fix', () => {
    const [unknown] = checkSource('card {\n  stak gap m\n}').diagnostics;
    expect(unknown?.fix[0]?.edits[0]).toEqual({ file: 'main.vrn', range: { start: { line: 2, col: 3 }, end: { line: 2, col: 7 } }, newText: 'stack' });
    const [value] = checkSource('card { surface raisd }').diagnostics;
    expect(value?.code).toBe('VRN201');
    expect(value?.fix[0]?.edits[0]?.newText).toBe('raised');
    const [state] = checkSource('card { state hovr { lift } }').diagnostics;
    expect(state?.fix[0]?.edits[0]?.newText).toBe('hover');
  });

  it('validates theme parameters', () => {
    expect(codes('theme { hue 400 }')).toEqual(['VRN300']);
    expect(codes('theme { base 1em }')).toEqual(['VRN300']);
    expect(codes('theme { base 1.125rem; scale 1.333 }')).toEqual([]);
    expect(codes('theme { fonts { body comic } }')).toEqual(['VRN300']);
  });

  it('validates guarantees and policies', () => {
    expect(codes('card { ensures { contrast >= 4.5; text >= 14px; fits 320..1920 } }')).toEqual([]);
    expect(codes('card { ensures { fits 1920..320 } }')).toEqual(['VRN201']);
    expect(codes('card { ensures { tap 44px } }')).toEqual(['VRN201']);
    expect(codes('card { ensures { relax tap "inline icon" } }')).toEqual([]);
    expect(codes('card { ensures { relax colour "x" } }')).toEqual(['VRN201']);
    expect(codes('policy { surface accent only in button badge; text >= s; color only fg muted }')).toEqual([]);
    expect(codes('policy { space s m }')).toEqual(['VRN201']);
  });

  it('detects a missing separator and proposes to insert it', () => {
    const [d] = checkSource('card { stack gap m part title { text m } }').diagnostics;
    expect(d?.message).toContain('new line or `;`');
    expect(d?.fix[0]?.edits[0]).toEqual({ file: 'main.vrn', range: { start: { line: 1, col: 20 }, end: { line: 1, col: 20 } }, newText: '; ' });
    expect(checkSource('card { stack gap m ; part title { text m } }').diagnostics).toEqual([]);
  });

  it('accepts literal values for only-theme-values to report later (J4)', () => {
    expect(codes('card { pad 16px; text #333 }')).toEqual([]);
  });

  it('checks pad and text combinations', () => {
    expect(codes('card { pad y 3xl }')).toEqual([]);
    expect(codes('card { pad m x l }')).toEqual(['VRN201']);
    expect(codes('card { pad }')).toEqual(['VRN202']);
    expect(codes('card { text }')).toEqual(['VRN202']);
    expect(codes('card { text m l }')).toEqual(['VRN201']);
    expect(codes('card { stack gap }')).toEqual(['VRN202']);
  });

  it('validates theme from', () => {
    expect(codes('theme from "t.css" format css-vars { map "--brand-600" -> accent; map "--space-*" -> space }')).toEqual([]);
    expect(codes('theme from "t.json" format tailwind { }')).toEqual(['VRN105']);
    expect(codes('theme from "t.json" format dtgc { }')).toEqual(['VRN201']);
    expect(codes('theme from "t.json" format dtcg { map color.x -> neutral }')).toEqual(['VRN201']);
    expect(codes('theme from "t.json" format dtcg { map color.x accent }')).toEqual(['VRN201']);
  });

  it('reports duplicate parts and variants', () => {
    expect(codes('card {\n  part a { text m }\n  part a { text l }\n}')).toEqual(['VRN203']);
    expect(codes('card {\n  variant v { lift }\n  variant v { lift }\n}')).toEqual(['VRN203']);
  });

  it('allows a variant to override a declared part', () => {
    expect(codes('card {\n  part title { text xl }\n  variant featured { part title { text accent } }\n}')).toEqual([]);
  });

  it('refuses v1 features', () => {
    expect(codes('theme { explore hue 0..330 step 30 }')).toEqual(['VRN105']);
  });
});

describe('program loading', () => {
  const host = (files: Record<string, string>) => ({ readFile: (path: string) => files[path] });

  it('expands use depth-first, relative to the including file, once', () => {
    const program = loadProgram('style/main.vrn', host({
      'style/main.vrn': 'use "parts/a.vrn"\nuse "parts/b.vrn"\nmain { stack }',
      'style/parts/a.vrn': 'use "b.vrn"\na { stack }',
      'style/parts/b.vrn': 'b { stack }',
    }));
    expect(program.diagnostics).toEqual([]);
    expect(program.files).toEqual(['style/main.vrn', 'style/parts/a.vrn', 'style/parts/b.vrn']);
    expect(program.nodes.map((n) => (n.type === 'component' ? n.name : n.type))).toEqual(['b', 'a', 'main']);
  });

  it('reports missing files, bad extensions and repeated single blocks', () => {
    const program = loadProgram('main.vrn', host({
      'main.vrn': 'use "missing.vrn"\nuse "style.css"\ntheme { hue 1 }\nuse "other.vrn"',
      'other.vrn': 'theme from "t.json" format dtcg { }',
    }));
    expect(program.diagnostics.map((d) => [d.code, d.source?.file, d.source?.line])).toEqual([
      ['VRN205', 'main.vrn', 1],
      ['VRN201', 'main.vrn', 2],
      ['VRN207', 'other.vrn', 1],
    ]);
  });

  it('refuses absolute use paths and warns when a path leaves the project (R-023)', () => {
    const program = loadProgram('style/main.vrn', host({
      'style/main.vrn': 'use "/etc/x.vrn"\nuse "C:/x.vrn"\nuse "../../shared.vrn"\nmain { stack }',
      '../shared.vrn': 'shared { stack }',
    }));
    expect(program.diagnostics.map((d) => [d.code, d.severity, d.source?.line])).toEqual([
      ['VRN201', 'error', 1],
      ['VRN201', 'error', 2],
      ['VRN213', 'warning', 3],
    ]);
    expect(program.diagnostics[2]!.message).toContain('(../shared.vrn)');
    expect(program.files).toEqual(['style/main.vrn', '../shared.vrn']);
  });

  it('reports a missing entry file without a position', () => {
    const [d] = loadProgram('nope.vrn', host({})).diagnostics;
    expect(d).toMatchObject({ code: 'VRN205' });
    expect(d?.source).toBeUndefined();
  });
});
