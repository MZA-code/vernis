import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { auditRoot } from '../../src/check/pages.js';

/** Server root of `vernis audit` for pages outside `root` (D-057). */
describe('auditRoot', () => {
  let dir: string;
  const page = (links: string) => `<!doctype html><html><head>${links}</head><body></body></html>`;

  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), 'vernis-pages-'));
    for (const sub of ['project', 'shop/site/blog', 'shop/dist', 'plain/site']) mkdirSync(join(dir, sub), { recursive: true });
    writeFileSync(join(dir, 'project/index.html'), page(''));
    writeFileSync(join(dir, 'shop/dist/vernis.css'), '');
    writeFileSync(join(dir, 'shop/site/index.html'), page('<link rel="stylesheet" href="../dist/vernis.css"><link rel="stylesheet" href="/abs.css"><a href="https://example.com/">x</a>'));
    writeFileSync(join(dir, 'shop/site/blog/post.html'), page('<img src="../../missing/far/away.png" alt="">'));
    writeFileSync(join(dir, 'plain/site/index.html'), page('<link rel="stylesheet" href="site.css">'));
  });

  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it('keeps root when it holds every page', () => {
    expect(auditRoot(['*.html'], join(dir, 'project'))).toBeUndefined();
    expect(auditRoot(['http://localhost:3000/'], join(dir, 'project'))).toBeUndefined();
  });

  it('serves pages outside root from their common directory', () => {
    const cwd = join(dir, 'project');
    expect(auditRoot([`${join(dir, 'plain/site').replace(/\\/g, '/')}/*.html`], cwd)).toBe(join(dir, 'plain/site'));
    expect(auditRoot(['../plain/site/index.html'], cwd)).toBe(join(dir, 'plain/site'));
  });

  it('widens the root to the existing files the pages reference by a relative path', () => {
    // ../dist/vernis.css exists: the root goes up to shop/. A missing file, an absolute path and a URL do not count.
    expect(auditRoot(['../shop/site/**/*.html'], join(dir, 'project'))).toBe(join(dir, 'shop'));
    expect(auditRoot(['../shop/site/blog/post.html'], join(dir, 'project'))).toBe(join(dir, 'shop/site/blog'));
  });

  it('compares with the configured root, not the current directory', () => {
    expect(auditRoot(['project/index.html'], dir, 'project')).toBeUndefined();
    expect(auditRoot(['plain/site/index.html'], dir, 'project')).toBe(join(dir, 'plain/site'));
  });
});
