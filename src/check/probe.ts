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
}

export interface ProbeResult {
  page: { scrollWidth: number; clientWidth: number };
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
  })[];
  tap: (ProbeItem & {
    width: number;
    height: number;
    padding: [number, number, number, number];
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

  const item = (element: Element): ProbeItem => {
    const owner = ownerOf(element);
    const scrolled = params.scrollers.some((selector) => {
      try {
        return element.closest(selector) !== null;
      } catch {
        return false;
      }
    });
    return { ...(owner ? { owner } : {}), inScope: params.wholePage || owner !== undefined, selector: selectorOf(element), ...(scrolled ? { scrolled } : {}) };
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
    return { page: { scrollWidth: 0, clientWidth: 0 }, overflow: [], tap: [], text: [], distinct: [], unknown: [], seen: [], owners, fgs, forced, unmeasured: { iframes: 0, shadowRoots: 0 } };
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

  // fits: deepest overflowing elements, except truncated text and visually hidden elements.
  const overflowing = all.filter((element) => {
    if (!(element instanceof HTMLElement) || element.clientWidth === 0) return false;
    if (element.scrollWidth <= element.clientWidth + 1) return false;
    if (visuallyHidden(element)) return false;
    const style = getComputedStyle(element);
    // Declared `scroll x`, and it does scroll: raw CSS or the page may have changed `overflow`.
    if ((style.overflowX === 'auto' || style.overflowX === 'scroll') && params.scrollers.some((selector) => matches(element, selector))) return false;
    return !(style.textOverflow === 'ellipsis' || (style.webkitLineClamp !== 'none' && style.webkitLineClamp !== ''));
  });
  const deepest = overflowing.filter((element) => !overflowing.some((other) => other !== element && element.contains(other)));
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
    };
  });

  const page = { scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth };
  if (params.fitsOnly) return { page, overflow, tap: [], text: [], distinct: [], unknown: [], seen: [], owners: [], fgs: [], forced: [], unmeasured: { iframes: 0, shadowRoots: 0 } };

  // tap: interactive elements, except inline, hidden (§3.5 included) and disabled ones (docs/03 §3.2).
  const tapSelector = 'a[href], button, input:not([type="hidden"]), select, textarea, [role="button"], [tabindex]:not([tabindex="-1"])';
  const px = (value: number): number => Math.round(value * 100) / 100;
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
  const tap = all
    .filter((element) => element.matches(tapSelector) || [...element.classList].some((c) => interactive.has(c)))
    .filter((element) => {
      if (!visible(element)) return false;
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
        ...(box ? { box } : {}),
        ...(label ? { label: { ...item(label), padding: paddingOf(label) } } : {}),
      };
    });

  // text >=: visible elements that directly contain text.
  const text = all
    .filter((element) => [...element.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && (node.textContent ?? '').trim() !== ''))
    .filter(visible)
    .map((element) => ({ element, fontSize: parseFloat(getComputedStyle(element).fontSize) }))
    .filter(({ fontSize }) => fontSize < params.textMax)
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
