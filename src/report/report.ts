/** Text and JSON reports (docs/04 §5). Messages are in English (D-001). */
import type { Ignored } from '../check/audit.js';
import type { FixAttempt } from '../fix/loop.js';
import { isUsageError, type Diagnostic } from '../schema/diagnostics.js';
import { compareText } from '../util/text.js';

/** A guarantee relaxed with `relax <rule> "<reason>"`: the reason is part of the report (docs/03 §1). */
export interface RelaxedEntry {
  rule: string;
  /** `defaults`, a component name, or `target "<selector>"`. */
  owner: string;
  reason: string;
  source: { file: string; line: number; col: number };
}

export interface Summary {
  errors: number;
  warnings: number;
  truncated: boolean;
  relaxed?: RelaxedEntry[];
  [key: string]: unknown;
}

export interface Report {
  version: 1;
  ok: boolean;
  summary: Summary;
  diagnostics: Diagnostic[];
}

/** Default of `--max-errors` (docs/04 §5). */
export const MAX_DIAGNOSTICS = 20;

/** Code-point order, independent of the locale (determinism). */

/** Deterministic order: errors first, then occurrences (desc), file, line, column, code. */
export function sortDiagnostics(diagnostics: readonly Diagnostic[]): Diagnostic[] {
  return [...diagnostics].sort(
    (a, b) =>
      rank(a) - rank(b) ||
      (b.occurrences ?? 1) - (a.occurrences ?? 1) ||
      compareText(a.source?.file ?? '', b.source?.file ?? '') ||
      (a.source?.line ?? 0) - (b.source?.line ?? 0) ||
      (a.source?.col ?? 0) - (b.source?.col ?? 0) ||
      compareText(a.code, b.code),
  );
}

const rank = (d: Diagnostic) => (d.severity === 'error' ? 0 : 1);

/** 0: no error · 1: guarantees violated (or warnings with --strict) · 2: syntax, schema or config error. */
export function exitCode(diagnostics: readonly Diagnostic[], strict = false): 0 | 1 | 2 {
  if (diagnostics.some((d) => d.severity === 'error' && isUsageError(d.code))) return 2;
  if (diagnostics.some((d) => d.severity === 'error')) return 1;
  if (strict && diagnostics.length > 0) return 1;
  return 0;
}

/**
 * The report object of `--format json`: every count is computed on all diagnostics, but at most
 * `maxErrors` of them are listed (`summary.truncated` says whether some were left out).
 */
export function makeReport(diagnostics: readonly Diagnostic[], extra: Record<string, unknown> = {}, maxErrors = Infinity, strict = false): Report {
  const sorted = sortDiagnostics(diagnostics);
  const shown = sorted.slice(0, maxErrors);
  return {
    version: 1,
    ok: exitCode(diagnostics, strict) === 0,
    summary: {
      errors: diagnostics.filter((d) => d.severity === 'error').length,
      warnings: diagnostics.filter((d) => d.severity === 'warning').length,
      ...extra,
      truncated: shown.length < sorted.length,
    },
    diagnostics: shown.map(ordered),
  };
}

/** Keys in the order of docs/04 §5, whatever the order in which the stages set them. */
const KEY_ORDER = ['code', 'severity', 'rule', 'message', 'component', 'part', 'variant', 'source', 'where', 'occurrences', 'measured', 'expected', 'fix'] as const;

function ordered(d: Diagnostic): Diagnostic {
  const result: Record<string, unknown> = {};
  for (const key of KEY_ORDER) if (d[key] !== undefined) result[key] = d[key];
  return result as unknown as Diagnostic;
}

export function formatJson(report: Report): string {
  return `${JSON.stringify(report, null, 2)}\n`;
}

const count = (n: number, noun: string): string => `${n} ${noun}${n === 1 ? '' : 's'}`;

/** `a`, `a and b`, `a, b and c`. */
function andList(items: readonly string[]): string {
  return items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

/**
 * At most three lines per diagnostic (docs/04 §5), then the summary:
 *
 *     error VRN500 contrast  card.body (variant featured)  style/main.vrn:17:18
 *       measured 3.8, expected >= 4.5 — dark, 320px and 1440px
 *       fix: Use role fg instead of muted (contrast 7.1)
 *
 * Line 2 is the measurement for render guarantees, the message otherwise. Line 3 is the first fix;
 * without a fix, a render diagnostic shows there what its message adds to the measurement (the
 * advice after its first sentence), or the whole message when it is a single sentence (R-027).
 */
/** What a render message says after its first sentence (the measurement, already on line 2); the whole message if nothing. */
function advice(message: string): string {
  const end = /[.?!]\s+(?=\S)/.exec(message);
  return end ? message.slice(end.index + end[0].length) : message;
}

export function formatText(report: Report): string {
  const lines: string[] = [];
  const { pages, viewports, schemes } = report.summary;
  const allWidths: number[] = Array.isArray(viewports) ? viewports : [];
  for (const d of report.diagnostics) {
    const owner = d.component ? `${d.component}${d.part ? `.${d.part}` : ''}${d.variant ? ` (variant ${d.variant})` : ''}` : '';
    const at = d.source ? `${d.source.file}:${d.source.line}:${d.source.col}` : d.where ? `${d.where.pages.join(', ')} ${d.where.selector}` : '';
    lines.push([`${d.severity} ${d.code} ${d.rule}`, owner, at].filter(Boolean).join('  '));
    if (d.where) {
      const widths = allWidths.length > 1 && allWidths.every((v) => d.where!.viewports.includes(v)) && d.where.viewports.length === allWidths.length ? 'every width' : d.where.viewports.length > 1 && !d.where.viewports.some((v) => allWidths.includes(v))
          ? `${d.where.viewports[0]}px to ${d.where.viewports.at(-1)}px` // widths of the sweep
          : andList(d.where.viewports.map((v) => `${v}px`));
      const onPages = typeof pages === 'number' && pages > 1 ? `${d.where.pages.join(', ')}, ` : '';
      lines.push(`  measured ${d.measured ?? '?'}, expected ${d.expected ?? '?'} — ${onPages}${andList(d.where.schemes)}, ${widths}${d.where.state ? `, ${d.where.state}` : ''}`);
    } else {
      lines.push(`  ${d.message}`);
    }
    const fix = d.fix[0];
    if (fix) lines.push(`  fix: ${fix.label}${fix.result ? ` (${fix.result})` : ''}`);
    else if (d.where) lines.push(`  ${advice(d.message)}`);
  }
  const { errors, warnings, truncated, out, bytes, outsideScope, relaxed, fitsWidths, injected } = report.summary;
  const unmeasured = report.summary['unmeasured'] as { iframes: number; shadowRoots: number } | undefined;
  if (typeof out === 'string') lines.push(`wrote ${out} (${String(bytes)} bytes)`);
  const accent = report.summary['accent'] as { asked: string; used: string } | undefined;
  if (accent) lines.push(`accent ${accent.asked} moved to ${accent.used} for a readable text on it`);
  if (typeof pages === 'number' && Array.isArray(viewports) && Array.isArray(schemes)) {
    const outside = typeof outsideScope === 'number' && outsideScope > 0 ? `; ${outsideScope} failure(s) outside Vernis scope (see vernis audit)` : '';
    lines.push(`checked ${pages} page${pages === 1 ? '' : 's'} at ${viewports.join(', ')}px in ${schemes.join(' and ')}${typeof fitsWidths === 'number' && fitsWidths > viewports.length ? `, fits at ${fitsWidths} widths` : ''}${outside}`);
    if (typeof injected === 'number' && injected > 0 && !report.diagnostics.some((d) => d.code === 'VRN407')) lines.push(`injected the compiled CSS in ${count(injected, 'page')} that ${injected === 1 ? 'does' : 'do'} not load it`);
    if (unmeasured && unmeasured.iframes + unmeasured.shadowRoots > 0) lines.push(`not measured: ${count(unmeasured.iframes, 'iframe')}, ${count(unmeasured.shadowRoots, 'shadow root')}`);
  }
  for (const f of (report.summary['fixes'] as FixAttempt[] | undefined) ?? []) lines.push(`${f.kept ? 'fixed' : 'undone'} ${f.code}: ${f.label}  ${f.file}:${f.line}`);
  for (const r of relaxed ?? []) lines.push(`relaxed ${r.rule} in ${r.owner}: "${r.reason}"  ${r.source.file}:${r.source.line}:${r.source.col}`);
  for (const i of (report.summary['ignored'] as (Ignored & { count: number })[] | undefined) ?? []) {
    lines.push(`ignored ${i.rule} in ${i.selector}: "${i.reason}" (${i.count > 0 ? count(i.count, 'element') : 'nothing to ignore: remove it'})`);
  }
  const counts = `${errors} error${errors === 1 ? '' : 's'}, ${warnings} warning${warnings === 1 ? '' : 's'}`;
  const more = truncated ? ` (${errors + warnings - report.diagnostics.length} not shown: raise --max-errors)` : '';
  lines.push(`${report.ok ? '✓' : '✗'} ${counts}${more}`);
  return `${lines.join('\n')}\n`;
}
