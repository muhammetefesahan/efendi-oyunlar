// Efendi Arcade · ortak oyun motoru
// 480×270 piksel sahne, klavye + dokunmatik tuş takımı, dokunma/tıklama, ses, kayıt, parçacık, sarsıntı.
(function () {
  'use strict';
  const W = 480, H = 270;
  const R = {
    ink: '#0d0709', ink2: '#1a0d10', border: '#3a1a1e', cream: '#fff1d2', fez: '#c8322b', fezD: '#9e2420',
    gold: '#ffcf3a', goldD: '#c8962a', skin: '#f2c79b', must: '#2b1a12', teal: '#5fd7ff', dim: '#a8958c', blue: '#2236c8',
  };
  const A = { W, H, R, t: 0, dt: 1 / 60, dokunmatik: false };
  window.A = A;

  // ---------- sahne ----------
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H; cv.id = 'ekran';
  const g = cv.getContext('2d');
  g.imageSmoothingEnabled = false;
  A.g = g; A.cv = cv;
  document.addEventListener('DOMContentLoaded', () => document.body.appendChild(cv));
  if (document.body) document.body.appendChild(cv);
  let olcek = 1, ox = 0, oy = 0;
  function boyutla() {
    const vw = innerWidth, vh = innerHeight;
    olcek = Math.min(vw / W, vh / H);
    const w = Math.floor(W * olcek), h = Math.floor(H * olcek);
    cv.style.width = w + 'px'; cv.style.height = h + 'px';
    const r = cv.getBoundingClientRect(); ox = r.left; oy = r.top;
  }
  addEventListener('resize', () => { boyutla(); setTimeout(boyutla, 200); });
  addEventListener('orientationchange', () => setTimeout(boyutla, 300));
  setTimeout(boyutla, 0);

  // ---------- klavye ----------
  const tus = new Set(), tusYeni = new Set(), tusYeniK = new Set(); let adimda = false;
  addEventListener('keydown', e => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (!tus.has(e.code)) { tusYeni.add(e.code); tusYeniK.add(e.code); }
    tus.add(e.code); A.dokunmatik = false; sesAc();
    if (e.code === 'Escape' || e.code === 'KeyP') A.duraklat(!A.durdu);
  });
  addEventListener('keyup', e => tus.delete(e.code));
  addEventListener('blur', () => tus.clear());

  // ---------- dokunma / fare ----------
  const parmak = new Map(); // id → {x,y}
  const P = { x: -99, y: -99, basili: false, bas: false, birak: false, bx: 0, by: 0 };
  A.p = P;
  function koor(e) { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H }; }
  cv.addEventListener('pointerdown', e => {
    e.preventDefault(); sesAc();
    if (e.pointerType === 'touch') A.dokunmatik = true;
    try { cv.setPointerCapture(e.pointerId); } catch (_) {}
    const k = koor(e); parmak.set(e.pointerId, k);
    if (!P.basili) { P.id = e.pointerId; P.x = k.x; P.y = k.y; P.bx = k.x; P.by = k.y; P.basili = true; P.bas = true; }
  });
  cv.addEventListener('pointermove', e => {
    const k = koor(e);
    if (parmak.has(e.pointerId)) parmak.set(e.pointerId, k);
    if (e.pointerId === P.id || !P.basili) { P.x = k.x; P.y = k.y; }
  });
  function bitti(e) {
    parmak.delete(e.pointerId);
    if (e.pointerId === P.id && P.basili) { P.basili = false; P.birak = true; P.id = null; }
  }
  cv.addEventListener('pointerup', bitti); cv.addEventListener('pointercancel', bitti);
  cv.addEventListener('contextmenu', e => e.preventDefault());
  A.parmaklar = () => [...parmak.values()];

  // ---------- sanal tuş takımı ----------
  // A.tuslar([{id:'sol', l:'◀', x, y, r, k:['ArrowLeft','KeyA']}, ...])
  let pad = [];
  A.tuslar = liste => { pad = liste || []; };
  function padBasili(b) {
    for (const f of parmak.values()) if (Math.hypot(f.x - b.x, f.y - b.y) < b.r * 1.25) return true;
    return false;
  }
  const padOnce = new Set(), padSimdi = new Set(), padYeni = new Set();
  A.bas = id => { // basılı mı
    const b = pad.find(q => q.id === id);
    if (b && b.k && b.k.some(c => tus.has(c))) return true;
    return padSimdi.has(id);
  };
  A.yeni = id => { // bu karede yeni mi basıldı
    const b = pad.find(q => q.id === id);
    if (b && b.k && b.k.some(c => tusYeni.has(c))) return true;
    return padYeni.has(id);
  };
  A.tus = c => tus.has(c);
  A.tusYeni = c => adimda ? tusYeni.has(c) : (tusYeniK.has(c) && (tusYeniK.delete(c), true));
  function padCiz() {
    if (!A.dokunmatik || !pad.length) return;
    g.save();
    for (const b of pad) {
      const on = padSimdi.has(b.id), r = b.r;
      g.globalAlpha = on ? .85 : .5;
      g.fillStyle = 'rgba(0,0,0,.55)'; g.beginPath(); g.arc(b.x, b.y + 2, r, 0, 7); g.fill();
      g.fillStyle = on ? R.gold : 'rgba(255,241,210,.22)'; g.beginPath(); g.arc(b.x, b.y + (on ? 1 : 0), r - 2, 0, 7); g.fill();
      g.strokeStyle = on ? '#fff3a0' : 'rgba(255,241,210,.6)'; g.lineWidth = 2; g.beginPath(); g.arc(b.x, b.y + (on ? 1 : 0), r - 2, 0, 7); g.stroke();
      g.globalAlpha = on ? 1 : .85;
      A.yaz(b.l, b.x, b.y + 1 + (on ? 1 : 0), { boy: b.boy || 10, renk: on ? R.ink : R.cream, hiza: 'center', golge: !on });
    }
    g.restore();
  }

  // ---------- yazı ----------
  // font: 'ps' Press Start 2P (8'in katları), 'px' Pixelify Sans
  A.yaz = (s, x, y, o = {}) => {
    const boy = o.boy || 8, font = o.font || 'ps';
    g.font = (font === 'ps' ? '' : (o.kalin ? 'bold ' : '')) + boy + 'px ' + (font === 'ps' ? '"Press Start 2P"' : '"Pixelify Sans"') + ', monospace';
    g.textAlign = o.hiza || 'left'; g.textBaseline = o.taban || 'middle';
    if (o.golge !== false) { g.fillStyle = o.golgeRenk || 'rgba(0,0,0,.75)'; g.fillText(s, x + 1, y + 1); }
    g.fillStyle = o.renk || R.cream; g.fillText(s, x, y);
  };
  A.olc = (s, boy = 8, font = 'ps') => { g.font = boy + 'px ' + (font === 'ps' ? '"Press Start 2P"' : '"Pixelify Sans"'); return g.measureText(s).width; };
  A.satirla = (s, gen, boy = 8, font = 'px') => {
    const out = []; let sat = '';
    for (const k of s.split(' ')) { const d = sat ? sat + ' ' + k : k; if (A.olc(d, boy, font) > gen && sat) { out.push(sat); sat = k; } else sat = d; }
    if (sat) out.push(sat); return out;
  };

  // ---------- düğme (anlık) ----------
  let tiklandi = false;
  A.dugme = (x, y, w, h, etiket, o = {}) => {
    const ust = P.x >= x && P.x <= x + w && P.y >= y && P.y <= y + h;
    const bas = ust && P.basili && P.bx >= x && P.bx <= x + w && P.by >= y && P.by <= y + h;
    const pasif = o.pasif, ana = pasif ? '#3a2a2e' : (o.renk || R.fez), alt = pasif ? '#1e1416' : (o.alt || R.fezD);
    const dy = bas ? 3 : 0;
    x = Math.round(x); y = Math.round(y);
    g.fillStyle = '#000'; g.fillRect(x - 1, y - 1 + dy, w + 2, h + 2 - dy);          // dış hat
    g.fillStyle = alt; g.fillRect(x, y + dy, w, h - dy);                             // gölge tabanı
    g.fillStyle = ana; g.fillRect(x, y + dy, w, h - dy - (bas ? 1 : 4));             // yüz
    g.fillStyle = 'rgba(255,255,255,' + (pasif ? .06 : .28) + ')'; g.fillRect(x + 1, y + dy + 1, w - 2, 1); g.fillRect(x + 1, y + dy + 1, 1, h - dy - 6 > 0 ? h - dy - 6 : 1); // ışık
    g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(x + 1, y + dy + Math.floor((h - dy - 4) / 2), w - 2, Math.ceil((h - dy - 4) / 2)); // alt yarı koyu (piksel degrade)
    if (ust && !pasif && !A.dokunmatik) { g.fillStyle = 'rgba(255,241,210,.14)'; g.fillRect(x, y + dy, w, h - dy - 4); }
    if (o.ikon) o.ikon(x + 6, y + dy + (h - 4) / 2);
    A.yaz(etiket, x + w / 2 + (o.ikon ? 6 : 0), y + (h - 4) / 2 + dy + 1, { boy: o.boy || 8, hiza: 'center', renk: pasif ? '#7a6a66' : (o.yazi || R.cream), font: o.font, golgeRenk: 'rgba(0,0,0,.6)' });
    if (!pasif && P.birak && !tiklandi && P.x >= x && P.x <= x + w && P.y >= y && P.y <= y + h && P.bx >= x - 4 && P.bx <= x + w + 4 && P.by >= y - 4 && P.by <= y + h + 4) {
      tiklandi = true; P.birak = false; A.ses('tik'); return true;
    }
    return false;
  };
  A.kutu = (x, y, w, h, renk = R.ink2, kenar = R.border) => {
    g.fillStyle = kenar; g.fillRect(x - 2, y - 2, w + 4, h + 4);
    g.fillStyle = renk; g.fillRect(x, y, w, h);
  };
  // Piksel çerçeveli panel: dış siyah hat, açık üst-sol kenar, koyu alt-sağ kenar, köşe perçinleri, isteğe bağlı başlık şeridi
  A.panel = (x, y, w, h, o = {}) => {
    const zemin = o.zemin || '#1e1014', acik = o.acik || '#5a2a30', koyu = o.koyu || '#0a0406', serit = o.serit || R.fez;
    g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(x + 4, y + 5, w, h);        // gölge
    g.fillStyle = '#000'; g.fillRect(x - 2, y - 2, w + 4, h + 4);
    g.fillStyle = koyu; g.fillRect(x, y, w, h);
    g.fillStyle = acik; g.fillRect(x, y, w - 2, h - 2);
    g.fillStyle = zemin; g.fillRect(x + 2, y + 2, w - 4, h - 4);
    // ince doku
    g.fillStyle = 'rgba(255,255,255,.025)'; for (let i = y + 4; i < y + h - 4; i += 3) g.fillRect(x + 3, i, w - 6, 1);
    for (const [px, py] of [[x + 3, y + 3], [x + w - 6, y + 3], [x + 3, y + h - 6], [x + w - 6, y + h - 6]]) { g.fillStyle = '#000'; g.fillRect(px, py, 3, 3); g.fillStyle = R.goldD; g.fillRect(px, py, 2, 2); g.fillStyle = '#fff3a0'; g.fillRect(px, py, 1, 1); }
    if (o.baslik) {
      g.fillStyle = '#000'; g.fillRect(x + 8, y - 9, w - 16, 18);
      g.fillStyle = serit; g.fillRect(x + 9, y - 8, w - 18, 16);
      g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(x + 9, y - 8, w - 18, 1);
      g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x + 9, y, w - 18, 8);
      A.yaz(o.baslik, x + w / 2, y + 1, { boy: 8, hiza: 'center', renk: R.cream });
    }
  };
  // Gradyan dolgulu büyük başlık
  A.baslik = (s, x, y, boy = 24, r1 = '#fff3a0', r2 = R.gold, r3 = '#c86a1a') => {
    g.font = boy + 'px "Press Start 2P", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#000'; for (const [dx, dy] of [[-2, 0], [2, 0], [0, -2], [0, 2], [2, 2], [-2, 2], [2, -2], [-2, -2]]) g.fillText(s, x + dx, y + dy);
    g.fillStyle = R.fezD; g.fillText(s, x + 3, y + 4); g.fillStyle = '#000'; g.fillText(s, x + 2, y + 2);
    const gr = g.createLinearGradient(0, y - boy / 2, 0, y + boy / 2); gr.addColorStop(0, r1); gr.addColorStop(.5, r2); gr.addColorStop(1, r3);
    g.fillStyle = gr; g.fillText(s, x, y);
  };
  // Tohumlu rastgele + boş tuval
  A.tohum = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  A.tuval = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.imageSmoothingEnabled = false; return [c, x]; };
  A.dokundu = (x, y, w, h) => { if (P.birak && !tiklandi && P.x >= x && P.x <= x + w && P.y >= y && P.y <= y + h) { tiklandi = true; P.birak = false; return true; } return false; };

  // ---------- ses (küçük sentez) ----------
  let ac = null, ana = null; A.sesAcik = true;
  function sesAc() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
    try { ac = new (window.AudioContext || window.webkitAudioContext)(); ana = ac.createGain(); ana.gain.value = 0.35; ana.connect(ac.destination); A.ac = ac; A.ana = ana; } catch (_) {}
  }
  A.sesAc = sesAc;
  function nota(tip, f1, f2, sure, ses = 0.5, gec = 0) {
    if (!ac || !A.sesAcik) return;
    const t = ac.currentTime + gec, o = ac.createOscillator(), v = ac.createGain();
    o.type = tip; o.frequency.setValueAtTime(f1, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + sure);
    v.gain.setValueAtTime(ses, t); v.gain.exponentialRampToValueAtTime(0.001, t + sure);
    o.connect(v); v.connect(ana); o.start(t); o.stop(t + sure + 0.02);
  }
  let gurultu = null;
  function patlama(sure = 0.4, ses = 0.6, kesim = 1200) {
    if (!ac || !A.sesAcik) return;
    if (!gurultu) { gurultu = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = gurultu.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), v = ac.createGain(), t = ac.currentTime;
    s.buffer = gurultu; f.type = 'lowpass'; f.frequency.setValueAtTime(kesim, t); f.frequency.exponentialRampToValueAtTime(60, t + sure);
    v.gain.setValueAtTime(ses, t); v.gain.exponentialRampToValueAtTime(0.001, t + sure);
    s.connect(f); f.connect(v); v.connect(ana); s.start(t); s.stop(t + sure);
  }
  A.nota = nota; A.gurultu = patlama;
  const sesler = {
    tik: () => nota('square', 660, 880, 0.05, 0.2),
    vur: () => { patlama(0.12, 0.5, 2500); nota('square', 180, 60, 0.1, 0.4); },
    agir: () => { patlama(0.25, 0.8, 1800); nota('sawtooth', 120, 40, 0.2, 0.5); },
    patla: () => { patlama(0.6, 0.9, 1500); nota('sawtooth', 90, 30, 0.5, 0.5); },
    zipla: () => nota('square', 300, 600, 0.12, 0.25),
    para: () => { nota('square', 988, 988, 0.06, 0.25); nota('square', 1319, 1319, 0.15, 0.25, 0.06); },
    kotu: () => nota('sawtooth', 300, 80, 0.35, 0.35),
    iyi: () => { nota('square', 523, 523, 0.1, 0.25); nota('square', 659, 659, 0.1, 0.25, 0.1); nota('square', 784, 784, 0.2, 0.25, 0.2); },
    firlat: () => nota('triangle', 200, 700, 0.18, 0.4),
    kaz: () => patlama(0.06, 0.25, 600),
    ates: () => { patlama(0.2, 0.6, 3000); nota('square', 400, 90, 0.15, 0.3); },
    su: () => patlama(0.35, 0.5, 900),
    kilic: () => nota('sawtooth', 1200, 300, 0.08, 0.2),
  };
  A.ses = ad => { try { sesler[ad] && sesler[ad](); } catch (_) {} };

  // ---------- kayıt ----------
  A.oku = (ad, varsay) => { try { const v = localStorage.getItem('efendi-arcade-' + ad); return v == null ? varsay : JSON.parse(v); } catch (_) { return varsay; } };
  A.yazKayit = (ad, v) => { try { localStorage.setItem('efendi-arcade-' + ad, JSON.stringify(v)); } catch (_) {} };

  // ---------- parçacık + sarsıntı ----------
  const parca = [];
  A.parca = (x, y, o = {}) => {
    const n = o.n || 8;
    for (let i = 0; i < n; i++) {
      const a = o.aci != null ? o.aci + (Math.random() - 0.5) * (o.yay || 1) : Math.random() * 6.283, h = (o.hiz || 60) * (0.4 + Math.random() * 0.8);
      parca.push({ x, y, vx: Math.cos(a) * h, vy: Math.sin(a) * h, yer: o.yer ?? 160, omur: (o.omur || 0.6) * (0.6 + Math.random() * 0.6), t: 0,
        renk: Array.isArray(o.renk) ? o.renk[(Math.random() * o.renk.length) | 0] : (o.renk || R.gold), boy: o.boy || 2, kamera: o.kamera !== false });
    }
  };
  A.patlat = (x, y, buyuk = 1) => {
    A.parca(x, y, { n: 18 * buyuk, hiz: 120 * buyuk, renk: ['#fff1d2', '#ffcf3a', '#ff8a1e', '#c8322b'], omur: 0.6, boy: 3, yer: 40 });
    A.parca(x, y, { n: 10 * buyuk, hiz: 40 * buyuk, renk: ['#5a4a48', '#3a2a28', '#7a6a60'], omur: 1.1, boy: 4, yer: -30 });
    A.sars(4 * buyuk); A.flas = 0.12;
  };
  A.sarsinti = 0; A.flas = 0;
  A.sars = n => { A.sarsinti = Math.max(A.sarsinti, n); };
  A.kam = { x: 0, y: 0 };
  function parcaGuncelle(dt) {
    for (let i = parca.length - 1; i >= 0; i--) {
      const p = parca[i]; p.t += dt; if (p.t > p.omur) { parca.splice(i, 1); continue; }
      p.vy += p.yer * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.99;
    }
  }
  A.parcaCiz = () => {
    for (const p of parca) {
      g.globalAlpha = Math.max(0, 1 - p.t / p.omur); g.fillStyle = p.renk;
      const x = p.kamera ? p.x - A.kam.x : p.x, y = p.kamera ? p.y - A.kam.y : p.y;
      g.fillRect(Math.round(x - p.boy / 2), Math.round(y - p.boy / 2), p.boy, p.boy);
    }
    g.globalAlpha = 1;
  };
  A.parcaSil = () => { parca.length = 0; };

  // ---------- yardımcılar ----------
  A.rnd = (a, b) => a + Math.random() * (b - a);
  A.ri = (a, b) => Math.floor(A.rnd(a, b + 1));
  A.sec = l => l[(Math.random() * l.length) | 0];
  A.sinir = (v, a, b) => v < a ? a : v > b ? b : v;
  A.yakin = (a, b, t) => a + (b - a) * t;
  A.rect = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
  // Piksel sprite: satır dizisi + renk haritası → ofscreen canvas
  A.sprite = (satirlar, harita, olc = 1) => {
    const h = satirlar.length, w = Math.max(...satirlar.map(s => s.length));
    const c = document.createElement('canvas'); c.width = w * olc; c.height = h * olc; const x = c.getContext('2d');
    satirlar.forEach((s, j) => [...s].forEach((ch, i) => { const r = harita[ch]; if (r) { x.fillStyle = r; x.fillRect(i * olc, j * olc, olc, olc); } }));
    return c;
  };
  A.ciz = (sp, x, y, ayna = false, olc = 1) => {
    if (!ayna) g.drawImage(sp, Math.round(x), Math.round(y), sp.width * olc, sp.height * olc);
    else { g.save(); g.translate(Math.round(x) + sp.width * olc, Math.round(y)); g.scale(-1, 1); g.drawImage(sp, 0, 0, sp.width * olc, sp.height * olc); g.restore(); }
  };

  // ---------- menüye dönüş + duraklat ----------
  A.durdu = false;
  A.duraklat = d => { A.durdu = d; };
  A.menu = () => { try { A.oyun && A.oyun.cikis && A.oyun.cikis(); } catch (_) {} location.href = '../menu.html'; };
  document.addEventListener('visibilitychange', () => { if (document.hidden) { A.durdu = true; tus.clear(); } });
  function ustBar() {
    // sağ üst köşe: duraklat
    const x = W - 20, y = 3;
    g.globalAlpha = 0.65; A.rect(x, y, 16, 14, R.ink); g.globalAlpha = 1;
    A.rect(x + 5, y + 3, 2, 8, R.cream); A.rect(x + 9, y + 3, 2, 8, R.cream);
    if (P.birak && !tiklandi && P.x > x - 6 && P.y < y + 20) { tiklandi = true; P.birak = false; A.durdu = true; A.ses('tik'); }
  }
  function durdurmaEkrani() {
    g.fillStyle = 'rgba(8,4,6,.78)'; g.fillRect(0, 0, W, H);
    A.panel(W / 2 - 120, H / 2 - 92, 240, 184, { baslik: 'DURAKLADI' });
    if (A.dugme(W / 2 - 90, H / 2 - 60, 180, 32, 'DEVAM')) A.durdu = false;
    if (A.dugme(W / 2 - 90, H / 2 - 16, 180, 32, A.sesAcik ? 'SES: AÇIK' : 'SES: KAPALI', { renk: '#4a2a30', alt: '#2a1418' })) { A.sesAcik = !A.sesAcik; A.yazKayit('ses', A.sesAcik); }
    if (A.dugme(W / 2 - 90, H / 2 + 28, 180, 32, 'ARCADE MENÜ', { renk: '#4a2a30', alt: '#2a1418' })) A.menu();
  }
  A.sesAcik = A.oku('ses', true);

  // ---------- döngü ----------
  let son = 0, birikim = 0;
  A.basla = oyun => {
    A.oyun = oyun;
    const yukle = document.fonts ? Promise.all([document.fonts.load('8px "Press Start 2P"'), document.fonts.load('10px "Pixelify Sans"')]).catch(() => {}) : Promise.resolve();
    yukle.then(() => { oyun.kur && oyun.kur(); boyutla(); requestAnimationFrame(dongu); });
  };
  function dongu(zaman) {
    requestAnimationFrame(dongu);
    const fark = Math.min(0.1, (zaman - son) / 1000 || 0); son = zaman;
    birikim += fark;
    // sanal tuşlar
    padSimdi.clear(); for (const b of pad) if (padBasili(b)) padSimdi.add(b.id);
    for (const id of padSimdi) if (!padOnce.has(id)) padYeni.add(id);
    padOnce.clear(); for (const id of padSimdi) padOnce.add(id);
    let adim = 0;
    while (birikim >= A.dt && adim < 4) {
      birikim -= A.dt; adim++;
      if (!A.durdu) { A.t += A.dt; adimda = true; try { A.oyun.guncelle && A.oyun.guncelle(A.dt); } finally { adimda = false; } parcaGuncelle(A.dt * (A.zamanOlcek || 1)); }
      tusYeni.clear(); padYeni.clear();
    }
    if (birikim > A.dt * 4) birikim = 0;
    // çizim
    g.setTransform(1, 0, 0, 1, 0, 0);
    tiklandi = false;
    let sx = 0, sy = 0;
    if (A.sarsinti > 0.1 && !A.durdu) { sx = A.rnd(-1, 1) * A.sarsinti; sy = A.rnd(-1, 1) * A.sarsinti; A.sarsinti *= 0.88; } else A.sarsinti = 0;
    g.save(); g.translate(Math.round(sx), Math.round(sy));
    A.oyun.ciz && A.oyun.ciz(g);
    g.restore();
    if (A.flas > 0) { g.fillStyle = 'rgba(255,241,210,' + Math.min(0.6, A.flas * 4) + ')'; g.fillRect(0, 0, W, H); A.flas -= fark; }
    if (!A.durdu) { padCiz(); A.oyun.arayuz && A.oyun.arayuz(g); ustBar(); }
    else durdurmaEkrani();
    if (adim > 0 || A.durdu) { P.bas = false; P.birak = false; }
    tusYeniK.clear();
  }
})();
