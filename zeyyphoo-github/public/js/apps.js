(() => {
  const { esc, toast, formatBytes, formatTime } = window.ZUtil;

  let focusTimerId = null;
  let focusRemaining = 25 * 60;
  let focusRunning = false;
  let focusMode = 'Study';

  const APPS = [
    { id: 'music', name: 'Music', icon: '🎵', bg: 'linear-gradient(135deg,#06b6d4,#6366f1)' },
    { id: 'games', name: 'Games', icon: '🎮', bg: 'linear-gradient(135deg,#8b5cf6,#ec4899)' },
    { id: 'store', name: 'APK Hub', icon: '🛍️', bg: 'linear-gradient(135deg,#10b981,#06b6d4)' },
    { id: 'vm', name: 'Android VM', icon: '🤖', bg: 'linear-gradient(135deg,#22c55e,#15803d)' },
    { id: 'files', name: 'Files', icon: '📁', bg: 'linear-gradient(135deg,#f59e0b,#ea580c)' },
    { id: 'gallery', name: 'Gallery', icon: '🖼️', bg: 'linear-gradient(135deg,#ec4899,#a855f7)' },
    { id: 'camera', name: 'Capture', icon: '📸', bg: 'linear-gradient(135deg,#334155,#0f172a)' },
    { id: 'shell', name: 'ADB Shell', icon: '⌘', bg: 'linear-gradient(135deg,#0f172a,#1e293b)' },
    { id: 'clock', name: 'Study Timer', icon: '⏱️', bg: 'linear-gradient(135deg,#3b82f6,#4f46e5)' },
    { id: 'calc', name: 'Calculator', icon: '🧮', bg: 'linear-gradient(135deg,#64748b,#334155)' },
    { id: 'notes', name: 'Notes', icon: '📝', bg: 'linear-gradient(135deg,#eab308,#ca8a04)' },
    { id: 'webapps', name: 'Web Apps', icon: '🌐', bg: 'linear-gradient(135deg,#0ea5e9,#2563eb)' },
    { id: 'settings', name: 'Settings', icon: '⚙️', bg: 'linear-gradient(135deg,#475569,#1e293b)' },
  ];

  function renderMusicApp(body, extra) {
    extra.innerHTML = `<button class="mini-link" id="maAddFolder">+ Folder</button>`;
    const { tracks = [], streams = [] } = window.ZState.music || {};
    let tab = 'local';

    function draw() {
      const cur = window.ZMusic.player.current;
      body.innerHTML = `
        <div class="music-hero">
          <div class="music-big-art">${cur?.source === 'stream' ? '📻' : '🎵'}</div>
          <div class="music-hero-title" id="musicHeroTitle">${esc(cur?.title || 'Zeyyphoo Music')}</div>
          <div class="music-hero-artist" id="musicHeroArtist">${esc(cur?.artist || 'Local Library & Radio')}</div>
          <canvas id="musicAppViz" class="music-viz-big" width="280" height="46"></canvas>
          <input type="range" id="musicAppSeek" min="0" max="100" value="0">
          <div class="md-times"><span id="musicCurTime">0:00</span><span id="musicDurTime">${cur?.source === 'stream' ? 'LIVE' : '0:00'}</span></div>
          <div class="md-controls" style="justify-content:center; gap:14px;">
            <button class="icon-btn" id="musicBigPrev">⏮</button>
            <button class="btn-play-circle" id="musicBigPlay">${window.ZMusic.player.playing ? '⏸' : '▶'}</button>
            <button class="icon-btn" id="musicBigNext">⏭</button>
          </div>
        </div>
        <div class="app-tabs">
          <button class="app-tab ${tab === 'local' ? 'active' : ''}" data-mt="local">My Songs (${tracks.length})</button>
          <button class="app-tab ${tab === 'radio' ? 'active' : ''}" data-mt="radio">Live Radio (${streams.length})</button>
        </div>
        <div id="musicList"></div>
      `;

      body.querySelectorAll('[data-mt]').forEach((b) => b.addEventListener('click', () => { tab = b.dataset.mt; draw(); }));
      body.querySelector('#musicBigPrev').addEventListener('click', () => window.ZMusic.prev());
      body.querySelector('#musicBigPlay').addEventListener('click', () => window.ZMusic.togglePlay());
      body.querySelector('#musicBigNext').addEventListener('click', () => window.ZMusic.next());
      body.querySelector('#musicAppSeek').addEventListener('input', (e) => window.ZMusic.seekPercent(e.target.value));

      const list = body.querySelector('#musicList');
      if (tab === 'local') {
        if (!tracks.length) {
          list.innerHTML = `
            <div class="app-card" style="text-align:center;">
              <div style="font-size:24px;margin-bottom:5px;">🎧</div>
              <div class="li-title">No local songs found yet</div>
              <div class="li-sub" style="margin:4px 0 10px;">Drop MP3/FLAC/OGG/WAV onto the phone or put songs in <code>~/Music</code></div>
              <button class="btn-primary btn-sm" id="btnPickLocalSongs">Browse Audio Folder</button>
            </div>
          `;
          list.querySelector('#btnPickLocalSongs')?.addEventListener('click', () => window.ZApp.addMusicFolderFlow());
        } else {
          list.innerHTML = tracks.map((t) => `
            <div class="list-item ${cur?.id === t.id ? 'active' : ''}" data-tid="${esc(t.id)}">
              <span class="li-ico">🎵</span>
              <div class="li-main">
                <div class="li-title">${esc(t.title)}</div>
                <div class="li-sub">${esc(t.artist)} • ${esc(t.ext.toUpperCase())}</div>
              </div>
              <span class="li-sub">${formatBytes(t.sizeBytes)}</span>
            </div>
          `).join('');
          list.querySelectorAll('[data-tid]').forEach((el) => {
            el.addEventListener('click', () => {
              const t = tracks.find((item) => item.id === el.dataset.tid);
              if (t) window.ZMusic.playTrack({ ...t, source: 'local' });
            });
          });
        }
      } else {
        list.innerHTML = `
          ${streams.map((s) => `
            <div class="list-item ${cur?.id === s.id ? 'active' : ''}" data-sid="${esc(s.id)}">
              <span class="li-ico">📻</span>
              <div class="li-main">
                <div class="li-title">${esc(s.title)}</div>
                <div class="li-sub">${esc(s.artist)}</div>
              </div>
              <span class="badge badge-cyan">LIVE</span>
            </div>
          `).join('')}
          <div class="app-card" style="margin-top:8px;">
            <div class="li-title" style="margin-bottom:6px;">Add Stream URL</div>
            <input class="app-input" id="radioTitleIn" placeholder="Station name" style="margin-bottom:5px;">
            <input class="app-input" id="radioUrlIn" placeholder="https://stream.example/radio.mp3" style="margin-bottom:6px;">
            <button class="btn-primary btn-sm" id="btnAddRadio" style="width:100%;">Save Radio Station</button>
          </div>
        `;
        list.querySelectorAll('[data-sid]').forEach((el) => {
          el.addEventListener('click', () => {
            const s = streams.find((item) => item.id === el.dataset.sid);
            if (s) window.ZMusic.playTrack({ ...s, source: 'stream' });
          });
        });
        list.querySelector('#btnAddRadio')?.addEventListener('click', async () => {
          const title = list.querySelector('#radioTitleIn').value.trim();
          const url = list.querySelector('#radioUrlIn').value.trim();
          const res = await window.ZApi.dispatch('radio:add', { title, url });
          if (res.ok) {
            window.ZState.music.streams = res.streams;
            toast('Added radio stream!', 'success');
            draw();
          } else {
            toast(res.error || 'Invalid stream URL', 'error');
          }
        });
      }
    }

    extra.querySelector('#maAddFolder')?.addEventListener('click', () => window.ZApp.addMusicFolderFlow());
    draw();
  }

  function renderGamesApp(body, extra) {
    extra.innerHTML = `<button class="mini-link" id="gaKeymap">Keymap</button>`;
    extra.querySelector('#gaKeymap').addEventListener('click', () => window.ZKeymapper.toggle());

    function drawHub() {
      window.ZGames.stopActiveGame();
      const s = window.ZState.store?.highScores || {};
      body.innerHTML = `
        <div class="app-section-title" style="margin-top:0;">Instant Study-Break Arcade</div>
        <div class="game-grid">
          <button class="game-tile" data-game="snake">
            <div class="game-tile-ico">🐍</div>
            <div class="game-tile-name">Snake Neon</div>
            <div class="game-tile-sub">Best: ${s.snake || 0}</div>
          </button>
          <button class="game-tile" data-game="g2048">
            <div class="game-tile-ico">🔢</div>
            <div class="game-tile-name">2048 Pulse</div>
            <div class="game-tile-sub">Best: ${s.g2048 || 0}</div>
          </button>
          <button class="game-tile" data-game="brick">
            <div class="game-tile-ico">🧱</div>
            <div class="game-tile-name">Brick Breaker</div>
            <div class="game-tile-sub">Best: ${s.brick || 0}</div>
          </button>
          <button class="game-tile" data-game="flappy">
            <div class="game-tile-ico">🌀</div>
            <div class="game-tile-name">Flappy Orb</div>
            <div class="game-tile-sub">Best: ${s.flappy || 0}</div>
          </button>
        </div>

        <div class="app-section-title">Full Android Games (Waydroid / QEMU / ADB)</div>
        <div class="app-card">
          <div class="li-title">Play BGMI, Free Fire, Minecraft, Clash, Roblox &amp; any APK</div>
          <div class="li-sub" style="margin:4px 0 9px;">Connect Waydroid or boot an Android-x86/BlissOS QEMU VM, then launch games with your Zeyyphoo WASD Keymapper!</div>
          <div class="power-row">
            <button class="btn-primary btn-sm flex-1" id="gaOpenAndroid">Launch Android</button>
            <button class="btn-ghost btn-sm flex-1" id="gaOpenStore">Install APK</button>
          </div>
        </div>
        <div id="gaInstalledList"></div>
      `;

      body.querySelectorAll('[data-game]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const g = btn.dataset.game;
          body.innerHTML = `<button class="mini-link" id="gaBackHub" style="margin-bottom:6px;">← All Games</button><div id="gaCanvasHost"></div>`;
          body.querySelector('#gaBackHub').addEventListener('click', drawHub);
          const host = body.querySelector('#gaCanvasHost');
          if (g === 'snake') window.ZGames.mountSnake(host);
          if (g === 'g2048') window.ZGames.mount2048(host);
          if (g === 'brick') window.ZGames.mountBrickBreaker(host);
          if (g === 'flappy') window.ZGames.mountFlappy(host);
        });
      });

      body.querySelector('#gaOpenAndroid').addEventListener('click', () => window.ZApp.startActiveEngine());
      body.querySelector('#gaOpenStore').addEventListener('click', () => window.ZPhone.openApp('store'));
    }

    drawHub();
  }

  function renderStoreApp(body) {
    const apks = window.ZState.apks || [];
    const catalog = [
      { name: 'F-Droid', desc: 'Open-source Android app store', url: 'https://f-droid.org/' },
      { name: 'Aurora Store', desc: 'Download Play Store apps & games cleanly', url: 'https://auroraoss.com/' },
      { name: 'Bliss OS (Android VM ISO)', desc: 'Android 13/14 x86_64 for QEMU/KVM', url: 'https://blissos.org/' },
      { name: 'Waydroid Docs', desc: 'Native Linux Android container guide', url: 'https://docs.waydro.id/' },
    ];

    body.innerHTML = `
      <div class="app-card">
        <div class="li-title">Install Any Android App (.apk / .xapk)</div>
        <div class="li-sub" style="margin:4px 0 9px;">APKs are saved in your Zeyyphoo APK Vault and installed via Waydroid or ADB.</div>
        <button class="btn-primary btn-sm" id="stPickApk" style="width:100%;">+ Browse &amp; Install APK</button>
      </div>

      <div class="app-section-title">Your APK Vault (${apks.length})</div>
      ${apks.length ? apks.map((a) => `
        <div class="list-item" data-apk="${esc(a.path)}">
          <span class="li-ico">📦</span>
          <div class="li-main">
            <div class="li-title">${esc(a.name)}</div>
            <div class="li-sub">${a.sizeMb} MB</div>
          </div>
          <button class="btn-ghost btn-sm">Install</button>
        </div>
      `).join('') : `<div class="app-card"><div class="li-sub">No .apk files found yet in Downloads or APK Vault.</div></div>`}

      <div class="app-section-title">Trusted Stores &amp; Android OS Images</div>
      ${catalog.map((c) => `
        <div class="list-item" data-url="${esc(c.url)}">
          <span class="li-ico">🌐</span>
          <div class="li-main">
            <div class="li-title">${esc(c.name)}</div>
            <div class="li-sub">${esc(c.desc)}</div>
          </div>
          <span class="mini-link">Open</span>
        </div>
      `).join('')}
    `;

    body.querySelector('#stPickApk').addEventListener('click', () => window.ZApp.pickAndInstallApk());
    body.querySelectorAll('[data-apk]').forEach((el) => {
      el.addEventListener('click', () => window.ZApp.installApkPath(el.dataset.apk));
    });
    body.querySelectorAll('[data-url]').forEach((el) => {
      el.addEventListener('click', () => window.ZApi.dispatch('external:open', { url: el.dataset.url }));
    });
  }

  function renderVmApp(body) {
    const status = window.ZState.status || {};
    const cfg = window.ZState.config || {};
    const vm = cfg.vm || {};
    body.innerHTML = `
      <div class="app-card">
        <div class="app-row" style="justify-content:space-between;">
          <div>
            <div class="li-title">QEMU / KVM Android VM</div>
            <div class="li-sub">State: ${esc(status.qemu?.state || 'stopped')} • KVM: ${status.system?.kvm?.writable ? 'Ready' : 'No'}</div>
          </div>
          <span class="badge">${status.system?.kvm?.writable ? 'HW ACCEL' : 'SW'}</span>
        </div>
        <div class="power-row" style="margin-top:9px;">
          <button class="btn-primary btn-sm flex-1" id="vmAppStart">Boot VM</button>
          <button class="btn-ghost btn-sm" id="vmAppStop">Stop</button>
        </div>
      </div>

      <div class="app-card">
        <div class="li-title" style="margin-bottom:6px;">Android Disk &amp; ISO</div>
        <div class="li-sub" style="margin-bottom:6px;">ISO: ${esc(vm.isoPath || '(none)')}</div>
        <div class="li-sub" style="margin-bottom:8px;">Disk: ${esc(vm.diskPath || '(none)')}</div>
        <div class="power-row">
          <button class="btn-ghost btn-sm flex-1" id="vmAppIso">Pick ISO</button>
          <button class="btn-ghost btn-sm flex-1" id="vmAppDisk">Create ${vm.diskGb || 12}G Disk</button>
        </div>
      </div>

      <div class="app-card">
        <div class="li-title" style="margin-bottom:6px;">Waydroid Native Container</div>
        <div class="li-sub" style="margin-bottom:8px;">${status.waydroid?.installed ? (status.waydroid.running ? 'RUNNING' : 'Installed (stopped)') : 'Not installed yet — BinderFS is ready on your kernel!'}</div>
        <div class="power-row">
          <button class="btn-ghost btn-sm flex-1" id="vmWdUi">Show UI</button>
          <button class="btn-ghost btn-sm flex-1" id="vmSetupBtn">Setup Guide</button>
        </div>
      </div>

      <div class="app-card">
        <div class="li-title" style="margin-bottom:6px;">Wireless ADB Connect</div>
        <div class="app-row">
          <input class="app-input" id="vmAdbTarget" value="${esc(cfg.adb?.lastTarget || `127.0.0.1:${vm.adbPort || 5555}`)}" placeholder="192.168.1.x:5555">
          <button class="btn-primary btn-sm" id="vmAdbBtn">Link</button>
        </div>
      </div>
    `;
    body.querySelector('#vmAppStart').addEventListener('click', () => window.ZApp.startQemuFlow());
    body.querySelector('#vmAppStop').addEventListener('click', async () => { await window.ZApi.dispatch('vm:stop'); window.ZApp.refreshStatus(); });
    body.querySelector('#vmAppIso').addEventListener('click', () => window.ZApp.pickIsoFlow());
    body.querySelector('#vmAppDisk').addEventListener('click', () => window.ZApp.createDiskFlow());
    body.querySelector('#vmWdUi').addEventListener('click', async () => {
      const res = await window.ZApi.dispatch('waydroid:action', { command: 'show-ui' });
      toast(res.message || res.error || 'Done', res.ok ? 'success' : 'error');
    });
    body.querySelector('#vmSetupBtn').addEventListener('click', () => window.ZApp.openSetupModal());
    body.querySelector('#vmAdbBtn').addEventListener('click', async () => {
      const target = body.querySelector('#vmAdbTarget').value.trim();
      const res = await window.ZApi.dispatch('adb:connect', { target });
      toast(res.output || res.error || 'Done', res.ok ? 'success' : 'error');
      window.ZApp.refreshStatus();
    });
  }

  async function renderFilesApp(body) {
    let root = 'shared';
    let subPath = '';

    async function load() {
      const res = await window.ZApi.dispatch('files:list', { root, subPath });
      const entries = res.entries || [];
      body.innerHTML = `
        <div class="app-tabs" style="flex-wrap:wrap;">
          ${['shared', 'music', 'pictures', 'downloads', 'apks'].map((k) => `<button class="app-tab ${root === k ? 'active' : ''}" data-root="${k}">${k}</button>`).join('')}
        </div>
        <div class="app-row" style="justify-content:space-between;margin-bottom:8px;">
          <span class="li-sub">/${esc(root)}/${esc(subPath)}</span>
          <button class="mini-link" id="flOpenNative">Open Folder</button>
        </div>
        ${subPath ? `<div class="list-item" id="flUp"><span class="li-ico">⬆️</span><div class="li-title">.. Parent Folder</div></div>` : ''}
        ${entries.length ? entries.map((e) => {
          const ico = e.kind === 'dir' ? '📁' : e.kind === 'audio' ? '🎵' : e.kind === 'image' ? '🖼️' : e.kind === 'apk' ? '📦' : '📄';
          return `<div class="list-item" data-idx="${entries.indexOf(e)}">
            <span class="li-ico">${ico}</span>
            <div class="li-main">
              <div class="li-title">${esc(e.name)}</div>
              <div class="li-sub">${e.kind === 'dir' ? 'Folder' : formatBytes(e.sizeBytes)}</div>
            </div>
          </div>`;
        }).join('') : `<div class="app-card"><div class="li-sub">Folder is empty.</div></div>`}
      `;

      body.querySelectorAll('[data-root]').forEach((b) => b.addEventListener('click', () => { root = b.dataset.root; subPath = ''; load(); }));
      body.querySelector('#flOpenNative').addEventListener('click', () => window.ZApi.dispatch('files:openFolder', { target: root }));
      body.querySelector('#flUp')?.addEventListener('click', () => {
        subPath = subPath.split('/').slice(0, -1).join('/');
        load();
      });
      body.querySelectorAll('[data-idx]').forEach((el) => {
        el.addEventListener('click', () => {
          const e = entries[Number(el.dataset.idx)];
          if (e.kind === 'dir') {
            subPath = subPath ? `${subPath}/${e.name}` : e.name;
            load();
          } else if (e.kind === 'audio') {
            window.ZMusic.playTrack({ id: e.path, title: e.name, artist: root, path: e.path, source: 'local' });
          } else if (e.kind === 'apk') {
            window.ZApp.installApkPath(e.path);
          } else {
            toast(`${e.name} (${formatBytes(e.sizeBytes)})`, 'info');
          }
        });
      });
    }
    load();
  }

  async function renderGalleryApp(body) {
    const res = await window.ZApi.dispatch('gallery:scan');
    const items = res.items || [];
    window.ZState.gallery = items;

    if (!items.length) {
      body.innerHTML = `<div class="app-card" style="text-align:center;"><div style="font-size:28px;">🖼️</div><div class="li-title">No photos yet</div><div class="li-sub" style="margin-top:4px;">Take a snap with Capture or save images in ~/Pictures.</div></div>`;
      return;
    }

    body.innerHTML = `
      <div class="gallery-grid">
        ${items.slice(0, 60).map((it, idx) => `<div class="gallery-thumb" data-gidx="${idx}" title="${esc(it.name)}"><img src="${window.ZApi.mediaUrl(it.path)}" alt="${esc(it.name)}" loading="lazy"></div>`).join('')}
      </div>
    `;
    body.querySelectorAll('[data-gidx]').forEach((el) => {
      el.addEventListener('click', () => {
        const item = items[Number(el.dataset.gidx)];
        body.innerHTML = `
          <button class="mini-link" id="galBack" style="margin-bottom:8px;">← Back to Gallery</button>
          <img src="${window.ZApi.mediaUrl(item.path)}" style="width:100%;border-radius:12px;border:1px solid rgba(255,255,255,0.14);" alt="${esc(item.name)}">
          <div class="li-sub" style="margin-top:8px;">${esc(item.name)} • ${formatBytes(item.sizeBytes)}</div>
        `;
        body.querySelector('#galBack').addEventListener('click', () => renderGalleryApp(body));
      });
    });
  }

  function renderCameraApp(body) {
    body.innerHTML = `
      <div class="app-card" style="text-align:center;padding:24px 14px;">
        <div style="font-size:48px;margin-bottom:10px;">📸</div>
        <div class="li-title" style="font-size:14px;">Zeyyphoo Capture</div>
        <div class="li-sub" style="margin:6px 0 14px;">Capture your connected Android VM (ADB), or capture your Hyprland Linux desktop straight to Gallery!</div>
        <div style="display:grid;gap:8px;">
          <button class="btn-primary" id="capDesktop">Capture Linux Screen (grim)</button>
          <button class="btn-ghost" id="capAdb">Capture Android Screen (ADB)</button>
          <button class="btn-ghost" id="capOpenFolder">Open Screenshots Folder</button>
        </div>
      </div>
    `;
    body.querySelector('#capDesktop').addEventListener('click', async () => {
      window.ZSound.shutter();
      const res = await window.ZApi.dispatch('capture:desktop');
      toast(res.ok ? `Saved ${res.name}` : (res.error || 'Capture failed'), res.ok ? 'success' : 'error');
    });
    body.querySelector('#capAdb').addEventListener('click', async () => {
      window.ZSound.shutter();
      const res = await window.ZApi.dispatch('adb:action', { command: 'screenshot' });
      toast(res.ok ? `Saved ${res.name}` : (res.error || 'No ADB device connected'), res.ok ? 'success' : 'error');
    });
    body.querySelector('#capOpenFolder').addEventListener('click', () => window.ZApi.dispatch('files:openFolder', { target: 'screenshots' }));
  }

  function renderShellApp(body) {
    body.innerHTML = `
      <div class="shell-out" id="shellOut">Zeyyphoo ADB &amp; Engine Shell\nType an Android shell command (e.g., getprop ro.build.version.release, wm size, pm list packages -3)\n</div>
      <div class="app-row">
        <input class="app-input" id="shellCmd" placeholder="getprop ro.product.model">
        <button class="btn-primary btn-sm" id="shellRun">Run</button>
      </div>
      <div class="dpad-row" style="margin-top:8px;flex-wrap:wrap;">
        <button class="btn-ghost btn-sm" data-quick="getprop ro.build.version.release">Android Ver</button>
        <button class="btn-ghost btn-sm" data-quick="wm size">Screen</button>
        <button class="btn-ghost btn-sm" data-quick="dumpsys battery">Battery</button>
      </div>
    `;
    const out = body.querySelector('#shellOut');
    const inp = body.querySelector('#shellCmd');
    async function run(cmd) {
      if (!cmd) return;
      out.textContent += `\n$ ${cmd}\n`;
      const res = await window.ZApi.dispatch('adb:action', { command: 'shell', shellCommand: cmd });
      out.textContent += `${res.ok ? (res.output || '(ok)') : (res.error || 'Failed')}\n`;
      out.scrollTop = out.scrollHeight;
    }
    body.querySelector('#shellRun').addEventListener('click', () => { run(inp.value.trim()); inp.value = ''; });
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { run(inp.value.trim()); inp.value = ''; } });
    body.querySelectorAll('[data-quick]').forEach((b) => b.addEventListener('click', () => run(b.dataset.quick)));
  }

  function renderClockApp(body) {
    function draw() {
      body.innerHTML = `
        <div class="app-card" style="text-align:center;">
          <div class="li-sub">${esc(focusMode)} Session</div>
          <div class="timer-face" id="timerFace">${formatTime(focusRemaining)}</div>
          <div class="app-tabs" style="margin-bottom:10px;">
            <button class="app-tab ${focusMode === 'Study' ? 'active' : ''}" data-preset="1500" data-label="Study">25m Study</button>
            <button class="app-tab ${focusMode === 'Deep' ? 'active' : ''}" data-preset="3000" data-label="Deep">50m Deep</button>
            <button class="app-tab ${focusMode === 'Break' ? 'active' : ''}" data-preset="300" data-label="Break">5m Break</button>
          </div>
          <div class="power-row">
            <button class="btn-primary flex-1" id="tmToggle">${focusRunning ? 'Pause' : 'Start'}</button>
            <button class="btn-ghost" id="tmReset">Reset</button>
          </div>
        </div>
        <div class="app-card">
          <div class="li-title">Tip while studying</div>
          <div class="li-sub" style="margin-top:4px;">Put Zeyyphoo in Phone-Only mode (Ctrl+M), play ambient radio or your study playlist, and chime when break time starts!</div>
        </div>
      `;

      body.querySelectorAll('[data-preset]').forEach((b) => {
        b.addEventListener('click', () => {
          clearInterval(focusTimerId);
          focusRunning = false;
          focusMode = b.dataset.label;
          focusRemaining = Number(b.dataset.preset);
          window.ZState.currentFocusText = `${focusMode} ${formatTime(focusRemaining)}`;
          draw();
        });
      });

      body.querySelector('#tmReset').addEventListener('click', () => {
        clearInterval(focusTimerId);
        focusRunning = false;
        focusRemaining = focusMode === 'Deep' ? 3000 : focusMode === 'Break' ? 300 : 1500;
        draw();
      });

      body.querySelector('#tmToggle').addEventListener('click', () => {
        if (focusRunning) {
          clearInterval(focusTimerId);
          focusRunning = false;
          draw();
          return;
        }
        focusRunning = true;
        focusTimerId = setInterval(() => {
          focusRemaining = Math.max(0, focusRemaining - 1);
          window.ZState.currentFocusText = `${focusMode} ${formatTime(focusRemaining)}`;
          const face = document.getElementById('timerFace');
          if (face) face.textContent = formatTime(focusRemaining);
          const badge = document.getElementById('homeFocusBadge');
          if (badge) badge.textContent = window.ZState.currentFocusText;
          if (focusRemaining <= 0) {
            clearInterval(focusTimerId);
            focusRunning = false;
            window.ZSound.chime();
            toast(`${focusMode} session complete!`, 'success', 5000);
            window.ZState.currentFocusText = 'Session Done!';
            if (window.ZState.activeApp === 'clock') draw();
          }
        }, 1000);
        draw();
      });
    }
    draw();
  }

  function renderCalcApp(body) {
    let expr = '0';
    function safeEval(input) {
      if (!/^[0-9+\-*/.() ]+$/.test(input)) return 'Err';
      try {
        const result = Function(`"use strict"; return (${input});`)();
        return Number.isFinite(result) ? String(Number(result.toFixed(8))) : 'Err';
      } catch {
        return 'Err';
      }
    }
    const keys = ['C', '(', ')', '/', '7', '8', '9', '*', '4', '5', '6', '-', '1', '2', '3', '+', '0', '.', '⌫', '='];
    body.innerHTML = `<div class="calc-display" id="calcDisp">0</div><div class="calc-grid">${keys.map((k) => `<button class="calc-btn ${k === '=' ? 'eq' : ['/', '*', '-', '+'].includes(k) ? 'op' : ''}" data-k="${k}">${k}</button>`).join('')}</div>`;
    const disp = body.querySelector('#calcDisp');
    body.querySelectorAll('.calc-btn').forEach((b) => {
      b.addEventListener('click', () => {
        const k = b.dataset.k;
        window.ZSound.tap();
        if (k === 'C') expr = '0';
        else if (k === '⌫') expr = expr.length > 1 ? expr.slice(0, -1) : '0';
        else if (k === '=') expr = safeEval(expr);
        else expr = expr === '0' && /[0-9]/.test(k) ? k : expr + k;
        disp.textContent = expr;
      });
    });
  }

  function renderNotesApp(body) {
    const notes = [...(window.ZState.store?.notes || [])];
    function persist() {
      window.ZState.store = { ...(window.ZState.store || {}), notes };
      window.ZApi.dispatch('store:setKey', { key: 'notes', value: notes }).catch(() => {});
    }
    function drawList() {
      body.innerHTML = `
        <button class="btn-primary btn-sm" id="ntNew" style="width:100%;margin-bottom:10px;">+ New Note</button>
        ${notes.map((n, i) => `
          <div class="list-item" data-ni="${i}">
            <span class="li-ico">📝</span>
            <div class="li-main">
              <div class="li-title">${esc(n.title || 'Untitled')}</div>
              <div class="li-sub">${esc((n.body || '').slice(0, 48))}</div>
            </div>
          </div>
        `).join('')}
      `;
      body.querySelector('#ntNew').addEventListener('click', () => {
        notes.unshift({ id: `note-${Date.now()}`, title: 'Study Note', body: '', updatedAt: new Date().toISOString() });
        persist();
        drawEditor(0);
      });
      body.querySelectorAll('[data-ni]').forEach((el) => el.addEventListener('click', () => drawEditor(Number(el.dataset.ni))));
    }
    function drawEditor(idx) {
      const n = notes[idx];
      body.innerHTML = `
        <div class="app-row" style="justify-content:space-between;margin-bottom:8px;">
          <button class="mini-link" id="ntBack">← Notes</button>
          <button class="mini-link" id="ntDel" style="color:#fca5a5;">Delete</button>
        </div>
        <input class="app-input" id="ntTitle" value="${esc(n.title)}" style="margin-bottom:8px;font-weight:700;">
        <textarea class="app-textarea" id="ntBody" placeholder="Write notes here...">${esc(n.body)}</textarea>
      `;
      body.querySelector('#ntBack').addEventListener('click', drawList);
      body.querySelector('#ntDel').addEventListener('click', () => { notes.splice(idx, 1); persist(); drawList(); });
      const save = () => {
        n.title = body.querySelector('#ntTitle').value;
        n.body = body.querySelector('#ntBody').value;
        n.updatedAt = new Date().toISOString();
        persist();
      };
      body.querySelector('#ntTitle').addEventListener('input', save);
      body.querySelector('#ntBody').addEventListener('input', save);
    }
    drawList();
  }

  function renderWebApps(body) {
    const sites = [
      { name: 'YouTube Music', ico: '🎶', url: 'https://music.youtube.com' },
      { name: 'Spotify Web', ico: '💚', url: 'https://open.spotify.com' },
      { name: 'YouTube', ico: '▶️', url: 'https://www.youtube.com' },
      { name: 'WhatsApp Web', ico: '💬', url: 'https://web.whatsapp.com' },
      { name: 'Instagram', ico: '📷', url: 'https://www.instagram.com' },
      { name: 'Discord', ico: '🎧', url: 'https://discord.com/app' },
      { name: 'Poki Games', ico: '🕹️', url: 'https://poki.com' },
      { name: 'Google', ico: '🔎', url: 'https://www.google.com' },
    ];
    body.innerHTML = `
      <div class="li-sub" style="margin-bottom:8px;">Open popular mobile web apps &amp; music services in your default browser.</div>
      <div class="webapp-grid">
        ${sites.map((s) => `<button class="webapp-card" data-wu="${esc(s.url)}"><div style="font-size:22px;margin-bottom:4px;">${s.ico}</div><div class="li-title">${esc(s.name)}</div></button>`).join('')}
      </div>
    `;
    body.querySelectorAll('[data-wu]').forEach((b) => b.addEventListener('click', () => window.ZApi.dispatch('external:open', { url: b.dataset.wu })));
  }

  function renderSettingsApp(body) {
    const cfg = window.ZState.config || {};
    const wallpapers = ['aurora-pulse', 'cyber-night', 'sunset-nova', 'obsidian-minimal', 'emerald-zen'];
    body.innerHTML = `
      <div class="app-card">
        <div class="li-title" style="margin-bottom:7px;">Wallpaper</div>
        <div class="wp-grid">
          ${wallpapers.map((wp) => `<button class="wp-choice wp-${wp} ${cfg.wallpaper === wp ? 'active' : ''}" data-wp="${wp}" title="${wp}"></button>`).join('')}
        </div>
      </div>
      <div class="app-card">
        <div class="li-title" style="margin-bottom:7px;">Device Name</div>
        <input class="app-input" id="stDevName" value="${esc(cfg.deviceName || 'Zeyyphoo Phone Pro')}">
      </div>
      <div class="app-card">
        <div class="app-row" style="justify-content:space-between;">
          <div><div class="li-title">UI &amp; Game Sounds</div><div class="li-sub">Touch clicks &amp; focus chimes</div></div>
          <input type="checkbox" id="stSounds" ${cfg.uiSounds !== false ? 'checked' : ''}>
        </div>
      </div>
      <div class="app-card">
        <div class="li-title" style="margin-bottom:6px;">VM GPU Mode</div>
        <select class="studio-select" id="stGpu" style="margin-bottom:0;">
          <option value="virtio-gl" ${cfg.vm?.gpuMode === 'virtio-gl' ? 'selected' : ''}>VirtIO-GPU GL (Fast OpenGL)</option>
          <option value="rutabaga" ${cfg.vm?.gpuMode === 'rutabaga' ? 'selected' : ''}>Rutabaga Cross-Domain GPU</option>
          <option value="swift" ${cfg.vm?.gpuMode === 'swift' ? 'selected' : ''}>Software Fallback (Safe)</option>
        </select>
      </div>
      <button class="btn-primary" id="stOpenDoctor" style="width:100%;">Open Android Setup &amp; Doctor</button>
    `;
    body.querySelectorAll('[data-wp]').forEach((b) => {
      b.addEventListener('click', async () => {
        const wp = b.dataset.wp;
        const res = await window.ZApi.dispatch('config:update', { wallpaper: wp });
        if (res.ok) {
          window.ZState.config = res.config;
          window.ZPhone.applyWallpaper(wp);
          renderSettingsApp(body);
        }
      });
    });
    body.querySelector('#stDevName').addEventListener('change', async (e) => {
      const res = await window.ZApi.dispatch('config:update', { deviceName: e.target.value.trim() });
      if (res.ok) { window.ZState.config = res.config; toast('Device name saved', 'success'); }
    });
    body.querySelector('#stSounds').addEventListener('change', async (e) => {
      const res = await window.ZApi.dispatch('config:update', { uiSounds: e.target.checked });
      if (res.ok) window.ZState.config = res.config;
    });
    body.querySelector('#stGpu').addEventListener('change', async (e) => {
      const res = await window.ZApi.dispatch('config:update', { vm: { gpuMode: e.target.value } });
      if (res.ok) { window.ZState.config = res.config; toast('GPU mode updated for next VM boot', 'success'); }
    });
    body.querySelector('#stOpenDoctor').addEventListener('click', () => window.ZApp.openSetupModal());
  }

  function renderApp(appId, body, extra) {
    extra.innerHTML = '';
    window.ZGames.stopActiveGame();
    switch (appId) {
      case 'music': return renderMusicApp(body, extra);
      case 'games': return renderGamesApp(body, extra);
      case 'store': return renderStoreApp(body);
      case 'vm': return renderVmApp(body);
      case 'files': return renderFilesApp(body);
      case 'gallery': return renderGalleryApp(body);
      case 'camera': return renderCameraApp(body);
      case 'shell': return renderShellApp(body);
      case 'clock': return renderClockApp(body);
      case 'calc': return renderCalcApp(body);
      case 'notes': return renderNotesApp(body);
      case 'webapps': return renderWebApps(body);
      case 'settings': return renderSettingsApp(body);
      default:
        body.innerHTML = `<div class="app-card"><div class="li-sub">App not found.</div></div>`;
    }
  }

  window.ZApps = { APPS, renderApp };
})();
