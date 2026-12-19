/** Pages to check (docs/04 §7): globs relative to the config directory, or URLs. */
import { posix, relative, resolve, sep } from 'node:path';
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

/** `blog/post.html` → `blog_post` (screenshot names, docs/04 §6). */
export function pageSlug(name: string): string {
  const path = isUrl(name) ? new URL(name).pathname.replace(/^\/+/, '') || 'index' : name;
  return path.replace(/\.[a-z0-9]+$/i, '').replace(/[/\\]/g, '_').replace(/[^A-Za-z0-9_.-]/g, '-');
}
