import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { createFileService } from './files.js';
import { createStore } from './store.js';
import { createSystemSampler, friendlyCpuName } from './system.js';
import { HttpError } from './errors.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DESKTOP_DIR = path.resolve(HERE, '..', 'desktop');
const VERSION = '1.0.0';
const MAX_BODY = 1_000_000;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.ttf': 'font/ttf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8'
};

const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self'",
  'frame-src https: http:',
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'"
].join('; ');

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  });
  res.end(body);
}

async function readJsonBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) throw new HttpError(413, 'Request body is too large.');
    chunks.push(chunk);
  }
  if (size === 0) return {};
  try {
    const value = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('not an object');
    return value;
  } catch {
    throw new HttpError(400, 'Request body must be a JSON object.');
  }
}

function normalizeFsError(error) {
  if (error instanceof HttpError) return error;
  const code = error?.code;
  if (code === 'ENOENT') return new HttpError(404, 'That item no longer exists.');
  if (code === 'EEXIST') return new HttpError(409, 'An item with that name already exists.');
  if (code === 'EACCES' || code === 'EPERM') return new HttpError(403, 'Thread OS does not have permission to change that item.');
  if (code === 'ENOTEMPTY') return new HttpError(409, 'That folder is not empty.');
  if (code === 'ENOSPC') return new HttpError(507, 'There is no free space left for this change.');
  return null;
}

function serveStatic(req, res, pathname) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    sendJson(res, 405, { error: 'Method not allowed.' });
    return;
  }
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    sendJson(res, 400, { error: 'Invalid URL.' });
    return;
  }
  if (decoded.includes('\u0000')) {
    sendJson(res, 400, { error: 'Invalid URL.' });
    return;
  }
  const relative = decoded === '/' ? 'index.html' : decoded.replace(/^\/+/, '');
  const target = path.resolve(DESKTOP_DIR, relative);
  const base = DESKTOP_DIR.endsWith(path.sep) ? DESKTOP_DIR : DESKTOP_DIR + path.sep;
  if (target !== DESKTOP_DIR && !target.startsWith(base)) {
    sendJson(res, 403, { error: 'Not found.' });
    return;
  }
  let stat;
  try {
    stat = fs.statSync(target);
  } catch {
    stat = null;
  }
  if (!stat || !stat.isFile()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end('Not found');
    return;
  }
  const ext = path.extname(target).toLowerCase();
  const isAsset = target.includes(`${path.sep}assets${path.sep}`);
  const headers = {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Content-Length': stat.size,
    'Cache-Control': isAsset ? 'public, max-age=3600' : 'no-cache',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer'
  };
  if (ext === '.html') headers['Content-Security-Policy'] = CSP;
  res.writeHead(200, headers);
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  fs.createReadStream(target).on('error', () => res.destroy()).pipe(res);
}

export function buildDataPaths(env = process.env) {
  const dataDir = path.resolve(env.THREADOS_DATA_DIR || path.join(os.homedir(), '.local', 'share', 'threados'));
  const filesDir = path.resolve(env.THREADOS_FILES_DIR || path.join(os.homedir(), 'ThreadOS'));
  return { dataDir, filesDir };
}

export function createThreadServer(options = {}) {
  const paths = options.dataDir && options.filesDir
    ? { dataDir: path.resolve(options.dataDir), filesDir: path.resolve(options.filesDir) }
    : buildDataPaths();
  const files = createFileService({ filesDir: paths.filesDir });
  const store = createStore({ dataDir: paths.dataDir, files });
  const sampler = createSystemSampler({ version: VERSION });

  async function handleApi(req, res, url) {
    const method = req.method || 'GET';
    const pathname = url.pathname;

    if (method === 'GET' && pathname === '/api/health') {
      return sendJson(res, 200, { ok: true, name: 'Thread OS', version: VERSION, uptime: process.uptime() });
    }

    if (method === 'GET' && pathname === '/api/system') {
      const sample = sampler.sample();
      sample.cpu.model = friendlyCpuName(sample.cpu.model);
      sample.storage = { dataDir: paths.dataDir, filesDir: paths.filesDir };
      return sendJson(res, 200, sample);
    }

    if (pathname === '/api/preferences') {
      if (method === 'GET') return sendJson(res, 200, store.getPreferences());
      if (method === 'PATCH') return sendJson(res, 200, store.savePreferences(await readJsonBody(req)));
      throw new HttpError(405, 'Method not allowed.');
    }

    if (pathname === '/api/notes') {
      if (method === 'GET') return sendJson(res, 200, store.listNotes());
      if (method === 'POST') return sendJson(res, 201, store.createNote(await readJsonBody(req)));
      throw new HttpError(405, 'Method not allowed.');
    }
    const noteMatch = pathname.match(/^\/api\/notes\/([^/]+)$/);
    if (noteMatch) {
      const id = decodeURIComponent(noteMatch[1]);
      if (method === 'PUT') return sendJson(res, 200, store.updateNote(id, await readJsonBody(req)));
      if (method === 'DELETE') return sendJson(res, 200, store.deleteNote(id));
      throw new HttpError(405, 'Method not allowed.');
    }

    if (pathname === '/api/files') {
      if (method === 'GET') return sendJson(res, 200, files.list(url.searchParams.get('path') || ''));
      if (method === 'DELETE') {
        const rel = url.searchParams.get('path') || '';
        const result = files.remove(rel);
        store.recordActivity('file', `Deleted “${rel.split('/').pop()}”`);
        return sendJson(res, 200, result);
      }
      throw new HttpError(405, 'Method not allowed.');
    }
    if (pathname === '/api/files/content') {
      if (method === 'GET') return sendJson(res, 200, files.read(url.searchParams.get('path') || ''));
      if (method === 'PUT') {
        const body = await readJsonBody(req);
        const result = files.write(body.path, body.content);
        store.recordActivity('file', `Saved “${path.basename(result.path)}”`);
        return sendJson(res, 200, result);
      }
      throw new HttpError(405, 'Method not allowed.');
    }
    if (method === 'POST' && pathname === '/api/files/folder') {
      const body = await readJsonBody(req);
      const result = files.mkdir(body.path || '', body.name);
      store.recordActivity('file', `Created folder “${result.name}”`);
      return sendJson(res, 201, result);
    }
    if (method === 'POST' && pathname === '/api/files/file') {
      const body = await readJsonBody(req);
      const result = files.createFile(body.path || '', body.name, body.content ?? '');
      store.recordActivity('file', `Created file “${result.name}”`);
      return sendJson(res, 201, result);
    }
    if (method === 'POST' && pathname === '/api/files/rename') {
      const body = await readJsonBody(req);
      const result = files.rename(body.path, body.name);
      store.recordActivity('file', `Renamed item to “${result.name}”`);
      return sendJson(res, 200, result);
    }

    if (pathname === '/api/workspace') {
      if (method === 'GET') return sendJson(res, 200, store.workspace());
      throw new HttpError(405, 'Method not allowed.');
    }
    if (pathname === '/api/projects') {
      if (method === 'POST') return sendJson(res, 201, store.createProject(await readJsonBody(req)));
      throw new HttpError(405, 'Method not allowed.');
    }
    const projectMatch = pathname.match(/^\/api\/projects\/([^/]+)$/);
    if (projectMatch && method === 'DELETE') {
      return sendJson(res, 200, store.deleteProject(decodeURIComponent(projectMatch[1])));
    }
    if (pathname === '/api/recent') {
      if (method === 'POST') return sendJson(res, 201, store.addRecent(await readJsonBody(req)));
      if (method === 'DELETE') return sendJson(res, 200, store.clearRecent());
      throw new HttpError(405, 'Method not allowed.');
    }
    if (pathname === '/api/activity') {
      if (method === 'DELETE') return sendJson(res, 200, store.clearActivity());
      throw new HttpError(405, 'Method not allowed.');
    }
    if (pathname === '/api/search') {
      if (method === 'GET') return sendJson(res, 200, store.searchAll(url.searchParams.get('q') || ''));
      throw new HttpError(405, 'Method not allowed.');
    }
    if (pathname === '/api/focus') {
      if (method === 'GET') return sendJson(res, 200, store.focusState());
      if (method === 'POST') return sendJson(res, 201, store.addFocus(await readJsonBody(req)));
      if (method === 'DELETE') return sendJson(res, 200, store.clearFocus());
      throw new HttpError(405, 'Method not allowed.');
    }

    throw new HttpError(404, 'API route not found.');
  }

  const server = http.createServer(async (req, res) => {
    let url;
    try {
      url = new URL(req.url || '/', 'http://threados.local');
    } catch {
      sendJson(res, 400, { error: 'Invalid URL.' });
      return;
    }
    if (!url.pathname.startsWith('/api/')) {
      serveStatic(req, res, url.pathname);
      return;
    }
    try {
      await handleApi(req, res, url);
    } catch (error) {
      const normalized = normalizeFsError(error);
      if (normalized) {
        if (normalized.status >= 500) console.error('[threados] API error:', error);
        sendJson(res, normalized.status, { error: normalized.message });
      } else {
        console.error('[threados] Unexpected API error:', error);
        sendJson(res, 500, { error: 'Thread OS could not finish that request. The details were written to the service log.' });
      }
    }
  });

  return {
    server, store, files, sampler, paths,
    async listen({ port = 3000, host = '0.0.0.0' } = {}) {
      await new Promise((resolve, reject) => {
        const onError = (error) => { server.off('listening', onListening); reject(error); };
        const onListening = () => { server.off('error', onError); resolve(); };
        server.once('error', onError);
        server.once('listening', onListening);
        server.listen(port, host);
      });
      return server.address().port;
    },
    async close() {
      if (typeof server.closeAllConnections === 'function') server.closeAllConnections();
      await new Promise((resolve) => server.close(() => resolve()));
    }
  };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const app = createThreadServer();
  const port = Number(process.env.PORT || 3000);
  const host = process.env.HOST || '0.0.0.0';
  app.listen({ port, host }).then((actualPort) => {
    console.log(`Thread OS is running at http://localhost:${actualPort}`);
    console.log(`Data folder: ${app.paths.dataDir}`);
    console.log(`Files folder: ${app.paths.filesDir}`);
  }).catch((error) => {
    console.error(`Thread OS could not start: ${error.message}`);
    process.exit(1);
  });
  const stop = async () => { try { await app.close(); } catch { /* already closed */ } process.exit(0); };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}
