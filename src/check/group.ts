/** Groups the failures by rule and source element, and turns each group into a diagnostic (docs/04 §4, points 5 to 7). */
import { diagnostic, type Diagnostic, type DiagnosticCode, type Span } from '../schema/diagnostics.js';
import type { AuditRule } from './audit.js';
import type { Program } from './program.js';
import { contrast } from './rules/contrast.js';
import { distinct } from './rules/distinct.js';
import { fits } from './rules/fits.js';
import { classSource, knownClasses } from './rules/known-classes.js';
import { tap } from './rules/tap.js';
import { text } from './rules/text.js';
import type { Failure, Observation, Scheme } from './types.js';

/** The rule that an exception of `audit` names, per code. */
const AUDIT_RULE: Partial<Record<DiagnosticCode, AuditRule>> = { VRN500: 'contrast', VRN501: 'contrast', VRN502: 'fits', VRN503: 'tap', VRN504: 'text', VRN506: 'fits' };

/** Every rule measured on the rendering, in report order. */
const RULES = [fits, tap, text, contrast, knownClasses, distinct];

export function group(observations: readonly Observation[], program: Program, tested: { viewports: readonly number[]; schemes: readonly Scheme[]; stateWidths: readonly number[] }): { diagnostics: Diagnostic[]; outsideScope: number; ignored: number[] } {
  // Exceptions of `audit`: counted per element, never silent (D-095).
  const exceptions = (program.input.ignore ?? []).map(({ rule }) => ({ rule, elements: new Set<string>() }));
  const accepted = (f: Failure): boolean => {
    const index = f.item.ignored?.find((i) => exceptions[i]!.rule === AUDIT_RULE[f.code]);
    if (index === undefined) return false;
    exceptions[index]!.elements.add(`${f.page} ${f.item.selector}`);
    return true;
  };
  const all = observations.flatMap((obs) => RULES.flatMap((rule) => rule(obs, program))).filter((f) => !accepted(f));

  // A failure of the width sweep, or in a state, is reported only when the same element does not already
  // fail at rest at a configured width: fixing that one comes first, and often fixes both.
  const elementKey = (f: Failure): string => `${f.code}|${f.cls ?? (program.resolve(f.item.owner).key || f.item.selector)}`;
  const known = new Set(all.filter((f) => !f.sweep && !f.state && f.item.inScope).map(elementKey));
  const failures = all.filter((f) => (!f.sweep && !f.state) || !known.has(elementKey(f)));

  // Grouping: same rule and same source element (or same selector without source).
  const groups = new Map<string, Failure[]>();
  let outsideScope = 0;
  const outsideKeys = new Set<string>();
  for (const failure of failures) {
    const key = `${elementKey(failure)}${failure.state ? `|${failure.state.state}|${failure.state.selector}` : ''}`;
    if (!failure.item.inScope) {
      if (!outsideKeys.has(key)) outsideScope++;
      outsideKeys.add(key);
      continue;
    }
    const list = groups.get(key) ?? [];
    list.push(failure);
    groups.set(key, list);
  }

  const diagnostics: Diagnostic[] = [];
  for (const members of groups.values()) {
    // An error hides the warnings of the same element: its widths are those of the error.
    const errors = members.filter((f) => !f.severity);
    const list = errors.length > 0 ? errors : members;
    const worst = list.reduce((a, b) => (b.score < a.score ? b : a));
    const owner = program.resolve(worst.item.owner);
    const pages = unique(list.map((f) => f.page));
    const failing = unique(list.map((f) => f.viewport)).sort((a, b) => a - b);
    // The sweep measures many close widths: the narrowest, the worst and the widest are enough.
    const viewports = worst.sweep ? unique([failing[0]!, worst.viewport, failing.at(-1)!]).sort((a, b) => a - b) : failing;
    const { state } = worst;
    const schemes = tested.schemes.filter((s) => list.some((f) => f.scheme === s));
    const widths = worst.sweep && failing.length > 1
      ? ` at widths between ${failing[0]}px and ${failing.at(-1)}px`
      : failing.length === (state ? tested.stateWidths : tested.viewports).length
        ? state ? '' : ' at every width'
        : ` at ${viewports.map((v) => `${v}px`).join(', ')}`;
    const modes = schemes.length === tested.schemes.length ? '' : ` in ${schemes.join(' and ')} mode`;
    const where = `${widths}${modes}`;
    const fixes = program.input.compiled ? (worst.fix?.(list) ?? []) : [];
    const cls = worst.cls;
    const htmlSource = cls ? classSource(list, cls, program.input.configDir) : undefined;
    // Position: the declaration that the first fix changes, else the element (vernis.map.json).
    const elementSpan: Span | undefined = state?.span ?? (owner.source
      ? { file: owner.source.file, start: { line: owner.source.line, col: owner.source.col }, end: { line: owner.source.line, col: owner.source.col } }
      : undefined);
    const span = htmlSource ?? fixes[0]?.at ?? elementSpan;
    const hint = fixes.length === 0 && program.input.compiled ? (worst.hint ?? '') : '';
    const d = diagnostic(worst.code, `${worst.message(where, list)}${hint}`, {
      ...(span ? { span } : {}),
      ...(worst.severity ? { severity: worst.severity } : {}),
      fix: fixes.map((f) => f.fix),
      ...(cls ? {} : owner.fields),
    });
    d.where = { pages, selector: worst.item.selector, viewports, schemes, ...(state ? { state: state.state } : {}) };
    d.occurrences = list.length;
    d.measured = worst.measuredOf?.(list) ?? worst.measured;
    d.expected = worst.expected;
    diagnostics.push(d);
  }
  return { diagnostics, outsideScope, ignored: exceptions.map((e) => e.elements.size) };
}

function unique<T>(values: T[]): T[] {
  return [...new Set(values)];
}
