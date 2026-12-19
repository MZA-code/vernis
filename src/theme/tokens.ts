/**
 * Token files of `theme from` (docs/05 §2): DTCG JSON and CSS custom properties. Pure functions:
 * they read text and return tokens, or an error message for a file that cannot be read at all.
 */
import { parse as parseColor } from 'culori';

export type TokenFormat = 'dtcg' | 'css-vars';

/** Kinds of values that `map` checks against its target (role, scale, font). */
export type TokenKind = 'color' | 'dimension' | 'fontFamily' | 'other';

export interface Token {
  /** DTCG path (`color.brand.600`) or custom property name (`--brand-600`). */
  name: string;
  kind: TokenKind;
  /** Resolved CSS value, aliases and `var()` references replaced: what the import measures. */
  value?: string;
  /** CSS text emitted in the theme layer: the value (DTCG) or `var(--name)` (css-vars). */
  emit?: string;
  /** Why the value could not be resolved (broken alias, cycle, unsupported value). */
  problem?: string;
}

export interface TokenFile {
  format: TokenFormat;
  /** In file order. */
  tokens: Map<string, Token>;
}

export type TokenFileResult = { file: TokenFile } | { error: string };

export function parseTokenFile(text: string, format: TokenFormat): TokenFileResult {
  return format === 'dtcg' ? parseDtcg(text) : parseCssVars(text);
}

// ------------------------------------------------------------ DTCG

interface RawToken {
  value: unknown;
  type?: string;
}

const ALIAS = /^\{([^{}]+)\}$/;

/**
 * DTCG (Design Tokens Community Group) JSON: groups are objects, tokens are objects with `$value`,
 * `$type` is inherited from the enclosing groups, `{a.b.c}` is an alias to another token.
 */
export function parseDtcg(text: string): TokenFileResult {
  let json: unknown;
  try {
    json = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch (error) {
    return { error: `it is not valid JSON (${(error as Error).message})` };
  }
  if (typeof json !== 'object' || json === null || Array.isArray(json)) return { error: 'it must contain a JSON object of token groups' };

  const raw = new Map<string, RawToken>();
  const walk = (node: Record<string, unknown>, path: string[], inherited: string | undefined): void => {
    const type = typeof node.$type === 'string' ? node.$type : inherited;
    if ('$value' in node) {
      raw.set(path.join('.'), { value: node.$value, ...(type ? { type } : {}) });
      return;
    }
    for (const [key, child] of Object.entries(node)) {
      if (key.startsWith('$') || typeof child !== 'object' || child === null || Array.isArray(child)) continue;
      walk(child as Record<string, unknown>, [...path, key], type);
    }
  };
  walk(json as Record<string, unknown>, [], undefined);
  if (raw.size === 0) return { error: 'it contains no token (objects with a `$value`)' };

  const tokens = new Map<string, Token>();
  const resolve = (name: string, seen: readonly string[]): { value?: string; type?: string; problem?: string } => {
    const token = raw.get(name)!;
    const alias = typeof token.value === 'string' ? ALIAS.exec(token.value.trim()) : null;
    if (alias) {
      const target = alias[1]!;
      if (seen.includes(target)) return { problem: `alias cycle ${[...seen, target].map((s) => `{${s}}`).join(' → ')}` };
      if (!raw.has(target)) return { problem: `alias {${target}} points to no token` };
      const resolved = resolve(target, [...seen, target]);
      return { ...resolved, ...(token.type ? { type: token.type } : resolved.type ? { type: resolved.type } : {}) };
    }
    const value = dtcgValue(token.value);
    return value === undefined ? { problem: `unsupported value ${JSON.stringify(token.value)}`, ...(token.type ? { type: token.type } : {}) } : { value, ...(token.type ? { type: token.type } : {}) };
  };
  for (const name of raw.keys()) {
    const resolved = resolve(name, [name]);
    const kind = resolved.value !== undefined ? kindOf(resolved.type, resolved.value) : kindOfType(resolved.type);
    tokens.set(name, {
      name,
      kind,
      ...(resolved.value !== undefined ? { value: resolved.value, emit: resolved.value } : {}),
      ...(resolved.problem ? { problem: resolved.problem } : {}),
    });
  }
  return { file: { format: 'dtcg', tokens } };
}

/** CSS text of a DTCG value: strings as is, dimension and color objects, font family lists. */
function dtcgValue(value: unknown): string | undefined {
  if (typeof value === 'string') return value.trim() === '' ? undefined : value.trim();
  if (typeof value === 'number') return String(value);
  if (Array.isArray(value)) {
    if (value.length === 0 || !value.every((v) => typeof v === 'string')) return undefined;
    return value.map((family: string) => (/^[A-Za-z-]+$/.test(family) ? family : `"${family.replace(/"/g, '\\"')}"`)).join(', ');
  }
  if (typeof value !== 'object' || value === null) return undefined;
  const object = value as Record<string, unknown>;
  // Dimension object (DTCG 2025): { value: 16, unit: "px" }.
  if (typeof object.value === 'number' && typeof object.unit === 'string') return `${object.value}${object.unit}`;
  // Color object (DTCG 2025): { colorSpace, components, alpha?, hex? }.
  if (typeof object.hex === 'string') return object.hex;
  if (typeof object.colorSpace === 'string' && Array.isArray(object.components) && object.components.every((c) => typeof c === 'number')) {
    const components = (object.components as number[]).join(' ');
    const alpha = typeof object.alpha === 'number' && object.alpha < 1 ? ` / ${object.alpha}` : '';
    if (object.colorSpace === 'oklch' || object.colorSpace === 'oklab' || object.colorSpace === 'lab' || object.colorSpace === 'lch') return `${object.colorSpace}(${components}${alpha})`;
    return `color(${object.colorSpace} ${components}${alpha})`;
  }
  return undefined;
}

// ------------------------------------------------------------ CSS custom properties

const CUSTOM_PROPERTY = /(--[A-Za-z0-9_-]+)\s*:\s*([^;{}]*)/g;
const VAR = /var\(\s*(--[A-Za-z0-9_-]+)\s*(?:,\s*([^()]*(?:\([^()]*\)[^()]*)*))?\)/;

/**
 * A CSS file declaring custom properties (`--brand-600: #1f5fbf;`). The first declaration of each
 * property wins (later ones are usually dark-mode or media overrides, out of v0). Values are
 * resolved through `var()` for the measures; the theme layer references the property itself.
 */
export function parseCssVars(text: string): TokenFileResult {
  const css = text.replace(/^\uFEFF/, '').replace(/\/\*[\s\S]*?\*\//g, '');
  const declared = new Map<string, string>();
  for (const match of css.matchAll(CUSTOM_PROPERTY)) {
    const value = match[2]!.trim();
    if (!declared.has(match[1]!) && value !== '') declared.set(match[1]!, value);
  }
  if (declared.size === 0) return { error: 'it declares no custom property (`--name: value;`)' };

  const resolve = (name: string, seen: readonly string[]): { value?: string; problem?: string } => {
    let value = declared.get(name)!;
    for (let guard = 0; guard < 100; guard++) {
      const match = VAR.exec(value);
      if (!match) return { value };
      const ref = match[1]!;
      let replacement: string;
      if (seen.includes(ref)) return { problem: `var() cycle ${[...seen, ref].join(' → ')}` };
      if (declared.has(ref)) {
        const inner = resolve(ref, [...seen, ref]);
        if (inner.value === undefined) return inner;
        replacement = inner.value;
      } else if (match[2] !== undefined) {
        replacement = match[2].trim();
      } else {
        return { problem: `var(${ref}) is not declared in the file` };
      }
      value = value.slice(0, match.index) + replacement + value.slice(match.index + match[0].length);
    }
    return { problem: 'too many var() references' };
  };

  const tokens = new Map<string, Token>();
  for (const name of declared.keys()) {
    const resolved = resolve(name, [name]);
    tokens.set(name, {
      name,
      kind: resolved.value !== undefined ? kindOf(undefined, resolved.value) : 'other',
      emit: `var(${name})`,
      ...(resolved.value !== undefined ? { value: resolved.value } : {}),
      ...(resolved.problem ? { problem: resolved.problem } : {}),
    });
  }
  return { file: { format: 'css-vars', tokens } };
}

// ------------------------------------------------------------ kinds

const DIMENSION = /^-?[0-9]*\.?[0-9]+(px|rem|em)$|^0$/;

function kindOfType(type: string | undefined): TokenKind {
  if (type === 'color') return 'color';
  if (type === 'dimension') return 'dimension';
  if (type === 'fontFamily') return 'fontFamily';
  return 'other';
}

/** The declared `$type`, or else a kind guessed from the value. */
function kindOf(type: string | undefined, value: string): TokenKind {
  if (type) return kindOfType(type);
  if (DIMENSION.test(value) || /^(calc|clamp|min|max)\(/.test(value)) return 'dimension';
  if (!/^-?[0-9.]+$/.test(value) && parseColor(value)) return 'color';
  if (/^[0-9.]+$/.test(value)) return 'other';
  return 'fontFamily';
}
