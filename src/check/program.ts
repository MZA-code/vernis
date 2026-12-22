/** What the render checks know of the compiled program: owners, guarantees, sources (docs/04 §4, point 5). */
import type { ContrastValue, GuaranteeSet } from '../guarantees/values.js';
import { rawDeclarations } from '../guarantees/raw.js';
import { declarations, elements, ownerName, rawBlocks, type Element } from '../guarantees/walk.js';
import { matchArgs } from '../resolve/validate.js';
import type { TopNode } from '../parser/ast.js';
import type { ElementSource } from './fixes.js';
import type { ProbeOwner, ProbeParams } from './probe.js';
import type { CheckInput, ForcedState, StateSource } from './types.js';

export interface ResolvedOwner {
  set: GuaranteeSet;
  key: string;
  fields: { component?: string; part?: string; variant?: string };
  source?: { file: string; line: number; col: number };
  element?: ElementSource;
  /** The variant worn by the element, when its class is that of the component. */
  variantElement?: ElementSource;
  /** For a part: its component, then the variant on it, whose raw blocks its colors may come from (R-010). */
  ancestors?: { name: string; element: ElementSource }[];
  name: string;
}

export class Program {
  readonly known: string[];
  readonly params: ProbeParams;
  /** The `state` blocks that change colors, whose contrast is measured too (docs/03 §3.3). */
  readonly states: StateSource[] = [];
  /** Ranges of every `fits` in force. */
  readonly fitsRanges: { min: number; max: number }[];
  private readonly sources = new Map<string, ElementSource>();
  private readonly targetNodes: TopNode[];

  constructor(readonly input: CheckInput) {
    const interactive: string[] = [];
    const compiled = input.compiled;
    this.known = compiled ? Object.keys(compiled.map.classes) : [];
    this.targetNodes = compiled ? compiled.nodes.filter((node) => node.type === 'target') : [];
    if (compiled) {
      const prefix = input.config.prefix;
      for (const element of elements(compiled.nodes)) {
        const component = element.owner.component;
        if (!component || element.context === 'state') continue;
        let cls: string | undefined;
        if (element.context === 'component') cls = `${prefix}${component.name}`;
        else if (element.context === 'part' && !element.variant) cls = `${prefix}${component.name}__${element.part}`;
        else if (element.context === 'variant') cls = `${prefix}${component.name}--${element.variant}`;
        if (!cls) continue;
        this.sources.set(cls, { body: element.body, context: element.context });
        if (declarations(element.body).some((d) => d.keyword === 'interactive')) interactive.push(cls);
      }
    }
    if (compiled) this.states.push(...colorStates(compiled.nodes, input.config.prefix));
    const declaring = (keyword: string): string[] =>
      compiled ? [...elements(compiled.nodes)].filter((e) => e.context !== 'state' && e.context !== 'page' && declarations(e.body).some((d) => d.keyword === keyword)).map((e) => selectorOf(e, input.config.prefix)) : [];
    this.fitsRanges = this.allSets().flatMap((set) => (set.fits ? [set.fits.value] : []));
    const textMax = Math.max(0, ...this.allSets().map((set) => set.text?.value ?? 0));
    this.params = {
      known: this.known,
      targets: compiled ? compiled.map.targets.map((t) => t.selector) : [],
      interactive,
      scrollers: declaring('scroll'),
      distinct: declaring('interactive'),
      ignore: (input.ignore ?? []).map((i) => i.selector),
      audit: !compiled,
      prefix: input.config.prefix,
      wholePage: !compiled || input.config.mode === 'create',
      textMax,
    };
  }

  private allSets(): GuaranteeSet[] {
    const compiled = this.input.compiled;
    if (!compiled) return [this.input.auditSet ?? {}];
    return [compiled.guarantees.base, ...compiled.guarantees.components.values(), ...compiled.guarantees.targets.values()];
  }

  needsAAA(): boolean {
    return this.allSets().some((set) => set.contrast && (set.contrast.value as ContrastValue).level === 'AAA');
  }

  /** Guarantees, source and diagnostic fields of an element's owner. */
  resolve(owner: ProbeOwner | undefined): ResolvedOwner {
    const compiled = this.input.compiled;
    if (!compiled) return { set: this.input.auditSet ?? {}, key: '', fields: {}, name: 'this element' };
    if (owner?.cls) {
      const entry = compiled.map.classes[owner.cls]!;
      const set = compiled.guarantees.components.get(entry.component) ?? compiled.guarantees.base;
      const variant = owner.variant ?? entry.variant;
      const fields = { component: entry.component, ...(entry.part ? { part: entry.part } : {}), ...(variant ? { variant } : {}) };
      const element = this.sources.get(owner.cls);
      const name = entry.part ? `${entry.component}.${entry.part}` : entry.component;
      const variantElement = !entry.part && !entry.variant && variant ? this.sources.get(`${owner.cls}--${variant}`) : undefined;
      const ancestors: { name: string; element: ElementSource }[] = [];
      if (entry.part) {
        for (const [cls, other] of Object.entries(compiled.map.classes)) {
          if (other.component !== entry.component || other.part || (other.variant && other.variant !== variant)) continue;
          const source = this.sources.get(cls);
          if (source) ancestors.push({ name: other.variant ? `${entry.component} (variant ${other.variant})` : entry.component, element: source });
        }
      }
      return { set, key: `class:${owner.cls}`, fields, source: { file: entry.file, line: entry.line, col: entry.col }, ...(element ? { element } : {}), ...(variantElement ? { variantElement } : {}), ...(ancestors.length > 0 ? { ancestors } : {}), name };
    }
    if (owner?.target !== undefined) {
      const target = compiled.map.targets[owner.target]!;
      const node = this.targetNodes[owner.target];
      const set = (node && node.type === 'target' ? compiled.guarantees.targets.get(node) : undefined) ?? compiled.guarantees.base;
      const element = node && node.type === 'target' ? { body: node.body, context: 'target' as const } : undefined;
      return { set, key: `target:${owner.target}`, fields: {}, source: { file: target.file, line: target.line, col: target.col }, ...(element ? { element } : {}), name: `target "${target.selector}"` };
    }
    return { set: compiled.guarantees.base, key: '', fields: {}, name: 'page' };
  }
}

/** CSS selector of an element of the program, as compiled (without its state). */
function selectorOf(element: Element, prefix: string): string {
  const { component, target } = element.owner;
  if (!component) return target!.selector;
  const root = `.${prefix}${component.name}`;
  const variant = element.variant ? `${root}--${element.variant}` : undefined;
  return element.part ? `${variant ? `${variant} ` : ''}${root}__${element.part}` : (variant ?? root);
}

/** Raw properties of a state that may change the contrast of its text. */
const PAINTS = /^(--|color$|background|opacity$|filter$|mix-blend-mode$|all$|-webkit-text-fill-color$)/;

const FORCED: readonly ForcedState[] = ['hover', 'focus', 'active'];

/** The `hover`, `focus` and `active` blocks that set a surface or a text color, in source order. */
function colorStates(nodes: readonly TopNode[], prefix: string): StateSource[] {
  const result: StateSource[] = [];
  for (const element of elements(nodes)) {
    const state = FORCED.find((s) => s === element.state);
    if (!state || element.context !== 'state') continue;
    const colored = declarations(element.body).some((d) => d.keyword === 'surface' || (d.keyword === 'text' && matchArgs(d, 'state')?.values.has('role')));
    // A raw block may set any color, directly or through a variable: measured too (D-083).
    if (!colored && !rawBlocks(element.body).some((raw) => rawDeclarations(raw).some((d) => PAINTS.test(d.property)))) continue;
    const { component, target } = element.owner;
    result.push({
      state,
      selector: selectorOf(element, prefix),
      body: element.body,
      span: element.span!,
      name: ownerName(element),
      ...(component ? { component: component.name } : { target: target!.selector }),
      ...(element.part ? { part: element.part } : {}),
      ...(element.variant ? { variant: element.variant } : {}),
    });
  }
  return result;
}
