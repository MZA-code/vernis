#!/usr/bin/env node
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { cac } from 'cac';
import { build } from './build.js';
import { CONFIG_FILE, outputDir, parseConfig, type Config } from './config.js';
import { exitCode, formatJson, formatText, makeReport } from './report/report.js';
import { diagnostic, type Diagnostic } from './schema/diagnostics.js';
import { VERSION } from './version.js';

export interface CliIo {
  out: (text: string) => void;
  err: (text: string) => void;
  /** Directory the command runs in. */
  cwd: string;
}

/** Exit codes, see docs/04 §6. */
export const EXIT_OK = 0;
export const EXIT_GUARANTEES = 1;
export const EXIT_USAGE = 2;

const USAGE = `vernis ${VERSION}

Usage: vernis <command> [options]

Commands:
  init     create vernis.config.json and style/main.vrn   [--hue N] [--mood M]
  build    compile .vrn to CSS                             [--minify]
  check    compile, render and verify guarantees           (milestone J5)
  audit    verify existing pages without .vrn source       (milestone J5)

Options:
  --config <file>     configuration file (default: ./vernis.config.json)
  --format text|json  report format (default: text)
  --strict            warnings fail too
  --max-errors <n>    diagnostics shown (default: 20)
  --version, --help
`;

interface Options {
  config?: string;
  format?: string;
  strict?: boolean;
  maxErrors?: number | string;
  minify?: boolean;
  hue?: number | string;
  mood?: string;
}

const MOODS = ['neutral', 'warm', 'cool', 'vivid', 'muted'];

const KNOWN_OPTIONS = new Set(['config', 'format', 'strict', 'maxErrors', 'max-errors', 'minify', 'hue', 'mood', 'help', 'h', 'version', 'v']);

/** Runs the CLI with the given arguments (without `node` and the script path) and returns the exit code. */
export async function runCli(args: readonly string[], io: CliIo): Promise<number> {
  const cli = cac('vernis');
  for (const option of ['--config <file>', '--format <format>', '--strict', '--max-errors <n>', '--minify', '--hue <n>', '--mood <mood>']) {
    cli.option(option, '');
  }
  for (const name of ['init', 'build', 'check', 'audit']) cli.command(name, '');
  let parsed: { args: readonly string[]; options: Options };
  try {
    parsed = cli.parse(['node', 'vernis', ...args], { run: false }) as unknown as typeof parsed;
  } catch (error) {
    io.err(`error: ${(error as Error).message}\n`);
    return EXIT_USAGE;
  }
  const options = parsed.options;
  const command = cli.matchedCommandName;
  const unknown = Object.keys(options).filter((key) => key !== '--' && !KNOWN_OPTIONS.has(key));
  if (unknown.length > 0) {
    io.err(`error: unknown option ${unknown.map((key) => (key.length === 1 ? `-${key}` : `--${key}`)).join(', ')}. Run "vernis --help".\n`);
    return EXIT_USAGE;
  }

  if (options['version' as keyof Options] && !command) {
    io.out(`${VERSION}\n`);
    return EXIT_OK;
  }
  if (!command) {
    if (parsed.args[0] && !options['help' as keyof Options]) {
      io.err(`error: unknown command "${parsed.args[0]}". Run "vernis --help".\n`);
      return EXIT_USAGE;
    }
    io.out(USAGE);
    return EXIT_OK;
  }
  if (options.format !== undefined && options.format !== 'text' && options.format !== 'json') {
    io.err(`error: --format must be "text" or "json".\n`);
    return EXIT_USAGE;
  }
  switch (command) {
    case 'init':
      return init(options, io);
    case 'build':
      return runBuild(options, io);
    default:
      io.err(`error: "vernis ${command}" is not available yet (milestone J5).\n`);
      return EXIT_USAGE;
  }
}

function report(diagnostics: Diagnostic[], options: Options, io: CliIo, extra: Record<string, unknown> = {}): number {
  const maxErrors = options.maxErrors === undefined ? 20 : Number(options.maxErrors);
  const result = makeReport(diagnostics, extra, Number.isFinite(maxErrors) && maxErrors >= 0 ? maxErrors : 20, options.strict ?? false);
  io.out(options.format === 'json' ? formatJson(result) : formatText(result));
  return exitCode(diagnostics, options.strict ?? false);
}

function loadConfig(options: Options, io: CliIo): { config?: Config; dir: string; diagnostics: Diagnostic[] } {
  const path = resolve(io.cwd, options.config ?? CONFIG_FILE);
  const dir = dirname(path);
  if (!existsSync(path)) {
    return { dir, diagnostics: [diagnostic('VRN900', `Configuration file not found: ${path}. Run "vernis init" or pass --config <file>.`)] };
  }
  const { config, diagnostics } = parseConfig(readFileSync(path, 'utf8'), path);
  return config ? { config, dir, diagnostics } : { dir, diagnostics };
}

function runBuild(options: Options, io: CliIo): number {
  const { config, dir, diagnostics } = loadConfig(options, io);
  if (!config) return report(diagnostics, options, io);
  const result = build(config, { readFile: (path) => readText(join(dir, path)) }, { minify: options.minify ?? false });
  if (result.css === undefined || result.map === undefined) return report(result.diagnostics, options, io);
  const out = join(dir, config.out);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, result.css);
  writeFileSync(join(dir, outputDir(config), 'vernis.map.json'), `${JSON.stringify(result.map, null, 2)}\n`);
  const raw = { blocks: result.map.raw.length, lines: result.map.raw.reduce((sum, r) => sum + r.lines, 0) };
  return report(result.diagnostics, options, io, { out: config.out, bytes: Buffer.byteLength(result.css), raw });
}

function readText(path: string): string | undefined {
  return existsSync(path) ? readFileSync(path, 'utf8') : undefined;
}

function init(options: Options, io: CliIo): number {
  const hue = options.hue === undefined ? 250 : Number(options.hue);
  const mood = options.mood ?? 'neutral';
  const problems: Diagnostic[] = [];
  if (!Number.isFinite(hue) || hue < 0 || hue > 360) problems.push(diagnostic('VRN900', '--hue must be a number from 0 to 360.'));
  if (!MOODS.includes(mood)) problems.push(diagnostic('VRN900', `--mood must be one of: ${MOODS.join(', ')}.`));
  const configPath = join(io.cwd, CONFIG_FILE);
  const entryPath = join(io.cwd, 'style', 'main.vrn');
  for (const path of [configPath, entryPath]) {
    if (existsSync(path)) problems.push(diagnostic('VRN900', `${path} already exists: vernis init never overwrites files.`));
  }
  if (problems.length > 0) return report(problems, options, io);

  const config = { entry: 'style/main.vrn', out: 'dist/vernis.css', mode: 'create', pages: ['*.html'] };
  writeFileSync(configPath, `${JSON.stringify(config, null, 2)}\n`);
  mkdirSync(dirname(entryPath), { recursive: true });
  writeFileSync(entryPath, starter(hue, mood));
  io.out(`Created ${CONFIG_FILE} and style/main.vrn. Next: write your components, then run "vernis build".\n`);
  return EXIT_OK;
}

function starter(hue: number, mood: string): string {
  return `theme {
  hue ${hue}
  mood ${mood}
  contrast AA
  scheme auto
}

page { surface base; text m }

shell { center max 72rem pad m }

button {
  row gap xs align center
  pad x l y s
  radius full
  text m medium
  surface accent
  interactive
  state hover { lift }
}
`;
}

const invokedDirectly = process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;
if (invokedDirectly) {
  runCli(process.argv.slice(2), {
    out: (text) => process.stdout.write(text),
    err: (text) => process.stderr.write(text),
    cwd: process.cwd(),
  }).then((code) => {
    process.exitCode = code;
  });
}
