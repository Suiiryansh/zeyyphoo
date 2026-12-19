'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { whichBin } = require('./system');

const AUDIO_EXTS = new Set(['.mp3', '.flac', '.ogg', '.oga', '.wav', '.m4a', '.aac', '.opus', '.webm']);
const IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp', '.svg']);
const VIDEO_EXTS = new Set(['.mp4', '.mkv', '.webm', '.mov', '.avi']);
const APK_EXTS = new Set(['.apk', '.xapk']);

const MIME_MAP = {
  '.mp3': 'audio/mpeg',
  '.flac': 'audio/flac',
  '.ogg': 'audio/ogg',
  '.oga': 'audio/ogg',
  '.wav': 'audio/wav',
  '.m4a': 'audio/mp4',
  '.aac': 'audio/aac',
  '.opus': 'audio/opus',
  '.webm': 'audio/webm',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.bmp': 'image/bmp',
  '.svg': 'image/svg+xml',
  '.mp4': 'video/mp4',
  '.mkv': 'video/x-matroska',
  '.mov': 'video/quicktime',
  '.txt': 'text/plain; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
};

function trackIdForPath(filePath) {
  return crypto.createHash('sha1').update(filePath).digest('hex').slice(0, 16);
}

function parseTrackName(fileName) {
  const base = fileName.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').trim();
  const sep = base.indexOf(' - ');
  if (sep > 0 && sep < base.length - 3) {
    return {
      artist: base.slice(0, sep).trim(),
      title: base.slice(sep + 3).trim(),
    };
  }
  return { artist: 'Local Library', title: base || fileName };
}

function isPathInsideRoot(target, root) {
  const rel = path.relative(root, target);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

function walkFiles(dir, exts, maxDepth = 4, maxFiles = 300, out = [], depth = 0) {
  if (depth > maxDepth || out.length >= maxFiles || !fs.existsSync(dir)) return out;
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    if (out.length >= maxFiles) break;
    if (entry.name.startsWith('.')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkFiles(full, exts, maxDepth, maxFiles, out, depth + 1);
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name).toLowerCase();
      if (!exts || exts.has(ext)) {
        out.push(full);
      }
    }
  }
  return out;
}

class MediaService {
  constructor(configStore) {
    this.configStore = configStore;
    this.mediaToken = crypto.randomBytes(16).toString('hex');
  }

  resolveAllowedPath(inputPath) {
    if (!inputPath || typeof inputPath !== 'string') return null;
    let resolved;
    try {
      resolved = fs.realpathSync(path.resolve(inputPath));
    } catch {
      resolved = path.resolve(inputPath);
    }
    const roots = this.configStore.getAllowedMediaRoots().map((r) => {
      try {
        return fs.realpathSync(r);
      } catch {
        return path.resolve(r);
      }
    });
    return roots.some((root) => isPathInsideRoot(resolved, root)) ? resolved : null;
  }

  scanMusic() {
    const folders = [
      this.configStore.paths.musicDir,
      this.configStore.paths.downloadsDir,
      this.configStore.paths.sharedDir,
      ...(this.configStore.getConfig().musicFolders || []),
    ];
    const uniqueDirs = [...new Set(folders.map((d) => path.resolve(d)))];
    const seen = new Set();
    const tracks = [];

    for (const dir of uniqueDirs) {
      for (const filePath of walkFiles(dir, AUDIO_EXTS, 4, 250)) {
        if (seen.has(filePath)) continue;
        seen.add(filePath);
        const stat = fs.statSync(filePath);
        const fileName = path.basename(filePath);
        const parsed = parseTrackName(fileName);
        tracks.push({
          id: trackIdForPath(filePath),
          title: parsed.title,
          artist: parsed.artist,
          fileName,
          path: filePath,
          ext: path.extname(fileName).toLowerCase().slice(1),
          sizeBytes: stat.size,
          modifiedAt: stat.mtime.toISOString(),
          folder: path.dirname(filePath),
          source: 'local',
        });
      }
    }

    tracks.sort((a, b) => a.title.localeCompare(b.title));
    return {
      tracks,
      folders: uniqueDirs,
      streams: this.configStore.getConfig().radioStreams || [],
    };
  }

  scanGallery() {
    const dirs = [this.configStore.paths.screenshotsDir, this.configStore.paths.picturesDir, this.configStore.paths.sharedDir];
    const seen = new Set();
    const items = [];
    for (const dir of [...new Set(dirs.map((d) => path.resolve(d)))]) {
      for (const filePath of walkFiles(dir, IMAGE_EXTS, 3, 120)) {
        if (seen.has(filePath)) continue;
        seen.add(filePath);
        let stat;
        try {
          stat = fs.statSync(filePath);
        } catch {
          continue;
        }
        items.push({
          id: trackIdForPath(filePath),
          name: path.basename(filePath),
          path: filePath,
          sizeBytes: stat.size,
          modifiedAt: stat.mtime.toISOString(),
          isScreenshot: filePath.startsWith(this.configStore.paths.screenshotsDir),
        });
      }
    }
    items.sort((a, b) => b.modifiedAt.localeCompare(a.modifiedAt));
    return items;
  }

  scanApks() {
    const dirs = [this.configStore.paths.apkDir, this.configStore.paths.downloadsDir, this.configStore.paths.sharedDir];
    const seen = new Set();
    const apks = [];
    for (const dir of [...new Set(dirs.map((d) => path.resolve(d)))]) {
      for (const filePath of walkFiles(dir, APK_EXTS, 2, 100)) {
        if (seen.has(filePath)) continue;
        seen.add(filePath);
        let stat;
        try {
          stat = fs.statSync(filePath);
        } catch {
          continue;
        }
        apks.push({
          name: path.basename(filePath),
          path: filePath,
          sizeMb: +(stat.size / (1024 * 1024)).toFixed(1),
          modifiedAt: stat.mtime.toISOString(),
        });
      }
    }
    return apks;
  }

  listFiles(folderKey = 'shared', subPath = '') {
    const map = {
      shared: this.configStore.paths.sharedDir,
      apks: this.configStore.paths.apkDir,
      screenshots: this.configStore.paths.screenshotsDir,
      music: this.configStore.paths.musicDir,
      pictures: this.configStore.paths.picturesDir,
      downloads: this.configStore.paths.downloadsDir,
      videos: this.configStore.paths.videosDir,
      documents: this.configStore.paths.documentsDir,
    };
    const root = map[folderKey] || this.configStore.paths.sharedDir;
    fs.mkdirSync(root, { recursive: true });
    const target = path.resolve(root, String(subPath || '').replace(/^\/+/, ''));
    if (!isPathInsideRoot(target, path.resolve(root))) {
      return { ok: false, error: 'Access outside allowed folder is blocked.', entries: [] };
    }
    if (!fs.existsSync(target)) {
      return { ok: true, root: folderKey, rootPath: root, current: subPath, entries: [] };
    }
    const entries = [];
    for (const entry of fs.readdirSync(target, { withFileTypes: true })) {
      if (entry.name.startsWith('.')) continue;
      const full = path.join(target, entry.name);
      let stat;
      try {
        stat = fs.statSync(full);
      } catch {
        continue;
      }
      const ext = path.extname(entry.name).toLowerCase();
      let kind = 'file';
      if (entry.isDirectory()) kind = 'dir';
      else if (AUDIO_EXTS.has(ext)) kind = 'audio';
      else if (IMAGE_EXTS.has(ext)) kind = 'image';
      else if (VIDEO_EXTS.has(ext)) kind = 'video';
      else if (APK_EXTS.has(ext)) kind = 'apk';

      entries.push({
        name: entry.name,
        path: full,
        kind,
        ext: ext.slice(1),
        sizeBytes: stat.size,
        modifiedAt: stat.mtime.toISOString(),
      });
    }
    entries.sort((a, b) => {
      if (a.kind === 'dir' && b.kind !== 'dir') return -1;
      if (a.kind !== 'dir' && b.kind === 'dir') return 1;
      return a.name.localeCompare(b.name);
    });
    return {
      ok: true,
      root: folderKey,
      rootPath: root,
      current: path.relative(root, target),
      entries,
    };
  }

  streamMedia(req, res, filePathParam) {
    const resolved = this.resolveAllowedPath(filePathParam);
    if (!resolved || !fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('Not found');
      return;
    }

    const stat = fs.statSync(resolved);
    const ext = path.extname(resolved).toLowerCase();
    const contentType = MIME_MAP[ext] || 'application/octet-stream';
    const total = stat.size;
    const range = req.headers.range;

    if (range) {
      const m = range.match(/bytes=(\d*)-(\d*)/);
      if (!m) {
        res.writeHead(416, { 'Content-Range': `bytes */${total}` });
        res.end();
        return;
      }
      const start = m[1] ? Number(m[1]) : 0;
      const end = m[2] ? Math.min(total - 1, Number(m[2])) : total - 1;
      if (start >= total || start > end) {
        res.writeHead(416, { 'Content-Range': `bytes */${total}` });
        res.end();
        return;
      }
      res.writeHead(206, {
        'Content-Range': `bytes ${start}-${end}/${total}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': end - start + 1,
        'Content-Type': contentType,
        'Cache-Control': 'no-cache',
      });
      fs.createReadStream(resolved, { start, end }).pipe(res);
      return;
    }

    res.writeHead(200, {
      'Content-Length': total,
      'Accept-Ranges': 'bytes',
      'Content-Type': contentType,
      'Cache-Control': 'no-cache',
    });
    fs.createReadStream(resolved).pipe(res);
  }

  getSystemVolume() {
    return new Promise((resolve) => {
      const wpctl = whichBin('wpctl');
      if (wpctl) {
        execFile(wpctl, ['get-volume', '@DEFAULT_AUDIO_SINK@'], { timeout: 2500 }, (err, stdout) => {
          if (err) return resolve({ available: false, volume: 0.7, muted: false });
          const text = String(stdout || '');
          const m = text.match(/([0-9.]+)/);
          resolve({
            available: true,
            backend: 'pipewire',
            volume: m ? Math.min(1.5, Math.max(0, Number(m[1]))) : 0.7,
            muted: /MUTED/i.test(text),
          });
        });
        return;
      }
      resolve({ available: false, volume: 0.7, muted: false });
    });
  }

  setSystemVolume(level, muteToggle = false) {
    return new Promise((resolve) => {
      const wpctl = whichBin('wpctl');
      if (!wpctl) return resolve({ ok: false, error: 'wpctl not available' });
      const args = muteToggle
        ? ['set-mute', '@DEFAULT_AUDIO_SINK@', 'toggle']
        : ['set-volume', '@DEFAULT_AUDIO_SINK@', String(Math.max(0, Math.min(1.5, Number(level) || 0)).toFixed(2))];
      execFile(wpctl, args, { timeout: 2500 }, (err) => {
        if (err) return resolve({ ok: false, error: err.message });
        this.getSystemVolume().then((state) => resolve({ ok: true, ...state }));
      });
    });
  }

  mediaControl(action) {
    return new Promise((resolve) => {
      const playerctl = whichBin('playerctl');
      const allowed = new Set(['play-pause', 'next', 'previous', 'stop']);
      if (!playerctl || !allowed.has(action)) {
        return resolve({ ok: false, error: 'playerctl unavailable or invalid action' });
      }
      execFile(playerctl, [action], { timeout: 2500 }, (err, stdout) => {
        resolve({ ok: !err, output: String(stdout || '').trim() });
      });
    });
  }
}

module.exports = {
  MediaService,
  AUDIO_EXTS,
  IMAGE_EXTS,
  VIDEO_EXTS,
  APK_EXTS,
  parseTrackName,
  isPathInsideRoot,
};
