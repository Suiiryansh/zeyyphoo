'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

function whichBin(name) {
  try {
    const out = execFileSync('which', [name], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    return out || null;
  } catch {
    return null;
  }
}

function runQuick(bin, args, timeout = 2500) {
  try {
    return execFileSync(bin, args, { encoding: 'utf8', timeout, stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return '';
  }
}

function detectDiskFree(targetDir) {
  try {
    const stat = fs.statfsSync(targetDir);
    const totalBytes = Number(stat.blocks) * Number(stat.bsize);
    const freeBytes = Number(stat.bavail) * Number(stat.bsize);
    return {
      totalGb: +(totalBytes / 1024 ** 3).toFixed(1),
      freeGb: +(freeBytes / 1024 ** 3).toFixed(1),
      usedPct: totalBytes > 0 ? Math.round(((totalBytes - freeBytes) / totalBytes) * 100) : 0,
    };
  } catch {
    return { totalGb: 0, freeGb: 0, usedPct: 0 };
  }
}

function detectBinderSupport() {
  let hasBinderFs = false;
  let hasBinderDevice = false;
  try {
    const fsList = fs.readFileSync('/proc/filesystems', 'utf8');
    hasBinderFs = /\bbinder\b/.test(fsList);
  } catch {
    // ignore
  }
  try {
    const devEntries = fs.readdirSync('/dev');
    hasBinderDevice = devEntries.some((d) => d.startsWith('binder'));
  } catch {
    // ignore
  }
  return { hasBinderFs, hasBinderDevice, ready: hasBinderFs || hasBinderDevice };
}

function detectOvmfFirmware() {
  const candidates = [
    '/usr/share/edk2/x64/OVMF_CODE.4m.fd',
    '/usr/share/edk2/x64/OVMF_CODE.fd',
    '/usr/share/edk2-ovmf/x64/OVMF_CODE.4m.fd',
    '/usr/share/edk2-ovmf/x64/OVMF_CODE.fd',
    '/usr/share/OVMF/OVMF_CODE.fd',
  ];
  return candidates.find((p) => fs.existsSync(p)) || null;
}

function detectGpu() {
  const driNodes = [];
  try {
    for (const entry of fs.readdirSync('/dev/dri')) {
      if (entry.startsWith('renderD') || entry.startsWith('card')) {
        driNodes.push(`/dev/dri/${entry}`);
      }
    }
  } catch {
    // ignore
  }
  const lspciOut = runQuick('lspci', []);
  const gpus = lspciOut
    .split('\n')
    .filter((line) => /(VGA|3D|Display controller)/i.test(line))
    .map((line) => line.replace(/^[0-9a-f:.]+\s+/i, '').trim());
  return { gpus, driNodes, hasRenderNode: driNodes.some((n) => n.includes('renderD')) };
}

function detectSystem(paths) {
  const targetDir = paths?.dataDir || os.homedir();
  const cpus = os.cpus();
  const totalMemGb = +(os.totalmem() / 1024 ** 3).toFixed(1);
  const freeMemGb = +(os.freemem() / 1024 ** 3).toFixed(1);

  let osName = `${os.type()} ${os.release()}`;
  try {
    const release = fs.readFileSync('/etc/os-release', 'utf8');
    const m = release.match(/^PRETTY_NAME="?(.*?)"?$/m);
    if (m) osName = m[1];
  } catch {
    // ignore
  }

  const tools = {
    qemu: whichBin('qemu-system-x86_64'),
    qemuImg: whichBin('qemu-img'),
    waydroid: whichBin('waydroid'),
    adb: whichBin('adb'),
    scrcpy: whichBin('scrcpy'),
    ffmpeg: whichBin('ffmpeg'),
    ffprobe: whichBin('ffprobe'),
    mpv: whichBin('mpv'),
    wpctl: whichBin('wpctl'),
    pactl: whichBin('pactl'),
    playerctl: whichBin('playerctl'),
    grim: whichBin('grim'),
    wlCopy: whichBin('wl-copy'),
    docker: whichBin('docker'),
    electron: whichBin('electron43') || whichBin('electron42') || whichBin('electron'),
    paru: whichBin('paru'),
    yay: whichBin('yay'),
  };

  const kvmExists = fs.existsSync('/dev/kvm');
  let kvmWritable = false;
  if (kvmExists) {
    try {
      fs.accessSync('/dev/kvm', fs.constants.R_OK | fs.constants.W_OK);
      kvmWritable = true;
    } catch {
      kvmWritable = false;
    }
  }

  const binder = detectBinderSupport();
  const ovmfPath = detectOvmfFirmware();
  const disk = detectDiskFree(targetDir);
  const gpu = detectGpu();

  const qemuVersion = tools.qemu ? runQuick(tools.qemu, ['--version']).split('\n')[0] : '';

  const recommendations = [];
  if (!tools.waydroid) {
    recommendations.push({
      id: 'install-waydroid',
      severity: 'info',
      title: 'Install Waydroid for native-speed Android apps & games',
      command: tools.paru
        ? 'paru -S waydroid android-tools scrcpy'
        : tools.yay
          ? 'yay -S waydroid android-tools scrcpy'
          : 'sudo pacman -S android-tools scrcpy && echo "Install waydroid from AUR"',
      note: binder.ready
        ? 'Your kernel already supports BinderFS — Waydroid will run natively!'
        : 'Enable binder_linux kernel module before initializing Waydroid.',
    });
  }
  if (!tools.adb) {
    recommendations.push({
      id: 'install-adb',
      severity: 'info',
      title: 'Install ADB (android-tools) for APK install & touch control',
      command: 'sudo pacman -S android-tools',
      note: 'Enables drag-and-drop APK installs, screenshots, keymapping, and ADB shell.',
    });
  }
  if (!tools.scrcpy) {
    recommendations.push({
      id: 'install-scrcpy',
      severity: 'info',
      title: 'Install scrcpy to mirror real Android phones or VMs',
      command: 'sudo pacman -S scrcpy',
      note: 'Low-latency 60–120fps Android screen & audio mirroring over USB/Wi-Fi.',
    });
  }
  if (disk.freeGb > 0 && disk.freeGb < 18) {
    recommendations.push({
      id: 'disk-space',
      severity: 'warn',
      title: `Low free disk space (${disk.freeGb} GB free)`,
      command: 'df -h ~',
      note: 'Android VMs need ~8–12 GB. Consider keeping QEMU disk at 10–12 GB or using Waydroid (lighter).',
    });
  }

  return {
    hostname: os.hostname(),
    osName,
    kernel: os.release(),
    arch: os.arch(),
    sessionType: process.env.XDG_SESSION_TYPE || (process.env.WAYLAND_DISPLAY ? 'wayland' : 'x11'),
    desktop: process.env.XDG_CURRENT_DESKTOP || 'Linux',
    cpuModel: cpus[0]?.model || 'Unknown CPU',
    cpuThreads: cpus.length,
    totalMemGb,
    freeMemGb,
    disk,
    gpu,
    kvm: { exists: kvmExists, writable: kvmWritable },
    binder,
    ovmfPath,
    tools,
    qemuVersion,
    engines: {
      virtual: { ready: true, label: 'Zeyyphoo OS (Built-in)' },
      waydroid: { ready: Boolean(tools.waydroid), binderReady: binder.ready, label: 'Waydroid Container' },
      qemu: { ready: Boolean(tools.qemu && kvmWritable), hasKvm: kvmWritable, hasOvmf: Boolean(ovmfPath), label: 'QEMU/KVM Android VM' },
      adb: { ready: Boolean(tools.adb), hasScrcpy: Boolean(tools.scrcpy), label: 'ADB / scrcpy Bridge' },
    },
    recommendations,
    recommendedVmRamMb: Math.max(2048, Math.min(6144, Math.floor((totalMemGb * 1024) / 3 / 512) * 512)),
    recommendedVmCores: Math.max(2, Math.min(8, Math.floor(cpus.length / 4))),
    recommendedDiskGb: disk.freeGb >= 30 ? 20 : disk.freeGb >= 18 ? 12 : 8,
    timestamp: new Date().toISOString(),
  };
}

module.exports = {
  detectSystem,
  whichBin,
  detectOvmfFirmware,
  detectBinderSupport,
  detectDiskFree,
};
