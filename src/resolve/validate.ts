import type { Arg, Block, Declaration, FileAst, Item, TokenArg } from '../parser/ast.js';
import { diagnostic, replaceFix, type Diagnostic, type DiagnosticCode, type Span } from '../schema/diagnostics.js';
import {
  ITEM_KEYWORDS,
  KEYWORDS,
  FREE_KEYWORDS,
  RESERVED_NAMES,
  STATES,
  STYLE_INSTEAD,
  TOKEN_FORMATS,
  TOKEN_FORMATS_V1,
  findKeyword,
  isKeyword,
  keywordsIn,
  type Context,
  type Form,
  type KeywordSpec,
  type Slot,
  type ValueType,
} from '../schema/keywords.js';
import { SCALES } from '../schema/scales.js';
import { closest, orList } from '../util/text.js';
import { checkSelector } from './selector.js';

const FORMATS_V0: readonly string[] = TOKEN_FORMATS;
const FORMATS_V1: readonly string[] = TOKEN_FORMATS_V1;

const CONTEXT_NAMES: Record<Context, string> = {
  theme: 'a theme block',
  fonts: 'a fonts block',
  'theme-from': 'a theme from block',
  policy: 'a policy block',
  defaults: 'a defaults block',
  ensures: 'an ensures block',
  page: 'the page block',
  component: 'a component',
  part: 'a part',
  variant: 'a variant',
  state: 'a state block',
  target: 'a target block',
};

/** What each block may contain besides declarations (docs/02 §4). */
const ALLOWED_ITEMS: Partial<Record<Context, ReadonlySet<Item['type']>>> = {
  component: new Set(['part', 'variant', 'state', 'ensures', 'raw']),
  part: new Set(['state', 'raw']),
  variant: new Set(['part', 'state', 'raw']),
  target: new Set(['state', 'ensures', 'raw']),
  state: new Set(['raw']),
};

interface Scope {
  component?: string;
  /** Parts declared directly in the component, for `variant` overrides. */
  parts?: ReadonlySet<string>;
  /** The variant being validated, to declare a missing part before it (VRN208). */
  variant?: Span;
}

/**
 * Checks one parsed file against the schema: keywords per context, arguments, nesting,
 * reserved names and duplicates inside a component. Program-wide checks live in `load.ts`.
 */
export function validateFile(ast: FileAst): Diagnostic[] {
  const v = new Validator();
  for (const node of ast.nodes) {
    switch (node.type) {
      case 'theme':
        v.block(node.body, 'theme', {});
        break;
      case 'theme-from':
        if (FORMATS_V1.includes(node.format)) {
          v.report('VRN105', `Token format \`${node.format}\` is planned for v1. Available formats: ${orList(FORMATS_V0)}.`, node.formatSpan);
        } else if (!FORMATS_V0.includes(node.format)) {
          v.invalidWord(node.format, node.formatSpan, FORMATS_V0, `Unknown token format \`${node.format}\`. Available formats: ${orList(FORMATS_V0)}.`);
        }
        v.block(node.body, 'theme-from', {});
        break;
      case 'policy':
        v.block(node.body, 'policy', {});
        break;
      case 'page':
        v.block(node.body, 'page', {});
        break;
      case 'defaults':
        for (const item of node.body.items) {
          if (item.type === 'ensures') v.block(item.body, 'defaults', {});
          else v.report('VRN209', '`defaults` only contains an `ensures { … }` block.', itemKeywordSpan(item));
        }
        break;
      case 'component': {
        v.className('component', node.name, node.nameSpan);
        if (RESERVED_NAMES.has(node.name)) {
          const replacement = `${node.name}-block`;
          v.report('VRN204', `\`${node.name}\` is a reserved word and cannot name a component. Rename it, for example \`${replacement}\`.`, node.nameSpan, [
            replaceFix(`Rename to ${replacement}`, node.nameSpan, replacement),
          ]);
        }
        const parts = new Set(node.body.items.filter((item) => item.type === 'part').map((item) => (item.type === 'part' ? item.name : '')));
        v.block(node.body, 'component', { component: node.name, parts });
        break;
      }
      case 'target': {
        // The selector is printed as is: it must be one selector list, nothing more (R-003, D-054).
        const problem = checkSelector(node.selector);
        if (problem) {
          const quoted = problem.prefix === undefined ? undefined : `"${problem.prefix.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
          v.report('VRN201', problem.message, node.selectorSpan, quoted ? [replaceFix(`Keep only the selector ${quoted}`, node.selectorSpan, quoted)] : []);
        }
        v.block(node.body, 'target', {});
        break;
      }
      case 'use':
        break;
    }
  }
  return v.diagnostics;
}

function itemKeywordSpan(item: Item): Span {
  if (item.type === 'declaration') return item.keywordSpan;
  return { file: item.span.file, start: item.span.start, end: { line: item.span.start.line, col: item.span.start.col + item.type.length } };
}

class Validator {
  readonly diagnostics: Diagnostic[] = [];

  report(code: DiagnosticCode, message: string, span: Span, fix: Diagnostic['fix'] = []): void {
    this.diagnostics.push(diagnostic(code, message, { span, fix }));
  }

  /** Reports an invalid identifier, with the closest valid value as a fix when there is one. */
  invalidWord(word: string, span: Span, candidates: readonly string[], message: string, code: DiagnosticCode = 'VRN201'): void {
    const suggestion = closest(word, candidates);
    const fix = suggestion ? [replaceFix(`Replace ${word} with ${suggestion}`, span, suggestion)] : [];
    this.report(code, suggestion ? `${message} Did you mean \`${suggestion}\`?` : message, span, fix);
  }

  block(block: Block, context: Context, scope: Scope): void {
    const seen = new Map<string, Span>();
    for (const item of block.items) {
      switch (item.type) {
        case 'declaration':
          this.declaration(item, context);
          break;
        case 'when':
          this.report('VRN105', '`when` (container queries) is planned for v1 and not available in v0.', itemKeywordSpan(item));
          break;
        case 'part':
        case 'variant':
        case 'state':
        case 'ensures':
        case 'raw':
          this.structural(item, context, scope, seen);
          break;
      }
    }
  }

  private structural(item: Exclude<Item, Declaration>, context: Context, scope: Scope, seen: Map<string, Span>): void {
    if (!ALLOWED_ITEMS[context]?.has(item.type)) {
      const hint = item.type === 'part' && context === 'part' ? ' Parts cannot be nested: declare it directly in the component.' : '';
      this.report('VRN209', `\`${item.type}\` is not allowed in ${CONTEXT_NAMES[context]}.${hint}`, itemKeywordSpan(item));
      return;
    }
    switch (item.type) {
      case 'part':
        this.className('part', item.name, item.nameSpan);
        if (context === 'variant' && !scope.parts?.has(item.name)) {
          this.unknownPart(item.name, item.nameSpan, scope);
        }
        this.duplicate(item.type, item.name, item.nameSpan, seen);
        this.block(item.body, 'part', scope);
        break;
      case 'variant':
        this.className('variant', item.name, item.nameSpan);
        this.duplicate(item.type, item.name, item.nameSpan, seen);
        this.block(item.body, 'variant', { ...scope, variant: item.span });
        break;
      case 'state':
        if (!(STATES as readonly string[]).includes(item.name)) {
          this.invalidWord(item.name, item.nameSpan, STATES, `Unknown state \`${item.name}\`. States: ${orList(STATES)}.`);
        }
        this.block(item.body, 'state', scope);
        break;
      case 'ensures':
        this.block(item.body, 'ensures', scope);
        break;
      case 'raw':
        break;
      case 'when':
        break;
    }
  }

  /** VRN208: the closest declared part, or else declare the part in the component, before the variant. */
  private unknownPart(name: string, span: Span, scope: Scope): void {
    const parts = [...(scope.parts ?? [])];
    const suggestion = closest(name, parts);
    const message = `Variant overrides part \`${name}\`, which is not declared in component \`${scope.component}\`.`;
    if (suggestion) {
      this.report('VRN208', `${message} Did you mean \`${suggestion}\`?`, span, [replaceFix(`Replace ${name} with ${suggestion}`, span, suggestion)]);
      return;
    }
    const fix: Diagnostic['fix'] = [];
    if (scope.variant) {
      const at = { line: scope.variant.start.line, col: 1 };
      fix.push({ label: `Declare part ${name} in component ${scope.component}`, edits: [{ file: span.file, range: { start: at, end: at }, newText: `${' '.repeat(scope.variant.start.col - 1)}part ${name} { }\n` }] });
    }
    this.report('VRN208', `${message} Declare \`part ${name} { … }\` in the component first.`, span, fix);
  }

  /**
   * `--` and `__` separate the parts and variants of a class (`v-card__title`, `v-card--featured`):
   * a name that contains them could produce the class of another element (R-014).
   */
  className(kind: 'component' | 'part' | 'variant', name: string, span: Span): void {
    if (!/--|__/.test(name)) return;
    const replacement = name.replace(/-{2,}|_{2,}/g, '-');
    this.report('VRN201', `\`${name}\` cannot name a ${kind}: \`--\` and \`__\` separate variants and parts in class names, so it could produce the class of another element.`, span, [
      replaceFix(`Rename to ${replacement}`, span, replacement),
    ]);
  }

  private duplicate(kind: string, name: string, span: Span, seen: Map<string, Span>): void {
    const key = `${kind}:${name}`;
    const first = seen.get(key);
    if (first) {
      const taken = new Set([...seen.keys()].filter((k) => k.startsWith(`${kind}:`)).map((k) => k.slice(kind.length + 1)));
      const replacement = freeName(name, taken);
      this.report('VRN203', `${kind === 'part' ? 'Part' : 'Variant'} \`${name}\` is already defined at line ${first.start.line}: merge the two blocks, or rename this one.`, span, [
        replaceFix(`Rename to ${replacement}`, span, replacement),
      ]);
    } else {
      seen.set(key, span);
    }
  }

  private declaration(decl: Declaration, context: Context): void {
    const spec = findKeyword(decl.keyword, context);
    if (!spec) {
      this.unknownKeyword(decl, context);
      return;
    }
    if (spec.since === 1) {
      this.report('VRN105', `\`${decl.keyword}\` is planned for v1 and not available in v0.`, decl.keywordSpan);
      return;
    }
    if (decl.args.some((arg) => arg.kind !== 'BLOCK' && arg.bad)) return; // already reported by the lexer
    new ArgMatcher(this, decl, spec, context).run();
  }

  private unknownKeyword(decl: Declaration, context: Context): void {
    const known = isKeyword(decl.keyword) || (ITEM_KEYWORDS as readonly string[]).includes(decl.keyword);
    if (known) {
      const contexts = [...new Set(KEYWORDS.filter((k) => k.name === decl.keyword).flatMap((k) => k.contexts))];
      const where = contexts.length > 0 ? ` It is allowed in: ${contexts.map((c) => CONTEXT_NAMES[c]).join(', ')}.` : '';
      const instead = STYLE_INSTEAD[decl.keyword];
      if (instead && findKeyword(instead.keyword, context)) {
        // A role argument maps directly (`color danger` → `text danger`); a literal color gets the
        // theme's nearest role later, once the theme is known (`insteadFixes` in src/build.ts).
        const arg = decl.args.length === 1 && decl.args[0]!.kind !== 'BLOCK' ? (decl.args[0] as TokenArg) : undefined;
        const role = arg && (SCALES.ROLE as readonly string[]).includes(arg.text) ? arg.text : undefined;
        const fix = role ? [replaceFix(`Replace with \`${instead.keyword} ${role}\``, decl.span, `${instead.keyword} ${role}`)] : [];
        this.report('VRN209', `\`${decl.keyword}\` is not allowed in ${CONTEXT_NAMES[context]}. ${instead.hint}`, decl.keywordSpan, fix);
        return;
      }
      this.report('VRN209', `\`${decl.keyword}\` is not allowed in ${CONTEXT_NAMES[context]}.${where}`, decl.keywordSpan);
      return;
    }
    const unknown = `Unknown keyword \`${decl.keyword}\` in ${CONTEXT_NAMES[context]}.`;
    // `wrap anywhere` alone: arguments whose keyword is missing (D-080).
    const word: TokenArg = { kind: 'IDENT', text: decl.keyword, span: decl.keywordSpan };
    const takers = keywordsIn(context).filter((keyword) => matchArgs({ ...decl, keyword, args: [word, ...decl.args] }, context));
    if (takers.length > 0 && decl.args.every((a) => a.kind !== 'BLOCK')) {
      const text = [word, ...(decl.args as TokenArg[])].map((a) => a.text).join(' ');
      const forms = takers.map((keyword) => `\`${keyword} ${text}\``);
      const fix = takers.length === 1 ? [replaceFix(`Replace with ${forms[0]}`, decl.span, `${takers[0]} ${text}`)] : [];
      this.report('VRN200', `${unknown} It is an argument: write ${forms.join(' or ')}.`, decl.keywordSpan, fix);
      return;
    }
    const candidates = [...keywordsIn(context), ...[...(ALLOWED_ITEMS[context] ?? [])]];
    this.invalidWord(decl.keyword, decl.keywordSpan, candidates, unknown, 'VRN200');
  }
}

/** A failure may carry the nearest valid value, used as the fix (a number or length out of its range: R-007, R-008). */
type Accept = { ok: true; value: unknown } | { ok: false; message?: string; replacement?: string };

/** A value matched to a slot: a scale step, an enum value, a number, a flag (`true`), a list… */
export type ArgValue = unknown;

/** A scale position holding a literal value (`pad 16px`, `text #333`), see `only-theme-values`. */
export interface LiteralValue {
  literal: string;
}

export function isLiteral(value: unknown): value is LiteralValue {
  return typeof value === 'object' && value !== null && 'literal' in value;
}

/**
 * Arguments of an already validated declaration, by slot name (key, flag, value name), using the
 * schema of `context`. Returns undefined if the declaration does not match its schema.
 */
export function matchDeclaration(decl: Declaration, context: Context): ReadonlyMap<string, ArgValue> | undefined {
  return matchArgs(decl, context)?.values;
}

/** One argument matched to a slot, with its type and position (for policies and fixes). */
export interface MatchedArg {
  slot: string;
  type: ValueType;
  value: ArgValue;
  span: Span;
}

/** Like `matchDeclaration`, with every token argument and its position, in source order. */
export function matchArgs(decl: Declaration, context: Context): { values: ReadonlyMap<string, ArgValue>; args: readonly MatchedArg[] } | undefined {
  const spec = findKeyword(decl.keyword, context);
  if (!spec || spec.since === 1) return undefined;
  const sink = new Validator();
  const matcher = new ArgMatcher(sink, decl, spec, context);
  matcher.run();
  return sink.diagnostics.length === 0 ? { values: matcher.result, args: matcher.args } : undefined;
}

/** Matches the arguments of one declaration against its keyword's forms (docs/02 §4). */
class ArgMatcher {
  private readonly matched = new Map<string, unknown>();
  readonly args: MatchedArg[] = [];
  private failed = false;

  get result(): ReadonlyMap<string, unknown> {
    return this.matched;
  }

  constructor(
    private readonly v: Validator,
    private readonly decl: Declaration,
    private readonly spec: KeywordSpec,
    private readonly context: Context,
  ) {}

  run(): void {
    const texts = this.decl.args.map((arg) => (arg.kind === 'BLOCK' ? '{' : arg.text));
    const form = this.spec.forms.find((f) => !f.match || f.match(texts));
    if (!form) {
      this.fail('VRN201', `Invalid \`${this.spec.name}\`. Usage: ${this.spec.forms.map((f) => f.usage).join(' | ')}.`, this.decl.span);
      return;
    }
    if (form.mode === 'free') this.free(form);
    else this.sequence(form);
    if (this.failed || !form.check) return;
    const message = form.check(this.matched);
    if (message) this.fail(this.matched.size === 0 ? 'VRN202' : 'VRN201', `${message} Usage: ${form.usage}.`, this.decl.span);
  }

  /** Errors on theme parameters are reported as VRN300 (invalid theme parameter). */
  private fail(code: DiagnosticCode, message: string, span: Span, fix: Diagnostic['fix'] = []): void {
    this.failed = true;
    const themed = (this.context === 'theme' || this.context === 'fonts') && code === 'VRN201' ? 'VRN300' : code;
    const elsewhere = this.elsewhere();
    this.v.report(themed, `${message}${elsewhere.hint}`, span, fix.length > 0 ? fix : elsewhere.fix);
  }

  /**
   * When the arguments pick a form of the same keyword in another context (`text >= 14px` is a
   * guarantee of `ensures`), says where it belongs, as VRN209 does for a misplaced keyword (R-026).
   */
  private elsewhere(): { hint: string; fix: Diagnostic['fix'] } {
    const texts = this.decl.args.map((arg) => (arg.kind === 'BLOCK' ? '{' : arg.text));
    // A form is picked by its `match`, or else by its leading literal (`>=`).
    const picks = (form: Form): boolean => (form.match ? form.match(texts) : form.slots[0]?.kind === 'literal' && form.slots[0].text === texts[0]);
    const others = KEYWORDS.filter((spec) => spec.name === this.spec.name && spec !== this.spec && spec.forms.some(picks));
    if (others.length === 0) return { hint: '', fix: [] };
    const form = others[0]!.forms.find(picks)!;
    const names = [...new Set(others.flatMap((spec) => spec.contexts))].map((c) => CONTEXT_NAMES[c]);
    const where = names.length > 1 ? `${names.slice(0, -1).join(', ')} or ${names[names.length - 1]}` : names[0];
    const hint = ` \`${form.usage}\` belongs in ${where}.`;
    // In a component or a target, the guarantee can stay where it is, inside an `ensures` block.
    const contexts = others.flatMap((spec) => spec.contexts);
    if (!contexts.includes('ensures') || !ALLOWED_ITEMS[this.context]?.has('ensures')) return { hint, fix: [] };
    const text = [this.decl.keyword, ...this.decl.args.map((arg) => (arg.kind === 'BLOCK' ? '{ … }' : arg.text))].join(' ');
    if (this.decl.args.some((arg) => arg.kind === 'BLOCK')) return { hint, fix: [] };
    return { hint, fix: [replaceFix('Move into an `ensures { … }` block', this.decl.span, `ensures { ${text} }`)] };
  }

  private missing(form: Form, what: string, slot?: Slot): void {
    const code = this.spec.missingCode ?? 'VRN202';
    const fix = slot ? missingFix(this.decl, this.spec, slot) : undefined;
    this.fail(code, `\`${this.spec.name}\` is missing ${what}. Usage: ${form.usage}.`, this.decl.keywordSpan, fix ? [fix] : []);
  }

  private free(form: Form): void {
    const used = new Set<Slot>();
    const args = this.decl.args;
    for (let i = 0; i < args.length; i++) {
      const arg = args[i]!;
      const text = arg.kind === 'BLOCK' ? undefined : arg.text;
      const key = form.slots.find((s): s is Extract<Slot, { kind: 'key' }> => s.kind === 'key' && s.key === text && !used.has(s));
      if (key) {
        used.add(key);
        const value = args[i + 1];
        i++;
        if (!value) {
          this.fail('VRN202', `\`${key.key}\` needs a value. Usage: ${form.usage}.`, arg.span);
          return;
        }
        if (!this.accept(key.key, key.type, value, form)) return;
        continue;
      }
      const flag = form.slots.find((s) => s.kind === 'flag' && s.key === text && !used.has(s));
      if (flag) {
        used.add(flag);
        this.matched.set(text!, true);
        continue;
      }
      const slot = form.slots.find((s): s is Extract<Slot, { kind: 'value' }> => s.kind === 'value' && !used.has(s) && check(s.type, arg).ok);
      if (slot) {
        used.add(slot);
        this.accept(slot.name, slot.type, arg, form);
        continue;
      }
      // Not accepted anywhere: report the most helpful message.
      const near = form.slots.find((s): s is Extract<Slot, { kind: 'value' }> => s.kind === 'value' && !used.has(s) && (check(s.type, arg) as { message?: string }).message !== undefined);
      if (near) {
        this.accept(near.name, near.type, arg, form);
        return;
      }
      this.unexpected(arg, form, used);
      return;
    }
    for (const slot of form.slots) {
      if ((slot.kind === 'value' || slot.kind === 'key') && slot.required && !used.has(slot)) {
        this.missing(form, slot.kind === 'key' ? `\`${slot.key}\`` : `a value (${describeType(slot.type)})`, slot);
        return;
      }
    }
  }

  private sequence(form: Form): void {
    const args = this.decl.args;
    let i = 0;
    for (const slot of form.slots) {
      const arg = args[i];
      if (slot.kind === 'literal') {
        if (!arg) return this.missing(form, `\`${slot.text}\``);
        if (arg.kind === 'BLOCK' || arg.text !== slot.text) {
          this.fail('VRN201', `Expected \`${slot.text}\` here. Usage: ${form.usage}.`, arg.span);
          return;
        }
        i++;
      } else if (slot.kind === 'value') {
        if (!arg) return this.missing(form, slot.type.t === 'string' ? 'a reason in quotes' : `a value (${describeType(slot.type)})`, slot);
        if (!this.accept(slot.name, slot.type, arg, form)) return;
        i++;
      } else if (slot.kind === 'rest') {
        const rest = args.slice(i);
        if (rest.length < slot.min) return this.missing(form, `at least ${slot.min} value(s) (${describeType(slot.type)})`);
        const values: unknown[] = [];
        for (const item of rest) {
          if (!this.accept(slot.name, slot.type, item, form)) return;
          values.push(this.matched.get(slot.name));
        }
        this.matched.set(slot.name, values);
        i = args.length;
      }
    }
    const extra = args[i];
    if (extra) this.fail('VRN201', `Unexpected argument \`${argText(extra)}\`. Usage: ${form.usage}.`, extra.span);
  }

  private accept(name: string, type: ValueType, arg: Arg, form: Form): boolean {
    const result = check(type, arg);
    if (result.ok) {
      this.matched.set(name, result.value);
      if (arg.kind !== 'BLOCK') this.args.push({ slot: name, type, value: result.value, span: arg.span });
      if (arg.kind === 'BLOCK' && type.t === 'block') this.v.block(arg.block, type.context, {});
      if (arg.kind === 'BLOCK' && type.t === 'union') {
        const inner = type.of.find((t) => t.t === 'block');
        if (inner?.t === 'block') this.v.block(arg.block, inner.context, {});
      }
      return true;
    }
    const message = result.message ?? `Invalid value \`${argText(arg)}\`: expected ${describeType(type)}.`;
    const candidates = arg.kind === 'IDENT' ? identValues(type) : [];
    const suggestion = arg.kind === 'IDENT' ? closest(arg.text, candidates) : undefined;
    const replacement = suggestion ?? (result.ok ? undefined : result.replacement);
    const fix = replacement ? [replaceFix(`Replace ${argText(arg)} with ${replacement}`, arg.span, replacement)] : [];
    this.fail('VRN201', `${message}${suggestion ? ` Did you mean \`${suggestion}\`?` : ''} Usage: ${form.usage}.`, arg.span, fix);
    return false;
  }

  private unexpected(arg: Arg, form: Form, used: ReadonlySet<Slot>): void {
    const startsItem =
      arg.kind === 'IDENT' &&
      ((ITEM_KEYWORDS as readonly string[]).includes(arg.text) || findKeyword(arg.text, this.context) !== undefined) &&
      !(FREE_KEYWORDS.has(arg.text) && arg === this.decl.args.at(-1));
    if (startsItem) {
      const at = arg.span.start;
      this.fail('VRN201', `\`${arg.text}\` starts a new declaration: separate it from \`${this.spec.name}\` with a new line or \`;\`.`, arg.span, [
        { label: `Insert ; before ${arg.text}`, edits: [{ file: arg.span.file, range: { start: at, end: at }, newText: '; ' }] },
      ]);
      return;
    }
    const candidates: string[] = [];
    for (const slot of form.slots) {
      if (used.has(slot)) continue;
      if (slot.kind === 'key' || slot.kind === 'flag') candidates.push(slot.key);
      if (slot.kind === 'value') candidates.push(...identValues(slot.type));
    }
    const suggestion = arg.kind === 'IDENT' ? closest(arg.text, candidates) : undefined;
    const fix = suggestion ? [replaceFix(`Replace ${argText(arg)} with ${suggestion}`, arg.span, suggestion)] : [];
    const hint = suggestion ? ` Did you mean \`${suggestion}\`?` : '';
    const values = form.slots.filter((s): s is Extract<Slot, { kind: 'value' }> => s.kind === 'value' && !used.has(s)).map((s) => describeType(s.type));
    const expected = values.length > 0 ? ` Expected ${values.join(', or ')}.` : '';
    this.fail('VRN201', `Invalid argument \`${argText(arg)}\` for \`${this.spec.name}\`.${expected}${hint} Usage: ${form.usage}.`, arg.span, fix);
  }
}

/** `card` → `card-2` (or the next free number). */
export function freeName(name: string, taken: ReadonlySet<string>): string {
  for (let n = 2; ; n++) if (!taken.has(`${name}-${n}`)) return `${name}-${n}`;
}

/**
 * Fix for a missing required argument: a reason placeholder for a string, or the value that the
 * keyword's schema example gives (`switch at 48rem`), appended to the declaration.
 */
function missingFix(decl: Declaration, spec: KeywordSpec, slot: Slot): Diagnostic['fix'][number] | undefined {
  let text: string | undefined;
  if (slot.kind === 'value' && slot.type.t === 'string') {
    text = '"<reason>"';
  } else {
    const example = spec.example.split(/\s+/);
    if (example[0] !== spec.name) return undefined;
    if (slot.kind === 'key') {
      const index = example.indexOf(slot.key, 1);
      if (index > 0 && example[index + 1] !== undefined) text = `${slot.key} ${example[index + 1]}`;
    } else if (slot.kind === 'value' && example.length === 2 && example[1] !== undefined) {
      text = example[1];
    }
  }
  if (!text) return undefined;
  const at = decl.span.end;
  const label = text === '"<reason>"' ? 'Add a reason in quotes (replace <reason> with why)' : `Add \`${text}\` (from the example \`${spec.example}\`; adjust the value)`;
  return { label, edits: [{ file: decl.span.file, range: { start: at, end: at }, newText: ` ${text}` }] };
}

function argText(arg: Arg): string {
  return arg.kind === 'BLOCK' ? '{ … }' : arg.text;
}

/** Checks one argument against a type. A failure with a `message` means "right kind, wrong value". */
function check(type: ValueType, arg: Arg): Accept {
  if (arg.kind === 'BLOCK') return type.t === 'block' ? { ok: true, value: arg.block } : type.t === 'union' ? checkUnion(type.of, arg) : { ok: false };
  const token: TokenArg = arg;
  switch (type.t) {
    case 'scale': {
      const steps = SCALES[type.scale];
      if (token.kind === 'IDENT' && steps.includes(token.text)) return { ok: true, value: token.text };
      if (type.scale === 'SPACE' && token.kind === 'NUMBER' && token.text === '0') return { ok: true, value: '0' };
      // Literal values are accepted here and reported by `only-theme-values` (docs/02 §5).
      if (token.kind === 'LENGTH' && type.scale !== 'ROLE' && type.scale !== 'SURFACE') return { ok: true, value: { literal: token.text } };
      if (token.kind === 'HEX' && type.scale === 'ROLE') return { ok: true, value: { literal: token.text } };
      return { ok: false };
    }
    case 'enum':
      return token.kind === 'IDENT' && type.values.includes(token.text) ? { ok: true, value: token.text } : { ok: false };
    case 'length': {
      // `0` needs no unit, as in CSS; compiled with one, since `calc()` and `min()` ask for it (D-083).
      if (token.kind === 'NUMBER' && token.text === '0') return check(type, { ...token, kind: 'LENGTH', text: '0px' });
      if (token.kind !== 'LENGTH') return { ok: false };
      const unit = token.text.replace(/^[0-9.]+/, '');
      if (type.units && !type.units.includes(unit)) return { ok: false, message: `\`${token.text}\`: unit must be ${orList(type.units)}.` };
      if (type.minPx !== undefined || type.maxPx !== undefined) {
        const px = Number.parseFloat(token.text) * (unit === 'rem' ? 16 : 1);
        if ((type.minPx !== undefined && px < type.minPx) || (type.maxPx !== undefined && px > type.maxPx)) {
          const bound = type.minPx !== undefined && px < type.minPx ? type.minPx : type.maxPx!;
          return { ok: false, message: `\`${token.text}\` is out of range (${type.minPx ?? 0}px to ${type.maxPx ?? '∞'}px).`, replacement: `${bound}px` };
        }
      }
      return { ok: true, value: token.text };
    }
    case 'number': {
      if (token.kind !== 'NUMBER') return { ok: false };
      const value = Number(token.text);
      if (type.integer && !Number.isInteger(value)) return { ok: false, message: `\`${token.text}\` must be a whole number.`, replacement: String(Math.round(value)) };
      if ((type.min !== undefined && value < type.min) || (type.max !== undefined && value > type.max)) {
        const bound = type.min !== undefined && value < type.min ? type.min : type.max!;
        return { ok: false, message: `\`${token.text}\` is out of range (${type.min ?? '-∞'} to ${type.max ?? '∞'}).`, replacement: String(bound) };
      }
      return { ok: true, value };
    }
    case 'color':
      // 3 or 6 digits: a brand color has no transparency.
      return token.kind === 'HEX' && /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(token.text) ? { ok: true, value: token.text } : { ok: false };
    case 'ratio': {
      if (token.kind !== 'RATIO') return { ok: false };
      if (token.text.split('/').some((term) => Number(term) === 0)) return { ok: false, message: `\`${token.text}\`: both terms of a ratio must be above 0.` };
      return { ok: true, value: token.text };
    }
    case 'range': {
      if (token.kind !== 'RANGE') return { ok: false };
      const [min, max] = token.text.split('..').map(Number);
      if (min! > max!) return { ok: false, message: `Range \`${token.text}\` is reversed: write \`${max}..${min}\`.` };
      return { ok: true, value: [min, max] };
    }
    case 'string':
      return token.kind === 'STRING' ? { ok: true, value: token.text } : { ok: false };
    case 'bytes':
      return token.kind === 'BYTES' ? { ok: true, value: token.text } : { ok: false };
    case 'block':
      return { ok: false };
    case 'ident':
      return token.kind === 'IDENT' ? { ok: true, value: token.text } : { ok: false };
    case 'source':
      return token.kind === 'PATH' || token.kind === 'STRING' ? { ok: true, value: token.text } : { ok: false };
    case 'union':
      return checkUnion(type.of, arg);
  }
}

function checkUnion(types: readonly ValueType[], arg: Arg): Accept {
  let withMessage: Accept | undefined;
  for (const t of types) {
    const result = check(t, arg);
    if (result.ok) return result;
    if (result.message) withMessage ??= result;
  }
  return withMessage ?? { ok: false };
}

function identValues(type: ValueType): string[] {
  switch (type.t) {
    case 'scale':
      return [...SCALES[type.scale]];
    case 'enum':
      return [...type.values];
    case 'union':
      return type.of.flatMap(identValues);
    default:
      return [];
  }
}

function describeType(type: ValueType): string {
  switch (type.t) {
    case 'scale':
      return SCALES[type.scale].join('|');
    case 'enum':
      return type.values.join('|');
    case 'length':
      return type.units ? `a length in ${type.units.join(' or ')}` : 'a length such as 16rem';
    case 'number':
      return 'a number';
    case 'color':
      return 'a color such as #0b6e4f';
    case 'ratio':
      return 'a ratio such as 16/9';
    case 'range':
      return 'a range such as 320..1920';
    case 'string':
      return 'a string in quotes';
    case 'bytes':
      return 'a size such as 30kb';
    case 'block':
      return 'a block { … }';
    case 'ident':
      return 'a name';
    case 'source':
      return 'a token path or a "--css-variable"';
    case 'union':
      return type.of.map(describeType).join(' or ');
  }
}
