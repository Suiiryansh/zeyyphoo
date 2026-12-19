'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawn, execFile } = require('node:child_process');
const { detectSystem } = require('./system');

function execFileAsync(bin, args, timeout = 15000) {
  return new Promise((resolve) => {
    execFile(bin, args, { timeout, maxBuffer: 4 * 1024 * 1024 }, (err, stdout, stderr) => {
      resolve({
        ok: !err,
        code: err ? (err.code ?? 1) : 0,
        stdout: String(stdout || '').trim(),
        stderr: String(stderr || '').trim(),
        error: err ? err.message : null,
      });
    });
  });
}

function parseResolution(resStr) {
  const m = String(resStr || '1080x2400').match(/^(\d{3,4})x(\d{3,4})$/);
  if (!m) return { width: 1080, height: 2400 };
  return { width: Number(m[1]), height: Number(m[2]) };
}

class AndroidEngine {
  constructor(configStore) {
    this.configStore = configStore;
    this.logs = [];
    this.qemuProc = null;
    this.qemuState = 'stopped'; // stopped | running | paused | error
    this.qemuPid = null;
    this.qemuStartedAt = null;
    this.scrcpyProc = null;
    this.listeners = new Set();
  }

  onEvent(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit(event, payload) {
    for (const fn of this.listeners) {
      try {
        fn(event, payload);
      } catch {
        // ignore listener failure
      }
    }
  }

  log(level, source, message) {
    const entry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      ts: new Date().toISOString(),
      level,
      source,
      message: String(message || ''),
    };
    this.logs.push(entry);
    if (this.logs.length > 250) this.logs.shift();
    this.emit('log', entry);
    return entry;
  }

  getLogs(limit = 100) {
    return this.logs.slice(-Math.max(1, Math.min(250, limit)));
  }

  clearLogs() {
    this.logs = [];
    return [];
  }

  getSystemInfo() {
    return detectSystem(this.configStore.paths);
  }

  buildQemuCommand(vmConfig = this.configStore.getConfig().vm, systemInfo = this.getSystemInfo()) {
    const args = [];
    const useKvm = vmConfig.useKvm !== false && systemInfo.kvm?.writable;

    args.push('-name', 'Zeyyphoo Android VM');
    args.push('-machine', useKvm ? 'q35,accel=kvm' : 'q35');
    args.push('-cpu', useKvm ? 'host' : 'max');
    args.push('-smp', String(Math.max(1, Number(vmConfig.cpuCores) || 4)));
    args.push('-m', `${Math.max(1024, Number(vmConfig.ramMb) || 4096)}M`);

    // Firmware (UEFI if available & enabled)
    if (vmConfig.useUefi && systemInfo.ovmfPath) {
      args.push('-drive', `if=pflash,format=raw,readonly=on,file=${systemInfo.ovmfPath}`);
    }

    // Display & GPU acceleration
    const gpuMode = vmConfig.gpuMode || 'virtio-gl';
    if (gpuMode === 'rutabaga') {
      args.push('-device', 'virtio-vga-rutabaga,hostmem=2G,cross-domain=on');
      args.push('-display', 'gtk,gl=on,grab-on-hover=off');
    } else if (gpuMode === 'virtio-gl') {
      args.push('-device', 'virtio-vga-gl');
      args.push('-display', 'gtk,gl=on,grab-on-hover=off');
    } else {
      args.push('-device', 'virtio-vga');
      args.push('-display', 'gtk,grab-on-hover=off');
    }

    // Audio backend
    const audio = vmConfig.audioBackend || 'pipewire';
    args.push('-audiodev', `${audio},id=snd0`);
    args.push('-device', 'intel-hda');
    args.push('-device', 'hda-duplex,audiodev=snd0');

    // USB tablet + keyboard for accurate absolute mouse-to-touch input
    args.push('-usb');
    args.push('-device', 'usb-tablet');
    args.push('-device', 'usb-kbd');

    // Networking with ADB port forwarding
    const adbPort = Math.max(1024, Number(vmConfig.adbPort) || 5555);
    args.push('-nic', `user,model=virtio-net-pci,hostfwd=tcp:127.0.0.1:${adbPort}-:5555`);

    // Disk image
    if (vmConfig.diskPath && fs.existsSync(vmConfig.diskPath)) {
      args.push('-drive', `file=${vmConfig.diskPath},if=virtio,format=qcow2,cache=writeback,discard=unmap`);
    }

    // ISO installer / live Android image
    if (vmConfig.isoPath && fs.existsSync(vmConfig.isoPath)) {
      args.push('-cdrom', vmConfig.isoPath);
      if (!vmConfig.diskPath || !fs.existsSync(vmConfig.diskPath)) {
        args.push('-boot', 'd');
      } else {
        args.push('-boot', 'order=cd,menu=on');
      }
    }

    // Shared folder via 9p optional isn't needed by default for Android; ADB handles push/pull cleanly
    args.push('-device', 'virtio-rng-pci');

    return {
      binary: systemInfo.tools.qemu || 'qemu-system-x86_64',
      args,
      preview: `${systemInfo.tools.qemu || 'qemu-system-x86_64'} ${args.map((a) => (/\s/.test(a) ? `"${a}"` : a)).join(' ')}`,
    };
  }

  async createVmDisk(options = {}) {
    const sys = this.getSystemInfo();
    if (!sys.tools.qemuImg) {
      return { ok: false, error: 'qemu-img is not installed on this system.' };
    }
    const sizeGb = Math.max(4, Math.min(64, Number(options.sizeGb) || this.configStore.getConfig().vm.diskGb || 12));
    const safeName = String(options.name || 'zeyyphoo-android')
      .replace(/[^a-zA-Z0-9_-]/g, '-')
      .slice(0, 48) || 'zeyyphoo-android';
    const diskPath = path.join(this.configStore.paths.vmDir, `${safeName}.qcow2`);

    if (fs.existsSync(diskPath) && !options.overwrite) {
      this.configStore.updateConfig({ vm: { diskPath } });
      return { ok: true, diskPath, existed: true, message: `Using existing disk: ${diskPath}` };
    }

    if (sys.disk.freeGb > 0 && sys.disk.freeGb < 2) {
      return { ok: false, error: `Not enough free disk space (${sys.disk.freeGb} GB free).` };
    }

    const res = await execFileAsync(sys.tools.qemuImg, ['create', '-f', 'qcow2', diskPath, `${sizeGb}G`], 20000);
    if (!res.ok) {
      this.log('error', 'qemu', `Failed to create disk: ${res.stderr || res.error}`);
      return { ok: false, error: res.stderr || res.error };
    }

    this.configStore.updateConfig({ vm: { diskPath, diskGb: sizeGb } });
    this.log('info', 'qemu', `Created ${sizeGb}G thin-provisioned qcow2 disk at ${diskPath}`);
    return { ok: true, diskPath, sizeGb, message: `Created ${sizeGb} GB dynamic Android disk.` };
  }

  async listVmImages() {
    const dirs = [this.configStore.paths.vmDir, this.configStore.paths.downloadsDir, this.configStore.paths.sharedDir];
    const isos = [];
    const disks = [];
    for (const dir of dirs) {
      if (!fs.existsSync(dir)) continue;
      let entries = [];
      try {
        entries = fs.readdirSync(dir, { withFileTypes: true });
      } catch {
        continue;
      }
      for (const e of entries) {
        if (!e.isFile()) continue;
        const full = path.join(dir, e.name);
        const ext = path.extname(e.name).toLowerCase();
        if (ext === '.iso' || ext === '.img') {
          let sizeMb = 0;
          try {
            sizeMb = Math.round(fs.statSync(full).size / (1024 * 1024));
          } catch {
            // ignore
          }
          isos.push({ name: e.name, path: full, sizeMb });
        } else if (ext === '.qcow2') {
          let sizeMb = 0;
          try {
            sizeMb = Math.round(fs.statSync(full).size / (1024 * 1024));
          } catch {
            // ignore
          }
          disks.push({ name: e.name, path: full, sizeMb });
        }
      }
    }
    return { isos, disks, vmDir: this.configStore.paths.vmDir };
  }

  async startQemu(overrideVm = {}) {
    if (this.qemuProc && this.qemuState === 'running') {
      return { ok: true, state: this.qemuState, pid: this.qemuPid, message: 'QEMU VM is already running.' };
    }
    const sys = this.getSystemInfo();
    if (!sys.tools.qemu) {
      return { ok: false, error: 'qemu-system-x86_64 is not installed.' };
    }

    const config = this.configStore.updateConfig({ vm: overrideVm });
    const vm = config.vm;

    const hasIso = Boolean(vm.isoPath && fs.existsSync(vm.isoPath));
    const hasDisk = Boolean(vm.diskPath && fs.existsSync(vm.diskPath));
    if (!hasIso && !hasDisk) {
      return {
        ok: false,
        error: 'No Android ISO or qcow2 disk selected yet. Pick a BlissOS / Android-x86 / LineageOS ISO in VM Settings or run Setup Android.',
        needsImage: true,
      };
    }

    const cmd = this.buildQemuCommand(vm, sys);
    this.log('info', 'qemu', `Starting Android VM: ${cmd.preview}`);

    try {
      const proc = spawn(cmd.binary, cmd.args, {
        stdio: ['ignore', 'pipe', 'pipe'],
        detached: false,
      });
      this.qemuProc = proc;
      this.qemuPid = proc.pid;
      this.qemuState = 'running';
      this.qemuStartedAt = new Date().toISOString();

      proc.stdout.on('data', (chunk) => {
        const text = chunk.toString().trim();
        if (text) this.log('info', 'qemu', text);
      });
      proc.stderr.on('data', (chunk) => {
        const text = chunk.toString().trim();
        if (text) this.log('warn', 'qemu', text);
      });
      proc.on('exit', (code, signal) => {
        this.log('info', 'qemu', `VM exited (code=${code}, signal=${signal || 'none'})`);
        this.qemuProc = null;
        this.qemuPid = null;
        this.qemuState = code === 0 || signal === 'SIGTERM' ? 'stopped' : 'error';
        this.emit('state', this.getSummaryState());
      });

      this.emit('state', this.getSummaryState());
      return { ok: true, state: 'running', pid: proc.pid, command: cmd.preview };
    } catch (err) {
      this.qemuState = 'error';
      this.log('error', 'qemu', `Launch failed: ${err.message}`);
      return { ok: false, error: err.message };
    }
  }

  async stopQemu() {
    if (!this.qemuProc) {
      this.qemuState = 'stopped';
      return { ok: true, state: 'stopped', message: 'QEMU VM is not running.' };
    }
    const proc = this.qemuProc;
    try {
      proc.kill('SIGTERM');
      this.log('info', 'qemu', `Sent SIGTERM to QEMU VM (PID ${proc.pid})`);
      this.qemuState = 'stopped';
      this.emit('state', this.getSummaryState());
      return { ok: true, state: 'stopped' };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  }

  async pauseQemu() {
    if (!this.qemuProc) return { ok: false, error: 'QEMU VM is not running.' };
    try {
      process.kill(this.qemuProc.pid, this.qemuState === 'paused' ? 'SIGCONT' : 'SIGSTOP');
      this.qemuState = this.qemuState === 'paused' ? 'running' : 'paused';
      this.log('info', 'qemu', `VM ${this.qemuState}`);
      this.emit('state', this.getSummaryState());
      return { ok: true, state: this.qemuState };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  }

  async waydroidStatus() {
    const sys = this.getSystemInfo();
    if (!sys.tools.waydroid) {
      return { installed: false, running: false, session: 'not-installed', raw: '' };
    }
    const res = await execFileAsync(sys.tools.waydroid, ['status'], 6000);
    const raw = res.stdout || res.stderr || '';
    const running = /Session:\s*RUNNING/i.test(raw);
    const containerRunning = /Container:\s*RUNNING/i.test(raw);
    return { installed: true, running, containerRunning, raw };
  }

  async waydroidAction(action, payload = {}) {
    const sys = this.getSystemInfo();
    if (!sys.tools.waydroid) {
      return {
        ok: false,
        error: 'Waydroid is not installed yet. Open Settings → Setup Android to install it with one script.',
        needsInstall: true,
      };
    }

    switch (action) {
      case 'start': {
        this.log('info', 'waydroid', 'Starting Waydroid session...');
        const proc = spawn(sys.tools.waydroid, ['session', 'start'], { detached: true, stdio: 'ignore' });
        proc.unref();
        return { ok: true, message: 'Waydroid session start requested.' };
      }
      case 'show-ui': {
        this.log('info', 'waydroid', 'Opening Waydroid full UI...');
        const proc = spawn(sys.tools.waydroid, ['show-full-ui'], { detached: true, stdio: 'ignore' });
        proc.unref();
        return { ok: true, message: 'Launching Waydroid UI window.' };
      }
      case 'stop': {
        this.log('info', 'waydroid', 'Stopping Waydroid session...');
        const res = await execFileAsync(sys.tools.waydroid, ['session', 'stop'], 10000);
        return { ok: res.ok, output: res.stdout || res.stderr, error: res.error };
      }
      case 'list-apps': {
        const res = await execFileAsync(sys.tools.waydroid, ['app', 'list'], 10000);
        if (!res.ok) return { ok: false, apps: [], error: res.stderr || res.error };
        const apps = [];
        let current = null;
        for (const line of res.stdout.split('\n')) {
          const trimmed = line.trim();
          if (trimmed.startsWith('Name:')) {
            if (current) apps.push(current);
            current = { name: trimmed.slice(5).trim(), package: '' };
          } else if (trimmed.startsWith('packageName:') && current) {
            current.package = trimmed.slice(12).trim();
          }
        }
        if (current) apps.push(current);
        return { ok: true, apps };
      }
      case 'launch': {
        const pkg = String(payload.package || '').trim();
        if (!/^[a-zA-Z0-9._-]+$/.test(pkg)) {
          return { ok: false, error: 'Invalid Android package name.' };
        }
        this.log('info', 'waydroid', `Launching app ${pkg}`);
        const res = await execFileAsync(sys.tools.waydroid, ['app', 'launch', pkg], 10000);
        return { ok: res.ok, output: res.stdout || res.stderr, error: res.error };
      }
      case 'install-apk': {
        const apkPath = path.resolve(String(payload.apkPath || ''));
        if (!fs.existsSync(apkPath) || !/\.(apk|xapk)$/i.test(apkPath)) {
          return { ok: false, error: 'Selected file is not a valid existing .apk file.' };
        }
        this.log('info', 'waydroid', `Installing APK: ${apkPath}`);
        const res = await execFileAsync(sys.tools.waydroid, ['app', 'install', apkPath], 120000);
        return { ok: res.ok, output: res.stdout || res.stderr, error: res.error };
      }
      default:
        return { ok: false, error: `Unknown Waydroid action: ${action}` };
    }
  }

  async adbDevices() {
    const sys = this.getSystemInfo();
    if (!sys.tools.adb) return { installed: false, devices: [] };
    const res = await execFileAsync(sys.tools.adb, ['devices', '-l'], 8000);
    if (!res.ok) return { installed: true, devices: [], error: res.stderr || res.error };
    const devices = [];
    for (const line of res.stdout.split('\n').slice(1)) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      const parts = trimmed.split(/\s+/);
      const id = parts[0];
      const state = parts[1] || 'unknown';
      const modelMatch = trimmed.match(/model:(\S+)/);
      devices.push({ id, state, model: modelMatch ? modelMatch[1].replace(/_/g, ' ') : id });
    }
    return { installed: true, devices };
  }

  async adbConnect(target) {
    const sys = this.getSystemInfo();
    if (!sys.tools.adb) return { ok: false, error: 'ADB (android-tools) is not installed.' };
    const clean = String(target || `127.0.0.1:${this.configStore.getConfig().vm.adbPort}`).trim();
    if (!/^[a-zA-Z0-9.:_-]+$/.test(clean)) return { ok: false, error: 'Invalid host:port target.' };
    const res = await execFileAsync(sys.tools.adb, ['connect', clean], 10000);
    if (res.ok) {
      this.configStore.updateConfig({ adb: { lastTarget: clean } });
      this.log('info', 'adb', res.stdout || `Connected to ${clean}`);
    }
    return { ok: res.ok, output: res.stdout || res.stderr, error: res.error };
  }

  async adbAction(action, payload = {}) {
    const sys = this.getSystemInfo();
    if (!sys.tools.adb) {
      return { ok: false, error: 'ADB (android-tools) is not installed. Run: sudo pacman -S android-tools', needsInstall: true };
    }
    const serialArgs = payload.serial && /^[a-zA-Z0-9.:_-]+$/.test(payload.serial) ? ['-s', payload.serial] : [];

    switch (action) {
      case 'keyevent': {
        const keyMap = {
          home: '3',
          back: '4',
          recents: '187',
          power: '26',
          volume_up: '24',
          volume_down: '25',
          mute: '164',
          play_pause: '85',
          next: '87',
          prev: '88',
          wake: '224',
          enter: '66',
        };
        const code = keyMap[payload.key] || String(payload.key || '');
        if (!/^\d{1,3}$/.test(code)) return { ok: false, error: 'Invalid keyevent.' };
        const res = await execFileAsync(sys.tools.adb, [...serialArgs, 'shell', 'input', 'keyevent', code], 5000);
        return { ok: res.ok, output: res.stdout || res.stderr, error: res.error };
      }
      case 'tap': {
        const x = Math.round(Number(payload.x));
        const y = Math.round(Number(payload.y));
        if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || y < 0) return { ok: false, error: 'Invalid tap coords.' };
        const res = await execFileAsync(sys.tools.adb, [...serialArgs, 'shell', 'input', 'tap', String(x), String(y)], 4000);
        return { ok: res.ok, output: res.stdout || res.stderr };
      }
      case 'swipe': {
        const vals = [payload.x1, payload.y1, payload.x2, payload.y2, payload.duration ?? 220].map((v) => Math.round(Number(v)));
        if (vals.some((v) => !Number.isFinite(v) || v < 0)) return { ok: false, error: 'Invalid swipe coords.' };
        const res = await execFileAsync(
          sys.tools.adb,
          [...serialArgs, 'shell', 'input', 'swipe', ...vals.map(String)],
          5000
        );
        return { ok: res.ok, output: res.stdout || res.stderr };
      }
      case 'install-apk': {
        const apkPath = path.resolve(String(payload.apkPath || ''));
        if (!fs.existsSync(apkPath) || !/\.(apk|xapk)$/i.test(apkPath)) {
          return { ok: false, error: 'Please select a valid existing .apk file.' };
        }
        this.log('info', 'adb', `Installing APK via ADB: ${path.basename(apkPath)}`);
        const res = await execFileAsync(sys.tools.adb, [...serialArgs, 'install', '-r', apkPath], 120000);
        return { ok: res.ok, output: res.stdout || res.stderr, error: res.error };
      }
      case 'packages': {
        const res = await execFileAsync(sys.tools.adb, [...serialArgs, 'shell', 'pm', 'list', 'packages', '-3'], 10000);
        if (!res.ok) return { ok: false, apps: [], error: res.stderr || res.error };
        const apps = res.stdout
          .split('\n')
          .map((l) => l.replace(/^package:/, '').trim())
          .filter(Boolean)
          .map((pkg) => ({ package: pkg, name: pkg.split('.').pop() || pkg }));
        return { ok: true, apps };
      }
      case 'launch': {
        const pkg = String(payload.package || '').trim();
        if (!/^[a-zA-Z0-9._-]+$/.test(pkg)) return { ok: false, error: 'Invalid package name.' };
        const res = await execFileAsync(
          sys.tools.adb,
          [...serialArgs, 'shell', 'monkey', '-p', pkg, '-c', 'android.intent.category.LAUNCHER', '1'],
          8000
        );
        return { ok: res.ok, output: res.stdout || res.stderr };
      }
      case 'screenshot': {
        const outName = `android-${Date.now()}.png`;
        const outPath = path.join(this.configStore.paths.screenshotsDir, outName);
        return new Promise((resolve) => {
          const proc = spawn(sys.tools.adb, [...serialArgs, 'exec-out', 'screencap', '-p']);
          const out = fs.createWriteStream(outPath);
          let stderr = '';
          proc.stdout.pipe(out);
          proc.stderr.on('data', (c) => (stderr += c.toString()));
          proc.on('close', (code) => {
            out.end();
            if (code === 0 && fs.existsSync(outPath) && fs.statSync(outPath).size > 0) {
              this.log('info', 'adb', `Saved Android screenshot: ${outName}`);
              resolve({ ok: true, path: outPath, name: outName });
            } else {
              try { fs.unlinkSync(outPath); } catch { /* ignore */ }
              resolve({ ok: false, error: stderr || 'No ADB device available for screenshot.' });
            }
          });
        });
      }
      case 'shell': {
        const command = String(payload.shellCommand || payload.cmd || '').trim();
        if (!command) return { ok: false, error: 'Empty command.' };
        if (command.length > 400) return { ok: false, error: 'Command too long.' };
        this.log('info', 'adb-shell', `$ ${command}`);
        const res = await execFileAsync(sys.tools.adb, [...serialArgs, 'shell', command], 15000);
        return { ok: res.ok, output: res.stdout || res.stderr, error: res.error };
      }
      default:
        return { ok: false, error: `Unknown ADB action: ${action}` };
    }
  }

  async launchScrcpy(serial = '') {
    const sys = this.getSystemInfo();
    if (!sys.tools.scrcpy) {
      return { ok: false, error: 'scrcpy is not installed. Run: sudo pacman -S scrcpy', needsInstall: true };
    }
    const args = ['--window-title', 'Zeyyphoo Android Screen', '--stay-awake'];
    if (serial && /^[a-zA-Z0-9.:_-]+$/.test(serial)) args.unshift('-s', serial);
    try {
      const proc = spawn(sys.tools.scrcpy, args, { detached: true, stdio: 'ignore' });
      proc.unref();
      this.scrcpyProc = proc;
      this.log('info', 'scrcpy', 'Launched scrcpy mirror window.');
      return { ok: true, message: 'Launched scrcpy mirror window.' };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  }

  async desktopScreenshot() {
    const sys = this.getSystemInfo();
    const outName = `zeyyphoo-capture-${Date.now()}.png`;
    const outPath = path.join(this.configStore.paths.screenshotsDir, outName);
    if (!sys.tools.grim) {
      return { ok: false, error: 'grim is not installed for Wayland capture.' };
    }
    const res = await execFileAsync(sys.tools.grim, [outPath], 8000);
    if (!res.ok) return { ok: false, error: res.stderr || res.error };
    this.log('info', 'capture', `Captured screen to ${outName}`);
    return { ok: true, path: outPath, name: outName };
  }

  async copyClipboard(text) {
    const sys = this.getSystemInfo();
    const value = String(text ?? '');
    if (sys.tools.wlCopy) {
      return new Promise((resolve) => {
        const proc = spawn(sys.tools.wlCopy, []);
        proc.stdin.write(value);
        proc.stdin.end();
        proc.on('close', (code) => resolve({ ok: code === 0 }));
      });
    }
    return { ok: false, error: 'wl-copy not found' };
  }

  async installApk(apkPath, preferredEngine = this.configStore.getConfig().engine) {
    const resolved = path.resolve(String(apkPath || ''));
    if (!fs.existsSync(resolved)) {
      return { ok: false, error: `File not found: ${resolved}` };
    }
    if (!/\.(apk|xapk)$/i.test(resolved)) {
      return { ok: false, error: 'Only .apk and .xapk files can be installed.' };
    }

    // Save a copy into Zeyyphoo's shared APK vault for easy re-install
    const vaultPath = path.join(this.configStore.paths.apkDir, path.basename(resolved));
    if (resolved !== vaultPath) {
      try {
        fs.copyFileSync(resolved, vaultPath);
      } catch {
        // non-fatal
      }
    }

    const sys = this.getSystemInfo();
    if (preferredEngine === 'waydroid' && sys.tools.waydroid) {
      return this.waydroidAction('install-apk', { apkPath: resolved });
    }
    if (sys.tools.adb) {
      const devices = await this.adbDevices();
      if (devices.devices.some((d) => d.state === 'device')) {
        return this.adbAction('install-apk', { apkPath: resolved });
      }
    }
    if (sys.tools.waydroid) {
      return this.waydroidAction('install-apk', { apkPath: resolved });
    }

    return {
      ok: true,
      queued: true,
      vaultPath,
      message: `Saved ${path.basename(resolved)} into your Zeyyphoo APK Vault! Once Waydroid or an ADB Android VM is connected, click Install to deploy it.`,
    };
  }

  getSummaryState() {
    const cfg = this.configStore.getConfig();
    return {
      engine: cfg.engine,
      qemu: {
        state: this.qemuState,
        pid: this.qemuPid,
        startedAt: this.qemuStartedAt,
        resolution: parseResolution(cfg.vm.resolution),
      },
      sharedDir: this.configStore.paths.sharedDir,
      apkDir: this.configStore.paths.apkDir,
      screenshotsDir: this.configStore.paths.screenshotsDir,
      vmDir: this.configStore.paths.vmDir,
    };
  }

  async getFullStatus() {
    const sys = this.getSystemInfo();
    const [waydroid, adb] = await Promise.all([this.waydroidStatus(), this.adbDevices()]);
    return {
      ...this.getSummaryState(),
      system: sys,
      waydroid,
      adb,
      qemuPreview: this.buildQemuCommand(this.configStore.getConfig().vm, sys).preview,
      logs: this.getLogs(40),
    };
  }
}

module.exports = { AndroidEngine, parseResolution };
