// 本機驗收伺服器：dist 靜態檔（gzip）＋同一套 Hono API＋記憶體 SQLite。僅供測試。
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { gzipSync } from 'node:zlib';
import app from '../workers/app';
import { makeDb } from '../workers/__tests__/sqliteD1';

const env = { DB: makeDb().d1, AUTH_JWT_SECRET: 'local-test-secret-only-0123456789' } as any;
const types: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png',
};

createServer(async (req, res) => {
  const url = new URL(req.url!, 'http://127.0.0.1:8787');
  if (url.pathname.startsWith('/api/')) {
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(c);
    const r = await app.fetch(
      new Request(url, {
        method: req.method,
        headers: req.headers as Record<string, string>,
        body: chunks.length ? Buffer.concat(chunks) : undefined,
      }),
      env
    );
    res.writeHead(r.status, Object.fromEntries(r.headers));
    res.end(Buffer.from(await r.arrayBuffer()));
    return;
  }
  let path = normalize(url.pathname);
  if (!extname(path)) path = '/index.html';
  try {
    const body = gzipSync(await readFile(join('dist', path)));
    res.writeHead(200, { 'Content-Type': types[extname(path)] ?? 'application/octet-stream', 'Content-Encoding': 'gzip' });
    res.end(body);
  } catch {
    res.writeHead(404).end();
  }
}).listen(8787, '127.0.0.1');
