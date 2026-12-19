/** Text and JSON reports (docs/04 §5). Messages are in English (D-001). */
import { isUsageError, type Diagnostic } from '../schema/diagnostics.js';

export interface Summary {
  errors: number;
  warnings: number;
  truncated: boolean;
  [key: string]: unknown;
}

export interface Report {
  version: 1;
  ok: boolean;
  summary: Summary;
  diagnostics: Diagnostic[];
}

/** Deterministic order: errors first, then occurrences (desc), file, line, column, code. */
export function sortDiagnostics(diagnostics: readonly Diagnostic[]): Diagnostic[] {
  return [...diagnostics].sort(
    (a, b) =>
      rank(a) - rank(b) ||
      (b.occurrences ?? 1) - (a.occurrences ?? 1) ||
      (a.source?.file ?? '').localeCompare(b.source?.file ?? '') ||
      (a.source?.line ?? 0) - (b.source?.line ?? 0) ||
      (a.source?.col ?? 0) - (b.source?.col ?? 0) ||
      a.code.localeCompare(b.code),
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
    diagnostics: shown,
  };
}

export function formatJson(report: Report): string {
  return `${JSON.stringify(report, null, 2)}\n`;
}

/** Three lines per diagnostic, then a summary line. */
export function formatText(report: Report): string {
  const lines: string[] = [];
  for (const d of report.diagnostics) {
    const owner = d.component ? `${d.component}${d.part ? `.${d.part}` : ''}${d.variant ? ` (variant ${d.variant})` : ''}` : '';
    const where = d.source ? `${d.source.file}:${d.source.line}:${d.source.col}` : '';
    lines.push([`${d.severity} ${d.code} ${d.rule}`, owner, where].filter(Boolean).join('  '));
    const measure = d.measured !== undefined ? ` (measured ${d.measured}, expected ${d.expected ?? '?'})` : '';
    lines.push(`  ${d.message}${measure}`);
    if (d.fix[0]) lines.push(`  fix: ${d.fix[0].label}${d.fix[0].result ? ` (${d.fix[0].result})` : ''}`);
  }
  const { errors, warnings, truncated, out, bytes } = report.summary;
  if (typeof out === 'string') lines.push(`wrote ${out} (${String(bytes)} bytes)`);
  const { pages, viewports, schemes, outsideScope } = report.summary;
  if (typeof pages === 'number' && Array.isArray(viewports) && Array.isArray(schemes)) {
    const outside = typeof outsideScope === 'number' && outsideScope > 0 ? `; ${outsideScope} failure(s) outside Vernis scope (see vernis audit)` : '';
    lines.push(`checked ${pages} page${pages === 1 ? '' : 's'} at ${viewports.join(', ')}px in ${schemes.join(' and ')}${outside}`);
  }
  const counts = `${errors} error${errors === 1 ? '' : 's'}, ${warnings} warning${warnings === 1 ? '' : 's'}`;
  const more = truncated ? ' (more not shown: raise --max-errors)' : '';
  lines.push(`${report.ok ? '✓' : '✗'} ${counts}${more}`);
  return `${lines.join('\n')}\n`;
}
