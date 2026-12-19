#!/usr/bin/env bash
set -euo pipefail

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BIN_DIR="${HOME}/.local/bin"
APPS_DIR="${HOME}/.local/share/applications"
ICON_DIR="${HOME}/.local/share/icons/hicolor/scalable/apps"
DATA_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/zeyyphoo"

mkdir -p "$BIN_DIR" "$APPS_DIR" "$ICON_DIR" \
  "$DATA_DIR/shared/apks" \
  "$DATA_DIR/shared/screenshots" \
  "$DATA_DIR/vm" \
  "$DATA_DIR/logs"

chmod +x "${APP_DIR}/start.sh" "${APP_DIR}/install.sh" "${APP_DIR}/uninstall.sh" \
  "${APP_DIR}/scripts/setup-android.sh" "${APP_DIR}/src/backend/doctor.js"

ln -sf "${APP_DIR}/start.sh" "${BIN_DIR}/zeyyphoo"
cp "${APP_DIR}/public/icon.svg" "${ICON_DIR}/zeyyphoo.svg"

cat > "${APPS_DIR}/zeyyphoo.desktop" <<EOF
[Desktop Entry]
Version=1.0
Type=Application
Name=Zeyyphoo
GenericName=Virtual Android Phone & Music Studio
Comment=Control a full virtual mobile phone on Linux — run Android apps & games (Waydroid/QEMU-KVM/ADB) and play music
Exec=${BIN_DIR}/zeyyphoo
Icon=zeyyphoo
Terminal=false
Categories=Utility;Emulator;AudioVideo;Game;
Keywords=android;phone;vm;waydroid;qemu;emulator;games;music;zeyyphoo;
StartupNotify=true
StartupWMClass=zeyyphoo
EOF

if command -v update-desktop-database >/dev/null 2>&1; then
  update-desktop-database "$APPS_DIR" >/dev/null 2>&1 || true
fi

echo "Installed Zeyyphoo:"
echo "  Command:       ${BIN_DIR}/zeyyphoo"
echo "  Desktop entry: ${APPS_DIR}/zeyyphoo.desktop"
echo "  Icon:          ${ICON_DIR}/zeyyphoo.svg"
echo "  Shared Vault:  ${DATA_DIR}/shared"
