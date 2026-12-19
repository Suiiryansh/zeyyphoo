(() => {
  const audio = document.getElementById('audioEngine');
  let audioCtx = null;
  let analyser = null;
  let sourceNode = null;
  let freqData = null;
  let rafId = null;

  const player = {
    queue: [],
    index: -1,
    current: null,
    playing: false,
    shuffle: false,
    repeat: false,
    duration: 0,
    currentTime: 0,
    extraTracks: [], // dropped/picked browser blob URLs in session
  };

  function setupAnalyser() {
    if (analyser || !audio) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      audioCtx = new AudioCtx();
      analyser = audioCtx.createAnalyser();
      analyser.fftSize = 64;
      sourceNode = audioCtx.createMediaElementSource(audio);
      sourceNode.connect(analyser);
      analyser.connect(audioCtx.destination);
      freqData = new Uint8Array(analyser.frequencyBinCount);
    } catch {
      // Cross-origin radio streams may block Web Audio tap; audio still plays cleanly!
      analyser = null;
    }
  }

  function buildQueue() {
    const locals = (window.ZState.music?.tracks || []).map((t) => ({ ...t, source: 'local' }));
    const streams = (window.ZState.music?.streams || []).map((s) => ({ ...s, source: 'stream' }));
    player.queue = [...player.extraTracks, ...locals, ...streams];
    return player.queue;
  }

  function getTrackSrc(track) {
    if (!track) return '';
    if (track.blobUrl) return track.blobUrl;
    if (track.source === 'stream') return track.url;
    return window.ZApi.mediaUrl(track.path);
  }

  function syncUi() {
    const t = player.current;
    const title = t ? t.title : 'No track loaded';
    const artist = t ? t.artist : 'Add songs or play Radio';
    const playGlyph = player.playing ? '⏸' : '▶';

    const setText = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.textContent = val;
    };

    // Right Deck
    setText('mdTitle', title);
    setText('mdArtist', artist);
    setText('mdPlay', playGlyph);
    document.getElementById('mdArt')?.classList.toggle('spinning', player.playing);
    document.getElementById('mdShuffle')?.classList.toggle('toggled', player.shuffle);
    document.getElementById('mdRepeat')?.classList.toggle('toggled', player.repeat);

    // Home Widget
    setText('wmTitle', t ? t.title : 'Zeyyphoo Music');
    setText('wmArtist', t ? t.artist : 'Drop or add songs');
    setText('wmPlayMini', playGlyph);
    document.getElementById('wmDisc')?.classList.toggle('spinning', player.playing);

    // Notification Shade
    setText('smTitle', title);
    setText('smArtist', artist);
    setText('smPlay', playGlyph);

    // Lock Screen
    const lmCard = document.getElementById('lockMediaCard');
    if (lmCard) lmCard.classList.toggle('hidden', !t);
    setText('lmTitle', title);
    setText('lmArtist', artist);
    setText('lmPlay', playGlyph);

    // Dynamic Island
    const island = document.getElementById('dynamicIsland');
    const diBars = document.getElementById('diBars');
    if (island) {
      island.classList.toggle('expanded', Boolean(t));
      setText('diText', t ? t.title : '');
      diBars?.classList.toggle('playing', player.playing);
    }

    // Music App hero if open
    setText('musicHeroTitle', title);
    setText('musicHeroArtist', artist);
    setText('musicBigPlay', playGlyph);

    window.ZState.emit('music');
  }

  function updateProgress() {
    const dur = Number.isFinite(audio.duration) ? audio.duration : 0;
    const cur = audio.currentTime || 0;
    player.duration = dur;
    player.currentTime = cur;
    const pct = dur > 0 ? Math.min(100, (cur / dur) * 100) : 0;

    const mdSeek = document.getElementById('mdSeek');
    if (mdSeek && !mdSeek.matches(':active')) mdSeek.value = String(pct);
    const appSeek = document.getElementById('musicAppSeek');
    if (appSeek && !appSeek.matches(':active')) appSeek.value = String(pct);

    const setT = (id, v) => {
      const el = document.getElementById(id);
      if (el) el.textContent = v;
    };
    setT('mdCurTime', window.ZUtil.formatTime(cur));
    setT('mdDurTime', player.current?.source === 'stream' ? 'LIVE' : window.ZUtil.formatTime(dur));
    setT('musicCurTime', window.ZUtil.formatTime(cur));
    setT('musicDurTime', player.current?.source === 'stream' ? 'LIVE' : window.ZUtil.formatTime(dur));
  }

  function drawVizOn(canvasId, fakePhase) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const bars = 24;
    const gap = 3;
    const bw = (w - gap * (bars - 1)) / bars;

    for (let i = 0; i < bars; i++) {
      let norm = 0.08;
      if (player.playing) {
        if (freqData && analyser && player.current?.source !== 'stream') {
          const idx = Math.floor((i / bars) * freqData.length);
          norm = Math.max(0.08, freqData[idx] / 255);
        } else {
          // Smooth animated visualizer for live radio streams or fallback
          norm = 0.18 + 0.62 * Math.abs(Math.sin(fakePhase * 2.2 + i * 0.45) * Math.cos(fakePhase * 1.1 + i * 0.18));
        }
      }
      const bh = Math.max(3, norm * (h - 6));
      const x = i * (bw + gap);
      const y = h - bh - 2;
      const grad = ctx.createLinearGradient(0, y, 0, h);
      grad.addColorStop(0, '#22d3ee');
      grad.addColorStop(0.55, '#6366f1');
      grad.addColorStop(1, '#ec4899');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(x, y, bw, bh, 3) : ctx.rect(x, y, bw, bh);
      ctx.fill();
    }
  }

  function startVisualizer() {
    if (rafId) return;
    const loop = (ts) => {
      if (analyser && player.playing && player.current?.source !== 'stream') {
        try {
          analyser.getByteFrequencyData(freqData);
        } catch {
          // ignore
        }
      }
      const phase = ts / 350;
      drawVizOn('deckVisualizer', phase);
      drawVizOn('musicAppViz', phase);
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);
  }

  async function playTrack(track) {
    if (!track) return;
    buildQueue();
    const src = getTrackSrc(track);
    if (!src) return;

    player.current = track;
    player.index = player.queue.findIndex((q) => q.id === track.id);
    if (track.source !== 'stream') {
      setupAnalyser();
      if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
    }

    audio.crossOrigin = track.source === 'stream' ? null : 'anonymous';
    audio.src = src;
    try {
      await audio.play();
      player.playing = true;
      window.ZUtil.toast(`Playing: ${track.title}`, 'info', 2000);
    } catch (err) {
      player.playing = false;
      window.ZUtil.toast(
        track.source === 'stream'
          ? 'Could not reach radio stream (offline?)'
          : `Playback error: ${err.message}`,
        'error'
      );
    }
    syncUi();
  }

  function togglePlay() {
    if (!player.current) {
      buildQueue();
      if (player.queue.length > 0) return playTrack(player.queue[0]);
      window.ZUtil.toast('Add MP3/FLAC/OGG files to ~/Music or drag songs onto the phone!', 'info');
      return;
    }
    if (audio.paused) {
      audio.play().then(() => {
        player.playing = true;
        syncUi();
      }).catch(() => {});
    } else {
      audio.pause();
      player.playing = false;
      syncUi();
    }
  }

  function next() {
    buildQueue();
    if (!player.queue.length) return;
    if (player.shuffle && player.queue.length > 1) {
      let rand = Math.floor(Math.random() * player.queue.length);
      if (rand === player.index) rand = (rand + 1) % player.queue.length;
      return playTrack(player.queue[rand]);
    }
    const idx = (player.index + 1) % player.queue.length;
    playTrack(player.queue[idx]);
  }

  function prev() {
    buildQueue();
    if (!player.queue.length) return;
    if (audio.currentTime > 3) {
      audio.currentTime = 0;
      return;
    }
    const idx = (player.index - 1 + player.queue.length) % player.queue.length;
    playTrack(player.queue[idx]);
  }

  function seekPercent(pct) {
    if (!Number.isFinite(audio.duration) || audio.duration <= 0) return;
    audio.currentTime = (Math.max(0, Math.min(100, Number(pct) || 0)) / 100) * audio.duration;
  }

  function setVolume(norm) {
    audio.volume = Math.max(0, Math.min(1, Number(norm) || 0));
  }

  function addDroppedAudioFiles(fileList) {
    const added = [];
    for (const file of fileList) {
      const url = URL.createObjectURL(file);
      const cleanName = file.name.replace(/\.[^.]+$/, '').replace(/_/g, ' ');
      const track = {
        id: `drop-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: cleanName,
        artist: 'Dropped Audio',
        fileName: file.name,
        blobUrl: url,
        source: 'local',
      };
      player.extraTracks.unshift(track);
      added.push(track);
    }
    if (added.length) {
      playTrack(added[0]);
      window.ZUtil.toast(`Added ${added.length} song(s) to Zeyyphoo Music`, 'success');
    }
  }

  if (audio) {
    audio.addEventListener('timeupdate', updateProgress);
    audio.addEventListener('loadedmetadata', updateProgress);
    audio.addEventListener('play', () => {
      player.playing = true;
      syncUi();
    });
    audio.addEventListener('pause', () => {
      player.playing = false;
      syncUi();
    });
    audio.addEventListener('ended', () => {
      if (player.repeat && player.current) {
        audio.currentTime = 0;
        audio.play().catch(() => {});
      } else {
        next();
      }
    });
    audio.volume = 0.75;
    startVisualizer();
  }

  window.ZMusic = {
    player,
    buildQueue,
    playTrack,
    togglePlay,
    next,
    prev,
    seekPercent,
    setVolume,
    toggleShuffle: () => {
      player.shuffle = !player.shuffle;
      syncUi();
    },
    toggleRepeat: () => {
      player.repeat = !player.repeat;
      syncUi();
    },
    addDroppedAudioFiles,
    syncUi,
  };
})();
