/**
 * Generates the agent skills (docs/06 J8, D-073): skill/vernis-authoring/SKILL.md teaches the language,
 * skill/vernis-integration/SKILL.md what an existing site or a design system adds, read only then. Keywords, signatures, summaries, scales, guarantees and diagnostic codes are derived
 * from src/schema; only the prose (purpose, loop, advice) is written here, as short templates.
 * Budget: under 2 600 tokens measured with the claude-opus-5-5 tokenizer (docs/06 §9, D-065), hence
 * the compact notation (D-049).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { EXIT_GUARANTEES, EXIT_OK, EXIT_USAGE } from '../cli.js';
import { DEFAULT_CONFIG } from '../config.js';
import { builtinSet } from '../guarantees/values.js';
import { CATALOG, type DiagnosticCode } from '../schema/diagnostics.js';
import { ITEM_KEYWORDS, KEYWORDS, RELAXABLE_RULES, STATES, TOKEN_FORMATS, TOP_KEYWORDS, type Context, type KeywordSpec } from '../schema/keywords.js';
import { LENGTH_UNITS, POLICY_SCALES, SCALES, type ScaleName } from '../schema/scales.js';
import { generateTheme } from '../theme/generate.js';
import { DEFAULT_THEME } from '../theme/params.js';
import { isMain } from '../util/main.js';

export const SKILL_NAME = 'vernis-authoring';
export const INTEGRATION_NAME = 'vernis-integration';

/** Where `npm run skill` writes the skill (the same path from src/skill and from dist/skill). */
const fileOf = (name: string): string => fileURLToPath(new URL(`../../skill/${name}/SKILL.md`, import.meta.url));
export const SKILL_FILE = fileOf(SKILL_NAME);
export const INTEGRATION_FILE = fileOf(INTEGRATION_NAME);

/** The example of the skill: it must build without any diagnostic (tested). */
export const EXAMPLE = `theme { hue 210; mood vivid; scheme auto }
page { surface base; text m }
card {
  stack gap s
  pad l
  surface raised
  radius m
  part title { text xl strong }
  part body { text m muted; measure }
  variant featured { surface accent }
  state hover { lift }
}
button {
  row gap xs align center
  pad x l y s
  radius full
  text m medium
  surface accent
  interactive
  variant ghost { surface none; border subtle; text accent }
}
gallery { row gap m; scroll x }`;

/** The codes an agent meets most often (docs/04 §5), shown with their catalog title. */
const FREQUENT: readonly DiagnosticCode[] = ['VRN200', 'VRN201', 'VRN210', 'VRN400', 'VRN500', 'VRN502', 'VRN503'];

const INTEGRATION_CODES: readonly DiagnosticCode[] = ['VRN211', 'VRN214', 'VRN302', 'VRN303', 'VRN304', 'VRN600', 'VRN601', 'VRN602'];

const V0 = KEYWORDS.filter((spec) => spec.since === 0);

/**
 * Forms of `ensures` not already shown by the built-in set: `contrast AA|AAA` becomes `contrast AAA`
 * next to the built-in `contrast AA` (R-025).
 */
function otherForms(usages: readonly string[], builtin: readonly string[]): string[] {
  return usages.flatMap((usage) => {
    if (builtin.includes(usage)) return [];
    const match = /^(\S+) ([A-Za-z0-9]+(?:\|[A-Za-z0-9]+)+)$/.exec(usage);
    if (!match) return [usage];
    const left = match[2]!.split('|').filter((alt) => !builtin.includes(`${match[1]} ${alt}`));
    return left.length === 0 ? [] : [`${match[1]} ${left.join('|')}`];
  });
}

/** v0 keywords valid in `context`, in schema order. */
function specsIn(context: Context, filter: (spec: KeywordSpec) => boolean = () => true): KeywordSpec[] {
  return V0.filter((spec) => spec.contexts.includes(context) && filter(spec));
}

/**
 * Signatures of `specs` in schema order, without duplicates; forms that differ only by the keyword
 * share one line (`body|display system|serif|"<name>"`). Bare keywords are never merged.
 */
function signatures(specs: readonly KeywordSpec[]): string[] {
  const groups = new Map<string, string[]>();
  for (const spec of specs) {
    for (const form of spec.forms) {
      const tail = form.usage.slice(spec.name.length);
      const key = tail === '' ? form.usage : tail;
      const names = groups.get(key) ?? [];
      if (!names.includes(spec.name)) names.push(spec.name);
      groups.set(key, names);
    }
  }
  return [...groups].map(([key, names]) => (names.length === 1 && key === names[0] ? key : `${names.join('|')}${key}`));
}

const code = (text: string) => `\`${text}\``;
const codes = (texts: readonly string[]) => texts.map(code).join(' · ');
const alt = (values: readonly string[]) => values.join('|');

function frontMatter(): string {
  return `---
name: ${SKILL_NAME}
description: Write and fix Vernis (.vrn) styles, which compile to CSS and are verified in a real browser (contrast, overflow, tap size, text size). Use when a project has vernis.config.json or .vrn files, or when asked to style pages with Vernis.
---`;
}

function intro(): string {
  return `# Vernis

Describe intent (layout, surfaces, text roles), not CSS values: colors, spaces, sizes and radii come from the theme. \`vernis check\` compiles to CSS, renders the pages of \`vernis.config.json\` in Chromium (light/dark, several widths) and fails with diagnostics that carry a ready-to-apply fix. \`vernis init\` starts a project.`;
}

function structure(): string {
  const p = DEFAULT_CONFIG.prefix;
  const [theme, policy, defaults, page, target, use] = TOP_KEYWORDS;
  const [part, variant, state, , ensures, raw] = ITEM_KEYWORDS;
  const rows: [string, string][] = [
    [`${theme} { … }`, 'create mode: generated theme'],
    [`${policy} { … }`, 'project rules that no component can weaken'],
    [`${defaults} { ${ensures} { … } }`, 'guarantees of every component'],
    [`${page} { surface base; text m }`, 'body'],
    ['<name> { … }', `component, class .${p}<name>`],
    [`${target} "<selector>" { … }`, 'style an existing selector'],
    [`${use} "other.vrn"`, ''],
  ];
  return `## File
\`\`\`
${rows.map(([left, note]) => (note ? `${left}  # ${note}` : left)).join('\n')}
\`\`\`
Inside a component: style lines, \`${part} <n> { }\` (.${p}<c>__<n>), \`${variant} <n> { }\` (.${p}<c>--<n>), \`${state} ${alt(STATES)} { }\`, \`${ensures} { }\`, \`${raw} { css }\`. Separate declarations with a newline or \`;\`. Comment: \`# text\`.`;
}

function vocabulary(): string {
  const style = specsIn('component').flatMap((spec) => spec.forms.map((form) => `${form.usage}  # ${spec.summary}`));
  // RADIUS and SURFACE are already spelled out by the signatures of `radius` and `surface`.
  const scales = (Object.keys(SCALES) as ScaleName[]).filter((name) => name !== 'RADIUS' && name !== 'SURFACE').map((name) => `${name} ${SCALES[name].join(' ')}`);
  return `## Style (component, part, variant, state, target)
\`\`\`
${style.join('\n')}
\`\`\`
Scales: ${codes(scales)}. LENGTH (${LENGTH_UNITS.join(' ')}) only where a signature says LENGTH; a literal \`16px\` or \`#333\` elsewhere fails \`only-theme-values\`.
Theme: ${codes(signatures(specsIn('theme', (spec) => spec.name !== 'fonts')))} · ${code(`fonts { ${signatures(specsIn('fonts')).join('; ')} }`)}. The page loads named fonts. \`display serif\` suits food, culture, news.
\`stack\` stretches children; \`stack align start\` keeps badges narrow. Error box: \`surface danger; border strong\`; field in error: \`border danger\`. With a \`${DEFAULT_CONFIG.prefix}…\` class, links, buttons, lists, fieldsets and tables start bare; without, they are running text (\`<a>\`: accent, underlined). \`selected\` follows \`aria-selected\` and \`aria-current\`.`;
}

function guarantees(): string {
  const builtin = Object.values(builtinSet(generateTheme(DEFAULT_THEME).theme)).map((setting) => setting.label);
  const inEnsures = signatures(specsIn('ensures'));
  const project = signatures(specsIn('policy', (spec) => spec.contexts.includes('defaults') && !spec.contexts.includes('ensures')));
  return `## Guarantees
Built in for every component: ${code(builtin.join('; '))}. Other forms: ${codes(otherForms(inEnsures, builtin))}. Project rules (policy, defaults): ${codes(project)}.
\`defaults\` replaces them rule by rule. A component may strengthen a rule freely; to weaken or drop one (<rule>: ${alt(RELAXABLE_RULES)}), write \`relax <rule> "<real reason>"\`, only when the behaviour is intended. \`policy\` accepts them too, as a floor that \`relax\` cannot lower.`;
}

function example(): string {
  const p = DEFAULT_CONFIG.prefix;
  return `## Example
\`\`\`vrn
${EXAMPLE}
\`\`\`
HTML: \`<article class="${p}card ${p}card--featured"><h3 class="${p}card__title">\`.`;
}

function loop(): string {
  const frequent = FREQUENT.map((c) => `${c.slice('VRN'.length)} ${CATALOG[c].title}`).join(' · ');
  return `## Loop
1. Run \`vernis check --format json\` (\`vernis build\`: static checks only, no browser).
2. Not exit ${EXIT_OK}: rerun with \`--fix\` (safe .vrn fixes), then handle ALL remaining diagnostics before rerunning: \`fix[0].edits\`, else the \`message\` names the element, value and likely cause.
3. Exit 0 is a floor: look at \`--screenshots shots\` too.
Never leave \`"<reason>"\` in a \`relax\`: write the real reason, or fix the cause. \`raw { css }\` is the last resort: plain CSS declarations (\`--v-*\` variables allowed), counted in the report, still verified on the rendering.
Exit codes: ${EXIT_OK} ok · ${EXIT_GUARANTEES} guarantee failed · ${EXIT_USAGE} syntax, schema or config error. Frequent codes (VRN…): ${frequent}.
Config: \`"pages"\`, the HTML checked, each linking \`"out"\` (\`dist/vernis.css\`); \`"waitFor"\`, a selector or ms, for pages rendered by JavaScript. Existing site or design system (\`"mode": "integrate"\`, \`theme from\`, \`policy\`): also read the skill \`${INTEGRATION_NAME}\`.`;
}

/** The example of the integration skill: it must build with `EXAMPLE_TOKENS`, without any diagnostic (tested). */
export const INTEGRATION_EXAMPLE = `theme from "tokens.json" format dtcg {
  map color.white -> bg
  map color.ink.900 -> fg
  map color.ink.600 -> muted
  map color.brand.600 -> accent
  map spacing.* -> space
  map font.size.* -> text
  map radius.* -> radius
}
policy { contrast AA; surface accent only in cta; raw max 0 }
notice { stack gap s; pad m; surface sunken; radius s; part title { text l strong } }
cta { pad x l y s; surface accent; radius s; interactive }
target ".product .price" { text xl strong }`;

function integration(): string {
  const p = DEFAULT_CONFIG.prefix;
  const inEnsures = signatures(specsIn('ensures'));
  const policyRules = signatures(specsIn('policy', (spec) => !spec.contexts.includes('defaults') || spec.name in POLICY_SCALES)).filter((usage) => !inEnsures.includes(usage));
  const [map] = signatures(specsIn('theme-from'));
  return `---
name: ${INTEGRATION_NAME}
description: Add Vernis (.vrn) styles to an existing site or design system, from its tokens and within its policy, without changing the existing pages. Use when vernis.config.json is in integrate mode, or when .vrn files hold a theme from, policy or target block. Complements ${SKILL_NAME}.
---

# Vernis in an existing site

Read \`${SKILL_NAME}\` first (vocabulary, guarantees, loop). In \`"mode": "integrate"\`, the CSS sits in \`@layer\`, without reset: the site keeps its look, and its unlayered CSS wins over component classes.

## Tokens and policy
\`theme from "<file>" format ${alt(TOKEN_FORMATS)} { … }\` replaces \`theme\`: one \`${map}\` per line; \`spacing.*\` maps a whole scale. An unmapped role or step you use fails with the candidate tokens.
\`policy\` holds the rules of the design system: never edit it to pass. Beyond the guarantees: ${codes(policyRules)}.

## Style
- New feature: components (\`.${p}<name>\` in the HTML), no literal value, no \`raw\` when \`raw max 0\`.
- \`target "<selector>" { … }\` restyles existing markup, unlayered, so it wins over the site's CSS: use it sparingly. Each selector needs a class, an id or a \`data-*\` attribute; \`h3\` or \`body\` is refused.
- No \`page\` block: it is ignored.
- \`check\` reports Vernis elements only; \`vernis audit --pages <url|glob>\` measures the whole existing page.

## Example
\`\`\`vrn
${INTEGRATION_EXAMPLE}
\`\`\`
Frequent codes (VRN…): ${INTEGRATION_CODES.map((c) => `${c.slice('VRN'.length)} ${CATALOG[c].title}`).join(' · ')}.
`;
}

/** The complete vernis-integration/SKILL.md. */
export const generateIntegrationSkill = integration;

/** The complete vernis-authoring/SKILL.md, with LF line endings. */
export function generateSkill(): string {
  return `${[frontMatter(), intro(), structure(), vocabulary(), guarantees(), example(), loop()].join('\n\n')}\n`;
}

if (isMain(import.meta.url)) {
  for (const [name, text] of [[SKILL_NAME, generateSkill()], [INTEGRATION_NAME, generateIntegrationSkill()]] as const) {
    mkdirSync(dirname(fileOf(name)), { recursive: true });
    writeFileSync(fileOf(name), text);
    process.stdout.write(`wrote skill/${name}/SKILL.md (${text.length} characters, about ${Math.ceil(text.length / 2.35)} tokens with the claude-opus-5-5 tokenizer, D-065)\n`);
  }
}
