/**
 * Effective guarantees of each component and target (docs/03 §1): built-in set, then `defaults`
 * rule by rule, then the component's `ensures` (weakening needs `relax`), then the `policy` floor.
 */
import type { Block, Declaration, TargetNode, ThemeNode, TopNode } from '../parser/ast.js';
import { matchArgs } from '../resolve/validate.js';
import { diagnostic, replaceFix, type Diagnostic, type Fix, type Span } from '../schema/diagnostics.js';
import type { Context } from '../schema/keywords.js';
import type { Theme } from '../theme/generate.js';
import { builtinSet, LEVEL_RATIO, ruleValue, stricter, weaker, type ContrastValue, type GuaranteeSet, type RuleName, type Setting } from './values.js';
import { declarations } from './walk.js';

export interface Relaxed {
  owner: string;
  rule: RuleName;
  reason: string;
  span: Span;
}

export interface ProjectRules {
  /** In bytes (1 kb = 1 000 bytes), gzip of the minified CSS. */
  cssBudget?: { bytes: number; label: string; span: Span };
}

export interface Guarantees {
  /** Set used by the page and by elements outside any component (defaults + policy). */
  base: GuaranteeSet;
  components: Map<string, GuaranteeSet>;
  targets: Map<TargetNode, GuaranteeSet>;
  project: ProjectRules;
  relaxed: Relaxed[];
}

interface Entry {
  decl: Declaration;
  /** Set for the `ensures` of a component. */
  component?: string;
  rule?: RuleName;
  setting?: Setting;
  relax?: { rule: RuleName; reason: string };
}

/** Reads a block of guarantees (`ensures`, `defaults { ensures }` or `policy`). */
function readBlock(body: Block, context: Context, theme: Theme): Entry[] {
  const entries: Entry[] = [];
  for (const decl of declarations(body)) {
    const matched = matchArgs(decl, context);
    if (!matched) continue;
    if (decl.keyword === 'relax') {
      entries.push({ decl, relax: { rule: matched.values.get('rule') as RuleName, reason: String(matched.values.get('reason')) } });
      continue;
    }
    const parsed = ruleValue(decl.keyword, matched.values, theme);
    if (parsed) entries.push({ decl, rule: parsed.rule, setting: { value: parsed.value, label: label(decl), span: decl.span } as Setting });
  }
  return entries;
}

function label(decl: Declaration): string {
  return [decl.keyword, ...decl.args.map((arg) => (arg.kind === 'BLOCK' ? '{…}' : arg.kind === 'STRING' ? `"${arg.text}"` : arg.text))].join(' ');
}

function set<R extends RuleName>(target: GuaranteeSet, rule: R, setting: Setting<R> | undefined): void {
  if (setting) (target as Record<RuleName, Setting | undefined>)[rule] = setting as Setting;
  else delete target[rule];
}

function get<R extends RuleName>(source: GuaranteeSet, rule: R): Setting<R> | undefined {
  return source[rule] as Setting<R> | undefined;
}

export function resolveGuarantees(nodes: readonly TopNode[], theme: Theme): { guarantees: Guarantees; diagnostics: Diagnostic[] } {
  const diagnostics: Diagnostic[] = [];
  const themeNode = nodes.find((node): node is ThemeNode => node.type === 'theme');

  const policyNode = nodes.find((node) => node.type === 'policy');
  const policy = policyNode && policyNode.type === 'policy' ? readBlock(policyNode.body, 'policy', theme) : [];
  const policyRules = new Map(policy.filter((e) => e.rule && e.setting).map((e) => [e.rule!, e]));

  const defaultsEntries: Entry[] = [];
  for (const node of nodes) {
    if (node.type !== 'defaults') continue;
    for (const item of node.body.items) if (item.type === 'ensures') defaultsEntries.push(...readBlock(item.body, 'defaults', theme));
  }

  const relaxed: Relaxed[] = [];
  const relaxOf = (entry: Entry, owner: string, component?: string): boolean => {
    const relax = entry.relax!;
    const fixed = policyRules.get(relax.rule);
    if (fixed) {
      diagnostics.push(
        diagnostic('VRN211', `\`relax ${relax.rule}\` is not allowed: the policy sets \`${fixed.setting!.label}\` for the whole project. Change the policy instead.`, {
          span: entry.decl.span,
          fix: [replaceFix(`Remove relax ${relax.rule}`, entry.decl.span, '')],
          ...(component ? { component } : {}),
        }),
      );
      return false;
    }
    // The placeholder that Vernis' own fixes insert is not a reason, nor is an empty one (A-009).
    if (relax.reason.trim() === '' || relax.reason.trim() === '<reason>') {
      diagnostics.push(
        diagnostic('VRN210', `\`relax ${relax.rule}\` needs a real reason, not "${relax.reason}": say why the guarantee cannot hold here, or remove the relax and fix the cause. The report quotes it.`, {
          span: entry.decl.args[1]?.span ?? entry.decl.span,
          ...(component ? { component } : {}),
        }),
      );
      return false;
    }
    relaxed.push({ owner, rule: relax.rule, reason: relax.reason, span: entry.decl.span });
    return true;
  };

  // 1-2. Built-in set, replaced rule by rule by `defaults`.
  const defaults = builtinSet(theme);
  for (const entry of defaultsEntries) {
    if (entry.relax) {
      if (relaxOf(entry, 'defaults')) set(defaults, entry.relax.rule, undefined);
    } else {
      set(defaults, entry.rule!, entry.setting);
    }
  }

  // 4. Policy floor.
  const floor = (source: GuaranteeSet): GuaranteeSet => {
    const result: GuaranteeSet = { ...source };
    for (const [rule, entry] of policyRules) {
      const current = get(result, rule);
      set(result, rule, current ? stricter(rule, current, entry.setting!) : entry.setting);
    }
    return result;
  };

  // 3. Each component or target, from the defaults.
  const owned = (ensures: Block[], owner: string, component?: string): GuaranteeSet => {
    const result: GuaranteeSet = { ...defaults };
    const entries = ensures.flatMap((body) => readBlock(body, 'ensures', theme));
    const relaxedRules = new Set<RuleName>();
    for (const entry of entries) if (entry.relax && relaxOf(entry, owner, component)) relaxedRules.add(entry.relax.rule);
    for (const rule of relaxedRules) set(result, rule, undefined);
    for (const entry of entries) {
      if (!entry.rule || !entry.setting) continue;
      const base = get(defaults, entry.rule);
      if (base && !relaxedRules.has(entry.rule) && weaker(entry.rule, entry.setting.value, base.value)) {
        diagnostics.push(weakening(entry, base, component));
        continue;
      }
      set(result, entry.rule, entry.setting);
    }
    return floor(result);
  };

  const components = new Map<string, GuaranteeSet>();
  const targets = new Map<TargetNode, GuaranteeSet>();
  for (const node of nodes) {
    if (node.type === 'component') components.set(node.name, owned(ensuresOf(node.body), node.name, node.name));
    else if (node.type === 'target') targets.set(node, owned(ensuresOf(node.body), `target "${node.selector}"`));
  }

  // VRN305: a contrast guarantee stricter than the theme's generation target. An imported theme
  // holds nothing by construction: its contrasts are measured at import (VRN304).
  for (const entry of theme.imported ? [] : [...defaultsEntries, ...policy, ...ensuresEntries(nodes, theme)]) {
    if (entry.rule !== 'contrast' || !entry.setting) continue;
    const ratio = (entry.setting.value as ContrastValue).ratio;
    if (ratio > theme.target) diagnostics.push(stricterThanTheme(entry, ratio, theme, themeNode));
  }


  const project: ProjectRules = {};
  for (const entry of projectDeclarations(nodes)) {
    if (entry.decl.keyword !== 'css-budget') continue;
    const matched = matchArgs(entry.decl, entry.context);
    const bytes = parseBytes(String(matched?.values.get('budget')));
    if (bytes !== undefined && (!project.cssBudget || bytes < project.cssBudget.bytes)) {
      project.cssBudget = { bytes, label: label(entry.decl), span: entry.decl.span };
    }
  }

  return { guarantees: { base: floor(defaults), components, targets, project, relaxed }, diagnostics };
}

function ensuresOf(body: Block): Block[] {
  return body.items.flatMap((item) => (item.type === 'ensures' ? [item.body] : []));
}

function ensuresEntries(nodes: readonly TopNode[], theme: Theme): Entry[] {
  return nodes.flatMap((node) => {
    if (node.type !== 'component' && node.type !== 'target') return [];
    const entries = ensuresOf(node.body).flatMap((body) => readBlock(body, 'ensures', theme));
    return node.type === 'component' ? entries.map((entry) => ({ ...entry, component: node.name })) : entries;
  });
}

/** Declarations of `policy` and of `defaults { ensures }`, where project rules (`css-budget`) live. */
function projectDeclarations(nodes: readonly TopNode[]): { decl: Declaration; context: Context }[] {
  const result: { decl: Declaration; context: Context }[] = [];
  for (const node of nodes) {
    if (node.type === 'policy') for (const decl of declarations(node.body)) result.push({ decl, context: 'policy' });
    if (node.type !== 'defaults') continue;
    for (const item of node.body.items) {
      if (item.type === 'ensures') for (const decl of declarations(item.body)) result.push({ decl, context: 'defaults' });
    }
  }
  return result;
}

/** `30kb` → 30 000 bytes (docs/03 §3). */
export function parseBytes(text: string): number | undefined {
  const match = /^([0-9.]+)(b|kb)$/.exec(text);
  if (!match) return undefined;
  return Math.round(Number(match[1]) * (match[2] === 'kb' ? 1000 : 1));
}

function weakening(entry: Entry, base: Setting, component: string | undefined): Diagnostic {
  const rule = entry.rule!;
  const at = entry.decl.span.start;
  const fix: Fix = {
    label: `Add relax ${rule} "<reason>" (explain why) before ${entry.setting!.label}`,
    edits: [{ file: entry.decl.span.file, range: { start: at, end: at }, newText: `relax ${rule} "<reason>"; ` }],
  };
  return diagnostic(
    'VRN210',
    `\`${entry.setting!.label}\` is weaker than the default \`${base.label}\`: weakening a guarantee needs \`relax ${rule} "<reason>"\`.`,
    { span: entry.decl.span, fix: [fix], ...(component ? { component } : {}) },
  );
}

function stricterThanTheme(entry: Entry, ratio: number, theme: Theme, themeNode: ThemeNode | undefined): Diagnostic {
  const level = theme.params.contrast;
  const fix: Fix[] = [];
  if (themeNode && ratio <= LEVEL_RATIO.AAA) {
    const decl = declarations(themeNode.body).find((d) => d.keyword === 'contrast');
    const arg = decl?.args[0];
    if (arg && arg.kind !== 'BLOCK') {
      fix.push({ ...replaceFix('Generate the theme for AAA', arg.span, 'AAA'), result: 'theme contrast AAA' });
    } else {
      const at = themeNode.body.span.start;
      const after = { line: at.line, col: at.col + 1 };
      fix.push({ label: 'Generate the theme for AAA', result: 'theme contrast AAA', edits: [{ file: themeNode.body.span.file, range: { start: after, end: after }, newText: ' contrast AAA;' }] });
    }
  }
  return diagnostic(
    'VRN305',
    `\`${entry.setting!.label}\` is stricter than the theme (\`contrast ${level}\`, ratio ${theme.target}): the theme does not hold it by construction, so the rendered check may fail.`,
    { span: entry.decl.span, fix, ...(entry.component ? { component: entry.component } : {}) },
  );
}
