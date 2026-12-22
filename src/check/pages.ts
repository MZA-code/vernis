/** Pages to check (docs/04 §7): globs relative to the config directory, or URLs. */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, parse, posix, relative, resolve, sep } from 'node:path';
import fg from 'fast-glob';
import { diagnostic, type Diagnostic } from '../schema/diagnostics.js';

export interface PageRef {
  /** Name in the report: path relative to the config directory, with `/`, or the URL. */
  name: string;
  /** Path relative to `root`, with `/` (files only), served by the local server. */
  servedPath?: string;
  /** Absolute URL (URL pages only). */
  url?: string;
  /** Absolute path of the file (files only). */
  file?: string;
}

const isUrl = (entry: string) => /^https?:\/\//i.test(entry);

export function resolvePages(entries: readonly string[], configDir: string, root: string): { pages: PageRef[]; diagnostics: Diagnostic[] } {
  const diagnostics: Diagnostic[] = [];
  const pages: PageRef[] = [];
  const rootDir = resolve(configDir, root);
  const seen = new Set<string>();
  for (const entry of entries) {
    if (isUrl(entry)) {
      if (!seen.has(entry)) pages.push({ name: entry, url: entry });
      seen.add(entry);
      continue;
    }
    const matches = fg
      .sync(entry.replace(/\\/g, '/'), { cwd: configDir, onlyFiles: true, dot: false, ignore: ['**/node_modules/**'] })
      .sort();
    if (matches.length === 0) {
      diagnostics.push(diagnostic('VRN901', `No page matches "${entry}" (relative to the configuration file).`));
      continue;
    }
    for (const match of matches) {
      const file = resolve(configDir, match);
      if (file !== rootDir && !file.startsWith(rootDir + sep)) {
        diagnostics.push(diagnostic('VRN900', `Page "${match}" is outside "root" (${root}): the local server cannot serve it. Change "root" in the configuration.`));
        continue;
      }
      const name = posix.normalize(match);
      if (seen.has(name)) continue;
      seen.add(name);
      pages.push({ name, file, servedPath: relative(rootDir, file).split(sep).join('/') });
    }
  }
  return { pages, diagnostics };
}

/**
 * Server root for the pages given to `vernis audit` (docs/04 §6, D-057): when a page lies outside
 * `root`, the deepest directory that holds every page and every existing file it references by a
 * relative `href` or `src` (a `../css/site.css` stylesheet). Undefined when `root` already holds
 * the pages, or when they share no directory (two drives).
 */
export function auditRoot(entries: readonly string[], cwd: string, root = '.'): string | undefined {
  const files = entries
    .filter((entry) => !isUrl(entry))
    .flatMap((entry) => fg.sync(entry.replace(/\\/g, '/'), { cwd, onlyFiles: true, dot: false, ignore: ['**/node_modules/**'] }))
    .map((match) => resolve(cwd, match));
  const base = resolve(cwd, root);
  if (files.every((file) => file.startsWith(base.endsWith(sep) ? base : base + sep))) return undefined;
  const needed = [...files, ...files.flatMap(relativeRefs)];
  let common = dirname(files[0]!);
  for (const file of needed) {
    while (file !== common && !file.startsWith(common.endsWith(sep) ? common : common + sep)) {
      if (common === parse(common).root) return undefined;
      common = dirname(common);
    }
  }
  return common;
}

/** Existing files that an HTML page references by a relative `href` or `src`. */
function relativeRefs(page: string): string[] {
  const html = readFileSync(page, 'utf8');
  const refs: string[] = [];
  for (const m of html.matchAll(/\b(?:href|src)\s*=\s*["']([^"'#?]+)/gi)) {
    const url = m[1]!.trim();
    if (url === '' || url.startsWith('/') || /^[a-z][a-z0-9+.-]*:/i.test(url)) continue;
    let path: string;
    try {
      path = resolve(dirname(page), decodeURIComponent(url));
    } catch {
      continue;
    }
    if (existsSync(path)) refs.push(path);
  }
  return refs;
}

/**
 * Screenshot name of each page, by page name (docs/04 §6). Two pages with the same slug (`a/b.html` and
 * `a_b.html`, two hosts) get `-2`, `-3`… in page order; case is ignored, as on Windows and macOS (A-012).
 */
export function pageSlugs(pages: readonly PageRef[]): Map<string, string> {
  const own = new Set(pages.map((page) => pageSlug(page.name).toLowerCase()));
  const used = new Set<string>();
  const result = new Map<string, string>();
  for (const { name } of pages) {
    const base = pageSlug(name);
    let slug = base;
    for (let n = 2; used.has(slug.toLowerCase()) || (slug !== base && own.has(slug.toLowerCase())); n++) slug = `${base}-${n}`;
    used.add(slug.toLowerCase());
    result.set(name, slug);
  }
  return result;
}

/** `blog/post.html` → `blog_post` (screenshot names, docs/04 §6). */
export function pageSlug(name: string): string {
  const path = isUrl(name) ? new URL(name).pathname.replace(/^\/+/, '') || 'index' : name;
  return path.replace(/\.[a-z0-9]+$/i, '').replace(/[/\\]/g, '_').replace(/[^A-Za-z0-9_.-]/g, '-');
}
