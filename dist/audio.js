// All ambience is synthesized locally after the player turns on sound.
export function createAudio() {
  let context, output, windFilter;
  let enabled = false, paused = false, night = false, callTimer = 0;
  let lastEffect = -1;
  const active = () => enabled && !paused && !globalThis.document?.hidden;

  function buildForest() {
    const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Audio) return false;
    context = new Audio();
    output = context.createGain();
    output.gain.value = 0.43;
    output.connect(context.destination);

    // Correlated noise produces a rustling canopy without a sharp white-noise hiss.
    const buffer = context.createBuffer(2, context.sampleRate * 4, context.sampleRate);
    for (let channel = 0; channel < 2; channel++) {
      const samples = buffer.getChannelData(channel);
      let previous = 0;
      for (let i = 0; i < samples.length; i++) {
        previous = (previous + (Math.random() * 2 - 1) * 0.14) * 0.965;
        samples[i] = previous;
      }
      const seam = Math.floor(context.sampleRate * 0.06);
      for (let i = 0; i < seam; i++) {
        const tail = samples.length - seam + i;
        const mix = i / seam;
        samples[tail] = samples[tail] * (1 - mix) + samples[0] * mix;
      }
    }
    const wind = context.createBufferSource();
    const lowCut = context.createBiquadFilter();
    windFilter = context.createBiquadFilter();
    const level = context.createGain();
    const gust = context.createOscillator();
    const gustAmount = context.createGain();
    wind.buffer = buffer;
    wind.loop = true;
    lowCut.type = 'highpass';
    lowCut.frequency.value = 135;
    windFilter.type = 'lowpass';
    windFilter.frequency.value = night ? 540 : 880;
    windFilter.Q.value = 0.56;
    level.gain.value = 0.13;
    gust.frequency.value = 0.074;
    gustAmount.gain.value = 0.035;
    gust.connect(gustAmount).connect(level.gain);
    wind.connect(lowCut).connect(windFilter).connect(level).connect(output);
    gust.start();
    wind.start();
    return true;
  }

  function tone(startHz, endHz, duration, volume, delay = 0, wave = 'sine', pan = 0) {
    const start = context.currentTime + delay;
    const end = start + duration;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(startHz, start);
    osc.frequency.exponentialRampToValueAtTime(endHz, end);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + Math.min(duration / 4, 0.018));
    gain.gain.exponentialRampToValueAtTime(0.0001, end);
    osc.connect(gain);
    const pos = pan && context.createStereoPanner ? context.createStereoPanner() : null;
    if (pos) {
      pos.pan.value = pan;
      gain.connect(pos).connect(output);
    } else {
      gain.connect(output);
    }
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
      pos?.disconnect();
    };
    osc.start(start);
    osc.stop(end + 0.02);
  }

  function scheduleCalls() {
    clearTimeout(callTimer);
    if (!active()) return;
    callTimer = setTimeout(() => {
      if (!active() || !context) return;
      const side = Math.random() * 1.4 - 0.7;
      const pitch = 1500 + Math.random() * 520;
      if (night) {
        for (let i = 0; i < 4; i++) tone(3000, 3160, 0.043, 0.011, i * 0.09, 'sine', side);
      } else {
        tone(pitch, pitch * 1.45, 0.11, 0.041, 0, 'sine', side);
        tone(pitch * 1.3, pitch * 0.88, 0.16, 0.032, 0.16, 'sine', side);
      }
      scheduleCalls();
    }, night ? 2600 + Math.random() * 3800 : 3900 + Math.random() * 5300);
  }

  async function sync() {
    clearTimeout(callTimer);
    if (!context) return;
    try {
      if (active()) {
        await context.resume();
        if (active()) scheduleCalls();
      } else {
        await context.suspend();
      }
    } catch {
      enabled = false;
      clearTimeout(callTimer);
    }
  }

  globalThis.document?.addEventListener('visibilitychange', sync);

  return {
    get enabled() { return enabled; },

    async toggle() {
      try {
        if (!context && !buildForest()) return false;
        enabled = !enabled;
        await sync();
      } catch {
        enabled = false;
        clearTimeout(callTimer);
      }
      return enabled;
    },

    setNight(value) {
      if (night === Boolean(value)) return;
      night = Boolean(value);
      if (windFilter) windFilter.frequency.setTargetAtTime(night ? 540 : 880, context.currentTime, 2);
    },

    suspend(value) {
      if (paused === Boolean(value)) return;
      paused = Boolean(value);
      void sync();
    },

    fx(type) {
      if (!active() || context?.state !== 'running' || context.currentTime - lastEffect < 0.045) return;
      lastEffect = context.currentTime;
      switch (type) {
        case 'gather':
          tone(230, 76, 0.105, 0.21, 0, 'triangle');
          tone(710, 270, 0.048, 0.058);
          break;
        case 'craft':
          tone(440, 480, 0.075, 0.13, 0, 'triangle');
          tone(660, 720, 0.14, 0.11, 0.085, 'triangle');
          break;
        case 'select':
          tone(520, 380, 0.046, 0.08, 0, 'triangle');
          break;
        case 'use':
        case 'eat':
          tone(330, 200, 0.051, 0.085, 0, 'triangle');
          tone(225, 170, 0.065, 0.065, 0.084, 'triangle');
          break;
        case 'drink':
          tone(310, 510, 0.095, 0.095);
          tone(240, 480, 0.1, 0.065, 0.12);
          break;
      }
    }
  };
}
