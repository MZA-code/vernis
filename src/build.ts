/** `vernis build`: steps 1 to 6 of docs/04 §1. */
import { compile, type SourceMap } from './compile/compile.js';
import { resolveGuarantees, type Guarantees } from './guarantees/resolve.js';
import { checkStatic, nearestRole } from './guarantees/static.js';
import type { Config } from './config.js';
import type { Block, Declaration, TargetNode, ThemeFromNode, ThemeNode, TopNode } from './parser/ast.js';
import { loadProgram, type SourceHost } from './resolve/load.js';
import { globalSelectors } from './resolve/selector.js';
import { diagnostic, isUsageError, replaceFix, type Diagnostic } from './schema/diagnostics.js';
import { STYLE_INSTEAD, findKeyword, type Context } from './schema/keywords.js';
import { generateTheme, type Theme } from './theme/generate.js';
import { importTheme } from './theme/import.js';
import { themeParams } from './theme/params.js';
import { leavesProject } from './util/text.js';

export interface BuildOptions {
  minify?: boolean;
}

export interface BuildResult {
  /** Present unless a syntax, schema or configuration error stopped the pipeline. */
  css?: string;
  map?: SourceMap;
  /** Effective guarantees, for the render checks (J5). */
  guarantees?: Guarantees;
  /** Resolved program (after `use`) and theme, for the render checks. */
  nodes?: readonly TopNode[];
  theme?: Theme;
  diagnostics: Diagnostic[];
}

/** Program, theme and effective guarantees: steps 1 to 4 of docs/04 §1, shared by `build` and `audit`. */
export interface Prepared {
  nodes?: readonly TopNode[];
  theme?: Theme;
  guarantees?: Guarantees;
  /** Set when a syntax, schema, configuration or theme error stopped the pipeline. */
  stopped: boolean;
  diagnostics: Diagnostic[];
}

export function prepare(config: Config, host: SourceHost): Prepared {
  const program = loadProgram(config.entry, host);
  const diagnostics = [...program.diagnostics];
  if (hasUsageError(diagnostics)) return { stopped: true, diagnostics: insteadFixes(diagnostics, program.nodes, config, host) };

  const themeFrom = program.nodes.find((node): node is ThemeFromNode => node.type === 'theme-from');
  if (config.mode === 'create' && themeFrom) {
    diagnostics.push(
      diagnostic('VRN900', '`theme from` imports a design system: set `"mode": "integrate"` in the configuration, or use `theme { … }`.', {
        span: themeFrom.span,
      }),
    );
    return { stopped: true, diagnostics };
  }
  if (config.mode === 'integrate') {
    const global = globalTargets(program.nodes);
    diagnostics.push(...global);
    if (global.length > 0) return { stopped: true, diagnostics };
  }

  const resolvedTheme = resolveTheme(program.nodes, host);
  diagnostics.push(...resolvedTheme.diagnostics);
  if (!resolvedTheme.theme) return { stopped: true, diagnostics };
  const theme = resolvedTheme.theme;

  const resolved = resolveGuarantees(program.nodes, theme);
  diagnostics.push(...resolved.diagnostics);
  if (hasUsageError(resolved.diagnostics)) return { stopped: true, diagnostics };
  return { nodes: program.nodes, theme, guarantees: resolved.guarantees, stopped: false, diagnostics };
}

export function build(config: Config, host: SourceHost, options: BuildOptions = {}): BuildResult {
  const prepared = prepare(config, host);
  const { nodes, theme, guarantees, diagnostics } = prepared;
  if (leavesProject(config.out)) {
    diagnostics.push(diagnostic('VRN213', `"out" leaves the folder of vernis.config.json (${config.out}): the CSS, the map and the report are written outside the project.`));
  }
  if (prepared.stopped || !nodes || !theme || !guarantees) return { diagnostics };

  const compiled = compile(nodes, theme, config, { minify: options.minify ?? false, filename: config.out, tap: (name) => guarantees.components.get(name)?.tap?.value });
  diagnostics.push(...compiled.diagnostics);
  if (hasUsageError(compiled.diagnostics) || compiled.diagnostics.some((d) => d.code === 'VRN107')) return { diagnostics };

  // Static guarantee failures (exit code 1) do not prevent writing the CSS.
  diagnostics.push(
    ...checkStatic({
      nodes,
      theme,
      guarantees,
      minified: compiled.minified,
      componentBytes: compiled.componentBytes,
    }),
  );
  return { css: compiled.css, map: compiled.map, guarantees, nodes, theme, diagnostics };
}

/**
 * In integrate mode, a `target` selector must not style the whole site or the page itself
 * (docs/01 principle 10, docs/05 §4, D-068). When some selectors of the list are scoped, the fix keeps them.
 */
function globalTargets(nodes: readonly TopNode[]): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  for (const node of nodes) {
    if (node.type !== 'target') continue;
    const found = globalSelectors(node.selector);
    if (!found) continue;
    const names = found.global.map((s) => `\`${s}\``).join(', ');
    const first = found.global[0]!;
    const message = found.page
      ? `In integrate mode, a \`target\` cannot style the page itself (${names}): the site keeps its own base styles (principle 10). Target an element of the site by its class, id or \`data-\` attribute.`
      : `In integrate mode, a \`target\` selector must be scoped by a class, an id or a \`data-\` attribute of the site: ${names} would style matching elements across the whole site (principle 10). Scope it, for example \`.your-section ${first}\`.`;
    diagnostics.push(diagnostic('VRN214', message, { span: node.selectorSpan, fix: found.kept.length > 0 ? [keepScoped(node, found.kept)] : [] }));
  }
  return diagnostics;
}

function keepScoped(node: TargetNode, kept: string[]): ReturnType<typeof replaceFix> {
  const quoted = `"${kept.join(', ').replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
  return replaceFix(`Keep only the scoped selectors ${quoted}`, node.selectorSpan, quoted);
}

/** Integrate mode imports the theme (docs/05 §2); without `theme from`, the generated theme is used (D-048). */
function resolveTheme(nodes: readonly TopNode[], host: SourceHost): { theme?: Theme; diagnostics: Diagnostic[] } {
  const themeFrom = nodes.find((node): node is ThemeFromNode => node.type === 'theme-from');
  if (themeFrom) return importTheme(themeFrom, nodes, host);
  const themeNode = nodes.find((node): node is ThemeNode => node.type === 'theme');
  return generateTheme(themeParams(themeNode));
}

/**
 * Completes the `VRN209` diagnostics of a misplaced `color <literal>` (`STYLE_INSTEAD`) with a fix
 * to the theme's nearest text role, so that one fix is enough (`text danger`, not `text #f00`
 * then `VRN400`). Other diagnostics are returned unchanged.
 */
function insteadFixes(diagnostics: Diagnostic[], nodes: readonly TopNode[], config: Config, host: SourceHost): Diagnostic[] {
  const pending = new Map<string, Declaration>();
  const key = (file: string, line: number, col: number) => `${file}:${line}:${col}`;
  const open = new Set(diagnostics.filter((d) => d.code === 'VRN209' && d.fix.length === 0 && d.source).map((d) => key(d.source!.file, d.source!.line, d.source!.col)));
  if (open.size === 0) return diagnostics;
  const visit = (block: Block, context: Context): void => {
    for (const item of block.items) {
      if (item.type === 'declaration') {
        const start = item.keywordSpan.start;
        const id = key(item.keywordSpan.file, start.line, start.col);
        const instead = STYLE_INSTEAD[item.keyword];
        if (instead && findKeyword(instead.keyword, context) && item.args.length === 1 && item.args[0]!.kind !== 'BLOCK' && open.has(id)) pending.set(id, item);
      } else if (item.type === 'ensures') {
        visit(item.body, 'ensures');
      } else if (item.type !== 'raw' && item.type !== 'when') {
        visit(item.body, item.type);
      }
    }
  };
  for (const node of nodes) if (node.type !== 'use') visit(node.body, node.type);
  if (pending.size === 0) return diagnostics;

  const themeFrom = nodes.some((node) => node.type === 'theme-from');
  if (themeFrom && config.mode !== 'integrate') return diagnostics;
  const { theme } = resolveTheme(nodes, host);
  if (!theme) return diagnostics;
  return diagnostics.map((d) => {
    const decl = d.code === 'VRN209' && d.fix.length === 0 && d.source ? pending.get(key(d.source.file, d.source.line, d.source.col)) : undefined;
    const arg = decl?.args[0];
    if (!decl || !arg || arg.kind === 'BLOCK') return d;
    const role = nearestRole(arg.text, theme);
    if (!role) return d;
    const text = `${STYLE_INSTEAD[decl.keyword]!.keyword} ${role.step}`;
    return { ...d, fix: [{ ...replaceFix(`Replace with \`${text}\``, decl.span, text), result: role.result }] };
  });
}

function hasUsageError(diagnostics: readonly Diagnostic[]): boolean {
  return diagnostics.some((d) => d.severity === 'error' && isUsageError(d.code));
}
