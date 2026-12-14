// Web Audio engine: narration buffers, commentator clips, synthesized effects and a calm wordless "choir" pad.
export class AudioEngine {
  constructor() { this.ctx = null; this.cache = new Map(); this.vol = { voice: 1.15, fx: 0.5, amb: 0.1 }; this.voiceT0 = 0; this.voiceSrc = null; this.ambOn = false; }
  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
      this.ctx = new AC();
      const c = this.ctx;
      // master chain: gentle compressor + limiter so effects/ambience never distort or bury the narration
      const comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.knee.value = 14; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.25;
      const lim = c.createDynamicsCompressor(); lim.threshold.value = -2; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.08;
      comp.connect(lim); lim.connect(c.destination);
      this.bus = {}; for (const k of ['voice', 'fx', 'amb']) { const g = c.createGain(); g.gain.value = this.vol[k]; g.connect(comp); this.bus[k] = g; }
      const n = c.createBuffer(1, c.sampleRate, c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.noise = n;
    }
    if (this.ctx.state === 'suspended' && !this.paused) this.ctx.resume();
    return true;
  }
  setVolume(k, v) { this.vol[k] = v; if (this.bus) this.bus[k].gain.value = v; }
  async load(url) {
    if (this.cache.has(url)) return this.cache.get(url);
    const p = (async () => { if (!this.ensure()) return null; try { const r = await fetch(url); if (!r.ok) return null; const ab = await r.arrayBuffer(); return await new Promise((res) => { const q = this.ctx.decodeAudioData(ab, res, () => res(null)); if (q && q.catch) q.catch(() => res(null)); }); } catch (e) { return null; } })();
    this.cache.set(url, p); return p;
  }
  play(buf, { bus = 'fx', gain = 1, rate = 1, when = 0 } = {}) {
    if (!buf || !this.ensure()) return null;
    const s = this.ctx.createBufferSource(); s.buffer = buf; s.playbackRate.value = rate;
    const g = this.ctx.createGain(); g.gain.value = gain; s.connect(g); g.connect(this.bus[bus]);
    s.start(this.ctx.currentTime + when); return s;
  }
  startVoice(buf) { this.stopVoice(); if (!buf) return; this.voiceT0 = this.ctx.currentTime; this.voiceSrc = this.play(buf, { bus: 'voice' }); }
  stopVoice() { try { this.voiceSrc && this.voiceSrc.stop(); } catch (e) { } this.voiceSrc = null; }
  now() { return this.ctx ? this.ctx.currentTime : 0; }
  pause() { this.paused = true; if (this.ctx && this.ctx.state === 'running') this.ctx.suspend(); }
  resume() { this.paused = false; if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); }

  // ---- synthesized effects (original, no licensing) ----
  _env(g, t, a, d, peak) { g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
  _noise(t, dur, type, f0, f1, peak, a = 0.01) {
    const c = this.ctx, s = c.createBufferSource(); s.buffer = this.noise; s.loop = true;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur); f.Q.value = type === 'bandpass' ? 1.2 : 0.7;
    const g = c.createGain(); this._env(g, t, a, dur, peak); s.connect(f); f.connect(g); g.connect(this.bus.fx); s.start(t); s.stop(t + dur + a + 0.05);
  }
  _tone(t, f0, f1, dur, peak, type = 'sine') {
    const c = this.ctx, o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = c.createGain(); this._env(g, t, 0.005, dur, peak); o.connect(g); g.connect(this.bus.fx); o.start(t); o.stop(t + dur + 0.05);
  }
  // Real sound effects (CC0, SFXMint) override the synthesized ones when the files exist in audio/sfx/ (thud, whoosh, slap, ding, cheer .mp3)
  preloadSfx() {
    if (this._sfxP) return this._sfxP; this.sfx = {};
    this._sfxP = Promise.all(['thud', 'whoosh', 'slap', 'ding', 'cheer'].map(async (k) => { try { const b = await this.load(`audio/sfx/${k}.mp3`); if (b) this.sfx[k] = b; } catch (e) { } }));
    return this._sfxP;
  }
  _sample(k, gain = 0.9) { const b = this.sfx && this.sfx[k]; if (!b || !this.ensure()) return false; this.play(b, { bus: 'fx', gain }); return true; }
  whoosh() { if (this._sample('whoosh', 0.6)) return; if (!this.ensure()) return; const t = this.ctx.currentTime; this._noise(t, 0.38, 'bandpass', 350, 2600, 0.35, 0.08); }
  thud() { if (this._sample('thud', 0.8)) return; if (!this.ensure()) return; const t = this.ctx.currentTime; this._tone(t, 130, 42, 0.3, 0.6); this._noise(t, 0.18, 'lowpass', 900, 120, 0.35, 0.004); }
  slap() { if (this._sample('slap')) return; if (!this.ensure()) return; const t = this.ctx.currentTime; this._noise(t, 0.09, 'highpass', 1800, 4000, 0.5, 0.002); this._tone(t, 160, 70, 0.14, 0.4); }
  ding() { if (this._sample('ding', 0.8)) return; if (!this.ensure()) return; const t = this.ctx.currentTime; this._tone(t, 880, 880, 0.7, 0.35); this._tone(t + 0.04, 1320, 1320, 0.55, 0.22); this._tone(t + 0.08, 1760, 1760, 0.4, 0.12); }
  click() { if (!this.ensure()) return; const t = this.ctx.currentTime; this._tone(t, 1400, 900, 0.05, 0.2); }

  // ---- calm wordless vocal pad ("aaah" choir): detuned saws through vowel formants, slow swells ----
  ambient(on) {
    this.ambOn = on; if (!this.ensure()) return;
    clearInterval(this.ambTimer); this.ambTimer = null;
    if (!on) { if (this.ambMaster) { const t = this.ctx.currentTime; this.ambMaster.gain.cancelScheduledValues(t); this.ambMaster.gain.setTargetAtTime(0.0001, t, 0.4); } return; }
    const c = this.ctx;
    if (!this.ambMaster) { this.ambMaster = c.createGain(); this.ambMaster.gain.value = 0.0001; this.ambMaster.connect(this.bus.amb); }
    this.ambMaster.gain.cancelScheduledValues(c.currentTime); this.ambMaster.gain.setTargetAtTime(0.35, c.currentTime, 1.2);
    const chords = [[146.83, 220, 293.66, 369.99], [130.81, 196, 261.63, 329.63], [123.47, 185, 246.94, 311.13], [146.83, 220, 293.66, 440]];
    let i = 0;
    const swell = () => { const ch = chords[i++ % chords.length]; ch.forEach((f, k) => this._voice(f, k)); };
    swell(); this.ambTimer = setInterval(() => { if (!this.paused) swell(); }, 5200);
  }
  _voice(freq, idx) {
    const c = this.ctx, t = c.currentTime, dur = 6.4;
    const out = c.createGain(); out.gain.setValueAtTime(0.0001, t); out.gain.linearRampToValueAtTime(0.07, t + 2.2); out.gain.linearRampToValueAtTime(0.0001, t + dur);
    const pan = c.createStereoPanner ? c.createStereoPanner() : null; if (pan) { pan.pan.value = (idx - 1.5) * 0.35; out.connect(pan); pan.connect(this.ambMaster); } else out.connect(this.ambMaster);
    const vib = c.createOscillator(); vib.frequency.value = 4.6 + idx * 0.3; const vg = c.createGain(); vg.gain.value = 7; vib.connect(vg);
    for (const det of [-7, 0, 6]) {
      const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = freq; o.detune.value = det; vg.connect(o.detune);
      for (const [fq, q, gn] of [[800, 9, 1], [1150, 10, 0.55], [2800, 12, 0.25]]) {
        const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = fq; f.Q.value = q; const g = c.createGain(); g.gain.value = gn * 0.5; o.connect(f); f.connect(g); g.connect(out);
      }
      o.start(t); o.stop(t + dur + 0.1);
    }
    vib.start(t); vib.stop(t + dur + 0.1);
  }
}
