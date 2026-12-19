import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { applyEdits } from '../../src/fix/apply.js';
import { exitCode, sortDiagnostics } from '../../src/report/report.js';
import type { Diagnostic } from '../../src/schema/diagnostics.js';
import { checkDir, copyToTemp } from './helpers.js';

/** Render fixtures (docs/06 J5): every fixture folder with an index.html. */
const ROOT = fileURLToPath(new URL('../../fixtures/', import.meta.url));

interface Expected {
  exit: number;
  diagnostics: { code: string; source: { file?: string; line: number; col: number } }[];
  closedLoop?: boolean;
}

const cases = readdirSync(ROOT, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .flatMap((rule) =>
    readdirSync(join(ROOT, rule.name), { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => `${rule.name}/${entry.name}`),
  )
  .filter((name) => existsSync(join(ROOT, name, 'index.html')))
  .sort();

const position = (d: Diagnostic) => ({ code: d.code, source: { file: d.source?.file, line: d.source?.line, col: d.source?.col } });

describe('render fixtures', { timeout: 120_000 }, () => {
  it('covers the defects of docs/06 J5', () => {
    const codes = cases.flatMap((name) => (JSON.parse(readFileSync(join(ROOT, name, 'expected.json'), 'utf8')) as Expected).diagnostics.map((d) => d.code));
    for (const code of ['VRN500', 'VRN502', 'VRN503', 'VRN504', 'VRN403']) expect(codes).toContain(code);
  });

  it.each(cases)('%s', async (name) => {
    const dir = join(ROOT, name);
    const expected = JSON.parse(readFileSync(join(dir, 'expected.json'), 'utf8')) as Expected;
    const diagnostics = sortDiagnostics((await checkDir(dir)).diagnostics);
    const wanted = expected.diagnostics.map((d) => ({ code: d.code, source: { file: d.source.file ?? 'main.vrn', line: d.source.line, col: d.source.col } }));
    expect(diagnostics.map(position)).toEqual(wanted);
    expect(exitCode(diagnostics)).toBe(expected.exit);
    for (const d of diagnostics.filter((d) => d.code.startsWith('VRN5'))) {
      // Render diagnostics carry where, occurrences, measured and expected (docs/04 §5).
      expect(d.where?.pages).toEqual(['index.html']);
      expect(d.where?.selector.length).toBeGreaterThan(0);
      expect(d.occurrences).toBeGreaterThan(0);
      expect(d.measured).toBeDefined();
      expect(d.expected).toBeDefined();
    }

    if (expected.closedLoop) {
      // Applying the first fix of the first diagnostic removes that diagnostic.
      const first = diagnostics[0]!;
      expect(first.fix.length, `${first.code} has no fix`).toBeGreaterThan(0);
      const copy = copyToTemp(dir);
      try {
        const edits = first.fix[0]!.edits;
        for (const file of new Set(edits.map((e) => e.file))) {
          const path = join(copy, file);
          writeFileSync(path, applyEdits(readFileSync(path, 'utf8'), edits.filter((e) => e.file === file)));
        }
        const after = (await checkDir(copy)).diagnostics;
        expect(after.filter((d) => d.severity === 'error').map(position)).toEqual([]);
      } finally {
        rmSync(copy, { recursive: true, force: true });
      }
    }
  });
});
