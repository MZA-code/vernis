/** `vernis build`: steps 1 to 6 of docs/04 §1. */
import { compile, type SourceMap } from './compile/compile.js';
import { resolveGuarantees, type Guarantees } from './guarantees/resolve.js';
import { checkStatic } from './guarantees/static.js';
import type { Config } from './config.js';
import type { ThemeFromNode, ThemeNode, TopNode } from './parser/ast.js';
import { loadProgram, type SourceHost } from './resolve/load.js';
import { diagnostic, isUsageError, type Diagnostic } from './schema/diagnostics.js';
import { generateTheme, type Theme } from './theme/generate.js';
import { importTheme } from './theme/import.js';
import { themeParams } from './theme/params.js';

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
  if (hasUsageError(diagnostics)) return { stopped: true, diagnostics };

  const themeFrom = program.nodes.find((node): node is ThemeFromNode => node.type === 'theme-from');
  if (config.mode === 'create' && themeFrom) {
    diagnostics.push(
      diagnostic('VRN900', '`theme from` imports a design system: set `"mode": "integrate"` in the configuration, or use `theme { … }`.', {
        span: themeFrom.span,
      }),
    );
    return { stopped: true, diagnostics };
  }

  // Integrate mode imports the theme (docs/05 §2); without `theme from`, the generated theme is used (D-048).
  let theme: Theme;
  if (themeFrom) {
    const imported = importTheme(themeFrom, program.nodes, host);
    diagnostics.push(...imported.diagnostics);
    if (!imported.theme) return { stopped: true, diagnostics };
    theme = imported.theme;
  } else {
    const themeNode = program.nodes.find((node): node is ThemeNode => node.type === 'theme');
    const generated = generateTheme(themeParams(themeNode));
    diagnostics.push(...generated.diagnostics);
    theme = generated.theme;
  }

  const resolved = resolveGuarantees(program.nodes, theme);
  diagnostics.push(...resolved.diagnostics);
  if (hasUsageError(resolved.diagnostics)) return { stopped: true, diagnostics };
  return { nodes: program.nodes, theme, guarantees: resolved.guarantees, stopped: false, diagnostics };
}

export function build(config: Config, host: SourceHost, options: BuildOptions = {}): BuildResult {
  const prepared = prepare(config, host);
  const { nodes, theme, guarantees, diagnostics } = prepared;
  if (prepared.stopped || !nodes || !theme || !guarantees) return { diagnostics };

  const compiled = compile(nodes, theme, config, { minify: options.minify ?? false, filename: config.out });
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

function hasUsageError(diagnostics: readonly Diagnostic[]): boolean {
  return diagnostics.some((d) => d.severity === 'error' && isUsageError(d.code));
}
