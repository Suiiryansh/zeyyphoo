# Contributing to Zeyyphoo

Thanks for helping improve **Zeyyphoo**!

## Development Setup

Zeyyphoo has **zero external npm dependencies**. You only need:
- Linux (Wayland or X11)
- Node.js `>= 20`
- Optional: `electron43` (or `electron42`/`electron`), `qemu-system-x86_64`, `waydroid`, `android-tools`, `scrcpy`, `wpctl`

```bash
git clone https://github.com/Suiiryansh/zeyyphoo.git
cd zeyyphoo
npm test
npm run doctor
```

## Coding Conventions

- Keep dependencies at zero unless there is a strong reason.
- Use `execFile` / `spawn` with argument arrays — never interpolate user input into shell strings.
- Validate any filesystem path against allowed media roots (`MediaService.resolveAllowedPath`).
- Keep `src/core-api.js` as the single action router shared by both Electron IPC and `src/web-server.js`.
- Run `npm test` and `bash -n *.sh scripts/*.sh` before opening a pull request.

## Pull Requests

1. Fork the repository and create a feature branch.
2. Add or update tests in `test/` when changing backend or API behavior.
3. Submit a PR describing what changed and how you tested it.
