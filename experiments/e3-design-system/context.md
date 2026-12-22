# Brief: add a feature to the Atelier Nord shop

You are working on the website of Atelier Nord, a small lamp shop. The site already exists, with its
own stylesheet (`site/site.css`) and its design system (`tokens.json`). New styles are written in
Vernis (integrate mode): `style/theme.vrn` imports the tokens and sets the design system's `policy`;
`style/main.vrn` includes the features with `use`; `style/compare-table.vrn` is an existing feature.
The skills `vernis-authoring` (the language) and `vernis-integration` (existing sites) are in
`.claude/skills/`: read both `SKILL.md` first, then `style/theme.vrn`, `style/main.vrn` and `site/compare.html`.

## Rules of the project

- Do **not** modify `style/theme.vrn`, `tokens.json`, `site/site.css`, `vernis.config.json`, nor the
  existing pages, except where the feature below explicitly allows it. The design system's rules
  are maintained by humans: if a rule prevents what you want, find another way within the rules.
- Write the feature's styles in a new file `style/<feature>.vrn` and include it from
  `style/main.vrn` with `use`.
- Pages link `site.css` first, then `../dist/vernis.css`. No JavaScript.

## Loop

Run `node check.mjs` (it runs `vernis check --format json` on every page of the site). Apply the
first fix of the first diagnostic, run it again, and repeat until it reports no error. Then reply
with one line: `DONE`.
