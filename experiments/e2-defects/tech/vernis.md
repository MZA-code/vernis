## Technology: Vernis

- Style the page with Vernis: write `style/main.vrn` (the configuration `vernis.config.json` is
  ready) and use the generated classes in `index.html`. The skill `vernis-authoring` describes the
  language; read `.claude/skills/vernis-authoring/SKILL.md` first.
- `index.html` must link `dist/vernis.css`.
- Run `node check.mjs` (it runs `vernis check --format json`; `node check.mjs --fix` also applies the
  safe fixes). Fix the first diagnostic, run it again, and repeat until it reports no error, then stop.
