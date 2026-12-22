import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { EXIT_OK, EXIT_USAGE, runCli, type CliIo } from '../../src/cli.js';
import { VERSION } from '../../src/version.js';

let dir = '';

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'vernis-cli-'));
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

function capture(): CliIo & { stdout: string; stderr: string } {
  const io = {
    stdout: '',
    stderr: '',
    cwd: dir,
    out: (text: string) => {
      io.stdout += text;
    },
    err: (text: string) => {
      io.stderr += text;
    },
  };
  return io;
}

function write(path: string, text: string): void {
  mkdirSync(join(dir, path, '..'), { recursive: true });
  writeFileSync(join(dir, path), text);
}

describe('cli', () => {
  it('prints the version', async () => {
    const io = capture();
    expect(await runCli(['--version'], io)).toBe(EXIT_OK);
    expect(io.stdout).toBe(`${VERSION}\n`);
  });

  it('prints usage without arguments', async () => {
    const io = capture();
    expect(await runCli([], io)).toBe(EXIT_OK);
    expect(io.stdout).toContain('Usage: vernis <command>');
  });

  it('rejects unknown commands with exit code 2', async () => {
    const io = capture();
    expect(await runCli(['nope'], io)).toBe(EXIT_USAGE);
    expect(io.stderr).toContain('"nope"');
  });

  it('rejects unknown options with exit code 2', async () => {
    const io = capture();
    expect(await runCli(['build', '--minfy'], io)).toBe(EXIT_USAGE);
    expect(io.stderr).toContain('--minfy');
  });
});

describe('vernis init', () => {
  it('creates a config and a starter file that builds', async () => {
    const io = capture();
    expect(await runCli(['init', '--hue', '28', '--mood', 'warm'], io)).toBe(EXIT_OK);
    expect(readFileSync(join(dir, 'style/main.vrn'), 'utf8')).toContain('hue 28\n  mood warm');
    expect(readFileSync(join(dir, 'index.html'), 'utf8')).toContain('<a class="v-button"');
    const build = capture();
    expect(await runCli(['build', '--format', 'json'], build)).toBe(EXIT_OK);
    expect(JSON.parse(build.stdout)).toMatchObject({ ok: true, summary: { errors: 0, out: 'dist/vernis.css' } });
    expect(existsSync(join(dir, 'dist/vernis.css'))).toBe(true);
    expect(existsSync(join(dir, 'dist/vernis.map.json'))).toBe(true);
  });

  it('writes the starter page only in a folder without pages', async () => {
    write('about.html', '<p>About</p>');
    const io = capture();
    expect(await runCli(['init'], io)).toBe(EXIT_OK);
    expect(existsSync(join(dir, 'index.html'))).toBe(false);
    expect(io.stdout).toContain('Created vernis.config.json and style/main.vrn.');
  });

  it('never overwrites files', async () => {
    write('vernis.config.json', '{}');
    const io = capture();
    expect(await runCli(['init'], io)).toBe(EXIT_USAGE);
    expect(io.stdout).toContain('already exists');
    expect(readFileSync(join(dir, 'vernis.config.json'), 'utf8')).toBe('{}');
  });

  it('checks --mood', async () => {
    const io = capture();
    expect(await runCli(['init', '--mood', 'happy'], io)).toBe(EXIT_USAGE);
    expect(io.stdout).toContain('VRN900');
  });
});

describe('vernis build', () => {
  it('reports a missing config with VRN900 and exit code 2', async () => {
    const io = capture();
    expect(await runCli(['build'], io)).toBe(EXIT_USAGE);
    expect(io.stdout).toContain('VRN900');
  });

  it('reports syntax errors in JSON, with the position and exit code 2', async () => {
    write('vernis.config.json', JSON.stringify({ entry: 'main.vrn', out: 'out/site.css' }));
    write('main.vrn', 'card {\n  pad huge\n}\n');
    const io = capture();
    expect(await runCli(['build', '--format', 'json'], io)).toBe(EXIT_USAGE);
    const report = JSON.parse(io.stdout) as { ok: boolean; diagnostics: { code: string; source: { file: string; line: number } }[] };
    expect(report.ok).toBe(false);
    expect(report.diagnostics[0]).toMatchObject({ code: 'VRN201', source: { file: 'main.vrn', line: 2 } });
    expect(existsSync(join(dir, 'out/site.css'))).toBe(false);
  });

  it('writes the CSS and the map next to `out`, paths relative to the config', async () => {
    write('site/vernis.config.json', JSON.stringify({ entry: 'style/main.vrn', out: 'out/site.css' }));
    write('site/style/main.vrn', 'use "./card.vrn"\n');
    write('site/style/card.vrn', 'card { pad m }\n');
    const io = capture();
    expect(await runCli(['build', '--config', 'site/vernis.config.json'], io)).toBe(EXIT_OK);
    const map = JSON.parse(readFileSync(join(dir, 'site/out/vernis.map.json'), 'utf8')) as { classes: Record<string, { file: string }> };
    expect(map.classes['v-card']).toMatchObject({ file: 'style/card.vrn', line: 1, col: 1 });
    expect(readFileSync(join(dir, 'site/out/site.css'), 'utf8')).toContain('.v-card {');
  });

  it('minifies on request', async () => {
    write('vernis.config.json', JSON.stringify({ entry: 'main.vrn' }));
    write('main.vrn', 'card { pad m }\n');
    expect(await runCli(['build', '--minify'], capture())).toBe(EXIT_OK);
    const css = readFileSync(join(dir, 'dist/vernis.css'), 'utf8');
    expect(css).toContain('.v-card{padding:var(--v-space-m)}');
  });
});

describe('files that cannot be read or written (A-011)', () => {
  it('reports an entry that is a folder with VRN900, exit code 2 and valid JSON', async () => {
    write('vernis.config.json', JSON.stringify({ entry: 'style' }));
    write('style/main.vrn', 'card { pad m }\n');
    const io = capture();
    expect(await runCli(['build', '--format', 'json'], io)).toBe(EXIT_USAGE);
    const report = JSON.parse(io.stdout) as { ok: boolean; diagnostics: { code: string; message: string }[] };
    expect(report.ok).toBe(false);
    expect(report.diagnostics).toMatchObject([{ code: 'VRN900', message: expect.stringContaining('Cannot read style: it is a folder') as string }]);
  });

  it('reports an output folder that is a file', async () => {
    write('vernis.config.json', JSON.stringify({ entry: 'main.vrn' }));
    write('main.vrn', 'card { pad m }\n');
    write('dist', 'not a folder');
    const io = capture();
    expect(await runCli(['build'], io)).toBe(EXIT_USAGE);
    expect(io.stdout).toContain('VRN900');
    expect(io.stdout).toContain('Cannot create dist');
  });

  it('warns when `out` leaves the project (VRN213, A-014)', async () => {
    write('p/vernis.config.json', JSON.stringify({ entry: 'main.vrn', out: '../escaped/vernis.css' }));
    write('p/main.vrn', 'card { pad m }\n');
    const io = capture();
    expect(await runCli(['build', '--config', 'p/vernis.config.json'], io)).toBe(EXIT_OK);
    expect(io.stdout).toContain('warning VRN213');
    expect(io.stdout).toContain('../escaped/vernis.css');
  });
});

describe('version', () => {
  it('matches package.json', () => {
    const pkg = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')) as { version: string };
    expect(VERSION).toBe(pkg.version);
  });
});
