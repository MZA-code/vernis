/** The compiled CLI, run as a process through a link, as npm does (A-001). */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { VERSION } from '../../src/version.js';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
/** Under node_modules, so that the compiled files find their dependencies. */
const OUT = join(ROOT, 'node_modules/.cache/vernis-bin-test');

let dir = '';
beforeAll(() => {
  const tsc = spawnSync(process.execPath, [join(ROOT, 'node_modules/typescript/bin/tsc'), '-p', 'tsconfig.build.json', '--outDir', OUT], { cwd: ROOT, encoding: 'utf8' });
  if (tsc.status !== 0) throw new Error(tsc.stdout + tsc.stderr);
  dir = mkdtempSync(join(tmpdir(), 'vernis-bin-'));
  // A junction on Windows (what `npm link` creates), a symbolic link elsewhere.
  symlinkSync(OUT, join(dir, 'linked'), 'junction');
}, 60_000);
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const run = (script: string, ...args: string[]) => {
  const { status, stdout } = spawnSync(process.execPath, [script, ...args], { cwd: dir, encoding: 'utf8' });
  return { status, stdout };
};

describe('dist/cli.js as a process', { timeout: 30_000 }, () => {
  it.each(['real path', 'link'])('answers through its %s', (kind) => {
    const script = kind === 'link' ? join(dir, 'linked/cli.js') : join(OUT, 'cli.js');
    expect(run(script, '--version')).toEqual({ status: 0, stdout: `${VERSION}\n` });
    const check = run(script, 'check');
    expect(check.status).toBe(2);
    expect(check.stdout).toContain('VRN900');
  });

  it.skipIf(process.platform === 'win32')('answers through a link to the file, as in node_modules/.bin', () => {
    symlinkSync(join(OUT, 'cli.js'), join(dir, 'vernis'));
    expect(run(join(dir, 'vernis'), '--version').stdout).toBe(`${VERSION}\n`);
  });
});
