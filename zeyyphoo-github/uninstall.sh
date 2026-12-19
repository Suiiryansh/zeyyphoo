#!/usr/bin/env bash
set -euo pipefail

BIN_DIR="${HOME}/.local/bin"
APPS_DIR="${HOME}/.local/share/applications"
ICON_DIR="${HOME}/.local/share/icons/hicolor/scalable/apps"

rm -f "${BIN_DIR}/zeyyphoo" "${APPS_DIR}/zeyyphoo.desktop" "${ICON_DIR}/zeyyphoo.svg"

if command -v update-desktop-database >/dev/null 2>&1; then
  update-desktop-database "$APPS_DIR" >/dev/null 2>&1 || true
fi

echo "Uninstalled Zeyyphoo launcher, desktop entry, and icon."
echo "Your saved music playlists, notes, APK vault, and VM disks in ~/.local/share/zeyyphoo were kept."
