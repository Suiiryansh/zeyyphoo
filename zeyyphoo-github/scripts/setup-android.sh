#!/usr/bin/env bash
set -euo pipefail

echo "╔══════════════════════════════════════════════════╗"
echo "║          Zeyyphoo Android Setup Helper           ║"
echo "╚══════════════════════════════════════════════════╝"
echo
echo "Your Arch Linux kernel already includes Rust BinderFS (nodev binder) and /dev/kvm!"
echo "Choose what you want to set up:"
echo
echo "  1) Install Waydroid + ADB + scrcpy (Best FPS for Android games & apps, lighter disk)"
echo "  2) Create a dynamic 12 GB QEMU/KVM Android VM disk (for BlissOS / Android-x86 ISO)"
echo "  3) Install ADB + scrcpy only (mirror your real Android phone)"
echo "  4) Run Zeyyphoo System Doctor"
echo "  5) Exit"
echo

read -r -p "Select [1-5]: " CHOICE

install_aur() {
  if command -v paru >/dev/null 2>&1; then
    paru -S --needed "$@"
  elif command -v yay >/dev/null 2>&1; then
    yay -S --needed "$@"
  else
    echo "Please install paru/yay or install these packages manually: $*"
    exit 1
  fi
}

case "$CHOICE" in
  1)
    echo "Installing waydroid, android-tools (adb), and scrcpy..."
    install_aur waydroid android-tools scrcpy
    echo
    echo "Initializing Waydroid with Google Apps (Play Store / games support)..."
    echo "Tip: Use '-s VANILLA' instead of '-s GAPPS' if you want a smaller image without Google Play."
    read -r -p "Install with Google Play Store (GAPPS)? [Y/n]: " GAPPS
    if [[ "${GAPPS:-Y}" =~ ^[Nn]$ ]]; then
      sudo waydroid init -s VANILLA
    else
      sudo waydroid init -s GAPPS
    fi
    sudo systemctl enable --now waydroid-container
    echo
    echo "Done! Open 'zeyyphoo', select the Waydroid engine, and click Boot / Launch!"
    ;;
  2)
    VM_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/zeyyphoo/vm"
    mkdir -p "$VM_DIR"
    DISK="$VM_DIR/zeyyphoo-android.qcow2"
    if [ -f "$DISK" ]; then
      echo "Disk already exists at: $DISK"
    else
      read -r -p "Disk size in GB [12]: " SIZE
      SIZE="${SIZE:-12}"
      qemu-img create -f qcow2 "$DISK" "${SIZE}G"
      echo "Created dynamic ${SIZE}G Android VM disk: $DISK"
    fi
    echo
    echo "Next step: Download a BlissOS (Android 13/14) or Android-x86 ISO from https://blissos.org/"
    echo "Then open 'zeyyphoo' -> QEMU VM -> Pick ISO -> Boot / Launch!"
    ;;
  3)
    sudo pacman -S --needed android-tools scrcpy
    echo "Done! Enable USB Debugging on your phone and click Mirror in Zeyyphoo."
    ;;
  4)
    node "$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)/src/backend/doctor.js"
    ;;
  *)
    echo "Exiting."
    ;;
esac
