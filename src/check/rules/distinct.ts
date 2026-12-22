/** `distinct`: an interactive element stands out from what surrounds it (docs/03 §3.6). */
import { SAME_COLOR } from '../../guarantees/values.js';
import { distinctFixes, over, ratioOf } from '../fixes.js';
import type { Program } from '../program.js';
import { base, type Failure, type Observation } from '../types.js';
import { round } from './shared.js';

/** Canvas of the browser, behind a page that paints no background. */
const CANVAS = { light: 'rgb(255, 255, 255)', dark: 'rgb(18, 18, 18)' } as const;

export function distinct(obs: Observation, program: Program): Failure[] {
  const failures: Failure[] = [];
  const theme = program.input.compiled?.theme;
  for (const d of obs.probe!.distinct) {
    const owner = program.resolve(d.owner);
    const min = owner.set.distinct;
    if (!min) continue;
    // The colors around are stacked: the furthest one is opaque, or it is the canvas.
    const backdrop = over([...d.around, CANVAS[obs.scheme]]);
    const ratios = [d.background, ...d.borders].map((color) => ratioOf(over([color, backdrop]), backdrop));
    // A shadow outlines the element, but its contrast cannot be measured: it only counts without a ratio.
    if (Math.max(...ratios) >= min.value || (d.shadow && min.value <= SAME_COLOR)) continue;
    const best = Math.max(...ratios);
    failures.push({
      ...base(obs),
      code: 'VRN505',
      item: d,
      score: best,
      measured: round(best),
      expected: min.value <= SAME_COLOR ? 'a visible edge' : `>= ${min.value}`,
      message: (where) => `Interactive ${owner.name} blends into its background: contrast ${round(best)} between them${d.borders.length > 0 ? ', border included' : ', no border'}${where}.`,
      distinct: d,
      background: backdrop,
      fix: (group) => {
        if (!owner.element || !theme || !d.owner?.direct) return [];
        // The variant sets the look only when every element of the group wears it.
        const variant = group.every((f) => f.item.owner?.variant === d.owner!.variant) ? owner.variantElement : undefined;
        return distinctFixes(owner.element, variant, theme, group.map((f) => ({ scheme: f.scheme, backdrop: f.background! })), min.value);
      },
      hint: ' Give it another surface than the one around it, or a visible border.',
    });
  }
  return failures;
}
