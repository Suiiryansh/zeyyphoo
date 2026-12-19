(() => {
  const { esc } = window.ZUtil;

  function renderHomeIcons() {
    const grid = document.getElementById('homeAppGrid');
    const dock = document.getElementById('phoneDock');
    if (!grid || !dock) return;

    const dockIds = ['music', 'games', 'store', 'settings'];
    const makeTile = (app) => `
      <button class="app-tile" data-open-app="${esc(app.id)}" title="${esc(app.name)}">
        <div class="app-icon-box" style="background:${app.bg}">${app.icon}</div>
        <span class="app-label">${esc(app.name)}</span>
      </button>
    `;

    grid.innerHTML = window.ZApps.APPS.filter((a) => !dockIds.includes(a.id)).map(makeTile).join('');
    dock.innerHTML = dockIds
      .map((id) => window.ZApps.APPS.find((a) => a.id === id))
      .filter(Boolean)
      .map(makeTile)
      .join('');

    document.querySelectorAll('[data-open-app]').forEach((el) => {
      el.addEventListener('click', (e) => {
        if (e.target.closest('#wmPlayMini')) return;
        openApp(el.dataset.openApp);
      });
    });
  }

  function applyWallpaper(wp) {
    const el = document.getElementById('phoneWallpaper');
    if (!el) return;
    el.className = `phone-wallpaper wp-${wp || 'aurora-pulse'}`;
  }

  function applyFinish(finish) {
    const wrapper = document.getElementById('phoneWrapper');
    if (!wrapper) return;
    wrapper.classList.remove('finish-titanium', 'finish-cyber', 'finish-aurora', 'finish-rose');
    wrapper.classList.add(`finish-${finish || 'titanium'}`);
    document.querySelectorAll('.swatch').forEach((s) => s.classList.toggle('active', s.dataset.finish === finish));
  }

  function applyOrientation(orientation) {
    const wrapper = document.getElementById('phoneWrapper');
    if (!wrapper) return;
    const isLand = orientation === 'landscape';
    wrapper.classList.toggle('orientation-landscape', isLand);
    wrapper.classList.toggle('orientation-portrait', !isLand);
    const badge = document.getElementById('orientationBadge');
    if (badge) badge.textContent = isLand ? 'Landscape' : 'Portrait';
  }

  function openApp(appId) {
    const app = window.ZApps.APPS.find((a) => a.id === appId);
    if (!app) return;
    if (window.ZState.locked) unlock();
    setShade(false);
    setRecents(false);

    window.ZSound.open();
    window.ZState.activeApp = appId;
    window.ZState.recentApps = [appId, ...window.ZState.recentApps.filter((id) => id !== appId)].slice(0, 8);

    document.getElementById('appTitle').textContent = app.name;
    const body = document.getElementById('appBody');
    const extra = document.getElementById('appTopbarExtra');
    window.ZApps.renderApp(appId, body, extra);
    document.getElementById('appViewport').classList.remove('hidden');
  }

  function goHome() {
    window.ZGames.stopActiveGame();
    window.ZSound.back();
    setShade(false);
    setRecents(false);
    window.ZState.activeApp = null;
    document.getElementById('appViewport').classList.add('hidden');
  }

  function goBack() {
    if (window.ZState.shadeOpen) return setShade(false);
    if (window.ZState.recentsOpen) return setRecents(false);
    if (window.ZState.activeApp) return goHome();
    window.ZApi.dispatch('adb:action', { command: 'keyevent', key: 'back' }).catch(() => {});
  }

  function setShade(open) {
    window.ZState.shadeOpen = open;
    document.getElementById('quickShade')?.classList.toggle('hidden', !open);
  }

  function setRecents(open) {
    window.ZState.recentsOpen = open;
    const el = document.getElementById('recentsOverlay');
    if (!el) return;
    el.classList.toggle('hidden', !open);
    if (!open) return;

    const list = document.getElementById('recentsList');
    const items = window.ZState.recentApps;
    if (!items.length) {
      list.innerHTML = `<div class="app-card"><div class="li-sub">No recent apps yet.</div></div>`;
      return;
    }
    list.innerHTML = items
      .map((id) => window.ZApps.APPS.find((a) => a.id === id))
      .filter(Boolean)
      .map((a) => `
        <div class="recent-card" data-rid="${esc(a.id)}">
          <div class="app-icon-box" style="width:40px;height:40px;font-size:18px;background:${a.bg}">${a.icon}</div>
          <div class="li-main"><div class="li-title">${esc(a.name)}</div><div class="li-sub">Tap to resume</div></div>
        </div>
      `)
      .join('');
    list.querySelectorAll('[data-rid]').forEach((c) => c.addEventListener('click', () => openApp(c.dataset.rid)));
  }

  function lock() {
    window.ZState.locked = true;
    setShade(false);
    setRecents(false);
    window.ZSound.lock();
    document.getElementById('lockScreen')?.classList.remove('hidden');
  }

  function unlock() {
    window.ZState.locked = false;
    window.ZSound.unlock();
    document.getElementById('lockScreen')?.classList.add('hidden');
  }

  function updateClocks() {
    const now = new Date();
    const hm = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
    const shortDate = now.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
    const longDate = now.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    set('sbTime', hm);
    set('homeBigTime', hm);
    set('homeBigDate', shortDate);
    set('qsDate', shortDate);
    set('lockClock', hm);
    set('lockDate', longDate);
  }

  function bindShellEvents() {
    document.getElementById('appBackBtn')?.addEventListener('click', goHome);
    document.getElementById('navBack')?.addEventListener('click', goBack);
    document.getElementById('navHome')?.addEventListener('click', goHome);
    document.getElementById('navRecents')?.addEventListener('click', () => setRecents(!window.ZState.recentsOpen));
    document.getElementById('btnClearRecents')?.addEventListener('click', () => {
      window.ZState.recentApps = [];
      setRecents(false);
    });
    document.getElementById('statusBar')?.addEventListener('click', (e) => {
      if (e.target.closest('#dynamicIsland')) return;
      setShade(!window.ZState.shadeOpen);
    });
    document.getElementById('dynamicIsland')?.addEventListener('click', () => {
      openApp('music');
    });
    document.getElementById('shadeCloseHandle')?.addEventListener('click', () => setShade(false));
    document.getElementById('qsOpenSettings')?.addEventListener('click', () => openApp('settings'));
    document.getElementById('btnUnlock')?.addEventListener('click', unlock);
    document.getElementById('hwPower')?.addEventListener('click', () => (window.ZState.locked ? unlock() : lock()));
    document.getElementById('wmPlayMini')?.addEventListener('click', (e) => {
      e.stopPropagation();
      window.ZMusic.togglePlay();
    });
    document.getElementById('smPlay')?.addEventListener('click', () => window.ZMusic.togglePlay());
    document.getElementById('smPrev')?.addEventListener('click', () => window.ZMusic.prev());
    document.getElementById('smNext')?.addEventListener('click', () => window.ZMusic.next());
    document.getElementById('lmPlay')?.addEventListener('click', () => window.ZMusic.togglePlay());

    document.querySelectorAll('.qs-tile').forEach((tile) => {
      tile.addEventListener('click', () => {
        const key = tile.dataset.qs;
        if (key === 'rotate') return window.ZApp.toggleRotate();
        if (key === 'sound') return window.ZApp.adjustVolume(null, true);
        tile.classList.toggle('active');
        window.ZSound.tap();
      });
    });

    document.getElementById('qsBrightness')?.addEventListener('input', (e) => {
      const val = Number(e.target.value) / 100;
      document.getElementById('phoneScreen')?.style.setProperty('--screen-brightness', String(val));
    });

    document.getElementById('qsVolume')?.addEventListener('input', (e) => {
      window.ZApp.adjustVolume(Number(e.target.value) / 100, false);
    });

    // Touch ripple on every click inside phone screen
    document.getElementById('phoneScreen')?.addEventListener('pointerdown', (e) => {
      window.ZUtil.ripple(e.clientX, e.clientY);
    });

    updateClocks();
    setInterval(updateClocks, 15000);
  }

  window.ZPhone = {
    renderHomeIcons,
    applyWallpaper,
    applyFinish,
    applyOrientation,
    openApp,
    goHome,
    goBack,
    setShade,
    setRecents,
    lock,
    unlock,
    bindShellEvents,
  };
})();
