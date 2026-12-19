(() => {
  const { esc, toast } = window.ZUtil;

  function appendLog(entry) {
    const el = document.getElementById('engineConsole');
    if (!el) return;
    const line = document.createElement('div');
    line.className = `log-line log-${entry.level || 'info'}`;
    line.textContent = `[${entry.source || 'sys'}] ${entry.message}`;
    el.appendChild(line);
    while (el.children.length > 80) el.removeChild(el.firstChild);
    el.scrollTop = el.scrollHeight;
  }

  function renderStatus() {
    const st = window.ZState.status;
    const cfg = window.ZState.config || {};
    if (!st) return;
    const sys = st.system || {};

    const engineLabels = {
      virtual: 'Zeyyphoo OS',
      waydroid: st.waydroid?.running ? 'Waydroid Live' : 'Waydroid',
      qemu: st.qemu?.state === 'running' ? 'QEMU VM Live' : 'QEMU VM',
      adb: st.adb?.devices?.length ? `ADB (${st.adb.devices.length})` : 'ADB Bridge',
    };
    const pillLabel = document.getElementById('headerEngineLabel');
    if (pillLabel) pillLabel.textContent = engineLabels[cfg.engine] || 'Zeyyphoo OS';

    document.querySelectorAll('#engineSelector .eng-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.engine === cfg.engine);
    });

    const setT = (id, v) => { const e = document.getElementById(id); if (e) e.textContent = v; };
    setT('subWaydroid', st.waydroid?.installed ? (st.waydroid.running ? 'Running' : 'Ready') : 'Setup Req');
    setT('subQemu', sys.kvm?.writable ? (st.qemu?.state === 'running' ? 'Running' : 'KVM Ready') : 'Needs ISO');
    setT('subAdb', sys.tools?.adb ? `${st.adb?.devices?.length || 0} linked` : 'Setup Req');

    setT('specCpu', `${sys.cpuThreads || '?'} threads`);
    setT('specRam', `${sys.freeMemGb || '?'} / ${sys.totalMemGb || '?'} GB`);
    setT('specDisk', `${sys.disk?.freeGb || '?'} GB free`);
    setT('specBinder', sys.binder?.ready ? 'Ready ✓' : 'Missing');

    const kvmBadge = document.getElementById('kvmBadge');
    if (kvmBadge) {
      kvmBadge.textContent = sys.kvm?.writable ? 'KVM ON' : 'NO KVM';
      kvmBadge.className = `badge ${sys.kvm?.writable ? '' : 'badge-warn'}`;
    }

    const vm = cfg.vm || {};
    const imgSummary = vm.isoPath || vm.diskPath
      ? `${vm.isoPath ? 'ISO: ' + vm.isoPath.split('/').pop() : ''}${vm.isoPath && vm.diskPath ? ' • ' : ''}${vm.diskPath ? 'Disk: ' + vm.diskPath.split('/').pop() : ''}`
      : 'No Android ISO/disk loaded yet';
    setT('vmImageSummary', imgSummary);

    const cores = document.getElementById('rngVmCores');
    const ram = document.getElementById('rngVmRam');
    if (cores) { cores.value = String(vm.cpuCores || 4); setT('lblVmCores', `${vm.cpuCores || 4}`); }
    if (ram) { ram.value = String(vm.ramMb || 4096); setT('lblVmRam', `${((vm.ramMb || 4096) / 1024).toFixed(1)} GB`); }
  }

  async function refreshStatus() {
    const res = await window.ZApi.dispatch('status');
    if (res.ok) {
      window.ZState.status = res.status;
      renderStatus();
    }
  }

  async function adjustVolume(level, muteToggle = false) {
    if (muteToggle) {
      const res = await window.ZApi.dispatch('volume:set', { muteToggle: true });
      if (res.ok) {
        window.ZState.volume = res;
        window.ZMusic.setVolume(res.muted ? 0 : res.volume);
        document.getElementById('lblSysVol').textContent = res.muted ? 'MUTE' : `${Math.round(res.volume * 100)}%`;
      } else {
        const audio = document.getElementById('audioEngine');
        audio.muted = !audio.muted;
        document.getElementById('lblSysVol').textContent = audio.muted ? 'MUTE' : `${Math.round(audio.volume * 100)}%`;
      }
      return;
    }

    const clamped = Math.max(0, Math.min(1, Number(level)));
    window.ZMusic.setVolume(clamped);
    const pct = Math.round(clamped * 100);
    document.getElementById('lblSysVol').textContent = `${pct}%`;
    const r1 = document.getElementById('rngSysVol');
    const r2 = document.getElementById('qsVolume');
    if (r1) r1.value = String(pct);
    if (r2) r2.value = String(pct);
    window.ZApi.dispatch('volume:set', { level: clamped }).catch(() => {});
  }

  async function toggleRotate() {
    const next = window.ZState.config?.orientation === 'landscape' ? 'portrait' : 'landscape';
    window.ZPhone.applyOrientation(next);
    const res = await window.ZApi.dispatch('config:update', { orientation: next });
    if (res.ok) window.ZState.config = res.config;
    window.ZSound.tap();
  }

  async function startQemuFlow() {
    const res = await window.ZApi.dispatch('vm:start', { vm: window.ZState.config?.vm || {} });
    if (res.ok) {
      toast('Android QEMU VM booting with KVM!', 'success');
      refreshStatus();
    } else {
      toast(res.error || 'Could not start VM', 'error', 5000);
      if (res.needsImage) openSetupModal();
    }
  }

  async function startActiveEngine() {
    const eng = window.ZState.config?.engine || 'virtual';
    if (eng === 'virtual') {
      window.ZPhone.unlock();
      window.ZPhone.goHome();
      toast('Zeyyphoo OS is live!', 'success');
    } else if (eng === 'waydroid') {
      const st = await window.ZApi.dispatch('waydroid:status');
      if (!st.installed) return openSetupModal();
      await window.ZApi.dispatch('waydroid:action', { command: 'start' });
      const ui = await window.ZApi.dispatch('waydroid:action', { command: 'show-ui' });
      toast(ui.message || ui.error || 'Waydroid starting', ui.ok ? 'success' : 'error');
    } else if (eng === 'qemu') {
      await startQemuFlow();
    } else if (eng === 'adb') {
      const res = await window.ZApi.dispatch('scrcpy:launch');
      toast(res.message || res.error || 'Done', res.ok ? 'success' : 'error');
    }
    refreshStatus();
  }

  async function stopActiveEngine() {
    const eng = window.ZState.config?.engine || 'virtual';
    if (eng === 'qemu') {
      const res = await window.ZApi.dispatch('vm:stop');
      toast(res.ok ? 'QEMU VM stopped' : res.error, res.ok ? 'info' : 'error');
    } else if (eng === 'waydroid') {
      const res = await window.ZApi.dispatch('waydroid:action', { command: 'stop' });
      toast(res.ok ? 'Waydroid stopped' : res.error, res.ok ? 'info' : 'error');
    } else {
      window.ZPhone.lock();
    }
    refreshStatus();
  }

  async function pickIsoFlow() {
    const pick = await window.ZApi.pickFile({ mode: 'file', kind: 'iso', title: 'Select Android ISO (BlissOS / Android-x86 / LineageOS)' });
    if (pick.canceled || !pick.paths?.[0]) {
      if (pick.webFallback) toast('Open Zeyyphoo Desktop app (Electron) to browse ISOs, or place ISOs in ~/.local/share/zeyyphoo/vm', 'info', 4500);
      return;
    }
    const res = await window.ZApi.dispatch('config:update', { vm: { isoPath: pick.paths[0] } });
    if (res.ok) {
      window.ZState.config = res.config;
      renderStatus();
      toast(`Loaded ISO: ${pick.paths[0].split('/').pop()}`, 'success');
    }
  }

  async function createDiskFlow() {
    const sizeGb = window.ZState.status?.system?.recommendedDiskGb || 12;
    const res = await window.ZApi.dispatch('vm:createDisk', { sizeGb });
    if (res.ok) {
      toast(res.message, 'success', 3500);
      const cfgRes = await window.ZApi.dispatch('config:get');
      if (cfgRes.ok) window.ZState.config = cfgRes.config;
      renderStatus();
    } else {
      toast(res.error || 'Disk creation failed', 'error');
    }
  }

  async function installApkPath(apkPath) {
    const res = await window.ZApi.dispatch('apk:install', { apkPath });
    toast(res.message || res.output || res.error || 'APK processed', res.ok ? 'success' : 'error', 4500);
    const list = await window.ZApi.dispatch('apks:scan');
    if (list.ok) window.ZState.apks = list.apks;
  }

  async function pickAndInstallApk() {
    const pick = await window.ZApi.pickFile({ mode: 'file', kind: 'apk', title: 'Select Android APK to install' });
    if (pick.canceled || !pick.paths?.[0]) return;
    await installApkPath(pick.paths[0]);
  }

  async function addMusicFolderFlow() {
    const pick = await window.ZApi.pickFile({ mode: 'directory', title: 'Select Music Folder' });
    if (pick.canceled || !pick.paths?.[0]) {
      if (pick.webFallback) toast('Drop MP3/FLAC/OGG files directly onto the phone screen, or copy them into ~/Music!', 'info', 4500);
      return;
    }
    const res = await window.ZApi.dispatch('music:addFolder', { folderPath: pick.paths[0] });
    if (res.ok) {
      window.ZState.music = { tracks: res.tracks, folders: res.folders, streams: res.streams };
      toast(`Found ${res.tracks.length} song(s)!`, 'success');
      if (window.ZState.activeApp === 'music') window.ZPhone.openApp('music');
    }
  }

  async function openSetupModal() {
    const modal = document.getElementById('setupModal');
    const body = document.getElementById('setupModalBody');
    modal.classList.remove('hidden');
    await refreshStatus();
    const st = window.ZState.status || {};
    const sys = st.system || {};
    const sp = await window.ZApi.dispatch('setup:scriptPath');

    body.innerHTML = `
      <div class="doctor-box">
        <h4>Your Arch Linux Hardware Readiness</h4>
        <div class="doc-grid">
          <div class="doc-stat"><span>OS</span><strong>${esc(sys.osName || 'Linux')}</strong></div>
          <div class="doc-stat"><span>CPU</span><strong>${sys.cpuThreads || 0} threads</strong></div>
          <div class="doc-stat"><span>RAM</span><strong>${sys.totalMemGb || 0} GB</strong></div>
          <div class="doc-stat"><span>Disk Free</span><strong>${sys.disk?.freeGb || 0} GB</strong></div>
          <div class="doc-stat"><span>/dev/kvm</span><strong style="color:${sys.kvm?.writable ? '#34d399' : '#fbbf24'}">${sys.kvm?.writable ? 'READY' : 'Missing'}</strong></div>
          <div class="doc-stat"><span>Kernel BinderFS</span><strong style="color:${sys.binder?.ready ? '#34d399' : '#fbbf24'}">${sys.binder?.ready ? 'READY' : 'Missing'}</strong></div>
          <div class="doc-stat"><span>QEMU 11</span><strong style="color:${sys.tools?.qemu ? '#34d399' : '#fbbf24'}">${sys.tools?.qemu ? 'Installed' : 'Missing'}</strong></div>
          <div class="doc-stat"><span>Waydroid</span><strong style="color:${sys.tools?.waydroid ? '#34d399' : '#fbbf24'}">${sys.tools?.waydroid ? 'Installed' : 'Not yet'}</strong></div>
        </div>
      </div>

      <div class="doctor-box">
        <h4>Option 1 — Best for Android Games &amp; Apps (Waydroid)</h4>
        <p class="modal-sub">Near-native FPS because your kernel already has BinderFS built in! Lighter than a full VM (great for ${sys.disk?.freeGb || 22} GB free disk).</p>
        <div class="code-block">
          <span id="cmdWaydroid">paru -S waydroid android-tools scrcpy &amp;&amp; sudo waydroid init -s GAPPS</span>
          <button class="btn-ghost btn-sm" data-copy="paru -S waydroid android-tools scrcpy && sudo waydroid init -s GAPPS">Copy</button>
        </div>
        <div class="code-block">
          <span>${esc(sp.scriptPath || './scripts/setup-android.sh')}</span>
          <button class="btn-ghost btn-sm" data-copy="${esc(sp.scriptPath || './scripts/setup-android.sh')}">Copy</button>
        </div>
      </div>

      <div class="doctor-box">
        <h4>Option 2 — Full Android Virtual Machine (QEMU + KVM — Already Installed!)</h4>
        <p class="modal-sub">Download a BlissOS (Android 13/14) or Android-x86 ISO, click <strong>Pick ISO</strong> + <strong>New Disk</strong> in the left deck, and hit <strong>Boot / Launch</strong>!</p>
        <div class="code-block">
          <span>${esc(st.qemuPreview || 'qemu-system-x86_64 -enable-kvm ...')}</span>
          <button class="btn-ghost btn-sm" data-copy="${esc(st.qemuPreview || '')}">Copy</button>
        </div>
        <div class="power-row" style="margin-top:8px;">
          <button class="btn-primary btn-sm" id="modDownloadBliss">Get BlissOS ISO</button>
          <button class="btn-ghost btn-sm" id="modOpenVmDir">Open VM Folder</button>
          <button class="btn-ghost btn-sm" id="modCreateDisk">Create ${sys.recommendedDiskGb || 12}G Disk Now</button>
        </div>
      </div>
    `;

    body.querySelectorAll('[data-copy]').forEach((b) => {
      b.addEventListener('click', async () => {
        const text = b.dataset.copy;
        try { await navigator.clipboard.writeText(text); } catch { /* ignore */ }
        await window.ZApi.dispatch('clipboard:copy', { text });
        toast('Command copied to clipboard!', 'success', 1800);
      });
    });
    body.querySelector('#modDownloadBliss')?.addEventListener('click', () => window.ZApi.dispatch('external:open', { url: 'https://blissos.org/' }));
    body.querySelector('#modOpenVmDir')?.addEventListener('click', () => window.ZApi.dispatch('files:openFolder', { target: 'vm' }));
    body.querySelector('#modCreateDisk')?.addEventListener('click', () => createDiskFlow());
  }

  function bindStudioControls() {
    document.getElementById('btnRefreshStatus')?.addEventListener('click', refreshStatus);
    document.getElementById('btnSetupWizard')?.addEventListener('click', openSetupModal);
    document.getElementById('btnCloseSetup')?.addEventListener('click', () => document.getElementById('setupModal').classList.add('hidden'));
    document.getElementById('setupModal')?.addEventListener('click', (e) => {
      if (e.target.id === 'setupModal') e.target.classList.add('hidden');
    });

    document.getElementById('btnRotate')?.addEventListener('click', toggleRotate);
    document.getElementById('btnKeymapperToggle')?.addEventListener('click', () => window.ZKeymapper.toggle());
    document.getElementById('btnEditKeymap')?.addEventListener('click', () => window.ZKeymapper.toggle());
    document.getElementById('btnMinimal')?.addEventListener('click', async () => {
      const stage = document.getElementById('studioStage');
      const next = !stage.classList.contains('minimal-mode');
      stage.classList.toggle('minimal-mode', next);
      document.getElementById('btnMinimal').classList.toggle('active', next);
      await window.ZApi.dispatch('config:update', { minimalMode: next });
    });
    document.getElementById('btnPinTop')?.addEventListener('click', async () => {
      const res = await window.ZApi.windowAction('alwaysOnTop');
      document.getElementById('btnPinTop').classList.toggle('active', Boolean(res.alwaysOnTop));
    });
    document.getElementById('btnFullscreen')?.addEventListener('click', () => window.ZApi.windowAction('toggleFullscreen'));

    document.querySelectorAll('#engineSelector .eng-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const res = await window.ZApi.dispatch('config:update', { engine: btn.dataset.engine });
        if (res.ok) {
          window.ZState.config = res.config;
          renderStatus();
          toast(`Switched engine to ${btn.querySelector('.eng-name').textContent}`, 'info', 1600);
        }
      });
    });

    document.getElementById('btnEngineStart')?.addEventListener('click', startActiveEngine);
    document.getElementById('btnEnginePause')?.addEventListener('click', async () => {
      const res = await window.ZApi.dispatch('vm:pause');
      toast(res.ok ? `VM ${res.state}` : (res.error || 'No running VM'), res.ok ? 'info' : 'error');
      refreshStatus();
    });
    document.getElementById('btnEngineStop')?.addEventListener('click', stopActiveEngine);

    document.getElementById('rngVmCores')?.addEventListener('change', async (e) => {
      const res = await window.ZApi.dispatch('config:update', { vm: { cpuCores: Number(e.target.value) } });
      if (res.ok) { window.ZState.config = res.config; renderStatus(); }
    });
    document.getElementById('rngVmRam')?.addEventListener('change', async (e) => {
      const res = await window.ZApi.dispatch('config:update', { vm: { ramMb: Number(e.target.value) } });
      if (res.ok) { window.ZState.config = res.config; renderStatus(); }
    });
    document.getElementById('btnPickIso')?.addEventListener('click', pickIsoFlow);
    document.getElementById('btnCreateDisk')?.addEventListener('click', createDiskFlow);
    document.getElementById('btnOpenApkVault')?.addEventListener('click', () => window.ZApi.dispatch('files:openFolder', { target: 'apks' }));
    document.getElementById('btnClearLogs')?.addEventListener('click', async () => {
      await window.ZApi.dispatch('logs:clear');
      document.getElementById('engineConsole').innerHTML = '<div class="log-line log-info">Console cleared.</div>';
    });

    // Swatches
    document.querySelectorAll('.swatch').forEach((s) => {
      s.addEventListener('click', async () => {
        window.ZPhone.applyFinish(s.dataset.finish);
        const res = await window.ZApi.dispatch('config:update', { chassisFinish: s.dataset.finish });
        if (res.ok) window.ZState.config = res.config;
      });
    });

    // Quick controls grid
    document.querySelectorAll('.ctrl-tile').forEach((tile) => {
      tile.addEventListener('click', async () => {
        const c = tile.dataset.ctrl;
        const curVol = document.getElementById('audioEngine').volume;
        if (c === 'home') window.ZPhone.goHome();
        else if (c === 'back') window.ZPhone.goBack();
        else if (c === 'recents') window.ZPhone.setRecents(!window.ZState.recentsOpen);
        else if (c === 'lock') window.ZState.locked ? window.ZPhone.unlock() : window.ZPhone.lock();
        else if (c === 'volup') adjustVolume(curVol + 0.1, false);
        else if (c === 'voldown') adjustVolume(curVol - 0.1, false);
        else if (c === 'mute') adjustVolume(null, true);
        else if (c === 'rotate') toggleRotate();
        else if (c === 'shade') window.ZPhone.setShade(!window.ZState.shadeOpen);
        else if (c === 'screenshot') {
          window.ZSound.shutter();
          const res = await window.ZApi.dispatch('capture:desktop');
          toast(res.ok ? `Captured ${res.name}` : (res.error || 'Capture unavailable'), res.ok ? 'success' : 'error');
        } else if (c === 'scrcpy') {
          const res = await window.ZApi.dispatch('scrcpy:launch');
          toast(res.message || res.error, res.ok ? 'success' : 'error');
        } else if (c === 'files') {
          window.ZApi.dispatch('files:openFolder', { target: 'shared' });
        }
      });
    });

    document.getElementById('hwVolUp')?.addEventListener('click', () => adjustVolume(document.getElementById('audioEngine').volume + 0.1));
    document.getElementById('hwVolDown')?.addEventListener('click', () => adjustVolume(document.getElementById('audioEngine').volume - 0.1));

    // Music deck
    document.getElementById('btnAddMusicFolder')?.addEventListener('click', addMusicFolderFlow);
    document.getElementById('mdPlay')?.addEventListener('click', () => window.ZMusic.togglePlay());
    document.getElementById('mdNext')?.addEventListener('click', () => window.ZMusic.next());
    document.getElementById('mdPrev')?.addEventListener('click', () => window.ZMusic.prev());
    document.getElementById('mdShuffle')?.addEventListener('click', () => window.ZMusic.toggleShuffle());
    document.getElementById('mdRepeat')?.addEventListener('click', () => window.ZMusic.toggleRepeat());
    document.getElementById('mdSeek')?.addEventListener('input', (e) => window.ZMusic.seekPercent(e.target.value));
    document.getElementById('rngSysVol')?.addEventListener('input', (e) => adjustVolume(Number(e.target.value) / 100));

    // Keymap select
    document.getElementById('keymapSelect')?.addEventListener('change', async (e) => {
      const res = await window.ZApi.dispatch('keymaps:setActive', { id: e.target.value });
      if (res.ok) {
        window.ZState.keymaps.activeKeymapId = res.activeKeymapId;
        window.ZKeymapper.renderDeck();
        window.ZKeymapper.renderOverlay();
      }
    });

    document.querySelectorAll('[data-quick-open]').forEach((b) => {
      b.addEventListener('click', () => window.ZPhone.openApp(b.dataset.quickOpen));
    });

    // APK Drop zone + drop anywhere on phone!
    const dropZone = document.getElementById('apkDropZone');
    dropZone?.addEventListener('click', pickAndInstallApk);

    const handleDropFiles = (files) => {
      const audioFiles = [];
      for (const f of files) {
        const name = (f.name || '').toLowerCase();
        if (name.endsWith('.apk') || name.endsWith('.xapk')) {
          if (f.path) installApkPath(f.path);
          else toast('Use the desktop Electron window to install dropped APKs.', 'info');
        } else if (/\.(mp3|flac|ogg|oga|wav|m4a|aac|opus|webm)$/.test(name)) {
          audioFiles.push(f);
        }
      }
      if (audioFiles.length) window.ZMusic.addDroppedAudioFiles(audioFiles);
    };

    for (const target of [dropZone, document.getElementById('phoneWrapper')]) {
      if (!target) continue;
      target.addEventListener('dragover', (e) => {
        e.preventDefault();
        dropZone?.classList.add('drag-over');
      });
      target.addEventListener('dragleave', () => dropZone?.classList.remove('drag-over'));
      target.addEventListener('drop', (e) => {
        e.preventDefault();
        dropZone?.classList.remove('drag-over');
        if (e.dataTransfer?.files?.length) handleDropFiles(e.dataTransfer.files);
      });
    }

    // Studio keyboard shortcuts
    window.addEventListener('keydown', (e) => {
      if (e.ctrlKey && e.key.toLowerCase() === 'r') { e.preventDefault(); toggleRotate(); }
      else if (e.ctrlKey && e.key.toLowerCase() === 'm') { e.preventDefault(); document.getElementById('btnMinimal').click(); }
      else if (e.ctrlKey && e.key.toLowerCase() === 'k') { e.preventDefault(); window.ZKeymapper.toggle(); }
      else if (e.key === 'F11') { e.preventDefault(); window.ZApi.windowAction('toggleFullscreen'); }
      else if (e.key === ' ' && window.ZState.locked && !['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) {
        e.preventDefault();
        window.ZPhone.unlock();
      }
    });
  }

  async function init() {
    await window.ZApi.initMediaInfo();
    const res = await window.ZApi.dispatch('bootstrap');
    if (!res.ok) {
      toast('Failed to initialize Zeyyphoo backend.', 'error');
      return;
    }

    window.ZState.config = res.config;
    window.ZState.store = res.store;
    window.ZState.status = res.status;
    window.ZState.paths = res.paths;
    window.ZState.music = res.music;
    window.ZState.gallery = res.gallery;
    window.ZState.apks = res.apks;
    window.ZState.vmImages = res.vmImages;
    window.ZState.keymaps = res.keymaps;
    window.ZState.volume = res.volume;

    window.ZPhone.renderHomeIcons();
    window.ZPhone.applyWallpaper(res.config.wallpaper);
    window.ZPhone.applyFinish(res.config.chassisFinish);
    window.ZPhone.applyOrientation(res.config.orientation);
    if (res.config.minimalMode) {
      document.getElementById('studioStage').classList.add('minimal-mode');
      document.getElementById('btnMinimal').classList.add('active');
    }

    window.ZPhone.bindShellEvents();
    bindStudioControls();
    window.ZKeymapper.renderDeck();
    window.ZMusic.syncUi();
    renderStatus();

    const volPct = Math.round(Math.min(1, res.volume?.volume ?? 0.75) * 100);
    document.getElementById('rngSysVol').value = String(volPct);
    document.getElementById('qsVolume').value = String(volPct);
    document.getElementById('lblSysVol').textContent = res.volume?.muted ? 'MUTE' : `${volPct}%`;
    window.ZMusic.setVolume(res.volume?.muted ? 0 : (res.volume?.volume ?? 0.75));

    for (const log of (res.status?.logs || [])) appendLog(log);

    window.ZApi.onEvent(({ event, payload }) => {
      if (event === 'log') appendLog(payload);
      if (event === 'state') refreshStatus();
    });
  }

  window.ZApp = {
    refreshStatus,
    adjustVolume,
    toggleRotate,
    startQemuFlow,
    startActiveEngine,
    pickIsoFlow,
    createDiskFlow,
    installApkPath,
    pickAndInstallApk,
    addMusicFolderFlow,
    openSetupModal,
  };

  window.addEventListener('DOMContentLoaded', init);
})();
