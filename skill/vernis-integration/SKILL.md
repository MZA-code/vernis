---
name: vernis-integration
description: Add Vernis (.vrn) styles to an existing site or design system, from its tokens and within its policy, without changing the existing pages. Use when vernis.config.json is in integrate mode, or when .vrn files hold a theme from, policy or target block. Complements vernis-authoring.
---

# Vernis in an existing site

Read `vernis-authoring` first (vocabulary, guarantees, loop). In `"mode": "integrate"`, the CSS sits in `@layer`, without reset: the site keeps its look, and its unlayered CSS wins over component classes.

## Tokens and policy
`theme from "<file>" format dtcg|css-vars { … }` replaces `theme`: one `map <token path or "--css-var"> -> <role|scale|scale.step>` per line; `spacing.*` maps a whole scale. An unmapped role or step you use fails with the candidate tokens.
`policy` holds the rules of the design system: never edit it to pass. Beyond the guarantees: `text|space|radius|surface|color only <values…>` · `text|space|radius|surface|color <value> only in <components…>` · `raw max N`.

## Style
- New feature: components (`.v-<name>` in the HTML), no literal value, no `raw` when `raw max 0`.
- `target "<selector>" { … }` restyles existing markup, unlayered, so it wins over the site's CSS: use it sparingly. Each selector needs a class, an id or a `data-*` attribute; `h3` or `body` is refused.
- No `page` block: it is ignored.
- `check` reports Vernis elements only; `vernis audit --pages <url|glob>` measures the whole existing page.

## Example
```vrn
theme from "tokens.json" format dtcg {
  map color.white -> bg
  map color.ink.900 -> fg
  map color.ink.600 -> muted
  map color.brand.600 -> accent
  map spacing.* -> space
  map font.size.* -> text
  map radius.* -> radius
}
policy { contrast AA; surface accent only in cta; raw max 0 }
notice { stack gap s; pad m; surface sunken; radius s; part title { text l strong } }
cta { pad x l y s; surface accent; radius s; interactive }
target ".product .price" { text xl strong }
```
Frequent codes (VRN…): 211 cannot relax a policy rule · 214 global target selector in integrate mode · 302 token file not found or invalid · 303 unmapped role or scale step · 304 imported design system contrast too low · 600 value not allowed by policy · 601 value reserved to other components · 602 too many raw lines.
