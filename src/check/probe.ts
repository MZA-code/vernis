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
  prefix: string;
  /** Creation mode: the whole page is in scope (docs/03 §3.4). */
  wholePage: boolean;
  /** Only text smaller than this is reported (px). */
  textMax: number;
  /** Selectors returned by axe-core, to attribute to their owner. */
  selectors?: string[];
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
  })[];
  tap: (ProbeItem & { width: number; height: number; padding: [number, number, number, number] })[];
  text: (ProbeItem & { fontSize: number })[];
  unknown: { cls: string; selector: string }[];
  /** Known classes present in the page. */
  seen: string[];
  /** Owners of `params.selectors`, in the same order. */
  owners: (ProbeItem | null)[];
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
        const cls = classes.find((c) => c.includes('__')) ?? classes.find((c) => !c.includes('--')) ?? classes[0]!;
        const component = cls.split('__')[0]!.split('--')[0]!;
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
    return { ...(owner ? { owner } : {}), inScope: params.wholePage || owner !== undefined, selector: selectorOf(element) };
  };

  const visible = (element: Element): boolean => {
    const style = getComputedStyle(element);
    if (style.display === 'none' || style.visibility === 'hidden') return false;
    const rect = element.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  };

  const all = [document.body, ...document.body.querySelectorAll('*')];

  // fits: deepest overflowing elements, except truncated text.
  const overflowing = all.filter((element) => {
    if (!(element instanceof HTMLElement) || element.clientWidth === 0) return false;
    if (element.scrollWidth <= element.clientWidth + 1) return false;
    const style = getComputedStyle(element);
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
    };
  });

  // tap: interactive elements, except inline, hidden and disabled ones (docs/03 §3.2).
  const tapSelector = 'a[href], button, input:not([type="hidden"]), select, textarea, [role="button"], [tabindex]:not([tabindex="-1"])';
  const tap = all
    .filter((element) => element.matches(tapSelector) || [...element.classList].some((c) => interactive.has(c)))
    .filter((element) => {
      if (!visible(element)) return false;
      if (getComputedStyle(element).display === 'inline') return false;
      return !(element.matches(':disabled') || element.getAttribute('aria-disabled') === 'true');
    })
    .map((element) => {
      const rect = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      const padding: [number, number, number, number] = [
        parseFloat(style.paddingTop),
        parseFloat(style.paddingRight),
        parseFloat(style.paddingBottom),
        parseFloat(style.paddingLeft),
      ];
      return { ...item(element), width: Math.round(rect.width * 100) / 100, height: Math.round(rect.height * 100) / 100, padding };
    });

  // text >=: visible elements that directly contain text.
  const text = all
    .filter((element) => [...element.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && (node.textContent ?? '').trim() !== ''))
    .filter(visible)
    .map((element) => ({ element, fontSize: parseFloat(getComputedStyle(element).fontSize) }))
    .filter(({ fontSize }) => fontSize < params.textMax)
    .map(({ element, fontSize }) => ({ ...item(element), fontSize }));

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

  const owners = (params.selectors ?? []).map((selector) => {
    let element: Element | null = null;
    try {
      element = document.querySelector(selector);
    } catch {
      element = null;
    }
    return element ? item(element) : null;
  });

  return {
    page: { scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth },
    overflow,
    tap,
    text,
    unknown,
    seen: [...seen].sort(),
    owners,
  };
}
