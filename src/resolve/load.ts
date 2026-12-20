import { posix } from 'node:path';
import type { TopNode, UseNode } from '../parser/ast.js';
import { parse } from '../parser/parser.js';
import { diagnostic, replaceFix, type Diagnostic } from '../schema/diagnostics.js';
import { isAbsolutePath, leavesProject } from '../util/text.js';
import { freeName, validateFile } from './validate.js';

/** Reads source files; paths are relative to the config directory, with `/` separators. */
export interface SourceHost {
  readFile(path: string): string | undefined;
}

export interface LoadedProgram {
  /** Top-level nodes of every file, with `use` expanded depth-first in place (docs/02 §2). */
  nodes: TopNode[];
  /** Files in inclusion order. */
  files: string[];
  diagnostics: Diagnostic[];
}

/** Blocks allowed at most once in the whole program; `theme` and `theme from` share one slot. */
const SINGLE_BLOCKS: Partial<Record<TopNode['type'], string>> = {
  theme: 'theme',
  'theme-from': 'theme',
  policy: 'policy',
  defaults: 'defaults',
  page: 'page',
};

/**
 * Parses and validates the program reachable from `entry` by following `use`:
 * relative paths, depth-first expansion, single inclusion, cycle and duplicate detection.
 */
export function loadProgram(entry: string, host: SourceHost): LoadedProgram {
  const result: LoadedProgram = { nodes: [], files: [], diagnostics: [] };
  const stack: string[] = [];
  const done = new Set<string>();

  const visit = (path: string, from?: UseNode): void => {
    if (stack.includes(path)) {
      const cycle = [...stack.slice(stack.indexOf(path)), path].join(' → ');
      const fix = from ? [{ label: `Remove use "${from.path}"`, edits: [{ file: from.span.file, range: { start: from.span.start, end: from.span.end }, newText: '' }] }] : [];
      result.diagnostics.push(diagnostic('VRN206', `Use cycle: ${cycle}. Remove one of these \`use\`.`, from ? { span: from.pathSpan, fix } : {}));
      return;
    }
    if (done.has(path)) return;
    const text = host.readFile(path);
    if (text === undefined) {
      result.diagnostics.push(diagnostic('VRN205', `File not found: \`${path}\` (\`use\` paths are relative to the file that contains them).`, from ? { span: from.pathSpan } : {}));
      return;
    }
    const { ast, diagnostics } = parse(text, path);
    result.diagnostics.push(...diagnostics, ...validateFile(ast));
    result.files.push(path);
    stack.push(path);
    for (const node of ast.nodes) {
      if (node.type !== 'use') {
        result.nodes.push(node);
        continue;
      }
      if (!node.path.endsWith('.vrn')) {
        result.diagnostics.push(diagnostic('VRN201', `\`use\` needs a path ending in \`.vrn\`, got \`${node.path}\`.`, { span: node.pathSpan }));
        continue;
      }
      if (isAbsolutePath(node.path)) {
        result.diagnostics.push(diagnostic('VRN201', `\`use\` needs a path relative to the file that contains it, got the absolute path \`${node.path}\`.`, { span: node.pathSpan }));
        continue;
      }
      const target = posix.normalize(posix.join(posix.dirname(path), node.path));
      if (leavesProject(target)) {
        result.diagnostics.push(diagnostic('VRN213', `\`use "${node.path}"\` leaves the folder of vernis.config.json (${target}): the map and the report will name a path outside the project.`, { span: node.pathSpan }));
      }
      visit(target, node);
    }
    stack.pop();
    done.add(path);
  };

  visit(posix.normalize(entry));
  result.diagnostics.push(...programChecks(result.nodes));
  return result;
}

function programChecks(nodes: readonly TopNode[]): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  const components = new Map<string, TopNode & { type: 'component' }>();
  const singles = new Map<string, TopNode>();
  for (const node of nodes) {
    if (node.type === 'component') {
      const first = components.get(node.name);
      if (first) {
        const replacement = freeName(node.name, new Set(nodes.flatMap((n) => (n.type === 'component' ? [n.name] : []))));
        diagnostics.push(
          diagnostic('VRN203', `Component \`${node.name}\` is already defined in ${first.nameSpan.file}:${first.nameSpan.start.line}: merge the two blocks, or rename this one.`, {
            span: node.nameSpan,
            fix: [replaceFix(`Rename to ${replacement}`, node.nameSpan, replacement)],
          }),
        );
      } else {
        components.set(node.name, node);
      }
      continue;
    }
    const slot = SINGLE_BLOCKS[node.type];
    if (slot === undefined) continue;
    const first = singles.get(slot);
    if (first) {
      const keywordEnd = { line: node.span.start.line, col: node.span.start.col + slot.length };
      diagnostics.push(
        diagnostic('VRN207', `Only one \`${slot}\` block is allowed per program; the first is in ${first.span.file}:${first.span.start.line}.`, {
          span: { file: node.span.file, start: node.span.start, end: keywordEnd },
        }),
      );
    } else {
      singles.set(slot, node);
    }
  }
  return diagnostics;
}

/** Parses and validates a single source with no `use` resolution (docs snippets, tests). */
export function checkSource(source: string, file = 'main.vrn'): LoadedProgram {
  return loadProgram(file, { readFile: (path) => (path === file ? source : undefined) });
}
