#!/usr/bin/env node
import { existsSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { cac } from 'cac';
import { hexOf } from './theme/color.js';
import type { Theme } from './theme/generate.js';
import { chromium, type Browser } from 'playwright';
import { build, prepare, type BuildResult } from './build.js';
import { runChecks } from './check/check.js';
import { AUDIT_RULES, readThreshold, TAP_AA, TAP_ADVISED, thresholds } from './check/audit.js';
import { auditRoot } from './check/pages.js';
import { CONFIG_FILE, DEFAULT_CONFIG, outputDir, parseConfig, type Config, type SchemeName } from './config.js';
import { fixLoop, type FixAttempt } from './fix/loop.js';
import { builtinSet } from './guarantees/values.js';
import { generateTheme } from './theme/generate.js';
import { DEFAULT_THEME } from './theme/params.js';
import { exitCode, formatJson, formatText, makeReport, MAX_DIAGNOSTICS, sortDiagnostics, type RelaxedEntry } from './report/report.js';
import type { Relaxed } from './guarantees/resolve.js';
import { diagnostic, type Diagnostic } from './schema/diagnostics.js';
import type { GuaranteeSet } from './guarantees/values.js';
import { createDir, IoError, readText, writeText } from './util/io.js';
import { isMain } from './util/main.js';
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
  init     start a project: config, main.vrn, index.html   [--hue N] [--mood M]
  build    compile .vrn to CSS                             [--minify]
  check    compile, render and verify guarantees           [--minify] [--pages …] [--screenshots <dir>] [--fix]
  audit    verify existing pages without .vrn source       --pages <url|glob>… [--screenshots <dir>]

Options of audit (no .vrn file needed):
  --contrast AA|AAA|N   contrast of the text (default: AA)
  --fits <min>..<max>   widths without horizontal overflow (default: 320..1920)
  --tap <px>            smallest tap target (default: error below 24, warning below 44)
  --text <px>           smallest text (default: 12)
  --schemes <list>      light, dark or light,dark (default: both)

Options:
  --config <file>       configuration file (default: ./vernis.config.json)
  --format text|json    report format (default: text)
  --strict              warnings fail too
  --max-errors <n>      diagnostics shown (default: 20)
  --pages <url|glob>    pages to check, replacing "pages" of the configuration (repeatable)
  --screenshots <dir>   save a full-page screenshot per page, width and scheme
  --fix                 check: apply the first fix, check again, repeat; a fix that does not help is undone
  --fix-html            with --fix, change the HTML pages too (only .vrn files otherwise)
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
  pages?: string | string[];
  screenshots?: string;
  fix?: boolean;
  fixHtml?: boolean;
  contrast?: string | number;
  fits?: string;
  tap?: string | number;
  text?: string | number;
  schemes?: string;
}

const MOODS = ['neutral', 'warm', 'cool', 'vivid', 'muted'];

const KNOWN_OPTIONS = new Set(['config', 'format', 'strict', 'maxErrors', 'max-errors', 'minify', 'hue', 'mood', 'pages', 'screenshots', 'fix', 'fixHtml', 'fix-html', ...AUDIT_RULES, 'schemes', 'help', 'h', 'version', 'v']);

/** Runs the CLI with the given arguments (without `node` and the script path) and returns the exit code. */
export async function runCli(args: readonly string[], io: CliIo): Promise<number> {
  const cli = cac('vernis');
  for (const option of ['--config <file>', '--format <format>', '--strict', '--max-errors <n>', '--minify', '--hue <n>', '--mood <mood>', '--pages <pages>', '--screenshots <dir>', '--fix', '--fix-html', '--contrast <level>', '--fits <range>', '--tap <px>', '--text <px>', '--schemes <list>']) {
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
  if (options['help' as keyof Options]) {
    io.out(USAGE);
    return EXIT_OK;
  }
  if (options.format !== undefined && options.format !== 'text' && options.format !== 'json') {
    io.err(`error: --format must be "text" or "json".\n`);
    return EXIT_USAGE;
  }
  if (options.maxErrors !== undefined && !/^[0-9]+$/.test(String(options.maxErrors))) {
    io.err(`error: --max-errors must be a whole number (0 or more), got "${String(options.maxErrors)}".\n`);
    return EXIT_USAGE;
  }
  if (options.fixHtml) options.fix = true;
  if (options.fix && command !== 'check') {
    io.err(`error: --fix only works with "vernis check".\n`);
    return EXIT_USAGE;
  }
  const auditOnly = [...AUDIT_RULES, 'schemes' as const].find((name) => options[name] !== undefined);
  if (auditOnly && command !== 'audit') {
    io.err(`error: --${auditOnly} only works with "vernis audit". With .vrn sources, thresholds go in \`defaults { ensures { … } }\`.\n`);
    return EXIT_USAGE;
  }
  try {
    return await run(command, options, parsed.args, io);
  } catch (error) {
    return report([failure(error, io)], options, io);
  }
}

function run(command: string, options: Options, args: readonly string[], io: CliIo): number | Promise<number> {
  switch (command) {
    case 'init':
      return init(options, io);
    case 'build':
      return runBuild(options, io);
    case 'check':
      return runCheck(options, pageArgs(options, args), io);
    default:
      return runAudit(options, pageArgs(options, args), io);
  }
}

/**
 * An exception as a diagnostic, so that the report keeps its format (valid JSON) and the exit code is
 * 2, never 1, the code of a violated guarantee (A-011): VRN900 for a file, VRN903 for a bug of Vernis.
 */
function failure(error: unknown, io: CliIo): Diagnostic {
  if (error instanceof IoError) {
    return diagnostic('VRN900', `Cannot ${error.action} ${relative(io.cwd, error.path).split(sep).join('/') || '.'}: ${error.message}. Check the paths of the configuration and of the command.`);
  }
  io.err(`${error instanceof Error ? (error.stack ?? error.message) : String(error)}\n`);
  return diagnostic('VRN903', `Internal error: ${(error instanceof Error ? error.message : String(error)).split('\n')[0]}. This is a bug of Vernis: please report it.`);
}

/** `--pages a --pages b c` → [a, b, c]; undefined when no page is given. */
function pageArgs(options: Options, rest: readonly string[]): string[] | undefined {
  const pages = [...(options.pages === undefined ? [] : Array.isArray(options.pages) ? options.pages : [options.pages]), ...rest].map(String);
  return pages.length > 0 ? pages : undefined;
}

function report(diagnostics: Diagnostic[], options: Options, io: CliIo, extra: Record<string, unknown> = {}): number {
  const maxErrors = options.maxErrors === undefined ? MAX_DIAGNOSTICS : Number(options.maxErrors);
  const result = makeReport(diagnostics, extra, maxErrors, options.strict ?? false);
  io.out(options.format === 'json' ? formatJson(result) : formatText(result));
  return exitCode(diagnostics, options.strict ?? false);
}

function loadConfig(options: Options, io: CliIo, forAudit = false): { config?: Config; dir: string; diagnostics: Diagnostic[] } {
  const path = resolve(io.cwd, options.config ?? CONFIG_FILE);
  const dir = dirname(path);
  // The report never depends on the machine: the path is relative to the current directory, with '/' (R-015).
  const shown = (relative(io.cwd, path) || CONFIG_FILE).split(sep).join('/');
  if (!existsSync(path)) {
    return { dir, diagnostics: [diagnostic('VRN900', `Configuration file not found: ${shown}. Run "vernis init" or pass --config <file>.`)] };
  }
  const { config, diagnostics } = parseConfig(readText(path)!, shown, forAudit);
  return config ? { config, dir, diagnostics } : { dir, diagnostics };
}

/** The brand color of the theme when no text was readable on it: what was asked, and what is used (D-073). */
function adjustedAccent(theme: Theme): { accent?: { asked: string; used: string } } {
  const asked = theme.imported ? undefined : theme.params.accent;
  const used = theme.light.surfaces.accent.bg;
  return asked && hexOf(asked) !== hexOf(used) ? { accent: { asked: hexOf(asked), used: hexOf(used) } } : {};
}

/** Builds and writes the CSS and the map next to `out`; no `extra` when nothing was written. */
function buildAndWrite(config: Config, dir: string, options: Options): { result: BuildResult; extra?: Record<string, unknown> } {
  const result = build(config, { readFile: (path) => readText(join(dir, path)) }, { minify: options.minify ?? false });
  if (result.css === undefined || result.map === undefined) return { result };
  const out = join(dir, config.out);
  writeText(out, result.css);
  writeText(join(dir, outputDir(config), 'vernis.map.json'), `${JSON.stringify(result.map, null, 2)}\n`);
  const raw = { blocks: result.map.raw.length, lines: result.map.raw.reduce((sum, r) => sum + r.lines, 0) };
  return { result, extra: { out: config.out, bytes: Buffer.byteLength(result.css), raw, relaxed: relaxedEntries(result.guarantees?.relaxed ?? []), ...(result.theme ? adjustedAccent(result.theme) : {}) } };
}

/** Relaxed guarantees and their reasons, in source order (docs/03 §1). */
export function relaxedEntries(relaxed: readonly Relaxed[]): RelaxedEntry[] {
  return relaxed.map((r) => ({ rule: r.rule, owner: r.owner, reason: r.reason, source: { file: r.span.file, line: r.span.start.line, col: r.span.start.col } }));
}

function runBuild(options: Options, io: CliIo): number {
  const { config, dir, diagnostics } = loadConfig(options, io);
  if (!config) return report(diagnostics, options, io);
  const { result, extra } = buildAndWrite(config, dir, options);
  return report(result.diagnostics, options, io, extra);
}

/** The folder of `--screenshots`, created before the browser starts: a wrong path is not a page failure. */
function screenshotDir(options: Options, io: CliIo): { screenshots?: string } {
  if (!options.screenshots) return {};
  const screenshots = resolve(io.cwd, options.screenshots);
  createDir(screenshots);
  return { screenshots };
}

const SIGNALS = ['SIGINT', 'SIGTERM'] as const;

async function runCheck(options: Options, pages: string[] | undefined, io: CliIo): Promise<number> {
  const { config, dir, diagnostics } = loadConfig(options, io);
  if (!config) return report(diagnostics, options, io);
  const shots = screenshotDir(options, io);
  // `--fix` checks several times: every round shares one browser, started when a round needs it.
  let browser: Browser | undefined;
  let last: { diagnostics: Diagnostic[]; summary: Record<string, unknown> | undefined; checked: boolean } | undefined;
  const evaluate = async (render: boolean): Promise<Diagnostic[]> => {
    const { result, extra } = buildAndWrite(config, dir, options);
    const { css, map, nodes, theme, guarantees } = result;
    if (!render || !extra || css === undefined || !map || !nodes || !theme || !guarantees || exitCode(result.diagnostics) === EXIT_USAGE) {
      last = { diagnostics: result.diagnostics, summary: extra, checked: false };
    } else {
      // Without `--fix`, or when Chromium cannot start, `runChecks` starts it and reports the failure (VRN902).
      if (options.fix) browser ??= await chromium.launch().catch(() => undefined);
      const checked = await runChecks({ config, configDir: dir, ...(pages ? { pages } : {}), ...shots, compiled: { css, map, nodes, theme, guarantees }, ...(browser ? { browser } : {}) });
      last = { diagnostics: [...result.diagnostics, ...checked.diagnostics], summary: { ...extra, ...checked.summary }, checked: true };
    }
    return sortDiagnostics(last.diagnostics);
  };
  const fixes: FixAttempt[] = [];
  // Ctrl+C during a trial: the sources get their text back before the process ends (A-025).
  let undo: (() => void) | undefined;
  const interrupted = (signal: NodeJS.Signals): void => {
    try {
      undo?.();
    } finally {
      process.exit(signal === 'SIGINT' ? 130 : 143);
    }
  };
  try {
    if (options.fix) {
      // Before Chromium starts: Playwright also listens to these signals, and exits.
      for (const signal of SIGNALS) process.on(signal, interrupted);
      const files = { read: (file: string) => readText(join(dir, file)) ?? '', write: (file: string, text: string) => writeText(join(dir, file), text), html: options.fixHtml ?? false, strict: options.strict ?? false, attempts: fixes, onTrial: (u: typeof undo) => void (undo = u) };
      // The static rules first: they need no browser.
      for (const render of [false, true]) await fixLoop({ ...files, evaluate: () => evaluate(render) });
      // The last round may have been undone: the report describes the files as they are.
      if (fixes.at(-1)?.kept === false) await evaluate(true);
    } else {
      await evaluate(true);
    }
  } catch (error) {
    // The fixes kept before the failure are in the files: the report lists them.
    return report([failure(error, io)], options, io, options.fix ? { fixes } : {});
  } finally {
    for (const signal of SIGNALS) process.off(signal, interrupted);
    await browser?.close().catch(() => undefined);
  }
  const { diagnostics: all, checked } = last!;
  const summary = options.fix ? { ...last!.summary, fixes } : last!.summary;
  if (checked) writeText(join(dir, outputDir(config), 'vernis-report.json'), formatJson(makeReport(all, summary, Infinity, options.strict ?? false)));
  return report(all, options, io, summary);
}

async function runAudit(options: Options, pages: string[] | undefined, io: CliIo): Promise<number> {
  // The configuration is optional: without one, pages are resolved from the current directory.
  const explicit = options.config !== undefined || existsSync(resolve(io.cwd, CONFIG_FILE));
  let config: Config = { ...DEFAULT_CONFIG };
  let dir = io.cwd;
  if (explicit) {
    const loaded = loadConfig(options, io, true);
    if (!loaded.config) return report(loaded.diagnostics, options, io);
    config = loaded.config;
    dir = loaded.dir;
  }
  if (!pages && config.pages.length === 0) {
    return report([diagnostic('VRN900', 'vernis audit needs pages: pass --pages <url|glob>… or set "pages" in the configuration.')], options, io);
  }
  if (pages || !explicit) {
    // The configuration's "root" serves its own pages; pages given to audit outside it (an existing
    // site next to the project) are served from their common directory (D-057).
    const root = auditRoot(pages ?? config.pages, dir, config.root);
    if (root) config = { ...config, root };
  }
  const rules = auditRules(explicit ? config : undefined, dir);
  if ('stopped' in rules) return report(rules.stopped, options, io);
  // Options win over the keys of the configuration, which win over the `.vrn` rules.
  const chosen = { ...config.audit?.set };
  for (const rule of AUDIT_RULES) {
    if (options[rule] === undefined) continue;
    const read = readThreshold(rule, options[rule]);
    if (typeof read === 'string') return report([diagnostic('VRN900', `--${rule} must be ${read}.`)], options, io);
    Object.assign(chosen, read);
  }
  if (options.schemes !== undefined) {
    const schemes = String(options.schemes).split(',').map((s) => s.trim());
    if (!schemes.every((s): s is SchemeName => s === 'light' || s === 'dark') || new Set(schemes).size !== schemes.length) {
      return report([diagnostic('VRN900', '--schemes must be light, dark or light,dark.')], options, io);
    }
    config = { ...config, schemes };
  }
  // Nobody asked for a tap size: WCAG AA is required, and the comfortable size advised.
  const advises = !chosen.tap && !rules.set.tap?.span;
  const set: GuaranteeSet = { ...rules.set, ...(advises ? { tap: { value: TAP_AA, label: `tap >= ${TAP_AA}px` } } : {}), ...chosen };
  const checked = await runChecks({
    config,
    configDir: dir,
    ...(pages ? { pages } : {}),
    ...screenshotDir(options, io),
    auditSet: set,
    ...(advises ? { tapAdvised: TAP_ADVISED } : {}),
    ...(config.audit ? { ignore: config.audit.ignore } : {}),
  });
  return report(checked.diagnostics, options, io, { rules: rules.from, thresholds: thresholds(set, advises ? TAP_ADVISED : undefined), ...checked.summary });
}

/**
 * Guarantees applied by `vernis audit` to every element (docs/05 §6): with a configuration whose
 * entry exists, the `defaults` and the measurable `policy` values of the program (no CSS is
 * injected); otherwise the built-in set with the default theme. `from` is reported in the summary.
 */
function auditRules(config: Config | undefined, dir: string): { set: GuaranteeSet; from: string } | { stopped: Diagnostic[] } {
  if (config?.entry && existsSync(join(dir, config.entry))) {
    const prepared = prepare(config, { readFile: (path) => readText(join(dir, path)) });
    // Source-only diagnostics (warnings, static rules) do not apply to an audit; errors that stop the pipeline do.
    if (prepared.stopped || !prepared.guarantees) return { stopped: prepared.diagnostics.filter((d) => d.severity === 'error') };
    return { set: prepared.guarantees.base, from: config.entry };
  }
  return { set: builtinSet(generateTheme(DEFAULT_THEME).theme), from: 'built-in' };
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
  writeText(configPath, `${JSON.stringify(config, null, 2)}\n`);
  writeText(entryPath, starter(hue, mood));
  // A starter page, so that the first `check` renders something; only in a folder without pages,
  // where the `*.html` of the configuration would find nothing (VRN901).
  const hasPage = readdirSync(io.cwd).some((name) => name.toLowerCase().endsWith('.html'));
  if (!hasPage) writeText(join(io.cwd, 'index.html'), STARTER_PAGE);
  const created = hasPage ? `${CONFIG_FILE} and style/main.vrn` : `${CONFIG_FILE}, style/main.vrn and index.html`;
  io.out(`Created ${created}. Next: run "vernis check", then write your components and pages.\n`);
  return EXIT_OK;
}

const STARTER_PAGE = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Vernis</title>
  <link rel="stylesheet" href="dist/vernis.css">
</head>
<body>
  <main class="v-shell">
    <h1>Hello</h1>
    <p>Classes come from style/main.vrn: component <code>shell</code> is <code>v-shell</code>, its part <code>title</code> would be <code>v-shell__title</code>.</p>
    <a class="v-button" href="#">Get started</a>
  </main>
</body>
</html>
`;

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

if (isMain(import.meta.url)) {
  runCli(process.argv.slice(2), {
    out: (text) => process.stdout.write(text),
    err: (text) => process.stderr.write(text),
    cwd: process.cwd(),
  }).then((code) => {
    process.exitCode = code;
  });
}
