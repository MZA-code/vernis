import { describe, expect, it } from 'vitest';
import { runCli } from '../../src/cli.js';
import { parseConfig } from '../../src/config.js';

const run = async (args: string[]) => {
  let out = '';
  const exit = await runCli(args, { cwd: process.cwd(), out: (t) => void (out += t), err: (t) => void (out += t) });
  return { exit, out };
};

describe('settings of `vernis audit` (D-095)', () => {
  it('reads its keys and does without `entry`', () => {
    const { config, diagnostics } = parseConfig('{ "tap": 24, "text": "13px", "fits": "375..1440", "contrast": "AAA", "ignore": [{ "selector": ".a", "rule": "tap", "reason": "r" }] }', 'a.json', true);
    expect(diagnostics).toEqual([]);
    expect(config?.audit).toMatchObject({
      set: { tap: { value: 24 }, text: { value: 13 }, fits: { value: { min: 375, max: 1440 } }, contrast: { value: { ratio: 7, level: 'AAA' } } },
      ignore: [{ selector: '.a', rule: 'tap', reason: 'r' }],
    });
  });

  it('refuses them for `check`, where they would do nothing', () => {
    const { diagnostics } = parseConfig('{ "entry": "main.vrn", "tap": 24 }');
    expect(diagnostics[0]!.message).toContain('only for vernis audit');
  });

  it.each([
    ['{ "tap": "big" }', 'a size in px'],
    ['{ "fits": "1440..375" }', 'a range of widths'],
    ['{ "contrast": 40 }', 'AA, AAA or a ratio'],
    ['{ "ignore": [{ "selector": ".a", "rule": "text" }] }', '"reason"'],
    ['{ "ignore": [{ "selector": ".a", "rule": "colors", "reason": "r" }] }', '"rule"'],
  ])('explains what is wrong in %s', (text, expected) => {
    expect(parseConfig(text, 'a.json', true).diagnostics.map((d) => d.message).join()).toContain(expected);
  });

  it('prints the help after a command', async () => {
    for (const command of ['audit', 'check']) {
      const { exit, out } = await run([command, '--help']);
      expect(exit).toBe(0);
      expect(out).toContain('Options of audit');
    }
  });

  it('refuses its options on another command', async () => {
    const { exit, out } = await run(['check', '--tap', '24']);
    expect(exit).toBe(2);
    expect(out).toContain('only works with "vernis audit"');
  });
});
