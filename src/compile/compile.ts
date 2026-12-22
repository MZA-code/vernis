/**
 * Program → CSS and source map (docs/04 §3). Output order follows the source (after `use`
 * expansion); nothing depends on time, randomness or file system order.
 */
import { Features, transform } from 'lightningcss';
import type { Config } from '../config.js';
import type { Block, ComponentNode, Declaration, Item, NamedBlock, RawBlock, SimpleTopNode, TargetNode, TopNode } from '../parser/ast.js';
import { diagnostic, type Diagnostic, type Pos } from '../schema/diagnostics.js';
import type { Context } from '../schema/keywords.js';
import type { Theme } from '../theme/generate.js';
import { emit, minimumTarget, RING_OFFSET, RING_OUTSIDE, surfaceLevel } from './emit.js';
import { countRawLines, print, withSuffix, type AtBlock, type Node, type Prop, type RawRule, type Rule } from './rules.js';
import { reset, themeLayer } from './theme-css.js';
import { usedSurfaces } from '../guarantees/walk.js';

export interface SourceRef {
  file: string;
  line: number;
  col: number;
}

export interface SourceMap {
  version: 1;
  prefix: string;
  classes: Record<string, SourceRef & { component: string; part?: string; variant?: string }>;
  targets: (SourceRef & { selector: string })[];
  raw: (SourceRef & { component?: string; target?: string; lines: number })[];
}

export interface CompileResult {
  css: string;
  /** Minified CSS, whatever the output format (for `css-budget`). */
  minified: string;
  map: SourceMap;
  /** Printed size of each component's rules, in bytes. */
  componentBytes: Record<string, number>;
  diagnostics: Diagnostic[];
}

export interface CompileOptions {
  minify?: boolean;
  /** File name used in Lightning CSS messages. */
  filename?: string;
  /** `tap` threshold of a component in px, given to its `interactive` elements (D-082). */
  tap?: (component: string) => number | undefined;
}

/** Browser targets of the output (D-030): no fallback is needed for oklch, color-mix and @layer. */
export const TARGETS = { chrome: 111 << 16, firefox: 113 << 16, safari: (16 << 16) | (4 << 8) };

/**
 * Lightning CSS settings (D-044). `light-dark()` is not used: without this exclusion, Lightning CSS
 * adds `--lightningcss-light` / `--lightningcss-dark` variables next to `color-scheme`.
 */
function lightning(code: string, filename: string, minify: boolean): string {
  const result = transform({ filename, code: Buffer.from(code), minify, targets: TARGETS, exclude: Features.LightDark });
  return result.code.toString().replace(/\r\n/g, '\n').trimEnd();
}

const STATE_SELECTORS: Record<string, string[]> = {
  hover: [':hover'],
  focus: [':focus-visible'],
  active: [':active'],
  disabled: [':disabled', '[aria-disabled="true"]'],
  // The current page of a navigation is `aria-current="page"`: `aria-selected` is for tabs and options (D-079).
  selected: ['[aria-selected="true"]', '[aria-current]:not([aria-current="false"])'],
  expanded: ['[aria-expanded="true"]', '[open]'],
};

const ref = (pos: { file: string; start: Pos }): SourceRef => ({ file: pos.file, line: pos.start.line, col: pos.start.col });

/** Compiles a validated program in creation mode. */
export function compile(nodes: readonly TopNode[], theme: Theme, config: Config, options: CompileOptions = {}): CompileResult {
  const c = new Compiler(config, options.tap ?? (() => undefined), theme.tokens.tracking !== undefined);
  for (const node of nodes) {
    if (node.type === 'component') c.component(node);
    else if (node.type === 'target') c.target(node);
    else if (node.type === 'page') c.page(node);
  }
  const layers: Node[] = [];
  if (config.mode === 'create') layers.push({ prelude: '@layer vernis.reset', body: [...reset(config.prefix), ...c.pageRules] });
  layers.push({ prelude: '@layer vernis.theme', body: themeLayer(theme, config.mode, usedSurfaces(nodes)) });
  layers.push({ prelude: '@layer vernis.components', body: [...ringOffset([...c.motionSelectors, ...c.targetMotionSelectors]), ...c.componentRules, ...reducedMotion(c.motionSelectors)] });
  layers.push({ prelude: '@layer vernis.raw', body: c.rawRules });

  const order = config.mode === 'create' ? 'vernis.reset, vernis.theme, vernis.components, vernis.raw' : 'vernis.theme, vernis.components, vernis.raw';
  const statement = `@layer ${order};`;
  const source = [
    print(layers),
    // `target` rules are unlayered so that they can win over the site's own CSS (D-026).
    print([...c.targetRules, ...reducedMotion(c.targetMotionSelectors)]),
  ]
    .filter((part) => part.length > 0)
    .join('\n\n');

  const diagnostics = [...c.diagnostics];
  // The readable output is printed by Vernis, in the forms of docs/04 §3: Lightning CSS would merge
  // neighbouring rules and rewrite values (D-044). It parses the whole output anyway, and minifies it
  // on request; the layer statement is added afterwards, as Lightning CSS would move it.
  let css = `${statement}\n\n${source}\n`;
  let minified = css;
  try {
    minified = `${statement.replace(/, /g, ',')}${lightning(source, options.filename ?? 'vernis.css', true)}\n`;
    if (options.minify) css = minified;
  } catch (error) {
    // Raw blocks are validated one by one beforehand, so this is a bug in the generator.
    diagnostics.push(diagnostic('VRN903', `Internal error: generated CSS is invalid (${(error as Error).message}).`));
  }
  return { css, minified, map: c.map, componentBytes: c.componentBytes, diagnostics };
}

/**
 * Default offset of the focus ring, on each `interactive` element itself, so that it never inherits
 * the one a surface sets on a parent. `:where()` has no specificity: the surface of the element wins,
 * whatever block declares it. Works without `@property`, absent from Firefox 113 to 127 (A-015, D-070).
 */
function ringOffset(selectors: readonly string[]): Rule[] {
  return selectors.length === 0 ? [] : [{ selector: `:where(${selectors.join(', ')})`, props: [[RING_OFFSET, RING_OUTSIDE]] }];
}

function reducedMotion(selectors: readonly string[]): AtBlock[] {
  if (selectors.length === 0) return [];
  return [{ prelude: '@media (prefers-reduced-motion: reduce)', body: [{ selector: selectors.join(', '), props: [['transition', 'none']] }] }];
}

interface Owner {
  component?: string;
  target?: string;
  /** `tap` threshold of the component, in px. */
  tap?: number;
}

class Compiler {
  readonly componentRules: Rule[] = [];
  readonly rawRules: RawRule[] = [];
  readonly targetRules: (Rule | RawRule)[] = [];
  readonly pageRules: Rule[] = [];
  readonly motionSelectors: string[] = [];
  readonly targetMotionSelectors: string[] = [];
  readonly diagnostics: Diagnostic[] = [];
  readonly componentBytes: Record<string, number> = {};
  readonly map: SourceMap;

  constructor(
    private readonly config: Config,
    private readonly tap: (component: string) => number | undefined,
    private readonly tracking: boolean,
  ) {
    this.map = { version: 1, prefix: config.prefix, classes: {}, targets: [], raw: [] };
  }

  component(node: ComponentNode): void {
    const cls = `${this.config.prefix}${node.name}`;
    const root = `.${cls}`;
    const tap = this.tap(node.name);
    const owner: Owner = { component: node.name, ...(tap === undefined ? {} : { tap }) };
    const rawStart = this.rawRules.length;
    this.map.classes[cls] = { ...ref(node.span), component: node.name };

    const base: (Rule | RawRule)[] = [];
    const variants: (Rule | RawRule)[] = [];
    const states: (Rule | RawRule)[] = [];
    const out = { rules: this.componentRules, motion: this.motionSelectors };

    const rootLevel = levelOf(node.body, 0);
    this.element(node.body, 'component', root, 0, owner, base, states);

    const partLevels = new Map<string, number>();
    const partBodies = new Map<string, Block>();
    for (const part of named(node.body, 'part')) {
      const cls2 = `${cls}__${part.name}`;
      this.map.classes[cls2] = { ...ref(part.span), component: node.name, part: part.name };
      partLevels.set(part.name, levelOf(part.body, 0));
      partBodies.set(part.name, part.body);
      this.element(part.body, 'part', `.${cls2}`, 0, owner, base, states);
    }
    for (const variant of named(node.body, 'variant')) {
      const variantSelector = `.${cls}--${variant.name}`;
      this.map.classes[`${cls}--${variant.name}`] = { ...ref(variant.span), component: node.name, variant: variant.name };
      this.element(variant.body, 'variant', variantSelector, rootLevel, owner, variants, states, node.body);
      for (const part of named(variant.body, 'part')) {
        const level = partLevels.get(part.name) ?? 0;
        this.element(part.body, 'part', `${variantSelector} .${cls}__${part.name}`, level, owner, variants, states, partBodies.get(part.name));
      }
    }
    for (const rule of [...base, ...variants, ...states]) {
      if ('verbatim' in rule) this.rawRules.push(rule);
      else out.rules.push(rule);
    }
    this.componentBytes[node.name] = Buffer.byteLength(print([...[...base, ...variants, ...states].filter((rule) => !('verbatim' in rule)), ...this.rawRules.slice(rawStart)]));
  }

  target(node: TargetNode): void {
    const owner: Owner = { target: node.selector };
    this.map.targets.push({ selector: node.selector, ...ref(node.span) });
    const rules: (Rule | RawRule)[] = [];
    const states: (Rule | RawRule)[] = [];
    const before = this.motionSelectors.length;
    this.element(node.body, 'target', node.selector, 0, owner, rules, states, undefined, true);
    // Motion selectors collected for a target go to the unlayered block.
    this.targetMotionSelectors.push(...this.motionSelectors.splice(before));
    this.targetRules.push(...rules, ...states);
  }

  page(node: SimpleTopNode): void {
    if (this.config.mode !== 'create') {
      const keyword = { file: node.span.file, start: node.span.start, end: { line: node.span.start.line, col: node.span.start.col + 'page'.length } };
      this.diagnostics.push(
        diagnostic('VRN212', 'The `page` block is ignored in integrate mode: the site keeps its own base styles (body background, text and font).', {
          span: keyword,
          fix: [{ label: 'Remove the page block', edits: [{ file: node.span.file, range: { start: node.span.start, end: node.span.end }, newText: '' }] }],
        }),
      );
      return;
    }
    const rule: Rule = { selector: 'body', props: [['font-family', 'var(--v-font-body)']] };
    for (const decl of declarations(node.body)) {
      const emitted = emit(decl, 'page', 0, this.tracking);
      if (emitted) rule.props.push(...emitted.props);
    }
    this.pageRules.push(rule);
  }

  /**
   * Compiles the declarations, raw blocks and states of one element (component root, part,
   * variant, target). Rules go to `rules`, state rules to `states`. `inherited` is the shadow
   * level of the element before its own declarations (that of the base element for a variant), and
   * `base` the block of that base element.
   */
  private element(
    body: Block,
    context: Context,
    selector: string,
    inherited: number,
    owner: Owner,
    rules: (Rule | RawRule)[],
    states: (Rule | RawRule)[],
    base?: Block,
    unlayeredRaw = false,
  ): void {
    const main: Rule = { selector, props: [] };
    rules.push(main);
    const childRules = this.declarations(body, context, selector, inherited, main.props);
    // The elements of a `target` belong to the site: only a component gets the size (D-082).
    if (owner.tap !== undefined && declarations(body).some((d) => d.keyword === 'interactive')) {
      const minimum = minimumTarget([...(base ? declarations(base) : []), ...declarations(body)], context, owner.tap);
      // Without the reset, the padding would be added to the minimum.
      if (this.config.mode !== 'create' && minimum.sized) main.props.push(['box-sizing', 'border-box']);
      main.props.push(...minimum.props);
      for (const child of minimum.children) childRules.push({ selector: withSuffix(selector, child.suffix), props: child.props });
    }
    const level = levelOf(body, inherited);
    rules.push(...childRules);
    for (const raw of rawBlocks(body)) {
      this.raw(raw, selector, owner, unlayeredRaw ? rules : undefined);
    }
    for (const state of named(body, 'state')) {
      const stateSelector = STATE_SELECTORS[state.name]!.map((suffix) => withSuffix(selector, suffix)).join(', ');
      const rule: Rule = { selector: stateSelector, props: [] };
      states.push(rule);
      states.push(...this.declarations(state.body, 'state', stateSelector, level, rule.props));
      // Kept with the states, which come last: they win over the raw blocks of the element (D-083).
      for (const raw of rawBlocks(state.body)) this.raw(raw, stateSelector, owner, states);
    }
  }

  /** Emits the declarations of a block into `props`; returns the derived child rules. */
  private declarations(body: Block, context: Context, selector: string, level: number, props: Prop[]): Rule[] {
    const children: Rule[] = [];
    let current = level;
    // A role given by `text` wins over the text color of `surface`, whatever their order (D-046).
    const textColor = declarations(body).some((d) => d.keyword === 'text' && emit(d, context, level)?.props.some(([p]) => p === 'color'));
    // In the same way, `pad` wins over the indent that `bullets none` removes.
    const padded = declarations(body).some((d) => d.keyword === 'pad' && emit(d, context, level)?.props.some(([p]) => p !== 'padding-block'));
    for (const decl of declarations(body)) {
      const emitted = emit(decl, context, current, this.tracking);
      if (!emitted) continue;
      const overridden = decl.keyword === 'surface' && textColor ? 'color' : decl.keyword === 'bullets' && padded ? 'padding-inline-start' : undefined;
      props.push(...emitted.props.filter(([p]) => p !== overridden));
      for (const child of emitted.children) children.push({ selector: withSuffix(selector, child.suffix), props: child.props });
      if (emitted.motion) this.motionSelectors.push(selector);
      if (decl.keyword === 'surface') current = surfaceLevelOf(decl, current);
    }
    return children;
  }

  private raw(raw: RawBlock, selector: string, owner: Owner, unlayered?: (Rule | RawRule)[]): void {
    const lowered = lowerRaw(raw, selector);
    if ('error' in lowered) {
      this.diagnostics.push(lowered.error);
      return;
    }
    const lines = countRawLines(raw.css);
    this.map.raw.push({ ...(owner.component ? { component: owner.component } : { target: owner.target! }), ...ref(raw.span), lines });
    const rule: RawRule = { verbatim: lowered.css };
    if (unlayered) unlayered.push(rule);
    else this.rawRules.push(rule);
  }
}

function rawBlocks(body: Block): RawBlock[] {
  return body.items.filter((item): item is RawBlock => item.type === 'raw');
}

function declarations(body: Block): Declaration[] {
  return body.items.filter((item): item is Declaration => item.type === 'declaration');
}

function named(body: Block, type: NamedBlock['type']): NamedBlock[] {
  return body.items.filter((item: Item): item is NamedBlock => item.type === type);
}

function surfaceLevelOf(decl: Declaration, fallback: number): number {
  const arg = decl.args[0];
  return arg && arg.kind !== 'BLOCK' ? surfaceLevel(arg.text) : fallback;
}

/** Shadow level of an element: that of its last `surface` declaration, else `inherited`. */
function levelOf(body: Block, inherited: number): number {
  let level = inherited;
  for (const decl of declarations(body)) if (decl.keyword === 'surface') level = surfaceLevelOf(decl, level);
  return level;
}

/**
 * Checks one raw block with Lightning CSS and lowers it to the targets (nesting, for example). Errors
 * are reported at their `.vrn` position (VRN107).
 */
function lowerRaw(raw: RawBlock, selector: string): { css: string } | { error: Diagnostic } {
  const prefix = `${selector}{`;
  try {
    return { css: lightning(`${prefix}${raw.css}}`, raw.span.file, false) };
  } catch (error) {
    const e = error as { message?: string; loc?: { line: number; column: number } };
    // Lightning CSS lines are 1-based and columns 0-based, in the wrapped code `selector{…}`.
    const loc = e.loc ?? { line: 1, column: prefix.length };
    const line = raw.cssStart.line + loc.line - 1;
    const col = loc.line === 1 ? raw.cssStart.col + loc.column - prefix.length : loc.column + 1;
    const pos = { line, col: Math.max(1, col) };
    const message = `Invalid CSS in raw block: ${rawErrorMessage(e.message, raw.css, loc.line - 1, loc.line === 1 ? loc.column - prefix.length : loc.column)}`;
    return { error: diagnostic('VRN107', message, { span: { file: raw.span.file, start: pos, end: pos } }) };
  }
}

/** Lightning CSS messages name Rust tokens (`Ident("red")`): quote the source text instead. */
function rawErrorMessage(message: string | undefined, css: string, line: number, col: number): string {
  if (!message?.startsWith('Unexpected token')) return `${message ?? 'syntax error'}.`;
  const text = (css.split(/\r\n?|\n/)[line] ?? '').slice(Math.max(0, col)).match(/^[^\s;{}]+|^[;{}]/)?.[0];
  const found = text ? `unexpected "${text}"` : 'unexpected token';
  return `${found}. Write declarations as \`property: value;\` and close every block.`;
}
