'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { ConfigStore } = require('../src/backend/config');
const { detectSystem } = require('../src/backend/system');
const { AndroidEngine } = require('../src/backend/android-engine');
const { MediaService, parseTrackName, isPathInsideRoot } = require('../src/backend/media');
const { KeymapperService, normalizeKeyName } = require('../src/backend/keymapper');
const { createCoreServices } = require('../src/core-api');

function makeTempPaths() {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'zeyyphoo-test-'));
  const paths = {
    home: base,
    configDir: path.join(base, 'config'),
    dataDir: path.join(base, 'data'),
    sharedDir: path.join(base, 'data', 'shared'),
    apkDir: path.join(base, 'data', 'shared', 'apks'),
    screenshotsDir: path.join(base, 'data', 'shared', 'screenshots'),
    vmDir: path.join(base, 'data', 'vm'),
    logsDir: path.join(base, 'data', 'logs'),
    configFile: path.join(base, 'config', 'config.json'),
    storeFile: path.join(base, 'data', 'state.json'),
    musicDir: path.join(base, 'Music'),
    picturesDir: path.join(base, 'Pictures'),
    downloadsDir: path.join(base, 'Downloads'),
    videosDir: path.join(base, 'Videos'),
    documentsDir: path.join(base, 'Documents'),
  };
  for (const dir of [paths.musicDir, paths.picturesDir, paths.downloadsDir, paths.videosDir, paths.documentsDir]) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return { base, paths };
}

test('ConfigStore persists updates and clamps VM values', () => {
  const { base, paths } = makeTempPaths();
  try {
    const store = new ConfigStore(paths);
    assert.equal(store.getConfig().engine, 'virtual');
    const updated = store.updateConfig({
      deviceName: 'My Zeyyphoo',
      vm: { cpuCores: 99, ramMb: 128, diskGb: 500 },
    });
    assert.equal(updated.deviceName, 'My Zeyyphoo');
    assert.equal(updated.vm.cpuCores, 24);
    assert.equal(updated.vm.ramMb, 1024);
    assert.equal(updated.vm.diskGb, 128);

    const reloaded = new ConfigStore(paths);
    assert.equal(reloaded.getConfig().deviceName, 'My Zeyyphoo');
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test('detectSystem returns valid hardware and engine info', () => {
  const info = detectSystem();
  assert.ok(info.cpuThreads >= 1);
  assert.ok(info.totalMemGb > 0);
  assert.ok(info.engines.virtual.ready);
  assert.equal(typeof info.kvm.writable, 'boolean');
  assert.equal(typeof info.binder.ready, 'boolean');
});

test('AndroidEngine builds valid QEMU command line with VirtIO-GL & PipeWire', () => {
  const { base, paths } = makeTempPaths();
  try {
    const store = new ConfigStore(paths);
    const engine = new AndroidEngine(store);
    const fakeIso = path.join(paths.downloadsDir, 'blissos.iso');
    fs.writeFileSync(fakeIso, 'iso');

    const cmd = engine.buildQemuCommand(
      { cpuCores: 4, ramMb: 4096, gpuMode: 'virtio-gl', audioBackend: 'pipewire', adbPort: 5555, isoPath: fakeIso, useKvm: true, useUefi: true },
      { kvm: { writable: true }, ovmfPath: '/usr/share/edk2/x64/OVMF_CODE.4m.fd', tools: { qemu: '/usr/bin/qemu-system-x86_64' } }
    );
    assert.equal(cmd.binary, '/usr/bin/qemu-system-x86_64');
    assert.ok(cmd.args.includes('q35,accel=kvm'));
    assert.ok(cmd.args.includes('virtio-vga-gl'));
    assert.ok(cmd.args.includes('pipewire,id=snd0'));
    assert.ok(cmd.args.some((a) => a.includes('hostfwd=tcp:127.0.0.1:5555-:5555')));
    assert.ok(cmd.args.includes(fakeIso));
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test('MediaService parses track names, scans folders, and blocks traversal', () => {
  const { base, paths } = makeTempPaths();
  try {
    const store = new ConfigStore(paths);
    const media = new MediaService(store);

    assert.deepEqual(parseTrackName('Daft Punk - One More Time.mp3'), { artist: 'Daft Punk', title: 'One More Time' });
    assert.deepEqual(parseTrackName('study_beats_01.flac'), { artist: 'Local Library', title: 'study beats 01' });

    const song = path.join(paths.musicDir, 'Artist - Test Song.mp3');
    fs.writeFileSync(song, 'fake-mp3-bytes');
    const scan = media.scanMusic();
    assert.equal(scan.tracks.length, 1);
    assert.equal(scan.tracks[0].title, 'Test Song');
    assert.equal(scan.tracks[0].artist, 'Artist');

    assert.ok(media.resolveAllowedPath(song));
    assert.equal(media.resolveAllowedPath('/etc/passwd'), null);
    assert.equal(isPathInsideRoot('/etc/passwd', paths.musicDir), false);

    const traversal = media.listFiles('shared', '../../../etc');
    assert.equal(traversal.ok, false);
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test('KeymapperService saves profiles and translates keys to screen coords', () => {
  const { base, paths } = makeTempPaths();
  try {
    const store = new ConfigStore(paths);
    const km = new KeymapperService(store);

    assert.equal(normalizeKeyName(' '), 'Space');
    assert.equal(normalizeKeyName('w'), 'W');

    km.saveProfile({
      id: 'test_game',
      name: 'Test Game',
      game: 'Arcade',
      bindings: [{ id: 'jump', key: ' ', label: 'Jump', x: 0.5, y: 0.8 }],
    });
    km.setActive('test_game');
    const hit = km.resolveKeyTap(' ', 'test_game', { width: 1000, height: 2000 });
    assert.equal(hit.x, 500);
    assert.equal(hit.y, 1600);
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test('CoreServices bootstrap & APK vault queueing work end-to-end', async () => {
  const { base, paths } = makeTempPaths();
  try {
    const services = createCoreServices(paths);
    const boot = await services.dispatch('bootstrap');
    assert.equal(boot.ok, true);
    assert.equal(boot.config.engine, 'virtual');
    assert.ok(boot.status.system.cpuThreads >= 1);

    const fakeApk = path.join(paths.downloadsDir, 'demo-game.apk');
    fs.writeFileSync(fakeApk, 'PK-fake-apk');
    const installRes = await services.dispatch('apk:install', { apkPath: fakeApk });
    assert.equal(installRes.ok, true);
    assert.ok(fs.existsSync(path.join(paths.apkDir, 'demo-game.apk')));

    const badUrl = await services.dispatch('external:open', { url: 'javascript:alert(1)' });
    assert.equal(badUrl.ok, false);
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});
