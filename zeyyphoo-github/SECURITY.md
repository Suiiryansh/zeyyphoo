# Security Policy

## Security Model

Zeyyphoo is designed to run locally on your Linux desktop with defensive defaults:

- **Electron Hardening**: `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, strict Content Security Policy, and minimal `contextBridge` API (`src/preload.js`).
- **Loopback Media Server**: Binds only to `127.0.0.1` on an ephemeral port with a per-session random token in Electron mode.
- **Path Traversal Protection**: All media/file streaming and listing calls are restricted to explicitly allowed user directories (`~/Music`, `~/Pictures`, `~/Videos`, `~/Downloads`, `~/Documents`, `~/.local/share/zeyyphoo/shared`, and user-added music folders).
- **Safe Process Execution**: External tools (`qemu-system-x86_64`, `waydroid`, `adb`, `scrcpy`, `wpctl`, `grim`, `wl-copy`) are invoked via `execFile`/`spawn` argument arrays with input validation.
- **External URLs**: Only `http://` and `https://` links are permitted to open externally.
- **No Silent Privilege Escalation**: `scripts/setup-android.sh` is purely interactive and never runs `sudo` automatically.

## Reporting a Vulnerability

Please do not open a public issue for security vulnerabilities. Report them privately via GitHub Security Advisories or contact the repository maintainer directly.
