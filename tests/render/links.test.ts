/**
 * D-060, D-061 and D-063, from the first agent test of the local walkthrough: links take the theme
 * instead of the browser's blue, `state expanded` also follows `<details open>`, and a button of the
 * program loses the browser's grey look.
 */
import { chromium, type Browser } from 'playwright';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { build } from '../../src/build.js';
import { DEFAULT_CONFIG } from '../../src/config.js';

const SOURCE = `theme { hue 250; scheme auto }
page { surface base; text m }
nav-link { pad s; text m muted }
faq { pad m; state expanded { surface raised } }
banner { pad m; surface accent }
question { pad y xs; text m strong; interactive }
`;

const HTML = (css: string) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>T</title><style>${css}</style></head><body>
<p id="prose">Read the <a id="plain" href="#">terms</a>.</p>
<a id="classed" class="v-nav-link" href="#">Pricing</a>
<a id="other" class="external" href="#">Elsewhere</a>
<div class="v-banner"><a id="on-accent" href="#">Offer</a></div>
<details id="open" class="v-faq" open><summary>Q</summary>A</details>
<details id="closed" class="v-faq"><summary>Q</summary>A</details>
<button id="bare-button" type="button">Native</button>
<button id="classed-button" class="v-question" type="button">Question?</button>
</body></html>`;

let browser: Browser;
let css: string;

beforeAll(async () => {
  browser = await chromium.launch();
  const result = build({ ...DEFAULT_CONFIG, entry: 'main.vrn' }, { readFile: (path) => (path === 'main.vrn' ? SOURCE : undefined) });
  if (!result.css) throw new Error(JSON.stringify(result.diagnostics));
  css = result.css;
});

afterAll(async () => {
  await browser.close();
});

async function styles(colorScheme: 'light' | 'dark') {
  const context = await browser.newContext({ colorScheme });
  const page = await context.newPage();
  await page.setContent(HTML(css));
  const read = await page.evaluate(() => {
    const get = (id: string) => getComputedStyle(document.getElementById(id)!);
    const root = getComputedStyle(document.documentElement);
    const probe = (value: string) => {
      const el = document.createElement('span');
      el.style.color = value;
      document.body.append(el);
      const color = getComputedStyle(el).color;
      el.remove();
      return color;
    };
    return {
      accent: probe(root.getPropertyValue('--v-accent')),
      muted: probe(root.getPropertyValue('--v-muted')),
      accentFg: probe(root.getPropertyValue('--v-surface-accent-accent')),
      plain: { color: get('plain').color, decoration: get('plain').textDecorationLine },
      classed: { color: get('classed').color, decoration: get('classed').textDecorationLine },
      other: { decoration: get('other').textDecorationLine },
      onAccent: get('on-accent').color,
      open: get('open').backgroundColor,
      closed: get('closed').backgroundColor,
      raised: probe(root.getPropertyValue('--v-surface-raised-bg')),
      fg: probe(root.getPropertyValue('--v-fg')),
      bareButton: { background: get('bare-button').backgroundColor, border: get('bare-button').borderTopWidth },
      classedButton: {
        background: get('classed-button').backgroundColor,
        border: get('classed-button').borderTopWidth,
        color: get('classed-button').color,
        paddingLeft: get('classed-button').paddingLeft,
        align: get('classed-button').textAlign,
      },
    };
  });
  await context.close();
  return read;
}

describe.each(['light', 'dark'] as const)('links and details in %s mode', (scheme) => {
  it('gives a link in running text the accent role, underlined (D-060)', async () => {
    const s = await styles(scheme);
    expect(s.plain.color).toBe(s.accent);
    expect(s.plain.decoration).toBe('underline');
    expect(s.onAccent).toBe(s.accentFg);
  });

  it('lets a link with a class of the program take its component style, without underline (D-060)', async () => {
    const s = await styles(scheme);
    expect(s.classed.color).toBe(s.muted);
    expect(s.classed.decoration).toBe('none');
    // A class that is not the program's keeps the underline.
    expect(s.other.decoration).toBe('underline');
  });

  it('applies `state expanded` to an open <details> (D-061)', async () => {
    const s = await styles(scheme);
    expect(s.open).toBe(s.raised);
    expect(s.closed).not.toBe(s.raised);
  });

  it('strips the browser look from a button of the program, not from a bare button (D-063)', async () => {
    const s = await styles(scheme);
    expect(s.classedButton).toEqual({ background: 'rgba(0, 0, 0, 0)', border: '0px', color: s.fg, paddingLeft: '0px', align: 'start' });
    expect(s.bareButton.background).not.toBe('rgba(0, 0, 0, 0)');
    expect(s.bareButton.border).not.toBe('0px');
  });
});
