/** Settings of `vernis audit` that need no `.vrn` file: options, configuration keys, exceptions (docs/04 §4 and §7, D-095). */
import { LEVEL_RATIO, type GuaranteeSet } from '../guarantees/values.js';

/** WCAG 2.2 AA: a tap target below it is an error. */
export const TAP_AA = 24;
/** WCAG AAA: between both, a warning. */
export const TAP_ADVISED = 44;

/** The rules measured by `audit`, as named in its options and in `ignore`. */
export const AUDIT_RULES = ['contrast', 'fits', 'tap', 'text'] as const;
export type AuditRule = (typeof AUDIT_RULES)[number];

/** An accepted exception: the elements that match `selector`, and what they contain. */
export interface Ignored {
  selector: string;
  rule: AuditRule;
  reason: string;
}

export interface AuditSettings {
  /** Thresholds that replace those in force. */
  set: Pick<GuaranteeSet, AuditRule>;
  ignore: Ignored[];
}

const pixels = (value: unknown): number | undefined => {
  const match = /^([0-9]+(?:\.[0-9]+)?)(?:px)?$/.exec(String(value));
  const px = match ? Number(match[1]) : 0;
  return px > 0 && px <= 1000 ? px : undefined;
};

/** Reads one threshold, written as in the options: `AA`, `375..1440`, `24`. A string is what was expected instead. */
export function readThreshold(rule: AuditRule, value: unknown): Pick<GuaranteeSet, AuditRule> | string {
  switch (rule) {
    case 'contrast': {
      if (value === 'AA' || value === 'AAA') return { contrast: { value: { ratio: LEVEL_RATIO[value], level: value }, label: `contrast ${value}` } };
      const ratio = /^[0-9.]+$/.test(String(value)) ? Number(value) : 0;
      return ratio >= 1 && ratio <= 21 ? { contrast: { value: { ratio }, label: `contrast >= ${ratio}` } } : 'AA, AAA or a ratio from 1 to 21';
    }
    case 'fits': {
      const match = /^([0-9]+)\.\.([0-9]+)$/.exec(String(value));
      const [min, max] = match ? [Number(match[1]), Number(match[2])] : [0, 0];
      return min >= 200 && min <= max && max <= 5000 ? { fits: { value: { min, max }, label: `fits ${min}..${max}` } } : 'a range of widths such as 375..1440 (200 to 5000)';
    }
    default: {
      const px = pixels(value);
      return px === undefined ? 'a size in px, such as 24' : { [rule]: { value: px, label: `${rule} >= ${px}px` } };
    }
  }
}

/** Reads the `ignore` key. A string is what is wrong with it. */
export function readIgnore(value: unknown): Ignored[] | string {
  const shape = `a list of { "selector": "…", "rule": "${AUDIT_RULES.join('|')}", "reason": "…" }`;
  if (!Array.isArray(value)) return shape;
  const entries: Ignored[] = [];
  for (const entry of value as Record<string, unknown>[]) {
    const { selector, rule, reason, ...rest } = entry ?? {};
    const filled = [selector, reason].every((v) => typeof v === 'string' && v.trim() !== '');
    if (!filled || !AUDIT_RULES.includes(rule as AuditRule) || Object.keys(rest).length > 0) return `${shape}, every key filled`;
    entries.push({ selector: selector as string, rule: rule as AuditRule, reason: reason as string });
  }
  return entries;
}

/** The thresholds in force, for the report. */
export function thresholds(set: GuaranteeSet, tapAdvised: number | undefined): Record<string, string | number> {
  const { contrast, fits, tap, text } = set;
  return {
    ...(contrast ? { contrast: contrast.value.level ?? contrast.value.ratio } : {}),
    ...(fits ? { fits: `${fits.value.min}..${fits.value.max}` } : {}),
    ...(tap ? { tap: tap.value } : {}),
    ...(tapAdvised ? { tapAdvised } : {}),
    ...(text ? { text: text.value } : {}),
  };
}
