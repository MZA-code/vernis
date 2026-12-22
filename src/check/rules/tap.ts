/** `tap`: minimum size of the interactive elements (docs/03 §3.2). */
import { tapFixes } from '../fixes.js';
import type { Program } from '../program.js';
import { base, type Failure, type Observation } from '../types.js';
import { NO_OWN_CLASS, round } from './shared.js';

/** Smallest width × smallest height of a group of `tap` failures. */
const tapSize = (group: readonly Failure[]): string =>
  `${round(Math.min(...group.map((f) => f.tap!.width)))}×${round(Math.min(...group.map((f) => f.tap!.height)))}px`;

export function tap(obs: Observation, program: Program): Failure[] {
  const failures: Failure[] = [];
  const theme = program.input.compiled?.theme;
  for (const t of obs.probe!.tap) {
    const owner = program.resolve(t.owner);
    const min = owner.set.tap?.value;
    if (min === undefined || (t.width >= min - 0.01 && t.height >= min - 0.01)) continue;
    failures.push({
      ...base(obs),
      code: 'VRN503',
      item: t,
      score: Math.min(t.width, t.height),
      measured: `${round(t.width)}×${round(t.height)}px`,
      expected: `>= ${min}px`,
      // Width and height are each the smallest of the group: the fix is computed from them (R-018).
      message: (where, group) => `Tap target of ${owner.name} is ${tapSize(group)}, below ${min}px${where}.`,
      measuredOf: tapSize,
      tap: t,
      hint: t.owner?.direct ? ' Its size comes from a raw block or the page CSS.' : NO_OWN_CLASS,
      fix: (group) => {
        if (!owner.element || !theme || !t.owner?.direct) return [];
        // The smallest width and the smallest height of the group, each with its padding.
        const narrow = group.reduce((a, b) => (b.tap!.width < a.tap!.width ? b : a)).tap!;
        const short = group.reduce((a, b) => (b.tap!.height < a.tap!.height ? b : a)).tap!;
        const padding: [number, number, number, number] = [short.padding[0], narrow.padding[1], short.padding[2], narrow.padding[3]];
        return tapFixes(owner.element, theme, { width: narrow.width, height: short.height, padding }, min);
      },
    });
  }
  return failures;
}
