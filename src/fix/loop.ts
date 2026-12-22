/**
 * `vernis check --fix` (docs/04 §6, D-071): applies the first fix of the first diagnostic, checks
 * again, and repeats. A fix is kept only when it leaves strictly fewer errors, so the loop always ends.
 */
import { isUsageError, type Diagnostic, type Fix } from '../schema/diagnostics.js';
import { compareText, leavesProject } from '../util/text.js';
import { applyEdits } from './apply.js';

/** A fix tried by the loop, for the report. */
export interface FixAttempt {
  code: string;
  label: string;
  file: string;
  line: number;
  /** False when it was undone: it did not lower the number of errors. */
  kept: boolean;
}

export interface FixLoopOptions {
  /** Diagnostics of the current files, in report order. */
  evaluate: () => Promise<readonly Diagnostic[]>;
  /** Source files, by their name in the diagnostics (relative to the configuration, with `/`). */
  read: (file: string) => string;
  write: (file: string, text: string) => void;
  /** Also change HTML pages (`--fix-html`). */
  html: boolean;
  /** Also fix warnings (`--strict`). */
  strict: boolean;
  maxRounds?: number;
  /** Receives every attempt as it ends, so that the caller still has them if the loop throws. */
  attempts?: FixAttempt[];
  /** Called with what undoes the trial in progress, then with undefined: for an interruption (Ctrl+C). */
  onTrial?: (undo: (() => void) | undefined) => void;
}

/** Enough for a page written from scratch; a longer list deserves the eye of its author. */
export const MAX_FIX_ROUNDS = 50;

/** The placeholder of a reason that only the author knows: such a fix is never applied. */
const PLACEHOLDER = '<reason>';

const BOM = '\uFEFF';

export async function fixLoop(options: FixLoopOptions): Promise<{ attempts: FixAttempt[]; diagnostics: readonly Diagnostic[] }> {
  const { attempts = [], onTrial } = options;
  const undone = new Set<string>();
  let diagnostics = await options.evaluate();
  for (let round = 0; round < (options.maxRounds ?? MAX_FIX_ROUNDS); round++) {
    const next = choose(diagnostics, options, undone);
    if (!next) break;
    const { diagnostic, fix } = next;
    const before = new Map([...new Set(fix.edits.map((e) => e.file))].sort(compareText).map((file) => [file, options.read(file)]));
    const undo = (): void => {
      for (const [file, text] of before) options.write(file, text);
    };
    const first = fix.edits[0]!;
    const attempt: FixAttempt = { code: diagnostic.code, label: fix.label, file: first.file, line: first.range.start.line, kept: false };
    onTrial?.(undo);
    try {
      for (const [file, text] of before) options.write(file, edited(text, fix, file));
      const after = await options.evaluate();
      attempt.kept = better(diagnostics, after, options.strict);
      if (attempt.kept) diagnostics = after;
    } finally {
      // Also when the trial throws: a fix that nothing validated never stays (A-025).
      attempts.push(attempt);
      if (!attempt.kept) undo();
      onTrial?.(undefined);
    }
    if (!attempt.kept) undone.add(key(diagnostic, fix));
  }
  return { attempts, diagnostics };
}

/** The first diagnostic with a first fix that may be applied and was not already undone. */
function choose(diagnostics: readonly Diagnostic[], { html, strict }: FixLoopOptions, undone: ReadonlySet<string>): { diagnostic: Diagnostic; fix: Fix } | undefined {
  for (const diagnostic of diagnostics) {
    if (diagnostic.severity === 'warning' && !strict) continue;
    const fix = diagnostic.fix[0];
    if (!fix || fix.edits.length === 0 || undone.has(key(diagnostic, fix))) continue;
    const allowed = fix.edits.every((e) => !e.newText.includes(PLACEHOLDER) && !leavesProject(e.file) && (html || e.file.endsWith('.vrn')));
    if (allowed) return { diagnostic, fix };
  }
  return undefined;
}

const key = (d: Diagnostic, fix: Fix): string => JSON.stringify([d.code, fix.edits]);

/** Fewer errors; after an error that stopped the pipeline, fewer of these: the later stages then add theirs. */
function better(before: readonly Diagnostic[], after: readonly Diagnostic[], strict: boolean): boolean {
  const errors = (list: readonly Diagnostic[]) => list.filter((d) => d.severity === 'error' || strict);
  const usage = (list: readonly Diagnostic[]) => list.filter((d) => d.severity === 'error' && isUsageError(d.code)).length;
  if (usage(before) !== usage(after)) return usage(after) < usage(before);
  return errors(after).length < errors(before).length;
}

/** The edits on the text as Vernis reads it (no BOM), written back with the BOM and line endings of the file. */
function edited(text: string, fix: Fix, file: string): string {
  const bom = text.startsWith(BOM) ? BOM : '';
  const body = text.slice(bom.length);
  const eol = body.includes('\r\n') ? '\r\n' : '\n';
  const edits = fix.edits.filter((e) => e.file === file).map((e) => ({ ...e, newText: e.newText.replace(/\r?\n/g, eol) }));
  return bom + applyEdits(body, edits);
}
