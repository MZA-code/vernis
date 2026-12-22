/**
 * Theme import of integrate mode (docs/05 §2): `theme from "<file>" format dtcg|css-vars { map … }`.
 * Reads the token file, resolves the `map` declarations, derives the roles and surfaces that are
 * not mapped with `color-mix()`, measures the contrasts of the result (VRN304, never modified),
 * and reports the roles and steps that the source uses but nothing provides (VRN303).
 */
import { posix } from 'node:path';
import { converter, parse as parseColor } from 'culori';
import type { Declaration, ThemeFromNode, TopNode } from '../parser/ast.js';
import { matchArgs, type MatchedArg } from '../resolve/validate.js';
import type { SourceHost } from '../resolve/load.js';
import { diagnostic, replaceFix, type Diagnostic, type Fix, type Span, type TextEdit } from '../schema/diagnostics.js';
import { MAP_ROLES, MAP_SCALES } from '../schema/keywords.js';
import { EXTRA_ACCENT, isExtraAccent, isTone, SCALES, TONE } from '../schema/scales.js';
import { LEVEL_RATIO } from '../guarantees/values.js';
import { declarations, elements, ownerName, usedSurfaces } from '../guarantees/walk.js';
import { closest, isAbsolutePath, leavesProject } from '../util/text.js';
import { contrast, type Color } from './color.js';
import { SURFACES, SURFACE_ROLES, type OPTIONAL_SURFACES, type PLAIN_SURFACES, TEXT_ROLES, shadows, tokens as generatedTokens, type ImportedTheme, type SchemeColors, type SurfaceName, type SurfaceRole, type TextRole, type Theme } from './generate.js';
import { DEFAULT_THEME } from './params.js';
import { parseTokenFile, type Token, type TokenFile, type TokenKind } from './tokens.js';

export interface ImportResult {
  /** Absent when the token file cannot be read: nothing can be compiled. */
  theme?: Theme;
  diagnostics: Diagnostic[];
}

/** Roles without which no theme can be built (docs/05 §2.1). */
const REQUIRED_ROLES = ['bg', 'fg', 'accent'] as const;
/** Scales that `map` can target, with the token kind each one needs. */
const STEP_SCALES = ['space', 'text', 'radius'] as const;
type StepScale = (typeof STEP_SCALES)[number];

/** Derivations of docs/05 §2.1, as weights of the first color in `color-mix(in oklch, …)`. */
const MUTED_MIX = 70;
const BORDER_SUBTLE_MIX = 12;
const BORDER_STRONG_MIX = 45;
const SUNKEN_MIX = 94;
/** Weights of the tone in the background and the subtle border of its surface, mixed in oklab (D-089). */
const TONE_MIX = 12;
const TONE_BORDER_MIX = 35;
const BORDER_STRONG = 3;

/** A resolved `map`: the token and the declaration that maps it. */
interface Mapped {
  token: Token;
  decl: Declaration;
}

export function importTheme(node: ThemeFromNode, nodes: readonly TopNode[], host: SourceHost): ImportResult {
  const diagnostics: Diagnostic[] = [];
  if (isAbsolutePath(node.file)) {
    diagnostics.push(diagnostic('VRN302', `\`theme from\` needs a path relative to the .vrn file that declares it, got the absolute path \`${node.file}\`.`, { span: node.fileSpan }));
    return { diagnostics };
  }
  const path = posix.normalize(posix.join(posix.dirname(node.span.file), node.file));
  if (leavesProject(path)) {
    diagnostics.push(diagnostic('VRN213', `\`theme from "${node.file}"\` leaves the folder of vernis.config.json (${path}): the map and the report will name a path outside the project.`, { span: node.fileSpan }));
  }
  const text = host.readFile(path);
  if (text === undefined) {
    diagnostics.push(
      diagnostic('VRN302', `Token file not found: \`${path}\`. The path of \`theme from\` is relative to the .vrn file that declares it (${node.span.file}).`, { span: node.fileSpan }),
    );
    return { diagnostics };
  }
  const format = node.format === 'css-vars' ? 'css-vars' : 'dtcg';
  const parsed = parseTokenFile(text, format);
  if ('error' in parsed) {
    diagnostics.push(diagnostic('VRN302', `Token file \`${path}\` cannot be read as \`${format}\`: ${parsed.error}.`, { span: node.fileSpan }));
    return { diagnostics };
  }
  const file = parsed.file;
  const target = contrastTarget(nodes);
  const importer = new Importer(node, file, path, target, diagnostics, usedSurfaces(nodes));
  importer.readMaps();
  importer.requiredRoles();
  importer.usedTargets(nodes);
  return { theme: importer.theme(), diagnostics };
}

/** The contrast target of the imported theme: AA (4.5), or the policy's contrast if stricter. */
function contrastTarget(nodes: readonly TopNode[]): number {
  let target: number = LEVEL_RATIO.AA;
  for (const node of nodes) {
    if (node.type !== 'policy') continue;
    for (const decl of declarations(node.body)) {
      if (decl.keyword !== 'contrast') continue;
      const values = matchArgs(decl, 'policy')?.values;
      const level = values?.get('level') as 'AA' | 'AAA' | undefined;
      const ratio = level ? LEVEL_RATIO[level] : Number(values?.get('ratio'));
      if (Number.isFinite(ratio) && ratio > target) target = ratio;
    }
  }
  return target;
}

class Importer {
  /** By target: `bg`, `space.m`, `font.body`… Later maps win over earlier ones. */
  private readonly mapped = new Map<string, Mapped>();
  /** Targets of a `map` that failed (already reported): no VRN303 for them. */
  private readonly attempted = new Set<string>();

  constructor(
    private readonly node: ThemeFromNode,
    private readonly file: TokenFile,
    private readonly path: string,
    private readonly target: number,
    private readonly diagnostics: Diagnostic[],
    /** Tones and extra accents that the source uses: the others are not derived. */
    private readonly used: ReadonlySet<SurfaceName>,
  ) {}

  // ---------------------------------------------------------------- map

  readMaps(): void {
    for (const decl of declarations(this.node.body)) {
      if (decl.keyword !== 'map') continue;
      const matched = matchArgs(decl, 'theme-from');
      if (!matched) continue; // already reported by the validator
      const sourceArg = matched.args.find((a) => a.slot === 'source')!;
      const source = String(matched.values.get('source'));
      const target = String(matched.values.get('target'));
      if (!this.sourceFitsFormat(source, sourceArg)) {
        this.attempted.add(target);
        continue;
      }
      if (source.endsWith('*')) this.wildcard(decl, sourceArg, source, target as StepScale);
      else this.single(decl, sourceArg, source, target);
    }
  }

  private sourceFitsFormat(source: string, arg: MatchedArg): boolean {
    const cssVar = source.startsWith('--');
    if (this.file.format === 'css-vars' && !cssVar) {
      this.report('VRN302', `\`${source}\` is not a custom property: with \`format css-vars\`, map sources are property names in quotes (\`map "--brand-600" -> accent\`).`, arg.span);
      return false;
    }
    if (this.file.format === 'dtcg' && cssVar) {
      this.report('VRN302', `\`${source}\` is a custom property, but \`${this.path}\` is read as \`dtcg\`: map a token path (\`color.brand.600\`), or use \`format css-vars\` with a CSS file.`, arg.span);
      return false;
    }
    return true;
  }

  /** `map spacing.* -> space`: every token `spacing.<step>` whose suffix is a step name of the scale. */
  private wildcard(decl: Declaration, arg: MatchedArg, source: string, scale: StepScale): void {
    const prefix = source.slice(0, -1);
    const steps = MAP_SCALES[scale]!;
    const under = [...this.file.tokens.values()].filter((t) => t.name.startsWith(prefix) && t.name.length > prefix.length);
    let count = 0;
    for (const token of under) {
      const suffix = token.name.slice(prefix.length);
      if (!steps.includes(suffix) || token.value === undefined || !kindFits(token.kind, scale)) continue;
      this.mapped.set(`${scale}.${suffix}`, { token, decl });
      count++;
    }
    if (count > 0) return;
    const names = under.slice(0, 5).map((t) => `\`${t.name}\``);
    const example = under[0] ? `map ${sourceText(under[0].name, this.file)} -> ${scale}.m` : `map <token> -> ${scale}.m`;
    this.report(
      'VRN302',
      `\`${source}\` matches no token named after a step of ${scale} (${steps.filter((s) => s !== '0' && s !== 'none').join(', ')})${names.length > 0 ? `; tokens under it: ${names.join(', ')}` : ''}. Map the steps one by one: \`${example}\`.`,
      arg.span,
    );
  }

  private single(decl: Declaration, arg: MatchedArg, source: string, target: string): void {
    const token = this.file.tokens.get(source);
    if (!token) {
      this.attempted.add(target);
      const suggestion = closest(source, this.file.tokens.keys());
      const replacement = suggestion ? sourceText(suggestion, this.file) : undefined;
      const fix: Fix[] = replacement ? [replaceFix(`Replace ${source} with ${suggestion}`, arg.span, replacement)] : [];
      this.report('VRN302', `Token \`${source}\` is not in \`${this.path}\`.${suggestion ? ` Did you mean \`${suggestion}\`?` : ''}`, arg.span, fix);
      return;
    }
    if (token.value === undefined) {
      this.attempted.add(target);
      this.report('VRN302', `Token \`${source}\` in \`${this.path}\` cannot be resolved: ${token.problem ?? 'no value'}.`, arg.span);
      return;
    }
    const need = targetKind(target);
    if (!kindFits(token.kind, target.split('.')[0]!) || (need === 'color' && !colorOf(token.value))) {
      this.attempted.add(target);
      this.report('VRN302', `Token \`${source}\` (\`${token.value}\`) is ${describeKind(token.kind)}: \`${target}\` needs ${describeKind(need)}.`, arg.span);
      return;
    }
    this.mapped.set(target, { token, decl });
  }

  // ---------------------------------------------------------------- VRN303

  /** `bg`, `fg` and `accent` are required: nothing derives them. */
  requiredRoles(): void {
    const span: Span = { file: this.node.span.file, start: this.node.span.start, end: this.node.fileSpan.end };
    for (const role of REQUIRED_ROLES) {
      if (this.mapped.has(role) || this.attempted.has(role)) continue;
      this.unmapped(role, span, `Role \`${role}\` is required by \`theme from\` but no \`map\` provides it.`);
    }
  }

  /**
   * Roles and steps used by the source but neither mapped nor derivable (docs/05 §2.1): scale steps
   * of style declarations and of `text >= <step>` guarantees, and the roles success, warning, danger.
   */
  usedTargets(nodes: readonly TopNode[]): void {
    const reported = new Set<string>();
    const use = (target: string, span: Span, what: string): void => {
      if (reported.has(target) || this.mapped.has(target) || this.attempted.has(target)) return;
      reported.add(target);
      const kind = target.includes('.') ? `Step \`${target}\`` : `Role \`${target}\``;
      this.unmapped(target, span, `${kind} is used (${what}) but \`theme from\` does not map it.`);
    };
    for (const element of elements(nodes)) {
      if (element.context === 'page') continue; // ignored in integrate mode (VRN212)
      for (const decl of declarations(element.body)) {
        for (const arg of matchArgs(decl, element.context)?.args ?? []) {
          const target = usedTarget(arg, decl);
          if (target) use(target, arg.span, `\`${declText(decl)}\` in ${ownerName(element)}`);
        }
      }
    }
    for (const { decl, context } of guaranteeDeclarations(nodes)) {
      if (decl.keyword !== 'text') continue;
      const arg = matchArgs(decl, context)?.args.find((a) => a.slot === 'min');
      if (arg && typeof arg.value === 'string') use(`text.${arg.value}`, arg.span, `\`text >= ${arg.value}\``);
    }
  }

  /** VRN303, with the candidate tokens and, when one is clear, a fix that adds the `map`. */
  private unmapped(target: string, span: Span, message: string): void {
    const { names, clear } = candidates(target, this.file);
    const list = names.length > 0 ? ` Candidates in ${this.path}: ${names.map((n) => `\`${n}\``).join(', ')}.` : ` No ${describeKind(targetKind(target))} token in ${this.path} looks like it.`;
    const fix: Fix[] = [];
    if (clear) {
      const line = `map ${sourceText(clear, this.file)} -> ${target}`;
      fix.push({ label: `Add \`${line}\` to theme from`, edits: [insertInBlock(this.node, line)] });
    }
    this.report('VRN303', `${message}${list} Add \`map <token> -> ${target}\` to \`theme from\`.`, span, fix);
  }

  // ---------------------------------------------------------------- theme

  theme(): Theme {
    const value = (target: string): string | undefined => this.mapped.get(target)?.token.value;
    const emitOf = (target: string): string | undefined => this.mapped.get(target)?.token.emit;

    // Scale tokens: resolved values for the measures, emitted text for the theme layer.
    const base = generatedTokens(DEFAULT_THEME);
    const space: Record<string, string> = { '0': '0' };
    const text: Record<string, string> = {};
    const radius: Record<string, string> = {};
    const props: (readonly [string, string])[] = [];
    for (const [scale, record] of [['space', space], ['text', text], ['radius', radius]] as const) {
      for (const step of MAP_SCALES[scale]!) {
        if (step === '0' || step === 'none') continue;
        const resolved = value(`${scale}.${step}`);
        if (resolved !== undefined) {
          record[step] = resolved;
          props.push([`--v-${scale}-${step}`, emitOf(`${scale}.${step}`)!]);
        } else if (scale === 'radius' && step === 'full') {
          // `full` is a shape, not a design value: 9999px unless the design system maps it.
          record.full = base.radius.full!;
          props.push(['--v-radius-full', base.radius.full!]);
        }
      }
    }
    // Radius steps go after the type tokens, as in creation mode (docs/04 §2.4).
    const radiusProps = props.filter(([name]) => name.startsWith('--v-radius-'));
    const scaleProps = props.filter(([name]) => !name.startsWith('--v-radius-'));
    const font = {
      body: value('font.body') ?? 'inherit',
      display: value('font.display') ?? 'inherit',
      mono: value('font.mono') ?? 'inherit',
    };
    const fontProps = (['body', 'display', 'mono'] as const).map((f) => [`--v-font-${f}`, emitOf(`font.${f}`) ?? 'inherit'] as const);

    const colors = this.colors();
    const light = shadows('light');
    const scheme: SchemeColors = { gray: [], surfaces: colors.surfaces, shadows: light };
    const imported: ImportedTheme = {
      props: [
        ...scaleProps,
        ['--v-leading-normal', base.leading.normal],
        ['--v-leading-tight', base.leading.tight],
        ...Object.entries(base.weight).map(([name, v]) => [`--v-weight-${name}`, v] as const),
        ...fontProps,
        ...radiusProps,
        ...([1, 2, 3] as const).map((level) => [`--v-shadow-${level}`, light[level]] as const),
        ['--v-duration', base.duration],
        ['--v-ease', base.ease],
        ['--v-measure', base.measure],
        ...colors.props,
      ],
      roles: colors.roles,
    };
    return {
      params: { ...DEFAULT_THEME, scheme: 'light', contrast: this.target >= LEVEL_RATIO.AAA ? 'AAA' : 'AA' },
      target: this.target,
      tokens: { ...base, tracking: undefined, space, text, radius, font },
      light: scheme,
      dark: scheme,
      imported,
    };
  }

  /**
   * Roles of every surface (docs/05 §2.1 and docs/04 §2.4), as emitted text and resolved color.
   * A derived value that misses its contrast target on its surface is replaced by the surface's
   * text color (computed here, on resolved values); the design system's own values are kept and
   * reported (VRN304).
   */
  private colors(): { surfaces: SchemeColors['surfaces']; props: (readonly [string, string])[]; roles: Set<TextRole> } {
    const mappedColor = (role: string): Entry | undefined => {
      const m = this.mapped.get(role);
      const color = m?.token.value !== undefined ? colorOf(m.token.value) : undefined;
      return m && color ? { expr: m.token.emit!, color, own: true } : undefined;
    };
    const complete = REQUIRED_ROLES.every((role) => this.mapped.has(role));
    // Placeholders when a required role is missing (already VRN303): nothing is emitted for them.
    const bg = mappedColor('bg') ?? { expr: '', color: { l: 1, c: 0, h: 0 }, own: true };
    const fg = mappedColor('fg') ?? { expr: '', color: { l: 0.15, c: 0, h: 0 }, own: true };
    const accent = mappedColor('accent') ?? { ...fg, expr: '' };

    const roles = new Set<TextRole>(['fg', 'muted']);
    for (const role of ['accent', ...TONE] as const) if (mappedColor(role)) roles.add(role);

    const v = (surface: SurfaceName, role: SurfaceRole) => `var(--v-surface-${surface}-${role})`;
    const entries = {} as Entries;
    const surface = (name: SurfaceName, bgEntry: Entry, fgEntry: Entry, own: (role: TextRole) => Entry | undefined): void => {
      const e: Partial<Record<SurfaceRole, Entry>> = { bg: bgEntry, fg: fgEntry };
      const derive = (role: SurfaceRole, entry: Entry, min: number | undefined): Entry =>
        min === undefined || contrast(entry.color, bgEntry.color) >= min ? entry : { expr: v(name, 'fg'), color: fgEntry.color, own: false, fallback: true };
      const mix = (p: number, a: Entry & { ref: string }, b: Entry & { ref: string }): Entry => ({ expr: `color-mix(in oklch, ${a.ref} ${p}%, ${b.ref})`, color: mixOklch(a.color, b.color, p / 100), own: false });
      const here = (role: SurfaceRole): Entry & { ref: string } => ({ ...e[role]!, ref: v(name, role) });
      for (const role of TEXT_ROLES) {
        if (role === 'fg' || !roles.has(role)) continue;
        const given = own(role);
        if (given) e[role] = given.own ? given : derive(role, given, this.target);
        else if (role === 'muted') e.muted = derive('muted', mix(MUTED_MIX, here('fg'), here('bg')), this.target);
      }
      e['border-subtle'] = mix(BORDER_SUBTLE_MIX, here('fg'), here('bg'));
      e['border-strong'] = derive('border-strong', mix(BORDER_STRONG_MIX, here('fg'), here('bg')), BORDER_STRONG);
      entries[name] = e;
    };
    const baseRef = (role: SurfaceRole): Entry => ({ ...(entries.base[role] ?? fg), expr: v('base', role), own: false });

    surface('base', bg, fg, (role) => mappedColor(role));
    // raised: background = bg, same roles as base.
    entries.raised = Object.fromEntries(SURFACE_ROLES.filter((r) => entries.base[r]).map((r) => [r, { ...entries.base[r]!, expr: v('base', r), own: true }]));
    // sunken: background = 94 % bg, 6 % fg.
    const sunkenBg: Entry = { expr: `color-mix(in oklch, ${v('base', 'bg')} ${SUNKEN_MIX}%, ${v('base', 'fg')})`, color: mixOklch(bg.color, fg.color, SUNKEN_MIX / 100), own: false };
    surface('sunken', sunkenBg, { ...baseRef('fg'), own: true }, (role) => baseRef(role));
    // inverse: background = fg, text = bg.
    surface('inverse', { ...baseRef('fg') }, { ...baseRef('bg'), own: true }, (role) => (role === 'muted' ? undefined : baseRef(role)));
    // accent: background = accent, text = bg or fg, whichever contrasts more.
    const filled = (name: SurfaceName, fill: Entry): void => {
      const text = contrast(bg.color, fill.color) >= contrast(fg.color, fill.color) ? baseRef('bg') : baseRef('fg');
      surface(name, fill, { ...text, own: true, accentText: true }, (role) => (role === 'muted' ? undefined : baseRef(role)));
    };
    filled('accent', { ...baseRef('accent') });
    // extra accents: never invented, only mapped (D-090).
    for (const extra of EXTRA_ACCENT) {
      const mapped = mappedColor(extra);
      if (mapped && this.used.has(extra)) filled(extra, mapped);
    }

    // tones, when used and mapped: background = 12 % of the tone in bg, borders in the tone (D-089).
    for (const tone of TONE) {
      const mapped = mappedColor(tone);
      if (!mapped || !this.used.has(tone)) continue;
      const mix = (p: number, a: SurfaceName, b: Entry): Entry => ({ expr: `color-mix(in oklab, ${v('base', tone)} ${p}%, ${v(a, 'bg')})`, color: mixOklab(mapped.color, b.color, p / 100), own: false });
      const tint = mix(TONE_MIX, 'base', bg);
      surface(tone, tint, { ...baseRef('fg'), own: true }, (role) => (role === 'muted' ? undefined : baseRef(role)));
      const e = entries[tone]!;
      e['border-subtle'] = mix(TONE_BORDER_MIX, tone, tint);
      if (contrast(mapped.color, tint.color) >= BORDER_STRONG) e['border-strong'] = baseRef(tone);
    }

    if (complete) this.contrasts(entries, roles);

    const surfaces = {} as SchemeColors['surfaces'];
    const props: (readonly [string, string])[] = [];
    for (const name of SURFACES) {
      // A tone that is not used, or not mapped (VRN303), is not emitted; its colors here are placeholders.
      const e = entries[name] ?? entries.base;
      surfaces[name] = Object.fromEntries(SURFACE_ROLES.map((role) => [role, (e[role] ?? e.fg!).color])) as Record<SurfaceRole, Color>;
      if (!entries[name]) continue;
      for (const role of SURFACE_ROLES) {
        const entry = e[role];
        if (entry && entry.expr !== '') props.push([`--v-surface-${name}-${role}`, entry.expr]);
      }
    }
    for (const role of SURFACE_ROLES) if (entries.base[role] && entries.base[role]!.expr !== '') props.push([`--v-${role}`, v('base', role)]);
    return { surfaces, props, roles };
  }

  /** VRN304: the design system's own values that miss the target, one warning per role. */
  private contrasts(entries: Entries, roles: ReadonlySet<TextRole>): void {
    const failures = new Map<string, { surfaces: SurfaceName[]; worst: number; required: number }>();
    for (const name of SURFACES) {
      const e = entries[name];
      if (!e) continue;
      for (const role of [...TEXT_ROLES, 'border-strong'] as const) {
        const entry = e[role];
        if (!entry || entry.fallback || (role !== 'border-strong' && !roles.has(role))) continue;
        const required = role === 'border-strong' ? BORDER_STRONG : this.target;
        const ratio = contrast(entry.color, e.bg!.color);
        if (ratio >= required - 0.005) continue;
        const key = entry.accentText ? `${name}-text` : role;
        const failure = failures.get(key) ?? { surfaces: [], worst: Infinity, required };
        failure.surfaces.push(name);
        failure.worst = Math.min(failure.worst, ratio);
        failures.set(key, failure);
      }
    }
    for (const [key, failure] of failures) {
      const ratio = Math.round(failure.worst * 100) / 100;
      const onFill = key.endsWith('-text');
      const role = onFill ? key.slice(0, -'-text'.length) : key;
      const mapped = this.mapped.get(role);
      const where = mapped ? ` (\`${mapped.token.name}\`)` : '';
      const message =
        onFill
          ? `Neither \`bg\` nor \`fg\` of the imported design system reaches contrast ${failure.required} on its \`${role}\`${where} (best: ${ratio}): text on \`surface ${role}\` will fail the rendered contrast check. Vernis reports it and never changes the design system's values.`
          : `Imported role \`${key}\`${where} has contrast ${ratio} on surface ${failure.surfaces.join(', ')}, below ${failure.required}: text using it will fail the rendered contrast check. Vernis reports it and never changes the design system's values.`;
      const span = mapped?.decl.span ?? { file: this.node.span.file, start: this.node.span.start, end: this.node.fileSpan.end };
      const d = diagnostic('VRN304', message, { span });
      d.measured = ratio;
      d.expected = `>= ${failure.required}`;
      this.diagnostics.push(d);
    }
  }

  private report(code: 'VRN302' | 'VRN303', message: string, span: Span, fix: Fix[] = []): void {
    this.diagnostics.push(diagnostic(code, message, { span, fix }));
  }
}

type SurfaceEntries = Partial<Record<SurfaceRole, Entry>>;
type Entries = Record<(typeof PLAIN_SURFACES)[number], SurfaceEntries> & Partial<Record<(typeof OPTIONAL_SURFACES)[number], SurfaceEntries>>;

/** One role on one surface: the emitted text, the resolved color, and where it comes from. */
interface Entry {
  expr: string;
  color: Color;
  /** A design system value (or the surface text): reported by VRN304, never replaced. */
  own: boolean;
  /** Replaced by the surface's text color because the derived value missed its target. */
  fallback?: true;
  /** The text color chosen for the accent surface. */
  accentText?: true;
}

// ------------------------------------------------------------ helpers

function declText(decl: Declaration): string {
  return [decl.keyword, ...decl.args.map((a) => (a.kind === 'BLOCK' ? '{…}' : a.kind === 'STRING' ? `"${a.text}"` : a.text))].join(' ');
}

function guaranteeDeclarations(nodes: readonly TopNode[]): { decl: Declaration; context: 'policy' | 'defaults' | 'ensures' }[] {
  const result: { decl: Declaration; context: 'policy' | 'defaults' | 'ensures' }[] = [];
  for (const node of nodes) {
    if (node.type === 'policy') for (const decl of declarations(node.body)) result.push({ decl, context: 'policy' });
    if (node.type === 'defaults' || node.type === 'component' || node.type === 'target') {
      for (const item of node.body.items) {
        if (item.type === 'ensures') for (const decl of declarations(item.body)) result.push({ decl, context: node.type === 'defaults' ? 'defaults' : 'ensures' });
      }
    }
  }
  return result;
}

/** The map target a style argument needs: `space.m`, `text.xl`, `radius.s`, or a semantic role. */
function usedTarget(arg: MatchedArg, decl: Declaration): string | undefined {
  if (decl.keyword === 'surface' && isExtraAccent(arg.value)) return arg.value;
  if ((decl.keyword === 'surface' || decl.keyword === 'border') && isTone(arg.value)) return arg.value;
  if (arg.type.t !== 'scale' || typeof arg.value !== 'string') return undefined;
  switch (arg.type.scale) {
    case 'SPACE':
      return arg.value === '0' ? undefined : `space.${arg.value}`;
    case 'SIZE':
      return `text.${arg.value}`;
    case 'RADIUS':
      return arg.value === 'none' || arg.value === 'full' ? undefined : `radius.${arg.value}`;
    case 'ROLE':
      return isTone(arg.value) ? arg.value : undefined;
    default:
      return undefined;
  }
}

function targetKind(target: string): TokenKind {
  const family = target.split('.')[0]!;
  if (MAP_ROLES.includes(target)) return 'color';
  return family === 'font' ? 'fontFamily' : 'dimension';
}

function kindFits(kind: TokenKind, family: string): boolean {
  if (MAP_ROLES.includes(family)) return kind === 'color';
  if (family === 'font') return kind === 'fontFamily' || kind === 'other';
  return kind === 'dimension';
}

function describeKind(kind: TokenKind): string {
  return { color: 'a color', dimension: 'a dimension', fontFamily: 'a font family', other: 'not a color, a dimension or a font family' }[kind];
}

const toOklch = converter('oklch');
const round = (value: number, decimals: number) => Math.round(value * 10 ** decimals) / 10 ** decimals;

/** A CSS color as OKLCH (rounded to 4 decimals), or undefined if culori cannot read it. */
export function colorOf(value: string): Color | undefined {
  const parsed = parseColor(value);
  if (!parsed) return undefined;
  const o = toOklch(parsed);
  const c = round(Math.max(0, o.c ?? 0), 4);
  return { l: round(Math.min(1, Math.max(0, o.l ?? 0)), 4), c, h: c < 0.0001 ? 0 : round(o.h ?? 0, 1) };
}

/** `color-mix(in oklch, a p, b)`: interpolation in OKLCH along the shorter hue arc; an achromatic color takes the other's hue. */
export function mixOklch(a: Color, b: Color, p: number): Color {
  const ha = a.c < 0.0001 ? b.h : a.h;
  const hb = b.c < 0.0001 ? a.h : b.h;
  let delta = hb - ha;
  if (delta > 180) delta -= 360;
  if (delta < -180) delta += 360;
  const h = (((ha + delta * (1 - p)) % 360) + 360) % 360;
  return { l: round(a.l * p + b.l * (1 - p), 4), c: round(a.c * p + b.c * (1 - p), 4), h: round(h, 1) };
}

const toOklab = converter('oklab');

/** `color-mix(in oklab, a p%, b)`: a tint keeps the hue of `a`, which a mix in oklch pulls toward that of a gray. */
export function mixOklab(a: Color, b: Color, p: number): Color {
  const x = toOklab({ mode: 'oklch', ...a });
  const y = toOklab({ mode: 'oklch', ...b });
  const mixed = toOklch({ mode: 'oklab', l: x.l * p + y.l * (1 - p), a: x.a * p + y.a * (1 - p), b: x.b * p + y.b * (1 - p) });
  return { l: round(mixed.l, 4), c: round(mixed.c, 4), h: round(mixed.h ?? 0, 1) };
}

const PATH_RE = /^[A-Za-z0-9_-]+(\.[A-Za-z0-9_-]+)+$/;

/** How a token name is written as a `map` source: a bare path when it lexes as one, else a string. */
function sourceText(name: string, file: TokenFile): string {
  return file.format === 'dtcg' && PATH_RE.test(name) ? name : `"${name.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

/** Inserts a declaration at the end of the `theme from` block, on its own line when the `}` is alone on its line. */
function insertInBlock(node: ThemeFromNode, line: string): TextEdit {
  const body = node.body;
  const close = { line: body.span.end.line, col: body.span.end.col - 1 };
  const items = body.items;
  const lastLine = items.length > 0 ? items[items.length - 1]!.span.end.line : body.span.start.line;
  if (close.line > lastLine) {
    const indent = items.length > 0 ? ' '.repeat(items[0]!.span.start.col - 1) : '  ';
    const at = { line: close.line, col: 1 };
    return { file: body.span.file, range: { start: at, end: at }, newText: `${indent}${line}\n` };
  }
  return { file: body.span.file, range: { start: close, end: close }, newText: `; ${line} ` };
}

const ROLE_WORDS: Record<string, readonly string[]> = {
  bg: ['bg', 'background', 'canvas', 'page', 'surface'],
  fg: ['fg', 'text', 'foreground', 'ink', 'content'],
  muted: ['muted', 'subtle', 'secondary', 'weak'],
  accent: ['accent', 'brand', 'primary', 'action'],
  success: ['success', 'positive', 'valid'],
  warning: ['warning', 'caution', 'warn', 'attention'],
  danger: ['danger', 'error', 'critical', 'negative', 'destructive'],
  ...Object.fromEntries(EXTRA_ACCENT.map((name) => [name, [name]])),
};

const FAMILY_WORDS: Record<string, readonly string[]> = {
  space: ['space', 'spacing', 'spacer', 'gap', 'gutter'],
  text: ['fontsize', 'font', 'text', 'type', 'typography'],
  radius: ['radius', 'radii', 'rounded', 'corner'],
  font: ['font', 'family', 'typeface'],
};

const STEP_WORDS: Record<string, readonly string[]> = {
  '3xs': ['3xs', 'xxxs'],
  '2xs': ['2xs', 'xxs'],
  xs: ['xs', 'xsmall'],
  s: ['s', 'sm', 'small'],
  m: ['m', 'md', 'medium'],
  l: ['l', 'lg', 'large'],
  xl: ['xl', 'xlarge'],
  '2xl': ['2xl', 'xxl'],
  '3xl': ['3xl', 'xxxl'],
  '4xl': ['4xl', 'xxxxl'],
  full: ['full', 'pill', 'round', 'circle'],
  body: ['body', 'base', 'text', 'sans'],
  display: ['display', 'heading', 'title'],
  mono: ['mono', 'code', 'monospace'],
};

const segments = (name: string) => name.toLowerCase().split(/[._-]+/).filter(Boolean);

/**
 * Tokens that could provide a role or a step: same kind, and a name of the same family (`error`
 * for `danger`, `spacing.xxl` for `space.2xl`). `clear` is set when exactly one stands out.
 */
export function candidates(target: string, file: TokenFile): { names: string[]; clear?: string } {
  const kind = targetKind(target);
  const usable = [...file.tokens.values()].filter((t) => t.value !== undefined && kindFits(t.kind, target.split('.')[0]!) && (kind !== 'color' || colorOf(t.value) !== undefined));
  if (MAP_ROLES.includes(target)) {
    const words = ROLE_WORDS[target]!;
    const matches = usable.filter((t) => segments(t.name).some((s) => words.includes(s)));
    const preferred = matches.filter((t) => {
      const last = segments(t.name).at(-1)!;
      return words.includes(last) || ['default', 'base', 'main'].includes(last);
    });
    const clear = matches.length === 1 ? matches[0] : preferred.length === 1 ? preferred[0] : undefined;
    return { names: (matches.length > 0 ? matches : usable).slice(0, 6).map((t) => t.name), ...(clear ? { clear: clear.name } : {}) };
  }
  const [family, step] = target.split('.') as [string, string];
  const words = FAMILY_WORDS[family]!;
  const inFamily = usable.filter((t) => segments(t.name).some((s) => words.includes(s)) || (family === 'text' && /font-?size/i.test(t.name)));
  const stepWords = STEP_WORDS[step] ?? [step];
  const named = inFamily.filter((t) => stepWords.includes(segments(t.name).at(-1)!));
  return { names: (inFamily.length > 0 ? inFamily : usable).slice(0, 6).map((t) => t.name), ...(named.length === 1 ? { clear: named[0]!.name } : {}) };
}
