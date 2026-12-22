/** `check --fix` interrupted during a trial (A-025). In its own file: the signal also reaches Playwright. */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, expect, it, vi } from 'vitest';
import { runCli } from '../../src/cli.js';

const dir = mkdtempSync(join(tmpdir(), 'vernis-interrupt-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

it('gives the source its text back on Ctrl+C', { timeout: 60_000 }, async () => {
  const source = 'page { surface base; text m }\nbutton { surface accent; text s; interactive }\n';
  const path = join(dir, 'main.vrn');
  writeFileSync(path, source);
  writeFileSync(join(dir, 'index.html'), '<!doctype html><title>T</title><link rel="stylesheet" href="dist/vernis.css"><button class="v-button">Go</button>');
  // The wait keeps every check long enough to interrupt it.
  writeFileSync(join(dir, 'vernis.config.json'), JSON.stringify({ entry: 'main.vrn', pages: ['index.html'], viewports: [1024], schemes: ['light'], waitFor: 1500 }));
  const seen: string[] = [];
  const exit = vi.spyOn(process, 'exit').mockImplementation(((code: number) => {
    seen.push(`${code} ${readFileSync(path, 'utf8') === source}`);
  }) as never);
  try {
    const run = runCli(['check', '--fix'], { cwd: dir, out: () => undefined, err: () => undefined });
    await vi.waitFor(() => expect(readFileSync(path, 'utf8')).not.toBe(source), { timeout: 30_000, interval: 20 });
    process.emit('SIGINT', 'SIGINT');
    expect(seen[0]).toBe('130 true');
    await run;
  } finally {
    exit.mockRestore();
  }
});
