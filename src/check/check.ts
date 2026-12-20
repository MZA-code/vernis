/**
 * Render checks (docs/04 §4): pages × widths × schemes in Chromium, measured with an injected
 * script and axe-core, attributed to their `.vrn` source through vernis.map.json, grouped, and
 * given a fix when one is known.
 */
import { mkdirSync, readFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join, relative, resolve, sep } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { chromium, type Browser, type BrowserContext } from 'playwright';
import type { SourceMap } from '../compile/compile.js';
import type { Config } from '../config.js';
import type { Guarantees } from '../guarantees/resolve.js';
import type { ContrastValue, GuaranteeSet } from '../guarantees/values.js';
import { declarations, elements } from '../guarantees/walk.js';
import type { TopNode } from '../parser/ast.js';
import { diagnostic, type Diagnostic, type DiagnosticCode, type Fix, type Span } from '../schema/diagnostics.js';
import type { Theme } from '../theme/generate.js';
import { classFix, classPosition, contrastFixes, declaredSizeReaches, fitsFixes, rawSetsColors, surfaceOf, tapFixes, textFixes, type ElementSource, type RenderFix } from './fixes.js';
import { closest } from '../util/text.js';
import { pageSlug, resolvePages, type PageRef } from './pages.js';
import { probe, type ProbeItem, type ProbeOwner, type ProbeParams, type ProbeResult } from './probe.js';
import { startServer, type PageServer } from './server.js';

export type Scheme = 'light' | 'dark';

export interface CheckInput {
  config: Config;
  /** Absolute directory of the configuration file. */
  configDir: string;
  /** Pages from `--pages`, replacing `config.pages`. */
  pages?: readonly string[];
  /** Absolute directory for `--screenshots`. */
  screenshots?: string;
  /** Compiled program; absent for `vernis audit`. */
  compiled?: { css: string; map: SourceMap; nodes: readonly TopNode[]; theme: Theme; guarantees: Guarantees };
  /** Guarantees used by `vernis audit` for every element. */
  auditSet?: GuaranteeSet;
  /** Internal, not a CLI option: the Chromium executable, to test `VRN902` (doc 07, question 20; R-019). */
  executablePath?: string;
}

export interface CheckSummary {
  pages: number;
  viewports: number[];
  schemes: Scheme[];
  outsideScope: number;
}

export interface CheckResult {
  diagnostics: Diagnostic[];
  summary: CheckSummary;
}

/** One measured failure, before grouping. */
interface Failure {
  code: DiagnosticCode;
  page: string;
  viewport: number;
  scheme: Scheme;
  item: ProbeItem;
  /** Worst value wins when grouping: lower is worse for these rules except fits. */
  score: number;
  measured: string | number;
  expected: string;
  /** `group`: every failure of the group, for a measure merged over it (`tap`). */
  message: (where: string, group: Failure[]) => string;
  /** The measure merged over the group, when the fix is computed from it (`tap`, R-018). */
  measuredOf?: (group: Failure[]) => string;
  /** Fixes computed from every failure of the group (same rule, same source element), best first. */
  fix?: (group: Failure[]) => RenderFix[];
  /** Appended to the message when no fix is found: where the cause probably is. */
  hint?: string;
  /** Tap measurement, merged over the group for the fix. */
  tap?: { width: number; height: number; padding: [number, number, number, number] };
  /** Overflow measurement, merged over the group for the fix. */
  overflow?: ProbeResult['overflow'][number];
  /** Background read by axe-core, for the contrast fix. */
  background?: string;
  /** Computed `--v-fg` on the element, for the contrast fix. */
  fg?: string;
  /** Unknown class (known-classes), grouped by class rather than by owner. */
  cls?: string;
}

/** Smallest width × smallest height of a group of `tap` failures. */
const tapSize = (group: readonly Failure[]): string =>
  `${round(Math.min(...group.map((f) => f.tap!.width)))}×${round(Math.min(...group.map((f) => f.tap!.height)))}px`;

const NO_OWN_CLASS = ' The element has no class of its own: give it a part (or a component class) so that a fix can target it.';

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
  const summary: CheckSummary = { pages: 0, viewports, schemes, outsideScope: 0 };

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
      browser = await chromium.launch(input.executablePath ? { executablePath: input.executablePath } : {});
    } catch (error) {
      diagnostics.push(diagnostic('VRN902', `Chromium could not start (${firstLine(error)}). Install it with "npx playwright install chromium".`));
      return { diagnostics, summary };
    }
    const context = new Context(input, server, outPath, viewports, schemes);
    // Order fixed by width, scheme and page, whatever the order in which the visits finish.
    const combos = viewports.flatMap((width) => schemes.map((scheme) => ({ width, scheme })));
    const results: Observation[] = [];
    await pool(combos.map((combo, index) => ({ ...combo, index })), CONCURRENCY, async ({ width, scheme, index }) => {
      const browserContext = await browser!.newContext({ viewport: { width, height: config.viewportHeight }, colorScheme: scheme, deviceScaleFactor: 1 });
      try {
        for (const [i, page] of pages.entries()) results.push(await context.visit(browserContext, page, width, scheme, index * pages.length + i));
      } finally {
        await browserContext.close();
      }
    });
    results.sort((a, b) => a.order - b.order);
    const unreachable = new Set<string>();
    for (const result of results) {
      if (result.error) {
        if (!unreachable.has(result.page.name)) diagnostics.push(diagnostic('VRN901', `Page ${result.page.name} could not be loaded: ${result.error}.`));
        unreachable.add(result.page.name);
      }
    }
    const grouped = context.group(results.filter((r) => !r.error));
    diagnostics.push(...grouped.diagnostics);
    summary.outsideScope = grouped.outsideScope;
    if (compiled && unreachable.size < pages.length) diagnostics.push(...unusedComponents(compiled.map, results));
  } finally {
    await browser?.close();
    await server?.close();
  }
  return { diagnostics, summary };
}

function defaultSchemes(input: CheckInput): Scheme[] {
  if (!input.compiled || input.config.mode === 'integrate') return ['light'];
  const scheme = input.compiled.theme.params.scheme;
  return scheme === 'auto' ? ['light', 'dark'] : [scheme];
}

interface Observation {
  order: number;
  page: PageRef;
  width: number;
  scheme: Scheme;
  error?: string;
  probe?: ProbeResult;
  contrast?: ContrastNode[];
  incomplete?: ProbeItem[];
}

interface ContrastNode {
  item: ProbeItem;
  ratio: number;
  /** axe-core verdicts for this node. */
  failsAA: boolean;
  failsAAA: boolean;
  background?: string;
  fg?: string;
}

/** Everything that depends on the compiled program: owners, guarantees, sources, fixes. */
class Context {
  private readonly known: string[];
  private readonly sources = new Map<string, ElementSource>();
  private readonly targetNodes: TopNode[];
  private readonly interactive: string[] = [];
  private readonly params: ProbeParams;

  constructor(
    private readonly input: CheckInput,
    private readonly server: PageServer | undefined,
    private readonly outPath: string | undefined,
    private readonly viewports: readonly number[],
    private readonly schemes: readonly Scheme[],
  ) {
    const compiled = input.compiled;
    this.known = compiled ? Object.keys(compiled.map.classes) : [];
    this.targetNodes = compiled ? compiled.nodes.filter((node) => node.type === 'target') : [];
    if (compiled) {
      const prefix = input.config.prefix;
      for (const element of elements(compiled.nodes)) {
        const component = element.owner.component;
        if (!component || element.context === 'state') continue;
        let cls: string | undefined;
        if (element.context === 'component') cls = `${prefix}${component.name}`;
        else if (element.context === 'part' && !element.variant) cls = `${prefix}${component.name}__${element.part}`;
        else if (element.context === 'variant') cls = `${prefix}${component.name}--${element.variant}`;
        if (!cls) continue;
        this.sources.set(cls, { body: element.body, context: element.context });
        if (declarations(element.body).some((d) => d.keyword === 'interactive')) this.interactive.push(cls);
      }
    }
    const textMax = Math.max(0, ...this.allSets().map((set) => set.text?.value ?? 0));
    this.params = {
      known: this.known,
      targets: compiled ? compiled.map.targets.map((t) => t.selector) : [],
      interactive: this.interactive,
      prefix: input.config.prefix,
      wholePage: !compiled || input.config.mode === 'create',
      textMax,
    };
  }

  private allSets(): GuaranteeSet[] {
    const compiled = this.input.compiled;
    if (!compiled) return [this.input.auditSet ?? {}];
    return [compiled.guarantees.base, ...compiled.guarantees.components.values(), ...compiled.guarantees.targets.values()];
  }

  async visit(browserContext: BrowserContext, page: PageRef, width: number, scheme: Scheme, order: number): Promise<Observation> {
    const observation: Observation = { order, page, width, scheme };
    const tab = await browserContext.newPage();
    try {
      const url = page.url ?? `${this.server!.origin}/${page.servedPath!.split('/').map(encodeURIComponent).join('/')}`;
      const compiled = this.input.compiled;
      if (compiled && this.input.config.inject) {
        // Injected while the document is parsed (DOMContentLoaded), before the first rendering,
        // rather than after `load`: a sheet added after the first style computation would start
        // the transitions of `interactive` and the colors would be measured mid-transition (R-001).
        const href = this.server && this.outPath ? `${this.server.origin}${this.outPath}` : '';
        await tab.addInitScript(injectStyle, { css: compiled.css, href });
      }
      const response = await tab.goto(url, { waitUntil: 'load', timeout: 30_000 });
      if (!response || response.status() >= 400) {
        observation.error = `HTTP ${response?.status() ?? 'no response'}`;
        return observation;
      }
      await tab.evaluate(() => document.fonts.ready.then(() => undefined));
      // Every measurement reads the stable state: transitions and finite animations at their end,
      // infinite animations removed (the page's own and Vernis'), whether the CSS is injected or linked.
      await tab.evaluate(settleAnimations);
      observation.probe = await tab.evaluate(probe, this.params);

      const contrastRules = this.needsAAA() ? ['color-contrast', 'color-contrast-enhanced'] : ['color-contrast'];
      const axe = await new AxeBuilder({ page: tab }).withRules(contrastRules).analyze();
      const nodes = new Map<string, { ratio: number; failsAA: boolean; failsAAA: boolean; background?: string }>();
      const incomplete = new Set<string>();
      for (const [list, fails] of [
        [axe.violations, true],
        [axe.passes, false],
      ] as const) {
        for (const rule of list) {
          for (const node of rule.nodes) {
            const selector = node.target.at(-1);
            if (typeof selector !== 'string') continue;
            const data = (node.any[0]?.data ?? {}) as { contrastRatio?: number; bgColor?: string };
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
          const selector = node.target.at(-1);
          if (typeof selector === 'string') incomplete.add(selector);
        }
      }
      const selectors = [...nodes.keys(), ...incomplete];
      const { owners, fgs } = await tab.evaluate(probe, { ...this.params, selectors });
      observation.contrast = [];
      observation.incomplete = [];
      selectors.forEach((selector, i) => {
        const item = owners[i];
        if (!item) return;
        const node = nodes.get(selector);
        const fg = fgs[i];
        if (node) observation.contrast!.push({ item, ...node, ...(fg ? { fg } : {}) });
        else observation.incomplete!.push(item);
      });

      if (this.input.screenshots) {
        mkdirSync(this.input.screenshots, { recursive: true });
        await tab.screenshot({ path: join(this.input.screenshots, `${pageSlug(page.name)}-${width}-${scheme}.png`), fullPage: true });
      }
    } catch (error) {
      observation.error = firstLine(error);
    } finally {
      await tab.close();
    }
    return observation;
  }

  private needsAAA(): boolean {
    return this.allSets().some((set) => set.contrast && (set.contrast.value as ContrastValue).level === 'AAA');
  }

  /** Guarantees, source and diagnostic fields of an element's owner. */
  private resolve(owner: ProbeOwner | undefined): {
    set: GuaranteeSet;
    key: string;
    fields: { component?: string; part?: string; variant?: string };
    source?: { file: string; line: number; col: number };
    element?: ElementSource;
    /** For a part: its component, then the variant on it, whose raw blocks its colors may come from (R-010). */
    ancestors?: { name: string; element: ElementSource }[];
    name: string;
  } {
    const compiled = this.input.compiled;
    if (!compiled) return { set: this.input.auditSet ?? {}, key: '', fields: {}, name: 'page' };
    if (owner?.cls) {
      const entry = compiled.map.classes[owner.cls]!;
      const set = compiled.guarantees.components.get(entry.component) ?? compiled.guarantees.base;
      const variant = owner.variant ?? entry.variant;
      const fields = { component: entry.component, ...(entry.part ? { part: entry.part } : {}), ...(variant ? { variant } : {}) };
      const element = this.sources.get(owner.cls);
      const name = entry.part ? `${entry.component}.${entry.part}` : entry.component;
      const ancestors: { name: string; element: ElementSource }[] = [];
      if (entry.part) {
        for (const [cls, other] of Object.entries(compiled.map.classes)) {
          if (other.component !== entry.component || other.part || (other.variant && other.variant !== variant)) continue;
          const source = this.sources.get(cls);
          if (source) ancestors.push({ name: other.variant ? `${entry.component} (variant ${other.variant})` : entry.component, element: source });
        }
      }
      return { set, key: `class:${owner.cls}`, fields, source: { file: entry.file, line: entry.line, col: entry.col }, ...(element ? { element } : {}), ...(ancestors.length > 0 ? { ancestors } : {}), name };
    }
    if (owner?.target !== undefined) {
      const target = compiled.map.targets[owner.target]!;
      const node = this.targetNodes[owner.target];
      const set = (node && node.type === 'target' ? compiled.guarantees.targets.get(node) : undefined) ?? compiled.guarantees.base;
      const element = node && node.type === 'target' ? { body: node.body, context: 'target' as const } : undefined;
      return { set, key: `target:${owner.target}`, fields: {}, source: { file: target.file, line: target.line, col: target.col }, ...(element ? { element } : {}), name: `target "${target.selector}"` };
    }
    return { set: compiled.guarantees.base, key: '', fields: {}, name: 'page' };
  }

  group(observations: Observation[]): { diagnostics: Diagnostic[]; outsideScope: number } {
    const failures: Failure[] = [];
    const theme = this.input.compiled?.theme;
    for (const obs of observations) {
      const base = { page: obs.page.name, viewport: obs.width, scheme: obs.scheme };
      const result = obs.probe!;
      // fits
      const pageOverflow = result.page.scrollWidth > result.page.clientWidth + 1;
      const overflow: ProbeResult['overflow'] =
        result.overflow.length > 0 ? result.overflow : pageOverflow ? [{ inScope: true, selector: 'html', ...result.page, contentWidth: result.page.clientWidth, text: false }] : [];
      for (const o of overflow) {
        const owner = this.resolve(o.owner);
        const fits = owner.set.fits?.value;
        if (!fits || obs.width < fits.min || obs.width > fits.max) continue;
        const excess = o.scrollWidth - o.clientWidth;
        failures.push({
          ...base,
          code: 'VRN502',
          item: o,
          score: -excess,
          measured: `${excess}px overflow`,
          expected: 'no overflow',
          message: (where) => `${owner.name} overflows by ${excess}px (${o.scrollWidth}px of content in ${o.clientWidth}px)${where}.`,
          overflow: o,
          fix: (group) => {
            const all = group.map((f) => f.overflow!);
            const child = all.find((x) => x.child)?.child;
            const childOwner = child?.owner?.direct ? this.resolve(child.owner) : undefined;
            return fitsFixes(owner.element && o.owner?.direct ? owner.element : undefined, {
              scrollWidth: Math.max(...all.map((x) => x.scrollWidth)),
              contentWidth: Math.min(...all.map((x) => x.contentWidth)),
              ...(child ? { child: { width: child.width, ...(childOwner?.element ? { source: childOwner.element, name: childOwner.name } : {}) } } : {}),
              text: all.every((x) => x.text),
            });
          },
          hint: o.owner?.direct || !o.owner ? ' Let the content wrap or shrink, or relax fits with a reason.' : NO_OWN_CLASS,
        });
      }
      // tap
      for (const t of result.tap) {
        const owner = this.resolve(t.owner);
        const min = owner.set.tap?.value;
        if (min === undefined || (t.width >= min - 0.01 && t.height >= min - 0.01)) continue;
        failures.push({
          ...base,
          code: 'VRN503',
          item: t,
          score: Math.min(t.width, t.height),
          measured: `${round(t.width)}×${round(t.height)}px`,
          expected: `>= ${min}px`,
          // Width and height are each the smallest of the group: the fix is computed from them (R-018).
          message: (where, group) => `Tap target of ${owner.name} is ${tapSize(group)}, below ${min}px${where}.`,
          measuredOf: tapSize,
          tap: t,
          hint: t.owner?.direct ? ' Its size comes from a raw block or the page CSS.' : NO_OWN_CLASS,
          fix: (group) => {
            if (!owner.element || !theme || !t.owner?.direct) return [];
            // The smallest width and the smallest height of the group, each with its padding.
            const narrow = group.reduce((a, b) => (b.tap!.width < a.tap!.width ? b : a)).tap!;
            const short = group.reduce((a, b) => (b.tap!.height < a.tap!.height ? b : a)).tap!;
            const padding: [number, number, number, number] = [short.padding[0], narrow.padding[1], short.padding[2], narrow.padding[3]];
            return tapFixes(owner.element, theme, { width: narrow.width, height: short.height, padding }, min);
          },
        });
      }
      // text >=
      for (const t of result.text) {
        const owner = this.resolve(t.owner);
        const min = owner.set.text;
        if (!min || t.fontSize >= min.value - 0.01) continue;
        failures.push({
          ...base,
          code: 'VRN504',
          item: t,
          score: t.fontSize,
          measured: `${round(t.fontSize)}px`,
          expected: `>= ${round(min.value)}px`,
          message: (where) => `Text of ${owner.name} is ${round(t.fontSize)}px, below the minimum ${round(min.value)}px (\`${min.label}\`)${where}.`,
          fix: () => (owner.element && theme && t.owner?.direct ? textFixes(owner.element, theme, min.value) : []),
          hint:
            owner.element && theme && t.owner?.direct && declaredSizeReaches(owner.element, theme, min.value)
              ? ' The declared text size reaches the minimum: the small text comes from a raw block or the page CSS.'
              : t.owner?.direct || !t.owner
                ? ''
                : NO_OWN_CLASS,
        });
      }
      // contrast
      for (const node of obs.contrast ?? []) {
        const owner = this.resolve(node.item.owner);
        const contrast = owner.set.contrast?.value;
        if (!contrast) continue;
        const fails = contrast.level === 'AAA' ? node.failsAAA : contrast.level === 'AA' ? node.failsAA : node.ratio < contrast.ratio;
        if (!fails) continue;
        const rawAncestor = owner.element && !rawSetsColors(owner.element) && !surfaceOf(owner.element) ? owner.ancestors?.find((a) => rawSetsColors(a.element)) : undefined;
        failures.push({
          ...base,
          code: 'VRN500',
          item: node.item,
          score: node.ratio,
          measured: round(node.ratio),
          expected: `>= ${contrast.level === undefined ? contrast.ratio : `${contrast.ratio} (${contrast.level}, 3 for large text${contrast.level === 'AAA' ? ': 4.5' : ''})`}`,
          message: (where) => `Text contrast ${round(node.ratio)} of ${owner.name} is below ${contrast.ratio}${where}.`,
          ...(node.background ? { background: node.background } : {}),
          ...(node.fg ? { fg: node.fg } : {}),
          fix: (group) => {
            if (!owner.element || !theme) return [];
            // Worst sample first: the surface fix is chosen for it.
            const samples = [...group].sort((a, b) => a.score - b.score).map((f) => ({ scheme: f.scheme, ...(f.background ? { background: f.background } : {}), ...(f.fg ? { fg: f.fg } : {}) }));
            // Colors set by the raw block of an ancestor: a surface here would only hide the cause (R-010).
            return contrastFixes(owner.element, theme, samples, contrast.ratio, { surface: !rawAncestor });
          },
          hint: owner.element && rawSetsColors(owner.element)
            ? ' Its colors come from a raw block: use a surface and a text role instead.'
            : rawAncestor
              ? ` Its colors come from the raw block of ${rawAncestor.name}: use a surface and a text role there instead.`
              : owner.element && surfaceOf(owner.element)
              ? ` It declares \`surface ${surfaceOf(owner.element)}\`, whose text roles the theme guarantees: the measured colors are not the compiled ones. Look for page CSS that overrides its color or background, and check that the page loads the compiled CSS (a link to ${this.input.config.out}, or "inject": true).`
              : ' Its background comes from the page CSS or an ancestor: give it a surface, or a more contrasted text role.',
        });
      }
      for (const item of obs.incomplete ?? []) {
        const owner = this.resolve(item.owner);
        if (!owner.set.contrast) continue;
        failures.push({
          ...base,
          code: 'VRN501',
          item,
          score: 0,
          measured: 'unknown',
          expected: `>= ${owner.set.contrast.value.ratio}`,
          message: (where) => `Contrast of ${owner.name} could not be measured (gradient, image or overlapping element)${where}: check the screenshot.`,
        });
      }
      // known-classes: only against a compiled map (`vernis audit` has none, docs/04 §4).
      for (const u of this.input.compiled ? result.unknown : []) {
        failures.push({
          ...base,
          code: 'VRN403',
          item: { inScope: true, selector: u.selector },
          score: 0,
          measured: u.cls,
          expected: 'a class of vernis.map.json',
          message: () => {
            const near = closest(u.cls, this.known);
            return `Unknown class \`${u.cls}\` in ${obs.page.name}: no component, part or variant generates it.${near ? ` Did you mean \`${near}\`?` : ''}`;
          },
          fix: () => {
            const fix = this.unknownClassFix(obs.page, u.cls);
            return fix ? [{ fix }] : [];
          },
          hint: ' Declare it in the .vrn source, or remove it from the page.',
          cls: u.cls,
        });
      }
    }

    // Grouping: same rule and same source element (or same selector without source).
    const groups = new Map<string, Failure[]>();
    let outsideScope = 0;
    const outsideKeys = new Set<string>();
    for (const failure of failures) {
      const owner = this.resolve(failure.item.owner);
      const cls = failure.cls;
      const key = `${failure.code}|${cls ?? (owner.key || failure.item.selector)}`;
      if (!failure.item.inScope) {
        if (!outsideKeys.has(key)) outsideScope++;
        outsideKeys.add(key);
        continue;
      }
      const list = groups.get(key) ?? [];
      list.push(failure);
      groups.set(key, list);
    }

    const diagnostics: Diagnostic[] = [];
    for (const list of groups.values()) {
      const worst = list.reduce((a, b) => (b.score < a.score ? b : a));
      const owner = this.resolve(worst.item.owner);
      const pages = unique(list.map((f) => f.page));
      const viewports = unique(list.map((f) => f.viewport)).sort((a, b) => a - b);
      const schemes = this.schemes.filter((s) => list.some((f) => f.scheme === s));
      const widths = viewports.length === this.viewports.length ? ' at every width' : ` at ${viewports.map((v) => `${v}px`).join(', ')}`;
      const modes = schemes.length === this.schemes.length ? '' : ` in ${schemes.join(' and ')} mode`;
      const where = `${widths}${modes}`;
      const fixes = this.input.compiled ? (worst.fix?.(list) ?? []) : [];
      const cls = worst.cls;
      const htmlSource = cls ? this.htmlSource(list, cls) : undefined;
      // Position: the declaration that the first fix changes, else the element (vernis.map.json).
      const elementSpan: Span | undefined = owner.source
        ? { file: owner.source.file, start: { line: owner.source.line, col: owner.source.col }, end: { line: owner.source.line, col: owner.source.col } }
        : undefined;
      const span = htmlSource ?? fixes[0]?.at ?? elementSpan;
      const hint = fixes.length === 0 && this.input.compiled ? (worst.hint ?? '') : '';
      const d = diagnostic(worst.code, `${worst.message(where, list)}${hint}`, {
        ...(span ? { span } : {}),
        fix: fixes.map((f) => f.fix),
        ...(cls ? {} : owner.fields),
      });
      d.where = { pages, selector: worst.item.selector, viewports, schemes };
      d.occurrences = list.length;
      d.measured = worst.measuredOf?.(list) ?? worst.measured;
      d.expected = worst.expected;
      diagnostics.push(d);
    }
    return { diagnostics, outsideScope };
  }

  private htmlSource(list: Failure[], cls: string) {
    for (const failure of list) {
      const page = this.pageFile(failure.page);
      if (!page) continue;
      const at = classPosition(readFileSync(page.file, 'utf8'), cls);
      if (at) return { file: page.name, start: at, end: at };
    }
    return undefined;
  }

  private pageFile(name: string): { file: string; name: string } | undefined {
    const file = resolve(this.input.configDir, name);
    try {
      readFileSync(file);
      return { file, name };
    } catch {
      return undefined;
    }
  }

  private unknownClassFix(page: PageRef, cls: string): Fix | undefined {
    if (!page.file) return undefined;
    return classFix(readFileSync(page.file, 'utf8'), page.name, cls, this.known);
  }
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

async function pool<T>(items: readonly T[], size: number, run: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  const workers = Array.from({ length: Math.min(size, items.length) }, async () => {
    while (next < items.length) await run(items[next++]!);
  });
  await Promise.all(workers);
}

function unique<T>(values: T[]): T[] {
  return [...new Set(values)];
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

function firstLine(error: unknown): string {
  return (error instanceof Error ? error.message : String(error)).split('\n')[0]!.trim();
}
