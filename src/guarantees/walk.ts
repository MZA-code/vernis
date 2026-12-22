/** Every styled element of a program, with its context and owner, in source order. */
import type { Block, ComponentNode, Declaration, NamedBlock, RawBlock, TargetNode, TopNode, SimpleTopNode } from '../parser/ast.js';
import type { Span } from '../schema/diagnostics.js';
import type { Context } from '../schema/keywords.js';
import { OPTIONAL_SURFACES } from '../theme/generate.js';

export interface Owner {
  component?: ComponentNode;
  target?: TargetNode;
  page?: SimpleTopNode;
}

export interface Element {
  owner: Owner;
  context: Context;
  body: Block;
  part?: string;
  variant?: string;
  state?: string;
  /** The whole `state` block, for a state. */
  span?: Span;
}

export function* elements(nodes: readonly TopNode[]): Generator<Element> {
  for (const node of nodes) {
    if (node.type === 'component') yield* componentElements(node);
    else if (node.type === 'target') yield* withStates({ owner: { target: node }, context: 'target', body: node.body });
    else if (node.type === 'page') yield { owner: { page: node }, context: 'page', body: node.body };
  }
}

function* componentElements(node: ComponentNode): Generator<Element> {
  const owner = { component: node };
  yield* withStates({ owner, context: 'component', body: node.body });
  for (const part of named(node.body, 'part')) yield* withStates({ owner, context: 'part', body: part.body, part: part.name });
  for (const variant of named(node.body, 'variant')) {
    yield* withStates({ owner, context: 'variant', body: variant.body, variant: variant.name });
    for (const part of named(variant.body, 'part')) {
      yield* withStates({ owner, context: 'part', body: part.body, part: part.name, variant: variant.name });
    }
  }
}

function* withStates(element: Element): Generator<Element> {
  yield element;
  for (const state of named(element.body, 'state')) yield { ...element, context: 'state', body: state.body, state: state.name, span: state.span };
}

export function declarations(body: Block): Declaration[] {
  return body.items.filter((item): item is Declaration => item.type === 'declaration');
}

export function rawBlocks(body: Block): RawBlock[] {
  return body.items.filter((item): item is RawBlock => item.type === 'raw');
}

export function named(body: Block, type: NamedBlock['type']): NamedBlock[] {
  return body.items.filter((item): item is NamedBlock => item.type === type);
}

/** Name used in messages: `card`, `card.title`, `target ".price"`, `page`. */
export function ownerName(element: Pick<Element, 'owner' | 'part'>): string {
  if (element.owner.component) return element.part ? `${element.owner.component.name}.${element.part}` : element.owner.component.name;
  if (element.owner.target) return `target "${element.owner.target.selector}"`;
  return 'page';
}

/** Component, part and variant fields of a diagnostic. */
export function ownerFields(element: Pick<Element, 'owner' | 'part' | 'variant'>): { component?: string; part?: string; variant?: string } {
  if (!element.owner.component) return {};
  return {
    component: element.owner.component.name,
    ...(element.part ? { part: element.part } : {}),
    ...(element.variant ? { variant: element.variant } : {}),
  };
}

/** Tones and extra accents that the program uses, by `surface danger` or by their variables in raw CSS (D-089, D-090). */
export function usedSurfaces(nodes: readonly TopNode[]): Set<(typeof OPTIONAL_SURFACES)[number]> {
  const all = [...elements(nodes)];
  const values = new Set(all.flatMap(({ body }) => declarations(body).flatMap((d) => (d.keyword === 'surface' && d.args[0] && 'text' in d.args[0] ? [d.args[0].text] : []))));
  const raw = all.flatMap(({ body }) => rawBlocks(body).map((block) => block.css)).join('\n');
  return new Set(OPTIONAL_SURFACES.filter((name) => values.has(name) || raw.includes(`--v-surface-${name}-`)));
}
