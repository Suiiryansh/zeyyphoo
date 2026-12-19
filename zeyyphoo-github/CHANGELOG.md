# Changelog

All notable changes to **Zeyyphoo** are documented here.

## [1.0.0] - 2026-12-19

### Added
- Interactive titanium smartphone chassis with Lock Screen, Home Screen widgets, Dynamic Island, Notification Shade & Quick Settings, Recents switcher, Portrait/Landscape rotation, Phone-Only Zen mode, 4 finishes, and 5 wallpapers.
- Android Engine orchestrator supporting **Waydroid**, **QEMU/KVM** (VirtIO-GPU GL / Rutabaga, PipeWire audio, UEFI OVMF, dynamic `.qcow2` disk creation, ADB port forwarding), **ADB**, and **scrcpy**.
- Local **Zeyyphoo Music** player with HTTP `206` byte-range streaming, dual spectrum visualizer, shuffle/repeat, drag-and-drop playback, custom live radio streams, and PipeWire volume sync.
- Built-in offline arcade games (**Snake Neon**, **2048 Pulse**, **Brick Breaker**, **Flappy Orb**) with persistent high scores.
- Drag-and-drop keyboard-to-touch **Game Keymapper** with WASD/FPS and Racing presets.
- Built-in apps: APK Hub/Vault, Android VM Manager, Shared File Manager, Gallery, Capture (`grim` / ADB `screencap`), ADB Shell, Study Focus Timer, Notes, Calculator, Web Apps Hub, and Settings.
- Electron main/preload shell (`electron43`), zero-dependency `--web` HTTP server fallback, CLI System Doctor (`--doctor`), and interactive Arch Linux Android setup script (`scripts/setup-android.sh`).
- Automated test suite (`node --test`) and GitHub Actions CI workflow.
