# Brief: event page for "Harbor Dev Days"

Build a single, static, production-quality web page for a two-day developer conference. Write the
page in `index.html` in the current folder. No JavaScript, no external fonts, no images (use inline
SVG or CSS shapes for icons and photos). When you are done, reply with one line: `DONE`.

## Quality bar

The page is shipped as is to real visitors, so it must:

- look good and be fully usable on phones and on large desktop screens;
- follow the visitor's light or dark preference;
- be accessible: readable text, usable controls, visible keyboard focus.

## Content, in this order

1. **Header**: the name "Harbor Dev Days" (link to `#top`), and a navigation with five links:
   Schedule, Speakers, Tickets, Venue, Sponsors.
2. **Hero**: title "Two days of code by the sea"; subtitle "Talks, workshops and long hallway
   conversations. 12–13 June 2027, Saint-Malo, France."; two calls to action: "Get your ticket"
   (primary) and "See the schedule" (secondary).
3. **Schedule** (title "Schedule"): a table with the columns Time, Talk, Speaker, Room, and these
   rows for day 1:
   - 09:00 · Opening keynote: the next ten years of the web platform · Ana Lima · Main hall
   - 10:15 · Internationalization without tears: pluralization, bidirectional text and dates · Kenji Watanabe · Room B
   - 11:30 · Observability for small teams · Fatou Diallo · Room A
   - 14:00 · Workshop: accessible components from scratch · Marta Nowak · Lab
   - 16:30 · Lightning talks · Everyone · Main hall
4. **Speakers** (title "Speakers"): one card per speaker (the four people above),
   with a round placeholder for the photo, the name, a one-line role (invent one), and two icon-only
   links to their profiles: GitHub (`https://github.com/<firstname>`) and Mastodon
   (`https://mastodon.social/@<firstname>`). Icon-only links need an accessible name.
5. **Tickets** (title "Tickets"): three tiers. "Student" 49 €, "Regular" 249 €, "Supporter" 499 €.
   Each has three short features and a "Buy" button. "Regular" is highlighted as "Best value",
   with a colored background.
6. **Venue** (title "Venue"): "Palais du Grand Large, 1 quai Duguay-Trouin, 35400 Saint-Malo" and
   the line "Full address for GPS: https://www.openstreetmap.org/search?query=Palais%20du%20Grand%20Large%20Saint-Malo".
7. **Newsletter**: a labeled email field and a "Subscribe" button, with the hint "One email per
   month, unsubscribe anytime." under the field.
8. **Sponsors** (title "Sponsors"): six sponsor names as a row of muted "logos" (styled text):
   Northwind, Tidewave, Lumen, Quayside Cloud, Kelp Labs, Saltmarsh.
9. **Footer**: links Code of conduct, Privacy, Contact; the small print "© 2027 Harbor Dev Days
   association. Prices include VAT. Tickets are non-refundable but transferable."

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
