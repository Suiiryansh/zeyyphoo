'use strict';

const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { URL } = require('node:url');
const { createCoreServices } = require('./core-api');

const PUBLIC_DIR = path.resolve(__dirname, '..', 'public');

const STATIC_MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.json': 'application/json; charset=utf-8',
  '.ico': 'image/x-icon',
};

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > 12 * 1024 * 1024) {
        reject(new Error('Request payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function createHttpServer(services, options = {}) {
  const mediaOnly = Boolean(options.mediaOnly);

  return http.createServer(async (req, res) => {
    const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
    const pathname = reqUrl.pathname;

    // Loopback media streaming with byte-range seeking
    if (pathname === '/media') {
      const token = reqUrl.searchParams.get('token');
      if (options.requireToken && token !== services.media.mediaToken) {
        res.writeHead(403, { 'Content-Type': 'text/plain' });
        res.end('Forbidden');
        return;
      }
      const filePath = reqUrl.searchParams.get('path') || '';
      services.media.streamMedia(req, res, filePath);
      return;
    }

    if (mediaOnly) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }

    // Health endpoint
    if (pathname === '/api/health' && req.method === 'GET') {
      sendJson(res, 200, { ok: true, app: 'zeyyphoo', ts: Date.now() });
      return;
    }

    // Unified RPC endpoint for --web mode
    if (pathname === '/api/dispatch' && req.method === 'POST') {
      try {
        const body = await readJsonBody(req);
        const result = await services.dispatch(body.action, body.payload || {});
        sendJson(res, 200, result);
      } catch (err) {
        sendJson(res, 400, { ok: false, error: err.message });
      }
      return;
    }

    // Static assets
    let safeRel = pathname === '/' ? 'index.html' : decodeURIComponent(pathname).replace(/^\/+/, '');
    const fullPath = path.resolve(PUBLIC_DIR, safeRel);
    if (!fullPath.startsWith(PUBLIC_DIR)) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }
    if (fs.existsSync(fullPath) && fs.statSync(fullPath).isFile()) {
      const ext = path.extname(fullPath).toLowerCase();
      res.writeHead(200, {
        'Content-Type': STATIC_MIME[ext] || 'application/octet-stream',
        'Cache-Control': 'no-cache',
      });
      fs.createReadStream(fullPath).pipe(res);
      return;
    }

    // Fallback to index.html for SPA paths
    const indexHtml = path.join(PUBLIC_DIR, 'index.html');
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    fs.createReadStream(indexHtml).pipe(res);
  });
}

function startWebServer(port = Number(process.env.PORT) || 43288, host = process.env.HOST || '127.0.0.1') {
  const services = createCoreServices();
  const server = createHttpServer(services, { mediaOnly: false, requireToken: false });
  return new Promise((resolve, reject) => {
    server.on('error', reject);
    server.listen(port, host, () => {
      const addr = server.address();
      const url = `http://${host}:${addr.port}`;
      resolve({ server, services, url, port: addr.port });
    });
  });
}

if (require.main === module) {
  startWebServer()
    .then(({ url }) => {
      console.log(`Zeyyphoo web studio listening at ${url}`);
    })
    .catch((err) => {
      console.error('Failed to start Zeyyphoo web server:', err);
      process.exit(1);
    });
}

module.exports = { createHttpServer, startWebServer };
