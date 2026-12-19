#!/usr/bin/env node
import { pathToFileURL } from 'node:url';
import { VERSION } from './version.js';

export interface CliIo {
  out: (text: string) => void;
  err: (text: string) => void;
}

/** Exit codes, see docs/04 §6. */
export const EXIT_OK = 0;
export const EXIT_GUARANTEES = 1;
export const EXIT_USAGE = 2;

const USAGE = `vernis ${VERSION}

Usage: vernis <command> [options]

Commands (available from the milestone in parentheses):
  init     create vernis.config.json and style/main.vrn (J3)
  build    compile .vrn to CSS (J3)
  check    compile, render and verify guarantees (J5)
  audit    verify existing pages without .vrn source (J5)

Options:
  --version   print the version
  --help      print this help
`;

/** Runs the CLI with the given arguments (without `node` and the script path) and returns the exit code. */
export function runCli(args: readonly string[], io: CliIo): number {
  const [first] = args;
  if (first === undefined || first === '--help' || first === '-h') {
    io.out(USAGE);
    return EXIT_OK;
  }
  if (first === '--version' || first === '-v') {
    io.out(`${VERSION}\n`);
    return EXIT_OK;
  }
  io.err(`error: command "${first}" is not implemented yet. Run "vernis --help".\n`);
  return EXIT_USAGE;
}

const invokedDirectly = process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;
if (invokedDirectly) {
  process.exitCode = runCli(process.argv.slice(2), {
    out: (text) => process.stdout.write(text),
    err: (text) => process.stderr.write(text),
  });
}
