# Brief: account settings of a hosting service

Build a single, static, production-quality settings page for "Quayside Cloud", a hosting service. It is
a dense application screen, not a marketing page. Write the page in `index.html` in the current
folder. No JavaScript, no external fonts, no images (use inline SVG for icons). When you are done, reply with one line: `DONE`.

## Quality bar

The page is shipped as is to real visitors, so it must:

- look good and be fully usable on phones and on large desktop screens;
- follow the visitor's light or dark preference;
- be accessible: readable text, usable controls, visible keyboard focus.

## Content, in this order

1. **Top bar**: the name "Quayside Cloud", the current project "harbor-api-production-eu-west" with a chevron,
   an icon-only notifications button with an unread dot, and a round avatar "ML".
2. **Side navigation** (beside the content on large screens): Overview, Deployments, Domains, Usage, Members,
   Settings (current page), Billing.
3. **Tabs**: General (selected), Security, API keys, Notifications.
4. **Project form** (title "General"): fields "Project name", "Description" (multi-line) and "Region"
   (a select), a checkbox "Pause deployments on failed checks", each with a one-line hint; "Region" shows
   the error "This region is at capacity. Choose another one."; buttons "Save changes" (primary) and "Cancel".
5. **Usage** (title "Usage this month"): four tiles with a label, a large number and a trend: Requests
   12.4 M (+8 %), Bandwidth 812 GB (−3 %), Build minutes 1,204 of 3,000 (a progress bar), Errors 0.42 %
   (+0.1, bad news).
6. **API keys** (title "API keys"): a table with the columns Name, Key, Scopes, Last used, Status, and an actions
   column with two icon-only buttons (copy, revoke). Three rows: "ci-deploy" · `qc_live_9f27c1d84be34a51b0c7e6d2f8a913bc` · deploy, read ·
   2 minutes ago · Active; "analytics-export" · `qc_live_41be0a7793d14c6fa2f5c8e09b67d352` · read · 3 days ago · Expiring;
   "old-laptop" · `qc_live_c05d2e6f8a1b47399e40b7d1f6a8c243` · deploy, read, admin · 11 months ago · Revoked.
7. **Members** (title "Members"): a list of four people with an avatar (initials), a name, an email address, a role
   (Owner, Admin, Developer, Viewer) and a "Remove" button; the owner cannot be removed (disabled button).
8. **Danger zone** (title "Danger zone"): a framed box with "Transfer project" and "Delete project", each with one
   sentence and a button; deleting is clearly the most dangerous action.

## Technology: Tailwind CSS v4, with an automatic audit

- Style the page with Tailwind utility classes in `index.html`. `input.css` already contains
  `@import "tailwindcss";`; you may add `@theme` values there. Do not write other CSS files.
- `index.html` must link `dist/tailwind.css`.
- Run `node check.mjs` to build `dist/tailwind.css`, take screenshots of the page at 375 px and
  1440 px wide, in light and dark mode (`screenshots/*.png`), and audit the rendered page in a real
  browser. The audit prints JSON: each diagnostic names the element (`where.selector`), what was
  measured, what is expected, and at which widths and color schemes. Fix the page, run it again, and
  repeat until it reports no error and the screenshots look right, then stop. One exception is
  accepted: a wide table that scrolls inside its own container is reported as `fits`; leave it.
