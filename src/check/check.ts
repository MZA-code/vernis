/**
 * Render checks (docs/04 §4): pages × widths × schemes in Chromium, measured with an injected
 * script and axe-core, attributed to their `.vrn` source through vernis.map.json, grouped, and
 * given a fix when one is known.
 */
import { availableParallelism } from 'node:os';
import { relative, resolve, sep } from 'node:path';
import { chromium, type Browser } from 'playwright';
import type { SourceMap } from '../compile/compile.js';
import { diagnostic, type Diagnostic } from '../schema/diagnostics.js';
import { group } from './group.js';
import { missingCss, pageProblems, pagesWithoutCss } from './page-report.js';
import { pageSlugs, resolvePages } from './pages.js';
import { Program } from './program.js';
import { startServer, type PageServer } from './server.js';
import type { CheckInput, CheckResult, CheckSummary, Observation, Scheme } from './types.js';
import { firstLine, sweep, visit, type VisitOptions } from './visit.js';

export type { CheckInput, CheckResult, CheckSummary, Scheme } from './types.js';

/**
 * Pages open at once: 6, fewer on a machine with fewer cores. The output does not depend on it
 * (observations are sorted back into their order). 10 pages × 6 widths × 2 modes: 15 s with 4, 12 s with 6 (R-012).
 */
const CONCURRENCY = Math.max(2, Math.min(6, availableParallelism()));

export async function runChecks(input: CheckInput): Promise<CheckResult> {
  const { config, compiled } = input;
  const diagnostics: Diagnostic[] = [];
  const schemes: Scheme[] = config.schemes ?? defaultSchemes(input);
  const viewports = [...config.viewports];
  const summary: CheckSummary = { pages: 0, viewports, schemes, outsideScope: 0, fitsWidths: 0, injected: 0, unmeasured: { iframes: 0, shadowRoots: 0 } };

  const { pages, diagnostics: pageErrors } = resolvePages(input.pages ?? config.pages, input.configDir, config.root);
  diagnostics.push(...pageErrors);
  if (pages.length === 0) {
    if (pageErrors.length === 0) diagnostics.push(diagnostic('VRN900', 'No pages to check: set "pages" in the configuration or pass --pages <url|glob>.'));
    return { diagnostics, summary };
  }
  summary.pages = pages.length;

  const rootDir = resolve(input.configDir, config.root);
  const outFile = resolve(input.configDir, config.out);
  const outPath = outFile.startsWith(rootDir + sep) ? `/${relative(rootDir, outFile).split(sep).join('/')}` : undefined;
  const overrides = new Map<string, string>(compiled && outPath ? [[outPath, compiled.css]] : []);
  const needsServer = pages.some((page) => page.servedPath !== undefined);
  let server: PageServer | undefined;
  let browser: Browser | undefined;
  try {
    if (needsServer) server = await startServer(rootDir, overrides);
    try {
      browser = input.browser ?? (await chromium.launch(input.executablePath ? { executablePath: input.executablePath } : {}));
    } catch (error) {
      diagnostics.push(diagnostic('VRN902', `Chromium could not start (${firstLine(error)}). Install it with "npx playwright install chromium".`));
      return { diagnostics, summary };
    }
    const program = new Program(input);
    // Contrast hardly depends on the width: the narrowest and the widest show every element that a breakpoint hides.
    const stateWidths = [...new Set([Math.min(...viewports), Math.max(...viewports)])];
    const options: VisitOptions = { program, server, outPath, slugs: pageSlugs(pages), stateWidths };
    // Order fixed by width, scheme and page, whatever the order in which the visits finish.
    const combos = viewports.flatMap((width) => schemes.map((scheme) => ({ width, scheme })));
    const results: Observation[] = [];
    const visits = combos.map(({ width, scheme }, index) => async () => {
      const browserContext = await browser!.newContext({ viewport: { width, height: config.viewportHeight }, colorScheme: scheme, deviceScaleFactor: 1 });
      try {
        // One visit per page waits for late content (A-027): spread over the combinations, these waits run in parallel.
        for (const [i, page] of pages.entries()) results.push(await visit(options, browserContext, page, width, scheme, index * pages.length + i, i % combos.length === index));
      } finally {
        await browserContext.close();
      }
    });
    const sweeps = program.fitsRanges.length === 0 ? [] : pages.map((page, i) => async () => {
      const browserContext = await browser!.newContext({ viewport: { width: viewports[0]!, height: config.viewportHeight }, colorScheme: schemes[0]!, deviceScaleFactor: 1 });
      try {
        results.push(...(await sweep(options, browserContext, page, viewports, schemes[0]!, combos.length * pages.length + i)));
      } finally {
        await browserContext.close();
      }
    });
    await pool([...visits, ...sweeps], CONCURRENCY);
    results.sort((a, b) => a.order - b.order);
    const unreachable = new Set<string>();
    for (const result of results) {
      if (result.error) {
        if (!unreachable.has(result.page.name)) diagnostics.push(diagnostic('VRN901', `Page ${result.page.name} could not be loaded: ${result.error}.`));
        unreachable.add(result.page.name);
      }
    }
    const measured = withoutScrolledText(results.filter((r) => !r.error));
    const grouped = group(measured, program, { viewports, schemes, stateWidths });
    diagnostics.push(...grouped.diagnostics);
    summary.outsideScope = grouped.outsideScope;
    if (input.ignore?.length) summary.ignored = input.ignore.map((entry, i) => ({ ...entry, count: grouped.ignored[i]! }));
    summary.fitsWidths = program.fitsRanges.length === 0 ? 0 : new Set(measured.map((r) => r.width)).size;
    summary.unmeasured = unmeasured(measured);
    diagnostics.push(...pageProblems(measured));
    const bare = pagesWithoutCss(measured);
    if (config.inject) summary.injected = bare.length;
    if (config.mode === 'create') diagnostics.push(...missingCss(bare, input, outPath));
    if (compiled && unreachable.size < pages.length) diagnostics.push(...unusedComponents(compiled.map, results));
  } finally {
    if (browser !== input.browser) await browser?.close();
    await server?.close();
  }
  return { diagnostics, summary };
}

function defaultSchemes(input: CheckInput): Scheme[] {
  // `audit` knows nothing of the page: a dark mode nobody looked at must not pass as verified (A-040, D-095).
  if (!input.compiled) return ['light', 'dark'];
  if (input.config.mode === 'integrate') return ['light'];
  const scheme = input.compiled.theme.params.scheme;
  return scheme === 'auto' ? ['light', 'dark'] : [scheme];
}

/**
 * axe-core cannot read the text that a `scroll x` container hides at a narrow width. It is not a doubt
 * when the same element was read at another width, in the same scheme: contrast does not depend on it.
 */
function withoutScrolledText(observations: Observation[]): Observation[] {
  const key = (obs: Observation, selector: string): string => JSON.stringify([obs.page.name, obs.scheme, selector]);
  const read = new Set(observations.flatMap((obs) => (obs.contrast ?? []).map((node) => key(obs, node.item.selector))));
  return observations.map((obs) => (obs.incomplete ? { ...obs, incomplete: obs.incomplete.filter((item) => !item.scrolled || !read.has(key(obs, item.selector))) } : obs));
}

/** Frames and shadow roots of the pages, each page at the width that shows most of them. */
function unmeasured(observations: readonly Observation[]): CheckSummary['unmeasured'] {
  const byPage = new Map<string, CheckSummary['unmeasured']>();
  for (const { page, probe } of observations) {
    const most = byPage.get(page.name) ?? { iframes: 0, shadowRoots: 0 };
    byPage.set(page.name, { iframes: Math.max(most.iframes, probe!.unmeasured.iframes), shadowRoots: Math.max(most.shadowRoots, probe!.unmeasured.shadowRoots) });
  }
  const all = [...byPage.values()];
  return { iframes: all.reduce((sum, p) => sum + p.iframes, 0), shadowRoots: all.reduce((sum, p) => sum + p.shadowRoots, 0) };
}

/** VRN404: a component whose classes appear in none of the checked pages. */
function unusedComponents(map: SourceMap, observations: Observation[]): Diagnostic[] {
  const seen = new Set(observations.flatMap((o) => o.probe?.seen ?? []));
  const result: Diagnostic[] = [];
  for (const [cls, entry] of Object.entries(map.classes)) {
    if (entry.part || entry.variant) continue;
    const used = [...seen].some((s) => s === cls || s.startsWith(`${cls}__`) || s.startsWith(`${cls}--`));
    if (used) continue;
    result.push(
      diagnostic('VRN404', `Component \`${entry.component}\` (class ${cls}) appears in none of the checked pages: its guarantees were not measured.`, {
        span: { file: entry.file, start: { line: entry.line, col: entry.col }, end: { line: entry.line, col: entry.col } },
        component: entry.component,
      }),
    );
  }
  return result;
}

async function pool(tasks: readonly (() => Promise<void>)[], size: number): Promise<void> {
  let next = 0;
  const workers = Array.from({ length: Math.min(size, tasks.length) }, async () => {
    while (next < tasks.length) await tasks[next++]!();
  });
  await Promise.all(workers);
}
