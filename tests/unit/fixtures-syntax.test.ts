import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { loadProgram } from '../../src/resolve/load.js';
import { isUsageError } from '../../src/schema/diagnostics.js';

/** The 15 invalid files of J1 (docs/06 §6.2), in the fixture format of docs/06 §6.1. */
const ROOT = fileURLToPath(new URL('../../fixtures/syntax/', import.meta.url));

interface Expected {
  exit: number;
  diagnostics: { code: string; source: { file?: string; line: number; col: number } }[];
}

const cases = readdirSync(ROOT, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort();

describe('syntax fixtures', () => {
  it('has the 15 cases of docs/06 §6.2', () => {
    expect(cases).toHaveLength(15);
  });

  it.each(cases)('%s', (name) => {
    const dir = join(ROOT, name);
    const expected = JSON.parse(readFileSync(join(dir, 'expected.json'), 'utf8')) as Expected;
    const program = loadProgram('main.vrn', {
      readFile: (path) => {
        const file = join(dir, path);
        return existsSync(file) ? readFileSync(file, 'utf8') : undefined;
      },
    });
    const actual = program.diagnostics.map((d) => ({
      code: d.code,
      source: { file: d.source?.file, line: d.source?.line, col: d.source?.col },
    }));
    const wanted = expected.diagnostics.map((d) => ({
      code: d.code,
      source: { file: d.source.file ?? 'main.vrn', line: d.source.line, col: d.source.col },
    }));
    expect(actual).toEqual(wanted);
    const exit = program.diagnostics.some((d) => d.severity === 'error' && isUsageError(d.code)) ? 2 : program.diagnostics.length > 0 ? 1 : 0;
    expect(exit).toBe(expected.exit);
    // Every diagnostic carries a message for the agent.
    for (const d of program.diagnostics) expect(d.message.length).toBeGreaterThan(10);
  });
});
