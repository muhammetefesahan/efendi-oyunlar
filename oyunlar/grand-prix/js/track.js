'use strict';
// ---------------------------------------------------------------------------
// Pist: kaplumbağa verisinden merkez hattı, yarış çizgisi, hız profili,
// pit yolu ve tüm pist kenarı sahne geometrisi.
// ---------------------------------------------------------------------------

const PHYS = { g: 9.81, rho: 1.225, mass: 640, power: 565000, wb: 3.2, refMu: 1.72 };
function wingAero(w) { return { ClA: 2.6 + 0.2 * w, CdA: 0.92 + 0.05 * w }; }

function parseSegs(segs) {
  return segs.map(s => s[0] === 'S' ? { t: 'S', L: s[1], y: s[2], tag: s[3] } : { t: 'T', a: s[1], r: s[2], y: s[3], tag: s[4] });
}

function turtle(segs, scaleAng) {
  const pts = []; let x = 0, z = 0, h = 0, y = 0; const straights = [];
  for (let k = 0; k < segs.length; k++) {
    const s = segs[k]; const y0 = y, y1 = s.y === undefined ? y : s.y;
    if (s.t === 'S') {
      const n = Math.max(1, Math.ceil(s.L / 2)); const dx = Math.sin(h), dz = Math.cos(h);
      straights.push({ k, dx, dz });
      for (let i = 1; i <= n; i++) { const t = i / n; pts.push({ x: x + dx * s.L * t, z: z + dz * s.L * t, y: y0 + (y1 - y0) * t, tag: s.tag }); }
      x += dx * s.L; z += dz * s.L;
    } else {
      const a = s.a * scaleAng * Math.PI / 180; const L = Math.abs(a) * s.r; const n = Math.max(2, Math.ceil(L / 2)); const st = L / n;
      for (let i = 1; i <= n; i++) { const hm = h - a * (i - 0.5) / n; x += Math.sin(hm) * st; z += Math.cos(hm) * st; pts.push({ x, z, y: y0 + (y1 - y0) * i / n, tag: s.tag }); }
      h -= a;
    }
    y = y1;
  }
  return { pts, end: { x, z }, straights };
}

function polyLen(pts) { let L = 0; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; L += Math.hypot(b.x - a.x, b.z - a.z); } return L; }

function closeTrack(def) {
  // Düzlük uzunluklarını ve viraj açılarını en az değiştirerek pisti kapat
  // (konum x, z ve toplam yön açısı = ±360 kısıtları, ağırlıklı en küçük kareler).
  const segs = parseSegs(def.segs);
  const sign = Math.sign(segs.reduce((a, s) => a + (s.t === 'T' ? s.a : 0), 0)) || 1;
  const params = []; segs.forEach((s, k) => params.push(s.t === 'S' ? { k, key: 'L', w: s.L * s.L, min: s.L * 0.3, max: s.L * 2.2 } : { k, key: 'a', w: s.a * s.a / 4, min: Math.min(s.a * 0.6, s.a * 1.4), max: Math.max(s.a * 0.6, s.a * 1.4) }));
  const resid = () => { const r = turtle(segs, 1); const ang = segs.reduce((a, s) => a + (s.t === 'T' ? s.a : 0), 0); return [r.end.x, r.end.z, (ang - 360 * sign) * 20]; };
  for (let it = 0; it < 10; it++) {
    const e = resid(); if (Math.hypot(e[0], e[1]) < 0.2 && Math.abs(e[2]) < 0.01) break;
    const J = params.map(p => { const s = segs[p.k]; const h = p.key === 'L' ? 1 : 0.05; const o = s[p.key]; s[p.key] = o + h; const e2 = resid(); s[p.key] = o; return [(e2[0] - e[0]) / h, (e2[1] - e[1]) / h, (e2[2] - e[2]) / h]; });
    // A = J W^-1 J^T (3x3)
    const A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    params.forEach((p, i) => { for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) A[a][b] += J[i][a] * p.w * J[i][b]; });
    for (let a = 0; a < 3; a++) A[a][a] += 1e-6 * (A[0][0] + A[1][1] + A[2][2]);
    const lam = solve3(A, [-e[0], -e[1], -e[2]]); if (!lam) break;
    params.forEach((p, i) => { const s = segs[p.k]; const d = p.w * (J[i][0] * lam[0] + J[i][1] * lam[1] + J[i][2] * lam[2]); s[p.key] = Math.min(p.max, Math.max(p.min, s[p.key] + d)); });
  }
  let r = turtle(segs, 1);
  const f = def.len / polyLen([{ x: 0, z: 0 }, ...r.pts.slice(0, -1)]);
  segs.forEach(s => { if (s.t === 'S') s.L *= f; else s.r *= f; });
  r = turtle(segs, 1);
  const pts = [{ x: 0, z: 0, y: 0, tag: segs[0].tag }, ...r.pts.slice(0, -1)];
  const ex = r.end.x, ez = r.end.z; const tot = polyLen(pts); let acc = 0;
  for (let i = 1; i < pts.length; i++) { acc += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z); pts[i].x -= ex * acc / tot; pts[i].z -= ez * acc / tot; }
  return pts;
}

function solve3(A, b) {
  const m = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < 3; c++) {
    let p = c; for (let r = c + 1; r < 3; r++) if (Math.abs(m[r][c]) > Math.abs(m[p][c])) p = r;
    if (Math.abs(m[p][c]) < 1e-12) return null; [m[c], m[p]] = [m[p], m[c]];
    for (let r = 0; r < 3; r++) if (r !== c) { const f = m[r][c] / m[c][c]; for (let k = c; k < 4; k++) m[r][k] -= f * m[c][k]; }
  }
  return [m[0][3] / m[0][0], m[1][3] / m[1][1], m[2][3] / m[2][2]];
}

function resampleClosed(pts, spacing) {
  const n = pts.length; const cum = [0];
  for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; cum.push(cum[i] + Math.hypot(b.x - a.x, b.z - a.z)); }
  const L = cum[n]; const N = Math.round(L / spacing); const out = []; let j = 0;
  for (let k = 0; k < N; k++) {
    const t = k * L / N; while (cum[j + 1] < t) j++;
    const a = pts[j], b = pts[(j + 1) % n]; const u = (t - cum[j]) / Math.max(1e-6, cum[j + 1] - cum[j]);
    out.push({ x: a.x + (b.x - a.x) * u, z: a.z + (b.z - a.z) * u, y: a.y + (b.y - a.y) * u, tag: u < 0.5 ? a.tag : b.tag });
  }
  return out;
}

function smoothClosed(pts, iters, key) {
  const n = pts.length;
  for (let it = 0; it < iters; it++) {
    const tmp = pts.map(p => ({ ...p }));
    for (let i = 0; i < n; i++) {
      const a = tmp[(i - 1 + n) % n], b = tmp[i], c = tmp[(i + 1) % n];
      if (key !== 'y') { pts[i].x = b.x * 0.5 + (a.x + c.x) * 0.25; pts[i].z = b.z * 0.5 + (a.z + c.z) * 0.25; }
      if (key !== 'xz') pts[i].y = b.y * 0.5 + (a.y + c.y) * 0.25;
    }
  }
}

function smoothArr(arr, iters, N) {
  for (let it = 0; it < iters; it++) {
    const t = Float32Array.from(arr);
    for (let i = 0; i < N; i++) arr[i] = t[i] * 0.5 + (t[(i - 1 + N) % N] + t[(i + 1) % N]) * 0.25;
  }
}

function buildTrackData(def) {
  let pts = closeTrack(def);
  pts = resampleClosed(pts, 3);
  smoothClosed(pts, 6, 'xz');
  smoothClosed(pts, 60, 'y');
  pts = resampleClosed(pts, 4);
  const N = pts.length;
  const T = { def, id: def.id, N, halfW: def.width / 2 };
  const A = () => new Float32Array(N);
  T.px = A(); T.py = A(); T.pz = A(); T.tx = A(); T.tz = A(); T.rx = A(); T.rz = A(); T.k = A();
  T.tunnel = new Uint8Array(N);
  for (let i = 0; i < N; i++) { T.px[i] = pts[i].x; T.py[i] = pts[i].y; T.pz[i] = pts[i].z; T.tunnel[i] = pts[i].tag === 'tunnel' ? 1 : 0; }
  let L = 0; for (let i = 0; i < N; i++) { const j = (i + 1) % N; L += Math.hypot(T.px[j] - T.px[i], T.pz[j] - T.pz[i]); }
  T.L = L; T.ds = L / N;
  for (let i = 0; i < N; i++) {
    const a = (i - 1 + N) % N, b = (i + 1) % N; let dx = T.px[b] - T.px[a], dz = T.pz[b] - T.pz[a]; const l = Math.hypot(dx, dz);
    dx /= l; dz /= l; T.tx[i] = dx; T.tz[i] = dz; T.rx[i] = -dz; T.rz[i] = dx;
  }
  for (let i = 0; i < N; i++) {
    const a = (i - 1 + N) % N, b = (i + 1) % N;
    T.k[i] = ((T.tx[b] - T.tx[a]) * T.rx[i] + (T.tz[b] - T.tz[a]) * T.rz[i]) / (2 * T.ds);
  }
  smoothArr(T.k, 3, N);
  let minY = 1e9, maxY = -1e9; for (let i = 0; i < N; i++) { minY = Math.min(minY, T.py[i]); maxY = Math.max(maxY, T.py[i]); }
  T.minY = minY; T.maxY = maxY;
  computeClearance(T);
  computeRacingLine(T);
  computeWallsAndSurfaces(T);
  setupPit(T);
  T.aero = wingAero(def.wing);
  T.prof = computeProfile(T, PHYS.refMu, T.aero, PHYS.power, PHYS.mass + 30);
  T.refLap = refLapTime(T, T.prof);
  T.sector = [0, T.L / 3, 2 * T.L / 3];
  computeDRS(T);
  return T;
}

function computeDRS(T) {
  // Tam gaz bölgelerinden en uzun iki düzlük = DRS bölgesi
  const N = T.N; let vmax = 0; for (let i = 0; i < N; i++) vmax = Math.max(vmax, T.prof[i]);
  const flat = new Uint8Array(N); for (let i = 0; i < N; i++) flat[i] = T.prof[i] > vmax * 0.9 && Math.abs(T.k[i]) < 1 / 500 ? 1 : 0;
  const zones = runs(flat, N).map(([a, b]) => ({ a: (a + 20) * T.ds, b: (b - 5) * T.ds, len: (b - a - 25) * T.ds })).filter(z => z.len > 250);
  zones.sort((x, y) => y.len - x.len);
  T.drs = zones.slice(0, 4).map(z => ({ a: wrapS(T, z.a), b: wrapS(T, z.b), len: z.len }));
}
function drsZoneAt(T, s) {
  for (let k = 0; k < T.drs.length; k++) { const z = T.drs[k]; const rel = ((s - z.a) % T.L + T.L) % T.L; if (rel < z.len) return k; }
  return -1;
}

function circDist(i, j, N) { const d = Math.abs(i - j); return Math.min(d, N - d); }

function computeClearance(T) {
  const N = T.N, cell = 50; const grid = new Map();
  for (let i = 0; i < N; i++) { const key = Math.floor(T.px[i] / cell) + ',' + Math.floor(T.pz[i] / cell); if (!grid.has(key)) grid.set(key, []); grid.get(key).push(i); }
  T.grid = grid; T.gridCell = cell;
  T.clrL = new Float32Array(N).fill(400); T.clrR = new Float32Array(N).fill(400);
  const skip = Math.round(160 / T.ds);
  for (let i = 0; i < N; i++) {
    const cx = Math.floor(T.px[i] / cell), cz = Math.floor(T.pz[i] / cell);
    for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) {
      const lst = grid.get((cx + a) + ',' + (cz + b)); if (!lst) continue;
      for (const j of lst) {
        if (circDist(i, j, N) < skip) continue;
        const dx = T.px[j] - T.px[i], dz = T.pz[j] - T.pz[i]; const dist = Math.hypot(dx, dz);
        if (dx * T.rx[i] + dz * T.rz[i] > 0) T.clrR[i] = Math.min(T.clrR[i], dist); else T.clrL[i] = Math.min(T.clrL[i], dist);
      }
    }
  }
}

// En yakın pist noktası (kaba arama, ızgara ile)
function nearestTrackDist(T, x, z) {
  const cell = T.gridCell; const cx = Math.floor(x / cell), cz = Math.floor(z / cell); let best = 1e9;
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
    const lst = T.grid.get((cx + a) + ',' + (cz + b)); if (!lst) continue;
    for (const j of lst) { const d = Math.hypot(x - T.px[j], z - T.pz[j]); if (d < best) best = d; }
  }
  return best;
}

function computeRacingLine(T) {
  const N = T.N, lim = T.halfW - 1.25; const d = new Float32Array(N);
  for (const step of [96, 64, 32, 16, 8, 4, 2, 1]) {
    for (let it = 0; it < 30; it++) {
      for (let i = 0; i < N; i++) {
        const a = (i - step + N) % N, b = (i + step) % N;
        const ax = T.px[a] + T.rx[a] * d[a], az = T.pz[a] + T.rz[a] * d[a];
        const bx = T.px[b] + T.rx[b] * d[b], bz = T.pz[b] + T.rz[b] * d[b];
        const mx = (ax + bx) / 2 - (T.px[i] + T.rx[i] * d[i]), mz = (az + bz) / 2 - (T.pz[i] + T.rz[i] * d[i]);
        d[i] = Math.max(-lim, Math.min(lim, d[i] + 0.55 * (mx * T.rx[i] + mz * T.rz[i])));
      }
    }
  }
  T.line = d;
  T.lx = new Float32Array(N); T.lz = new Float32Array(N); T.lk = new Float32Array(N); T.lratio = new Float32Array(N);
  for (let i = 0; i < N; i++) { T.lx[i] = T.px[i] + T.rx[i] * d[i]; T.lz[i] = T.pz[i] + T.rz[i] * d[i]; }
  for (let i = 0; i < N; i++) {
    const a = (i - 3 + N) % N, b = (i + 3) % N;
    const x1 = T.lx[a], z1 = T.lz[a], x2 = T.lx[i], z2 = T.lz[i], x3 = T.lx[b], z3 = T.lz[b];
    const cr = (x2 - x1) * (z3 - z1) - (z2 - z1) * (x3 - x1);
    const l1 = Math.hypot(x2 - x1, z2 - z1), l2 = Math.hypot(x3 - x2, z3 - z2), l3 = Math.hypot(x3 - x1, z3 - z1);
    T.lk[i] = 2 * cr / Math.max(1e-6, l1 * l2 * l3);
    const n = (i + 1) % N; T.lratio[i] = T.ds / Math.max(0.5, Math.hypot(T.lx[n] - T.lx[i], T.lz[n] - T.lz[i]));
  }
  smoothArr(T.lk, 2, N);
}

function computeProfile(T, mu, aero, power, mass) {
  const N = T.N, g = PHYS.g, kk = 0.5 * PHYS.rho * aero.ClA / mass, cd = 0.5 * PHYS.rho * aero.CdA / mass;
  const v = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const k = Math.abs(T.lk[i]); const den = k - mu * kk;
    v[i] = den > 1e-6 ? Math.min(110, Math.sqrt(mu * g / den)) : 110;
  }
  const seg = i => T.ds / T.lratio[i];
  for (let pass = 0; pass < 2; pass++) {
    for (let n = 0; n < N * 2; n++) {
      const i = n % N, j = (i + 1) % N; const vi = Math.max(v[i], 3);
      const a = Math.min(power / (mass * vi), mu * (g + kk * vi * vi) * 0.85) - cd * vi * vi;
      v[j] = Math.min(v[j], Math.sqrt(Math.max(0, vi * vi + 2 * a * seg(i))));
    }
    for (let n = N * 2; n > 0; n--) {
      const j = n % N, i = (j - 1 + N) % N; const vj = v[j];
      const b = mu * (g + kk * vj * vj) * 0.9 + cd * vj * vj;
      v[i] = Math.min(v[i], Math.sqrt(vj * vj + 2 * b * seg(i)));
    }
  }
  return v;
}

function refLapTime(T, v) { let t = 0; for (let i = 0; i < T.N; i++) t += (T.ds / T.lratio[i]) / Math.max(1, v[i]); return t; }

function computeWallsAndSurfaces(T) {
  const N = T.N, th = T.def.theme, hw = T.halfW;
  const base = th === 'city' ? 1.0 : th === 'island' ? 4.5 : 9;
  const wL = new Float32Array(N), wR = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const k = T.k[i]; const extra = th === 'city' ? 0 : Math.min(32, Math.abs(k) * 2600);
    wL[i] = base + (k > 0 ? extra : 0); wR[i] = base + (k < 0 ? extra : 0);
  }
  const dil = (arr, r) => { const t = Float32Array.from(arr); for (let i = 0; i < N; i++) { let m = 0; for (let o = -r; o <= r; o++) m = Math.max(m, t[(i + o + N) % N]); arr[i] = m; } };
  dil(wL, 14); dil(wR, 14); smoothArr(wL, 8, N); smoothArr(wR, 8, N);
  T.wallL = new Float32Array(N); T.wallR = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    T.wallL[i] = Math.max(hw + 0.8, Math.min(hw + wL[i], T.clrL[i] / 2 - 1.5));
    T.wallR[i] = Math.max(hw + 0.8, Math.min(hw + wR[i], T.clrR[i] / 2 - 1.5));
  }
  // Kerbler: yarış çizgisi kenara yaklaştığı yerlerde.
  T.kerbL = new Uint8Array(N); T.kerbR = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    if (Math.abs(T.k[i]) < 1 / 450) continue;
    if (T.line[i] < -hw + 2.4) T.kerbL[i] = 1;
    if (T.line[i] > hw - 2.4) T.kerbR[i] = 1;
  }
  const dilU = (arr, r) => { const t = Uint8Array.from(arr); for (let i = 0; i < N; i++) { if (!t[i]) continue; for (let o = -r; o <= r; o++) arr[(i + o + N) % N] = 1; } };
  dilU(T.kerbL, 3); dilU(T.kerbR, 3);
  // Kaçış alanı: viraj dışında çakıl (ya da asfalt kaçış)
  T.gravL = new Uint8Array(N); T.gravR = new Uint8Array(N);
  if (th !== 'city') {
    for (let i = 0; i < N; i++) {
      if (Math.abs(T.k[i]) < 1 / 190) continue;
      if (T.k[i] > 0 && T.wallL[i] - hw > 8) T.gravL[i] = 1;
      if (T.k[i] < 0 && T.wallR[i] - hw > 8) T.gravR[i] = 1;
    }
    dilU(T.gravL, 10); dilU(T.gravR, 10);
    for (let i = 0; i < N; i++) { if (T.wallL[i] - hw < 6) T.gravL[i] = 0; if (T.wallR[i] - hw < 6) T.gravR[i] = 0; }
  }
  T.runoffAsphalt = th === 'dry';
}

function setupPit(T) {
  const def = T.def, N = T.N, L = T.L, hw = T.halfW;
  const P = { side: def.pitSide, start: L - def.pitIn, len: def.pitIn + def.pitOut, laneW: 7 };
  P.off = hw + 10.5; P.rampIn = Math.min(110, P.len * 0.28); P.rampOut = Math.min(110, P.len * 0.28);
  P.limA = P.rampIn; P.limB = P.len - P.rampOut;
  const span = P.limB - P.limA - 20; P.boxSp = span / TEAMS.length;
  P.box = TEAMS.map((t, k) => P.limA + 10 + P.boxSp * (k + 0.5));
  T.pit = P;
  T.pitRel = s => ((s - P.start) % L + L) % L;
  T.inPitZone = s => T.pitRel(s) < P.len;
  T.pitD = rel => {
    const edge = P.side * (hw - 1.5), lane = P.side * P.off;
    if (rel < P.rampIn) { const t = smooth01(rel / P.rampIn); return edge + (lane - edge) * t; }
    if (rel > P.len - P.rampOut) { const t = smooth01((P.len - rel) / P.rampOut); return edge + (lane - edge) * t; }
    return lane;
  };
  // pit duvarı: pit yolu duvarın ötesindeyken
  P.wallA = null; P.wallB = null;
  for (let rel = 0; rel < P.len; rel += 2) { if (Math.abs(T.pitD(rel)) > hw + 5.5) { if (P.wallA === null) P.wallA = rel; P.wallB = rel; } }
  P.outer = P.off + P.laneW / 2;
  // Pit tarafında oyuncu için duvar mesafeleri
  for (let i = 0; i < N; i++) {
    const s = i * T.ds; if (!T.inPitZone(s)) continue;
    const rel = T.pitRel(s); const arr = P.side > 0 ? T.wallR : T.wallL;
    const grav = P.side > 0 ? T.gravR : T.gravL; grav[i] = 0;
    arr[i] = (rel >= P.wallA && rel <= P.wallB) ? hw + 3.1 : Math.max(arr[i], P.outer + 1);
    const ker = P.side > 0 ? T.kerbR : T.kerbL; ker[i] = 0;
  }
}

function smooth01(t) { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); }

function wrapS(T, s) { return ((s % T.L) + T.L) % T.L; }

function sampleAt(T, s, out) {
  s = wrapS(T, s); const f = s / T.ds; const i = Math.floor(f) % T.N, j = (i + 1) % T.N, u = f - Math.floor(f);
  out.i = i; out.u = u;
  out.x = T.px[i] + (T.px[j] - T.px[i]) * u; out.y = T.py[i] + (T.py[j] - T.py[i]) * u; out.z = T.pz[i] + (T.pz[j] - T.pz[i]) * u;
  let tx = T.tx[i] + (T.tx[j] - T.tx[i]) * u, tz = T.tz[i] + (T.tz[j] - T.tz[i]) * u; const l = Math.hypot(tx, tz); tx /= l; tz /= l;
  out.tx = tx; out.tz = tz; out.rx = -tz; out.rz = tx;
  out.slope = (T.py[j] - T.py[i]) / T.ds;
  return out;
}

function arrAt(T, arr, s) { s = wrapS(T, s); const f = s / T.ds; const i = Math.floor(f) % T.N, j = (i + 1) % T.N, u = f - Math.floor(f); return arr[i] + (arr[j] - arr[i]) * u; }

function projectToTrack(T, x, z, hint, range = 30) {
  let best = hint, bd = Infinity;
  for (let o = -range; o <= range; o++) {
    const i = (hint + o + T.N) % T.N; const dx = x - T.px[i], dz = z - T.pz[i]; const dd = dx * dx + dz * dz;
    if (dd < bd) { bd = dd; best = i; }
  }
  const dx = x - T.px[best], dz = z - T.pz[best];
  const along = dx * T.tx[best] + dz * T.tz[best];
  const d = dx * T.rx[best] + dz * T.rz[best];
  const s = wrapS(T, best * T.ds + along);
  return { i: best, s, d };
}

function projectGlobal(T, x, z) {
  let best = 0, bd = Infinity;
  for (let i = 0; i < T.N; i++) { const dx = x - T.px[i], dz = z - T.pz[i]; const dd = dx * dx + dz * dz; if (dd < bd) { bd = dd; best = i; } }
  return projectToTrack(T, x, z, best, 3);
}

// Yüzey türü: 0 asfalt, 1 kerb, 2 çim, 3 çakıl, 4 pit/kaçış asfaltı
function surfaceAt(T, i, d) {
  const hw = T.halfW, ad = Math.abs(d), right = d > 0;
  if (ad <= hw) return 0;
  const P = T.pit; const s = i * T.ds;
  if (P && T.inPitZone(s) && Math.sign(d) === P.side && ad < P.outer + 1) return 4;
  if ((right ? T.kerbR[i] : T.kerbL[i]) && ad <= hw + 1.3) return 1;
  if (T.def.theme === 'city') return 4;
  if (right ? T.gravR[i] : T.gravL[i]) return T.runoffAsphalt ? 4 : 3;
  return 2;
}

// ---------------------------------------------------------------------------
// Sahne geometrisi
// ---------------------------------------------------------------------------

function stripGeo(T, i0, i1, cross, o = {}) {
  // cross(i) -> [[d, yOff], ...]   (aynı uzunlukta)
  const N = T.N; const M = cross(i0 % N).length;
  const pos = [], uv = [], col = [], idx = [];
  const vLen = o.vLen || 10, uFn = o.uFn;
  for (let ii = i0; ii <= i1; ii++) {
    const i = ((ii % N) + N) % N; const c = cross(i);
    for (let j = 0; j < M; j++) {
      const [d, yo] = c[j];
      pos.push(T.px[i] + T.rx[i] * d, T.py[i] + yo, T.pz[i] + T.rz[i] * d);
      uv.push(uFn ? uFn(d, j, M) : j / (M - 1), (ii * T.ds) / vLen);
      if (o.colorFn) { const cc = o.colorFn(i, j, d); col.push(cc[0], cc[1], cc[2]); }
    }
  }
  const rows = i1 - i0 + 1;
  for (let r = 0; r < rows - 1; r++) for (let j = 0; j < M - 1; j++) {
    const a = r * M + j, b = a + 1, c = a + M, d = c + 1;
    if (o.flip) { idx.push(a, c, b, b, c, d); } else { idx.push(a, b, c, b, d, c); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  if (o.colorFn) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

function runs(arr, N) {
  // ardışık 1 dizilerini [a,b] aralıkları olarak (sarmalı) döndür
  const out = []; let start = -1;
  const first = arr.indexOf(0); if (first < 0) return [[0, N]];
  for (let n = 0; n <= N; n++) {
    const i = (first + n) % N; const on = n < N && arr[i];
    if (on && start < 0) start = first + n;
    if (!on && start >= 0) { out.push([start, first + n - 1]); start = -1; }
  }
  return out;
}

function buildTrackScene(T, Q) {
  const G = new THREE.Group(); const N = T.N, hw = T.halfW, th = T.def.theme;
  const out = { group: G, lights: [], tvCams: [], tunnelLamps: null };
  const lam = (map, extra = {}) => new THREE.MeshLambertMaterial({ map, ...extra });

  // --- Zemin
  const groundY = T.minY - 4;
  const water = th === 'city' || th === 'island';
  const groundTex = water ? TEX.water : (th === 'dry' ? TEX.dryGrass : TEX.grass);
  const gtex = groundTex.clone(); gtex.needsUpdate = true; gtex.repeat.set(600, 600);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(12000, 12000), water ? new THREE.MeshStandardMaterial({ map: gtex, roughness: 0.25, metalness: 0.3, color: 0x9fc6d8 }) : lam(gtex));
  ground.rotation.x = -Math.PI / 2; ground.position.y = water ? T.minY - 1.5 : groundY + 0.5; ground.receiveShadow = true; G.add(ground);
  out.ground = ground;

  // --- Kenar zemin şeritleri (çim / kaldırım) eğimli eteklerle
  const sideTex = th === 'city' ? TEX.pavement : th === 'dry' ? TEX.dryGrass : TEX.grass;
  const edgeY = water ? T.minY - 1.6 : groundY + 0.4;
  for (const side of [-1, 1]) {
    const geo = stripGeo(T, 0, N, i => {
      const clr = side > 0 ? T.clrR[i] : T.clrL[i]; const wall = side > 0 ? T.wallR[i] : T.wallL[i];
      const w1 = Math.max(wall + 4, Math.min(th === 'city' ? 38 : th === 'island' ? 55 : 110, clr * 0.5));
      const w2 = w1 + Math.max(10, Math.abs(T.py[i] - edgeY) * 1.6);
      return [[side * (hw - 0.2), -0.06], [side * (wall + 1), -0.06], [side * w1, -0.12], [side * w2, edgeY - T.py[i]]];
    }, { vLen: 8, uFn: d => d / 8, flip: side < 0, colorFn: (i) => { const m = Math.floor(i * T.ds / 14) % 2 ? 1 : 0.88; return th === 'city' ? [1, 1, 1] : [m, m, m]; } });
    const m = new THREE.Mesh(geo, lam(sideTex, { vertexColors: true })); m.receiveShadow = true; G.add(m);
  }

  // --- Pist yüzeyi: lastik izi (koyu yarış çizgisi) köşe renkleriyle
  const roadGeo = stripGeo(T, 0, N, i => { const a = []; for (let j = 0; j <= 10; j++) a.push([-hw + 2 * hw * j / 10, 0]); return a; }, {
    vLen: 24, colorFn: (i, j, d) => { const r = Math.exp(-Math.pow(d - T.line[i], 2) / 3.5); const v = 1 - 0.22 * r; return [v, v, v * 1.01]; } });
  const roadMat = new THREE.MeshStandardMaterial({ map: TEX.asphalt, vertexColors: true, roughness: 0.92, metalness: 0.0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const road = new THREE.Mesh(roadGeo, roadMat); road.receiveShadow = true; G.add(road); out.roadMat = roadMat;

  // --- Kerbler
  const kerbMat = new THREE.MeshLambertMaterial({ map: TEX.kerb, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  for (const side of [-1, 1]) {
    for (const [a, b] of runs(side > 0 ? T.kerbR : T.kerbL, N)) {
      const geo = stripGeo(T, a, b + 1, () => [[side * (hw - 0.05), 0.02], [side * (hw + 0.9), 0.07], [side * (hw + 1.35), 0.0]], { vLen: 6, flip: side < 0 });
      const m = new THREE.Mesh(geo, kerbMat); m.receiveShadow = true; G.add(m);
    }
  }
  // --- Çakıl / kaçış asfaltı
  const gravMat = new THREE.MeshLambertMaterial({ map: T.runoffAsphalt ? TEX.runoff : TEX.gravel, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  for (const side of [-1, 1]) {
    for (const [a, b] of runs(side > 0 ? T.gravR : T.gravL, N)) {
      const geo = stripGeo(T, a, b + 1, i => { const w = side > 0 ? T.wallR[i] : T.wallL[i]; return [[side * (hw + 1.3), -0.04], [side * (w - 0.3), -0.04]]; }, { vLen: 8, uFn: d => d / 8, flip: side < 0 });
      const m = new THREE.Mesh(geo, gravMat); m.receiveShadow = true; G.add(m);
    }
  }

  // --- Bariyerler + tel çit
  const wallMat = th === 'city' ? lam(TEX.cityWall) : lam(TEX.armco, { side: THREE.DoubleSide });
  const fenceMat = new THREE.MeshLambertMaterial({ map: TEX.fence, transparent: true, alphaTest: 0.35, side: THREE.DoubleSide, depthWrite: false });
  const P = T.pit;
  for (const side of [-1, 1]) {
    const wallArr = side > 0 ? T.wallR : T.wallL;
    const pos = [], uv = [], idx = [], fpos = [], fuv = [], fidx = [];
    let row = 0, frow = 0;
    const wh = th === 'city' ? 1.15 : 1.0;
    const tun = th === 'city';
    for (let ii = 0; ii <= N; ii++) {
      const i = ii % N; const s = i * T.ds;
      const pitHere = T.inPitZone(s) && side === P.side;
      let d = wallArr[i];
      if (pitHere) d = P.outer + 1.5;
      const x = T.px[i] + T.rx[i] * side * d, z = T.pz[i] + T.rz[i] * side * d, y = T.py[i];
      const h = (tun && T.tunnel[i]) ? 7.2 : wh;
      pos.push(x, y - 0.3, z, x, y + h, z); uv.push(ii * T.ds / 4, 0, ii * T.ds / 4, 1);
      if (row > 0) { const a = (row - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      row++;
      fpos.push(x, y + h, z, x, y + h + 3.2, z); fuv.push(ii * T.ds / 3, 0, ii * T.ds / 3, 1);
      if (frow > 0) { const a = (frow - 1) * 2; fidx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      frow++;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    const wm = new THREE.Mesh(g, wallMat.clone()); wm.material.side = THREE.DoubleSide; wm.castShadow = Q.shadows; wm.receiveShadow = true; G.add(wm);
    if (th !== 'city' || true) {
      const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(fpos, 3)); fg.setAttribute('uv', new THREE.Float32BufferAttribute(fuv, 2)); fg.setIndex(fidx);
      fg.computeVertexNormals(); G.add(new THREE.Mesh(fg, fenceMat));
    }
  }

  // --- Pit alanı
  {
    const i0 = Math.floor(P.start / T.ds), i1 = i0 + Math.ceil(P.len / T.ds);
    const side = P.side;
    const geo = stripGeo(T, i0, i1, () => [[side * (hw - 0.1), -0.03], [side * (P.outer + 1.5), -0.03]], { vLen: 10, uFn: d => d / 10, flip: side < 0 });
    const pm = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: TEX.pitAsphalt, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })); pm.receiveShadow = true; G.add(pm);
    // pit yolu beyaz çizgi
    const lineGeo = stripGeo(T, i0, i1, i => {
      const rel = T.pitRel(i * T.ds); const pd = T.pitD(rel); const inner = pd - side * P.laneW / 2; return [[inner - 0.12, 0.01], [inner + 0.12, 0.01]];
    }, { vLen: 10, flip: side < 0 });
    G.add(new THREE.Mesh(lineGeo, new THREE.MeshBasicMaterial({ color: 0xe8e8e8, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })));
    // pit duvarı
    if (P.wallA !== null) {
      const a = Math.floor((P.start + P.wallA) / T.ds), b = Math.floor((P.start + P.wallB) / T.ds);
      const pos = [], idx = []; let r = 0;
      for (let ii = a; ii <= b; ii++) {
        const i = ii % N; const d = side * (hw + 3.6);
        const x = T.px[i] + T.rx[i] * d, z = T.pz[i] + T.rz[i] * d, y = T.py[i];
        const x2 = x + T.rx[i] * side * 0.5, z2 = z + T.rz[i] * side * 0.5;
        pos.push(x, y, z, x, y + 1.1, z, x2, y + 1.1, z2, x2, y, z2);
        if (r > 0) { const q = (r - 1) * 4; for (let k = 0; k < 3; k++) idx.push(q + k, q + k + 1, q + k + 4, q + k + 1, q + k + 5, q + k + 4); }
        r++;
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
      const pw = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: 0xd6d8db, side: THREE.DoubleSide })); pw.castShadow = Q.shadows; G.add(pw);
    }
    // garajlar
    const tmp = {};
    const bodyMat = new THREE.MeshLambertMaterial({ color: 0xd9dde2 });
    const darkMat = new THREE.MeshLambertMaterial({ color: 0x15171a });
    out.boxes = [];
    TEAMS.forEach((team, k) => {
      const s = P.start + P.box[k]; sampleAt(T, s, tmp);
      const h = Math.atan2(tmp.tx, tmp.tz);
      const grp = new THREE.Group();
      const depth = 16, wid = P.boxSp - 0.4;
      const b = new THREE.Mesh(new THREE.BoxGeometry(wid, 8, depth), bodyMat); b.position.set(0, 4, depth / 2); grp.add(b);
      const door = new THREE.Mesh(new THREE.BoxGeometry(wid - 2.5, 5, 0.3), darkMat); door.position.set(0, 2.5, -0.05); grp.add(door);
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(wid - 1, 2.0), new THREE.MeshBasicMaterial({ map: garageSign(team) }));
      sign.position.set(0, 6.4, -0.2); sign.rotation.y = Math.PI; grp.add(sign);
      // pit ekibi (garaj önünde bekleyenler)
      for (let c = 0; c < 5; c++) {
        const p = makeCrew(team, 'stand'); p.position.set(-3 + c * 1.5, 0, 1.2 + (c % 2) * 1.2); p.rotation.y = Math.PI + rnd(-0.5, 0.5); grp.add(p);
      }
      const outD = side * (P.outer + 1.0);
      grp.position.set(tmp.x + tmp.rx * outD, tmp.y, tmp.z + tmp.rz * outD);
      // garajın ön yüzü pit yoluna baksın
      grp.rotation.y = h + (side > 0 ? Math.PI / 2 : -Math.PI / 2) + Math.PI;
      grp.traverse(o => { if (o.isMesh) { o.castShadow = Q.shadows; o.receiveShadow = true; } });
      G.add(grp); out.boxes.push(grp);
    });
  }

  // --- Start/finiş çizgisi, grid çizgileri ve start ışıkları
  {
    const ck = stripGeo(T, 0, 1, () => [[-hw, 0.015], [hw, 0.015]], { vLen: 4, flip: false });
    const cm = new THREE.Mesh(ck, new THREE.MeshLambertMaterial({ map: TEX.checker, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    G.add(cm);
    const gm = new THREE.MeshBasicMaterial({ color: 0xf0f0f0, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    const pole = T.gridSide = -T.def.pitSide;
    const slotGeo = new THREE.PlaneGeometry(2.3, 0.22); slotGeo.rotateX(-Math.PI / 2);
    const tickGeo = new THREE.PlaneGeometry(0.16, 1.4); tickGeo.rotateX(-Math.PI / 2);
    const tmpG = {};
    for (let k = 0; k < 24; k++) {
      const s = T.L - (12 + k * 8) + 2.7; const side = k % 2 === 0 ? pole : -pole;
      sampleAt(T, s, tmpG); const hh = Math.atan2(tmpG.tx, tmpG.tz);
      const m = new THREE.Mesh(slotGeo, gm); m.position.set(tmpG.x + tmpG.rx * side * 2.4, tmpG.y + 0.02, tmpG.z + tmpG.rz * side * 2.4); m.rotation.y = hh; G.add(m);
      for (const e of [-1, 1]) { const t = new THREE.Mesh(tickGeo, gm); t.position.set(m.position.x + tmpG.rx * e * 1.1 - tmpG.tx * 0.6, tmpG.y + 0.02, m.position.z + tmpG.rz * e * 1.1 - tmpG.tz * 0.6); t.rotation.y = hh; G.add(t); }
    }
    const tmp = sampleAt(T, 6, {});
    const gantry = new THREE.Group();
    const pm = new THREE.MeshLambertMaterial({ color: 0x2c3036 });
    const span = hw * 2 + 6;
    const beam = new THREE.Mesh(new THREE.BoxGeometry(span, 1.2, 0.8), pm); beam.position.y = 7.6; gantry.add(beam);
    for (const sx of [-1, 1]) { const col = new THREE.Mesh(new THREE.BoxGeometry(0.6, 8, 0.6), pm); col.position.set(sx * span / 2, 4, 0); gantry.add(col); }
    const panel = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.9, 0.5), new THREE.MeshLambertMaterial({ color: 0x0c0d0f })); panel.position.set(0, 6.3, -0.2); gantry.add(panel);
    for (let c = 0; c < 5; c++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0x220000 });
      for (let r = 0; r < 2; r++) { const l = new THREE.Mesh(new THREE.CircleGeometry(0.27, 14), mat); l.position.set(-1.7 + c * 0.85, 6.7 - r * 0.7, -0.5); l.rotation.y = Math.PI; gantry.add(l); }
      out.lights.push(mat);
    }
    gantry.position.set(tmp.x, tmp.y, tmp.z); gantry.rotation.y = Math.atan2(tmp.tx, tmp.tz);
    G.add(gantry);
  }

  // --- Tribünler
  const standMat = lam(TEX.crowd); const roofMat = new THREE.MeshLambertMaterial({ color: 0xe8eaed }); const steelMat = new THREE.MeshLambertMaterial({ color: 0x5d636b });
  const placeStand = (s, side, len) => {
    const tmp = sampleAt(T, s, {}); const i = tmp.i;
    const wall = (side > 0 ? T.wallR[i] : T.wallL[i]); const clr = side > 0 ? T.clrR[i] : T.clrL[i];
    if (clr / 2 < wall + 22) return;
    const grp = new THREE.Group();
    const depth = 14, h = 9;
    const shape = new THREE.Shape(); shape.moveTo(0, 0); shape.lineTo(depth, h); shape.lineTo(depth, 0); shape.lineTo(0, 0);
    const ramp = new THREE.Mesh(new THREE.PlaneGeometry(len, Math.hypot(depth, h)), standMat);
    ramp.rotation.x = -Math.atan2(h, depth); ramp.position.set(0, h / 2, depth / 2); grp.add(ramp);
    const back = new THREE.Mesh(new THREE.BoxGeometry(len, h + 4, 0.6), steelMat); back.position.set(0, (h + 4) / 2, depth); grp.add(back);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(len + 2, 0.4, depth + 4), roofMat); roof.position.set(0, h + 4, depth / 2); roof.rotation.x = -0.08; grp.add(roof);
    for (let x = -len / 2; x <= len / 2; x += len / 4) { const c = new THREE.Mesh(new THREE.BoxGeometry(0.4, h + 4, 0.4), steelMat); c.position.set(x, (h + 4) / 2, depth - 1); grp.add(c); }
    const d = side * (wall + 4);
    grp.position.set(tmp.x + tmp.rx * d, tmp.y - 0.2, tmp.z + tmp.rz * d);
    grp.rotation.y = Math.atan2(tmp.tx, tmp.tz) + (side > 0 ? Math.PI / 2 : -Math.PI / 2) + Math.PI;
    grp.traverse(o => { if (o.isMesh) { o.castShadow = Q.shadows; o.receiveShadow = true; } });
    G.add(grp);
  };
  if (th !== 'city') {
    placeStand(30, -P.side, 140); placeStand(-130, -P.side, 90);
    const cand = []; for (let i = 0; i < N; i += 3) cand.push(i); cand.sort((a, b) => Math.abs(T.k[b]) - Math.abs(T.k[a]));
    const used = []; for (const i of cand) {
      if (used.length >= 5) break; if (used.some(j => circDist(i, j, N) * T.ds < 500)) continue;
      used.push(i); placeStand(i * T.ds, T.k[i] > 0 ? -1 : 1, 70);
    }
  }

  // --- Reklam panoları ve fren tabelaları
  const tmpS = {};
  const billGeo = new THREE.PlaneGeometry(9, 1.8);
  const billMats = TEX.sponsors.map(t => new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide }));
  for (let s = 40; s < T.L; s += 95 + Math.random() * 60) {
    if (T.inPitZone(s)) continue;
    sampleAt(T, s, tmpS); const i = tmpS.i; const side = Math.random() < 0.5 ? -1 : 1;
    const w = (side > 0 ? T.wallR[i] : T.wallL[i]) + 0.8;
    const m = new THREE.Mesh(billGeo, billMats[(Math.random() * billMats.length) | 0]);
    m.position.set(tmpS.x + tmpS.rx * side * w, tmpS.y + (th === 'city' ? 2.4 : 1.6), tmpS.z + tmpS.rz * side * w);
    m.rotation.y = Math.atan2(tmpS.tx, tmpS.tz) + (side > 0 ? -Math.PI / 2 : Math.PI / 2);
    G.add(m);
  }
  const boardMats = TEX.boards.map(t => new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide }));
  const prof = T.prof; T.brakeZones = [];
  for (let i = 0; i < N; i++) {
    const a = prof[(i - 1 + N) % N], b = prof[i], c = prof[(i + 1) % N];
    if (!(a <= b + 0.01 && c < b - 0.05)) continue;
    let j = i, n = 0; while (prof[(j + 1) % N] <= prof[j % N] && n < 200) { j++; n++; }
    if (b - prof[j % N] < 22) continue;
    T.brakeZones.push(i);
    for (let q = 0; q < 3; q++) {
      const s = i * T.ds - [50, 100, 150][q] + 60; sampleAt(T, s, tmpS);
      const side = T.k[j % N] > 0 ? -1 : 1; const w = Math.min((side > 0 ? T.wallR[tmpS.i] : T.wallL[tmpS.i]) - 0.6, hw + 3);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9), boardMats[q]);
      m.position.set(tmpS.x + tmpS.rx * side * w, tmpS.y + 1.3, tmpS.z + tmpS.rz * side * w);
      m.rotation.y = Math.atan2(tmpS.tx, tmpS.tz) + Math.PI; G.add(m);
    }
  }

  // --- DRS bölge tabelaları ve çizgisi
  {
    const drsTex = canvasTex(256, 128, (g, w, h) => { g.fillStyle = '#0a5fd6'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.font = 'italic 900 70px "Saira Condensed", Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('X-MOD', w / 2, h / 2 + 4); }, { repeat: false });
    const dm = new THREE.MeshBasicMaterial({ map: drsTex, side: THREE.DoubleSide });
    const lm = new THREE.MeshBasicMaterial({ color: 0xffffff, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    for (const z of T.drs) {
      sampleAt(T, z.a, tmpS); const i = tmpS.i;
      for (const side of [-1, 1]) {
        const w = Math.min((side > 0 ? T.wallR[i] : T.wallL[i]) - 0.4, hw + 4);
        const b = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.2), dm); b.position.set(tmpS.x + tmpS.rx * side * w, tmpS.y + 2.2, tmpS.z + tmpS.rz * side * w);
        b.rotation.y = Math.atan2(tmpS.tx, tmpS.tz) + Math.PI; G.add(b);
        const pole = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.7, 0.12), new THREE.MeshLambertMaterial({ color: 0x777777 })); pole.position.set(b.position.x, tmpS.y + 0.85, b.position.z); G.add(pole);
      }
      const lg = stripGeo(T, i, i + 1, () => [[-hw, 0.016], [hw, 0.016]], { vLen: 4 });
      const pa = lg.attributes.position; // çizgiyi 0.3 m'ye inceltelim
      for (let k = 0; k < pa.count; k++) if (k >= 2) { const j = k - 2; pa.setXYZ(k, pa.getX(j) + T.tx[i] * 0.3, pa.getY(j), pa.getZ(j) + T.tz[i] * 0.3); }
      G.add(new THREE.Mesh(lg, lm));
    }
  }

  // --- Ağaçlar / binalar (instanced)
  const dummy = new THREE.Object3D();
  const isClear = (x, z, minD) => nearestTrackDist(T, x, z) > minD;
  const pitClear = (x, z) => { const pr = projectGlobalFast(T, x, z); return !(T.inPitZone(pr.s) && Math.sign(pr.d) === P.side && Math.abs(pr.d) < P.outer + 22); };
  if (th === 'city' || th === 'hills') {
    const count = th === 'city' ? Math.round(320 * Q.detail) : Math.round(140 * Q.detail);
    const geo = new THREE.BoxGeometry(1, 1, 1); geo.translate(0, 0.5, 0);
    const mats = [lam(TEX.facade), lam(TEX.facade2)];
    for (let m = 0; m < 2; m++) {
      const inst = new THREE.InstancedMesh(geo, mats[m], count); let n = 0;
      for (let tries = 0; tries < count * 20 && n < count; tries++) {
        const i = (Math.random() * N) | 0; const side = Math.random() < 0.5 ? -1 : 1;
        const wall = side > 0 ? T.wallR[i] : T.wallL[i]; const clr = side > 0 ? T.clrR[i] : T.clrL[i];
        const maxD = th === 'city' ? Math.min(38, clr * 0.5) : 260; const minD = th === 'city' ? wall + 6 : wall + 70;
        if (maxD < minD + 4) continue;
        const d = side * rnd(minD + 4, maxD);
        const x = T.px[i] + T.rx[i] * d, z = T.pz[i] + T.rz[i] * d;
        const sx = rnd(10, 20), sz = rnd(10, 18);
        if (!isClear(x, z, hw + Math.max(sx, sz) * 0.75 + 4) || !pitClear(x, z)) continue;
        const hgt = th === 'city' ? rnd(12, 42) : rnd(8, 30);
        dummy.position.set(x, (th === 'city' ? T.py[i] - 2 : T.minY - 3), z); dummy.rotation.set(0, Math.atan2(T.tx[i], T.tz[i]) + (Math.random() < 0.3 ? 0.3 : 0), 0);
        dummy.scale.set(sx, hgt + (th === 'city' ? 2 : T.py[i] - T.minY + 3), sz); dummy.updateMatrix(); inst.setMatrixAt(n++, dummy.matrix);
      }
      inst.count = n; inst.castShadow = Q.shadows; inst.receiveShadow = true; G.add(inst);
    }
  }
  if (th !== 'city') {
    const count = Math.round({ forest: 2600, park: 1700, island: 900, open: 450, dry: 260, hills: 900 }[th] * Q.detail);
    const pine = th === 'forest' || th === 'open';
    const trunkGeo = new THREE.CylinderGeometry(0.25, 0.4, 4, 5); trunkGeo.translate(0, 2, 0);
    const crownGeo = pine ? new THREE.ConeGeometry(2.6, 9, 7) : new THREE.IcosahedronGeometry(3.4, 0);
    crownGeo.translate(0, pine ? 7.5 : 6.2, 0);
    const trunk = new THREE.InstancedMesh(trunkGeo, new THREE.MeshLambertMaterial({ color: 0x4a3626 }), count);
    const crown = new THREE.InstancedMesh(crownGeo, new THREE.MeshLambertMaterial({ color: 0xffffff }), count);
    const col = new THREE.Color(); let n = 0;
    const baseCol = th === 'dry' ? [0.33, 0.4, 0.18] : pine ? [0.12, 0.3, 0.14] : [0.2, 0.42, 0.15];
    for (let tries = 0; tries < count * 12 && n < count; tries++) {
      const i = (Math.random() * N) | 0; const side = Math.random() < 0.5 ? -1 : 1;
      const wall = side > 0 ? T.wallR[i] : T.wallL[i]; const clr = side > 0 ? T.clrR[i] : T.clrL[i];
      const maxD = th === 'island' ? Math.min(52, clr * 0.5) : Math.min(260, clr * 0.5 + 120);
      const minD = wall + 7; if (maxD < minD + 2) continue;
      const d = side * (minD + Math.pow(Math.random(), 1.6) * (maxD - minD));
      const x = T.px[i] + T.rx[i] * d, z = T.pz[i] + T.rz[i] * d;
      if (!isClear(x, z, hw + 9) || !pitClear(x, z)) continue;
      const sc = rnd(0.75, 1.45);
      const y = Math.abs(d) < clr * 0.5 ? T.py[i] - 0.1 : T.py[i] - 0.1 - Math.min(Math.abs(T.py[i] - (T.minY - 4)), (Math.abs(d) - clr * 0.5) / 1.6);
      dummy.position.set(x, y, z); dummy.rotation.set(0, Math.random() * 6, 0); dummy.scale.set(sc, sc * rnd(0.85, 1.25), sc); dummy.updateMatrix();
      trunk.setMatrixAt(n, dummy.matrix); crown.setMatrixAt(n, dummy.matrix);
      const v = rnd(0.75, 1.2); col.setRGB(baseCol[0] * v, baseCol[1] * v, baseCol[2] * v); crown.setColorAt(n, col); n++;
    }
    trunk.count = crown.count = n; crown.castShadow = Q.shadows; G.add(trunk); G.add(crown);
    if (crown.instanceColor) crown.instanceColor.needsUpdate = true;
  }
  // Monako: liman yatları + tünel
  if (th === 'city') {
    const yachtMat = new THREE.MeshLambertMaterial({ color: 0xf4f4f4 }); const yg = new THREE.BoxGeometry(6, 3, 22);
    for (let k = 0; k < 40; k++) {
      const i = (Math.random() * N) | 0; const side = Math.random() < 0.5 ? -1 : 1; const clr = side > 0 ? T.clrR[i] : T.clrL[i];
      const d = side * (Math.min(38, clr * 0.5) + rnd(25, 90));
      const x = T.px[i] + T.rx[i] * d, z = T.pz[i] + T.rz[i] * d; if (!isClear(x, z, 45)) continue;
      const y = new THREE.Mesh(yg, yachtMat); y.position.set(x, T.minY - 0.5, z); y.rotation.y = Math.random() * 6; y.scale.setScalar(rnd(0.6, 1.6)); G.add(y);
    }
    const tun = runs(T.tunnel, N);
    for (const [a, b] of tun) {
      const geo = stripGeo(T, a, b + 1, i => [[-T.wallL[i] - 0.5, 7.2], [T.wallR[i] + 0.5, 7.2]], { vLen: 10, flip: true });
      const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: 0x4a4d52, side: THREE.DoubleSide })); m.castShadow = true; G.add(m);
      const lg = stripGeo(T, a, b + 1, () => [[-0.4, 7.1], [0.4, 7.1]], { vLen: 10, flip: true });
      G.add(new THREE.Mesh(lg, new THREE.MeshBasicMaterial({ color: 0xffe2a8, side: THREE.DoubleSide })));
      const top = stripGeo(T, a, b + 1, i => [[-T.wallL[i] - 6, 7.6], [T.wallR[i] + 6, 7.6]], { vLen: 10, uFn: d => d / 8 });
      const tm = new THREE.Mesh(top, lam(TEX.pavement)); tm.castShadow = true; G.add(tm);
    }
  }

  // --- TV kameraları
  for (let s = 0; s < T.L; s += 230) {
    sampleAt(T, s, tmpS); const i = tmpS.i; const side = T.k[i] > 0 ? -1 : 1;
    const w = (side > 0 ? T.wallR[i] : T.wallL[i]) + 5;
    out.tvCams.push({ s, x: tmpS.x + tmpS.rx * side * w, y: tmpS.y + 5 + Math.random() * 4, z: tmpS.z + tmpS.rz * side * w });
  }

  // --- Yarış çizgisi yardımı (dinamik renkli şerit)
  {
    const pos = [], col = [], ai = [], idx = [];
    for (let ii = 0; ii <= N; ii++) {
      const i = ii % N; const d = T.line[i];
      for (const o of [-0.35, 0.35]) { const dd = d + o; pos.push(T.px[i] + T.rx[i] * dd, T.py[i] + 0.035, T.pz[i] + T.rz[i] * dd); col.push(0, 1, 0); ai.push(ii); }
      if (ii > 0) { const a = (ii - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('aIdx', new THREE.Float32BufferAttribute(ai, 1)); g.setIndex(idx);
    const mat = new THREE.ShaderMaterial({
      uniforms: { uS: { value: 0 }, uN: { value: N }, uAhead: { value: 70 }, uMode: { value: 2 } },
      vertexShader: `attribute float aIdx; attribute vec3 color; varying vec3 vC; varying float vA; uniform float uS, uN, uAhead;
        void main(){ float rel = mod(aIdx - uS + uN, uN); vA = rel < uAhead ? smoothstep(0.0, 4.0, rel) * (1.0 - smoothstep(uAhead*0.7, uAhead, rel)) : 0.0; vC = color;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `varying vec3 vC; varying float vA; void main(){ if (vA < 0.01) discard; gl_FragColor = vec4(vC, vA*0.75); }`,
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6,
    });
    const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = 2; G.add(m);
    out.line = m;
  }
  return out;
}

function projectGlobalFast(T, x, z) {
  const cell = T.gridCell; const cx = Math.floor(x / cell), cz = Math.floor(z / cell); let best = -1, bd = 1e18;
  for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) {
    const lst = T.grid.get((cx + a) + ',' + (cz + b)); if (!lst) continue;
    for (const j of lst) { const dx = x - T.px[j], dz = z - T.pz[j]; const d = dx * dx + dz * dz; if (d < bd) { bd = d; best = j; } }
  }
  if (best < 0) return { i: 0, s: 1e9, d: 1e9 };
  return projectToTrack(T, x, z, best, 3);
}

// Pist küçük haritası için 2B kontur
function trackOutline(T, w, h, pad) {
  let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
  for (let i = 0; i < T.N; i++) { minX = Math.min(minX, T.px[i]); maxX = Math.max(maxX, T.px[i]); minZ = Math.min(minZ, T.pz[i]); maxZ = Math.max(maxZ, T.pz[i]); }
  const sc = Math.min((w - pad * 2) / (maxX - minX), (h - pad * 2) / (maxZ - minZ));
  const ox = (w - (maxX - minX) * sc) / 2, oz = (h - (maxZ - minZ) * sc) / 2;
  // x ekseni ayna: yukarıdan bakış (sağ = -x)
  return { map: (x, z) => [w - (ox + (x - minX) * sc), oz + (maxZ - z) * sc], sc };
}
