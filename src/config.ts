/** Configuration file (docs/04 §7). */
import { posix } from 'node:path';
import { AUDIT_RULES, readIgnore, readThreshold, type AuditRule, type AuditSettings } from './check/audit.js';
import { diagnostic, type Diagnostic } from './schema/diagnostics.js';

export type Mode = 'create' | 'integrate';
export type SchemeName = 'light' | 'dark';

export interface Config {
  /** Paths below are relative to this directory (the config file's), with `/` separators. */
  entry: string;
  out: string;
  mode: Mode;
  prefix: string;
  root: string;
  pages: string[];
  viewports: number[];
  viewportHeight: number;
  /** Undefined: derived from the theme `scheme` (create) or `["light"]` (integrate). */
  schemes: SchemeName[] | undefined;
  inject: boolean;
  /** CSS selector or delay (ms) awaited before the measures, for a page rendered by JavaScript. */
  waitFor: string | number | undefined;
  /** Keys that only `vernis audit` reads: `contrast`, `fits`, `tap`, `text`, `ignore` (D-095). */
  audit?: AuditSettings;
}

export const CONFIG_FILE = 'vernis.config.json';

export const DEFAULT_CONFIG: Omit<Config, 'entry'> & { entry: string } = {
  entry: '',
  out: 'dist/vernis.css',
  mode: 'create',
  prefix: 'v-',
  root: '.',
  pages: [],
  viewports: [320, 375, 768, 1024, 1440, 1920],
  viewportHeight: 800,
  schemes: undefined,
  inject: true,
  waitFor: undefined,
};

type Check = (value: unknown) => string | undefined;

const isString: Check = (v) => (typeof v === 'string' && v.length > 0 ? undefined : 'a non-empty string');
const relativePath: Check = (v) =>
  isString(v) ?? (posix.isAbsolute(String(v).replace(/\\/g, '/')) || /^[A-Za-z]:/.test(String(v)) ? 'a path relative to the config file' : undefined);
const positiveInt = (v: unknown) => typeof v === 'number' && Number.isInteger(v) && v > 0;

const KEYS: Record<Exclude<keyof Config, 'audit'>, Check> = {
  entry: relativePath,
  out: (v) => relativePath(v) ?? (String(v).endsWith('.css') ? undefined : 'a path ending in .css'),
  mode: (v) => (v === 'create' || v === 'integrate' ? undefined : '"create" or "integrate"'),
  prefix: (v) => (typeof v === 'string' && /^[a-z][a-z0-9-]*$/.test(v) ? undefined : 'a lowercase class prefix such as "v-"'),
  root: relativePath,
  pages: (v) => (Array.isArray(v) && v.every((p) => typeof p === 'string' && p.length > 0) ? undefined : 'a list of globs or URLs'),
  viewports: (v) => (Array.isArray(v) && v.length > 0 && v.every(positiveInt) ? undefined : 'a non-empty list of widths in px'),
  viewportHeight: (v) => (positiveInt(v) ? undefined : 'a height in px'),
  schemes: (v) =>
    Array.isArray(v) && v.length > 0 && v.every((s) => s === 'light' || s === 'dark') && new Set(v).size === v.length
      ? undefined
      : 'a list of "light" and/or "dark"',
  inject: (v) => (typeof v === 'boolean' ? undefined : 'true or false'),
  waitFor: (v) => ((typeof v === 'string' && v.trim().length > 0) || (positiveInt(v) && (v as number) <= 30_000) ? undefined : 'a CSS selector or a delay in ms (1 to 30000)'),
};

export interface ConfigResult {
  config?: Config;
  diagnostics: Diagnostic[];
}

/**
 * Parses and validates the text of a config file. `file` is only used in messages.
 * Unknown keys, wrong types and absolute paths are VRN900 errors. With `forAudit`, `entry` is optional
 * and the keys of the audit are read; elsewhere they are refused, rather than ignored in silence.
 */
export function parseConfig(text: string, file = CONFIG_FILE, forAudit = false): ConfigResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (error) {
    return { diagnostics: [configError(`${file} is not valid JSON: ${(error as Error).message}`)] };
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return { diagnostics: [configError(`${file} must contain a JSON object.`)] };
  }
  const diagnostics: Diagnostic[] = [];
  const config: Config = { ...DEFAULT_CONFIG, pages: [...DEFAULT_CONFIG.pages], viewports: [...DEFAULT_CONFIG.viewports] };
  const record = raw as Record<string, unknown>;
  const audit: AuditSettings = { set: {}, ignore: [] };
  for (const [key, value] of Object.entries(record)) {
    if (key === '$schema') continue;
    if (key === 'ignore' || AUDIT_RULES.includes(key as AuditRule)) {
      if (!forAudit) {
        diagnostics.push(configError(`"${key}" in ${file} is only for vernis audit: with .vrn sources, write it in \`defaults { ensures { … } }\`${key === 'ignore' ? ' or as a `relax`' : ''}. Keep the settings of the audit in their own file (--config).`));
        continue;
      }
      const read = key === 'ignore' ? readIgnore(value) : readThreshold(key as AuditRule, value);
      if (typeof read === 'string') diagnostics.push(configError(`"${key}" in ${file} must be ${read}.`));
      else if (Array.isArray(read)) audit.ignore = read;
      else Object.assign(audit.set, read);
      continue;
    }
    const check = KEYS[key as Exclude<keyof Config, 'audit'>];
    if (!check) {
      diagnostics.push(configError(`Unknown key "${key}" in ${file}. Keys: ${[...Object.keys(KEYS), ...(forAudit ? [...AUDIT_RULES, 'ignore'] : [])].join(', ')}.`));
      continue;
    }
    const problem = check(value);
    if (problem) {
      diagnostics.push(configError(`"${key}" in ${file} must be ${problem}.`));
      continue;
    }
    (config as unknown as Record<string, unknown>)[key] = normalize(key, value);
  }
  if (forAudit) config.audit = audit;
  if (!('entry' in record) && !forAudit) diagnostics.push(configError(`"entry" is missing in ${file}: the .vrn file to compile, for example "style/main.vrn".`));
  return diagnostics.length > 0 ? { diagnostics } : { config, diagnostics };
}

function normalize(key: string, value: unknown): unknown {
  if (key === 'entry' || key === 'out' || key === 'root') return posix.normalize(String(value).replace(/\\/g, '/'));
  return value;
}

function configError(message: string): Diagnostic {
  return diagnostic('VRN900', message);
}

/** Directory of `out`, where the map and the report are written (docs/04 §6). */
export function outputDir(config: Config): string {
  return posix.dirname(config.out);
}
