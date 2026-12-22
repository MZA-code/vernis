/** `fits`: no horizontal overflow (docs/03 §3.1). */
import { fitsFixes } from '../fixes.js';
import type { ProbeResult } from '../probe.js';
import type { Program } from '../program.js';
import { base, type Failure, type Observation } from '../types.js';
import { NO_OWN_CLASS } from './shared.js';

export function fits(obs: Observation, program: Program): Failure[] {
  const failures: Failure[] = [];
  const result = obs.probe!;
  const pageOverflow = !result.page.clipped && result.page.scrollWidth > result.page.clientWidth + 1;
  // `audit` says which element widens the page: another defect does not explain it.
  const explained = program.input.compiled ? result.overflow.length > 0 : result.overflow.some((o) => o.widens);
  const overflow: ProbeResult['overflow'] =
    pageOverflow && !explained ? [...result.overflow, { inScope: true, selector: 'html', ...result.page, contentWidth: result.page.clientWidth, text: false }] : result.overflow;
  for (const o of overflow) {
    const owner = program.resolve(o.owner);
    const fits = owner.set.fits?.value;
    if (!fits || obs.width < fits.min || obs.width > fits.max) continue;
    const excess = o.scrollWidth - o.clientWidth;
    failures.push({
      ...base(obs),
      code: 'VRN502',
      ...(o.moved ? { severity: 'warning' as const } : {}),
      item: o,
      score: -excess,
      measured: `${excess}px overflow`,
      expected: 'no overflow',
      message: (where) => `${o.selector === 'html' ? 'page' : owner.name} ${o.cuts ? 'cuts off its content' : 'overflows'} by ${excess}px (${o.scrollWidth}px of content in ${o.clientWidth}px)${where}.${!program.input.compiled && o.child ? ` Its widest content is ${o.child.selector}, ${o.child.width}px.` : ''}${o.moved ? ' Expected in a carousel whose other slides can be reached.' : ''}`,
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
  // `audit` accepts an area that scrolls on purpose: its content is not lost, but it has to be reachable (A-041, D-095).
  for (const s of result.scrollers) {
    const owner = program.resolve(s.owner);
    const fits = owner.set.fits?.value;
    if (!fits || obs.width < fits.min || obs.width > fits.max) continue;
    const warning = { ...base(obs), severity: 'warning' as const, item: s, score: -s.excess };
    if (s.vertical) {
      failures.push({
        ...warning,
        code: 'VRN502',
        measured: `${s.excess}px scrolled sideways`,
        expected: 'one scrolling direction',
        message: (where) => `${owner.name} scrolls both ways${where}. Fine for a large table; for a whole page area, its content is too wide.`,
      });
    }
    if (!s.reachable) {
      failures.push({
        ...warning,
        code: 'VRN506',
        measured: 'nothing to focus',
        expected: 'keyboard access',
        message: (where) => `${owner.name} scrolls sideways, but some browsers cannot scroll it with the keyboard${where}. Add \`tabindex="0"\`, with a role and a label.`,
      });
    }
  }
  return failures;
}
