(() => {
  const isElectron = Boolean(window.zeyyphoo && window.zeyyphoo.isElectron);
  let mediaInfo = { baseUrl: '', token: '' };

  async function initMediaInfo() {
    if (isElectron && window.zeyyphoo.getMediaInfo) {
      try {
        mediaInfo = await window.zeyyphoo.getMediaInfo();
      } catch {
        mediaInfo = { baseUrl: '', token: '' };
      }
    }
  }

  async function dispatch(action, payload = {}) {
    if (isElectron) {
      return window.zeyyphoo.dispatch(action, payload);
    }
    const res = await fetch('/api/dispatch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, payload }),
    });
    return res.json();
  }

  async function pickFile(options = {}) {
    if (isElectron && window.zeyyphoo.pickFile) {
      return window.zeyyphoo.pickFile(options);
    }
    return { canceled: true, paths: [], webFallback: true };
  }

  function mediaUrl(filePath) {
    if (!filePath) return '';
    if (isElectron && mediaInfo.baseUrl) {
      return `${mediaInfo.baseUrl}/media?token=${encodeURIComponent(mediaInfo.token)}&path=${encodeURIComponent(filePath)}`;
    }
    return `/media?path=${encodeURIComponent(filePath)}`;
  }

  function onEvent(cb) {
    if (isElectron && window.zeyyphoo.onEvent) {
      return window.zeyyphoo.onEvent(cb);
    }
    return () => {};
  }

  function windowAction(action) {
    if (isElectron && window.zeyyphoo.windowAction) {
      return window.zeyyphoo.windowAction(action);
    }
    if (action === 'toggleFullscreen') {
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      else document.documentElement.requestFullscreen().catch(() => {});
    }
    return Promise.resolve({ ok: true });
  }

  window.ZApi = { isElectron, initMediaInfo, dispatch, pickFile, mediaUrl, onEvent, windowAction };
})();
