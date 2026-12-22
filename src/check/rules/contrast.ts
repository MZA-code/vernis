/** `contrast`: verdicts of axe-core, per node (docs/03 §3.3). */
import type { ContrastValue } from '../../guarantees/values.js';
import { contrastFixes, rawSetsColors, surfaceOf, type ContrastSample } from '../fixes.js';
import type { Program } from '../program.js';
import { base, type ContrastNode, type Failure, type Observation } from '../types.js';
import { round } from './shared.js';

const failing = (node: ContrastNode, value: ContrastValue): boolean => (value.level === 'AAA' ? node.failsAAA : value.level === 'AA' ? node.failsAA : node.ratio < value.ratio);

const measure = (node: ContrastNode, value: ContrastValue) => ({
  code: 'VRN500' as const,
  item: node.item,
  score: node.ratio,
  measured: round(node.ratio),
  expected: `>= ${value.level === undefined ? value.ratio : `${value.ratio} (${value.level}, 3 for large text${value.level === 'AAA' ? ': 4.5' : ''})`}`,
  ...(node.background ? { background: node.background } : {}),
  ...(node.fg ? { fg: node.fg } : {}),
});

/** Worst sample first: the surface fix is chosen for it. */
const samples = (group: readonly Failure[]): ContrastSample[] =>
  [...group].sort((a, b) => a.score - b.score).map((f) => ({ scheme: f.scheme, ...(f.background ? { background: f.background } : {}), ...(f.fg ? { fg: f.fg } : {}) }));

export function contrast(obs: Observation, program: Program): Failure[] {
  const failures: Failure[] = [];
  const theme = program.input.compiled?.theme;
  for (const node of obs.contrast ?? []) {
    const owner = program.resolve(node.item.owner);
    const contrast = owner.set.contrast?.value;
    if (!contrast) continue;
    if (!failing(node, contrast)) continue;
    const rawAncestor = owner.element && !rawSetsColors(owner.element) && !surfaceOf(owner.element) ? owner.ancestors?.find((a) => rawSetsColors(a.element)) : undefined;
    failures.push({
      ...base(obs),
      ...measure(node, contrast),
      message: (where) => `Text contrast ${round(node.ratio)} of ${owner.name} is below ${contrast.ratio}${where}.`,
      fix: (group) => {
        if (!owner.element || !theme) return [];
        // Colors set by the raw block of an ancestor: a surface here would only hide the cause (R-010).
        return contrastFixes(owner.element, theme, samples(group), contrast.ratio, { surface: !rawAncestor });
      },
      hint: owner.element && rawSetsColors(owner.element)
        ? ' Its colors come from a raw block: use a surface and a text role instead.'
        : rawAncestor
          ? ` Its colors come from the raw block of ${rawAncestor.name}: use a surface and a text role there instead.`
          : owner.element && surfaceOf(owner.element)
          ? ` It declares \`surface ${surfaceOf(owner.element)}\`, whose text roles the theme guarantees: the measured colors are not the compiled ones. Look for page CSS that overrides its color or background, and check that the page loads the compiled CSS (a link to ${program.input.config.out}, or "inject": true).`
          : ' Its background comes from the page CSS or an ancestor: give it a surface, or a more contrasted text role.',
    });
  }
  for (const node of (obs.states ?? []).flatMap((s) => s.nodes)) {
    const owner = program.resolve(node.item.owner);
    const contrast = owner.set.contrast?.value;
    if (!contrast || !failing(node, contrast)) continue;
    const state = node.forced;
    // The state's own element: its declarations are the ones to fix. Another element (a part inside a
    // hovered card) only sees its surface change.
    const own = state.target === undefined ? owner.fields.component === state.component && owner.fields.part === state.part : owner.name === state.name;
    failures.push({
      ...base(obs),
      ...measure(node, contrast),
      state,
      message: (where) => `Text contrast ${round(node.ratio)} of ${owner.name} is below ${contrast.ratio} in the \`${state.state}\` state${own ? '' : ` of ${state.name}`}${where}.`,
      fix: (group) => (own && theme ? contrastFixes({ body: state.body, context: 'state' }, theme, samples(group), contrast.ratio) : []),
      hint: ` Its colors change in \`state ${state.state}\` of ${state.name}: use a surface and a text role there.`,
    });
  }
  for (const item of obs.incomplete ?? []) {
    const owner = program.resolve(item.owner);
    if (!owner.set.contrast) continue;
    failures.push({
      ...base(obs),
      code: 'VRN501',
      item,
      score: 0,
      measured: 'unknown',
      expected: `>= ${owner.set.contrast.value.ratio}`,
      message: (where) => `Contrast of ${owner.name} could not be measured (gradient, image or overlapping element)${where}: check the screenshot.`,
    });
  }
  return failures;
}
