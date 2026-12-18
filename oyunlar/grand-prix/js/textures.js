'use strict';
// Prosedürel tuval dokuları: harici görsel yok, her şey burada çiziliyor.

const TEX = {};

function makeCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

function canvasTex(w, h, draw, o = {}) {
  const c = makeCanvas(w, h); const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  if (o.repeat !== false) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  t.anisotropy = o.aniso || 8;
  if (o.srgb !== false) t.encoding = THREE.sRGBEncoding;
  return t;
}

function rnd(a, b) { return a + Math.random() * (b - a); }

function noiseFill(g, w, h, base, amp, count, size = 1) {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < count; i++) {
    const v = Math.random() * amp * 2 - amp;
    g.fillStyle = v > 0 ? `rgba(255,255,255,${v})` : `rgba(0,0,0,${-v})`;
    g.fillRect(Math.random() * w, Math.random() * h, size, size);
  }
}

function buildTextures() {
  // Asfalt: u = pist genişliği, v = pist boyunca. Kenar beyaz çizgileri dahil.
  TEX.asphalt = canvasTex(256, 512, (g, w, h) => {
    noiseFill(g, w, h, '#5b5e63', 0.16, 26000, 1);
    noiseFill(g, 0, 0, '#000', 0, 0);
    for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(0,0,0,${rnd(0.03, 0.09)})`; g.fillRect(rnd(0, w), rnd(0, h), rnd(1, 3), rnd(1, 3)); }
    g.fillStyle = '#e9ebee'; g.fillRect(3, 0, 5, h); g.fillRect(w - 8, 0, 5, h);
  });
  TEX.pitAsphalt = canvasTex(256, 256, (g, w, h) => {
    noiseFill(g, w, h, '#626569', 0.12, 14000, 1);
  });
  TEX.grass = canvasTex(256, 256, (g, w, h) => {
    noiseFill(g, w, h, '#48932c', 0.12, 20000, 2);
    for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(30,60,10,${rnd(0.05, 0.15)})`; g.fillRect(rnd(0, w), rnd(0, h), 1, rnd(2, 5)); }
  });
  TEX.dryGrass = canvasTex(256, 256, (g, w, h) => { noiseFill(g, w, h, '#8a8a4a', 0.14, 20000, 2); });
  TEX.gravel = canvasTex(256, 256, (g, w, h) => { noiseFill(g, w, h, '#c9b38a', 0.2, 30000, 1); });
  TEX.runoff = canvasTex(128, 128, (g, w, h) => {
    noiseFill(g, w, h, '#5a6b84', 0.1, 6000, 1);
    g.fillStyle = 'rgba(220,60,60,0.35)'; for (let x = 0; x < w; x += 32) g.fillRect(x, 0, 16, h);
  });
  TEX.pavement = canvasTex(256, 256, (g, w, h) => {
    noiseFill(g, w, h, '#a39d93', 0.1, 12000, 1);
    g.strokeStyle = 'rgba(60,55,50,0.35)'; g.lineWidth = 1;
    for (let x = 0; x <= w; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    for (let y = 0; y <= h; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  });
  TEX.kerb = canvasTex(64, 256, (g, w, h) => {
    for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? '#f2f2f2' : '#d61f1f'; g.fillRect(0, i * h / 4, w, h / 4); }
    g.fillStyle = 'rgba(0,0,0,0.15)'; g.fillRect(0, 0, 6, h);
  });
  TEX.armco = canvasTex(64, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#9aa1a8'); gr.addColorStop(0.18, '#d7dbe0'); gr.addColorStop(0.3, '#7d848b'); gr.addColorStop(0.45, '#c6cbd0');
    gr.addColorStop(0.6, '#7d848b'); gr.addColorStop(0.7, '#3d4146'); gr.addColorStop(1, '#2a2d31');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  }, { repeat: true });
  TEX.tyreWall = canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#151515'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < 3; y++) for (let x = 0; x < 4; x++) {
      g.fillStyle = '#262626'; g.beginPath(); g.arc(16 + x * 32, 22 + y * 42, 15, 0, 7); g.fill();
      g.fillStyle = '#0b0b0b'; g.beginPath(); g.arc(16 + x * 32, 22 + y * 42, 6, 0, 7); g.fill();
    }
    g.fillStyle = '#d9d9d9'; g.fillRect(0, 50, w, 8); g.fillStyle = '#c62828'; g.fillRect(0, 92, w, 8);
  });
  TEX.cityWall = canvasTex(512, 64, (g, w, h) => {
    for (let x = 0; x < w; x += 128) { g.fillStyle = (x / 128) % 2 ? '#c8102e' : '#f2f2f2'; g.fillRect(x, 0, 128, h); }
    g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, h - 6, w, 6);
  });
  TEX.fence = canvasTex(64, 64, (g, w, h) => {
    g.clearRect(0, 0, w, h); g.strokeStyle = 'rgba(120,126,132,0.75)'; g.lineWidth = 1;
    for (let i = -w; i < w * 2; i += 8) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + h, h); g.stroke(); g.beginPath(); g.moveTo(i, h); g.lineTo(i + h, 0); g.stroke(); }
    g.fillStyle = '#7a8087'; g.fillRect(0, 0, 3, h);
  });
  TEX.crowd = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#2b2f36'; g.fillRect(0, 0, w, h);
    const cols = ['#c62828', '#f5f5f5', '#ffd54f', '#1e88e5', '#43a047', '#e65100', '#8e24aa', '#212121', '#ff8a80'];
    for (let y = 2; y < h; y += 8) for (let x = 2; x < w; x += 6) {
      if (Math.random() < 0.12) continue;
      g.fillStyle = cols[(Math.random() * cols.length) | 0]; g.fillRect(x + rnd(-1, 1), y, 4, 4);
      g.fillStyle = '#e0b48a'; g.fillRect(x + 1, y - 2, 2, 2);
    }
  });
  TEX.facade = canvasTex(256, 512, (g, w, h) => {
    g.fillStyle = '#e8dcc4'; g.fillRect(0, 0, w, h);
    for (let y = 16; y < h; y += 40) for (let x = 14; x < w; x += 40) {
      g.fillStyle = Math.random() < 0.3 ? '#8fb8d6' : '#3c4a58'; g.fillRect(x, y, 22, 26);
      g.fillStyle = '#b9a988'; g.fillRect(x - 2, y + 26, 26, 3);
    }
  });
  TEX.facade2 = canvasTex(256, 512, (g, w, h) => {
    g.fillStyle = '#d7d9dc'; g.fillRect(0, 0, w, h);
    for (let y = 8; y < h; y += 24) { g.fillStyle = '#31495e'; g.fillRect(0, y, w, 14); g.fillStyle = 'rgba(160,200,230,0.4)'; g.fillRect(rnd(0, w), y, 40, 14); }
  });
  TEX.checker = canvasTex(256, 32, (g, w, h) => {
    for (let x = 0; x < w; x += 16) for (let y = 0; y < h; y += 16) { g.fillStyle = ((x + y) / 16) % 2 ? '#111' : '#f2f2f2'; g.fillRect(x, y, 16, 16); }
  });
  TEX.shadow = canvasTex(128, 128, (g, w, h) => {
    const gr = g.createRadialGradient(64, 64, 4, 64, 64, 64);
    gr.addColorStop(0, 'rgba(0,0,0,0.75)'); gr.addColorStop(0.55, 'rgba(0,0,0,0.45)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  }, { repeat: false, srgb: false });
  TEX.puff = canvasTex(64, 64, (g, w, h) => {
    const gr = g.createRadialGradient(32, 32, 2, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  }, { repeat: false, srgb: false });
  TEX.clouds = canvasTex(512, 512, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) {
      const x = rnd(0, w), y = rnd(0, h), r = rnd(20, 70);
      for (let k = 0; k < 6; k++) {
        const gr = g.createRadialGradient(x + rnd(-r, r), y + rnd(-r / 2, r / 2), 1, x, y, r);
        gr.addColorStop(0, 'rgba(255,255,255,0.22)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
      }
    }
  }, { srgb: false });
  TEX.rim = canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#121212'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#2b2e33'; g.beginPath(); g.arc(64, 64, 46, 0, 7); g.fill();
    g.strokeStyle = '#5b6068'; g.lineWidth = 7;
    for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; g.beginPath(); g.moveTo(64, 64); g.lineTo(64 + Math.cos(a) * 44, 64 + Math.sin(a) * 44); g.stroke(); }
    g.fillStyle = '#888'; g.beginPath(); g.arc(64, 64, 9, 0, 7); g.fill();
    g.strokeStyle = '#3a3d42'; g.lineWidth = 3; g.beginPath(); g.arc(64, 64, 46, 0, 7); g.stroke();
  }, { repeat: false });
  TEX.tread = {};
  for (const c of Object.keys(TYRES)) {
    TEX.tread[c] = canvasTex(256, 64, (g, w, h) => {
      g.fillStyle = '#1a1a1a'; g.fillRect(0, 0, w, h);
      noiseFill(g, 0, 0, '#000', 0, 0);
      for (let i = 0; i < 1500; i++) { g.fillStyle = `rgba(255,255,255,${rnd(0, 0.04)})`; g.fillRect(rnd(0, w), rnd(0, h), 2, 1); }
      if (c === 'I' || c === 'W') {
        g.strokeStyle = '#050505'; g.lineWidth = c === 'W' ? 4 : 3;
        for (let x = 0; x < w; x += c === 'W' ? 16 : 24) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 12, h / 2); g.lineTo(x, h); g.stroke(); }
      }
    });
  }
  TEX.sidewall = {};
  for (const c of Object.keys(TYRES)) {
    TEX.sidewall[c] = canvasTex(128, 128, (g, w, h) => {
      g.fillStyle = '#141414'; g.fillRect(0, 0, w, h);
      g.strokeStyle = '#1f1f1f'; g.lineWidth = 20; g.beginPath(); g.arc(64, 64, 52, 0, 7); g.stroke();
      { g.strokeStyle = TYRES[c].color; g.lineWidth = 3; g.beginPath(); g.arc(64, 64, 55, 0, 7); g.stroke(); }
      g.fillStyle = '#2b2e33'; g.beginPath(); g.arc(64, 64, 38, 0, 7); g.fill();
      g.strokeStyle = '#5b6068'; g.lineWidth = 5;
      for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; g.beginPath(); g.moveTo(64, 64); g.lineTo(64 + Math.cos(a) * 36, 64 + Math.sin(a) * 36); g.stroke(); }
      g.fillStyle = '#999'; g.beginPath(); g.arc(64, 64, 7, 0, 7); g.fill();
    }, { repeat: false });
  }
  TEX.sponsors = SPONSORS.map(([name, sub, bg, fg]) => canvasTex(512, 128, (g, w, h) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.fillStyle = fg; g.font = 'italic 900 70px "Saira Condensed", Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(name, w / 2, h / 2 - 8);
    g.font = '600 20px "Titillium Web", Arial, sans-serif'; g.globalAlpha = 0.8; g.fillText(sub.toUpperCase(), w / 2, h - 18);
  }, { repeat: false }));
  TEX.boards = [50, 100, 150].map(n => canvasTex(64, 64, (g, w, h) => {
    g.fillStyle = '#f4f4f4'; g.fillRect(0, 0, w, h); g.fillStyle = '#111'; g.font = 'bold 30px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(n, 32, 33);
  }, { repeat: false }));
  TEX.water = canvasTex(256, 256, (g, w, h) => {
    noiseFill(g, w, h, '#1f5872', 0.08, 8000, 2);
    for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(255,255,255,${rnd(0.02, 0.1)})`; g.fillRect(rnd(0, w), rnd(0, h), rnd(4, 14), 1); }
  });
  TEX.concrete = canvasTex(128, 128, (g, w, h) => { noiseFill(g, w, h, '#8c8f93', 0.08, 5000, 1); });
}

function finTexture(team, drv) {
  return canvasTex(256, 128, (g, w, h) => {
    g.fillStyle = team.c1; g.fillRect(0, 0, w, h);
    g.fillStyle = team.c2; g.fillRect(0, h * 0.62, w, h * 0.16);
    g.fillStyle = luminance(team.c1) > 0.55 ? '#111' : '#fff';
    g.font = 'italic 800 64px "Saira Condensed", Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(drv.num, w * 0.32, h * 0.36);
  }, { repeat: false });
}

function helmetTexture(c) {
  return canvasTex(128, 64, (g, w, h) => {
    g.fillStyle = c[0]; g.fillRect(0, 0, w, h);
    g.fillStyle = c[1]; g.fillRect(0, h * 0.18, w, h * 0.18); g.fillRect(0, h * 0.55, w, h * 0.08);
  }, { repeat: false });
}

function garageSign(team) {
  return canvasTex(256, 64, (g, w, h) => {
    g.fillStyle = team.c1; g.fillRect(0, 0, w, h); g.fillStyle = team.c2; g.fillRect(0, h - 10, w, 10);
    g.fillStyle = luminance(team.c1) > 0.55 ? '#111' : '#fff';
    g.font = 'italic 800 34px "Saira Condensed", Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(team.name.toUpperCase(), w / 2, h / 2 - 3);
  }, { repeat: false });
}

function luminance(hex) {
  const c = new THREE.Color(hex); return 0.299 * c.r + 0.587 * c.g + 0.114 * c.b;
}
