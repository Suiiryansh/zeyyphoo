'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const { createCoreServices } = require('../src/core-api');
const { createHttpServer } = require('../src/web-server');

const ROOT = path.resolve(__dirname, '..');

test('All JS files pass node --check syntax verification', () => {
  const files = [
    'src/main.js',
    'src/preload.js',
    'src/core-api.js',
    'src/web-server.js',
    'src/backend/config.js',
    'src/backend/system.js',
    'src/backend/android-engine.js',
    'src/backend/media.js',
    'src/backend/keymapper.js',
    'src/backend/doctor.js',
    'public/js/api.js',
    'public/js/state.js',
    'public/js/sound.js',
    'public/js/music.js',
    'public/js/games.js',
    'public/js/keymapper-ui.js',
    'public/js/apps.js',
    'public/js/phone-os.js',
    'public/js/app.js',
  ];
  for (const rel of files) {
    execFileSync(process.execPath, ['--check', path.join(ROOT, rel)]);
  }
});

test('Web server serves index.html, health, RPC dispatch, and range-seekable audio', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'zeyyphoo-web-'));
  const paths = {
    home: tmp,
    configDir: path.join(tmp, 'config'),
    dataDir: path.join(tmp, 'data'),
    sharedDir: path.join(tmp, 'data', 'shared'),
    apkDir: path.join(tmp, 'data', 'shared', 'apks'),
    screenshotsDir: path.join(tmp, 'data', 'shared', 'screenshots'),
    vmDir: path.join(tmp, 'data', 'vm'),
    logsDir: path.join(tmp, 'data', 'logs'),
    configFile: path.join(tmp, 'config', 'config.json'),
    storeFile: path.join(tmp, 'data', 'state.json'),
    musicDir: path.join(tmp, 'Music'),
    picturesDir: path.join(tmp, 'Pictures'),
    downloadsDir: path.join(tmp, 'Downloads'),
    videosDir: path.join(tmp, 'Videos'),
    documentsDir: path.join(tmp, 'Documents'),
  };
  fs.mkdirSync(paths.musicDir, { recursive: true });
  const audioFile = path.join(paths.musicDir, 'clip.mp3');
  fs.writeFileSync(audioFile, '0123456789ABCDEF');

  const services = createCoreServices(paths);
  const server = createHttpServer(services, { mediaOnly: false, requireToken: false });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const htmlRes = await fetch(`${baseUrl}/`);
    assert.equal(htmlRes.status, 200);
    const html = await htmlRes.text();
    assert.match(html, /zeyyphoo/i);
    assert.match(html, /dynamicIsland/);

    const health = await fetch(`${baseUrl}/api/health`).then((r) => r.json());
    assert.equal(health.ok, true);
    assert.equal(health.app, 'zeyyphoo');

    const rpc = await fetch(`${baseUrl}/api/dispatch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'music:scan' }),
    }).then((r) => r.json());
    assert.equal(rpc.ok, true);
    assert.equal(rpc.tracks.length, 1);

    // Verify 206 Partial Content seeking
    const rangeRes = await new Promise((resolve, reject) => {
      const req = http.get(
        `${baseUrl}/media?path=${encodeURIComponent(audioFile)}`,
        { headers: { Range: 'bytes=2-5' } },
        (res) => {
          let data = '';
          res.on('data', (c) => (data += c));
          res.on('end', () => resolve({ status: res.statusCode, data, contentRange: res.headers['content-range'] }));
        }
      );
      req.on('error', reject);
    });
    assert.equal(rangeRes.status, 206);
    assert.equal(rangeRes.data, '2345');
    assert.equal(rangeRes.contentRange, 'bytes 2-5/16');

    // Verify blocked path outside media roots
    const blocked = await fetch(`${baseUrl}/media?path=${encodeURIComponent('/etc/hosts')}`);
    assert.equal(blocked.status, 404);
  } finally {
    server.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('Public HTML references only existing local assets', () => {
  const html = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  const refs = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(refs.length > 5);
  for (const ref of refs) {
    if (/^(https?:|data:)/.test(ref)) continue;
    const target = path.join(ROOT, 'public', ref);
    assert.ok(fs.existsSync(target), `Missing asset referenced by index.html: ${ref}`);
  }
});
