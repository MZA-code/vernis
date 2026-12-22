/** `@layer vernis.theme` in creation mode (docs/04 §2.4 and §3.1). */
import { css } from '../theme/color.js';
import { OPTIONAL_SURFACES, SURFACES, SURFACE_ROLES, type SchemeColors, type SurfaceName, type Theme } from '../theme/generate.js';
import type { Node, Prop, Rule } from './rules.js';

/** Scale tokens: identical in both schemes. */
function tokenProps(theme: Theme): Prop[] {
  const t = theme.tokens;
  const props: Prop[] = [];
  for (const [step, value] of Object.entries(t.space)) if (step !== '0') props.push([`--v-space-${step}`, value]);
  for (const [step, value] of Object.entries(t.text)) props.push([`--v-text-${step}`, value]);
  props.push(['--v-leading-normal', t.leading.normal], ['--v-leading-tight', t.leading.tight]);
  if (t.tracking) props.push(['--v-tracking-tight', t.tracking.tight]);
  for (const [name, value] of Object.entries(t.weight)) props.push([`--v-weight-${name}`, value]);
  for (const [name, value] of Object.entries(t.font)) props.push([`--v-font-${name}`, value]);
  for (const [name, value] of Object.entries(t.radius)) props.push([`--v-radius-${name}`, value]);
  props.push(['--v-duration', t.duration], ['--v-ease', t.ease], ['--v-measure', t.measure]);
  return props;
}

const optional: ReadonlySet<SurfaceName> = new Set(OPTIONAL_SURFACES);

/** Colors and shadows: they change with the scheme. Tones and extra accents are emitted only when used (D-089). */
function colorProps(colors: SchemeColors, used: ReadonlySet<SurfaceName>): Prop[] {
  const props: Prop[] = [];
  colors.gray.forEach((gray, i) => props.push([`--v-gray-${i + 1}`, css(gray)]));
  for (const surface of SURFACES) {
    if (optional.has(surface) && !used.has(surface)) continue;
    for (const role of SURFACE_ROLES) props.push([`--v-surface-${surface}-${role}`, css(colors.surfaces[surface][role])]);
  }
  for (const level of [1, 2, 3] as const) props.push([`--v-shadow-${level}`, colors.shadows[level]]);
  return props;
}

/** Current roles at the root: those of the `base` surface. */
function rootRoles(): Prop[] {
  return SURFACE_ROLES.map((role) => [`--v-${role}`, `var(--v-surface-base-${role})`] as const);
}

/**
 * Integrate mode (docs/04 §3.2): only `--v-*` variables on `:root`, no `color-scheme` and a single
 * set of values (light): those of the imported theme, or the light values of a generated one.
 */
export function themeLayer(theme: Theme, mode: 'create' | 'integrate' = 'create', used: ReadonlySet<SurfaceName> = new Set()): Node[] {
  if (theme.imported) return [{ selector: ':root', props: [...theme.imported.props] }];
  if (mode === 'integrate') return [{ selector: ':root', props: [...tokenProps(theme), ...colorProps(theme.light, used), ...rootRoles()] }];
  const scheme = theme.params.scheme;
  const root: Rule = { selector: ':root', props: [] };
  if (scheme === 'auto') {
    root.props.push(['color-scheme', 'light dark'], ...tokenProps(theme), ...colorProps(theme.light, used), ...rootRoles());
    const dark = colorProps(theme.dark, used);
    return [
      root,
      { prelude: '@media (prefers-color-scheme: dark)', body: [{ selector: ':root:not([data-scheme="light"])', props: dark }] },
      { selector: ':root[data-scheme="light"]', props: [['color-scheme', 'light']] },
      { selector: ':root[data-scheme="dark"]', props: [['color-scheme', 'dark'], ...dark] },
    ];
  }
  root.props.push(['color-scheme', scheme], ...tokenProps(theme), ...colorProps(theme[scheme], used), ...rootRoles());
  return [root];
}

/** The elements `tags` that carry a class of the program. */
const own = (prefix: string, ...tags: string[]): string => `:where(${tags.map((tag) => `${tag}[class^="${prefix}"], ${tag}[class*=" ${prefix}"]`).join(', ')})`;

/**
 * Reset of creation mode (docs/04 §3.1). A link in running text takes the `accent` role of its
 * surface and stays underlined (WCAG 1.4.1); a link that carries a class of the program is styled
 * by its component: it inherits the color around it and loses the underline (D-060). A button of
 * the program loses the browser's grey look in the same way (D-063), and so do the lists, form groups,
 * addresses and tables of the program; without a class, they are running text and keep it (D-079).
 */

export const reset = (prefix: string): Rule[] => [
  ...RESET,
  { selector: ':where(a)', props: [['color', 'var(--v-accent)'], ['text-underline-offset', '0.15em']] },
  { selector: own(prefix, 'a'), props: [['color', 'inherit'], ['text-decoration', 'none']] },
  // A button of the program starts bare, like any element: its component gives it a surface (D-063).
  {
    selector: own(prefix, 'button'),
    props: [['background', 'none'], ['border', '0'], ['padding', '0'], ['color', 'inherit'], ['text-align', 'inherit']],
  },
  { selector: own(prefix, 'ul', 'ol'), props: [['padding', '0'], ['list-style', 'none']] },
  { selector: own(prefix, 'dd', 'fieldset', 'legend'), props: [['margin', '0'], ['border', '0'], ['padding', '0'], ['min-inline-size', '0']] },
  { selector: own(prefix, 'address'), props: [['font-style', 'normal']] },
  { selector: own(prefix, 'table'), props: [['border-collapse', 'collapse']] },
  // Like a `td`: the browser centers it. Its weight stays, as that of a heading (D-085).
  { selector: own(prefix, 'th'), props: [['text-align', 'inherit']] },
];

const RESET: Rule[] = [
  { selector: '*, *::before, *::after', props: [['box-sizing', 'border-box']] },
  { selector: 'body', props: [['margin', '0']] },
  { selector: ':where(h1, h2, h3, h4, h5, h6, p, ul, ol, figure, blockquote)', props: [['margin', '0']] },
  { selector: ':where(h1, h2, h3, h4, h5, h6, p)', props: [['overflow-wrap', 'break-word']] },
  { selector: ':where(img, svg, video, canvas)', props: [['display', 'block'], ['max-inline-size', '100%'], ['block-size', 'auto']] },
  { selector: ':where(input, button, textarea, select)', props: [['font', 'inherit']] },
];
