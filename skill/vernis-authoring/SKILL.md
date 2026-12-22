---
name: vernis-authoring
description: Write and fix Vernis (.vrn) styles, which compile to CSS and are verified in a real browser (contrast, overflow, tap size, text size). Use when a project has vernis.config.json or .vrn files, or when asked to style pages with Vernis.
---

# Vernis

Describe intent (layout, surfaces, text roles), not CSS values: colors, spaces, sizes and radii come from the theme. `vernis check` compiles to CSS, renders the pages of `vernis.config.json` in Chromium (light/dark, several widths) and fails with diagnostics that carry a ready-to-apply fix. `vernis init` starts a project.

## File
```
theme { … }  # create mode: generated theme
policy { … }  # project rules that no component can weaken
defaults { ensures { … } }  # guarantees of every component
page { surface base; text m }  # body
<name> { … }  # component, class .v-<name>
target "<selector>" { … }  # style an existing selector
use "other.vrn"
```
Inside a component: style lines, `part <n> { }` (.v-<c>__<n>), `variant <n> { }` (.v-<c>--<n>), `state hover|focus|active|disabled|selected|expanded { }`, `ensures { }`, `raw { css }`. Separate declarations with a newline or `;`. Comment: `# text`.

## Style (component, part, variant, state, target)
```
stack [gap SPACE] [align start|center|end|stretch]  # Vertical stack.
row [gap SPACE] [align start|center|end|stretch] [justify start|center|end|between] [wrap]  # Horizontal row.
grid [min LENGTH] [gap SPACE]  # Fluid grid: columns of at least `min` (default 16rem).
switch at LENGTH [gap SPACE]  # Row, or column when its container is narrower than `at`.
center [max LENGTH] [pad SPACE]  # Centered content.
pad SPACE | pad [x SPACE] [y SPACE]  # Inner spacing.
surface base|raised|sunken|accent|accent2|accent3|accent4|accent5|inverse|success|warning|danger|none  # Background, shadow, text and local roles; accent2 to accent5: other hues (covers, avatars); tones: pale tints.
radius none|s|m|l|full  # Corner radius.
border none|subtle|strong|success|warning|danger [top|bottom|start|end]  # 1px border, gray or in a tone, on every side or one.
width fill|fit|LENGTH  # Width.
min LENGTH  # Minimum width.
max LENGTH  # Maximum width.
ratio N/N  # Fixed aspect ratio.
scroll x  # Wide content (a table) scrolls inside; `fits` accepts it.
bullets none  # No markers nor indent.
text [SIZE] [strong|medium|regular] [ROLE] [font body|display|mono] [align start|center|end]  # Text style.
wrap anywhere  # Breaks long words and URLs.
measure [LENGTH]  # Maximum line length (default 65ch).
truncate [lines N]  # Ellipsis after N lines (default 1).
interactive  # Pointer, focus ring; `tap` size where centered.
lift  # Shadow one level higher (max 3).
```
Scales: `SPACE 0 3xs 2xs xs s m l xl 2xl 3xl` · `SIZE xs s m l xl 2xl 3xl 4xl` · `ROLE fg muted accent success warning danger`. LENGTH (px rem em ch vw vh svh dvh %) only where a signature says LENGTH; a literal `16px` or `#333` elsewhere fails `only-theme-values`.
Theme: `hue 0..360` · `accent HEX` · `mood neutral|warm|cool|vivid|muted` · `contrast AA|AAA` · `scale 1.1..1.5` · `base LENGTH (px or rem)` · `density compact|comfy|airy` · `radius sharp|soft|round` · `scheme light|dark|auto` · `fonts { body|display system|serif|"<name>"; mono system|"<name>" }`. The page loads named fonts. `display serif` suits food, culture, news.
`stack` stretches children; `stack align start` keeps badges narrow. Error box: `surface danger; border strong`; field in error: `border danger`. With a `v-…` class, links, buttons, lists, fieldsets and tables start bare; without, they are running text (`<a>`: accent, underlined). `selected` follows `aria-selected` and `aria-current`.

## Guarantees
Built in for every component: `contrast AA; fits 320..1920; tap >= 44px; text >= xs; distinct; only-theme-values; reduced-motion`. Other forms: `contrast|distinct >= N` · `contrast AAA` · `fits MIN..MAX` · `tap >= LENGTH` · `text >= SIZE|LENGTH` · `relax <rule> "<reason>"`. Project rules (policy, defaults): `css-budget BYTES` · `known-classes` · `focus-visible`.
`defaults` replaces them rule by rule. A component may strengthen a rule freely; to weaken or drop one (<rule>: contrast|fits|tap|text|distinct|only-theme-values|reduced-motion), write `relax <rule> "<real reason>"`, only when the behaviour is intended. `policy` accepts them too, as a floor that `relax` cannot lower.

## Example
```vrn
theme { hue 210; mood vivid; scheme auto }
page { surface base; text m }
card {
  stack gap s
  pad l
  surface raised
  radius m
  part title { text xl strong }
  part body { text m muted; measure }
  variant featured { surface accent }
  state hover { lift }
}
button {
  row gap xs align center
  pad x l y s
  radius full
  text m medium
  surface accent
  interactive
  variant ghost { surface none; border subtle; text accent }
}
gallery { row gap m; scroll x }
```
HTML: `<article class="v-card v-card--featured"><h3 class="v-card__title">`.

## Loop
1. Run `vernis check --format json` (`vernis build`: static checks only, no browser).
2. Not exit 0: rerun with `--fix` (safe .vrn fixes), then handle ALL remaining diagnostics before rerunning: `fix[0].edits`, else the `message` names the element, value and likely cause.
3. Exit 0 is a floor: look at `--screenshots shots` too.
Never leave `"<reason>"` in a `relax`: write the real reason, or fix the cause. `raw { css }` is the last resort: plain CSS declarations (`--v-*` variables allowed), counted in the report, still verified on the rendering.
Exit codes: 0 ok · 1 guarantee failed · 2 syntax, schema or config error. Frequent codes (VRN…): 200 unknown keyword in this context · 201 invalid argument · 210 relax without reason, or weakening without relax · 400 literal value instead of a theme value · 500 insufficient contrast · 502 content overflows · 503 tap target too small.
Config: `"pages"`, the HTML checked, each linking `"out"` (`dist/vernis.css`); `"waitFor"`, a selector or ms, for pages rendered by JavaScript. Existing site or design system (`"mode": "integrate"`, `theme from`, `policy`): also read the skill `vernis-integration`.
