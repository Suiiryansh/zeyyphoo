(() => {
  const listeners = new Set();

  window.ZState = {
    config: null,
    store: null,
    status: null,
    paths: null,
    music: { tracks: [], folders: [], streams: [] },
    gallery: [],
    apks: [],
    vmImages: { isos: [], disks: [] },
    keymaps: { keymaps: {}, activeKeymapId: 'default_fps' },
    volume: { available: false, volume: 0.75, muted: false },
    activeApp: null,
    recentApps: [],
    locked: false,
    shadeOpen: false,
    recentsOpen: false,
    keymapperVisible: false,
    keymapperEditing: false,
    currentFocusText: 'Focus Ready',
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    emit(topic) {
      for (const fn of listeners) {
        try {
          fn(topic, this);
        } catch {
          // ignore
        }
      }
    },
  };

  window.ZUtil = {
    esc(value) {
      return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    },
    formatTime(seconds) {
      const s = Math.max(0, Math.floor(Number(seconds) || 0));
      const m = Math.floor(s / 60);
      const r = s % 60;
      return `${m}:${String(r).padStart(2, '0')}`;
    },
    formatBytes(bytes) {
      const n = Number(bytes) || 0;
      if (n < 1024) return `${n} B`;
      if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
      if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
      return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`;
    },
    toast(message, kind = 'info', duration = 3000) {
      const stack = document.getElementById('toastStack');
      if (!stack) return;
      const el = document.createElement('div');
      el.className = `toast ${kind}`;
      el.textContent = message;
      stack.appendChild(el);
      setTimeout(() => {
        el.style.opacity = '0';
        el.style.transform = 'translateY(8px)';
        el.style.transition = 'all 0.2s ease';
        setTimeout(() => el.remove(), 220);
      }, duration);
    },
    ripple(x, y) {
      const layer = document.getElementById('touchRippleLayer');
      if (!layer) return;
      const rect = layer.getBoundingClientRect();
      const dot = document.createElement('div');
      dot.className = 'touch-ripple';
      dot.style.left = `${x - rect.left}px`;
      dot.style.top = `${y - rect.top}px`;
      layer.appendChild(dot);
      setTimeout(() => dot.remove(), 460);
    },
  };
})();
