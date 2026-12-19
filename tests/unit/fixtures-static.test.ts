import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { build } from '../../src/build.js';
import { DEFAULT_CONFIG, parseConfig, type Config } from '../../src/config.js';
import { applyEdits } from '../../src/fix/apply.js';
import { exitCode, sortDiagnostics } from '../../src/report/report.js';
import type { Diagnostic } from '../../src/schema/diagnostics.js';

/**
 * Static guarantee and policy fixtures (docs/06 J4): every fixture without a page, outside
 * `fixtures/syntax`, in the format of docs/06 §6.1.
 */
const ROOT = fileURLToPath(new URL('../../fixtures/', import.meta.url));

interface Expected {
  exit: number;
  diagnostics: { code: string; source: { file?: string; line: number; col: number } }[];
  closedLoop?: boolean;
}

const cases = readdirSync(ROOT, { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && entry.name !== 'syntax')
  .flatMap((rule) =>
    readdirSync(join(ROOT, rule.name), { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => `${rule.name}/${entry.name}`),
  )
  .filter((name) => !existsSync(join(ROOT, name, 'index.html')))
  .sort();

function run(dir: string, files: Record<string, string> = {}): { diagnostics: Diagnostic[] } {
  const configFile = join(dir, 'vernis.config.json');
  const config: Config = existsSync(configFile) ? parseConfig(readFileSync(configFile, 'utf8')).config! : { ...DEFAULT_CONFIG, entry: 'main.vrn' };
  const result = build(config, {
    readFile: (path) => {
      if (path in files) return files[path];
      const file = join(dir, path);
      return existsSync(file) ? readFileSync(file, 'utf8') : undefined;
    },
  });
  // In the report's order: errors first (docs/04 §5).
  return { diagnostics: sortDiagnostics(result.diagnostics) };
}

const position = (d: Diagnostic) => ({ code: d.code, source: { file: d.source?.file, line: d.source?.line, col: d.source?.col } });

describe('static fixtures', () => {
  it('covers every static rule and every policy rule', () => {
    const codes = new Set(cases.flatMap((name) => (JSON.parse(readFileSync(join(ROOT, name, 'expected.json'), 'utf8')) as Expected).diagnostics.map((d) => d.code)));
    for (const code of ['VRN400', 'VRN401', 'VRN402', 'VRN405', 'VRN406', 'VRN600', 'VRN601', 'VRN602', 'VRN210', 'VRN211', 'VRN305']) expect(codes).toContain(code);
  });

  it.each(cases)('%s', (name) => {
    const dir = join(ROOT, name);
    const expected = JSON.parse(readFileSync(join(dir, 'expected.json'), 'utf8')) as Expected;
    const { diagnostics } = run(dir);
    const wanted = expected.diagnostics.map((d) => ({ code: d.code, source: { file: d.source.file ?? 'main.vrn', line: d.source.line, col: d.source.col } }));
    expect(diagnostics.map(position)).toEqual(wanted);
    expect(exitCode(diagnostics)).toBe(expected.exit);
    for (const d of diagnostics) expect(d.message.length).toBeGreaterThan(20);

    if (expected.closedLoop) {
      // Applying the first fix of the first diagnostic removes that diagnostic (docs/06 §6.1).
      const first = diagnostics[0]!;
      expect(first.fix.length).toBeGreaterThan(0);
      const edits = first.fix[0]!.edits;
      const files: Record<string, string> = {};
      for (const file of new Set(edits.map((e) => e.file))) {
        files[file] = applyEdits(readFileSync(join(dir, file), 'utf8'), edits.filter((e) => e.file === file));
      }
      const after = run(dir, files).diagnostics;
      expect(after.filter((d) => d.code === first.code).map(position), JSON.stringify(files)).toEqual([]);
      expect(after.filter((d) => d.severity === 'error').map(position)).toEqual([]);
    }
  });
});
