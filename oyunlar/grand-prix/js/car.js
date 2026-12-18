'use strict';
// ---------------------------------------------------------------------------
// 2010 F1 aracı: model (loft gövde, köpekbalığı yüzgeci, yüksek burun),
// oyuncu fiziği ve yapay zekâ sürücüsü.
// ---------------------------------------------------------------------------

function loftGeo(sections, segs = 14) {
  // sections: [z, yCenter, halfW, halfH, squareness]
  const pos = [], uv = [], idx = [];
  const ring = segs;
  sections.forEach((s, si) => {
    const [z, yc, hw, hh, p = 2.6] = s;
    for (let k = 0; k <= ring; k++) {
      const a = k / ring * Math.PI * 2; const c = Math.cos(a), sn = Math.sin(a);
      const x = hw * Math.sign(c) * Math.pow(Math.abs(c), 2 / p), y = hh * Math.sign(sn) * Math.pow(Math.abs(sn), 2 / p);
      pos.push(x, yc + y, z); uv.push(k / ring, si / (sections.length - 1));
    }
  });
  for (let si = 0; si < sections.length - 1; si++) for (let k = 0; k < ring; k++) {
    const a = si * (ring + 1) + k, b = a + 1, c = a + ring + 1, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  // uç kapakları
  const capFront = pos.length / 3; const f = sections[sections.length - 1]; pos.push(0, f[1], f[0]); uv.push(0.5, 1);
  const capBack = pos.length / 3; const b0 = sections[0]; pos.push(0, b0[1], b0[0]); uv.push(0.5, 0);
  const last = (sections.length - 1) * (ring + 1);
  for (let k = 0; k < ring; k++) { idx.push(last + k, last + k + 1, capFront); idx.push(k + 1, k, capBack); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals(); return g;
}

function boxAt(w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) {
  const g = new THREE.BoxGeometry(w, h, d); const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1));
  g.applyMatrix4(m); return g;
}

function mergeGeos(list) {
  // indeksli/indekssiz geometrileri tek indekssiz geometriye birleştir
  let total = 0; const parts = list.map(g => { const ng = g.index ? g.toNonIndexed() : g; total += ng.attributes.position.count; return ng; });
  const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), uv = new Float32Array(total * 2); let o = 0;
  for (const g of parts) {
    if (!g.attributes.normal) g.computeVertexNormals();
    pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3);
    if (g.attributes.uv) uv.set(g.attributes.uv.array, o * 2);
    o += g.attributes.position.count;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

const CAR_MATS = {};
function lin(c) { return new THREE.Color(c).convertSRGBToLinear(); }
function teamMats(team) {
  if (CAR_MATS[team.id]) return CAR_MATS[team.id];
  const m = {
    p1: new THREE.MeshStandardMaterial({ color: lin(team.c1), metalness: team.metal, roughness: team.rough }),
    p2: new THREE.MeshStandardMaterial({ color: lin(team.c2), metalness: 0.2, roughness: 0.35 }),
    p3: new THREE.MeshStandardMaterial({ color: lin(team.c3), metalness: 0.2, roughness: 0.4 }),
  };
  return (CAR_MATS[team.id] = m);
}
const SHARED = {};
function sharedMats() {
  if (SHARED.carbon) return SHARED;
  SHARED.carbon = new THREE.MeshStandardMaterial({ color: lin('#1c1e22'), metalness: 0.35, roughness: 0.38 });
  SHARED.black = new THREE.MeshStandardMaterial({ color: lin('#0a0b0c'), metalness: 0, roughness: 0.9 });
  SHARED.visor = new THREE.MeshStandardMaterial({ color: 0x111820, metalness: 0.9, roughness: 0.1 });
  SHARED.tyre = {}; SHARED.side = {};
  for (const c of Object.keys(TYRES)) {
    SHARED.tyre[c] = new THREE.MeshStandardMaterial({ map: TEX.tread[c], roughness: 0.85, metalness: 0 });
    SHARED.side[c] = new THREE.MeshStandardMaterial({ map: TEX.sidewall[c], roughness: 0.8, metalness: 0.1 });
  }
  SHARED.rainOn = new THREE.MeshBasicMaterial({ color: 0xff2020 });
  SHARED.rainOff = new THREE.MeshBasicMaterial({ color: 0x330505 });
  SHARED.shadow = new THREE.MeshBasicMaterial({ map: TEX.shadow, transparent: true, depthWrite: false, opacity: 0.85 });
  return SHARED;
}

// ---------------------------------------------------------------------------
// Araç durumu
// ---------------------------------------------------------------------------

function createCar(teamIdx, seat, isPlayer, playerName) {
  const team = TEAMS[teamIdx]; const drv = { ...team.drivers[seat] };
  if (isPlayer) { drv.name = playerName || 'Oyuncu'; drv.code = (playerName || 'OYU').replace(/[^A-Za-zÇĞİÖŞÜçğıöşü]/g, '').slice(0, 3).toLocaleUpperCase('tr-TR') || 'OYU'; drv.helm = ['#f5f5f5', '#e30a17']; }
  const car = {
    team, teamIdx, seat, drv, isPlayer, mesh: buildCarMesh(team, drv),
    p: 0, s: 0, d: 0, v: 0, i: 0, x: 0, y: 0, z: 0, h: 0, vx: 0, vz: 0, r: 0, lat: 0,
    steer: 0, throttle: 0, brake: 0, gear: 1, rpm: 4000, shiftT: 0,
    lap: 0, lapStart: 0, lapTimes: [], best: Infinity, sectors: [0, 0, 0], curSec: [null, null, null], lastSecMark: 0, sectorIdx: 0,
    tyre: { c: 'S', wear: 0, laps: 0 }, usedCompounds: new Set(), fuel: 0, mix: 2, dmg: 0, pit: null, pitPlan: [], pitStops: 0, pitReq: false,
    finished: false, finishTime: 0, finishPos: 0, retired: false, offTrack: false, invalid: false, warnings: 0, penalty: 0,
    pace: 1, aiD: 0, aiTargetD: 0, react: 0, slip: 0, lock: 0, spin: 0, surface: 0, kerb: 0, auto: false, pitTyre: null,
    vis: { spin: 0 }, gapAhead: 0, lastHit: 0,
  };
  return car;
}

// Motor kuvvet eğrisi (V8, 18.000 dev/dk)
const MAX_RPM = 12500; // 2026: 1.6 L V6 turbo hibrit
function torqueCurve(r) { const x = r / MAX_RPM; return Math.max(0.35, Math.min(1, 0.55 + 1.1 * x - 0.75 * x * x)); }
const GEAR_K = [0, 0.3, 0.41, 0.51, 0.6, 0.69, 0.78, 0.89, 1.0]; // 8 ileri vites

function gearTop(T, car) { const a = car.aero || T.aero; return Math.cbrt(PHYS.power / (0.5 * PHYS.rho * a.CdA * 0.78)) * 1.03; }

function tyreGrip(car, wet) {
  const c = car.tyre.c; let g = TYRES[c].mu;
  if (c === 'S' || c === 'M' || c === 'H') g *= 1 - 0.5 * wet;
  else if (c === 'I') g *= 0.97 - 0.12 * Math.max(0, wet - 0.65) - 0.03 * Math.max(0, 0.15 - wet) * 5;
  else g *= 0.94 + 0.06 * wet;
  const w = car.tyre.wear; g *= 1 - 0.13 * Math.min(1, w) - (w > 1 ? 0.25 * Math.min(1, w - 1) : 0);
  return g;
}

// Oyuncu fiziği: iki akslı dinamik bisiklet modeli (Pacejka benzeri lastik
// eğrisi, ağırlık transferi, ön/arka aerodinamik denge, birleşik kayma).
const VD = { a: 1.78, b: 1.42, h: 0.24, Iz: 820, aeroF: 0.44, bias: 0.58, B: 16, C: 1.55 };
VD.L = VD.a + VD.b; VD.apk = Math.tan(Math.PI / (2 * VD.C)) / VD.B;
function pac(al, F, clampPk) { if (clampPk) al = Math.max(-VD.apk * 1.15, Math.min(VD.apk * 1.15, al)); return F * Math.sin(VD.C * Math.atan(VD.B * al)); }

function stepPlayer(car, T, inp, dt, R) {
  const A = R.assists;
  const pr = projectToTrack(T, car.x, car.z, car.i, 30);
  car.i = pr.i; const prevS = car.s; car.s = pr.s; car.d = pr.d;
  let ds = car.s - prevS; if (ds > T.L / 2) ds -= T.L; if (ds < -T.L / 2) ds += T.L; car.p += ds;
  const sf = surfaceAt(T, car.i, car.d); car.surface = sf;
  const D = car.dm;
  const m = PHYS.mass + car.fuel;
  const aero0 = car.aero || T.aero;
  const ClA = aero0.ClA * (car.drsOpen ? 0.72 : 1) * (1 - 0.18 * (car.slipDirty || 0));
  const CdA = aero0.CdA * (car.drsOpen ? 0.74 : 1) * (1 + 0.1 * D.rw + 0.04 * (D.fwl + D.fwr));
  const fwF = 1 - 0.42 * (D.fwl + D.fwr) / 2, rwF = 1 - 0.55 * D.rw;
  // yüzeyler: 0 asfalt, 1 kerb, 2 çim, 3 çakıl, 4 kaçış asfaltı
  const muS = [1, 0.96, 0.5, 0.4, 0.95][sf];
  const wetMu = (sf === 2 || sf === 3) ? 1 - 0.35 * R.wet : 1;
  // kirli lastik: çim/çakıldan dönünce birkaç saniye tutuş kaybı
  if (sf === 2 || sf === 3) { car.offT2 = (car.offT2 || 0) + dt; if (car.offT2 > 0.25) car.dirt = Math.min(1, (car.dirt || 0) + dt * 2); }
  else { car.offT2 = 0; car.dirt = Math.max(0, (car.dirt || 0) - dt * Math.min(1, Math.abs(car.v || 0) / 40) / 3.5); }
  const mu = PHYS.refMu * muS * wetMu * tyreGrip(car, R.wet) * Math.pow(car.team.perf, 1.2) * (1 - 0.12 * D.susp) * (sf < 2 || sf === 4 ? 1 - 0.18 * (car.dirt || 0) : 1);
  const muF = mu * (D.punct === 0 || D.punct === 1 ? 0.5 : 1), muR = mu * (D.punct === 2 || D.punct === 3 ? 0.5 : 1);
  // vites/rpm
  const fx0 = Math.sin(car.h), fz0 = Math.cos(car.h);
  const u0 = car.vx * fx0 + car.vz * fz0;
  const vTop = gearTop(T, car);
  if (car.shiftT > 0) car.shiftT -= dt;
  const gearV = g => vTop * GEAR_K[g];
  if (A.autoGear) {
    if (car.gear < 8 && u0 > gearV(car.gear) * 0.97 && car.shiftT <= 0) { car.gear++; car.shiftT = 0.06; R.onShift && R.onShift(1); }
    else if (car.gear > 1 && u0 < gearV(car.gear - 1) * 0.72 && car.shiftT <= 0) { car.gear--; car.shiftT = 0.05; R.onShift && R.onShift(-1); }
  } else {
    if (inp.shiftUp && car.gear < 8 && car.shiftT <= 0) { car.gear++; car.shiftT = 0.06; R.onShift && R.onShift(1); }
    if (inp.shiftDown && car.gear > 1 && car.shiftT <= 0) { if (u0 < gearV(car.gear - 1) * 1.02) { car.gear--; car.shiftT = 0.05; R.onShift && R.onShift(-1); } }
  }
  let rpm = Math.max(4000, Math.min(MAX_RPM * 1.03, Math.abs(u0) / gearV(car.gear) * MAX_RPM));
  let throttle = inp.throttle, brake = inp.brake;
  const DF0 = 0.5 * PHYS.rho * ClA * u0 * u0;
  if (A.brakeAssist && u0 > 15) {
    let need = 0;
    for (let k = 4; k < 70; k += 3) {
      const j = (car.i + k) % T.N; const dist = k * T.ds; const vt = T.prof[j] * 0.97 * Math.sqrt(Math.max(0.3, mu / PHYS.refMu));
      if (u0 > vt) need = Math.max(need, (u0 * u0 - vt * vt) / (2 * dist));
    }
    const cap = mu * (PHYS.g + DF0 / m) * 0.9;
    if (need > cap * 0.75) { brake = Math.max(brake, Math.min(1, need / cap)); throttle = Math.min(throttle, 0.1); }
  }
  if (car.shiftT > 0.02) throttle *= 0.3;
  if (rpm > MAX_RPM * 1.015) throttle *= 0.2;
  if (Math.abs(u0) < 12 && throttle > 0.1) rpm = Math.max(rpm, 6500 + 4500 * throttle);
  car.rpm += (rpm - car.rpm) * Math.min(1, dt * 18);
  const mixP = [0.97, 1.0, 1.025][car.mix - 1];
  // 2026 güç ünitesi: ~%55 içten yanmalı + ERS (batarya: 4 MJ)
  if (car.soc === undefined) car.soc = 0.6;
  let Pe = 0;
  if (throttle > 0.55 && car.soc > 0.02 && Math.abs(u0) > 8) Pe = 160000 * [0.25, 0.5, 1.0][car.mix - 1] * (car.ovOn ? 1.6 : 1);
  const CAP = 9e6;
  car.soc = Math.max(0, car.soc - Pe * dt / CAP);
  if (brake > 0.1) car.soc = Math.min(1, car.soc + Math.min(350000, brake * PHYS.mass * 30 * Math.abs(u0)) * 0.85 * dt / CAP);
  else if (throttle < 0.3 && Math.abs(u0) > 15) car.soc = Math.min(1, car.soc + 160000 * dt / CAP);
  if (car.mix === 1 && throttle > 0.3) car.soc = Math.min(1, car.soc + 90000 * dt / CAP);
  if (car.mix !== 3 && throttle > 0.9 && Math.abs(u0) > gearTop(T, car) * 0.88) car.soc = Math.min(1, car.soc + 50000 * dt / CAP);
  car.ers = Pe;
  const P = (PHYS.power * 0.82 * Math.pow(car.team.perf, 2.2) * torqueCurve(car.rpm) * (car.mix === 1 && throttle > 0.3 ? 0.9 : 1) + Pe) * (car.fuel <= 0 ? 0.1 : 1);
  // direksiyon açısı
  const au0 = Math.abs(u0);
  const aLat = mu * (PHYS.g + DF0 / m);
  const dRaw = 0.33 / (1 + au0 / 45);
  const dMax = A.steerAssist ? Math.min(0.33, VD.apk * 1.05 + VD.L * aLat / Math.max(au0 * au0, 4)) : dRaw;
  const pull = 0.012 * D.susp * (car.suspSide || 1) + 0.006 * (D.fwr - D.fwl);
  const delta = -inp.steer * dMax + pull;
  // iki alt adım
  const n = 2, h = dt / n; const stab = A.steerAssist;
  let yr = -car.r; let spinOut = 0, lockOut = 0, alR = 0, ax = 0, ay = 0;
  for (let k = 0; k < n; k++) {
    const fx = Math.sin(car.h), fz = Math.cos(car.h), lx = fz, lz = -fx;
    let u = car.vx * fx + car.vz * fz, v = car.vx * lx + car.vz * lz;
    const DF = 0.5 * PHYS.rho * ClA * u * u;
    const dW = m * (car.ax || 0) * VD.h / VD.L;
    const Fzf = Math.max(500, m * PHYS.g * VD.b / VD.L + DF * VD.aeroF * fwF - dW);
    const Fzr = Math.max(500, m * PHYS.g * VD.a / VD.L + DF * (1 - VD.aeroF) * rwF + dW);
    const FmF = muF * Fzf, FmR = muR * Fzr;
    // boylamsal kuvvetler
    let Fd = throttle * P / Math.max(Math.abs(u), 6); Fd = Math.min(Fd, P / 4);
    let spin = 0;
    // çekiş kontrolü: arka lastiğin yanal yükünü öncelikli tutar
    const latFrac = Math.min(1, Math.abs(car._fyr || 0) / FmR);
    const tcCap = A.tc === 2 ? 0.95 * Math.sqrt(Math.max(0.04, 1 - latFrac * latFrac)) : A.tc === 1 ? Math.sqrt(Math.max(0.2, 1 - 0.7 * latFrac * latFrac)) : 1.4;
    if (stab && Math.abs(car._alR || 0) > VD.apk * 0.9) Fd *= 0.5;
    if (Fd > FmR * tcCap) { spin = A.tc === 2 ? 0 : Math.min(1, (Fd - FmR) / FmR); Fd = Math.min(Fd, FmR * tcCap); }
    if (Fd > FmR) { spin = Math.max(spin, Math.min(1, (Fd - FmR) / FmR + 0.2)); Fd = FmR * 0.92; }
    let Fb = brake * m * PHYS.g * 5.8;
    // fren dağılımı aks yüküne göre (ideal denge), arka biraz hafif tutulur
    const bf = Math.min(0.75, Math.max(0.5, Fzf / (Fzf + Fzr) + 0.04));
    let Fbf = Fb * bf, Fbr = Fb * (1 - bf); let lockF = 0, lockR = 0;
    if (Fbf > FmF * 0.97) { if (A.abs) Fbf = FmF * 0.97; else { lockF = 1; Fbf = FmF * 0.82; } }
    if (Fbr > FmR * 0.97) { if (A.abs) Fbr = FmR * 0.97; else { lockR = 1; Fbr = FmR * 0.82; } }
    const sg = Math.sign(u) || 1;
    let Fxr = Fd - sg * Fbr, Fxf = -sg * Fbf;
    if (u < 0.5 && inp.brake > 0.5 && inp.throttle < 0.1) { Fxr = -m * 3; Fxf = 0; }
    // yanal kuvvetler (birleşik kayma)
    const ue = Math.max(Math.abs(u), 4.5) * sg;
    const alF = delta - Math.atan2(v + VD.a * yr, Math.abs(ue));
    alR = -Math.atan2(v - VD.b * yr, Math.abs(ue));
    const cF = lockF ? 0.25 : Math.sqrt(Math.max(0.05, 1 - (Fxf / FmF) ** 2));
    const useR = Math.min(stab ? 0.85 : 1, Math.abs(Fxr) / FmR);
    const cR = lockR ? 0.25 : spin > 0 ? Math.max(0.2, 0.75 - spin * 0.5) : Math.sqrt(Math.max(0.05, 1 - useR * useR));
    let Fyf = pac(alF, FmF, stab) * cF, Fyr = pac(alR, FmR, stab) * cR;
    if (stab) Fyr *= 1.06;
    car._fyr = Fyr; car._alR = alR;
    const Fdrag = 0.5 * PHYS.rho * CdA * (1 - 0.22 * (car.slipStream || 0)) * u * Math.abs(u);
    // yuvarlanma + toprakta hıza bağlı batma direnci (çakıl aracı sert yavaşlatır, ama yavaşça çıkılabilir)
    const roll = ([0.015, 0.03, 0.06, 0.1, 0.02][sf] + (D.punct >= 0 ? 0.25 : 0)) * m * PHYS.g * Math.min(1, Math.abs(u) / 2)
      + [0, 0, 0.06, 0.25, 0][sf] * m * Math.abs(u);
    const slopeF = -m * PHYS.g * (arrAt(T, T.py, car.s + 2) - arrAt(T, T.py, car.s - 2)) / 4 * 0.6;
    const cd = Math.cos(delta), sd = Math.sin(delta);
    ax = (Fxr + Fxf * cd - Fyf * sd - Fdrag - sg * roll + slopeF) / m;
    ay = (Fyr + Fyf * cd + Fxf * sd) / m;
    let dyr = (VD.a * (Fyf * cd + Fxf * sd) - VD.b * Fyr) / VD.Iz;
    if (stab) { const yk = u * Math.tan(delta) / VD.L; const ex = yr - yk; if (Math.abs(alR) > VD.apk * 0.7 && Math.sign(ex) === Math.sign(yr)) dyr -= ex * 7; }
    u += (ax + v * yr) * h; v += (ay - u * yr) * h; yr += dyr * h;
    if (u < -6) u = -6;
    // düşük hızda kinematik model
    const wgt = Math.max(0, Math.min(1, (Math.abs(u) - 2) / 6));
    if (wgt < 1) { const yk = u * Math.tan(delta) / VD.L; yr = yk + (yr - yk) * wgt; v *= wgt; }
    if (Math.abs(u) < 0.6 && throttle < 0.05 && brake > 0.1) { u *= 0.9; v *= 0.9; }
    car.h += yr * h;
    const nfx = Math.sin(car.h), nfz = Math.cos(car.h);
    car.vx = nfx * u + nfz * v; car.vz = nfz * u - nfx * v;
    car.x += car.vx * h; car.z += car.vz * h;
    car.ax = ax; spinOut = Math.max(spinOut, spin); lockOut = Math.max(lockOut, lockF, lockR);
    car.v = u;
  }
  car.r = -yr;
  car.lat = -ay;
  car.spin = Math.max(spinOut, Math.min(1, Math.max(0, Math.abs(alR) / VD.apk - 1.3)));
  car.lock = lockOut; car.slip = Math.min(1, Math.abs(alR) / (VD.apk * 1.6));
  car.throttle = throttle; car.brake = brake;
  // duvarlar
  const pr2 = projectToTrack(T, car.x, car.z, car.i, 6);
  const wallR = T.wallR[pr2.i] - 0.95, wallL = T.wallL[pr2.i] - 0.95;
  let hit = 0;
  if (pr2.d > wallR || pr2.d < -wallL) {
    const side = pr2.d > 0 ? 1 : -1; const lim = side > 0 ? wallR : -wallL; const pen = pr2.d - lim;
    const nx = T.rx[pr2.i] * side, nz = T.rz[pr2.i] * side;
    const push = pen + Math.sign(pen) * 0.02;
    car.x -= T.rx[pr2.i] * push; car.z -= T.rz[pr2.i] * push;
    const vn = car.vx * nx + car.vz * nz;
    if (vn > 0) {
      hit = vn; car.hitFront = Math.sin(car.h) * nx + Math.cos(car.h) * nz; car.hitSide = side;
      car.vx -= nx * vn * 1.35; car.vz -= nz * vn * 1.35;
      const keep = Math.max(0.55, 1 - vn * 0.03); car.vx *= keep; car.vz *= keep;
      const th = Math.atan2(T.tx[pr2.i], T.tz[pr2.i]); let dh = th - car.h; while (dh > Math.PI) dh -= 2 * Math.PI; while (dh < -Math.PI) dh += 2 * Math.PI;
      if (Math.abs(dh) < Math.PI / 2) car.h += dh * Math.min(0.5, vn * 0.05);
      car.r *= 0.3;
    }
  }
  car.y = arrAt(T, T.py, car.s);
  car.kerb = sf === 1 ? 1 : 0;
  const au = Math.abs(car.v);
  const usage = (Math.abs(ay) + Math.abs(ax)) * au * dt;
  car.tyre.wear += usage * 1.1e-6 * TYRES[car.tyre.c].wear * R.wearMul * (1 + car.lock * 3 + car.spin * 2) * (car.tyre.c === 'I' || car.tyre.c === 'W' ? 1 + Math.max(0, 0.4 - R.wet) * 4 : 1);
  car.fuel = Math.max(0, car.fuel - au * dt * R.fuelPerM * [0.9, 1, 1.12][car.mix - 1] * (0.3 + 0.7 * throttle));
  return hit;
}

// Yapay zekâ adımı (pist uzayında: s, d, v)
const _tmp = {};
function stepAI(car, T, dt, R) {
  if (car.retired) return;
  const i = Math.floor(wrapS(T, car.s) / T.ds) % T.N;
  car.i = i;
  let vt;
  const D = car.dm;
  const grip = Math.sqrt(tyreGrip(car, R.wet) / TYRES.S.mu) * car.pace * (1 - 0.06 * car.dmg - 0.05 * D.rw - 0.04 * D.susp) * (D.punct >= 0 ? 0.6 : 1);
  const ahead = (i + 2) % T.N;
  vt = T.prof[ahead] * grip;
  if (car.slipStream) vt *= 1 + 0.03 * car.slipStream;
  if (car.drsOpen) vt *= 1.04;
  if (car.ovOn) vt *= 1.025;
  // pit
  let targetD = T.line[i] * (0.85 + 0.15 * car.lineFollow) + car.aiOffset;
  if (car.pit) {
    const rel = T.pitRel(car.s);
    targetD = T.pitD(rel);
    if (rel > T.pit.limA && rel < T.pit.limB) vt = Math.min(vt, 80 / 3.6);
    else if (rel >= T.pit.limB) vt = Math.min(vt, 80 / 3.6 + (rel - T.pit.limB) * 0.5);
    else vt = Math.min(vt, Math.max(80 / 3.6, 80 / 3.6 + (T.pit.limA - rel) * 0.45));
    const box = T.pit.box[car.teamIdx];
    if (car.pit.stage === 'in' && rel >= box - 8) { vt = Math.min(vt, Math.max(0, (box - rel) * 1.6)); if (rel >= box - 0.3 || (box - rel < 1.5 && car.v < 1)) { car.pit.stage = 'stop'; car.pit.t = car.pit.dur; car.v = 0; } }
    if (car.pit.stage === 'stop') { vt = 0; car.v = 0; car.pit.t -= dt; if (car.pit.t <= 0) { car.pit.stage = 'out'; R.onPitDone && R.onPitDone(car); } }
  }
  if (car.react > 0) { car.react -= dt; vt = 0; }
  if (R.phase === 'grid' || R.phase === 'lights') vt = 0;
  if (car.blockV !== undefined && car.blockV < vt) vt = car.blockV;
  vt = Math.max(0, vt);
  // hızlanma / fren
  const v = car.v; const aero = T.aero;
  const m = PHYS.mass + car.fuel;
  const P = PHYS.power * Math.pow(car.team.perf, 2) * torqueCurve(car.rpm);
  const acc = Math.min(P / (m * Math.max(v, 4)), 12) - 0.5 * PHYS.rho * aero.CdA * (car.drsOpen ? 0.74 : 1) * v * v / m;
  const dec = PHYS.refMu * (PHYS.g + 0.5 * PHYS.rho * aero.ClA * v * v / m) * 0.92;
  if (v < vt) { car.v = Math.min(vt, v + acc * dt); car.throttle = 1; car.brake = 0; }
  else { car.v = Math.max(vt, v - dec * dt); car.throttle = 0; car.brake = v - vt > 2 ? 1 : 0.2; }
  // yanal hareket
  // yumuşak yanal hareket: filtrelenmiş hedef + sınırlı yanal ivme (zikzak yok)
  const maxLat = car.pit ? 8 : 2.6, latAcc = car.pit ? 10 : 3.5;
  if (car.tgtD === undefined || car.tgtD === null) car.tgtD = car.d;
  car.tgtD += (targetD - car.tgtD) * Math.min(1, dt * (car.pit ? 6 : 2.0));
  const err = car.tgtD - car.d;
  const want = Math.max(-maxLat, Math.min(maxLat, err * 1.6)) * Math.min(1, 0.3 + car.v / 25);
  const lv = car.latV || 0; car.latV = lv + Math.max(-latAcc * dt, Math.min(latAcc * dt, want - lv));
  car.d += car.latV * dt;
  car.steerAI = Math.max(-1, Math.min(1, T.k[i] * 3.2 / 0.38 * 1.4 + car.latV * 0.06));
  const prevS = car.s;
  car.s = wrapS(T, car.s + car.v * dt * T.lratio[i] * (car.pit ? 1 : 1));
  let dsx = car.s - prevS; if (dsx < -T.L / 2) dsx += T.L; if (dsx > T.L / 2) dsx -= T.L; car.p += dsx;
  // vites/rpm
  const vTop = gearTop(T, car);
  while (car.gear < 8 && car.v > vTop * GEAR_K[car.gear] * 0.97) car.gear++;
  while (car.gear > 1 && car.v < vTop * GEAR_K[car.gear - 1] * 0.72) car.gear--;
  car.rpm = Math.max(4000, Math.min(MAX_RPM, car.v / (vTop * GEAR_K[car.gear]) * MAX_RPM));
  // aşınma, yakıt
  car.tyre.wear += car.v * dt * 2.0e-5 * TYRES[car.tyre.c].wear * R.wearMul * (car.tyre.c === 'I' || car.tyre.c === 'W' ? 1 + Math.max(0, 0.4 - R.wet) * 4 : 1);
  car.fuel = Math.max(0, car.fuel - car.v * dt * R.fuelPerM * 0.8);
  placeAI(car, T);
}

function placeAI(car, T) {
  sampleAt(T, car.s, _tmp);
  car.x = _tmp.x + _tmp.rx * car.d; car.z = _tmp.z + _tmp.rz * car.d; car.y = _tmp.y;
  // yön: pist teğeti + yanal hızın oluşturduğu açı
  const ht = Math.atan2(_tmp.tx, _tmp.tz) - Math.atan2(car.latV || 0, Math.max(car.v, 2));
  let dh = ht - car.h; while (dh > Math.PI) dh -= 2 * Math.PI; while (dh < -Math.PI) dh += 2 * Math.PI;
  car.h += dh * 0.35;
  const f = Math.sin(car.h), g = Math.cos(car.h); car.vx = f * car.v; car.vz = g * car.v;
}

// Görsel güncelleme
function updateCarVisual(car, dt, T, R, camMode) {
  const m = car.mesh, u = m.userData;
  m.position.set(car.x, car.y, car.z);
  const slope = Math.atan((arrAt(T, T.py, car.s + 1.6) - arrAt(T, T.py, car.s - 1.6)) / 3.2);
  // pist yönüne göre eğim işareti
  let dh = car.h - Math.atan2(arrAt(T, T.tx, car.s), arrAt(T, T.tz, car.s)); while (dh > Math.PI) dh -= 2 * Math.PI; while (dh < -Math.PI) dh += 2 * Math.PI;
  const dir = Math.abs(dh) < Math.PI / 2 ? 1 : -1;
  m.rotation.set(0, 0, 0); m.rotation.order = 'YXZ'; m.rotation.y = car.h; m.rotation.x = -slope * dir;
  const rough = (car.surface === 2 || car.surface === 3) ? Math.min(1, Math.abs(car.v) / 20) * (car.surface === 3 ? 0.03 : 0.018) : 0;
  const kb = (car.kerb ? Math.sin(performance.now() * 0.06) * 0.012 : 0) + (rough ? (Math.random() - 0.5) * rough : 0);
  u.body.position.y = kb;
  u.body.rotation.z = Math.max(-0.035, Math.min(0.035, -(car.lat || 0) * 0.0009));
  u.body.rotation.x = Math.max(-0.02, Math.min(0.02, (car.brake > 0.3 ? 0.012 : 0) - (car.throttle > 0.8 && car.v < 40 ? 0.008 : 0)));
  if (car.wheelOff >= 0) { const wb = u.wheels[car.wheelOff].base; u.body.rotation.z = (wb.x > 0 ? -1 : 1) * 0.1; u.body.rotation.x = wb.z > 0 ? 0.07 : -0.07; u.body.position.y = -0.1; }
  car.vis.spin += (car.v / 0.335) * dt;
  const steerVis = car.isPlayer && !car.auto ? car.steerVis || 0 : (car.steerAI || 0);
  for (const w of u.wheels) {
    if (w.off) continue;
    w.spin.rotation.x = car.vis.spin * (car.lock > 0.5 && w.front ? 0 : 1);
    if (w.front) w.piv.rotation.y = -steerVis * 0.38; // sağa dönüş = -x yönü
  }
  u.wheel.rotation.z = steerVis * 1.25;
  // DRS flap'i
  const flapT = car.drsOpen ? 0.06 : 0.55; u.rwFlap.rotation.x += (flapT - u.rwFlap.rotation.x) * Math.min(1, dt * 14);
  const ff = car.drsOpen ? 0.05 : 0.4; for (const f of u.fwFlaps) f.rotation.x += (ff - f.rotation.x) * Math.min(1, dt * 14);
  if (car.isPlayer && camMode === 0) { updateArms(u); wheelDisplay(car); }
  const hideHelmet = car.isPlayer && camMode === 0;
  u.helm.visible = u.visor.visible = !hideHelmet;
  u.rain.material = R.wet > 0.25 && (Math.floor(performance.now() / 180) % 2) ? sharedMats().rainOn : sharedMats().rainOff;
  setCarTyre(m, car.visTyre || car.tyre.c);
  const D = car.dm;
  u.epL.visible = D.fwl < 0.45; u.epR.visible = D.fwr < 0.45;
  u.rwMain.visible = u.rwFlap.visible = D.rw < 0.6;
  m.position.y += car.liftY || 0;
  u.wheels.forEach((w, k) => {
    if (w.off) return;
    if (!car.pitAnim) w.piv.position.copy(w.base);
    const flat = D.punct === k;
    w.tyre.scale.set(1, flat ? 0.84 : 1, flat ? 0.84 : 1);
    if (flat) w.piv.position.y = w.base.y - 0.05;
    const side = w.base.x > 0 ? 1 : -1;
    w.spin.rotation.z = D.susp > 0.3 && side === (car.suspSide || 1) ? 0.12 * D.susp * side : 0;
  });
  // kokpit dışından bakarken kolları gizle, direksiyonu kokpite indir
  const inCock = car.isPlayer && camMode === 0;
  for (const a of u.arms) a.visible = inCock;
  if (u.halo) { u.halo.visible = !inCock; u.haloThin.visible = inCock; }
  u.wheel.position.y = inCock ? 0.76 : 0.55;
}
