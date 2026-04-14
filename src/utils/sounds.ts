let audioCtx: AudioContext | null = null;
let _enabled = true;
let ambientNodes: { source: AudioBufferSourceNode; gain: GainNode } | null = null;

function ctx(): AudioContext {
  if (!audioCtx) audioCtx = new AudioContext();
  return audioCtx;
}

export function setSoundEnabled(on: boolean) {
  _enabled = on;
  if (on) {
    startAmbientWaves();
  } else {
    stopAmbientWaves();
  }
}

export function isSoundEnabled() {
  return _enabled;
}

export function playSplash() {
  if (!_enabled) return;
  const ac = ctx();
  const duration = 0.4;
  const bufferSize = ac.sampleRate * duration;
  const buffer = ac.createBuffer(1, bufferSize, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    const t = i / ac.sampleRate;
    data[i] = (Math.random() * 2 - 1) * Math.exp(-t * 10) * 0.3;
  }
  const source = ac.createBufferSource();
  source.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 800;
  source.connect(filter).connect(ac.destination);
  source.start();
}

export function playFoghorn() {
  if (!_enabled) return;
  const ac = ctx();
  const osc1 = ac.createOscillator();
  const osc2 = ac.createOscillator();
  const gain = ac.createGain();

  osc1.type = 'sawtooth';
  osc1.frequency.setValueAtTime(110, ac.currentTime);
  osc1.frequency.linearRampToValueAtTime(95, ac.currentTime + 1.5);

  osc2.type = 'sawtooth';
  osc2.frequency.setValueAtTime(112, ac.currentTime);
  osc2.frequency.linearRampToValueAtTime(97, ac.currentTime + 1.5);

  gain.gain.setValueAtTime(0, ac.currentTime);
  gain.gain.linearRampToValueAtTime(0.25, ac.currentTime + 0.3);
  gain.gain.setValueAtTime(0.25, ac.currentTime + 1.0);
  gain.gain.linearRampToValueAtTime(0, ac.currentTime + 1.8);

  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 400;

  osc1.connect(gain);
  osc2.connect(gain);
  gain.connect(filter).connect(ac.destination);

  osc1.start();
  osc2.start();
  osc1.stop(ac.currentTime + 2);
  osc2.stop(ac.currentTime + 2);
}

export function playDing() {
  if (!_enabled) return;
  const ac = ctx();
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = 'sine';
  osc.frequency.value = 880;
  gain.gain.setValueAtTime(0.2, ac.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.5);
  osc.connect(gain).connect(ac.destination);
  osc.start();
  osc.stop(ac.currentTime + 0.5);
}

export function playWhoosh() {
  if (!_enabled) return;
  const ac = ctx();
  const duration = 0.3;
  const bufferSize = ac.sampleRate * duration;
  const buffer = ac.createBuffer(1, bufferSize, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    const t = i / ac.sampleRate;
    const env = Math.sin((t / duration) * Math.PI);
    data[i] = (Math.random() * 2 - 1) * env * 0.15;
  }
  const source = ac.createBufferSource();
  source.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(2000, ac.currentTime);
  filter.frequency.linearRampToValueAtTime(500, ac.currentTime + duration);
  filter.Q.value = 2;
  source.connect(filter).connect(ac.destination);
  source.start();
}

// --- Ambient gentle waves (looping) ---

function createWaveBuffer(ac: AudioContext): AudioBuffer {
  const duration = 4;
  const sampleRate = ac.sampleRate;
  const length = sampleRate * duration;
  const buffer = ac.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);

  for (let i = 0; i < length; i++) {
    const t = i / sampleRate;
    // Slow wave surges that rise and fall like real waves
    const surge1 = Math.sin(t * Math.PI * 2 / 3.2) * 0.5 + 0.5;
    const surge2 = Math.sin(t * Math.PI * 2 / 2.1 + 1.2) * 0.3 + 0.5;
    const noise = Math.random() * 2 - 1;
    const envelope = surge1 * 0.6 + surge2 * 0.4;
    data[i] = noise * envelope * 0.08;
  }

  // Smooth loop edges to avoid clicks
  const fade = Math.min(2000, length / 4);
  for (let i = 0; i < fade; i++) {
    const ramp = i / fade;
    data[i] *= ramp;
    data[length - 1 - i] *= ramp;
  }

  return buffer;
}

export function startAmbientWaves() {
  if (!_enabled || ambientNodes) return;
  const ac = ctx();

  const buffer = createWaveBuffer(ac);
  const source = ac.createBufferSource();
  source.buffer = buffer;
  source.loop = true;

  const lp = ac.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 500;

  const gain = ac.createGain();
  gain.gain.setValueAtTime(0, ac.currentTime);
  gain.gain.linearRampToValueAtTime(1, ac.currentTime + 2);

  source.connect(lp).connect(gain).connect(ac.destination);
  source.start();

  ambientNodes = { source, gain };
}

export function stopAmbientWaves() {
  if (!ambientNodes) return;
  const ac = ctx();
  const { source, gain } = ambientNodes;

  gain.gain.setValueAtTime(gain.gain.value, ac.currentTime);
  gain.gain.linearRampToValueAtTime(0, ac.currentTime + 1);
  setTimeout(() => {
    try { source.stop(); } catch (_) { /* already stopped */ }
  }, 1100);

  ambientNodes = null;
}
