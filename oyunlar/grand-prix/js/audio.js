'use strict';
// Web Audio ile sentezlenen V8 motor sesi, lastik, rüzgâr, kerb ve çarpışma sesleri.

const AUDIO = {
  ctx: null, master: null, ready: false, vol: 0.8,
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
    const c = this.ctx;
    this.master = c.createGain(); this.master.gain.value = this.vol; this.master.connect(c.destination);
    const len = c.sampleRate * 2; const buf = c.createBuffer(1, len, c.sampleRate); const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noise = buf;
    this.shaper = c.createWaveShaper(); const curve = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; curve[i] = Math.tanh(x * 2.6); }
    this.shaper.curve = curve;
    this.player = this.makeEngine(true);
    this.others = [this.makeEngine(false), this.makeEngine(false), this.makeEngine(false)];
    this.squeal = this.makeNoise('bandpass', 1400, 6); this.wind = this.makeNoise('lowpass', 700, 0.5);
    this.rumble = this.makeNoise('lowpass', 120, 1); this.gravel = this.makeNoise('bandpass', 500, 0.6);
    this.rain = this.makeNoise('highpass', 3000, 0.3); this.crowd = this.makeNoise('bandpass', 900, 0.8);
    this.ready = true;
  },
  setVolume(v) { this.vol = v; if (this.master) this.master.gain.value = v; },
  // 2026 güç ünitesi sesi: 1.6 L V6 (krank devri başına 3 ateşleme), turbo ıslığı,
  // MGU-K elektrik motoru vınlaması, egzozdan çatırtı. Örnek ses kullanılmaz, tamamen sentez.
  makeEngine(main) {
    const c = this.ctx; const out = c.createGain(); out.gain.value = 0;
    const pan = c.createStereoPanner ? c.createStereoPanner() : null;
    const body = c.createGain(); body.gain.value = 1;
    const filt = c.createBiquadFilter(); filt.type = 'lowpass'; filt.frequency.value = 2500; filt.Q.value = 1.4;
    const peak = c.createBiquadFilter(); peak.type = 'peaking'; peak.frequency.value = 900; peak.Q.value = 1.2; peak.gain.value = 6;
    const sh = c.createWaveShaper(); sh.curve = this.shaper.curve; sh.oversample = '2x';
    const pre = c.createGain(); pre.gain.value = 0.5;
    const mk = (type, g) => { const o = c.createOscillator(); o.type = type; const gg = c.createGain(); gg.gain.value = g; o.connect(gg); gg.connect(pre); o.start(); return o; };
    const o1 = mk('sawtooth', 0.5), o2 = mk('square', 0.22), o3 = mk('sawtooth', 0.2), o4 = mk('triangle', 0.35);
    // ateşleme düzensizliği için genlik modülasyonu (V6 "hırıltısı")
    const am = c.createGain(); am.gain.value = 0.75; const lfo = c.createOscillator(); lfo.type = 'square'; const lfoG = c.createGain(); lfoG.gain.value = 0.25;
    lfo.connect(lfoG); lfoG.connect(am.gain); lfo.start();
    pre.connect(sh); sh.connect(am); am.connect(peak); peak.connect(filt); filt.connect(body); body.connect(out);
    // egzoz gürültüsü (devre bağlı bant geçiren)
    const ns = c.createBufferSource(); ns.buffer = this.noise; ns.loop = true; const nf = c.createBiquadFilter(); nf.type = 'bandpass'; nf.Q.value = 3; const ng = c.createGain(); ng.gain.value = 0;
    ns.connect(nf); nf.connect(ng); ng.connect(out); ns.start();
    const e = { o1, o2, o3, o4, lfo, filt, peak, out, pan, pre, nf, ng, main };
    if (main) {
      // turbo ıslığı + MGU-K vınlaması
      const tb = c.createOscillator(); tb.type = 'sine'; const tg = c.createGain(); tg.gain.value = 0; tb.connect(tg); tg.connect(out); tb.start();
      const tb2 = c.createOscillator(); tb2.type = 'sine'; const tg2 = c.createGain(); tg2.gain.value = 0; tb2.connect(tg2); tg2.connect(out); tb2.start();
      const mg = c.createOscillator(); mg.type = 'triangle'; const mgg = c.createGain(); mgg.gain.value = 0; mg.connect(mgg); mgg.connect(out); mg.start();
      Object.assign(e, { tb, tg, tb2, tg2, mg, mgg, boost: 0, lastLoad: 0 });
    }
    if (pan) { out.connect(pan); pan.connect(this.master); } else out.connect(this.master);
    return e;
  },
  makeNoise(type, f, q) {
    const c = this.ctx; const src = c.createBufferSource(); src.buffer = this.noise; src.loop = true;
    const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    const g = c.createGain(); g.gain.value = 0; src.connect(fl); fl.connect(g); g.connect(this.master); src.start();
    return { g, fl };
  },
  setEngine(e, rpm, load, vol, pan = 0, x = null) {
    if (!e) return; const t = this.ctx.currentTime;
    const f = rpm / 60 * 3; // V6: devir başına 3 ateşleme
    e.o1.frequency.setTargetAtTime(f, t, 0.015); e.o2.frequency.setTargetAtTime(f * 0.5, t, 0.015);
    e.o3.frequency.setTargetAtTime(f * 1.5, t, 0.015); e.o4.frequency.setTargetAtTime(f * 3.0, t, 0.015);
    e.lfo.frequency.setTargetAtTime(f / 3, t, 0.02);
    e.filt.frequency.setTargetAtTime(500 + load * 3800 + rpm * 0.16, t, 0.03);
    e.peak.frequency.setTargetAtTime(700 + rpm * 0.08, t, 0.03);
    e.pre.gain.setTargetAtTime(0.18 + load * 0.62, t, 0.03);
    e.nf.frequency.setTargetAtTime(f * 4, t, 0.03); e.ng.gain.setTargetAtTime(vol * (0.15 + load * 0.35), t, 0.04);
    e.out.gain.setTargetAtTime(vol, t, 0.04);
    if (e.pan) e.pan.pan.setTargetAtTime(Math.max(-1, Math.min(1, pan)), t, 0.05);
    if (e.main && x) {
      // turbo: gazla birlikte gecikmeli dolup boşalır
      e.boost += ((load > 0.5 ? Math.min(1, rpm / 11000) : 0) - e.boost) * (load > 0.5 ? 0.06 : 0.2);
      e.tb.frequency.setTargetAtTime(2600 + e.boost * 5200, t, 0.05); e.tb2.frequency.setTargetAtTime(5400 + e.boost * 7000, t, 0.05);
      e.tg.gain.setTargetAtTime(vol * 0.055 * e.boost, t, 0.05); e.tg2.gain.setTargetAtTime(vol * 0.02 * e.boost, t, 0.05);
      // MGU-K: hızla orantılı elektrik motoru sesi (verirken ve şarj ederken)
      const mgAmt = Math.min(1, Math.abs(x.ers || 0) + (x.brake > 0.2 ? 0.6 : 0));
      e.mg.frequency.setTargetAtTime(400 + x.speed * 70, t, 0.04); e.mgg.gain.setTargetAtTime(vol * 0.05 * mgAmt, t, 0.06);
      // gaz kesince egzoz çatırtısı ve wastegate fısıltısı
      if (e.lastLoad > 0.6 && load < 0.2 && rpm > 7000) { for (let k = 0; k < 4; k++) setTimeout(() => this.burst(2200 + Math.random() * 1500, 0.05, 0.22), k * 55 + Math.random() * 40); this.burst(6000, 0.25, 0.08); }
      e.lastLoad = load;
    }
  },
  shift(dir) {
    if (!this.ready || !this.player) return; const t = this.ctx.currentTime; const o = this.player.out.gain;
    // vites atışı: kısa ateşleme kesintisi + patlama
    o.cancelScheduledValues(t); const v = o.value; o.setValueAtTime(v * 0.35, t); o.linearRampToValueAtTime(v, t + 0.05);
    this.burst(dir > 0 ? 900 : 1600, 0.06, dir > 0 ? 0.35 : 0.25);
  },
  set(n, v, f) { if (!this.ready) return; const t = this.ctx.currentTime; this[n].g.gain.setTargetAtTime(v, t, 0.05); if (f) this[n].fl.frequency.setTargetAtTime(f, t, 0.05); },
  burst(freq = 120, dur = 0.25, vol = 0.6) {
    if (!this.ready) return; const c = this.ctx; const src = c.createBufferSource(); src.buffer = this.noise;
    const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = freq; const g = c.createGain();
    const t = c.currentTime; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(fl); fl.connect(g); g.connect(this.master); src.start(t, Math.random()); src.stop(t + dur + 0.05);
  },
  beep(freq = 880, dur = 0.12, vol = 0.25, type = 'square') {
    if (!this.ready) return; const c = this.ctx; const o = c.createOscillator(); o.type = type; o.frequency.value = freq;
    const g = c.createGain(); const t = c.currentTime; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.02);
  },
  pop() { this.burst(1800, 0.06, 0.25); },
  silence() {
    if (!this.ready) return;
    this.setEngine(this.player, 4000, 0, 0); for (const o of this.others) this.setEngine(o, 4000, 0, 0);
    for (const n of ['squeal', 'wind', 'rumble', 'gravel', 'rain', 'crowd']) this.set(n, 0);
    const p = this.player, t = this.ctx.currentTime; if (p && p.tg) { p.tg.gain.setTargetAtTime(0, t, 0.05); p.tg2.gain.setTargetAtTime(0, t, 0.05); p.mgg.gain.setTargetAtTime(0, t, 0.05); p.ng.gain.setTargetAtTime(0, t, 0.05); }
  },
};
