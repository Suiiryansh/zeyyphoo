'use strict';

const path = require('node:path');
const { app, BrowserWindow, dialog, ipcMain, shell } = require('electron');
const { createCoreServices } = require('./core-api');
const { createHttpServer } = require('./web-server');

// Hardware acceleration & smooth Wayland support on Arch/Hyprland
app.commandLine.appendSwitch('enable-webgl');
app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

let mainWindow = null;
let mediaServer = null;
let mediaBaseUrl = '';
let services = null;

async function startMediaServer() {
  mediaServer = createHttpServer(services, { mediaOnly: true, requireToken: true });
  await new Promise((resolve) => mediaServer.listen(0, '127.0.0.1', resolve));
  const addr = mediaServer.address();
  mediaBaseUrl = `http://127.0.0.1:${addr.port}`;
}

function createWindow() {
  const iconPath = path.resolve(__dirname, '..', 'public', 'icon.svg');
  mainWindow = new BrowserWindow({
    width: 1480,
    height: 900,
    minWidth: 980,
    minHeight: 700,
    backgroundColor: '#060811',
    title: 'Zeyyphoo',
    icon: iconPath,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
    },
  });

  mainWindow.loadFile(path.resolve(__dirname, '..', 'public', 'index.html'));

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) {
      shell.openExternal(url).catch(() => {});
    }
    return { action: 'deny' };
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function registerIpc() {
  ipcMain.handle('zeyyphoo:dispatch', async (_evt, action, payload) => {
    try {
      return await services.dispatch(action, payload || {});
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle('zeyyphoo:mediaInfo', () => ({
    baseUrl: mediaBaseUrl,
    token: services.media.mediaToken,
  }));

  ipcMain.handle('zeyyphoo:pickFile', async (_evt, options = {}) => {
    if (!mainWindow) return { canceled: true, paths: [] };
    const mode = options.mode || 'file';
    const props = mode === 'directory' ? ['openDirectory'] : options.multiple ? ['openFile', 'multiSelections'] : ['openFile'];
    const filters = [];
    if (options.kind === 'apk') filters.push({ name: 'Android APK', extensions: ['apk', 'xapk'] });
    else if (options.kind === 'iso') filters.push({ name: 'Android ISO / Image', extensions: ['iso', 'img'] });
    else if (options.kind === 'disk') filters.push({ name: 'QEMU Disk Image', extensions: ['qcow2', 'img'] });
    else if (options.kind === 'audio') {
      filters.push({ name: 'Audio Files', extensions: ['mp3', 'flac', 'ogg', 'wav', 'm4a', 'aac', 'opus', 'webm'] });
    } else if (options.kind === 'image') {
      filters.push({ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif'] });
    }

    const res = await dialog.showOpenDialog(mainWindow, {
      title: options.title || 'Select file for Zeyyphoo',
      properties: props,
      filters: mode === 'directory' ? undefined : filters.length ? filters : undefined,
      defaultPath: options.defaultPath || services.configStore.paths.home,
    });
    return { canceled: res.canceled, paths: res.filePaths || [] };
  });

  ipcMain.handle('zeyyphoo:windowAction', (_evt, action) => {
    if (!mainWindow) return { ok: false };
    if (action === 'toggleFullscreen') {
      mainWindow.setFullScreen(!mainWindow.isFullScreen());
    } else if (action === 'alwaysOnTop') {
      const next = !mainWindow.isAlwaysOnTop();
      mainWindow.setAlwaysOnTop(next);
      return { ok: true, alwaysOnTop: next };
    } else if (action === 'minimize') {
      mainWindow.minimize();
    } else if (action === 'reload') {
      mainWindow.reload();
    }
    return { ok: true };
  });
}

app.whenReady().then(async () => {
  services = createCoreServices();
  services.engine.onEvent((event, payload) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('zeyyphoo:event', { event, payload });
    }
  });
  await startMediaServer();
  registerIpc();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (services?.engine?.qemuProc) {
    services.engine.stopQemu().catch(() => {});
  }
  if (mediaServer) {
    mediaServer.close();
  }
  if (process.platform !== 'darwin') app.quit();
});
