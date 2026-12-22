/**
 * CSS produced by each style declaration (docs/02 §6, docs/04 §2.5 and §3.3). Arguments are read
 * through the schema (`matchDeclaration`), never re-parsed here.
 */
import type { Declaration } from '../parser/ast.js';
import { isLiteral, matchDeclaration, type ArgValue } from '../resolve/validate.js';
import type { Context } from '../schema/keywords.js';
import { isTone } from '../schema/scales.js';
import { SURFACE_ROLES } from '../theme/generate.js';
import { lengthToPx } from '../guarantees/values.js';
import type { Prop } from './rules.js';

export interface Emitted {
  props: Prop[];
  /** Extra rules on derived selectors, e.g. ` > *` for `switch`, `:focus-visible` for `interactive`. */
  children: { suffix: string; props: Prop[] }[];
  /** True when the declaration adds a transition (to neutralize under reduced motion). */
  motion: boolean;
}

/**
 * Offset of the focus ring (D-053, D-070): `surface` sets it on its own element, so the ring of an
 * element that paints a surface is drawn inside it. The default is set on every `interactive` element.
 */
export const RING_OFFSET = '--v-ring-offset';
export const RING_OUTSIDE = '2px';
export const RING_INSIDE = '-4px';

/** Shadow level of each surface (docs/04 §2.5). */
export function surfaceLevel(surface: string): number {
  return surface === 'raised' ? 1 : 0;
}

const ALIGN: Record<string, string> = { start: 'flex-start', center: 'center', end: 'flex-end', stretch: 'stretch' };
const JUSTIFY: Record<string, string> = { start: 'flex-start', center: 'center', end: 'flex-end', between: 'space-between' };
const BORDER_SIDE = { top: 'border-block-start', bottom: 'border-block-end', start: 'border-inline-start', end: 'border-inline-end' } as const;
const TIGHT_SIZES = new Set(['xl', '2xl', '3xl', '4xl']);
const TRANSITION = ['background-color', 'color', 'box-shadow', 'transform'].map((p) => `${p} var(--v-duration) var(--v-ease)`).join(', ');

const space = (v: ArgValue): string => (isLiteral(v) ? v.literal : v === '0' ? '0' : `var(--v-space-${String(v)})`);
const size = (v: ArgValue): string => (isLiteral(v) ? v.literal : `var(--v-text-${String(v)})`);
const radius = (v: ArgValue): string => (isLiteral(v) ? v.literal : v === 'none' ? '0' : `var(--v-radius-${String(v)})`);
const role = (v: ArgValue): string => (isLiteral(v) ? v.literal : `var(--v-${String(v)})`);
const ratio = (v: ArgValue): string => String(v).replace('/', ' / ');

/**
 * Emits one declaration. `level` is the shadow level of the element before this declaration,
 * used by `lift`. Returns undefined for a declaration that does not match its schema (already
 * reported by the validator). `tracking`: the theme tightens the letters of the title sizes (D-092).
 */
export function emit(decl: Declaration, context: Context, level: number, tracking = false): Emitted | undefined {
  const m = matchDeclaration(decl, context);
  if (!m) return undefined;
  const props: Prop[] = [];
  const children: Emitted['children'] = [];
  let motion = false;
  const add = (property: string, value: string) => props.push([property, value]);
  const gap = () => {
    if (m.has('gap')) add('gap', space(m.get('gap')));
  };

  switch (decl.keyword) {
    case 'stack':
      add('display', 'flex');
      add('flex-direction', 'column');
      gap();
      if (m.has('align')) add('align-items', ALIGN[String(m.get('align'))]!);
      break;
    case 'row':
      add('display', 'flex');
      add('flex-direction', 'row');
      if (m.has('wrap')) add('flex-wrap', 'wrap');
      gap();
      if (m.has('align')) add('align-items', ALIGN[String(m.get('align'))]!);
      if (m.has('justify')) add('justify-content', JUSTIFY[String(m.get('justify'))]!);
      break;
    case 'grid':
      add('display', 'grid');
      add('grid-template-columns', `repeat(auto-fit, minmax(min(${String(m.get('min') ?? '16rem')}, 100%), 1fr))`);
      gap();
      break;
    case 'switch':
      add('display', 'flex');
      add('flex-wrap', 'wrap');
      gap();
      children.push({ suffix: ' > *', props: [['flex-grow', '1'], ['flex-basis', `calc((${String(m.get('at'))} - 100%) * 999)`]] });
      break;
    case 'center':
      add('margin-inline', 'auto');
      if (m.has('max')) add('max-inline-size', String(m.get('max')));
      if (m.has('pad')) add('padding-inline', space(m.get('pad')));
      break;
    case 'pad':
      if (m.has('all')) add('padding', space(m.get('all')));
      if (m.has('x')) add('padding-inline', space(m.get('x')));
      if (m.has('y')) add('padding-block', space(m.get('y')));
      break;
    case 'surface':
      props.push(...surfaceProps(String(m.get('surface'))));
      break;
    case 'radius':
      add('border-radius', radius(m.get('radius')));
      break;
    case 'border': {
      const border = String(m.get('border'));
      const side = m.get('side') as keyof typeof BORDER_SIDE | undefined;
      add(side ? BORDER_SIDE[side] : 'border', border === 'none' ? 'none' : `1px solid var(--v-${isTone(border) ? border : `border-${border}`})`);
      break;
    }
    case 'width': {
      const width = String(m.get('width'));
      add('inline-size', width === 'fill' ? '100%' : width === 'fit' ? 'fit-content' : width);
      break;
    }
    case 'min':
      add('min-inline-size', String(m.get('min')));
      break;
    case 'max':
      add('max-inline-size', String(m.get('max')));
      break;
    case 'ratio':
      add('aspect-ratio', ratio(m.get('ratio')));
      break;
    case 'text': {
      if (m.has('size')) {
        const value = m.get('size');
        add('font-size', size(value));
        const tight = !isLiteral(value) && TIGHT_SIZES.has(String(value));
        add('line-height', tight ? 'var(--v-leading-tight)' : 'var(--v-leading-normal)');
        // Letter spacing is inherited as a length: a small text inside a title has to reset it.
        if (tracking && (tight || context !== 'page')) add('letter-spacing', tight ? 'var(--v-tracking-tight)' : 'normal');
      }
      if (m.has('weight')) add('font-weight', `var(--v-weight-${String(m.get('weight'))})`);
      if (m.has('role')) add('color', role(m.get('role')));
      if (m.has('font')) add('font-family', `var(--v-font-${String(m.get('font'))})`);
      if (m.has('align')) add('text-align', String(m.get('align')));
      if (m.has('wrap')) add('overflow-wrap', 'anywhere');
      break;
    }
    case 'wrap':
      add('overflow-wrap', 'anywhere');
      break;
    case 'scroll':
      add('overflow-x', 'auto');
      break;
    case 'bullets':
      add('list-style', 'none');
      add('padding-inline-start', '0');
      break;
    case 'measure':
      add('max-inline-size', m.has('measure') ? String(m.get('measure')) : 'var(--v-measure)');
      break;
    case 'truncate': {
      const lines = m.get('lines');
      if (lines === undefined || lines === 1) {
        add('overflow', 'hidden');
        add('text-overflow', 'ellipsis');
        add('white-space', 'nowrap');
      } else {
        add('display', '-webkit-box');
        add('-webkit-line-clamp', String(lines));
        add('-webkit-box-orient', 'vertical');
        add('overflow', 'hidden');
      }
      break;
    }
    case 'interactive':
      add('cursor', 'pointer');
      add('transition', TRANSITION);
      // Outside the element by default, inside it when the element paints its own surface: the
      // ring then sits on that surface, whose `accent` role it uses (docs/04 §2.1, D-053).
      children.push({ suffix: ':focus-visible', props: [['outline', '2px solid var(--v-accent)'], ['outline-offset', `var(${RING_OFFSET})`]] });
      motion = true;
      break;
    case 'lift':
      add('box-shadow', `var(--v-shadow-${Math.min(3, level + 1)})`);
      break;
    default:
      return undefined;
  }
  return { props, children, motion };
}

/**
 * Minimum size of an `interactive` element: the `tap` threshold `min`, on each axis where the content
 * stays centered in the larger box (D-082). Elsewhere it would stick to an edge, which `check` does
 * not see: the size is then left to `pad`, and measured. `decls` are those of the element, base first
 * for a variant.
 */
export function minimumTarget(decls: readonly Declaration[], context: Context, min: number): Pick<Emitted, 'props' | 'children'> & { sized: boolean } {
  const last = (...keywords: string[]) => decls.filter((d) => keywords.includes(d.keyword)).at(-1);
  const value = (decl: Declaration | undefined, slot: string) => (decl ? matchDeclaration(decl, context)?.get(slot) : undefined);
  const props: Prop[] = [];
  // A growing side would change a fixed shape.
  if (last('ratio')) return { props, children: [], sized: false };
  const layout = last('row', 'stack', 'grid', 'switch');
  const centered = (slot: string) => value(layout, slot) === 'center';
  const [block, inline] = !layout
    ? [true, value(last('text'), 'align') === 'center']
    : layout.keyword === 'row'
      ? [centered('align'), centered('justify')]
      : [false, layout.keyword === 'stack' && centered('align')];
  if (block) props.push(['min-block-size', `${min}px`]);
  const declared = lengthToPx(String(value(last('min'), 'min')));
  // `min 0` lets a flex item shrink, not its target; a length that is not absolute is kept.
  if (inline && (!last('min') || (declared !== undefined && declared < min))) props.push(['min-inline-size', `${min}px`]);
  const sized = props.length > 0;
  // With a layout, the element has children: it cannot be a checkbox.
  if (layout) return { props, children: [], sized };
  // Buttons and fields center their text themselves. A textarea starts at the top: not touched.
  return { props: [], children: [{ suffix: NOT_A_BOX, props }, { suffix: ':where(:not(textarea))', props: [['align-content', 'center']] }], sized };
}

/** A checkbox or a radio button keeps its size: a taller box would leave its text (D-084). Its label is the target. */
export const NOT_A_BOX = ':where(:not([type="checkbox"], [type="radio"]))';

/** `surface S`: background, text color, local roles and shadow (docs/04 §2.5). */
export function surfaceProps(surface: string): Prop[] {
  // `none` gives back the parent's roles: a variant or state may cancel the surface of its base
  // element, whose role variables are set on the same element and would not be inherited (D-046).
  if (surface === 'none') {
    return [
      ['background', 'transparent'],
      ['color', 'inherit'],
      ['box-shadow', 'none'],
      ...SURFACE_ROLES.map((r) => [`--v-${r}`, 'inherit'] as const),
      [RING_OFFSET, RING_OUTSIDE],
    ];
  }
  const props: Prop[] = [
    ['background', `var(--v-surface-${surface}-bg)`],
    ['color', `var(--v-surface-${surface}-fg)`],
    ['box-shadow', surfaceLevel(surface) > 0 ? `var(--v-shadow-${surfaceLevel(surface)})` : 'none'],
  ];
  for (const r of SURFACE_ROLES) props.push([`--v-${r}`, `var(--v-surface-${surface}-${r})`]);
  props.push([RING_OFFSET, RING_INSIDE]);
  return props;
}
