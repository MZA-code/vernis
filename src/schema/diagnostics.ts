/**
 * Diagnostic model and code catalog (docs/04 §5). Single source of truth for codes:
 * never write a code string elsewhere without importing it from here.
 */

/** 1-based line and column; columns count Unicode code points. */
export interface Pos {
  line: number;
  col: number;
}

/** A source range. `file` is relative to the config directory, with `/` separators. */
export interface Span {
  file: string;
  start: Pos;
  end: Pos;
}

export type Severity = 'error' | 'warning';

export interface TextEdit {
  file: string;
  range: { start: Pos; end: Pos };
  newText: string;
}

export interface Fix {
  label: string;
  result?: string;
  edits: TextEdit[];
}

export interface Diagnostic {
  code: DiagnosticCode;
  severity: Severity;
  rule: string;
  message: string;
  source?: Pos & { file: string };
  component?: string;
  part?: string;
  variant?: string;
  where?: { pages: string[]; selector: string; viewports: number[]; schemes: string[]; state?: string };
  occurrences?: number;
  measured?: number | string;
  expected?: string;
  fix: Fix[];
}

interface CatalogEntry {
  rule: string;
  severity: Severity;
  title: string;
}

export const CATALOG = {
  // 1xx — syntax
  VRN100: { rule: 'syntax', severity: 'error', title: 'invalid character or word' },
  VRN101: { rule: 'syntax', severity: 'error', title: 'unterminated string' },
  VRN102: { rule: 'syntax', severity: 'error', title: 'unclosed block or raw block' },
  VRN103: { rule: 'syntax', severity: 'error', title: 'unexpected token' },
  VRN104: { rule: 'syntax', severity: 'error', title: 'unknown unit' },
  VRN105: { rule: 'syntax', severity: 'error', title: 'feature not available in v0' },
  VRN107: { rule: 'syntax', severity: 'error', title: 'invalid CSS in raw block' },
  // 2xx — resolution and schema
  VRN200: { rule: 'schema', severity: 'error', title: 'unknown keyword in this context' },
  VRN201: { rule: 'schema', severity: 'error', title: 'invalid argument' },
  VRN202: { rule: 'schema', severity: 'error', title: 'missing required argument' },
  VRN203: { rule: 'schema', severity: 'error', title: 'duplicate definition' },
  VRN204: { rule: 'schema', severity: 'error', title: 'reserved name' },
  VRN205: { rule: 'use', severity: 'error', title: 'file not found' },
  VRN206: { rule: 'use', severity: 'error', title: 'use cycle' },
  VRN207: { rule: 'schema', severity: 'error', title: 'block allowed only once' },
  VRN208: { rule: 'schema', severity: 'error', title: 'variant overrides an unknown part' },
  VRN209: { rule: 'schema', severity: 'error', title: 'not allowed in this context' },
  VRN210: { rule: 'relax', severity: 'error', title: 'relax without reason, or weakening without relax' },
  VRN211: { rule: 'relax', severity: 'error', title: 'cannot relax a policy rule' },
  VRN212: { rule: 'schema', severity: 'warning', title: 'page block ignored in integrate mode' },
  VRN213: { rule: 'schema', severity: 'warning', title: 'path outside the project' },
  VRN214: { rule: 'schema', severity: 'error', title: 'global target selector in integrate mode' },
  // 3xx — theme and import
  VRN300: { rule: 'theme', severity: 'error', title: 'invalid theme parameter' },
  VRN301: { rule: 'theme', severity: 'error', title: 'contrast target unreachable' },
  VRN302: { rule: 'theme', severity: 'error', title: 'token file not found or invalid' },
  VRN303: { rule: 'theme', severity: 'error', title: 'unmapped role or scale step' },
  VRN304: { rule: 'theme', severity: 'warning', title: 'imported design system contrast too low' },
  VRN305: { rule: 'theme', severity: 'warning', title: 'guarantee stricter than the theme' },
  // 4xx — static and project guarantees
  VRN400: { rule: 'only-theme-values', severity: 'error', title: 'literal value instead of a theme value' },
  VRN401: { rule: 'reduced-motion', severity: 'error', title: 'motion not neutralized' },
  VRN402: { rule: 'css-budget', severity: 'error', title: 'CSS budget exceeded' },
  VRN403: { rule: 'known-classes', severity: 'error', title: 'unknown class' },
  VRN404: { rule: 'known-classes', severity: 'warning', title: 'unused component' },
  VRN405: { rule: 'focus-visible', severity: 'error', title: 'missing visible focus' },
  VRN406: { rule: 'raw', severity: 'warning', title: 'raw CSS used' },
  VRN407: { rule: 'page-css', severity: 'warning', title: 'page without the compiled CSS' },
  VRN408: { rule: 'focus-visible', severity: 'warning', title: 'focus ring could not be verified' },
  // 5xx — render guarantees
  VRN500: { rule: 'contrast', severity: 'error', title: 'insufficient contrast' },
  VRN501: { rule: 'contrast', severity: 'warning', title: 'contrast could not be verified' },
  VRN502: { rule: 'fits', severity: 'error', title: 'content overflows' },
  VRN503: { rule: 'tap', severity: 'error', title: 'tap target too small' },
  VRN504: { rule: 'text-min', severity: 'error', title: 'text too small' },
  VRN505: { rule: 'distinct', severity: 'error', title: 'interactive element blends into its background' },
  VRN506: { rule: 'keyboard-scroll', severity: 'warning', title: 'scrolling area out of reach of the keyboard' },
  // 6xx — policies
  VRN600: { rule: 'policy', severity: 'error', title: 'value not allowed by policy' },
  VRN601: { rule: 'policy', severity: 'error', title: 'value reserved to other components' },
  VRN602: { rule: 'policy', severity: 'error', title: 'too many raw lines' },
  // 9xx — config, I/O, internal
  VRN900: { rule: 'config', severity: 'error', title: 'invalid configuration' },
  VRN901: { rule: 'config', severity: 'error', title: 'page unreachable' },
  VRN902: { rule: 'internal', severity: 'error', title: 'browser failure' },
  VRN903: { rule: 'internal', severity: 'error', title: 'internal error' },
  VRN904: { rule: 'page', severity: 'warning', title: 'page problem during the check' },
} as const satisfies Record<string, CatalogEntry>;

export type DiagnosticCode = keyof typeof CATALOG;

export interface DiagnosticOptions {
  span?: Span;
  fix?: Fix[];
  severity?: Severity;
  component?: string;
  part?: string;
  variant?: string;
}

/** Builds a diagnostic with the catalog's rule and default severity. */
export function diagnostic(code: DiagnosticCode, message: string, options: DiagnosticOptions = {}): Diagnostic {
  const entry = CATALOG[code];
  const d: Diagnostic = {
    code,
    severity: options.severity ?? entry.severity,
    rule: entry.rule,
    message,
    fix: options.fix ?? [],
  };
  if (options.span) d.source = { file: options.span.file, line: options.span.start.line, col: options.span.start.col };
  if (options.component !== undefined) d.component = options.component;
  if (options.part !== undefined) d.part = options.part;
  if (options.variant !== undefined) d.variant = options.variant;
  return d;
}

/** A fix that replaces the text of `span` with `newText`. */
export function replaceFix(label: string, span: Span, newText: string): Fix {
  return { label, edits: [{ file: span.file, range: { start: span.start, end: span.end }, newText }] };
}

/**
 * True when the code makes the CLI exit with code 2 and stops the pipeline (docs/04 §6).
 * `VRN300` is the schema error of a theme parameter: the same fault as `VRN201` in a component (R-007, D-067).
 */
export function isUsageError(code: DiagnosticCode): boolean {
  return code.startsWith('VRN1') || code.startsWith('VRN2') || code === 'VRN300' || code.startsWith('VRN9');
}
