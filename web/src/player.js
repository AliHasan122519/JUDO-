import { planTempo } from './director.js';
// Plays one technique: 4 passes (fast / slow / slower / slowest) locked to the 4 narration sections, then a commentator cheer.
const PASS_AR = ['سريع', 'بطيء', 'أبطأ', 'الأبطأ'];
const TEMPO_AR = { normal: 'سرعة عادية', region: 'تباطؤ خفيف', medium: 'تباطؤ', heavy: 'حركة بطيئة' };
const EMPH = ['all', 'hands', 'feet', 'all'];
const NOMINAL = [1.25, 0.7, 0.45, 0.3];
const HOLD = 0.2;      // seconds a pass waits on its first pose
const TAIL = 0.35;     // seconds of rest at the end of a pass
const CPS = 12.5;      // spoken chars/sec estimate for device TTS

export class Player {
  constructor({ stage, audio, tts, onState }) {
    Object.assign(this, { stage, audio, tts, onState });
    this.playing = false; this.clock = 0; this.plan = null; this.pass = -1; this.mode = 'idle';
  }
  async load(tech, st) {
    this.stop();
    const token = (this.token = {});
    const long = st.narr === 'long' && tech.narrLong;
    const texts = long ? tech.narrLong : tech.narr;
    const meta = tech.audio && (long ? tech.audio.long : tech.audio.short);
    let buf = null;
    if (meta && st.voice !== false) buf = await this.audio.load(`audio/${long ? 'long' : 'short'}/${tech.id}.mp3`);
    if (token !== this.token) return null;
    const dur = tech.choreo.dur;
    let sec, D, mode;
    if (buf && meta) { sec = meta.sections.slice(0, 4); D = Math.max(meta.duration, buf.duration || 0); mode = 'audio'; }
    else {
      sec = []; let a = 0; texts.forEach((t) => { sec.push(a); a += Math.min(9, Math.max(1.6, t.length / CPS + 0.5)); }); D = a; mode = 'tts';
    }
    const bounds = [...sec, D];
    const passes = []; let prev = 9;
    for (let k = 0; k < 4; k++) {
      const len = Math.max(1, bounds[k + 1] - bounds[k]); const usable = Math.max(0.8, len - HOLD - TAIL);
      const vfit = dur / usable;
      let v = k === 0 ? Math.min(2.2, Math.max(1.0, vfit)) : Math.max(0.12, Math.min(vfit, prev * 0.85));
      prev = v;
      passes.push({ start: bounds[k], end: bounds[k + 1], v, a0: Math.max(0, dur - v * usable) }); // too-short pass => start later in the move
    }
    const tempo = planTempo(texts, bounds, tech.kind);   // automatic slow-motion plan for real video (speed follows the narration)
    const hype = st.commentary ? await this.audio.load(tech.kind === 'ground' ? 'audio/fx/hype_pin.mp3' : 'audio/fx/hype_ippon.mp3') : null;
    if (token !== this.token) return null;
    const H = hype ? Math.min(3.3, hype.duration) : 1.0;
    this.plan = { tech, texts, buf, mode, passes, D, H, total: D + H, hype, dur, st, tempo };
    this.ttsDone = {}; this.holdT = 0; this.clock = 0; this.pass = -1; this.landed = -1; this.tPrev = 0; this.outroFired = false; this.ev = 0; this.cu = 0; this.ytOut = false; this.curRate = 1; this.curKind = 'normal';
    this.render(0, 0);
    return this.plan;
  }
  get total() { return this.plan ? this.plan.total : 0; }
  async play() {
    if (!this.plan) return;
    this.audio.ensure(); this.audio.resume();
    if (this.clock >= this.plan.total - 0.05) this.restartState();
    const fresh = this.clock < 0.05, tok = (this.playTok = {});
    if (this.yt) {                      // the picture leads: the narration starts only once the video is really moving
      this.ytSync(fresh); this.vStall = 0; this.stalled = false;
      await this.ytWaitPlaying();
      if (tok !== this.playTok) return;
    }
    if (fresh) { this.pass = -1; this.startNarration(0); }
    else if (this.plan.mode === 'tts' && this.pass >= 0 && this.pass < 4) this.tts && this.tts.speak(this.plan.texts[this.pass], this.pass);
    this.playing = true; this.onState && this.onState();
  }
  // waits (max 6 s) until YouTube reports PLAYING and the time really advances; re-issues play() when the picture stays on the first frame
  async ytWaitPlaying() {
    const y = this.yt; if (!y) return; const t0 = performance.now(); let lastPlay = t0, base = null;
    while (performance.now() - t0 < 6000) {
      const st = y.state(), tm = y.time();
      if (st === 1) { if (base === null) base = tm; else if (tm - base > 0.2) return; }
      else base = null;
      if (performance.now() - lastPlay > 1200) { lastPlay = performance.now(); y.mute(); y.play(); }
      await new Promise((r) => setTimeout(r, 120));
    }
  }
  onTtsDone(k) { const p = this.plan; if (!p) return; this.ttsDone[k] = true; this.holdT = 0; if (this.playing && p.mode === 'tts' && this.pass === k && k < 4 && this.clock < p.passes[k].end - 0.05) this.clock = p.passes[k].end + 0.001; }
  restartState() { this.ttsDone = {}; this.holdT = 0; this.clock = 0; this.pass = -1; this.landed = -1; this.outroFired = false; this.ev = 0; this.cu = 0; this.ytOut = false; }
  // ---- real video (official YouTube player, silent): the app drives position and speed ----
  setDriver(d) { this.yt = d || null; this.ev = 0; this.cu = 0; this.ytOut = false; this.curRate = 1; this.curKind = 'normal'; }
  ytSync(fromStart) {
    const y = this.yt, p = this.plan; if (!y || !p) return;
    if (this.segHeld && !fromStart) { this.cvT = 0; return; }
    clearTimeout(this.cvT); y.cover(false);
    if (fromStart) {
      const sg = y.segment(); this.ev = 0; this.cu = 0; this.ytOut = false; this.segHeld = false;
      // the uploader's cut is played ONCE (never looped): its pace is fitted to the narration length (0.75x..1.5x), slow motion is applied on top
      this.base = sg.end && sg.end > sg.start ? Math.min(1.5, Math.max(0.75, (sg.end - sg.start) / Math.max(8, p.D))) : 1;
      y.seek(sg.start || 0); const e0 = p.tempo.events[0]; this.curRate = y.setRate((e0 ? e0.rate : 1) * this.base); this.curKind = e0 ? e0.kind : 'normal';
    }
    y.mute(); y.play();
  }
  ytTick() {
    const y = this.yt, p = this.plan, t = this.clock, a = this.audio;
    const ev = p.tempo.events, cu = p.tempo.cues;
    while (this.ev < ev.length && t >= ev[this.ev].t) { this.curRate = y.setRate(ev[this.ev].rate * (this.base || 1)); this.curKind = ev[this.ev].kind; this.ev++; }
    while (this.cu < cu.length && t >= cu[this.cu].t) {
      const c = cu[this.cu++]; if (!p.st.fx) continue;
      if (c.type === 'whoosh') a.whoosh(); else (p.tech.kind === 'ground' ? a.ding() : (p.tech.kind === 'solo' ? a.slap() : a.thud()));
    }
    if (t >= p.D && !this.ytOut) { this.ytOut = true; this.curRate = y.setRate(this.base || 1); this.curKind = 'normal'; }
    const now = performance.now();
    if (!this.segChk || now - this.segChk > 250) {          // the cut is played once: at its end the last frame is held (no loop, no restart)
      this.segChk = now; const sg = y.segment();
      if (sg.end && !this.segHeld && y.time() >= sg.end - 0.25) { this.segHeld = true; y.pause(); }
    }
  }
  startNarration(from) {
    const p = this.plan; this.audio.stopVoice(); this.tts && this.tts.stop();
    if (p.mode === 'audio' && p.buf) { this.audio.voiceT0 = this.audio.now() - from; this.audio.voiceSrc = this.audio.play(p.buf, { bus: 'voice', gain: 1 }); }
  }
  pause() { this.playTok = {}; if (this.yt) { this.yt.pause(); clearTimeout(this.cvT); this.cvT = setTimeout(() => this.yt && this.yt.cover(true), 900); }  this.video && this.video.el.pause(); this.playing = false; this.audio.pause(); this.tts && this.tts.stop(); this.onState && this.onState(); }
  stop() { this.playTok = {}; this.yt && this.yt.pause(); this.video && this.video.el.pause(); this.token = {}; this.playing = false; this.audio.stopVoice(); this.tts && this.tts.stop(); this.pass = -1; }
  seekPass(k) {
    const p = this.plan; if (!p) return; this.pass = -1; this.landed = -1; this.ttsDone = {}; this.holdT = 0;
    this.audio.stopVoice(); this.tts && this.tts.stop();
    this.clock = p.passes[k].start + 0.001;
    if (this.playing && p.mode === 'audio' && p.buf && this.audio.ctx) {
      const src = this.audio.ctx.createBufferSource(); src.buffer = p.buf; src.connect(this.audio.bus.voice);
      src.start(0, this.clock); this.audio.voiceSrc = src; this.audio.voiceT0 = this.audio.now() - this.clock;
    }
    if (!this.playing) this.render(0, 0);
  }
  // Called each animation frame
  tick(dt, userT) {
    const p = this.plan; if (!p) return null;
    if (this.playing) {
      if (this.yt && this.ytStalled(dt)) { /* video is buffering / stuck: narration and clock wait for it */ }
      else if (p.mode === 'audio' && p.buf && this.audio.voiceSrc && !this.audio.paused) this.clock = Math.min(p.total, this.audio.now() - this.audio.voiceT0);
      else {
        let nc = this.clock + dt;
        // device voice: a section is never cut off, the picture waits for the speech to finish (max 8 s)
        if (p.mode === 'tts' && this.pass >= 0 && this.pass < 4 && !this.ttsDone[this.pass]) { const lim = p.passes[this.pass].end - 0.02; if (nc > lim) { this.holdT = (this.holdT || 0) + dt; if (this.holdT < 8) nc = lim; } } else this.holdT = 0;
        this.clock = Math.min(p.total, nc);
      }
      if (this.clock >= p.total - 0.01) { this.playing = false; this.finish(); }
    }
    return this.render(dt, userT);
  }
  // true while the real video is not moving (buffering, stuck, blocked autoplay): everything waits; play() is re-issued
  ytStalled(dt) {
    const y = this.yt; if (this.segHeld) return false;
    const st = y.state();
    if (st === 0) { this.segHeld = true; return false; }          // reached its natural end: hold the last frame
    if (st === 1) { this.vStall = 0; if (this.stalled) { this.stalled = false; this.audio.resume(); } return false; }
    this.vStall = (this.vStall || 0) + dt;
    if (this.vStall > 0.5 && !this.stalled) { this.stalled = true; if (this.plan.mode === 'audio') this.audio.pause(); }
    if (this.vStall > 1.5) { this.vStall = 0.6; y.mute(); y.play(); }
    return this.stalled;
  }
  finish() { if (this.yt) { this.yt.pause(); clearTimeout(this.cvT); this.cvT = setTimeout(() => this.yt && this.yt.cover(true), 500); } this.onState && this.onState('done'); }
  render(dt, userT) {
    const p = this.plan, st = p.st, t = this.clock;
    let k = 3; if (t < p.D) { for (let i = 0; i < 4; i++) if (t >= p.passes[i].start) k = i; } else k = 4;
    const outro = k === 4;
    const ps = outro ? p.passes[3] : p.passes[k];
    let tAnim;
    if (outro) tAnim = p.dur;
    else { const loc = t - ps.start; tAnim = loc < HOLD ? ps.a0 : Math.min(p.dur, ps.a0 + (loc - HOLD) * ps.v); }
    if (k !== this.pass) { this.passChanged(k, outro); this.pass = k; this.landed = -1; this.tPrev = tAnim; }
    // landing SFX when crossing landAt
    const la = p.tech.choreo.landAt;
    if (this.playing && !this.yt && la != null && this.landed !== k && this.tPrev < la && tAnim >= la && st.fx) {
      this.landed = k; p.tech.kind === 'ground' ? this.audio.ding() : (p.tech.kind === 'solo' ? this.audio.slap() : this.audio.thud());
    }
    this.tPrev = tAnim;
    const fx = { emphasis: outro ? 'all' : EMPH[k], markers: st.markers !== false && !outro, tAnim, orbit: 1, clock: 7 * Math.sin(t * 0.55) };
    let labels = [];
    if (this.video) { const v = this.video; if (this.playing && v.el.currentTime >= v.end) v.el.pause(); }
    else if (this.yt) { if (this.playing) this.ytTick(); }
    else labels = this.stage.frame(tAnim, Math.min(dt || 1 / 60, 0.05), fx);
    const text = outro ? '' : p.texts[k];
    return { labels: st.labels === false ? [] : labels, pass: k, text, speed: this.yt ? this.curRate : (outro ? 0 : ps.v), passName: this.yt ? TEMPO_AR[this.curKind] : (outro ? '' : PASS_AR[k]), t, total: p.total, tAnim };
  }
  passChanged(k, outro) {
    const p = this.plan, st = p.st;
    if (!outro) this.stage.setCameraTarget(p.tech.cams[k]); else this.stage.setCameraTarget({ ...p.tech.cams[3], focus: 'pair', dist: p.tech.cams[3].dist * 1.05 });
    this.stage.cam.user.yaw = 0; this.stage.cam.user.pitch = 0; this.stage.cam.user.zoom = 1;
    if (this.video && !outro) { const v = this.video; v.el.currentTime = v.start; v.el.playbackRate = [1.5, 0.75, 0.5, 0.25][k]; v.el.play().catch(() => { }); }
    if (!this.playing) return;
    if (st.fx && k > 0 && !outro && !this.yt) this.audio.whoosh();
    if (p.mode === 'tts' && !outro) this.tts && this.tts.speak(p.texts[k], k);
    if (outro) { if (st.fx) this.audio.ding(); if (p.hype && !this.outroFired) { this.outroFired = true; this.audio.play(p.hype, { bus: 'fx', gain: 1.15 }); this.audio._sample('cheer', 0.6); } this.onState && this.onState('outro'); }
    if (k === 0 && st.fx) this.audio.whoosh();
  }
}
