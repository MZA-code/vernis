import { describe, expect, it } from 'vitest';
import { build } from '../../src/build.js';
import { DEFAULT_CONFIG } from '../../src/config.js';
import { fixLoop, type FixAttempt } from '../../src/fix/loop.js';
import { sortDiagnostics } from '../../src/report/report.js';
import { diagnostic, type Diagnostic, type Fix } from '../../src/schema/diagnostics.js';

/** The loop on the static pipeline, with files in memory. */
async function fixed(source: string, options: { strict?: boolean } = {}) {
  const files = new Map([['main.vrn', source]]);
  const evaluate = async () => sortDiagnostics(build({ ...DEFAULT_CONFIG, entry: 'main.vrn' }, { readFile: (path) => files.get(path)?.replace(/^\uFEFF/, '') }).diagnostics);
  const result = await fixLoop({ evaluate, read: (f) => files.get(f)!, write: (f, t) => void files.set(f, t), html: false, strict: options.strict ?? false });
  return { ...result, text: files.get('main.vrn')! };
}

describe('fix loop (check --fix)', () => {
  it('applies fixes until nothing is left, across the stages of the pipeline', async () => {
    const { text, attempts, diagnostics } = await fixed('card {\n  stack gap mm\n  pad 13px\n}\n');
    expect(diagnostics).toEqual([]);
    expect(text).toBe('card {\n  stack gap m\n  pad s\n}\n');
    expect(attempts.map((a) => [a.code, a.line, a.kept])).toEqual([['VRN201', 2, true], ['VRN400', 3, true]]);
  });

  it('never writes the placeholder of a reason', async () => {
    const source = 'card {\n  ensures { tap >= 24px }\n}\n';
    const { text, attempts, diagnostics } = await fixed(source);
    expect(text).toBe(source);
    expect(attempts).toEqual([]);
    expect(diagnostics.map((d) => d.code)).toEqual(['VRN210']);
  });

  it('keeps CRLF line endings and the BOM', async () => {
    const { text } = await fixed('\uFEFFbutton {\r\n  interactive\r\n  raw {\r\n    transition: all 9s;\r\n  }\r\n}\r\n');
    expect(text.startsWith('\uFEFFbutton {\r\n')).toBe(true);
    expect(text).toContain('prefers-reduced-motion');
    expect(text.replace(/\r\n/g, '')).not.toContain('\n');
  });

  it('leaves warnings alone, except with --strict', async () => {
    const source = 'theme { hue 250 }\npolicy { contrast AAA }\n';
    expect((await fixed(source)).text).toBe(source);
    expect((await fixed(source, { strict: true })).text).toContain('contrast AAA; hue 250');
  });

  /** A loop on a fake project: `errors(text)` gives the diagnostics of the file `file`. */
  async function fake(file: string, start: string, errors: (text: string) => Diagnostic[], html = false) {
    const files = new Map([[file, start]]);
    const result = await fixLoop({ evaluate: async () => errors(files.get(file)!), read: (f) => files.get(f)!, write: (f, t) => void files.set(f, t), html, strict: false });
    return { ...result, text: files.get(file)! };
  }
  const insert = (file: string, newText: string): Fix => ({ label: `Insert ${newText}`, edits: [{ file, range: { start: { line: 1, col: 1 }, end: { line: 1, col: 1 } }, newText }] });

  it('undoes a fix that does not lower the number of errors, and does not try it again', async () => {
    const { text, attempts } = await fake('a.vrn', 'x', (t) => [diagnostic('VRN502', 'one', { fix: [insert('a.vrn', 'y')] }), ...(t.startsWith('y') ? [diagnostic('VRN503', 'two')] : [])]);
    expect(text).toBe('x');
    expect(attempts.map((a) => a.kept)).toEqual([false]);
  });

  it.each(['check', 'write'])('puts the files back when the %s of a trial throws (A-025)', async (failing) => {
    const files = new Map([['a.vrn', 'x'], ['b.vrn', 'x']]);
    const fix: Fix = { label: 'Both', edits: ['a.vrn', 'b.vrn'].flatMap((f) => insert(f, 'y').edits) };
    let checks = 0;
    let writes = 0;
    const attempts: FixAttempt[] = [];
    const loop = fixLoop({
      evaluate: async () => {
        if (++checks > 1) throw new Error('browser crashed');
        return [diagnostic('VRN502', 'one', { fix: [fix] })];
      },
      read: (f) => files.get(f)!,
      write: (f, t) => {
        if (failing === 'write' && ++writes === 2) throw new Error('disk full');
        files.set(f, t);
      },
      html: false,
      strict: false,
      attempts,
    });
    await expect(loop).rejects.toThrow(failing === 'write' ? 'disk full' : 'browser crashed');
    expect([...files.values()]).toEqual(['x', 'x']);
    expect(attempts.map((a) => a.kept)).toEqual([false]);
  });

  it('gives the caller a way to undo the trial in progress, for an interruption (A-025)', async () => {
    const files = new Map([['a.vrn', 'x']]);
    let undo: (() => void) | undefined;
    const seen: string[] = [];
    await fixLoop({
      evaluate: async () => {
        if (!files.get('a.vrn')!.startsWith('y')) return [diagnostic('VRN502', 'one', { fix: [insert('a.vrn', 'y')] })];
        undo!();
        seen.push(files.get('a.vrn')!);
        files.set('a.vrn', 'yx');
        return [];
      },
      read: (f) => files.get(f)!,
      write: (f, t) => void files.set(f, t),
      html: false,
      strict: false,
      onTrial: (u) => (undo = u),
    });
    expect(seen).toEqual(['x']);
    // The fix is kept: nothing left to undo.
    expect(undo).toBeUndefined();
  });

  it.each(['index.html', '../shared.vrn'])('does not change %s without being asked', async (file) => {
    const errors = (t: string) => (t.startsWith('y') ? [] : [diagnostic('VRN403', 'one', { fix: [insert(file, 'y')] })]);
    expect((await fake(file, 'x', errors)).text).toBe('x');
    // `--fix-html` opens the pages, never what lies outside the project.
    expect((await fake(file, 'x', errors, true)).text).toBe(file === 'index.html' ? 'yx' : 'x');
  });
});
