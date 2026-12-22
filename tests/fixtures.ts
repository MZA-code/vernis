/**
 * Data-driven fixtures (docs/06 §6): listing, expected results, the static pipeline, and the
 * closed loop helpers (apply the first fix of a diagnostic, compare diagnostics before and after).
 * Shared by the syntax, static, render and closed-loop tests.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from '../src/build.js';
import { DEFAULT_CONFIG, parseConfig, type Config } from '../src/config.js';
import { applyEdits } from '../src/fix/apply.js';
import { sortDiagnostics } from '../src/report/report.js';
import type { Diagnostic, Fix } from '../src/schema/diagnostics.js';

export const FIXTURES = fileURLToPath(new URL('../fixtures/', import.meta.url));

export interface Expected {
  exit: number;
  diagnostics: { code: string; source: { file?: string; line: number; col: number } }[];
  closedLoop?: boolean;
}

/** `syntax`: fixtures/syntax (J1) · `render`: with an index.html (J5) · `static`: the others (J4). */
export type FixtureKind = 'syntax' | 'static' | 'render';

export interface Fixture {
  /** `<rule>/<case>`. */
  name: string;
  dir: string;
  kind: FixtureKind;
  expected: Expected;
}

export function listFixtures(kind?: FixtureKind): Fixture[] {
  return readdirSync(FIXTURES, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .flatMap((rule) =>
      readdirSync(join(FIXTURES, rule.name), { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => `${rule.name}/${entry.name}`),
    )
    .sort()
    .map((name) => {
      const dir = join(FIXTURES, name);
      const fixtureKind: FixtureKind = name.startsWith('syntax/') ? 'syntax' : existsSync(join(dir, 'index.html')) ? 'render' : 'static';
      return { name, dir, kind: fixtureKind, expected: JSON.parse(readFileSync(join(dir, 'expected.json'), 'utf8')) as Expected };
    })
    .filter((fixture) => kind === undefined || fixture.kind === kind);
}

/** The configuration of a fixture: its vernis.config.json, or the default test configuration. */
export function fixtureConfig(dir: string): Config {
  const file = join(dir, 'vernis.config.json');
  if (!existsSync(file)) return { ...DEFAULT_CONFIG, entry: 'main.vrn' };
  const parsed = parseConfig(readFileSync(file, 'utf8'));
  if (!parsed.config) throw new Error(JSON.stringify(parsed.diagnostics));
  return parsed.config;
}

/** `vernis build` on a fixture (steps 1 to 6), with some files replaced; diagnostics in report order. */
export function buildFixture(dir: string, files: Readonly<Record<string, string>> = {}): Diagnostic[] {
  const result = build(fixtureConfig(dir), {
    readFile: (path) => {
      if (path in files) return files[path];
      const file = join(dir, path);
      return existsSync(file) ? readFileSync(file, 'utf8') : undefined;
    },
  });
  return sortDiagnostics(result.diagnostics);
}

/** Code and position, as written in expected.json (file defaults to main.vrn). */
export const position = (d: Diagnostic) => ({ code: d.code, source: { file: d.source?.file, line: d.source?.line, col: d.source?.col } });

export const wanted = (expected: Expected) =>
  expected.diagnostics.map((d) => ({ code: d.code, source: { file: d.source.file ?? 'main.vrn', line: d.source.line, col: d.source.col } }));

/**
 * The fix once the agent has written the reason: a fix may insert `"<reason>"`, which Vernis refuses as
 * is (A-009). Only the inserted text changes.
 */
export const withReason = (fix: Fix): Fix => ({ ...fix, edits: fix.edits.map((e) => ({ ...e, newText: e.newText.replaceAll('"<reason>"', '"a real reason"') })) });

/** The files of `dir` changed by every edit of `fix` (applied from the end of each file to the start). */
export function applyFix(dir: string, given: Fix): Record<string, string> {
  const fix = withReason(given);
  const files: Record<string, string> = {};
  for (const file of new Set(fix.edits.map((e) => e.file))) {
    files[file] = applyEdits(readFileSync(join(dir, file), 'utf8'), fix.edits.filter((e) => e.file === file));
  }
  return files;
}

/**
 * What makes two diagnostics "the same" across a fix. Render diagnostics are grouped by source
 * element (docs/04 §4), whose position may move to the declaration a fix changes: they are
 * identified by code and element (and class, for known-classes). The others by code and position.
 */
export function identity(d: Diagnostic): string {
  if (d.where) return [d.code, d.component ?? '', d.part ?? '', d.variant ?? '', d.code === 'VRN403' ? String(d.measured) : d.component ? '' : d.where.selector].join('|');
  return [d.code, d.source?.file ?? '', d.source?.line ?? '', d.component ?? '', d.part ?? '', d.variant ?? ''].join('|');
}
