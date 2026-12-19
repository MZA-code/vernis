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

export function build(config: Config, host: SourceHost, options: BuildOptions = {}): BuildResult {
  const program = loadProgram(config.entry, host);
  const diagnostics = [...program.diagnostics];
  if (hasUsageError(diagnostics)) return { diagnostics };

  const themeFrom = program.nodes.find((node): node is ThemeFromNode => node.type === 'theme-from');
  if (config.mode === 'create' && themeFrom) {
    diagnostics.push(
      diagnostic('VRN900', '`theme from` imports a design system: set `"mode": "integrate"` in the configuration, or use `theme { … }`.', {
        span: themeFrom.span,
      }),
    );
    return { diagnostics };
  }

  // Integrate mode imports the theme (docs/05 §2); without `theme from`, the generated theme is used (D-048).
  let theme: Theme;
  if (themeFrom) {
    const imported = importTheme(themeFrom, program.nodes, host);
    diagnostics.push(...imported.diagnostics);
    if (!imported.theme) return { diagnostics };
    theme = imported.theme;
  } else {
    const themeNode = program.nodes.find((node): node is ThemeNode => node.type === 'theme');
    const generated = generateTheme(themeParams(themeNode));
    diagnostics.push(...generated.diagnostics);
    theme = generated.theme;
  }

  const resolved = resolveGuarantees(program.nodes, theme);
  diagnostics.push(...resolved.diagnostics);
  if (hasUsageError(resolved.diagnostics)) return { diagnostics };

  const compiled = compile(program.nodes, theme, config, { minify: options.minify ?? false, filename: config.out });
  diagnostics.push(...compiled.diagnostics);
  if (hasUsageError(compiled.diagnostics) || compiled.diagnostics.some((d) => d.code === 'VRN107')) return { diagnostics };

  // Static guarantee failures (exit code 1) do not prevent writing the CSS.
  diagnostics.push(
    ...checkStatic({
      nodes: program.nodes,
      theme,
      guarantees: resolved.guarantees,
      minified: compiled.minified,
      componentBytes: compiled.componentBytes,
    }),
  );
  return { css: compiled.css, map: compiled.map, guarantees: resolved.guarantees, nodes: program.nodes, theme, diagnostics };
}

function hasUsageError(diagnostics: readonly Diagnostic[]): boolean {
  return diagnostics.some((d) => d.severity === 'error' && isUsageError(d.code));
}
