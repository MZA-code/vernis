import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { EXIT_OK, EXIT_USAGE, runCli, type CliIo } from '../../src/cli.js';
import { VERSION } from '../../src/version.js';

function capture(): CliIo & { stdout: string; stderr: string } {
  const io = {
    stdout: '',
    stderr: '',
    out: (text: string) => {
      io.stdout += text;
    },
    err: (text: string) => {
      io.stderr += text;
    },
  };
  return io;
}

describe('cli', () => {
  it('prints the version', () => {
    const io = capture();
    expect(runCli(['--version'], io)).toBe(EXIT_OK);
    expect(io.stdout).toBe(`${VERSION}\n`);
  });

  it('prints usage without arguments', () => {
    const io = capture();
    expect(runCli([], io)).toBe(EXIT_OK);
    expect(io.stdout).toContain('Usage: vernis <command>');
  });

  it('rejects unknown commands with exit code 2', () => {
    const io = capture();
    expect(runCli(['nope'], io)).toBe(EXIT_USAGE);
    expect(io.stderr).toContain('"nope"');
  });
});

describe('version', () => {
  it('matches package.json', () => {
    const pkg = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')) as { version: string };
    expect(VERSION).toBe(pkg.version);
  });
});
