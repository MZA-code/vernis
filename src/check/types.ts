/** Data shared by the render checks: input, observations of a page, failures before grouping. */
import type { Browser } from 'playwright';
import type { Ignored } from './audit.js';
import type { SourceMap } from '../compile/compile.js';
import type { Config } from '../config.js';
import type { Guarantees } from '../guarantees/resolve.js';
import type { GuaranteeSet } from '../guarantees/values.js';
import type { Block, TopNode } from '../parser/ast.js';
import type { Diagnostic, DiagnosticCode, Span } from '../schema/diagnostics.js';
import type { Theme } from '../theme/generate.js';
import type { RenderFix } from './fixes.js';
import type { PageRef } from './pages.js';
import type { ProbeItem, ProbeResult } from './probe.js';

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
  /** `vernis audit`: a tap target below this size is a warning, when it passes the threshold (D-095). */
  tapAdvised?: number;
  /** Exceptions of `vernis audit`. */
  ignore?: readonly Ignored[];
  /** Internal, not a CLI option: the Chromium executable, to test `VRN902` (doc 07, question 20; R-019). */
  executablePath?: string;
  /** Internal: a Chromium already started, left open; several checks in a row (`--fix`, tests) share it. */
  browser?: Browser;
  /** Internal, not a CLI option: how long `waitFor` waits for its selector (ms), to test its failure. */
  waitForMs?: number;
}

export interface CheckSummary {
  pages: number;
  viewports: number[];
  schemes: Scheme[];
  outsideScope: number;
  /** Distinct widths where `fits` was measured: the viewports, and those of the sweep (docs/03 §3.1). */
  fitsWidths: number;
  /** Pages that do not load the compiled CSS themselves: `check` injected it for the measures (A-002). */
  injected: number;
  /** Content of the pages that no rule measures (docs/03 §3.4). */
  unmeasured: { iframes: number; shadowRoots: number };
  /** Exceptions of `vernis audit`, with the number of elements each one covers. */
  ignored?: (Ignored & { count: number })[];
}

export interface CheckResult {
  diagnostics: Diagnostic[];
  summary: CheckSummary;
}
export interface Observation {
  order: number;
  page: PageRef;
  width: number;
  scheme: Scheme;
  error?: string;
  /** `fits` only, at a width of the sweep (docs/03 §3.1). */
  sweep?: boolean;
  /** False when no style sheet of the page holds the compiled CSS (an injected one does not count). */
  loadsCss?: boolean;
  /** JavaScript errors and failed requests, in order of appearance. */
  problems?: string[];
  /** Contrast of the elements forced into a state (docs/03 §3.3). */
  states?: StateContrast[];
  probe?: ProbeResult;
  contrast?: ContrastNode[];
  incomplete?: ProbeItem[];
}

export interface StateContrast {
  nodes: (ContrastNode & { forced: StateSource })[];
}

/** A `state` block that changes colors, and the element it styles. */
export interface StateSource {
  state: ForcedState;
  selector: string;
  body: Block;
  span: Span;
  component?: string;
  part?: string;
  variant?: string;
  /** Selector of the `target` that holds the state. */
  target?: string;
  /** Name used in messages. */
  name: string;
}

/** States measured by forcing the pseudo-class; the others are attributes, measured when the page sets them. */
export type ForcedState = 'hover' | 'focus' | 'active';

export interface ContrastNode {
  item: ProbeItem;
  ratio: number;
  /** axe-core verdicts for this node. */
  failsAA: boolean;
  failsAAA: boolean;
  background?: string;
  fg?: string;
}

/** One measured failure, before grouping. */
export interface Failure {
  code: DiagnosticCode;
  /** A lighter severity than that of the code. */
  severity?: 'warning';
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
  /** Colors of an element that blends into its background, for the fix. */
  distinct?: ProbeResult['distinct'][number];
  /** Background read by axe-core, for the contrast fix. */
  background?: string;
  /** Computed `--v-fg` on the element, for the contrast fix. */
  fg?: string;
  /** Unknown class (known-classes), grouped by class rather than by owner. */
  cls?: string;
  /** The state in which the contrast fails: reported only if the element does not already fail at rest. */
  state?: StateSource;
  /** Found by the width sweep: reported only if the element does not already fail at a configured width. */
  sweep?: boolean;
}

/** The fields of a failure that come from its observation. */
export const base = (obs: Observation): Pick<Failure, 'page' | 'viewport' | 'scheme' | 'sweep'> => ({ page: obs.page.name, viewport: obs.width, scheme: obs.scheme, ...(obs.sweep ? { sweep: true } : {}) });
