/** `fits`: no horizontal overflow (docs/03 §3.1). */
import { fitsFixes } from '../fixes.js';
import type { ProbeResult } from '../probe.js';
import type { Program } from '../program.js';
import { base, type Failure, type Observation } from '../types.js';
import { NO_OWN_CLASS } from './shared.js';

export function fits(obs: Observation, program: Program): Failure[] {
  const failures: Failure[] = [];
  const result = obs.probe!;
  const pageOverflow = result.page.scrollWidth > result.page.clientWidth + 1;
  const overflow: ProbeResult['overflow'] =
    result.overflow.length > 0 ? result.overflow : pageOverflow ? [{ inScope: true, selector: 'html', ...result.page, contentWidth: result.page.clientWidth, text: false }] : [];
  for (const o of overflow) {
    const owner = program.resolve(o.owner);
    const fits = owner.set.fits?.value;
    if (!fits || obs.width < fits.min || obs.width > fits.max) continue;
    const excess = o.scrollWidth - o.clientWidth;
    failures.push({
      ...base(obs),
      code: 'VRN502',
      item: o,
      score: -excess,
      measured: `${excess}px overflow`,
      expected: 'no overflow',
      message: (where) => `${owner.name} overflows by ${excess}px (${o.scrollWidth}px of content in ${o.clientWidth}px)${where}.`,
      overflow: o,
      fix: (group) => {
        const all = group.map((f) => f.overflow!);
        const child = all.find((x) => x.child)?.child;
        const childOwner = child?.owner?.direct ? program.resolve(child.owner) : undefined;
        return fitsFixes(owner.element && o.owner?.direct ? owner.element : undefined, {
          scrollWidth: Math.max(...all.map((x) => x.scrollWidth)),
          contentWidth: Math.min(...all.map((x) => x.contentWidth)),
          ...(child ? { child: { width: child.width, ...(childOwner?.element ? { source: childOwner.element, name: childOwner.name } : {}) } } : {}),
          text: all.every((x) => x.text),
          nowrap: all.some((x) => x.nowrap),
        });
      },
      hint: o.owner?.direct || !o.owner ? ' Let the content wrap or shrink, make it scroll in its own container (`scroll x`), or relax fits with a reason.' : NO_OWN_CLASS,
    });
  }
  return failures;
}
