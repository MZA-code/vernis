/**
 * The agent skill (docs/06 J8 and §9): generated from the schema, up to date, within budget,
 * valid Agent Skills front matter, an example that builds, every v0 keyword covered.
 */
import { readFileSync } from 'node:fs';
import { basename, dirname } from 'node:path';
import { describe, expect, it } from 'vitest';
import { build } from '../../src/build.js';
import { DEFAULT_CONFIG } from '../../src/config.js';
import { ITEM_KEYWORDS, KEYWORDS, RELAXABLE_RULES, STATES, TOKEN_FORMATS, TOP_KEYWORDS } from '../../src/schema/keywords.js';
import { SCALES } from '../../src/schema/scales.js';
import { EXAMPLE, generateIntegrationSkill, generateSkill, INTEGRATION_EXAMPLE, INTEGRATION_FILE, INTEGRATION_NAME, SKILL_FILE, SKILL_NAME } from '../../src/skill/generate.js';

const generated = generateSkill();
const integration = generateIntegrationSkill();
const SKILLS = [
  { name: SKILL_NAME, file: SKILL_FILE, text: generated, again: generateSkill, limit: 2600 },
  { name: INTEGRATION_NAME, file: INTEGRATION_FILE, text: integration, again: generateIntegrationSkill, limit: 1200 },
];

/**
 * docs/06 §9 (D-065, D-073): under 2 600 tokens, and 1 200 for the integration skill, measured with the tokenizer of claude-opus-5-5. Without an
 * API key, the estimate uses the ratio measured on the skill itself (2.37 characters per token,
 * rounded down to 2.35 to stay on the safe side).
 */
const CHARS_PER_TOKEN = 2.35;
/**
 * Measuring sends SKILL.md to the API: only on request (`npm run skill:tokens`, which sets
 * VERNIS_COUNT_TOKENS=1), never because a key happens to be in the environment (R-022).
 */
const COUNT = process.env['VERNIS_COUNT_TOKENS'] === '1';
const API_KEY = process.env['ANTHROPIC_API_KEY'];

const words = (text: string) => new Set(text.match(/[A-Za-z0-9][A-Za-z0-9-]*/g) ?? []);

describe.each(SKILLS)('agent skill $name', ({ name, file, text: generated, again, limit }) => {
  it('is up to date: regenerating gives the committed bytes, with LF line endings', () => {
    expect(readFileSync(file, 'utf8')).toBe(generated);
    expect(again()).toBe(generated);
    expect(generated).not.toContain('\r');
    expect(generated.endsWith('\n')).toBe(true);
  });

  it('has Agent Skills front matter with name and description', () => {
    const match = /^---\n([\s\S]*?)\n---\n/.exec(generated);
    expect(match).not.toBeNull();
    const fields = Object.fromEntries(
      match![1]!.split('\n').map((line) => {
        const colon = line.indexOf(': ');
        return [line.slice(0, colon), line.slice(colon + 2)];
      }),
    );
    expect(Object.keys(fields)).toEqual(['name', 'description']);
    // Agent Skills: lowercase letters, digits and hyphens, at most 64 characters, same as the directory.
    expect(fields['name']).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    expect(fields['name']!.length).toBeLessThanOrEqual(64);
    expect(fields['name']).toBe(name);
    expect(basename(dirname(file))).toBe(name);
    // A plain YAML scalar on one line: no `: `, no ` #` comment, no leading indicator; at most 1 024 characters.
    const description = fields['description']!;
    expect(description.length).toBeGreaterThan(0);
    expect(description.length).toBeLessThanOrEqual(1024);
    expect(description).not.toMatch(/: | #|^[-?:,[\]{}#&*!|>'"%@`]/);
    expect(description).toMatch(/\bUse when\b/);
  });

  it.runIf(COUNT)(`stays under ${limit} tokens (Anthropic token counting endpoint)`, async () => {
    expect(API_KEY, 'VERNIS_COUNT_TOKENS=1 needs ANTHROPIC_API_KEY (in .env)').toBeDefined();
    const response = await fetch('https://api.anthropic.com/v1/messages/count_tokens', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': API_KEY!, 'anthropic-version': '2026-10-21' },
      body: JSON.stringify({ model: 'claude-opus-5-5', messages: [{ role: 'user', content: generated }] }),
    });
    expect(response.ok, await response.clone().text()).toBe(true);
    const { input_tokens: tokens } = (await response.json()) as { input_tokens: number };
    process.stdout.write(`${name}: ${tokens} tokens\n`);
    expect(tokens).toBeLessThan(limit);
  });

  it.skipIf(COUNT)(`stays under the estimated budget without measuring (characters / ${CHARS_PER_TOKEN} <= ${limit})`, () => {
    expect(generated.length / CHARS_PER_TOKEN).toBeLessThanOrEqual(limit);
  });
});

describe('agent skills', () => {
  it('embeds an integration example that builds without any diagnostic', () => {
    const scale = (values: Record<string, string>) => ({ $type: 'dimension', ...Object.fromEntries(Object.entries(values).map(([k, v]) => [k, { $value: v }])) });
    const tokens = {
      color: { $type: 'color', white: { $value: '#ffffff' }, ink: { 600: { $value: '#4b5563' }, 900: { $value: '#111827' } }, brand: { 600: { $value: '#1d4ed8' } } },
      spacing: scale({ s: '8px', m: '16px', l: '24px' }),
      font: { size: scale({ m: '16px', l: '20px', xl: '25px' }) },
      radius: scale({ s: '4px' }),
    };
    expect(integration).toContain(INTEGRATION_EXAMPLE);
    const files: Record<string, string> = { 'main.vrn': INTEGRATION_EXAMPLE, 'tokens.json': JSON.stringify(tokens) };
    const result = build({ ...DEFAULT_CONFIG, mode: 'integrate', entry: 'main.vrn' }, { readFile: (path) => files[path] });
    expect(result.diagnostics.map((d) => `${d.code} ${d.message}`)).toEqual([]);
    expect(result.css).toBeDefined();
  });

  it('embeds an example that builds without any diagnostic', () => {
    const blocks = [...generated.matchAll(/^```vrn\n([\s\S]*?)\n```$/gm)].map((m) => m[1]!);
    expect(blocks).toEqual([EXAMPLE]);
    const result = build({ ...DEFAULT_CONFIG, entry: 'main.vrn' }, { readFile: (path) => (path === 'main.vrn' ? blocks[0] : undefined) });
    expect(result.diagnostics).toEqual([]);
    expect(result.css).toBeDefined();
    // The HTML line only uses classes of the example.
    const html = /^HTML: `(.*)`\.$/m.exec(generated)?.[1] ?? '';
    const classes = [...html.matchAll(/class="([^"]*)"/g)].flatMap((m) => m[1]!.split(' '));
    expect(classes.length).toBeGreaterThan(0);
    for (const name of classes) expect(Object.keys(result.map!.classes)).toContain(name);
  });

  it('teaches the check-then-fix loop', () => {
    expect(generated).toContain('vernis check --format json');
    expect(generated).toContain('fix[0]');
    expect(generated).toMatch(/rerun/);
  });

  it('mentions every v0 keyword, block, state, scale value, token format and relaxable rule of the schema', () => {
    const present = words(`${generated}\n${integration}`);
    const v0 = KEYWORDS.filter((spec) => spec.since === 0).map((spec) => spec.name);
    const blocks = [...TOP_KEYWORDS, ...ITEM_KEYWORDS.filter((name) => name !== 'when')]; // `when` is v1 (docs/02 §6)
    const values = Object.values(SCALES).flat();
    const missing = [...v0, ...blocks, ...STATES, ...values, ...TOKEN_FORMATS, ...RELAXABLE_RULES].filter((name) => !present.has(name));
    expect(missing).toEqual([]);
    // What creates a page is all in the first skill.
    const create = KEYWORDS.filter((spec) => spec.since === 0 && !spec.contexts.every((c) => c === 'policy' || c === 'theme-from')).map((spec) => spec.name);
    expect([...create, ...STATES, ...values].filter((n) => !words(generated).has(n))).toEqual([]);
  });

  it('does not teach v1 features', () => {
    const v1 = [...KEYWORDS.filter((spec) => spec.since === 1).map((spec) => spec.name), 'when'];
    expect(v1.length).toBeGreaterThan(1);
    // As code: inline (`explore …`) or at the start of a line, after `{` or `;` in a code block ("Use when" is prose).
    const code = [...generated.matchAll(/^```[a-z]*\n([\s\S]*?)^```$/gm)].map((m) => m[1]!).join('\n');
    for (const name of v1) {
      expect(generated).not.toMatch(new RegExp(`\`${name}\\b`));
      expect(code).not.toMatch(new RegExp(`(^|[{;])\\s*${name}\\b`, 'm'));
    }
  });
});
