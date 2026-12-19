#!/usr/bin/env bash
set -euo pipefail

SOURCE="${BASH_SOURCE[0]}"
while [ -L "$SOURCE" ]; do
  DIR="$(cd -P "$(dirname "$SOURCE")" && pwd)"
  SOURCE="$(readlink "$SOURCE")"
  [[ "$SOURCE" != /* ]] && SOURCE="$DIR/$SOURCE"
done
APP_DIR="$(cd -P "$(dirname "$SOURCE")" && pwd)"

PORT="${PORT:-43288}"
HOST="${HOST:-127.0.0.1}"
URL="http://${HOST}:${PORT}"
RUNTIME_DIR="${XDG_RUNTIME_DIR:-/tmp}"
PID_FILE="${RUNTIME_DIR}/zeyyphoo-web.pid"
LOG_FILE="${RUNTIME_DIR}/zeyyphoo-web.log"

is_healthy() {
  node -e "fetch('${URL}/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))" >/dev/null 2>&1
}

stop_web() {
  if [ -f "$PID_FILE" ]; then
    PID="$(cat "$PID_FILE" 2>/dev/null || true)"
    if [ -n "${PID:-}" ] && kill -0 "$PID" 2>/dev/null; then
      kill "$PID"
      rm -f "$PID_FILE"
      echo "Stopped Zeyyphoo web server (PID $PID)."
      return 0
    fi
    rm -f "$PID_FILE"
  fi
  echo "Zeyyphoo web server is not running."
}

start_web() {
  if ! is_healthy; then
    PORT="$PORT" HOST="$HOST" setsid node "${APP_DIR}/src/web-server.js" >"$LOG_FILE" 2>&1 < /dev/null &
    echo $! > "$PID_FILE"
    READY=0
    for _ in $(seq 1 30); do
      if is_healthy; then
        READY=1
        break
      fi
      sleep 0.15
    done
    if [ "$READY" -ne 1 ]; then
      echo "Failed to start Zeyyphoo web server on ${URL}. See ${LOG_FILE}" >&2
      exit 1
    fi
  fi
  if [ "${1:-}" != "--no-open" ] && command -v xdg-open >/dev/null 2>&1; then
    nohup xdg-open "${URL}" >/dev/null 2>&1 &
  fi
  echo "Zeyyphoo web studio is running at ${URL}"
}

case "${1:-}" in
  --doctor|doctor)
    exec node "${APP_DIR}/src/backend/doctor.js"
    ;;
  --setup-android|setup)
    exec bash "${APP_DIR}/scripts/setup-android.sh"
    ;;
  --web|web)
    start_web "${2:-}"
    exit 0
    ;;
  --stop|stop)
    stop_web
    exit 0
    ;;
  --status|status)
    if is_healthy; then
      echo "Zeyyphoo web studio is running at ${URL}"
      exit 0
    else
      echo "Zeyyphoo web studio is stopped."
      exit 1
    fi
    ;;
  --help|-h)
    echo "Usage: zeyyphoo [--web [--no-open] | --doctor | --setup-android | --status | --stop]"
    exit 0
    ;;
esac

# Prefer native standalone Electron desktop window
ELECTRON_BIN=""
for candidate in electron43 electron42 electron; do
  if command -v "$candidate" >/dev/null 2>&1; then
    ELECTRON_BIN="$(command -v "$candidate")"
    break
  fi
done

if [ -n "$ELECTRON_BIN" ] && { [ -n "${WAYLAND_DISPLAY:-}" ] || [ -n "${DISPLAY:-}" ]; }; then
  EXTRA_FLAGS=()
  if [ -n "${WAYLAND_DISPLAY:-}" ]; then
    EXTRA_FLAGS+=(--ozone-platform-hint=auto --enable-features=UseOzonePlatform)
  fi
  exec "$ELECTRON_BIN" "${EXTRA_FLAGS[@]}" "$APP_DIR" "$@"
fi

# Fallback to local web studio mode if no desktop display/electron binary
start_web
