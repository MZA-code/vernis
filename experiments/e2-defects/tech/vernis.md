## Technology: Vernis

- Style the page with Vernis: write `style/main.vrn` (the configuration `vernis.config.json` is
  ready) and use the generated classes in `index.html`. The skill `vernis-authoring` describes the
  language; read `.claude/skills/vernis-authoring/SKILL.md` first.
- `index.html` must link `dist/vernis.css`.
- Run `node check.mjs` to compile `dist/vernis.css`, take screenshots of the page, in light and dark
  mode (`screenshots/*.png`; look at the 375 px and 1440 px ones), and verify the rendered page in a
  real browser. The report is JSON: each diagnostic names the element, what was measured, what is
  expected, and often a fix; `node check.mjs --fix` applies the safe ones for you. Fix the page, run
  it again, and repeat until it reports no error and the screenshots look right, then stop.
