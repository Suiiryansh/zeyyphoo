<div align="center">
  <img src="public/icon.svg" alt="Zeyyphoo Logo" width="112" height="112" />
  <h1>zeyyphoo</h1>
  <p><strong>A sleek Linux virtual mobile phone &amp; Android VM studio — play Android games, run apps, and listen to music in one place.</strong></p>

  <p>
    <img src="https://img.shields.io/badge/platform-Linux%20(Wayland%20%2F%20X11)-22d3ee?style=flat-square" alt="Platform Linux" />
    <img src="https://img.shields.io/badge/dependencies-zero%20npm%20packages-34d399?style=flat-square" alt="Zero Dependencies" />
    <img src="https://img.shields.io/badge/engines-Waydroid%20%7C%20QEMU--KVM%20%7C%20ADB-6366f1?style=flat-square" alt="Android Engines" />
    <img src="https://img.shields.io/badge/license-MIT-a855f7?style=flat-square" alt="MIT License" />
  </p>
</div>

---

## Features

- **Interactive Titanium Smartphone Shell** — Lock screen, Home screen widgets, **Dynamic Island** live media pill, Notification Shade & Quick Settings, Recents switcher, Portrait ↔ Landscape rotation, Phone-Only Zen mode, 4 chassis finishes, and 5 wallpapers.
- **Real Android VM & Container Orchestration**:
  - **Waydroid** — near-native Linux container Android for apps & games (auto-detects Kernel BinderFS).
  - **QEMU / KVM** — boot BlissOS, Android-x86, or LineageOS ISOs with hardware KVM, VirtIO-GPU GL / Rutabaga acceleration, UEFI OVMF, PipeWire audio, and ADB port forwarding.
  - **ADB & scrcpy Bridge** — connect USB/Wi-Fi Android devices, drag-and-drop `.apk` / `.xapk` installs, launch packages, take screenshots, run ADB shell commands, and mirror live screens.
- **Zeyyphoo Music Studio** — Streams local `.mp3`, `.flac`, `.ogg`, `.wav`, `.m4a`, `.aac`, `.opus`, and `.webm` files with HTTP `206` byte-range seeking, drag-and-drop playback, dual live spectrum visualizers, shuffle/repeat, custom radio streams, and PipeWire (`wpctl`) volume sync.
- **Arcade & Game Keymapper** — 4 built-in offline study-break games (**Snake Neon**, **2048 Pulse**, **Brick Breaker**, **Flappy Orb**) with saved high scores, plus a drag-and-drop **WASD / FPS & Racing keyboard-to-touch keymapper** synced with ADB.
- **Built-in Phone Apps** — APK Vault, Android VM Manager, Shared File Manager, Gallery, Screen Capture (`grim` & ADB `screencap`), ADB Shell, Study Focus Timer (25m / 50m / 5m), Notes, Calculator, Web Apps Hub, and Settings.
- **Zero External npm Dependencies** — Runs directly on system `electron43` (or `electron42`/`electron`) or in `--web` mode via Node's built-in `http` server.

---

## Quick Start

```bash
git clone https://github.com/Suiiryansh/zeyyphoo.git
cd zeyyphoo
./install.sh
```

Then open **Zeyyphoo** from your desktop launcher, or run:

```bash
zeyyphoo                  # Launch native Electron desktop window
zeyyphoo --web            # Run in browser mode (http://127.0.0.1:43288)
zeyyphoo --doctor         # Inspect CPU, RAM, disk, KVM, BinderFS & Android tools
zeyyphoo --setup-android  # Interactive setup helper (Waydroid / QEMU disk / ADB)
```

To remove the desktop launcher later (while keeping your data, notes, and VM disks):

```bash
./uninstall.sh
```

---

## Running Full Android Apps & Games

### Option 1 — Waydroid (Recommended for FPS & Disk Usage)

```bash
zeyyphoo --setup-android
# or on Arch Linux:
paru -S waydroid android-tools scrcpy
sudo waydroid init -s GAPPS
sudo systemctl enable --now waydroid-container
```

Select **Waydroid** in Zeyyphoo's left deck and click **Boot / Launch**.

### Option 2 — QEMU / KVM Android VM

1. Download a [BlissOS](https://blissos.org/) or Android-x86 ISO.
2. Open **Zeyyphoo** → **QEMU VM** → click **New Disk** (thin-provisioned `.qcow2`) and **Pick ISO**.
3. Click **Boot / Launch** — boots with `-enable-kvm`, VirtIO-GPU GL, PipeWire audio, and ADB forwarded to `127.0.0.1:5555`.

### Option 3 — Real Android Phone (`adb` + `scrcpy`)

Enable USB Debugging on your Android phone, connect via USB or Wireless ADB in the **Android VM** app, and click **Mirror**.

---

## Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `Ctrl+R` | Rotate Portrait / Landscape |
| `Ctrl+M` | Toggle Phone-Only Zen mode |
| `Ctrl+K` | Toggle Game Keymapper overlay |
| `F11` | Toggle Fullscreen |
| `Space` | Unlock from Lock Screen |

---

## Project Structure

```text
zeyyphoo/
├── .github/                  # CI workflow, issue & PR templates
├── public/
│   ├── icon.svg              # Custom Zeyyphoo vector icon
│   ├── index.html            # Studio desktop shell
│   ├── styles/               # Main studio, phone chassis & app themes
│   └── js/                   # Phone OS, music engine, games, keymapper, apps
├── scripts/
│   └── setup-android.sh      # Interactive Arch Linux Android setup helper
├── src/
│   ├── main.js               # Electron main process & loopback media server
│   ├── preload.js            # Sandboxed contextBridge IPC API
│   ├── core-api.js           # Unified action dispatcher (IPC + HTTP)
│   ├── web-server.js         # Zero-dependency fallback HTTP server
│   └── backend/
│       ├── config.js         # Persistent XDG config & state store
│       ├── system.js         # Hardware, KVM, BinderFS & tool detector
│       ├── android-engine.js # Waydroid / QEMU-KVM / ADB / scrcpy controller
│       ├── media.js          # Safe media scanner, byte-range stream & wpctl audio
│       ├── keymapper.js      # Keyboard-to-touch coordinate mapper
│       └── doctor.js         # CLI hardware diagnostic tool
├── test/
│   ├── backend.test.js       # Unit & integration tests for backend services
│   └── frontend.test.js      # JS syntax, asset & HTTP range-stream checks
├── install.sh                # Installs ~/.local/bin/zeyyphoo & .desktop entry
├── start.sh                  # Launcher (Electron / --web / --doctor / --setup-android)
└── uninstall.sh              # Removes launcher, icon & .desktop entry
```

---

## Development & Testing

```bash
npm test          # Run unit, integration, syntax & HTTP range tests
npm run doctor    # Run read-only system diagnostic report
npm run web       # Start local HTTP studio server
```

See [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md) for guidelines.

---

## License

Licensed under the [MIT License](LICENSE).
