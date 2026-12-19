'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const APP_NAME = 'zeyyphoo';

function getPaths() {
  const home = os.homedir();
  const configHome = process.env.XDG_CONFIG_HOME || path.join(home, '.config');
  const dataHome = process.env.XDG_DATA_HOME || path.join(home, '.local', 'share');

  const configDir = path.join(configHome, APP_NAME);
  const dataDir = path.join(dataHome, APP_NAME);
  const sharedDir = path.join(dataDir, 'shared');
  const apkDir = path.join(sharedDir, 'apks');
  const screenshotsDir = path.join(sharedDir, 'screenshots');
  const vmDir = path.join(dataDir, 'vm');
  const logsDir = path.join(dataDir, 'logs');
  const configFile = path.join(configDir, 'config.json');
  const storeFile = path.join(dataDir, 'state.json');

  return {
    home,
    configDir,
    dataDir,
    sharedDir,
    apkDir,
    screenshotsDir,
    vmDir,
    logsDir,
    configFile,
    storeFile,
    musicDir: path.join(home, 'Music'),
    picturesDir: path.join(home, 'Pictures'),
    downloadsDir: path.join(home, 'Downloads'),
    videosDir: path.join(home, 'Videos'),
    documentsDir: path.join(home, 'Documents'),
  };
}

function ensureDirs(paths = getPaths()) {
  for (const dir of [
    paths.configDir,
    paths.dataDir,
    paths.sharedDir,
    paths.apkDir,
    paths.screenshotsDir,
    paths.vmDir,
    paths.logsDir,
  ]) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return paths;
}

const DEFAULT_CONFIG = {
  deviceName: 'Zeyyphoo Phone Pro',
  engine: 'virtual', // 'virtual' | 'waydroid' | 'qemu' | 'adb'
  chassisFinish: 'titanium', // 'titanium' | 'cyber' | 'aurora' | 'rose'
  orientation: 'portrait', // 'portrait' | 'landscape'
  minimalMode: false,
  wallpaper: 'aurora-pulse',
  themeMode: 'dark',
  uiSounds: true,
  accentColor: '#22d3ee',
  musicFolders: [],
  radioStreams: [
    {
      id: 'lofi-soma',
      title: 'Groove Salad (Ambient)',
      artist: 'SomaFM Radio',
      url: 'https://ice1.somafm.com/groovesalad-128-mp3',
    },
    {
      id: 'synth-soma',
      title: 'Space Station Soma',
      artist: 'SomaFM Radio',
      url: 'https://ice1.somafm.com/spacestation-128-mp3',
    },
    {
      id: 'beat-soma',
      title: 'Beat Blender',
      artist: 'SomaFM Radio',
      url: 'https://ice1.somafm.com/beatblender-128-mp3',
    },
  ],
  vm: {
    cpuCores: 4,
    ramMb: 4096,
    diskGb: 12,
    gpuMode: 'virtio-gl', // 'virtio-gl' | 'rutabaga' | 'swift'
    audioBackend: 'pipewire', // 'pipewire' | 'pa' | 'alsa'
    resolution: '1080x2400',
    dpi: 420,
    isoPath: '',
    diskPath: '',
    adbPort: 5555,
    vncPort: 5900,
    useKvm: true,
    useUefi: true,
    autoConnectAdb: true,
  },
  waydroid: {
    multiWindow: false,
    autoSession: true,
    gpuProps: 'auto',
  },
  adb: {
    lastTarget: '',
  },
};

const DEFAULT_STORE = {
  notes: [
    {
      id: 'welcome-note',
      title: 'Welcome to Zeyyphoo',
      body: 'Your Linux mobile phone & Android VM studio.\n\n• Drop MP3/FLAC/OGG/WAV files into ~/Music or click + Add Music.\n• Play offline arcade games right away while taking study breaks.\n• Run scripts/setup-android.sh when you are ready to install Waydroid or boot an Android-x86/BlissOS QEMU VM.',
      updatedAt: new Date().toISOString(),
    },
  ],
  playlists: [
    {
      id: 'study-vibes',
      name: 'Study Focus',
      trackIds: [],
    },
    {
      id: 'gaming-mode',
      name: 'Gaming Mode',
      trackIds: [],
    },
  ],
  highScores: {
    snake: 0,
    g2048: 0,
    brick: 0,
    flappy: 0,
  },
  pinnedApps: ['music', 'games', 'store', 'settings'],
  keymaps: {
    default_fps: {
      id: 'default_fps',
      name: 'FPS / Battle Royale (WASD + Aim)',
      game: 'BGMI / Free Fire / CODM',
      screenWidth: 1080,
      screenHeight: 2400,
      bindings: [
        { id: 'move_up', key: 'W', label: 'Forward', x: 0.18, y: 0.62, type: 'tap' },
        { id: 'move_left', key: 'A', label: 'Left', x: 0.11, y: 0.72, type: 'tap' },
        { id: 'move_down', key: 'S', label: 'Back', x: 0.18, y: 0.82, type: 'tap' },
        { id: 'move_right', key: 'D', label: 'Right', x: 0.25, y: 0.72, type: 'tap' },
        { id: 'fire', key: 'F', label: 'Fire', x: 0.84, y: 0.66, type: 'tap' },
        { id: 'jump', key: 'Space', label: 'Jump', x: 0.88, y: 0.52, type: 'tap' },
        { id: 'crouch', key: 'C', label: 'Crouch', x: 0.80, y: 0.82, type: 'tap' },
        { id: 'reload', key: 'R', label: 'Reload', x: 0.70, y: 0.80, type: 'tap' },
        { id: 'scope', key: 'Q', label: 'Aim / Scope', x: 0.88, y: 0.36, type: 'tap' },
      ],
    },
    arcade_racing: {
      id: 'arcade_racing',
      name: 'Racing (Arrows + Nitro)',
      game: 'Asphalt / Hill Climb',
      screenWidth: 1080,
      screenHeight: 2400,
      bindings: [
        { id: 'left', key: 'ArrowLeft', label: 'Steer L', x: 0.16, y: 0.76, type: 'tap' },
        { id: 'right', key: 'ArrowRight', label: 'Steer R', x: 0.30, y: 0.76, type: 'tap' },
        { id: 'nitro', key: 'Shift', label: 'Nitro', x: 0.84, y: 0.62, type: 'tap' },
        { id: 'brake', key: 'Space', label: 'Drift/Brake', x: 0.78, y: 0.80, type: 'tap' },
      ],
    },
  },
  activeKeymapId: 'default_fps',
  installedCatalogApks: [],
  focusHistory: [],
  recentTracks: [],
};

function deepMerge(base, patch) {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
    return base;
  }
  const out = { ...base };
  for (const [k, v] of Object.entries(patch)) {
    if (
      v &&
      typeof v === 'object' &&
      !Array.isArray(v) &&
      base[k] &&
      typeof base[k] === 'object' &&
      !Array.isArray(base[k])
    ) {
      out[k] = deepMerge(base[k], v);
    } else if (v !== undefined) {
      out[k] = v;
    }
  }
  return out;
}

function readJsonSafe(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return structuredClone(fallback);
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw);
    return deepMerge(structuredClone(fallback), parsed);
  } catch {
    return structuredClone(fallback);
  }
}

function writeJsonAtomic(filePath, data) {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmp = `${filePath}.tmp-${process.pid}-${Date.now()}`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n', 'utf8');
  fs.renameSync(tmp, filePath);
}

class ConfigStore {
  constructor(customPaths) {
    this.paths = ensureDirs(customPaths || getPaths());
    this.config = readJsonSafe(this.paths.configFile, DEFAULT_CONFIG);
    this.store = readJsonSafe(this.paths.storeFile, DEFAULT_STORE);
  }

  getConfig() {
    return structuredClone(this.config);
  }

  updateConfig(patch) {
    const allowedPatch = patch && typeof patch === 'object' ? patch : {};
    this.config = deepMerge(this.config, allowedPatch);
    // Clamp VM resources to sane bounds
    const vm = this.config.vm;
    vm.cpuCores = Math.max(1, Math.min(24, Number(vm.cpuCores) || 4));
    vm.ramMb = Math.max(1024, Math.min(12288, Number(vm.ramMb) || 4096));
    vm.diskGb = Math.max(4, Math.min(128, Number(vm.diskGb) || 12));
    vm.dpi = Math.max(160, Math.min(640, Number(vm.dpi) || 420));
    vm.adbPort = Math.max(1024, Math.min(65535, Number(vm.adbPort) || 5555));
    vm.vncPort = Math.max(5900, Math.min(5999, Number(vm.vncPort) || 5900));
    writeJsonAtomic(this.paths.configFile, this.config);
    return this.getConfig();
  }

  getStore() {
    return structuredClone(this.store);
  }

  updateStore(patch) {
    const allowedPatch = patch && typeof patch === 'object' ? patch : {};
    this.store = deepMerge(this.store, allowedPatch);
    writeJsonAtomic(this.paths.storeFile, this.store);
    return this.getStore();
  }

  replaceStoreKey(key, value) {
    this.store[key] = value;
    writeJsonAtomic(this.paths.storeFile, this.store);
    return this.getStore();
  }

  getAllowedMediaRoots() {
    const roots = [
      this.paths.musicDir,
      this.paths.picturesDir,
      this.paths.videosDir,
      this.paths.downloadsDir,
      this.paths.documentsDir,
      this.paths.sharedDir,
      ...(Array.isArray(this.config.musicFolders) ? this.config.musicFolders : []),
    ];
    return [...new Set(roots.filter((r) => typeof r === 'string' && r.trim()).map((r) => path.resolve(r)))];
  }

  addMusicFolder(folderPath) {
    const resolved = path.resolve(String(folderPath || ''));
    if (!fs.existsSync(resolved) || !fs.statSync(resolved).isDirectory()) {
      throw new Error(`Folder does not exist: ${resolved}`);
    }
    const existing = Array.isArray(this.config.musicFolders) ? this.config.musicFolders : [];
    if (!existing.includes(resolved)) {
      this.config.musicFolders = [...existing, resolved];
      writeJsonAtomic(this.paths.configFile, this.config);
    }
    return this.getConfig();
  }
}

module.exports = {
  APP_NAME,
  DEFAULT_CONFIG,
  DEFAULT_STORE,
  ConfigStore,
  getPaths,
  ensureDirs,
  deepMerge,
};
