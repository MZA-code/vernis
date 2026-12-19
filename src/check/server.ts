/**
 * Local HTTP server for page files (docs/04 §7): pages are never opened as `file://`, so fonts
 * and requests behave as in production. The compiled CSS is served from memory at its `out` path.
 */
import { readFile } from 'node:fs/promises';
import { createServer, type Server, type ServerResponse } from 'node:http';
import { extname, resolve, sep } from 'node:path';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.txt': 'text/plain; charset=utf-8',
};

export interface PageServer {
  /** `http://127.0.0.1:<port>`, without a trailing slash. */
  origin: string;
  close(): Promise<void>;
}

/**
 * Serves `root` on 127.0.0.1 (random port). `overrides` maps URL paths (`/dist/vernis.css`) to
 * content served instead of the file.
 */
export async function startServer(root: string, overrides: ReadonlyMap<string, string> = new Map()): Promise<PageServer> {
  const base = resolve(root);
  const server: Server = createServer((request, response) => {
    // No error of a request may escape: a page's malformed URL must not stop `check` (R-005).
    handle(base, overrides, request.url ?? '/').then(
      ({ status, type, body }) => reply(response, status, type, body),
      () => reply(response, 500, 'text/plain; charset=utf-8', 'Internal error'),
    );
  });
  server.on('clientError', (_error, socket) => socket.destroy());
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 0;
  return {
    origin: `http://127.0.0.1:${port}`,
    close: () => new Promise<void>((done) => server.close(() => done())),
  };
}

interface Answer {
  status: number;
  type?: string;
  body?: string | Buffer;
}

async function handle(base: string, overrides: ReadonlyMap<string, string>, requestUrl: string): Promise<Answer> {
  let path: string;
  try {
    path = decodeURIComponent(new URL(requestUrl, 'http://127.0.0.1').pathname);
  } catch {
    // Malformed percent-encoding (`/%E0%A4%A`): a client error, never a crash.
    return { status: 400, type: 'text/plain; charset=utf-8', body: 'Bad request' };
  }
  const override = overrides.get(path);
  if (override !== undefined) return { status: 200, type: TYPES[extname(path)] ?? 'text/plain; charset=utf-8', body: override };
  if (path.endsWith('/')) path += 'index.html';
  const file = resolve(base, `.${path}`);
  if (path.includes('\0') || (file !== base && !file.startsWith(base + sep))) return { status: 403 };
  try {
    return { status: 200, type: TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream', body: await readFile(file) };
  } catch {
    return { status: 404, type: 'text/plain; charset=utf-8', body: 'Not found' };
  }
}

function reply(response: ServerResponse, status: number, type: string | undefined, body: string | Buffer | undefined): void {
  try {
    if (response.headersSent || response.destroyed) return;
    response.writeHead(status, { ...(type ? { 'content-type': type } : {}), 'cache-control': 'no-store' });
    response.end(body);
  } catch {
    response.destroy();
  }
}
