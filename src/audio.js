import { INSTRU_VOLUME } from './riddims.js';

// La piste 0 est l'instru.
const volume = (i) => (i ? 1 : INSTRU_VOLUME);

export class Sound {
  tracks = [];

  // À appeler dans un clic : les navigateurs refusent le son sinon.
  unlock() {
    if (!this.ctx) {
      // Sur iPhone, laisse passer le son même en mode silencieux.
      try { navigator.audioSession.type = 'playback'; } catch { /* absent ailleurs */ }
      const c = (this.ctx = new (window.AudioContext || window.webkitAudioContext)());
      this.master = c.createGain();
      this.duck = c.createGain();
      this.analyser = c.createAnalyser();
      this.analyser.fftSize = 512;
      this.analyser.smoothingTimeConstant = 0.7;
      this.bins = new Uint8Array(this.analyser.frequencyBinCount);
      this.duck.connect(this.analyser);
      this.duck.connect(this.master).connect(c.destination);

      const buffer = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      const hiss = c.createBufferSource(), band = c.createBiquadFilter();
      hiss.buffer = buffer; hiss.loop = true;
      band.type = 'bandpass'; band.frequency.value = 3200; band.Q.value = 0.4;
      this.lean = c.createGain(); this.lean.gain.value = 0;
      this.burst = c.createGain(); this.burst.gain.value = 0;
      hiss.connect(band);
      band.connect(this.lean).connect(this.master);
      band.connect(this.burst).connect(this.master);
      hiss.start();
      document.addEventListener('visibilitychange', () => (document.hidden ? c.suspend() : c.resume()));
    }
    return this.ctx.resume();
  }

  load(urls) {
    return Promise.all(urls.map(async (url) => {
      const r = await fetch(url);
      if (!r.ok) throw new Error(`${url} : ${r.status}`);
      return this.ctx.decodeAudioData(await r.arrayBuffer());
    }));
  }

  // Toutes les pistes partent au même instant et tournent ensemble : seul le volume change.
  start(buffers, loop) {
    this.stop();
    this.loop = Math.min(loop || Infinity, ...buffers.map((b) => b.duration));
    this.t0 = this.ctx.currentTime + 0.08;
    this.tracks = buffers.map((buffer, i) => {
      const src = this.ctx.createBufferSource(), gain = this.ctx.createGain();
      src.buffer = buffer; src.loop = true; src.loopEnd = this.loop;
      gain.gain.value = i ? 0 : volume(0);
      src.connect(gain).connect(this.duck);
      src.start(this.t0);
      return { src, gain };
    });
  }

  stop() {
    this.tracks.forEach(({ src, gain }) => { src.stop(); gain.disconnect(); });
    this.tracks = [];
    this.setLean(0);
  }

  get position() { return Math.max(0, this.ctx.currentTime - this.t0) % this.loop; }

  zap(i) {
    const t = this.ctx.currentTime, d = this.duck.gain, b = this.burst.gain;
    this.tracks.forEach(({ gain }, k) => gain.gain.setTargetAtTime(k === i ? volume(k) : 0, t + 0.09, 0.02));
    d.cancelScheduledValues(t); d.setTargetAtTime(0.12, t, 0.012); d.setTargetAtTime(1, t + 0.2, 0.05);
    b.cancelScheduledValues(t); b.setTargetAtTime(0.28, t, 0.008); b.setTargetAtTime(0, t + 0.17, 0.045);
  }

  // La réception se brouille quand la tête approche du point de zap.
  setLean(v) { this.lean?.gain.setTargetAtTime(v * v * 0.06, this.ctx.currentTime, 0.05); }

  levels() {
    this.analyser.getByteFrequencyData(this.bins);
    return this.bins;
  }
}
