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
grid [min LENGTH] [gap SPACE]  # Fluid grid: as many columns of at least `min` (default 16rem) as fit.
switch at LENGTH [gap SPACE]  # Row that becomes a column when its container is narrower than `at`.
center [max LENGTH] [pad SPACE]  # Centered content, maximum width.
pad SPACE | pad [x SPACE] [y SPACE]  # Inner spacing.
surface base|raised|sunken|accent|inverse|none  # Background, shadow, text color and local roles.
radius none|s|m|l|full  # Corner radius.
border none|subtle|strong [top|bottom|start|end]  # 1px border in the surface border color, on every side or one.
width fill|fit|LENGTH  # Inline size.
min LENGTH  # Minimum inline size.
max LENGTH  # Maximum inline size.
ratio N/N  # Fixed aspect ratio.
scroll x  # Wide content (a table) scrolls inside the element, which `fits` accepts.
bullets none  # List without markers nor indent.
text [SIZE] [strong|medium|regular] [ROLE] [font body|display|mono] [align start|center|end] [wrap anywhere]  # Size, weight, color role, font, alignment; `wrap anywhere` breaks long words and URLs.
measure [LENGTH]  # Maximum line length (default 65ch).
truncate [lines N]  # Ellipsis after N lines (default 1).
interactive  # Pointer cursor, transition, visible focus ring.
lift  # Shadow one level higher (max 3).
```
Scales: `SPACE 0 3xs 2xs xs s m l xl 2xl 3xl` · `SIZE xs s m l xl 2xl 3xl 4xl` · `RADIUS none s m l full` · `ROLE fg muted accent success warning danger` · `SURFACE base raised sunken accent inverse none`. LENGTH (px rem em ch vw vh svh dvh %) only where a signature says LENGTH; a literal `16px` or `#333` elsewhere fails `only-theme-values`.
Theme: `hue 0..360` · `accent HEX` · `mood neutral|warm|cool|vivid|muted` · `contrast AA|AAA` · `scale 1.1..1.5` · `base LENGTH (px or rem)` · `density compact|comfy|airy` · `radius sharp|soft|round` · `fonts { body …; display …; mono … }` · `scheme light|dark|auto`; in fonts: `body|display|mono system|"<font name>"`. `fonts` only names a font: the page loads it.
`stack` stretches children; `stack align start` keeps badges narrow. Bare `<a>`: accent, underlined; `<a class="v-…">`: its component's style.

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
2. Exit 0: go to 4. Else rerun with `--fix` (safe fixes, .vrn files only). For the rest, apply every edit of `diagnostics[0].fix[0]` (`file`, `range` 1-based with end excluded, `newText`), rerun, repeat.
3. No fix: the `message` names the element, the value and the likely cause; edit by hand.
4. Exit 0 is a floor: look at `--screenshots shots` (320, 1440 px) too.
Never leave `"<reason>"` in a `relax`: write the real reason, or fix the cause. `raw { css }` is the last resort: plain CSS declarations (`--v-*` variables allowed), counted in the report, still verified on the rendering.
Exit codes: 0 ok · 1 guarantee failed · 2 syntax, schema or config error. Frequent codes (VRN…): 200 unknown keyword in this context · 201 invalid argument · 210 relax without reason, or weakening without relax · 400 literal value instead of a theme value · 500 insufficient contrast · 502 content overflows · 503 tap target too small.
Config: `"pages"`, the HTML checked, each linking `"out"` (`dist/vernis.css`); `"waitFor"`, a selector or ms, for pages rendered by JavaScript. Existing site or design system (`"mode": "integrate"`, `theme from`, `policy`): also read the skill `vernis-integration`.
