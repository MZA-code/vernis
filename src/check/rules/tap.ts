/** `tap`: minimum size of the interactive elements (docs/03 §3.2). */
import { tapFixes } from '../fixes.js';
import type { Program } from '../program.js';
import { base, type Failure, type Observation } from '../types.js';
import { NO_OWN_CLASS, round } from './shared.js';

/** Smallest width × smallest height of a group of `tap` failures. */
const tapSize = (group: readonly Failure[]): string =>
  `${round(Math.min(...group.map((f) => f.tap!.width)))}×${round(Math.min(...group.map((f) => f.tap!.height)))}px`;

const BOX_ALONE = ' A checkbox or a radio button counts with its `<label>`: give it a label at least that large.';

export function tap(obs: Observation, program: Program): Failure[] {
  const failures: Failure[] = [];
  const theme = program.input.compiled?.theme;
  for (const t of obs.probe!.tap) {
    // The label of a checkbox is what can grow; a label of the site, out of scope, is not ours to report.
    const label = t.label?.inScope ? t.label : undefined;
    const item = label ?? t;
    const owner = program.resolve(item.owner);
    const own = program.resolve(t.owner).set.tap?.value;
    const its = owner.set.tap?.value;
    // `relax tap`, or a lower threshold, counts on the box and on its label.
    const min = own === undefined || its === undefined ? undefined : Math.min(own, its);
    if (min === undefined) continue;
    const reaches = (size: number): boolean => t.width >= size - 0.01 && t.height >= size - 0.01;
    const advised = program.input.tapAdvised ?? min;
    if (reaches(Math.max(min, advised))) continue;
    // The spacing exception belongs to WCAG AA, not to a size that someone asked for.
    const spaced = program.input.tapAdvised !== undefined && t.spaced === true;
    if (reaches(min) || spaced) {
      failures.push({
        ...base(obs),
        code: 'VRN503',
        severity: 'warning',
        item,
        score: Math.min(t.width, t.height),
        measured: `${round(t.width)}×${round(t.height)}px`,
        expected: `>= ${advised}px`,
        message: (where, group) => `Tap target of ${owner.name} is ${tapSize(group)}${where}: ${reaches(min) ? `enough for WCAG AA (${min}px)` : 'accepted by WCAG AA because nothing else is close'}, below the recommended ${advised}px.`,
        measuredOf: tapSize,
        tap: { width: t.width, height: t.height, padding: t.padding },
      });
      continue;
    }
    failures.push({
      ...base(obs),
      code: 'VRN503',
      item,
      score: Math.min(t.width, t.height),
      measured: `${round(t.width)}×${round(t.height)}px`,
      expected: `>= ${min}px`,
      // Width and height are each the smallest of the group: the fix is computed from them (R-018).
      message: (where, group) => `Tap target of ${owner.name}${label ? ' (a label and its box)' : ''} is ${tapSize(group)}, below ${min}px${where}.`,
      measuredOf: tapSize,
      tap: { width: t.width, height: t.height, padding: item === t ? t.padding : label!.padding },
      hint: t.box && !label ? BOX_ALONE : item.owner?.direct ? ' Its size comes from a raw block or the page CSS.' : NO_OWN_CLASS,
      fix: (group) => {
        // The padding of a native box has no effect.
        if (!owner.element || !theme || !item.owner?.direct || (t.box && !label)) return [];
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
