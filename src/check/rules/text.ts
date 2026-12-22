/** `text >=`: minimum font size of the visible text (docs/03 §3). */
import { declaredSizeReaches, textFixes } from '../fixes.js';
import type { Program } from '../program.js';
import { base, type Failure, type Observation } from '../types.js';
import { NO_OWN_CLASS, round } from './shared.js';

export function text(obs: Observation, program: Program): Failure[] {
  const failures: Failure[] = [];
  const theme = program.input.compiled?.theme;
  for (const t of obs.probe!.text) {
    const owner = program.resolve(t.owner);
    const min = owner.set.text;
    if (!min || t.fontSize >= min.value - 0.01) continue;
    failures.push({
      ...base(obs),
      code: 'VRN504',
      item: t,
      score: t.fontSize,
      measured: `${round(t.fontSize)}px`,
      expected: `>= ${round(min.value)}px`,
      message: (where) => `Text of ${owner.name} is ${round(t.fontSize)}px, below the minimum ${round(min.value)}px${owner.element || program.input.compiled ? ` (\`${min.label}\`)` : ''}${where}.`,
      fix: () => (owner.element && theme && t.owner?.direct ? textFixes(owner.element, theme, min.value) : []),
      hint:
        owner.element && theme && t.owner?.direct && declaredSizeReaches(owner.element, theme, min.value)
          ? ' The declared text size reaches the minimum: the small text comes from a raw block or the page CSS.'
          : t.owner?.direct || !t.owner
            ? ''
            : NO_OWN_CLASS,
    });
  }
  return failures;
}
