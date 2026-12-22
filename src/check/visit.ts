/** Drives one page in Chromium: loads it, brings it to a stable state, measures it (docs/04 §4, points 3 and 4). */
import { join } from 'node:path';
import axeCore from 'axe-core';
import type { BrowserContext, Page } from 'playwright';
import type { PageRef } from './pages.js';
import { probe } from './probe.js';
import type { Program } from './program.js';
import type { PageServer } from './server.js';
import type { ContrastNode, ForcedState, Observation, Scheme, StateContrast, StateSource } from './types.js';

export interface VisitOptions {
  program: Program;
  server: PageServer | undefined;
  /** Path of `out` on the local server, when it is under `root`. */
  outPath: string | undefined;
  /** File name of each page's screenshots, by page name. */
  slugs: ReadonlyMap<string, string>;
  /** Widths where the contrast of the states is measured. */
  stateWidths: readonly number[];
}

/** How long after its first measure a page is looked at again, for content that comes late (A-027). */
const LATE_MS = 1000;

/** How long `waitFor` waits for its selector. */
const WAIT_FOR_MS = 10_000;

/** Step of the width sweep, in px: catches an overflow that no media query announces (`switch at`, container queries). */
const SWEEP_STEP = 80;

/** Loads the page and brings it to its state at rest; returns what prevented it, if anything. */
async function open(tab: Page, { program, server, outPath }: VisitOptions, page: PageRef): Promise<string | undefined> {
  const { compiled, config } = program.input;
  const url = page.url ?? `${server!.origin}/${page.servedPath!.split('/').map(encodeURIComponent).join('/')}`;
  if (compiled && config.inject) {
    // Injected while the document is parsed (DOMContentLoaded), before the first rendering,
    // rather than after `load`: a sheet added after the first style computation would start
    // the transitions of `interactive` and the colors would be measured mid-transition (R-001).
    const href = server && outPath ? `${server.origin}${outPath}` : '';
    await tab.addInitScript(injectStyle, { css: compiled.css, href });
  }
  const response = await tab.goto(url, { waitUntil: 'load', timeout: 30_000 });
  if (!response || response.status() >= 400) return `HTTP ${response?.status() ?? 'no response'}`;
  if (typeof config.waitFor === 'number') await tab.waitForTimeout(config.waitFor);
  else if (config.waitFor !== undefined) {
    const timeout = program.input.waitForMs ?? WAIT_FOR_MS;
    try {
      await tab.waitForSelector(`css=${config.waitFor}`, { state: 'attached', timeout });
    } catch {
      return `"waitFor" (${config.waitFor}) matched no element within ${timeout / 1000} s`;
    }
  }
  await tab.evaluate(() => document.fonts.ready.then(() => undefined));
  await atRest(tab);
  return undefined;
}

/**
 * The state every measurement reads: nothing under the mouse, transitions and finite animations at
 * their end, infinite animations removed (the page's own and Vernis'), whether the CSS is injected
 * or linked. Leaving `:hover` starts a transition: the animations are settled after it (A-005).
 * The mouse leaves the page every time, hovered or not: it starts at (0, 0), and Chromium may apply
 * its hover after a script looked for one (A-024).
 */
export async function atRest(tab: Page): Promise<void> {
  await tab.mouse.move(-10, -10);
  // The page learns about the move at its next frame. `html:hover`, not `:hover`: without a doctype,
  // a bare `:hover` only matches links (quirks mode).
  await tab.waitForFunction(() => document.querySelector('html:hover') === null, undefined, { timeout: 1000 }).catch(() => undefined);
  await tab.evaluate(settleAnimations);
}

/** What changes when a script renders late: the elements of the page (not its scripts and styles) and its width. */
function content(): { elements: number; width: number } {
  return { elements: document.querySelectorAll('body :not(script, style, link, meta, template, noscript)').length, width: document.documentElement.scrollWidth };
}

/** Measures a page at one width and in one scheme. `watchLate`: also reports content that comes after the measures. */
export async function visit(options: VisitOptions, browserContext: BrowserContext, page: PageRef, width: number, scheme: Scheme, order: number, watchLate = false): Promise<Observation> {
  const { program, server } = options;
  const observation: Observation = { order, page, width, scheme };
  const tab = await browserContext.newPage();
  const problems = watchProblems(tab, server?.origin);
  try {
    const error = await open(tab, options, page);
    if (error) return { ...observation, error };
    const start = performance.now();
    const before = watchLate ? await tab.evaluate(content) : undefined;
    observation.probe = await tab.evaluate(probe, program.params);
    if (program.input.compiled) observation.loadsCss = await tab.evaluate(loadsVernis, program.input.config.out.split('/').at(-1)!);

    // axe-core takes a page without a background for white; in dark mode, the browser paints it dark.
    if (!program.input.compiled) await tab.evaluate(paintCanvas);
    const measured = await contrastOf(tab, program);
    observation.contrast = measured.nodes;
    observation.incomplete = measured.incomplete;

    if (program.input.screenshots) {
      await tab.screenshot({ path: join(program.input.screenshots, `${options.slugs.get(page.name)!}-${width}-${scheme}.png`), fullPage: true });
    }
    observation.problems = [...problems];
    // Last: forcing a state changes the page.
    if (program.states.length > 0 && options.stateWidths.includes(width)) observation.states = await measureStates(tab, program);
    if (before) {
      await tab.waitForTimeout(Math.max(0, LATE_MS - (performance.now() - start)));
      const after = await tab.evaluate(content);
      if (after.elements !== before.elements || after.width !== before.width) {
        const advice = program.input.config.waitFor === undefined ? 'set "waitFor" in the configuration' : 'choose a later "waitFor"';
        observation.problems.push(`its content still changed after it was measured (${advice} to measure its final state)`);
      }
    }
  } catch (error) {
    observation.error = firstLine(error);
  } finally {
    await tab.close();
  }
  return observation;
}

/** Writes down the background that the browser already paints behind a page that sets none. */
function paintCanvas(): void {
  const plain = [document.documentElement, document.body].every((e) => {
    const { backgroundColor, backgroundImage } = getComputedStyle(e);
    return backgroundImage === 'none' && /(,|\/)\s*0\)$/.test(backgroundColor);
  });
  if (plain) document.documentElement.style.setProperty('background-color', 'Canvas', 'important');
}

/** JavaScript errors, failed requests and HTTP errors of the page, without the port of the local server. */
function watchProblems(tab: Page, origin: string | undefined): Set<string> {
  const problems = new Set<string>();
  const add = (text: string) => problems.add(origin ? text.replaceAll(origin, '') : text);
  tab.on('pageerror', (error) => add(`JavaScript error: ${firstLine(error)}`));
  tab.on('requestfailed', (request) => {
    const reason = request.failure()?.errorText ?? 'failed';
    if (reason !== 'net::ERR_ABORTED') add(`${request.url()} failed (${reason})`);
  });
  tab.on('response', (response) => {
    if (response.status() >= 400 && response.request().resourceType() !== 'document') add(`${response.url()} answered HTTP ${response.status()}`);
  });
  return problems;
}

/** Contrast of every text node that axe-core reads in the page itself, or in the elements of `include`. */
async function contrastOf(tab: Page, program: Program, include: readonly StateSource[] = []): Promise<{ nodes: (ContrastNode & { forced?: StateSource })[]; incomplete: Observation['incomplete'] & object }> {
  const rules = program.needsAAA() ? ['color-contrast', 'color-contrast-enhanced'] : ['color-contrast'];
  // Frames are other documents, without Vernis classes: their nodes would be attributed to an element
  // of the page that happens to match the same selector (A-006).
  if (!(await tab.evaluate(() => 'axe' in window))) await tab.evaluate(axeCore.source);
  const axe = await tab.evaluate(runAxe, { rules, include: include.map((s) => s.selector) });
  const nodes = new Map<string, Omit<ContrastNode, 'item'>>();
  const incomplete = new Set<string>();
  // A target of several selectors goes through a frame, an array of selectors through a shadow root.
  const own = (target: readonly unknown[]): string | undefined => (target.length === 1 && typeof target[0] === 'string' ? target[0] : undefined);
  for (const [list, fails] of [
    [axe.violations, true],
    [axe.passes, false],
  ] as const) {
    for (const rule of list) {
      for (const node of rule.nodes) {
        const selector = own(node.target);
        if (selector === undefined) continue;
        const { data } = node;
        const entry = nodes.get(selector) ?? { ratio: data.contrastRatio ?? 21, failsAA: false, failsAAA: false };
        if (data.bgColor) entry.background = data.bgColor;
        if (rule.id === 'color-contrast' && fails) entry.failsAA = true;
        if (rule.id === 'color-contrast-enhanced' && fails) entry.failsAAA = true;
        if (data.contrastRatio !== undefined) entry.ratio = Math.min(entry.ratio, data.contrastRatio);
        nodes.set(selector, entry);
      }
    }
  }
  for (const rule of axe.incomplete) {
    if (rule.id !== 'color-contrast') continue;
    for (const node of rule.nodes) {
      const selector = own(node.target);
      if (selector !== undefined) incomplete.add(selector);
    }
  }
  const selectors = [...nodes.keys(), ...incomplete];
  const { owners, fgs, forced } = await tab.evaluate(probe, { ...program.params, selectors, states: include.map((s) => s.selector) });
  const result: Awaited<ReturnType<typeof contrastOf>> = { nodes: [], incomplete: [] };
  selectors.forEach((selector, i) => {
    const item = owners[i];
    if (!item) return;
    const node = nodes.get(selector);
    const fg = fgs[i];
    const at = forced[i];
    const state = at === null || at === undefined ? undefined : include[at];
    if (node) result.nodes.push({ item, ...node, ...(fg ? { fg } : {}), ...(state ? { forced: state } : {}) });
    else result.incomplete.push(item);
  });
  return result;
}

interface AxeRule {
  id: string;
  nodes: { target: unknown[]; data: { contrastRatio?: number; bgColor?: string } }[];
}

/**
 * Runs axe-core in the page and returns only what the contrast rule reads. Called directly rather than
 * through its Playwright wrapper, which took 180 ms per call instead of 20 (D-070).
 */
async function runAxe({ rules, include }: { rules: string[]; include: string[] }): Promise<Record<'violations' | 'passes' | 'incomplete', AxeRule[]>> {
  const { axe } = window as unknown as { axe: typeof axeCore };
  const context = include.length > 0 ? { include: include.map((selector) => [selector]) } : document;
  const results = await axe.run(context as axeCore.ElementContext, { runOnly: { type: 'rule', values: rules }, iframes: false });
  const compact = (list: axeCore.Result[]): AxeRule[] =>
    list.map((rule) => ({ id: rule.id, nodes: rule.nodes.map((node) => ({ target: node.target as unknown[], data: (node.any[0]?.data ?? {}) as AxeRule['nodes'][number]['data'] })) }));
  return { violations: compact(results.violations), passes: compact(results.passes), incomplete: compact(results.incomplete) };
}

/** Pseudo-classes forced together: a pressed element is also hovered. */
const PSEUDO: Record<ForcedState, string[]> = { hover: ['hover'], focus: ['focus', 'focus-visible'], active: ['active', 'hover'] };

/**
 * Contrast of the elements whose `state` changes colors, with the pseudo-class forced on them
 * (docs/03 §3.3). The DevTools protocol does it without moving the mouse: no script of the page runs.
 */
async function measureStates(tab: Page, program: Program): Promise<StateContrast[]> {
  const client = await tab.context().newCDPSession(tab);
  await client.send('DOM.enable');
  await client.send('CSS.enable');
  const { root } = await client.send('DOM.getDocument', { depth: 0 });
  const result: StateContrast[] = [];
  for (const state of Object.keys(PSEUDO) as ForcedState[]) {
    const present: StateSource[] = [];
    const nodeIds = new Set<number>();
    for (const source of program.states.filter((s) => s.state === state)) {
      const found = await client.send('DOM.querySelectorAll', { nodeId: root.nodeId, selector: source.selector });
      if (found.nodeIds.length > 0) present.push(source);
      for (const id of found.nodeIds) nodeIds.add(id);
    }
    if (present.length === 0) continue;
    for (const nodeId of nodeIds) await client.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: PSEUDO[state] });
    await tab.evaluate(settleAnimations);
    const { nodes } = await contrastOf(tab, program, present);
    result.push({ nodes: nodes.filter((n): n is ContrastNode & { forced: StateSource } => n.forced !== undefined) });
    for (const nodeId of nodeIds) await client.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: [] });
    await tab.evaluate(settleAnimations);
  }
  return result;
}

/**
 * Measures `fits` on one page resized to many widths (docs/03 §3.1): the bounds of every range, the
 * thresholds of the page's media queries (± 1 px) and a regular step. The configured widths are left
 * to `visit`, except those that no visit measured.
 */
export async function sweep(options: VisitOptions, browserContext: BrowserContext, page: PageRef, visited: readonly number[], scheme: Scheme, order: number): Promise<Observation[]> {
  const { program } = options;
  const { fitsRanges, input } = program;
  const tab = await browserContext.newPage();
  const result: Observation[] = [];
  try {
    if (await open(tab, options, page)) return []; // reported by `visit`
    const candidates = fitsRanges.flatMap(({ min, max }) => [min, max, ...Array.from({ length: Math.ceil((max - min) / SWEEP_STEP) }, (_, i) => min + i * SWEEP_STEP)]);
    candidates.push(...(await tab.evaluate(breakpoints)).flatMap((px) => [Math.floor(px) - 1, Math.floor(px), Math.ceil(px), Math.ceil(px) + 1]));
    const widths = [...new Set(candidates)].filter((w) => !visited.includes(w) && fitsRanges.some(({ min, max }) => w >= min && w <= max)).sort((a, b) => a - b);
    for (const [i, width] of widths.entries()) {
      await tab.setViewportSize({ width, height: input.config.viewportHeight });
      await tab.evaluate(settleResize);
      result.push({ order: order + i / 10_000, page, width, scheme, sweep: true, probe: await tab.evaluate(probe, { ...program.params, fitsOnly: true }) });
    }
  } catch (error) {
    return [{ order, page, width: 0, scheme, sweep: true, error: firstLine(error) }];
  } finally {
    await tab.close();
  }
  return result;
}

/** One frame, for the scripts that follow the size of the window, then the end of the transitions they or the media queries start. */
async function settleResize(): Promise<void> {
  await new Promise<void>((done) => requestAnimationFrame(() => done()));
  for (const animation of document.getAnimations()) {
    try {
      animation.finish();
    } catch {
      animation.cancel(); // infinite
    }
  }
}

/** Widths (px) named by the media queries of every style sheet the page can read. */
function breakpoints(): number[] {
  const found = new Set<number>();
  const read = (condition: string): void => {
    if (!condition.includes('width')) return;
    // In a media query, `em` and `rem` are the browser's initial font size: 16px.
    for (const m of condition.matchAll(/(\d*\.?\d+)(px|rem|em)\b/g)) found.add(Number(m[1]) * (m[2] === 'px' ? 1 : 16));
  };
  const walk = (rules: CSSRuleList): void => {
    for (const rule of rules) {
      if (rule instanceof CSSMediaRule) read(rule.conditionText);
      if (rule instanceof CSSImportRule) {
        read(rule.media.mediaText);
        if (rule.styleSheet) sheet(rule.styleSheet);
      }
      if ('cssRules' in rule) walk(rule.cssRules as CSSRuleList);
    }
  };
  const sheet = (s: CSSStyleSheet): void => {
    read(s.media.mediaText);
    try {
      walk(s.cssRules);
    } catch {
      // A sheet of another origin: its rules cannot be read.
    }
  };
  for (const s of [...document.styleSheets, ...document.adoptedStyleSheets]) sheet(s);
  return [...found];
}

/**
 * True when a style sheet of the page, other than the injected one, holds the compiled CSS: linked,
 * imported or bundled. `file` is the name of `out`, for a sheet of another origin that cannot be read.
 */
function loadsVernis(file: string): boolean {
  const holds = (s: CSSStyleSheet): boolean => {
    try {
      return [...s.cssRules].some(
        (rule) =>
          (rule instanceof CSSLayerStatementRule && rule.nameList.includes('vernis.components')) ||
          (rule instanceof CSSLayerBlockRule && rule.name === 'vernis.components') ||
          (rule instanceof CSSImportRule && rule.styleSheet !== null && holds(rule.styleSheet)),
      );
    } catch {
      return s.href !== null && new URL(s.href).pathname.endsWith(`/${file}`);
    }
  };
  return [...document.styleSheets, ...document.adoptedStyleSheets].some((s) => !(s.ownerNode instanceof Element && s.ownerNode.hasAttribute('data-vernis')) && holds(s));
}

/**
 * Init script (runs in the page before its own scripts): appends the compiled CSS at the end of
 * `<head>` as soon as the document is parsed, unless the page links the `out` file (`href`).
 */
function injectStyle({ css, href }: { css: string; href: string }): void {
  if (window !== window.top) return;
  const inject = () => {
    const linked = [...document.querySelectorAll('link[rel~="stylesheet"]')].some((link) => (link as HTMLLinkElement).href === href);
    if (linked) return;
    const style = document.createElement('style');
    style.setAttribute('data-vernis', 'injected');
    style.textContent = css;
    (document.head ?? document.documentElement).appendChild(style);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', inject, { once: true });
  else inject();
}

/**
 * Brings the page to a stable state before measuring (as Playwright's `animations: "disabled"`):
 * finite transitions and animations are finished (end state), infinite ones are cancelled
 * (initial state). Repeated while finishing starts new ones, then waits two frames.
 */
async function settleAnimations(): Promise<void> {
  const frame = () => new Promise<void>((done) => requestAnimationFrame(() => done()));
  for (let round = 0; round < 5; round++) {
    const animations = document.getAnimations().filter((a) => a.playState !== 'finished');
    if (animations.length === 0) break;
    for (const animation of animations) {
      const end = animation.effect?.getComputedTiming().endTime;
      try {
        if (end === undefined || end === Infinity || Number.isNaN(Number(end))) animation.cancel();
        else animation.finish();
      } catch {
        animation.cancel();
      }
    }
    await frame();
  }
  await frame();
  await frame();
}
export function firstLine(error: unknown): string {
  return (error instanceof Error ? error.message : String(error)).split('\n')[0]!.trim();
}
