(() => {
  let ctx = null;

  function ensureCtx() {
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function enabled() {
    return window.ZState?.config?.uiSounds !== false;
  }

  function tone(freq, duration = 0.08, type = 'sine', gainVal = 0.06, endFreq = null) {
    if (!enabled()) return;
    const ac = ensureCtx();
    if (!ac) return;
    const now = ac.currentTime;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  window.ZSound = {
    tap: () => tone(620, 0.045, 'triangle', 0.04, 480),
    open: () => tone(420, 0.09, 'sine', 0.05, 680),
    back: () => tone(520, 0.07, 'sine', 0.04, 340),
    lock: () => {
      tone(580, 0.07, 'sine', 0.05, 320);
      setTimeout(() => tone(260, 0.09, 'triangle', 0.04), 55);
    },
    unlock: () => {
      tone(340, 0.08, 'sine', 0.05, 520);
      setTimeout(() => tone(640, 0.1, 'sine', 0.045, 780), 65);
    },
    score: () => tone(740, 0.09, 'square', 0.035, 980),
    gameover: () => tone(280, 0.28, 'sawtooth', 0.045, 95),
    chime: () => {
      tone(523.25, 0.18, 'sine', 0.08);
      setTimeout(() => tone(659.25, 0.18, 'sine', 0.08), 160);
      setTimeout(() => tone(783.99, 0.28, 'sine', 0.09), 320);
    },
    shutter: () => tone(1200, 0.055, 'square', 0.04, 240),
  };
})();
