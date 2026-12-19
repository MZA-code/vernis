import { request } from 'node:http';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startServer, type PageServer } from '../../src/check/server.js';

/** A raw GET: the path is sent as written, without the normalization of fetch. */
function get(origin: string, path: string): Promise<{ status: number; body: string }> {
  return new Promise((done, fail) => {
    const req = request(`${origin}/`, { path }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (chunk: string) => (body += chunk));
      res.on('end', () => done({ status: res.statusCode ?? 0, body }));
    });
    req.on('error', fail);
    req.end();
  });
}

describe('local page server (docs/04 §7)', () => {
  let dir: string;
  let server: PageServer;
  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), 'vernis-server-'));
    writeFileSync(join(dir, 'index.html'), '<!doctype html><title>T</title>');
    server = await startServer(dir, new Map([['/dist/vernis.css', '.v-a{}']]));
  });
  afterAll(async () => {
    await server.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it('answers 400 to a malformed percent-encoding, and keeps serving (R-005)', async () => {
    expect((await get(server.origin, '/%E0%A4%A')).status).toBe(400);
    expect((await get(server.origin, '/%zz/x.png')).status).toBe(400);
    expect(await get(server.origin, '/')).toMatchObject({ status: 200, body: '<!doctype html><title>T</title>' });
  });

  it('serves the compiled CSS from memory, refuses paths outside the root, and answers 404 otherwise', async () => {
    expect(await get(server.origin, '/dist/vernis.css')).toMatchObject({ status: 200, body: '.v-a{}' });
    expect((await get(server.origin, '/..%2F..%2Fsecret.txt')).status).toBe(403);
    expect((await get(server.origin, '/missing.png')).status).toBe(404);
  });
});
