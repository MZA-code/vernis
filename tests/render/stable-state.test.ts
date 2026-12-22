import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { runCli, type CliIo } from '../../src/cli.js';
import { checkDir } from './helpers.js';

const temps: string[] = [];
afterAll(() => {
  for (const dir of temps.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function temp(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), 'vernis-check-'));
  temps.push(dir);
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(dir, path, '..'), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  return dir;
}

const page = (body: string, head = '<link rel="stylesheet" href="/dist/vernis.css">') => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>T</title>${head}</head><body>${body}</body></html>`;

function capture(cwd: string): CliIo & { stdout: string } {
  const io = { stdout: '', cwd, out: (t: string) => void (io.stdout += t), err: (t: string) => void (io.stdout += t) };
  return io;
}

describe.concurrent('stable state (D-051)', { timeout: 180_000 }, () => {
  it('measures the stable state: the starter of vernis init, injected or linked, never gives a VRN500 (R-001)', async () => {
    const dir = temp({});
    expect(await runCli(['init'], capture(dir))).toBe(0);
    // `interactive` puts a transition on the colors of the accent button: the measures must not
    // depend on when the CSS arrives (injected without a link, or linked) nor on the run.
    writeFileSync(join(dir, 'injected.html'), page('<main class="v-shell"><button class="v-button">Buy now</button></main>', ''));
    writeFileSync(
      join(dir, 'linked.html'),
      `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>T</title><link rel="stylesheet" href="dist/vernis.css"></head><body><main class="v-shell"><button class="v-button">Buy now</button></main></body></html>`,
    );
    for (let run = 0; run < 5; run++) {
      const result = await checkDir(dir, { viewports: [320, 1024] });
      expect(result.diagnostics.map((d) => [d.code, d.source?.file])).toEqual([['VRN407', 'injected.html']]);
      // The starter page written by `init` (index.html) is checked too.
      expect(result.summary).toMatchObject({ pages: 3, schemes: ['light', 'dark'] });
    }
  });

  it("finishes the page's own transitions and animations before measuring (R-001)", async () => {
    const dir = temp({
      'vernis.config.json': JSON.stringify({ entry: 'main.vrn', pages: ['index.html'], viewports: [1024] }),
      'main.vrn': 'page { surface base; text m }\nbutton { pad x l y s; text m medium; surface accent; interactive }\n',
      // A fade-in that starts transparent, and an infinite blink to a pale color: neither is the stable state.
      'index.html': `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>T</title><link rel="stylesheet" href="dist/vernis.css"><style>
        @keyframes fade { from { opacity: 0.1 } }
        @keyframes blink { 50% { color: #f0f0f0 } }
        .v-button { animation: fade 3s, blink 0.4s infinite; }
      </style></head><body><button class="v-button">Buy now</button></body></html>`,
    });
    for (let run = 0; run < 3; run++) expect((await checkDir(dir)).diagnostics).toEqual([]);
  });
});
