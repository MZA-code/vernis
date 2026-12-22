/// <reference lib="dom" />
/// <reference lib="dom.iterable" />
/**
 * Measurements run inside the page (docs/03 §3). `probe` is serialized by Playwright: it must not
 * use anything from its module scope.
 */

export interface ProbeParams {
  /** Every class of vernis.map.json. */
  known: string[];
  /** Selectors of the `target` blocks, in source order. */
  targets: string[];
  /** Classes of elements declared `interactive`. */
  interactive: string[];
  /** Selectors of the elements declared `scroll x`: their content may be wider (docs/03 §3.1). */
  scrollers: string[];
  /**
   * `audit`: nothing is known of the intent of the page. `fits` only reports what is lost or widens the
   * page (docs/03 §3.1), `tap` knows the spacing exception of WCAG 2.5.8 (docs/03 §3.2).
   */
  audit: boolean;
  /** Selectors of the exceptions of `audit`. */
  ignore: string[];
  /** Selectors of the elements declared `interactive`, for `distinct` (docs/03 §3.6). */
  distinct: string[];
  prefix: string;
  /** Creation mode: the whole page is in scope (docs/03 §3.4). */
  wholePage: boolean;
  /** Only text smaller than this is reported (px). */
  textMax: number;
  /**
   * Selectors returned by axe-core: the probe then only attributes them to their owner and measures
   * nothing else (the second pass of a visit, R-012).
   */
  selectors?: string[];
  /** Selectors of the elements forced into a state, with `selectors`: the probe says which one holds each element. */
  states?: string[];
  /** Only measure `fits` (the width sweep, docs/03 §3.1). */
  fitsOnly?: boolean;
}

/** The source an element belongs to: a generated class or a `target`, on itself or an ancestor. */
export interface ProbeOwner {
  cls?: string;
  variant?: string;
  target?: number;
  /** True when the element itself carries the class or matches the target. */
  direct: boolean;
}

export interface ProbeItem {
  owner?: ProbeOwner;
  inScope: boolean;
  selector: string;
  /** Inside an element declared `scroll x`: part of it may be scrolled out of view. */
  scrolled?: boolean;
  /** Indexes in `params.ignore` of the exceptions that cover it. */
  ignored?: number[];
}

type Harm = { cuts?: boolean; moved?: boolean; widens?: boolean };

export interface ProbeResult {
  /** `clipped`: the page hides what is too wide, so it does not scroll. */
  page: { scrollWidth: number; clientWidth: number; clipped?: boolean };
  overflow: (ProbeItem & {
    scrollWidth: number;
    clientWidth: number;
    /** Content box width: clientWidth minus the horizontal padding. */
    contentWidth: number;
    /** A child element wider than the content box on its own. */
    child?: ProbeItem & { width: number };
    /** The element holds text directly and no child explains the overflow. */
    text: boolean;
    /** Its text cannot wrap at all (`white-space: nowrap`). */
    nowrap?: boolean;
    /** `audit`: it cuts its content off. */
    cuts?: boolean;
    /** `audit`: what it cuts off belongs to a part that a script moves, such as the slides of a carousel. */
    moved?: boolean;
    /** `audit`: it reaches out of the page, and makes it scroll. */
    widens?: boolean;
  })[];
  /** `audit`: the areas that scroll sideways. */
  scrollers: (ProbeItem & { excess: number; vertical: boolean; reachable: boolean })[];
  tap: (ProbeItem & {
    width: number;
    height: number;
    padding: [number, number, number, number];
    /** `audit`: smaller than 24px, but far enough from the other targets (WCAG 2.5.8, spacing). */
    spaced?: boolean;
    /** A checkbox or a radio button: `width` and `height` include its labels (docs/03 §3.2). */
    box?: boolean;
    /** The label to enlarge: the one around the box, or the first one. */
    label?: ProbeItem & { padding: [number, number, number, number] };
  })[];
  text: (ProbeItem & { fontSize: number })[];
  /** Interactive elements that paint a background, with the colors around them, nearest first (docs/03 §3.6). */
  distinct: (ProbeItem & { background: string; around: string[]; borders: string[]; shadow: boolean })[];
  unknown: { cls: string; selector: string }[];
  /** Known classes present in the page. */
  seen: string[];
  /** Owners of `params.selectors`, in the same order. */
  owners: (ProbeItem | null)[];
  /** Computed `--v-fg` of each of `params.selectors` (the text role `fg` there), for the contrast fix (R-017). */
  fgs: (string | null)[];
  /** Index in `params.states` of the nearest forced element around each of `params.selectors`, itself included. */
  forced: (number | null)[];
  /** Content that no rule can measure (docs/03 §3.4). */
  unmeasured: { iframes: number; shadowRoots: number };
}

export function probe(params: ProbeParams): ProbeResult {
  const known = new Set(params.known);
  const interactive = new Set(params.interactive);

  const matches = (element: Element, selector: string): boolean => {
    try {
      return element.matches(selector);
    } catch {
      return false;
    }
  };

  const ownerOf = (element: Element): ProbeOwner | undefined => {
    for (let e: Element | null = element; e && e !== document.documentElement; e = e.parentElement) {
      const classes = [...e.classList].filter((c) => known.has(c));
      if (classes.length > 0) {
        // The prefix may itself contain `--` or `__` (`ds--`): only the name after it is split (A-013).
        const name = (c: string): string => c.slice(params.prefix.length);
        const cls = classes.find((c) => name(c).includes('__')) ?? classes.find((c) => !name(c).includes('--')) ?? classes[0]!;
        const component = params.prefix + name(cls).split('__')[0]!.split('--')[0]!;
        const root = e.closest(`.${CSS.escape(component)}`);
        const variant = root ? [...root.classList].find((c) => c.startsWith(`${component}--`) && known.has(c)) : undefined;
        return { cls, ...(variant ? { variant: variant.slice(component.length + 2) } : {}), direct: e === element };
      }
      const target = params.targets.findIndex((selector) => matches(e!, selector));
      if (target >= 0) return { target, direct: e === element };
    }
    return undefined;
  };

  const selectorOf = (element: Element): string => {
    const parts: string[] = [];
    for (let e: Element | null = element; e && e !== document.documentElement; e = e.parentElement) {
      if (e.id) {
        parts.unshift(`#${CSS.escape(e.id)}`);
        break;
      }
      let part = e.tagName.toLowerCase();
      const classes = [...e.classList].slice(0, 3);
      if (classes.length > 0) part += classes.map((c) => `.${CSS.escape(c)}`).join('');
      const parent = e.parentElement;
      if (parent && classes.length === 0) {
        const same = [...parent.children].filter((child) => child.tagName === e!.tagName);
        if (same.length > 1) part += `:nth-of-type(${same.indexOf(e) + 1})`;
      }
      parts.unshift(part);
      if (parts.length >= 4 || e.tagName === 'BODY') break;
    }
    return parts.join(' > ');
  };

  const scrolls = (element: Element): boolean => {
    const { overflowX } = getComputedStyle(element);
    return overflowX === 'auto' || overflowX === 'scroll';
  };
  /** Inside an area that scrolls sideways, other than the page itself. */
  const inScroller = (element: Element): boolean => {
    for (let e = element.parentElement; e && e !== document.body && e !== document.documentElement; e = e.parentElement) if (scrolls(e)) return true;
    return false;
  };

  const item = (element: Element): ProbeItem => {
    const owner = ownerOf(element);
    const ignored = params.ignore.flatMap((selector, i) => {
      try {
        return element.closest(selector) ? [i] : [];
      } catch {
        return [];
      }
    });
    const scrolled = (params.audit && inScroller(element)) || params.scrollers.some((selector) => {
      try {
        return element.closest(selector) !== null;
      } catch {
        return false;
      }
    });
    return { ...(owner ? { owner } : {}), inScope: params.wholePage || owner !== undefined, selector: selectorOf(element), ...(scrolled ? { scrolled } : {}), ...(ignored.length > 0 ? { ignored } : {}) };
  };

  if (params.selectors) {
    const owners = params.selectors.map((selector) => {
      let element: Element | null = null;
      try {
        element = document.querySelector(selector);
      } catch {
        element = null;
      }
      return element ? item(element) : null;
    });
    const fgs = params.selectors.map((selector) => {
      try {
        const element = document.querySelector(selector);
        return element ? getComputedStyle(element).getPropertyValue('--v-fg').trim() || null : null;
      } catch {
        return null;
      }
    });
    const states = params.states ?? [];
    const forced = params.selectors.map((selector) => {
      let element: Element | null = null;
      try {
        element = document.querySelector(selector);
      } catch {
        return null;
      }
      for (let e = element; e; e = e.parentElement) {
        // The last one wins on the same element: a variant comes after its component.
        const index = states.findLastIndex((state) => matches(e!, state));
        if (index >= 0) return index;
      }
      return null;
    });
    return { page: { scrollWidth: 0, clientWidth: 0 }, overflow: [], scrollers: [], tap: [], text: [], distinct: [], unknown: [], seen: [], owners, fgs, forced, unmeasured: { iframes: 0, shadowRoots: 0 } };
  }

  /** A length of a computed `clip-path: inset(…)`, in px against `size` (percentages included). */
  const insetLength = (token: string, size: number): number =>
    token.endsWith('%') ? (parseFloat(token) / 100) * size : parseFloat(token) || 0;

  /**
   * The box itself clips everything it paints away (docs/03 §3.5): `clip-path: inset(…)` that
   * meets in the middle, `clip: rect(…)` with no area, or a box of at most 1 × 1 px that hides its
   * overflow. That is the "visually hidden" pattern (`sr-only`) used for screen-reader-only text.
   */
  const clipsAway = (element: Element): boolean => {
    const style = getComputedStyle(element);
    const rect = element.getBoundingClientRect();
    const clipPath = style.clipPath.trim();
    if (clipPath.startsWith('inset(')) {
      const tokens = clipPath.slice(6, clipPath.indexOf(')')).split(/\s+round\s+/)[0]!.trim().split(/\s+/);
      const [t, r = t, b = t, l = r] = tokens as [string, string?, string?, string?];
      const vertical = insetLength(t, rect.height) + insetLength(b!, rect.height);
      const horizontal = insetLength(r!, rect.width) + insetLength(l!, rect.width);
      if (vertical >= rect.height || horizontal >= rect.width) return true;
    }
    if ((style.position === 'absolute' || style.position === 'fixed') && style.clip.startsWith('rect(')) {
      const edges = style.clip.slice(5, -1).split(/[\s,]+/).filter((v) => v !== '');
      if (edges.length === 4 && !edges.includes('auto')) {
        const [top, right, bottom, left] = edges.map((v) => parseFloat(v)) as [number, number, number, number];
        if (right - left <= 0 || bottom - top <= 0) return true;
      }
    }
    const hidesOverflow = style.overflowX !== 'visible' && style.overflowY !== 'visible';
    return hidesOverflow && rect.width <= 1 && rect.height <= 1;
  };

  /** The element or one of its ancestors clips it away: nothing of it is on screen. */
  const visuallyHidden = (element: Element): boolean => {
    for (let e: Element | null = element; e && e !== document.documentElement; e = e.parentElement) {
      if (clipsAway(e)) return true;
    }
    return false;
  };

  const visible = (element: Element): boolean => {
    const style = getComputedStyle(element);
    if (style.display === 'none' || style.visibility === 'hidden') return false;
    const rect = element.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0 && !visuallyHidden(element);
  };

  const all = [document.body, ...document.body.querySelectorAll('*')];

  /** An area that scrolls sideways on purpose: it fits in the page itself, or in another such area. */
  const deliberate = (element: Element): boolean => {
    if (!params.audit || element === document.body || !scrolls(element)) return false;
    const { left, right } = element.getBoundingClientRect();
    return inScroller(element) || (left >= -1 && right <= document.documentElement.clientWidth + 1);
  };
  const scrollers: ProbeResult['scrollers'] = [];
  const focusable = 'a[href], button, input:not([type="hidden"]), select, textarea, summary, [contenteditable], [tabindex]:not([tabindex="-1"])';

  const root = document.documentElement;
  const hides = (element: Element): boolean => ['hidden', 'clip'].includes(getComputedStyle(element).overflowX);
  const clipped = params.audit && (hides(root) || (getComputedStyle(root).overflowX === 'visible' && hides(document.body)));
  const page: ProbeResult['page'] = { scrollWidth: root.scrollWidth, clientWidth: root.clientWidth, ...(clipped ? { clipped } : {}) };

  /** Moved by a script or a finger: the libraries of carousels leave these marks, whatever their name. */
  const moves = (element: Element): boolean => {
    const { transform, willChange, touchAction } = getComputedStyle(element);
    return transform !== 'none' || willChange.includes('transform') || touchAction.includes('pan-y');
  };
  /** Boxes of the lines of text of an element, without what a nested area clips or scrolls on its own. */
  const linesOf = (element: Element, deep: boolean): { r: DOMRect; moved: boolean }[] => {
    const lines: { r: DOMRect; moved: boolean }[] = [];
    const range = document.createRange();
    const walk = (e: Element, inMoved: boolean): void => {
      const moved = inMoved || moves(e);
      const { visibility, opacity } = getComputedStyle(e);
      if (opacity === '0') return;
      for (const node of e.childNodes) {
        if (node.nodeType === Node.TEXT_NODE && visibility === 'visible' && (node.textContent ?? '').trim() !== '') {
          range.selectNodeContents(node);
          lines.push(...[...range.getClientRects()].filter((r) => r.width > 1 && r.height > 1).map((r) => ({ r, moved })));
        } else if (deep && node instanceof HTMLElement && getComputedStyle(node).overflowX === 'visible' && !clipsAway(node)) walk(node, moved);
      }
    };
    walk(element, false);
    return lines;
  };
  /** Left and right edges of what an element shows of its content. */
  const edgesOf = (element: HTMLElement): [number, number] => {
    if (element === document.body && clipped) return [0, page.clientWidth];
    const left = element.getBoundingClientRect().left + element.clientLeft;
    return [left, left + element.clientWidth];
  };
  /**
   * What `audit` reports: text, a control, a table or a frame cut in the middle, text that leaves a painted box, or content that widens
   * the page. A negative margin or an invisible area that sticks out harms nothing (D-096).
   */
  const harm = (element: HTMLElement): Harm | undefined => {
    const [left, right] = edgesOf(element);
    const style = getComputedStyle(element);
    if (hides(element)) {
      // An image is often cropped on purpose; a control, a table or a frame is not.
      const boxes = [...element.querySelectorAll('button, input, select, textarea, table, iframe')].filter((e) => visible(e) && getComputedStyle(e).opacity !== '0' && !inScroller(e)).map((e) => {
        let moved = false;
        for (let p: Element | null = e; p && p !== element.parentElement; p = p.parentElement) moved ||= moves(p);
        return { r: e.getBoundingClientRect(), moved };
      });
      // Up to 4px, no letter is lost.
      const cut = [...linesOf(element, true), ...boxes].filter(({ r }) => (r.left < right - 4 && r.right > right + 4) || (r.right > left + 4 && r.left < left - 4));
      if (cut.length === 0) return undefined;
      return { cuts: true, ...(cut.every((c) => c.moved) ? { moved: true } : {}) };
    }
    // The cause is the box that fits in the page while its content does not, unless an ancestor contains it.
    let contained = false;
    for (let e = element.parentElement; e && e !== document.body && e !== root; e = e.parentElement) contained ||= getComputedStyle(e).overflowX !== 'visible';
    const limit = page.clientWidth + 1 - scrollX;
    if (!clipped && !contained && page.scrollWidth > page.clientWidth + 1 && right <= limit && left + element.scrollWidth > limit) return { widens: true };
    const painted = !/(,|\/)\s*0\)$/.test(style.backgroundColor) || style.backgroundImage !== 'none' || (parseFloat(style.borderRightWidth) > 0 && style.borderRightStyle !== 'none');
    return painted && linesOf(element, true).some(({ r }) => r.right > right + 4) ? {} : undefined;
  };
  const harms = new Map<Element, Harm>();

  // fits: deepest overflowing elements, except truncated text and visually hidden elements.
  const overflowing = all.filter((element) => {
    if (!(element instanceof HTMLElement) || element.clientWidth === 0) return false;
    if (Math.max(element.scrollWidth, element === document.body && clipped ? page.scrollWidth : 0) <= element.clientWidth + 1) return false;
    if (visuallyHidden(element)) return false;
    const style = getComputedStyle(element);
    // Declared `scroll x`, and it does scroll: raw CSS or the page may have changed `overflow`.
    if ((style.overflowX === 'auto' || style.overflowX === 'scroll') && params.scrollers.some((selector) => matches(element, selector))) return false;
    if (deliberate(element)) {
      scrollers.push({
        ...item(element),
        excess: element.scrollWidth - element.clientWidth,
        vertical: element.scrollHeight > element.clientHeight + 1,
        reachable: element.tabIndex >= 0 || [...element.querySelectorAll(focusable)].some((e) => visible(e) && !e.matches(':disabled')),
      });
      return false;
    }
    if (style.textOverflow === 'ellipsis' || (style.webkitLineClamp !== 'none' && style.webkitLineClamp !== '')) return false;
    if (!params.audit) return true;
    const found = harm(element);
    if (found) harms.set(element, found);
    return found !== undefined;
  });
  // An element that clips or scrolls its own content does not explain the overflow of its ancestors (A-041).
  const explains = (inner: Element, outer: Element): boolean => {
    for (let e: Element | null = inner; e && e !== outer; e = e.parentElement) if (getComputedStyle(e).overflowX !== 'visible') return false;
    return true;
  };
  const deepest = overflowing.filter((element) => !overflowing.some((other) => other !== element && element.contains(other) && explains(other, element)));
  const overflow = deepest.map((element) => {
    const html = element as HTMLElement;
    const style = getComputedStyle(element);
    const contentWidth = html.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    let child: (ProbeItem & { width: number }) | undefined;
    for (const c of element.children) {
      if (!visible(c)) continue;
      const width = c.getBoundingClientRect().width;
      if (width > contentWidth + 1 && (!child || width > child.width)) child = { ...item(c), width: Math.round(width * 100) / 100 };
    }
    const hasText = [...element.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && (node.textContent ?? '').trim() !== '');
    return {
      ...item(element),
      scrollWidth: html.scrollWidth,
      clientWidth: html.clientWidth,
      contentWidth: Math.round(contentWidth * 100) / 100,
      ...(child ? { child } : {}),
      text: hasText && !child,
      ...(style.whiteSpace === 'nowrap' || style.whiteSpace === 'pre' ? { nowrap: true } : {}),
      ...harms.get(element),
    };
  });

  if (params.fitsOnly) return { page, overflow, scrollers, tap: [], text: [], distinct: [], unknown: [], seen: [], owners: [], fgs: [], forced: [], unmeasured: { iframes: 0, shadowRoots: 0 } };

  // tap: interactive elements, except inline, hidden (§3.5 included) and disabled ones (docs/03 §3.2).
  const tapSelector = 'a[href], button, input:not([type="hidden"]), select, textarea, [role="button"], [tabindex]:not([tabindex="-1"])';
  const px = (value: number): number => Math.round(value * 100) / 100;
  /** Focusable through `tabindex` alone, as a scrolling area should be: nothing to press (A-041). */
  const onlyFocusable = (element: Element): boolean => {
    if (element.matches('a[href], button, input, select, textarea, summary') || !element.hasAttribute('tabindex')) return false;
    const roles = 'button link checkbox radio switch tab option menuitem menuitemcheckbox menuitemradio slider spinbutton combobox textbox searchbox treeitem gridcell';
    if (roles.split(' ').includes(element.getAttribute('role') ?? '')) return false;
    return !(element as HTMLElement).onclick && getComputedStyle(element).cursor !== 'pointer';
  };
  /** Entirely out of the page, where nothing scrolls to it: a skip link before its focus, a closed panel. */
  const outOfPage = (element: Element): boolean => {
    const rect = element.getBoundingClientRect();
    if (inScroller(element)) return false;
    return rect.right + scrollX <= 0 || rect.bottom + scrollY <= 0 || (rect.left >= page.clientWidth && page.scrollWidth <= page.clientWidth + 1);
  };
  const paddingOf = (element: Element): [number, number, number, number] => {
    const style = getComputedStyle(element);
    return [parseFloat(style.paddingTop), parseFloat(style.paddingRight), parseFloat(style.paddingBottom), parseFloat(style.paddingLeft)];
  };
  /** Length covered by the intervals: the gap between a box and its label is not part of the target. */
  const covered = (intervals: [number, number][]): number => {
    let total = 0;
    let end = -Infinity;
    for (const [from, to] of intervals.sort((a, b) => a[0] - b[0])) {
      total += Math.max(0, to - Math.max(from, end));
      end = Math.max(end, to);
    }
    return total;
  };
  // WCAG 2.5.8: a 24px circle centered on a small target must touch neither another target nor its circle.
  const targets = !params.audit
    ? []
    : all.filter((e) => e.matches(tapSelector) && !onlyFocusable(e) && visible(e) && !outOfPage(e)).map((e) => ({ e, r: e.getBoundingClientRect() }));
  const small = (r: DOMRect): boolean => r.width < 24 || r.height < 24;
  const spaced = (element: Element): boolean => {
    const r = element.getBoundingClientRect();
    const [x, y] = [r.left + r.width / 2, r.top + r.height / 2];
    return targets.every(({ e, r: o }) => {
      if (e.contains(element) || element.contains(e)) return true;
      const near = Math.hypot(x - Math.max(o.left, Math.min(x, o.right)), y - Math.max(o.top, Math.min(y, o.bottom)));
      return near >= 12 && (!small(o) || Math.hypot(x - o.left - o.width / 2, y - o.top - o.height / 2) >= 24);
    });
  };
  const tap = all
    .filter((element) => (element.matches(tapSelector) && !onlyFocusable(element)) || [...element.classList].some((c) => interactive.has(c)))
    .filter((element) => {
      if (!visible(element) || outOfPage(element)) return false;
      if (getComputedStyle(element).display === 'inline') return false;
      return !(element.matches(':disabled') || element.getAttribute('aria-disabled') === 'true');
    })
    .map((element) => {
      // A click on a label acts on its checkbox or radio button: they are one target.
      const box = element instanceof HTMLInputElement && (element.type === 'checkbox' || element.type === 'radio');
      const labels = box ? [...(element.labels ?? [])].filter(visible) : [];
      const rects = [element, ...labels].map((e) => e.getBoundingClientRect());
      const label = labels.find((l) => l.contains(element)) ?? labels[0];
      return {
        ...item(element),
        width: px(covered(rects.map((r) => [r.left, r.right]))),
        height: px(covered(rects.map((r) => [r.top, r.bottom]))),
        padding: paddingOf(element),
        ...(params.audit && small(element.getBoundingClientRect()) && spaced(element) ? { spaced: true } : {}),
        ...(box ? { box } : {}),
        ...(label ? { label: { ...item(label), padding: paddingOf(label) } } : {}),
      };
    });

  /** Part of its own text is on screen: the label of an icon button may be cut off whole. */
  const shown = (element: Element): boolean =>
    linesOf(element, false).some(({ r }) => {
      for (let e: Element | null = element; e && e !== document.body && e !== root; e = e.parentElement) {
        if (!hides(e)) continue;
        const box = e.getBoundingClientRect();
        if (r.left >= box.right - 1 || r.right <= box.left + 1 || r.top >= box.bottom - 1 || r.bottom <= box.top + 1) return false;
      }
      return true;
    });
  // text >=: visible elements that directly contain text.
  const text = all
    .filter((element) => [...element.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && (node.textContent ?? '').trim() !== ''))
    .filter(visible)
    .map((element) => ({ element, fontSize: parseFloat(getComputedStyle(element).fontSize) }))
    .filter(({ fontSize }) => fontSize < params.textMax)
    .filter(({ element }) => !params.audit || shown(element))
    .map(({ element, fontSize }) => ({ ...item(element), fontSize }));

  // distinct: interactive elements that paint a plain background, over plain backgrounds.
  const clear = (background: string): boolean => background === 'transparent' || /(,|\/)\s*0\)$/.test(background);
  const opaque = (background: string): boolean => !clear(background) && !/^rgba|\//.test(background);
  const distinct: ProbeResult['distinct'] = [];
  for (const element of params.distinct.length === 0 ? [] : all) {
    if (!params.distinct.some((selector) => matches(element, selector)) || !visible(element)) continue;
    if (element.matches(':disabled') || element.getAttribute('aria-disabled') === 'true') continue;
    const style = getComputedStyle(element);
    if (style.backgroundImage !== 'none' || clear(style.backgroundColor)) continue;
    const around: string[] = [];
    let plain = true;
    for (let e = element.parentElement; e; e = e.parentElement) {
      const under = getComputedStyle(e);
      if (under.backgroundImage !== 'none') plain = false;
      if (!clear(under.backgroundColor)) around.push(under.backgroundColor);
      if (!plain || opaque(under.backgroundColor)) break;
    }
    if (!plain) continue; // An image or a gradient: nothing to compare with.
    const borders = (['Top', 'Right', 'Bottom', 'Left'] as const).flatMap((side) => (parseFloat(style[`border${side}Width`]) > 0 && style[`border${side}Style`] !== 'none' ? [style[`border${side}Color`]] : []));
    distinct.push({ ...item(element), background: style.backgroundColor, around, borders: [...new Set(borders)], shadow: style.boxShadow !== 'none' });
  }

  // known-classes: every prefixed class of the DOM.
  const unknown: { cls: string; selector: string }[] = [];
  const seen = new Set<string>();
  for (const element of document.querySelectorAll('[class]')) {
    for (const cls of element.classList) {
      if (!cls.startsWith(params.prefix)) continue;
      if (known.has(cls)) seen.add(cls);
      else if (!unknown.some((u) => u.cls === cls)) unknown.push({ cls, selector: selectorOf(element) });
    }
  }

  return {
    page,
    overflow,
    scrollers,
    tap,
    text,
    distinct,
    unknown,
    seen: [...seen].sort(),
    owners: [],
    fgs: [],
    forced: [],
    unmeasured: { iframes: all.filter((e) => e.tagName === 'IFRAME' && visible(e)).length, shadowRoots: all.filter((e) => e.shadowRoot).length },
  };
}
