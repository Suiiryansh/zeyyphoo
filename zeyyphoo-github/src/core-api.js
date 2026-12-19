'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { ConfigStore } = require('./backend/config');
const { AndroidEngine } = require('./backend/android-engine');
const { MediaService } = require('./backend/media');
const { KeymapperService } = require('./backend/keymapper');

function createCoreServices(customPaths) {
  const configStore = new ConfigStore(customPaths);
  const engine = new AndroidEngine(configStore);
  const media = new MediaService(configStore);
  const keymapper = new KeymapperService(configStore);

  function openExternalUrl(url) {
    const str = String(url || '').trim();
    if (!/^https?:\/\//i.test(str)) {
      return { ok: false, error: 'Only http(s) URLs can be opened externally.' };
    }
    try {
      const proc = spawn('xdg-open', [str], { detached: true, stdio: 'ignore' });
      proc.unref();
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  }

  function openFolder(folderKeyOrPath) {
    const map = {
      shared: configStore.paths.sharedDir,
      apks: configStore.paths.apkDir,
      screenshots: configStore.paths.screenshotsDir,
      vm: configStore.paths.vmDir,
      music: configStore.paths.musicDir,
      pictures: configStore.paths.picturesDir,
      downloads: configStore.paths.downloadsDir,
      videos: configStore.paths.videosDir,
      documents: configStore.paths.documentsDir,
    };
    const target = map[folderKeyOrPath] || media.resolveAllowedPath(folderKeyOrPath) || configStore.paths.sharedDir;
    fs.mkdirSync(target, { recursive: true });
    try {
      const proc = spawn('xdg-open', [target], { detached: true, stdio: 'ignore' });
      proc.unref();
      return { ok: true, path: target };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  }

  async function dispatch(action, payload = {}) {
    switch (action) {
      case 'bootstrap': {
        const [status, volume] = await Promise.all([engine.getFullStatus(), media.getSystemVolume()]);
        return {
          ok: true,
          config: configStore.getConfig(),
          store: configStore.getStore(),
          status,
          volume,
          paths: configStore.paths,
          music: media.scanMusic(),
          gallery: media.scanGallery(),
          apks: media.scanApks(),
          vmImages: await engine.listVmImages(),
          keymaps: keymapper.getAll(),
        };
      }
      case 'status':
        return { ok: true, status: await engine.getFullStatus() };
      case 'config:get':
        return { ok: true, config: configStore.getConfig() };
      case 'config:update':
        return { ok: true, config: configStore.updateConfig(payload) };
      case 'store:get':
        return { ok: true, store: configStore.getStore() };
      case 'store:update':
        return { ok: true, store: configStore.updateStore(payload) };
      case 'store:setKey':
        return { ok: true, store: configStore.replaceStoreKey(payload.key, payload.value) };

      // Music & Media
      case 'music:scan':
        return { ok: true, ...media.scanMusic() };
      case 'music:addFolder': {
        const config = configStore.addMusicFolder(payload.folderPath);
        return { ok: true, config, ...media.scanMusic() };
      }
      case 'gallery:scan':
        return { ok: true, items: media.scanGallery() };
      case 'apks:scan':
        return { ok: true, apks: media.scanApks() };
      case 'files:list':
        return media.listFiles(payload.root || 'shared', payload.subPath || '');
      case 'files:openFolder':
        return openFolder(payload.target || 'shared');
      case 'volume:get':
        return { ok: true, ...(await media.getSystemVolume()) };
      case 'volume:set':
        return media.setSystemVolume(payload.level, Boolean(payload.muteToggle));
      case 'media:control':
        return media.mediaControl(payload.command);

      // QEMU Android VM
      case 'vm:images':
        return { ok: true, ...(await engine.listVmImages()) };
      case 'vm:createDisk':
        return engine.createVmDisk(payload);
      case 'vm:start':
        return engine.startQemu(payload.vm || {});
      case 'vm:stop':
        return engine.stopQemu();
      case 'vm:pause':
        return engine.pauseQemu();
      case 'vm:previewCommand':
        return { ok: true, command: engine.buildQemuCommand(payload.vm || configStore.getConfig().vm) };

      // Waydroid
      case 'waydroid:status':
        return { ok: true, ...(await engine.waydroidStatus()) };
      case 'waydroid:action':
        return engine.waydroidAction(payload.command, payload);

      // ADB / scrcpy
      case 'adb:devices':
        return { ok: true, ...(await engine.adbDevices()) };
      case 'adb:connect':
        return engine.adbConnect(payload.target);
      case 'adb:action':
        return engine.adbAction(payload.command, payload);
      case 'scrcpy:launch':
        return engine.launchScrcpy(payload.serial || '');
      case 'apk:install':
        return engine.installApk(payload.apkPath, payload.engine);

      // Keymapper
      case 'keymaps:get':
        return { ok: true, ...keymapper.getAll() };
      case 'keymaps:save':
        return { ok: true, profile: keymapper.saveProfile(payload.profile), ...keymapper.getAll() };
      case 'keymaps:setActive':
        return { ok: true, ...keymapper.setActive(payload.id) };
      case 'keymaps:press': {
        const hit = keymapper.resolveKeyTap(payload.key, payload.profileId, engine.getSummaryState().qemu.resolution);
        if (!hit) return { ok: false, error: 'Unmapped key' };
        if (payload.sendToAdb) {
          const res = await engine.adbAction('tap', { x: hit.x, y: hit.y, serial: payload.serial });
          return { ok: res.ok, hit, adb: res };
        }
        return { ok: true, hit };
      }

      // Misc utilities
      case 'capture:desktop':
        return engine.desktopScreenshot();
      case 'capture:saveDataUrl': {
        const dataUrl = String(payload.dataUrl || '');
        const match = dataUrl.match(/^data:image\/png;base64,([A-Za-z0-9+/=]+)$/);
        if (!match) return { ok: false, error: 'Invalid PNG data URL.' };
        const buf = Buffer.from(match[1], 'base64');
        const name = `zeyyphoo-phone-${Date.now()}.png`;
        const outPath = path.join(configStore.paths.screenshotsDir, name);
        fs.writeFileSync(outPath, buf);
        engine.log('info', 'capture', `Saved phone screenshot: ${name}`);
        return { ok: true, name, path: outPath };
      }
      case 'clipboard:copy':
        return engine.copyClipboard(payload.text);
      case 'logs:get':
        return { ok: true, logs: engine.getLogs(payload.limit || 100) };
      case 'logs:clear':
        return { ok: true, logs: engine.clearLogs() };
      case 'external:open':
        return openExternalUrl(payload.url);

      // Export radio stream helper
      case 'radio:add': {
        const url = String(payload.url || '').trim();
        const title = String(payload.title || 'Custom Stream').trim().slice(0, 60);
        const artist = String(payload.artist || 'Web Radio').trim().slice(0, 60);
        if (!/^https?:\/\//i.test(url)) return { ok: false, error: 'Stream URL must start with http:// or https://' };
        const cfg = configStore.getConfig();
        const streams = [...(cfg.radioStreams || []), { id: `stream-${Date.now()}`, title, artist, url }];
        const next = configStore.updateConfig({ radioStreams: streams });
        return { ok: true, streams: next.radioStreams };
      }
      case 'radio:remove': {
        const cfg = configStore.getConfig();
        const streams = (cfg.radioStreams || []).filter((s) => s.id !== payload.id);
        const next = configStore.updateConfig({ radioStreams: streams });
        return { ok: true, streams: next.radioStreams };
      }

      // Setup script preview
      case 'setup:scriptPath': {
        const scriptPath = path.resolve(__dirname, '..', 'scripts', 'setup-android.sh');
        return { ok: true, scriptPath, exists: fs.existsSync(scriptPath) };
      }

      default:
        return { ok: false, error: `Unknown action: ${action}` };
    }
  }

  return {
    configStore,
    engine,
    media,
    keymapper,
    dispatch,
    openExternalUrl,
    openFolder,
  };
}

module.exports = { createCoreServices };
