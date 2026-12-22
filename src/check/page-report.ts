/** Diagnostics about the pages themselves: missing compiled CSS (VRN407), problems while loading (VRN904). */
import { readFileSync } from 'node:fs';
import { posix } from 'node:path';
import { diagnostic, type Diagnostic, type Fix, type Span } from '../schema/diagnostics.js';
import { positionOf } from './fixes.js';
import type { PageRef } from './pages.js';
import type { CheckInput, Observation } from './types.js';

/** Pages that no style sheet of their own gives the compiled CSS, in page order. */
export function pagesWithoutCss(observations: readonly Observation[]): PageRef[] {
  return distinctPages(observations.filter((o) => o.loadsCss === false));
}

/**
 * VRN407: without this warning, a page that forgets its `<link>` is green, because `check` injects
 * the CSS, and has no style in production (A-002). Integrate mode only counts these pages: the
 * site's bundler may add the CSS later.
 */
export function missingCss(pages: readonly PageRef[], input: CheckInput, outPath: string | undefined): Diagnostic[] {
  const { config } = input;
  return pages.map((page) => {
    const found = outPath ? linkFix(page, outPath) : undefined;
    const how = config.inject ? '`check` injected it for the measures, but in production the page has no Vernis style' : 'the page was measured without it';
    return diagnostic('VRN407', `Page ${page.name} does not load the compiled CSS: ${how}. Link ${config.out} in its <head>.`, found ? { span: found.span, fix: [found.fix] } : {});
  });
}

/** `<link rel="stylesheet">` before `</head>`, relative to the page. */
function linkFix(page: PageRef, outPath: string): { span: Span; fix: Fix } | undefined {
  if (!page.file || page.servedPath === undefined) return undefined;
  const html = readFileSync(page.file, 'utf8');
  const head = /<\/head\s*>/i.exec(html);
  if (!head) return undefined;
  const link = `<link rel="stylesheet" href="${posix.relative(posix.dirname(`/${page.servedPath}`), outPath)}">`;
  const at = positionOf(html, head.index);
  // On its own line, the closing tag keeps it and the link takes the line above.
  const indent = /(?:^|\n)([ \t]*)$/.exec(html.slice(0, head.index))?.[1];
  const newText = indent === undefined ? link : `  ${link}\n${indent}`;
  return { span: { file: page.name, start: at, end: at }, fix: { label: `Add ${link}`, edits: [{ file: page.name, range: { start: at, end: at }, newText }] } };
}

/** Problems listed per page: the first ones say enough. */
const MAX_PROBLEMS = 5;

/** VRN904: one warning per page, since what is missing or late was not measured (A-010). */
export function pageProblems(observations: readonly Observation[]): Diagnostic[] {
  return distinctPages(observations.filter((o) => (o.problems?.length ?? 0) > 0)).map((page) => {
    const problems = [...new Set(observations.filter((o) => o.page.name === page.name).flatMap((o) => o.problems ?? []))];
    const more = problems.length > MAX_PROBLEMS ? `; and ${problems.length - MAX_PROBLEMS} more` : '';
    return diagnostic('VRN904', `Page ${page.name} had problems while it was checked: ${problems.slice(0, MAX_PROBLEMS).join('; ')}${more}. What they prevent from showing is not measured.`);
  });
}

function distinctPages(observations: readonly Observation[]): PageRef[] {
  return [...new Map(observations.map((o) => [o.page.name, o.page])).values()];
}
