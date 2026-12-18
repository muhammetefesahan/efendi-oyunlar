'use strict';
// ---------------------------------------------------------------------------
// Oyun çekirdeği: render, oturum (sıralama / yarış / zamana karşı), simülasyon,
// kamera, HUD, ses, giriş.
// ---------------------------------------------------------------------------

const $ = s => document.querySelector(s);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
function fmtLap(t) { if (!isFinite(t) || t <= 0) return '-:--.---'; const m = Math.floor(t / 60); const s = t - m * 60; return m + ':' + (s < 10 ? '0' : '') + s.toFixed(3); }
function fmtGap(t) { return (t >= 0 ? '+' : '-') + Math.abs(t).toFixed(3); }

const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } },
  del(k) { try { localStorage.removeItem(k); } catch (e) { } },
};
const DEFAULT_SETTINGS = {
  difficulty: 1, racingLine: 2, brakeAssist: true, abs: true, tc: 2, autoGear: true, steerAssist: true, damage: 1, flashback: true,
  cam: 2, quality: 1, drs: true, mixDefault: 2, volume: 0.7, mirror: true, name: 'Oyuncu', team: 9, seat: 0, len: 'l3', weather: 'dry', grid: 'quali', track: 'istanbul', units: 'kmh',
};
let S = Object.assign({}, DEFAULT_SETTINGS, store.get('gp2026_settings', {}));
function saveSettings() { store.set('gp2026_settings', S); }

// ---------------------------------------------------------------------------
// Renderer
// ---------------------------------------------------------------------------
const canvas = $('#gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.08;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
function Q() {
  const dpr = window.devicePixelRatio || 1;
  return [{ pr: Math.min(dpr, 1) * 0.75, shadows: false, detail: 0.45, sh: 1024 }, { pr: Math.min(dpr, 1.25), shadows: true, detail: 0.75, sh: 2048 }, { pr: Math.min(dpr, 2), shadows: true, detail: 1, sh: 4096 }][S.quality];
}
let VW = 1, VH = 1;
function resize() {
  VW = window.innerWidth; VH = window.innerHeight; renderer.setPixelRatio(Q().pr); renderer.setSize(VW, VH, false);
  document.documentElement.style.setProperty('--s', clamp(Math.min(VW / 1400, VH / 820), 0.55, 1.25).toFixed(3));
  SR.cam.aspect = VW / VH; SR.cam.updateProjectionMatrix(); updateShowroomOffset();
  if (W.cam) { W.cam.aspect = VW / VH; W.cam.updateProjectionMatrix(); }
  if (W.scene) setupComposer();
}

// ---------------------------------------------------------------------------
// Showroom (menü arka planı)
// ---------------------------------------------------------------------------
const SR = { scene: new THREE.Scene(), cam: new THREE.PerspectiveCamera(30, 1, 0.1, 300), car: null, key: '', t: 0, offset: true };
function buildShowroom() {
  const sc = SR.scene; sc.background = new THREE.Color(0x07090c); sc.fog = new THREE.Fog(0x07090c, 18, 60);
  const floorTex = canvasTex(512, 512, (g, w, h) => {
    const gr = g.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w / 2);
    gr.addColorStop(0, '#2a3340'); gr.addColorStop(0.45, '#151a21'); gr.addColorStop(1, '#07090c'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(92,200,255,0.25)'; g.lineWidth = 2; g.beginPath(); g.arc(w / 2, h / 2, w * 0.33, 0, 7); g.stroke();
  }, { repeat: false });
  const floor = new THREE.Mesh(new THREE.CircleGeometry(30, 64), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.55, metalness: 0.1, color: 0x9aa4b0 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; sc.add(floor);
  for (let i = 0; i < 9; i++) {
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 14), new THREE.MeshBasicMaterial({ color: 0x9ad8ff, fog: true }));
    const a = i / 9 * Math.PI * 2; strip.position.set(Math.cos(a) * 16, 7, Math.sin(a) * 16); strip.lookAt(0, 7, 0); sc.add(strip);
  }
  sc.add(new THREE.HemisphereLight(0x9fb8d0, 0x101418, 0.55));
  const key = new THREE.SpotLight(0xffffff, 1.6, 40, 0.6, 0.6, 1.2); key.position.set(4, 9, 6); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); sc.add(key);
  const rim = new THREE.DirectionalLight(0x5cc8ff, 1.2); rim.position.set(-6, 3, -8); sc.add(rim);
  const fill = new THREE.DirectionalLight(0xffe6c8, 0.5); fill.position.set(-5, 4, 6); sc.add(fill);
  sc.environment = envFromGradient([[0, '#0b0e12'], [0.45, '#1c2733'], [0.55, '#0d1014'], [1, '#050607']], 'rgba(170,220,255,0.9)').texture;
}
function showroomCar(teamIdx, seat) {
  const key = teamIdx + '-' + seat; if (SR.key === key) return; SR.key = key;
  if (SR.car) SR.scene.remove(SR.car);
  SR.car = buildCarMesh(TEAMS[teamIdx], TEAMS[teamIdx].drivers[seat]);
  SR.car.traverse(o => { if (o.isMesh) o.castShadow = true; });
  SR.scene.add(SR.car);
}
function updateShowroomOffset() {
  if (SR.offset && VW > 760) SR.cam.setViewOffset(VW, VH, -VW * 0.2, 0, VW, VH); else SR.cam.clearViewOffset();
}
function renderShowroom(dt) {
  SR.t += dt; const a = SR.t * 0.18 + 0.6;
  SR.cam.position.set(Math.sin(a) * 9.5, 2.1 + Math.sin(SR.t * 0.3) * 0.25, Math.cos(a) * 9.5); SR.cam.lookAt(0, 0.45, 0);
  if (SR.car) for (const w of SR.car.userData.wheels) w.spin.rotation.x += dt * 0.6;
  renderer.setScissorTest(false); renderer.setViewport(0, 0, VW, VH);
  renderer.render(SR.scene, SR.cam);
}

// ---------------------------------------------------------------------------
// Yarış dünyası
// ---------------------------------------------------------------------------
const W = { scene: null, cam: null, mirrorCam: null, T: null, O: null, trackId: null };
const TRACK_CACHE = {};
const SKY_VS = `varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = p.xyww; }`;
const SKY_FS = `uniform vec3 uTop, uHor, uGround, uSun; uniform float uSunI; varying vec3 vDir;
void main(){ vec3 d = normalize(vDir); float h = d.y; vec3 c = mix(uHor, uTop, pow(max(h,0.0), 0.5)); c = mix(c, uGround, smoothstep(0.0, -0.2, h));
 float sd = max(dot(d, normalize(uSun)), 0.0); c += vec3(1.0,0.86,0.62) * (pow(sd, 600.0) * 2.0 + pow(sd, 10.0) * 0.16) * uSunI; gl_FragColor = vec4(c, 1.0); }`;

function getTrack(id) {
  if (!TRACK_CACHE[id]) TRACK_CACHE[id] = buildTrackData(TRACKS.find(t => t.id === id));
  return TRACK_CACHE[id];
}

function disposeScene(sc) {
  sc.traverse(o => { if (o.geometry && !o.userData.keepGeo) o.geometry.dispose(); });
}

function buildWorld(trackId) {
  if (W.trackId === trackId && W.quality === S.quality) return;
  if (W.scene) disposeScene(W.scene);
  const T = getTrack(trackId); const q = Q();
  const sc = new THREE.Scene(); W.scene = sc; W.T = T; W.trackId = trackId; W.quality = S.quality;
  W.O = buildTrackScene(T, q); sc.add(W.O.group);
  W.cam = new THREE.PerspectiveCamera(66, VW / VH, 0.08, 6000);
  W.mirrorCam = new THREE.PerspectiveCamera(32, 3.6, 0.5, 900);
  // gökyüzü
  W.skyU = { uTop: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uGround: { value: new THREE.Color() }, uSun: { value: new THREE.Vector3() }, uSunI: { value: 1 } };
  W.sky = new THREE.Mesh(new THREE.SphereGeometry(3000, 24, 16), new THREE.ShaderMaterial({ uniforms: W.skyU, vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false, fog: false }));
  W.sky.renderOrder = -10; W.sky.frustumCulled = false; sc.add(W.sky);
  const ct = TEX.clouds.clone(); ct.needsUpdate = true; ct.repeat.set(5, 5);
  W.clouds = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), new THREE.MeshBasicMaterial({ map: ct, transparent: true, opacity: 0.8, depthWrite: false, fog: false }));
  W.clouds.rotation.x = Math.PI / 2; W.clouds.position.y = 650; W.clouds.renderOrder = -9; sc.add(W.clouds);
  // ışıklar
  const sd = T.def.sun; W.sunDir = new THREE.Vector3(sd[0], sd[1], sd[2]).normalize();
  W.hemi = new THREE.HemisphereLight(0xcfe3ff, 0x4a5a3a, 0.62); sc.add(W.hemi);
  W.sun = new THREE.DirectionalLight(0xfff0d6, 2.7); W.sun.castShadow = q.shadows;
  W.sun.shadow.mapSize.set(q.sh, q.sh); const c = W.sun.shadow.camera; c.left = -70; c.right = 70; c.top = 70; c.bottom = -70; c.near = 10; c.far = 600;
  W.sun.shadow.bias = -0.0004; W.sun.shadow.normalBias = 0.03; sc.add(W.sun); sc.add(W.sun.target);
  sc.fog = new THREE.Fog(0xbfd2e4, 400, 3200);
  // yağmur
  const RN = 1400; const rp = new Float32Array(RN * 6);
  for (let i = 0; i < RN; i++) { const x = rnd(-40, 40), y = rnd(-5, 30), z = rnd(-40, 40); rp.set([x, y, z, x, y - 0.8, z], i * 6); }
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(rp, 3));
  W.rain = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: 0xb8c8d8, transparent: true, opacity: 0.35, fog: false })); W.rain.frustumCulled = false; W.rain.visible = false; sc.add(W.rain);
  // parçacıklar
  W.PS = makeParticles(900); sc.add(W.PS.points);
  // kopan parça havuzu
  W.debris = []; W.debIdx = 0;
  const dg = new THREE.BoxGeometry(0.28, 0.025, 0.16);
  for (let k = 0; k < 60; k++) { const m = new THREE.Mesh(dg, sharedMats().carbon); m.visible = false; m.castShadow = true; sc.add(m); W.debris.push({ m, v: new THREE.Vector3(), w: new THREE.Vector3(), life: 0 }); }
  // hayalet malzemesi
  W.ghostMat = new THREE.MeshBasicMaterial({ color: 0x5cc8ff, transparent: true, opacity: 0.28, depthWrite: false });
  // minimap konturu
  W.map = trackOutline(T, 400, 400, 26);
  W.mapPath = new Path2D(); for (let i = 0; i <= T.N; i += 2) { const [x, y] = W.map.map(T.px[i % T.N], T.pz[i % T.N]); if (i === 0) W.mapPath.moveTo(x, y); else W.mapPath.lineTo(x, y); }
  W.mapPath.closePath();
  setupComposer();
}

function makeParticles(n) {
  const g = new THREE.BufferGeometry();
  const pos = new Float32Array(n * 3), size = new Float32Array(n), alpha = new Float32Array(n), col = new Float32Array(n * 3);
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('size', new THREE.BufferAttribute(size, 1));
  g.setAttribute('alpha', new THREE.BufferAttribute(alpha, 1)); g.setAttribute('pcol', new THREE.BufferAttribute(col, 3));
  const mat = new THREE.ShaderMaterial({
    uniforms: { map: { value: TEX.puff }, uScale: { value: 400 } },
    vertexShader: `attribute float size; attribute float alpha; attribute vec3 pcol; varying float vA; varying vec3 vC; uniform float uScale;
      void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = min(512.0, size * uScale / max(0.5, -mv.z)); gl_Position = projectionMatrix * mv; vA = alpha; vC = pcol; }`,
    fragmentShader: `uniform sampler2D map; varying float vA; varying vec3 vC; void main(){ float a = texture2D(map, gl_PointCoord).a * vA; if (a < 0.01) discard; gl_FragColor = vec4(vC, a); }`,
    transparent: true, depthWrite: false,
  });
  const points = new THREE.Points(g, mat); points.frustumCulled = false; points.renderOrder = 5;
  return { points, n, pos, size, alpha, col, vel: new Float32Array(n * 3), life: new Float32Array(n), max: new Float32Array(n), s0: new Float32Array(n), s1: new Float32Array(n), a0: new Float32Array(n), next: 0 };
}
function emit(PS, x, y, z, vx, vy, vz, life, s0, s1, a0, r, g, b) {
  const i = PS.next; PS.next = (PS.next + 1) % PS.n;
  PS.pos[i * 3] = x; PS.pos[i * 3 + 1] = y; PS.pos[i * 3 + 2] = z; PS.vel[i * 3] = vx; PS.vel[i * 3 + 1] = vy; PS.vel[i * 3 + 2] = vz;
  PS.life[i] = life; PS.max[i] = life; PS.s0[i] = s0; PS.s1[i] = s1; PS.a0[i] = a0; PS.col[i * 3] = r; PS.col[i * 3 + 1] = g; PS.col[i * 3 + 2] = b;
}
function updateParticles(PS, dt) {
  for (let i = 0; i < PS.n; i++) {
    if (PS.life[i] <= 0) { PS.alpha[i] = 0; continue; }
    PS.life[i] -= dt; const t = 1 - PS.life[i] / PS.max[i];
    PS.pos[i * 3] += PS.vel[i * 3] * dt; PS.pos[i * 3 + 1] += PS.vel[i * 3 + 1] * dt; PS.pos[i * 3 + 2] += PS.vel[i * 3 + 2] * dt;
    PS.vel[i * 3] *= 1 - dt * 1.5; PS.vel[i * 3 + 2] *= 1 - dt * 1.5; PS.vel[i * 3 + 1] *= 1 - dt * 0.8;
    PS.size[i] = lerp(PS.s0[i], PS.s1[i], t); PS.alpha[i] = PS.a0[i] * (1 - t) * Math.min(1, t * 8);
  }
  const g = PS.points.geometry; g.attributes.position.needsUpdate = true; g.attributes.size.needsUpdate = true; g.attributes.alpha.needsUpdate = true; g.attributes.pcol.needsUpdate = true;
}

// ---------------------------------------------------------------------------
// Oturum
// ---------------------------------------------------------------------------
let R = null; // aktif oturum
const APP = { state: 'menu', paused: false };

function makeAssists() {
  return { autoGear: S.autoGear, abs: S.abs, tc: S.tc, brakeAssist: S.brakeAssist, steerAssist: S.steerAssist };
}

function aiPace(team, drv, diff) {
  const sk = 0.986 + 0.014 * clamp((drv.sk - 79) / 17, 0, 1);
  return DIFFICULTY[diff].pace * Math.pow(team.perf, 0.85) * sk;
}

function startSession(cfg) {
  APP.state = 'loading';
  UI.loading(cfg);
  setTimeout(() => {
    buildWorld(cfg.trackId);
    setupSession(cfg);
    UI.hide(); APP.state = 'race'; APP.paused = false; $('#hud').hidden = false;
    $('#touch').hidden = !IS_TOUCH;
    AUDIO.init();
  }, 60);
}

function setupSession(cfg) {
  const T = W.T, def = T.def;
  // önceki araçları temizle
  if (R) for (const c of R.cars) W.scene.remove(c.mesh);
  if (R && R.ghostMesh) W.scene.remove(R.ghostMesh);
  const realLaps = def.laps;
  const lenDef = RACE_LENGTHS.find(r => r.id === cfg.len) || RACE_LENGTHS[0];
  const laps = cfg.mode === 'race' ? (lenDef.laps || Math.max(2, Math.round(realLaps * lenDef.frac))) : 999;
  const diff = cfg.diff ?? S.difficulty;
  R = {
    cfg, T, diff, mode: cfg.mode, phase: 'grid', onPitDone: R_onPitDone, onShift: d => AUDIO.shift(d), t: 0, real: 0, phaseT: 0, laps, raceDist: laps * T.L,
    assists: makeAssists(), wet: 0, rainI: 0, weatherPlan: [], cars: [], order: [], fastest: { t: Infinity, car: null },
    bestSec: [Infinity, Infinity, Infinity], finishCount: 0, leaderDone: false, flashLeft: S.flashback ? DIFFICULTY[diff].flash : 0,
    snaps: [], snapT: 0, fb: null, msgs: [], hudT: 0, lightsOn: 0, lightsOutAt: 0,
    wearMul: 0.3 * clamp(realLaps / Math.max(1, laps), 1, 4), fuelPerM: 0.00052, loopLen: T.L / 50,
    camMode: S.cam, tvIdx: 0, lookBack: false, rec: [], recT: 0, ghost: null, endT: 0,
  };
  if (cfg.mode !== 'race') { R.wearMul = 0.3; }
  // hava durumu
  const wmode = cfg.weather || 'dry';
  if (wmode === 'wet') { R.wet = 0.8; R.rainI = 0.75; R.rainTarget = 0.75; }
  else if (wmode === 'dynamic') {
    const startWet = Math.random() < def.rain * 0.6;
    R.wet = startWet ? rnd(0.4, 0.8) : 0; R.rainI = startWet ? rnd(0.4, 0.8) : 0; R.rainTarget = R.rainI;
    const est = R.laps * T.refLap * 1.1;
    if (cfg.mode === 'race') {
      if (startWet) R.weatherPlan.push({ t: rnd(0.25, 0.55) * est, target: 0 });
      else { const a = rnd(0.15, 0.45) * est; R.weatherPlan.push({ t: a, target: rnd(0.5, 1) }); R.weatherPlan.push({ t: a + rnd(0.25, 0.5) * est, target: 0 }); }
    }
  } else { R.wet = 0; R.rainI = 0; R.rainTarget = 0; }
  R.weatherMul = cfg.mode === 'race' ? clamp(realLaps / laps, 1, 8) : 1;
  // araçlar
  const playerTeam = cfg.teamIdx, playerSeat = cfg.seat;
  const all = [];
  TEAMS.forEach((team, ti) => team.drivers.forEach((d, si) => {
    const isP = ti === playerTeam && si === playerSeat;
    if (cfg.mode !== 'race' && !isP) return;
    const c = getCar(ti, si, isP, cfg.name);
    c.pace = isP ? 1 : aiPace(team, d, diff) * (1 + (Math.random() - 0.5) * 0.006);
    c.lineFollow = 0.9 + Math.random() * 0.1;
    all.push(c);
  }));
  R.cars = all; R.player = all.find(c => c.isPlayer);
  // grid sırası
  let order;
  if (cfg.mode === 'race') {
    if (cfg.gridOrder) order = cfg.gridOrder.map(k => all.find(c => c.teamIdx + '-' + c.seat === k)).filter(Boolean);
    else if (cfg.grid === 'random') order = all.slice().sort(() => Math.random() - 0.5);
    else if (cfg.grid === 'back') order = all.filter(c => !c.isPlayer).sort((a, b) => b.pace - a.pace).concat([R.player]);
    else order = all.slice().sort((a, b) => (b.isPlayer ? b.team.perf * 0.985 : b.pace) * (1 + rnd(-0.004, 0.004)) - (a.isPlayer ? a.team.perf * 0.985 : a.pace) * (1 + rnd(-0.004, 0.004)));
    for (const c of all) if (!order.includes(c)) order.push(c);
  } else order = all;
  const startTyreWet = R.wet > 0.62 ? 'W' : R.wet > 0.22 ? 'I' : null;
  order.forEach((c, k) => {
    resetCar(c);
    if (cfg.mode === 'race') {
      c.p = -(12 + k * 8); c.s = wrapS(T, c.p); c.d = (k % 2 === 0 ? T.gridSide : -T.gridSide) * 2.4;
      c.grid = k + 1;
      c.tyre.c = startTyreWet || (c.isPlayer ? (cfg.startTyre || 'S') : (k < 10 ? (Math.random() < 0.6 ? 'S' : 'M') : ['S', 'M', 'H'][(Math.random() * 3) | 0]));
      c.react = c.isPlayer ? 0 : rnd(0.12, 0.45) + (1 - c.drv.sk / 100) * 0.6;
      c.fuel = R.raceDist * R.fuelPerM * 0.92 + 2.5;
      if (!c.isPlayer && laps >= 5 && !startTyreWet) c.plannedLap = Math.round(laps * rnd(0.32, 0.62));
    } else {
      const back = cfg.mode === 'tt' ? 600 : 900;
      c.p = -back; c.s = wrapS(T, c.p); c.d = T.line[Math.floor(c.s / T.ds) % T.N]; c.v = 58;
      c.tyre.c = startTyreWet || 'S'; c.fuel = cfg.mode === 'tt' ? 20 : 12; c.react = 0;
    }
    c.usedCompounds.add(c.tyre.c);
    const sm = sampleAt(T, c.s, {}); c.x = sm.x + sm.rx * c.d; c.z = sm.z + sm.rz * c.d; c.y = sm.y; c.h = Math.atan2(sm.tx, sm.tz); c.i = sm.i;
    c.vx = Math.sin(c.h) * c.v; c.vz = Math.cos(c.h) * c.v;
    c.aero = c.isPlayer ? wingAero(cfg.wing ?? def.wing) : T.aero;
    W.scene.add(c.mesh);
  });
  R.order = order.slice();
  if (cfg.mode !== 'race') { R.phase = 'race'; R.flying = true; }
  // sıralamada yapay zekâ tur zamanları
  if (cfg.mode === 'quali') {
    const wetF = Math.sqrt(tyreGrip({ tyre: { c: startTyreWet || 'S', wear: 0 } }, R.wet) / TYRES.S.mu);
    R.aiQuali = [];
    TEAMS.forEach((team, ti) => team.drivers.forEach((d, si) => {
      if (ti === playerTeam && si === playerSeat) return;
      const pace = aiPace(team, d, diff);
      R.aiQuali.push({ key: ti + '-' + si, teamIdx: ti, seat: si, team, drv: d, time: T.refLap / (pace * wetF) * (1 + rnd(-0.003, 0.006)) });
    }));
    R.attempts = 0;
  }
  if (cfg.mode === 'tt') {
    const g = store.get('gp2026_tt_' + T.id, null);
    if (g && g.frames) { R.ghost = g; }
    R.ghostMesh = buildGhost(R.player.team, R.player.drv); W.scene.add(R.ghostMesh); R.ghostMesh.visible = false;
  }
  R.player.pitTyre = null;
  R.camH = R.player.h; W.camPos = null;
  applyWeatherVisuals(true);
  updateEnvMap();
  if (W.O.line) W.O.line.visible = S.racingLine > 0;
  for (const m of W.O.lights) m.color.setHex(0x220000);
  $('#h-lights').hidden = cfg.mode !== 'race';
  R.phaseT = 0; R.snaps = [];
  UI.hudSetup();
}

const CAR_CACHE = {};
function getCar(ti, si, isP, name) {
  const key = ti + '-' + si + (isP ? '-p-' + name : '');
  if (!CAR_CACHE[key]) CAR_CACHE[key] = createCar(ti, si, isP, name);
  return CAR_CACHE[key];
}
function resetCar(c) {
  Object.assign(c, {
    p: 0, s: 0, d: 0, v: 0, i: 0, h: 0, vx: 0, vz: 0, r: 0, lat: 0, steer: 0, steerVis: 0, throttle: 0, brake: 0, gear: 1, rpm: 4000, shiftT: 0,
    lapStart: 0, lapTimes: [], lapValid: [], best: Infinity, lastSecT: 0, secIdx: 0, curSec: [null, null, null], bestSecs: [Infinity, Infinity, Infinity], lastSecs: [null, null, null],
    tyre: { c: 'S', wear: 0, laps: 0 }, usedCompounds: new Set(), fuel: 0, mix: 2, dmg: 0, pit: null, pitStops: 0, pitReq: false, plannedLap: -1,
    finished: false, finishTime: 0, finishPos: 0, retired: false, invalid: false, warnings: 0, penalty: 0, cutT: 0,
    aiOffset: 0, blockV: undefined, secMark: -1, soc: 0.6, ovOn: false, ers: 0, wrecked: false, wheelOff: -1, dm: { fwl: 0, fwr: 0, rw: 0, susp: 0, punct: -1 }, suspSide: 1, tgtD: null, latV: 0, passT: 0, passSide: 0, steerAI: 0, hitCool: 0, liftY: 0, visTyre: null, pitAnim: null, ax: 0, drsZone: -1, drsAvail: false, drsOpen: false, slipStream: 0, slipDirty: 0, auto: false, loopT: [], lastDD: 0, grid: 0, lapsDone: 0, offT: 0, wetBias: rnd(-0.08, 0.08),
  });
  c.vis.spin = 0;
}

function buildGhost(team, drv) {
  const m = buildCarMesh(team, drv); m.traverse(o => { if (o.isMesh) { o.material = W.ghostMat; o.castShadow = false; } });
  return m;
}

// ---------------------------------------------------------------------------
// Giriş
// ---------------------------------------------------------------------------
const KEYS = {}; const IS_TOUCH = matchMedia('(pointer: coarse)').matches;
const INP = { steer: 0, throttle: 0, brake: 0, shiftUp: false, shiftDown: false, touch: { l: 0, r: 0, g: 0, b: 0 }, padPrev: [] };
addEventListener('keydown', e => {
  if (e.target && e.target.tagName === 'INPUT') return;
  KEYS[e.code] = true;
  if (APP.state === 'race' && !e.repeat) raceKey(e.code, e);
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(e.code) && APP.state === 'race' && !APP.paused) e.preventDefault();
});
addEventListener('keyup', e => { KEYS[e.code] = false; if (e.code === 'KeyB' && R) R.lookBack = false; });
addEventListener('blur', () => { for (const k in KEYS) KEYS[k] = false; });

function raceKey(code, e) {
  if (R && R.redFlag) { if (code === 'Enter' || code === 'Space' || code === 'NumpadEnter') nextNewsLine(); return; }
  if (code === 'Escape') { togglePause(); return; }
  if (APP.paused) return;
  const pl = R && R.player; if (!pl) return;
  if (code === 'KeyE' || code === 'ShiftRight') INP.shiftUp = true;
  if (code === 'KeyQ' || code === 'ControlRight') INP.shiftDown = true;
  if (code === 'KeyC') cycleCam();
  if (code === 'KeyB') R.lookBack = true;
  if (code === 'KeyR') doFlashback();
  if (code === 'KeyF' || code === 'ShiftLeft') activateDRS();
  if (code === 'KeyM') { pl.mix = pl.mix % 3 + 1; showMsg('ERS modu: ' + ['Şarj', 'Dengeli', 'Atak'][pl.mix - 1], ['Batarya dolar, güç azalır', 'Dengeli kullanım', 'Tam elektrik gücü, batarya hızla biter'][pl.mix - 1], 1.4); }
  if (code === 'KeyP' && R.mode === 'race') togglePitReq();
  if (code === 'KeyH') { const h = $('#h-tower'); h.hidden = !h.hidden; }
  if (pl.pitReq && /^Digit[1-5]$/.test(code)) { pl.pitTyre = ['S', 'M', 'H', 'I', 'W'][+code.slice(5) - 1]; UI.pitPanel(); }
}
function cycleCam() { R.camMode = (R.camMode + 1) % 4; S.cam = R.camMode; saveSettings(); W.camPos = null; }
function togglePitReq() {
  const pl = R.player; if (pl.pit || pl.finished) return;
  pl.pitReq = !pl.pitReq;
  if (pl.pitReq && !pl.pitTyre) pl.pitTyre = suggestTyre(pl);
  UI.pitPanel(); showMsg(pl.pitReq ? 'Pit isteği alındı' : 'Pit isteği iptal', pl.pitReq ? 'Bu turun sonunda pite giriyorsun' : '', 1.6);
}
function suggestTyre(c) {
  const w = R.wet; if (w > 0.62) return 'W'; if (w > 0.22) return 'I';
  return otherDry(c);
}
function togglePause() {
  if (APP.state !== 'race') return;
  APP.paused = !APP.paused;
  if (APP.paused) { AUDIO.silence(); UI.pause(); try { window.speechSynthesis && speechSynthesis.pause(); } catch (e) { } } else { UI.hide(); try { window.speechSynthesis && speechSynthesis.resume(); } catch (e) { } }
}

function setupTouch() {
  const map = { 't-left': 'l', 't-right': 'r', 't-gas': 'g', 't-brake': 'b' };
  for (const id in map) {
    const el = document.getElementById(id);
    const on = e => { e.preventDefault(); INP.touch[map[id]] = 1; el.classList.add('on'); AUDIO.init(); };
    const off = e => { e.preventDefault(); INP.touch[map[id]] = 0; el.classList.remove('on'); };
    el.addEventListener('pointerdown', on); el.addEventListener('pointerup', off); el.addEventListener('pointercancel', off); el.addEventListener('pointerleave', off);
  }
  $('#t-pause').addEventListener('click', togglePause);
  $('#t-cam').addEventListener('click', () => R && cycleCam());
}

function readInput(dt) {
  const k = KEYS, T = INP.touch;
  let left = k.ArrowLeft || k.KeyA || T.l, right = k.ArrowRight || k.KeyD || T.r;
  let thr = k.ArrowUp || k.KeyW || T.g ? 1 : 0, brk = k.ArrowDown || k.KeyS || k.Space || T.b ? 1 : 0;
  const target = (right ? 1 : 0) - (left ? 1 : 0);
  const sp = R && R.player ? Math.abs(R.player.v) : 0;
  const rate = target !== 0 ? (Math.sign(target) !== Math.sign(INP.kbSteer || 0) && INP.kbSteer ? 9 : 3.6 + 2.5 / (1 + sp / 25)) : 7;
  INP.kbSteer = (INP.kbSteer || 0) + clamp(target - (INP.kbSteer || 0), -rate * dt, rate * dt);
  let steer = INP.kbSteer;
  INP.kbThr = lerp(INP.kbThr || 0, thr, Math.min(1, dt * 9)); INP.kbBrk = lerp(INP.kbBrk || 0, brk, Math.min(1, dt * 14));
  let throttle = INP.kbThr, brake = INP.kbBrk;
  // gamepad
  const pads = navigator.getGamepads ? navigator.getGamepads() : []; const gp = pads && [...pads].find(p => p && p.connected);
  if (gp) {
    const ax = gp.axes[0] || 0; const dz = 0.07;
    if (Math.abs(ax) > dz) steer = Math.sign(ax) * Math.pow((Math.abs(ax) - dz) / (1 - dz), 1.5);
    const rt = gp.buttons[7] ? gp.buttons[7].value : 0, lt = gp.buttons[6] ? gp.buttons[6].value : 0;
    if (rt > 0.02) throttle = Math.max(throttle, rt); if (lt > 0.02) brake = Math.max(brake, lt);
    const pressed = i => gp.buttons[i] && gp.buttons[i].pressed && !INP.padPrev[i];
    if (APP.state === 'race') {
      if (pressed(9)) togglePause();
      if (!APP.paused) {
        if (pressed(5)) INP.shiftUp = true; if (pressed(0)) activateDRS(); if (pressed(4) || pressed(2) && false) INP.shiftDown = true;
        if (pressed(3)) cycleCam(); if (pressed(2)) doFlashback(); if (pressed(8)) togglePitReq();
        R.lookBack = !!(gp.buttons[1] && gp.buttons[1].pressed);
      }
    } else UI.padNav(gp, INP.padPrev);
    INP.padPrev = gp.buttons.map(b => b.pressed);
  }
  const out = { steer: clamp(steer, -1, 1), throttle: clamp(throttle, 0, 1), brake: clamp(brake, 0, 1), shiftUp: INP.shiftUp, shiftDown: INP.shiftDown };
  INP.shiftUp = INP.shiftDown = false;
  return out;
}

// ---------------------------------------------------------------------------
// Simülasyon
// ---------------------------------------------------------------------------
const SIM_DT = 1 / 120;
let simAcc = 0;

function simulate(dt, inp) {
  simAcc += dt; let n = 0;
  while (simAcc >= SIM_DT && n < 8) { step(SIM_DT, inp); simAcc -= SIM_DT; n++; inp.shiftUp = inp.shiftDown = false; }
  if (n === 8) simAcc = 0;
}

function step(h, inp) {
  const T = W.T; R.real += h; R.phaseT += h;
  if (R.phase === 'grid') {
    holdGrid(inp);
    if (R.phaseT > 2.2) { R.phase = 'lights'; R.phaseT = 0; R.lightsOn = 0; }
    return;
  }
  if (R.phase === 'lights') {
    holdGrid(inp);
    const on = Math.min(5, Math.floor(R.phaseT / 0.9) + 1);
    if (on !== R.lightsOn && R.phaseT < 4.5) { R.lightsOn = on; AUDIO.beep(660, 0.1, 0.18); UI.lights(on); for (let k = 0; k < 5; k++) W.O.lights[k].color.setHex(k < on ? 0xff1a0a : 0x220000); if (!R.holdT) R.holdT = 4.5 + rnd(0.2, 1.8); }
    if (R.phaseT > R.holdT) {
      R.phase = 'race'; if (!R.restart) R.t = 0; R.lightsOn = 0; UI.lights(0); for (const m of W.O.lights) m.color.setHex(0x220000);
      AUDIO.beep(1320, 0.25, 0.2); showMsg('Işıklar söndü!', '', 1.2);
      for (const c of R.cars) { if (R.restart && c.p < Math.round(c.secMark / 3) * W.T.L) { c.lapStart = R.t; c.lastSecT = R.t; } else if (!R.restart) { c.lapStart = 0; c.lastSecT = 0; } }
      R.restart = false;
    }
    return;
  }
  if (R.redFlag) return;
  if (R.redPending !== undefined) { R.redPending -= h; if (R.redPending <= 0) { delete R.redPending; startRedFlag(); return; } }
  if (R.resetPending !== undefined) { R.resetPending -= h; if (R.resetPending <= 0) { delete R.resetPending; resetAfterCrash(); } }
  R.t += h;
  updateWeather(h);
  awareness(h);
  for (const c of R.cars) {
    const prevS = c.s, prevP = c.p;
    if (c.isPlayer && c.wrecked) {
      stepPlayer(c, T, { steer: 0, throttle: 0, brake: 1, shiftUp: false, shiftDown: false }, h, R);
      c.vx *= 1 - 1.4 * h; c.vz *= 1 - 1.4 * h; c.wreckT += h;
      if (Math.hypot(c.vx, c.vz) > 4 && Math.random() < 0.3) sparks(c, 2);
    } else if (c.isPlayer && !c.auto && !(c.finished && R.mode === 'race')) {
      const hit = stepPlayer(c, T, inp, h, R);
      if (hit > 3) onPlayerHit(hit);
      checkLimits(c, h);
      // pit girişine kendisi dalarsa
      const rel = T.pitRel(c.s);
      if (R.mode === 'race' && !c.pit && rel < T.pit.rampIn * 0.8 && rel > 10 && c.d * T.pit.side > T.halfW + 1.4) enterPit(c);
    } else {
      if (c.isPlayer && !c.auto) { c.auto = true; c.pace = 0.8; }
      if (c.isPlayer && c.auto && c.fromPhysics) { c.fromPhysics = false; }
      stepAI(c, T, h, R);
    }
    raceEvents(c, prevS, prevP);
    updateDRS(c);
  }
  collisions(h);
  if (R.mode === 'race') positions();
  // anlık kayıt (flashback)
  R.snapT += h;
  if (R.snapT >= 0.1) { R.snapT = 0; R.snaps.push(snapshot()); if (R.snaps.length > 100) R.snaps.shift(); }
  // hayalet kaydı
  if (R.mode === 'tt' && R.player.p >= 0) {
    R.recT += h; if (R.recT >= 0.05 - 1e-6) { R.recT -= 0.05; const c = R.player; R.rec.push([+(R.t - c.lapStart).toFixed(3), +c.x.toFixed(2), +c.y.toFixed(2), +c.z.toFixed(2), +c.h.toFixed(4)]); }
  }
}

function activateDRS() {
  if (R && R.redFlag) { nextNewsLine(); return; }
  const c = R && R.player; if (!c || c.auto) return;
  if (c.drsAvail && !c.ovOn && c.soc > 0.08) { c.ovOn = true; AUDIO.beep(1900, 0.08, 0.12, 'triangle'); showMsg('Override modu', 'Ekstra elektrik gücü', 1.2); }
}
function updateDRS(c) {
  if (!S.drs || !W.T.drs.length) { c.drsOpen = c.drsAvail = false; return; }
  const z = c.pit ? -1 : drsZoneAt(W.T, c.s);
  // 2026: düz bölgelerde aktif aero (X-modu) herkes için otomatik; Override = 1 sn kuralı
  if (z !== c.drsZone) {
    c.drsZone = z;
    if (z >= 0) {
      if (R.mode !== 'race') c.drsAvail = false;
      else {
        const k = R.order.indexOf(c); const ahead = k > 0 ? R.order[k - 1] : null; const g = ahead ? gapTo(c, ahead) : null;
        c.drsAvail = c.lapsDone >= 1 && g !== null && g < 1.0;
      }
      if (c.isPlayer && c.drsAvail && !c.auto) showMsg('Override hazır', 'F tuşu: ekstra elektrik gücü', 1.2);
    } else { c.drsAvail = false; c.ovOn = false; }
  }
  c.drsOpen = z >= 0 && c.brake < 0.15 && R.wet < 0.5 && !c.pit;
  if (c.ovOn && c.soc < 0.02) c.ovOn = false;
  if ((!c.isPlayer || c.auto) && c.drsAvail && z >= 0 && !c.ovOn) c.ovOn = true;
}

function holdGrid(inp) {
  for (const c of R.cars) {
    if (c.isPlayer) { c.throttle = inp.throttle; c.rpm = lerp(c.rpm, 4000 + 8000 * inp.throttle, 0.15); c.gear = 1; c.steerVis = inp.steer * 0.3; }
    else { c.rpm = lerp(c.rpm, 6500 + Math.sin(R.real * 3 + c.grid) * 1800, 0.1); c.throttle = 0.4; }
  }
}

function updateWeather(h) {
  if (R.weatherPlan.length && R.t >= R.weatherPlan[0].t) {
    const ev = R.weatherPlan.shift(); R.rainTarget = ev.target;
    showMsg(ev.target > 0 ? 'Yağmur başladı' : 'Yağmur diniyor', ev.target > 0 ? 'Pist ıslanıyor, ara lastikleri düşün' : 'Pist kurumaya başlayacak', 3);
  }
  const k = R.weatherMul;
  R.rainI += (R.rainTarget - R.rainI) * Math.min(1, h * 0.08 * k);
  if (R.rainI > 0.05) R.wet = Math.min(1, R.wet + R.rainI * h * 0.008 * k);
  else R.wet = Math.max(0, R.wet - h * 0.004 * k);
}

function checkLimits(c, h) {
  const T = W.T; const kerb = c.d > 0 ? T.kerbR[c.i] : T.kerbL[c.i];
  const out = Math.abs(c.d) > T.halfW + (kerb ? 1.35 : 0) + 1.0 && !c.auto;
  if (out) {
    c.offT += h;
    if (c.offT > 0.15 && !c.invalid && R.flying !== undefined) { c.invalid = true; if (R.mode !== 'race') showMsg('Pist dışı', 'Tur geçersiz', 1.8); }
    if (R.mode === 'race' && c.v > 25) {
      c.cutT += h;
      if (c.cutT > 1.2) { c.cutT = 0; c.warnings++; if (c.warnings > 3) { c.penalty += 5; showMsg('Pist limitleri', '+5 sn ceza', 2.5); } else showMsg('Pist limitleri uyarısı', c.warnings + '/3', 2); }
    }
  } else { c.offT = 0; c.cutT = Math.max(0, c.cutT - h * 0.3); }
}

function dmgMode() { return R.cfg.damage ?? S.damage; }
const WHEEL_NAMES = ['sol ön', 'sağ ön', 'sol arka', 'sağ arka'];
function applyDamage(c, part, amt, wheel) {
  const mode = dmgMode(); if (mode === 0 || c.finished) return;
  const k = mode === 2 ? 1 : 0.45; const D = c.dm;
  if (part === 'punct') {
    if (D.punct >= 0 || Math.random() > (mode === 2 ? 1 : 0.5)) return;
    D.punct = wheel; spawnDebris(c, 'tyre', 6);
    if (c.isPlayer) { showMsg('Lastik patladı!', WHEEL_NAMES[wheel] + ' lastik · pite gir (P)', 3); AUDIO.burst(900, 0.25, 0.5); }
    return;
  }
  const before = D[part]; D[part] = Math.min(1, D[part] + amt * k);
  if (part === 'susp') c.suspSide = wheel === 0 || wheel === 2 ? 1 : -1;
  c.dmg = Math.max(D.fwl, D.fwr);
  const lim = part === 'rw' ? 0.6 : 0.45;
  if (before < lim && D[part] >= lim) {
    spawnDebris(c, part, 14);
    if (c.isPlayer) showMsg({ fwl: 'Ön kanadın sol tarafı koptu', fwr: 'Ön kanadın sağ tarafı koptu', rw: 'Arka kanat koptu', susp: 'Süspansiyon hasarlı' }[part], 'Bastırma kuvveti kaybı · pite girip onar (P)', 3);
  } else if (c.isPlayer && D[part] - before > 0.08) showMsg('Hasar: ' + { fwl: 'ön kanat (sol)', fwr: 'ön kanat (sağ)', rw: 'arka kanat', susp: 'süspansiyon' }[part], '%' + Math.round(D[part] * 100), 1.6);
}


// ---------------------------------------------------------------------------
// Büyük kaza: teker kopması, gövde deformasyonu, kırmızı bayrak, TV yayını
// ---------------------------------------------------------------------------
function bigCrash(c, kmh, front, side) {
  if (c.wrecked || dmgMode() === 0 || R.redFlag) return;
  c.wrecked = true; c.wreckT = 0; c.crashKmh = Math.round(kmh); c.crashS = c.s;
  const D = c.dm; D.fwl = D.fwr = 1; D.susp = 1; if (front < -0.3) D.rw = 1; c.dmg = 1;
  const wheel = (front >= -0.2 ? 0 : 2) + (side > 0 ? 1 : 0);
  detachWheel(c, wheel);
  const ix = side > 0 ? -0.85 : 0.85, iz = front > 0.4 ? 2.3 : front < -0.4 ? -2.1 : 0.9;
  deformCar(c, new THREE.Vector3(ix, 0.45, iz), 0.45);
  spawnDebris(c, side > 0 ? 'fwr' : 'fwl', 24); spawnDebris(c, 'rw', 10); spawnDebris(c, 'tyre', 8);
  sparks(c, 80); AUDIO.burst(90, 1.2, 1); AUDIO.burst(600, 0.4, 0.6); W.shake = 1.4;
  showMsg('BÜYÜK KAZA!', c.crashKmh + ' km/s çarpma', 2.4);
  if (R.mode === 'race') R.redPending = 2.8; else R.resetPending = 3;
}
function detachWheel(c, k) {
  const w = c.mesh.userData.wheels[k]; if (!w || w.off) return;
  c.mesh.updateMatrixWorld(true); const wp = new THREE.Vector3(); w.piv.getWorldPosition(wp);
  c.mesh.remove(w.piv); W.scene.add(w.piv); w.piv.position.copy(wp); w.piv.rotation.set(0, c.h, 0); w.off = true;
  const sx = w.base.x > 0 ? 1 : -1; const lx = Math.cos(c.h), lz = -Math.sin(c.h);
  W.flyWheels = W.flyWheels || [];
  W.flyWheels.push({ w, c, v: new THREE.Vector3(c.vx * 0.85 + lx * sx * rnd(4, 9), rnd(6, 11), c.vz * 0.85 + lz * sx * rnd(4, 9)), av: new THREE.Vector3(rnd(-14, 14), rnd(-8, 8), rnd(-14, 14)) });
  c.wheelOff = k;
}
function updateFlyWheels(dt) {
  if (!W.flyWheels) return; const T = W.T;
  for (const f of W.flyWheels) {
    const p = f.w.piv.position; f.v.y -= 9.81 * dt; p.addScaledVector(f.v, dt);
    f.w.piv.rotation.x += f.av.x * dt; f.w.piv.rotation.y += f.av.y * dt; f.w.piv.rotation.z += f.av.z * dt;
    const pr = projectGlobalFast(T, p.x, p.z); const gy = (pr.i >= 0 && pr.d < 1e8 ? T.py[pr.i] : T.minY) + 0.36;
    if (p.y < gy) { p.y = gy; if (Math.abs(f.v.y) > 1.5) { f.v.y *= -0.45; AUDIO.burst(160, 0.15, 0.3); } else f.v.y = 0; f.v.x *= 0.82; f.v.z *= 0.82; f.av.multiplyScalar(0.8); }
    if (pr.i >= 0 && pr.d < 1e8) { const wl = (pr.d > 0 ? T.wallR[pr.i] : T.wallL[pr.i]) - 0.4; if (Math.abs(pr.d) > wl) { const n = Math.sign(pr.d); p.x -= T.rx[pr.i] * n * (Math.abs(pr.d) - wl); p.z -= T.rz[pr.i] * n * (Math.abs(pr.d) - wl); const vn = f.v.x * T.rx[pr.i] * n + f.v.z * T.rz[pr.i] * n; if (vn > 0) { f.v.x -= T.rx[pr.i] * n * vn * 1.5; f.v.z -= T.rz[pr.i] * n * vn * 1.5; } } }
  }
}
function deformCar(c, p, str) {
  const body = c.mesh.userData.body; const u = c.mesh.userData;
  const skip = new Set([u.helm, u.visor, u.wheel, u.shoulders, ...u.arms]);
  body.children.forEach(m => {
    if (!m.isMesh || skip.has(m) || !m.geometry.attributes.position) return;
    const g = m.geometry; const pos = g.attributes.position;
    if (!g.userData.orig) g.userData.orig = pos.array.slice();
    const a = pos.array, R2 = 1.5;
    for (let i = 0; i < a.length; i += 3) {
      const dx = a[i] - p.x, dy = a[i + 1] - p.y, dz = a[i + 2] - p.z; const d = Math.hypot(dx, dy, dz);
      if (d > R2) continue;
      const f = Math.pow(1 - d / R2, 2) * str; const n = Math.sin(a[i] * 37 + a[i + 2] * 53) * 0.5 + Math.cos(a[i + 1] * 41) * 0.5;
      a[i] -= Math.sign(p.x) * f * (0.6 + 0.4 * n); a[i + 1] -= f * 0.35 * (1 + n); a[i + 2] -= Math.sign(p.z) * f * 0.5 * (0.7 + 0.5 * n);
    }
    pos.needsUpdate = true; g.computeVertexNormals();
  });
  c.deformed = true;
}
function repairCar(c) {
  const u = c.mesh.userData;
  if (c.deformed) {
    u.body.children.forEach(m => { const g = m.geometry; if (m.isMesh && g && g.userData.orig) { g.attributes.position.array.set(g.userData.orig); g.attributes.position.needsUpdate = true; g.computeVertexNormals(); } });
    c.deformed = false;
  }
  for (const w of u.wheels) if (w.off) { W.scene.remove(w.piv); c.mesh.add(w.piv); w.piv.position.copy(w.base); w.piv.rotation.set(0, 0, 0); w.off = false; }
  if (W.flyWheels) W.flyWheels = W.flyWheels.filter(f => f.c !== c);
  Object.assign(c.dm, { fwl: 0, fwr: 0, rw: 0, susp: 0, punct: -1 }); c.dmg = 0; c.wrecked = false; c.wheelOff = -1;
}
function cornerName(T, s) {
  const i = Math.floor(wrapS(T, s) / T.ds); let best = 0, bd = 1e9;
  (T.brakeZones || []).forEach((z, k) => { let d = i - z; if (d < 0) d += T.N; if (d < bd) { bd = d; best = k; } });
  return (best + 1) + '. viraj';
}
function startRedFlag() {
  const c = R.player; const T = W.T;
  const wheelName = ['sol ön', 'sağ ön', 'sol arka', 'sağ arka'][c.wheelOff] || 'ön';
  const lap = Math.min(R.laps, c.lapsDone + 1);
  const lines = [
    `Son dakika! ${T.def.gp}'sinde korkunç bir kaza. ${c.team.name} pilotu ${c.drv.name}, ${cornerName(T, c.crashS)} çıkışında bariyerlere saatte ${c.crashKmh} kilometre hızla çarptı.`,
    `Aracın ${wheelName} tekeri tamamen koptu ve pistin ortasına savruldu. Ön kanat paramparça, şasi ağır hasarlı.`,
    `Güzel haber: ${c.drv.name} araçtan kendi imkânlarıyla çıktı ve medikal merkeze yürüyerek gitti.`,
    `Yarış direktörü kırmızı bayrak çıkardı. Bütün araçlar pit yoluna çağrıldı, görevliler bariyerleri onarıyor.`,
    `Kurallar gereği takımlar araçları onarabilir ve lastik değiştirebilir. Yarış ${lap}. turdan, duran starttan yeniden başlayacak. Biz yayına dönüyoruz.`,
  ];
  R.redFlag = { t: 0, lines, idx: -1, lineT: 0, cam: 0 };
  $('#hud').classList.add('broadcast');
  UI.news(true); nextNewsLine();
  AUDIO.silence();
}
function nextNewsLine() {
  const rf = R.redFlag; if (!rf) return;
  rf.idx++; rf.lineT = 0;
  if (rf.idx >= rf.lines.length) { endRedFlag(); return; }
  const text = rf.lines[rf.idx]; rf.dur = Math.max(4, text.length * 0.065);
  UI.newsLine(text, rf.idx, rf.lines.length);
  try {
    if (window.speechSynthesis) {
      speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.lang = 'tr-TR'; u.rate = 1.05; u.pitch = 0.95;
      const v = speechSynthesis.getVoices().find(v => /tr/i.test(v.lang)); if (v) u.voice = v;
      u.onend = () => { if (R && R.redFlag && R.redFlag.idx === rf.idx) rf.spoke = true; };
      speechSynthesis.speak(u); rf.speaking = true; rf.spoke = false;
    }
  } catch (e) { rf.speaking = false; }
}
function updateRedFlag(dt) {
  const rf = R.redFlag; rf.t += dt; rf.lineT += dt;
  const talking = rf.lineT < rf.dur * 0.92;
  UI.drawPresenter(rf.t, talking);
  if (rf.lineT > rf.dur + (rf.speaking && !rf.spoke ? 4 : 0.6)) nextNewsLine();
  // TV kamerası kaza yerinde döner
  const c = R.player; rf.cam += dt * 0.25;
  W.cam.position.set(c.x + Math.sin(rf.cam) * 11, c.y + 3.5, c.z + Math.cos(rf.cam) * 11); W.cam.lookAt(c.x, c.y + 0.5, c.z);
  if (W.cam.fov !== 50) { W.cam.fov = 50; W.cam.updateProjectionMatrix(); }
  updateFlyWheels(0); updateParticles(W.PS, dt);
}
function endRedFlag() {
  try { window.speechSynthesis && speechSynthesis.cancel(); } catch (e) { }
  UI.news(false); $('#hud').classList.remove('broadcast');
  const T = W.T, L = T.L, secLen = L / 3;
  for (const c of R.cars) { repairCar(c); if (c.pitAnim) { W.scene.remove(c.pitAnim.grp); c.pitAnim = null; } }
  for (const d of W.debris) { d.life = 0; d.m.visible = false; }
  const order = R.order.filter(c => !c.retired);
  const base = Math.floor(Math.max(0, order[0].p) / L) * L;
  order.forEach((c, k) => {
    c.p = base - (12 + k * 8); c.s = wrapS(T, c.p); c.d = (k % 2 === 0 ? T.gridSide : -T.gridSide) * 2.4;
    c.v = 0; c.vx = c.vz = 0; c.r = 0; c.pit = null; c.auto = false; c.liftY = 0; c.visTyre = null; c.tgtD = c.d; c.latV = 0; c.aiOffset = 0;
    c.secMark = Math.round(base / secLen); c.lapsDone = Math.round(base / L);
    c.loopT.length = Math.floor(Math.max(0, c.p) / R.loopLen) + 1;
    c.tyre.wear = 0; c.react = c.isPlayer ? 0 : rnd(0.12, 0.45); c.gear = 1; c.ovOn = false; c.drsOpen = false; c.drsZone = -1;
    const sm = sampleAt(T, c.s, {}); c.x = sm.x + sm.rx * c.d; c.z = sm.z + sm.rz * c.d; c.y = sm.y; c.h = Math.atan2(sm.tx, sm.tz); c.i = sm.i;
  });
  R.redFlag = null; R.restart = true; R.phase = 'grid'; R.phaseT = 0; R.lightsOn = 0; R.holdT = 0; R.snaps = []; W.camPos = null; R.camH = R.player.h;
  $('#h-lights').hidden = false;
  showMsg('Yeniden start', 'Duran start · ' + (R.laps - order[0].lapsDone) + ' tur kaldı', 3);
}
function resetAfterCrash() {
  const c = R.player; const T = W.T; repairCar(c);
  const pr = projectGlobal(T, c.x, c.z); const sm = sampleAt(T, pr.s, {});
  c.d = T.line[sm.i]; c.x = sm.x + sm.rx * c.d; c.z = sm.z + sm.rz * c.d; c.h = Math.atan2(sm.tx, sm.tz); c.vx = c.vz = 0; c.v = 0; c.r = 0; c.i = sm.i; c.s = pr.s;
  c.invalid = true; W.camPos = null; R.camH = c.h;
  showMsg('Araç onarıldı', 'Tur geçersiz', 2);
}

function onPlayerHit(v) {
  const pl = R.player;
  AUDIO.burst(220, 0.35, clamp(v / 20, 0.2, 1));
  W.shake = Math.min(1, v / 15);
  sparks(pl, 10 + v);
  if (v < 6) return;
  if (v > 23 && dmgMode() > 0) { bigCrash(pl, Math.hypot(pl.vx, pl.vz) * 3.6 + v * 3.6, pl.hitFront || 0, pl.hitSide || 1); return; }
  const sev = (v - 6) * 0.06; const front = pl.hitFront || 0, side = pl.hitSide || 1;
  // side: +1 = pistin sağındaki duvar -> aracın sağ tarafı
  if (front > 0.55) { applyDamage(pl, side > 0 ? 'fwr' : 'fwl', sev * 1.2); applyDamage(pl, side > 0 ? 'fwl' : 'fwr', sev * 0.6); }
  else if (front < -0.55) applyDamage(pl, 'rw', sev);
  else {
    const fw = front >= 0; const wheel = (fw ? 0 : 2) + (side > 0 ? 1 : 0);
    applyDamage(pl, 'susp', sev * 0.8, wheel); applyDamage(pl, side > 0 ? 'fwr' : 'fwl', sev * 0.4);
    if (v > 11) applyDamage(pl, 'punct', 0, wheel);
  }
}

function awareness(h) {
  const cars = R.cars, L = W.T.L, hw = W.T.halfW;
  for (const a of cars) { a.slipStream = 0; a.slipDirty = 0; a.blockV = undefined; a.passT = Math.max(0, (a.passT || 0) - h); a.hitCool = Math.max(0, (a.hitCool || 0) - h); }
  for (const a of cars) {
    if (a.retired) continue;
    let best = null, bestGap = 45;
    for (const b of cars) {
      if (a === b || b.retired || !!a.pit !== !!b.pit) continue;
      let gap = b.s - a.s; if (gap < -L / 2) gap += L; if (gap > L / 2) gap -= L;
      if (gap <= 0 || gap > bestGap) continue;
      if (Math.abs(b.d - a.d) < 2.3) { best = b; bestGap = gap; }
    }
    if (best) {
      const f = 1 - bestGap / 45; a.slipStream = clamp(f * 1.2, 0, 1);
      // kirli hava: virajda öndeki aracın arkasında bastırma kaybı
      a.slipDirty = clamp((1 - bestGap / 30), 0, 1) * Math.min(1, Math.abs(W.T.k[a.i]) * 120);
    }
    if (a.isPlayer && !a.auto) continue;
    if (a.pit) { if (best && bestGap < 12) a.blockV = best.v * 0.95 + (bestGap - 8) * 0.5; continue; }
    const line = W.T.line[a.i];
    if (best) {
      const closing = a.v - best.v;
      // sollama: tarafa karar ver ve en az 2.5 sn bağlı kal (zikzak yok)
      if (bestGap < 28 && closing > 0.5 && a.passT <= 0) {
        const opts = [-1, 1].filter(sd => Math.abs(best.d + sd * 2.9) < hw - 1.0);
        if (opts.length) {
          const score = sd => Math.abs(best.d + sd * 2.9 - a.d) + Math.abs(best.d + sd * 2.9 - line) * 0.3;
          a.passSide = opts.sort((x, y) => score(x) - score(y))[0]; a.passT = 2.5; a.passCar = best;
        }
      }
      const safe = 5.5 + a.v * 0.1;
      if (bestGap < safe + 12) a.blockV = Math.max(0, best.v + (bestGap - safe) * 0.7);
    }
    if (a.passT > 0 && a.passCar) a.aiOffset = clamp(a.passCar.d + a.passSide * 2.9 - line, -hw * 2, hw * 2);
    else a.aiOffset *= 0.997;
    // yan yana araçla çarpışmamak için hedefi sınırla
    for (const b of cars) {
      if (a === b || b.pit) continue; let g = b.s - a.s; if (g < -L / 2) g += L; if (g > L / 2) g -= L;
      if (Math.abs(g) > 6) continue;
      const dd = b.d - a.d; if (Math.abs(dd) > 3.2) continue;
      const tgt = line + a.aiOffset;
      if (dd > 0 && tgt > b.d - 2.3) a.aiOffset = b.d - 2.3 - line;
      if (dd < 0 && tgt < b.d + 2.3) a.aiOffset = b.d + 2.3 - line;
    }
  }
}

function collisions(h) {
  const cars = R.cars, L = W.T.L;
  for (let x = 0; x < cars.length; x++) {
    const a = cars[x]; if (a.retired) continue;
    for (let y = x + 1; y < cars.length; y++) {
      const b = cars[y]; if (b.retired) continue;
      if (!!a.pit !== !!b.pit && (a.pit && a.pit.stage === 'stop' || b.pit && b.pit.stage === 'stop')) continue;
      let ds = b.s - a.s; if (ds < -L / 2) ds += L; if (ds > L / 2) ds -= L;
      if (Math.abs(ds) > 5.6) continue;
      const dd = b.d - a.d;
      const os = 5.4 - Math.abs(ds), od = 1.85 - Math.abs(dd);
      if (os <= 0 || od <= 0) continue;
      const pl = a.isPlayer ? a : b.isPlayer ? b : null;
      const canDmg = (pl || Math.random() < 0.25) && a.hitCool <= 0 && b.hitCool <= 0;
      if (od < os * 0.7) {
        const push = od / 2 + 0.02; const sd = Math.sign(dd) || 1;
        moveCar(a, 0, -push * sd); moveCar(b, 0, push * sd);
        a.latV = -sd * 0.5; b.latV = sd * 0.5;
        if (pl && pl.v > 5) { AUDIO.burst(500, 0.12, 0.35); W.shake = 0.3; sparks(pl, 6); }
        a.v *= 0.995; b.v *= 0.995;
        if (canDmg && Math.max(a.v, b.v) > 15) {
          // teker teker temas: yan tarafa hasar, ara sıra lastik patlar
          const wa = (ds > 1.5 ? 0 : 2) + (sd > 0 ? 1 : 0), wb = (ds < -1.5 ? 0 : 2) + (sd > 0 ? 0 : 1);
          applyDamage(a, 'susp', 0.05, wa); applyDamage(b, 'susp', 0.05, wb);
          if (pl && Math.abs(a.v - b.v) > 3) { if (Math.random() < 0.08) applyDamage(a, 'punct', 0, wa); if (Math.random() < 0.08) applyDamage(b, 'punct', 0, wb); }
          a.hitCool = b.hitCool = 0.6;
        }
      } else {
        const rear = ds > 0 ? a : b, front = ds > 0 ? b : a;
        const rel = rear.v - front.v;
        moveCar(rear, -os * 0.6, 0); moveCar(front, os * 0.4, 0);
        if (rel > 0) {
          setSpeed(rear, front.v - rel * 0.15); setSpeed(front, front.v + rel * 0.35);
          if (rel > (pl ? 4 : 8) && canDmg) {
            const side = front.d > rear.d ? 'fwr' : 'fwl';
            applyDamage(rear, side, rel * 0.05); if (Math.abs(front.d - rear.d) < 0.6) applyDamage(rear, side === 'fwr' ? 'fwl' : 'fwr', rel * 0.04);
            applyDamage(front, 'rw', rel * 0.025);
            if (rel > 12 && pl) applyDamage(front, 'punct', 0, front.d > rear.d ? 2 : 3);
            rear.hitCool = front.hitCool = 0.6;
            sparks(rear, 8);
          }
          if (pl) { AUDIO.burst(260, 0.3, clamp(rel / 12, 0.2, 0.9)); W.shake = clamp(rel / 10, 0.2, 1); if (rel > 20 && rear === pl) bigCrash(pl, rel * 3.6, 1, front.d > rear.d ? 1 : -1); }
        }
      }
    }
  }
}
function moveCar(c, ds, dd) {
  if (c.isPlayer && !c.auto) {
    const T = W.T; const i = c.i;
    c.x += T.tx[i] * ds + T.rx[i] * dd; c.z += T.tz[i] * ds + T.rz[i] * dd; c.d += dd;
  } else { c.s = wrapS(W.T, c.s + ds); c.p += ds; c.d += dd; placeAI(c, W.T); }
}
function setSpeed(c, v) {
  v = Math.max(0, v);
  if (c.isPlayer && !c.auto) { const cur = Math.hypot(c.vx, c.vz) || 1; const f = v / cur; c.vx *= f; c.vz *= f; c.v = v; }
  else c.v = v;
}

function enterPit(c) {
  c.pitReq = false; UI.pitPanel();
  const tyre = c.isPlayer ? (c.pitTyre || suggestTyre(c)) : c.nextTyre || suggestTyre(c);
  const D = c.dm; const needWing = D.fwl > 0.15 || D.fwr > 0.15; const needRear = D.rw > 0.25;
  const dur = 2.9 + rnd(0, 0.9) + (needWing ? 5.5 : 0) + (needRear ? 9 : 0) + (D.susp > 0.3 ? 12 : 0);
  c.pit = { stage: 'in', dur, t: 0, tyre };
  if (c.isPlayer) {
    c.auto = true; c.v = Math.max(5, c.v); c.aiOffset = 0; c.tgtD = c.d; c.latV = 0;
    showMsg('Pit yolu', 'Hız sınırlayıcı devrede · 80 km/s', 2);
  }
}
R_onPitDone = c => {
  c.tyre = { c: c.pit.tyre, wear: 0, laps: 0 }; c.usedCompounds.add(c.pit.tyre); c.pitStops++;
  const D = c.dm; if (D.fwl > 0.15 || D.fwr > 0.15) { D.fwl = D.fwr = 0; } if (D.rw > 0.25) D.rw = 0; if (D.susp > 0.3) D.susp = 0; D.punct = -1; c.dmg = 0; c.visTyre = null;
  if (c.isPlayer) { AUDIO.burst(2000, 0.15, 0.3); showMsg('Pit stop ' + c.pit.dur.toFixed(1) + ' sn', TYRES[c.tyre.c].name + ' lastikler takıldı', 2.2); }
  c.plannedLap = -1;
};
var R_onPitDone;

function otherDry(c, left = 99) {
  const cur = c.tyre.c; const short = left < R.laps * 0.35;
  if (cur === 'H') return short ? 'S' : 'M';
  if (cur === 'M') return short ? 'S' : 'H';
  return short ? 'M' : 'H';
}
function shouldPit(c) {
  if (c.finished || R.mode !== 'race') return false;
  const left = R.laps - c.lapsDone;
  if (left <= 1) return false;
  const w = R.wet + c.wetBias;
  const want = w > 0.62 ? 'W' : w > 0.25 ? 'I' : (w < 0.15 ? 'D' : null);
  const cls = 'SMH'.includes(c.tyre.c) ? 'D' : c.tyre.c;
  if (want && want !== cls) { c.nextTyre = want === 'D' ? otherDry(c, left) : want; return true; }
  if (cls === 'D' && c.plannedLap > 0 && c.lapsDone + 1 >= c.plannedLap) { c.nextTyre = otherDry(c, left); return true; }
  if (c.tyre.wear > 0.95 && left > 2) { c.nextTyre = cls === 'D' ? otherDry(c, left) : c.tyre.c; return true; }
  if ((c.dmg > 0.45 || c.dm.rw > 0.6 || c.dm.punct >= 0 || c.dm.susp > 0.5) && left > 1) { c.nextTyre = cls === 'D' ? c.tyre.c : c.tyre.c; return true; }
  return false;
}

function raceEvents(c, prevS, prevP) {
  const T = W.T, L = T.L;
  // pit girişi / çıkışı
  if (R.mode === 'race') {
    const relPrev = T.pitRel(prevS), rel = T.pitRel(c.s);
    if (!c.pit && relPrev > L - 80 && rel < 80) {
      if (c.isPlayer ? c.pitReq : shouldPit(c)) enterPit(c);
    }
    if (c.pit && c.pit.stage === 'out' && rel >= T.pit.len - 3 && rel < T.pit.len + 50) exitPit(c);
    if (c.pit && c.pit.stage !== 'stop' && relPrev < T.pit.len && rel >= T.pit.len && rel < T.pit.len + 50) exitPit(c);
  }
  if (c.retired) return;
  // zamanlama döngüleri
  if (c.p >= 0) { const k = Math.floor(c.p / R.loopLen); if (c.loopT[k] === undefined) c.loopT[k] = R.t; }
  const secLen = L / 3; const gsec = Math.floor(c.p / secLen);
  if (c.p >= 0 && gsec > c.secMark) {
    const first = c.secMark < 0; c.secMark = gsec;
    if (first) {
      if (R.flying) { c.lapStart = R.t; c.lastSecT = R.t; c.invalid = false; c.curSec = [null, null, null]; R.rec = []; R.recT = 0; }
      return;
    }
    const k = (gsec - 1) % 3;
    sectorDone(c, k);
    if (k === 2) lapDone(c);
  }
}

function sectorDone(c, k) {
  const t = R.t - c.lastSecT; c.lastSecT = R.t; c.curSec[k] = t;
  let cls = 'y';
  if (!c.invalid || R.mode === 'race') {
    if (t < R.bestSec[k]) { R.bestSec[k] = t; cls = 'p'; } else if (t < c.bestSecs[k]) cls = 'g';
    if (t < c.bestSecs[k]) c.bestSecs[k] = t;
  }
  c.secCls = c.secCls || []; c.secCls[k] = cls;
  if (c.isPlayer) UI.sector(k, cls);
}

function lapDone(c) {
  const lt = R.t - c.lapStart; c.lapStart = R.t; c.lapsDone = Math.floor(c.secMark / 3);
  const valid = !c.invalid || R.mode === 'race';
  c.lapTimes.push(lt); c.lapValid.push(valid); c.tyre.laps++;
  let pb = false;
  if (valid && lt < c.best) { c.best = lt; pb = true; }
  if (valid && R.mode === 'race' && lt < R.fastest.t && c.lapsDone > 0) { R.fastest = { t: lt, car: c }; if (!c.isPlayer && R.t > 30) showMsg('En hızlı tur', c.drv.name + ' · ' + fmtLap(lt), 2); }
  c.invalid = false; c.secIdx = 0;
  if (c.isPlayer) {
    UI.lapDone(lt, valid, pb);
    if (R.mode === 'tt') {
      if (valid && pb) {
        const old = store.get('gp2026_tt_' + W.T.id, null);
        if (!old || lt < old.time) { store.set('gp2026_tt_' + W.T.id, { time: lt, team: c.teamIdx, frames: R.rec.slice() }); showMsg('Yeni rekor!', fmtLap(lt), 3); }
        R.ghost = { time: lt, frames: R.rec.slice() };
      }
      R.rec = []; R.recT = 0;
    }
    if (R.mode === 'quali') { R.attempts++; R.qualiTime = valid ? lt : Infinity; finishQuali(); return; }
  }
  if (R.mode !== 'race') return;
  if (c.lapsDone >= R.laps || (R.leaderDone && !c.finished)) {
    c.finished = true; c.finishTime = R.t; c.finishPos = ++R.finishCount;
    if (!R.leaderDone) { R.leaderDone = true; R.leaderP = c.p; }
    if (c.isPlayer) playerFinished();
  } else if (c.lapsDone === R.laps - 1 && c.isPlayer) showMsg('Son tur', '', 2);
}

function exitPit(c) {
  c.pit = null; const line = W.T.line[c.i]; c.aiOffset = c.d - line;
  if (c.isPlayer) {
    c.auto = false; const T = W.T; const sm = sampleAt(T, c.s, {});
    c.h = Math.atan2(sm.tx, sm.tz); c.vx = Math.sin(c.h) * c.v; c.vz = Math.cos(c.h) * c.v; c.r = 0;
    c.x = sm.x + sm.rx * c.d; c.z = sm.z + sm.rz * c.d; c.i = sm.i;
    showMsg('Piste dönüş', '', 1.2);
  }
}

function positions() {
  const arr = R.cars.slice().sort((a, b) => {
    if (a.finished && b.finished) return a.finishPos - b.finishPos;
    if (a.finished !== b.finished) {
      // bitiren önde, ama sadece aynı tur sayısındaysa
      return a.finished ? -1 : 1;
    }
    return b.p - a.p;
  });
  R.order = arr;
}

function gapTo(a, b) {
  // a'nın b'ye göre gerisi (saniye) — zamanlama döngüleri üzerinden
  if (a.p < 0 || b.p < 0) return null;
  const k = Math.floor(a.p / R.loopLen);
  if (b.loopT[k] === undefined || a.loopT[k] === undefined) return null;
  return a.loopT[k] - b.loopT[k];
}

function playerFinished() {
  R.phase = 'finish'; R.endT = R.real;
  const pos = R.order.indexOf(R.player) + 1;
  showMsg(pos === 1 ? 'Kazandın!' : 'Damalı bayrak', 'P' + pos + ' · ' + R.player.drv.name, 4);
  AUDIO.beep(990, 0.2, 0.2);
}

function finishQuali() {
  R.phase = 'done';
  setTimeout(() => { if (R && R.mode === 'quali') { APP.state = 'results'; $('#hud').hidden = true; AUDIO.silence(); UI.qualiResults(qualiTable()); } }, 1600);
}
function qualiTable() {
  const pl = R.player;
  const rows = R.aiQuali.map(q => ({ key: q.key, team: q.team, drv: q.drv, time: q.time, me: false }));
  rows.push({ key: pl.teamIdx + '-' + pl.seat, team: pl.team, drv: pl.drv, time: R.qualiTime, me: true });
  rows.sort((a, b) => a.time - b.time);
  return rows;
}

function raceClassification() {
  const T = W.T; const est = c => {
    if (c.finished) return c.finishTime;
    const target = (Math.floor(c.p / T.L) + 1) * T.L;
    return R.t + (target - c.p) / Math.max(20, T.L / (T.refLap / c.pace));
  };
  const list = R.cars.map(c => ({ c, time: est(c) + c.penalty, laps: c.finished ? c.lapsDone : Math.floor(c.p / T.L) + 1 }));
  // zorunlu lastik kuralı (kuru ve ≥10 tur)
  for (const it of list) {
    const c = it.c; const dryOnly = [...c.usedCompounds].every(x => 'SMH'.includes(x));
    if (R.laps >= 10 && dryOnly && c.usedCompounds.size < 2 && R.wet < 0.15) { it.time += 25; it.rule = true; }
  }
  list.sort((a, b) => b.laps - a.laps || a.time - b.time);
  const lead = list[0];
  return list.map((it, k) => ({
    pos: k + 1, car: it.c, time: it.time, gap: k === 0 ? fmtLap(it.time) : (lead.laps - it.laps > 0 ? '+' + (lead.laps - it.laps) + ' Tur' : fmtGap(it.time - lead.time)),
    best: it.c.best, stops: it.c.pitStops, pts: k < 10 ? POINTS[k] : 0, grid: it.c.grid, rule: it.rule, penalty: it.c.penalty,
  }));
}

function endRace() {
  APP.state = 'results'; $('#hud').hidden = true; AUDIO.silence();
  const res = raceClassification();
  if (R.fastest.car) res.fastest = R.fastest;
  UI.raceResults(res);
}

// ---------------------------------------------------------------------------
// Flashback
// ---------------------------------------------------------------------------
function snapshot() {
  return {
    t: R.t, wet: R.wet, rainI: R.rainI, fin: R.finishCount, leaderDone: R.leaderDone, fastest: { ...R.fastest },
    cars: R.cars.map(c => ({
      x: c.x, y: c.y, z: c.z, h: c.h, vx: c.vx, vz: c.vz, r: c.r, p: c.p, s: c.s, d: c.d, v: c.v, i: c.i, gear: c.gear, rpm: c.rpm,
      tyre: { ...c.tyre }, fuel: c.fuel, dmg: c.dmg, pit: c.pit ? { ...c.pit } : null, auto: c.auto, lapStart: c.lapStart, lt: c.lapTimes.length,
      best: c.best, lastSecT: c.lastSecT, aiOffset: c.aiOffset, invalid: c.invalid, finished: c.finished, finishPos: c.finishPos, finishTime: c.finishTime,
      stops: c.pitStops, react: c.react, dm: { ...c.dm }, lapsDone: c.lapsDone, secMark: c.secMark, pitReq: c.pitReq, used: [...c.usedCompounds], penalty: c.penalty, warnings: c.warnings,
    })),
  };
}
function restore(sn) {
  R.t = sn.t; R.wet = sn.wet; R.rainI = sn.rainI; R.finishCount = sn.fin; R.leaderDone = sn.leaderDone; R.fastest = sn.fastest;
  R.cars.forEach((c, k) => {
    const s = sn.cars[k]; const lt = s.lt;
    Object.assign(c, { x: s.x, y: s.y, z: s.z, h: s.h, vx: s.vx, vz: s.vz, r: s.r, p: s.p, s: s.s, d: s.d, v: s.v, i: s.i, gear: s.gear, rpm: s.rpm,
      tyre: { ...s.tyre }, fuel: s.fuel, dmg: s.dmg, pit: s.pit ? { ...s.pit } : null, auto: s.auto, lapStart: s.lapStart, best: s.best, lastSecT: s.lastSecT,
      aiOffset: s.aiOffset, invalid: s.invalid, finished: s.finished, finishPos: s.finishPos, finishTime: s.finishTime, pitStops: s.stops, react: s.react, dm: { ...s.dm },
      lapsDone: s.lapsDone, secMark: s.secMark, pitReq: s.pitReq, usedCompounds: new Set(s.used), penalty: s.penalty, warnings: s.warnings });
    c.lapTimes.length = lt; c.lapValid.length = lt;
    if (c.p >= 0) c.loopT.length = Math.floor(c.p / R.loopLen) + 1; else c.loopT.length = 0;
    c.drsOpen = false; c.drsZone = -1; c.drsAvail = false; c.ovOn = false;
    if (!c.isPlayer || c.auto) placeAI(c, W.T);
  });
}
function doFlashback() {
  if (!R || R.fb || R.phase !== 'race' || R.redFlag) return;
  if (R.player.wrecked) { repairCar(R.player); delete R.redPending; delete R.resetPending; }
  if (R.flashLeft <= 0) { showMsg('Flashback kalmadı', '', 1.2); return; }
  if (R.snaps.length < 5) return;
  R.flashLeft--; R.fb = { t: 0, steps: Math.min(R.snaps.length - 1, 50) };
  $('#h-flash').hidden = false; AUDIO.beep(300, 0.4, 0.15, 'sawtooth');
  if (R.mode === 'tt') { R.rec = []; R.player.invalid = true; }
}
function updateFlashback(dt) {
  const fb = R.fb; fb.t += dt;
  if (fb.steps > 0) {
    const n = Math.min(fb.steps, 2); for (let k = 0; k < n; k++) R.snaps.pop(); fb.steps -= n;
    const sn = R.snaps[R.snaps.length - 1]; if (sn) restore(sn);
    renderCars(dt * 0);
  } else if (fb.t > 1.4) {
    R.fb = null; $('#h-flash').hidden = true; simAcc = 0; INP.kbSteer = 0; W.camPos = null;
  }
}

// ---------------------------------------------------------------------------
// Görseller, kamera
// ---------------------------------------------------------------------------
function applyWeatherVisuals(force) {
  const w = R.wet, ri = R.rainI, T = W.T;
  const sky = T.def.theme === 'city' ? [0x2f78e0, 0xbcd9f4] : [0x2468d8, 0xb3d2f2];
  const top = new THREE.Color(sky[0]).lerp(new THREE.Color(0x59626e), clamp(ri * 1.3, 0, 1));
  const hor = new THREE.Color(sky[1]).lerp(new THREE.Color(0x9aa3ad), clamp(ri * 1.3, 0, 1));
  W.skyU.uTop.value.copy(top); W.skyU.uHor.value.copy(hor); W.skyU.uGround.value.copy(hor).multiplyScalar(0.7);
  W.skyU.uSun.value.copy(W.sunDir); W.skyU.uSunI.value = 1 - clamp(ri * 1.5, 0, 1);
  W.scene.fog.color.copy(hor); W.scene.fog.near = lerp(400, 60, clamp(ri, 0, 1)); W.scene.fog.far = lerp(3200, 900, clamp(ri, 0, 1));
  W.sunBase = lerp(2.7, 0.35, clamp(ri * 1.4, 0, 1)); W.hemiBase = lerp(0.62, 0.95, clamp(ri, 0, 1));
  W.clouds.material.opacity = 0.75 + ri * 0.25; W.clouds.material.color.setScalar(1 - ri * 0.45);
  const rm = W.O.roadMat; rm.color.setScalar(1 - 0.42 * w); rm.roughness = lerp(0.92, 0.32, w); rm.metalness = lerp(0, 0.15, w);
  W.rain.visible = ri > 0.05; W.rain.material.opacity = 0.15 + ri * 0.35;
}

function envFromGradient(stops, strips) {
  const t = canvasTex(256, 128, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); stops.forEach(([o, c]) => gr.addColorStop(o, c)); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    if (strips) { g.fillStyle = strips; for (let x = 8; x < w; x += 32) g.fillRect(x, h * 0.18, 6, h * 0.2); }
  }, { repeat: false });
  t.mapping = THREE.EquirectangularReflectionMapping;
  const pm = new THREE.PMREMGenerator(renderer); const rt = pm.fromEquirectangular(t); pm.dispose(); t.dispose();
  return rt;
}
function updateEnvMap() {
  const top = '#' + W.skyU.uTop.value.getHexString(), hor = '#' + W.skyU.uHor.value.getHexString();
  const gnd = W.T.def.theme === 'city' ? '#6d6a66' : W.T.def.theme === 'dry' ? '#7a7350' : '#46603a';
  const rt = envFromGradient([[0, top], [0.48, hor], [0.52, gnd], [1, '#2a2a2a']]);
  if (W.envRT) W.envRT.dispose(); W.envRT = rt; W.scene.environment = rt.texture;
}

function renderCars(dt) {
  for (const c of R.cars) updateCarVisual(c, dt, W.T, R, R.camMode);
}

const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _q = new THREE.Quaternion();
function updateCamera(dt) {
  const c = R.player, cam = W.cam, T = W.T;
  const tv = R.phase === 'finish' || R.phase === 'done';
  let mode = tv ? 'tv' : R.camMode;
  const fx = Math.sin(c.h), fz = Math.cos(c.h);
  let fov = 66;
  W.shake = Math.max(0, (W.shake || 0) - dt * 2.5);
  const offShake = (c.surface === 2 || c.surface === 3) ? Math.min(1, Math.abs(c.v) / 30) * 0.4 : 0;
  const kerbShake = c.kerb ? Math.min(1, Math.abs(c.v) / 40) * 0.25 : 0;
  const sh = (W.shake + offShake + kerbShake);
  if (!tv && c.pit && c.pit.stage === 'stop') mode = 'pit';
  if (mode === 'pit') {
    const side = T.pit.side > 0 ? 1 : -1; const lx = Math.cos(c.h), lz = -Math.sin(c.h);
    cam.position.set(c.x + fx * 5.8 + lx * side * 5.2, c.y + 2.6, c.z + fz * 5.8 + lz * side * 5.2); cam.up.set(0, 1, 0); cam.lookAt(c.x - fx * 0.3, c.y + 0.4, c.z - fz * 0.3); fov = 58;
  } else if (mode === 'tv') {
    // en yakın TV kamerası
    let best = null, bd = 1e9; for (const tc of W.O.tvCams) { let ds = c.s - tc.s; if (ds < -T.L / 2) ds += T.L; if (ds > T.L / 2) ds -= T.L; if (ds > -120 && ds < 160 && Math.abs(ds) < bd) { bd = Math.abs(ds); best = tc; } }
    if (!best) best = W.O.tvCams[0];
    cam.position.set(best.x, best.y, best.z); cam.lookAt(c.x, c.y + 0.6, c.z);
    const dist = Math.hypot(best.x - c.x, best.z - c.z); fov = clamp(2 * Math.atan(7 / dist) * 180 / Math.PI, 8, 55);
  } else if (mode === 0 || mode === 1) {
    c.mesh.updateMatrixWorld();
    const local = mode === 0 ? [0, 0.86, 0.04] : [0, 1.23, -0.3];
    const lookL = mode === 0 ? [0, 0.6, 10] : [0, 0.95, 10];
    _v.set(...local).applyMatrix4(c.mesh.matrixWorld); _v2.set(...lookL).applyMatrix4(c.mesh.matrixWorld);
    if (R.lookBack) { _v2.set(0, 0.9, -10).applyMatrix4(c.mesh.matrixWorld); }
    cam.position.copy(_v); cam.up.set(0, 1, 0); cam.lookAt(_v2);
    if (mode === 0) cam.rotateZ(clamp(-(c.lat || 0) * 0.004, -0.08, 0.08));
    fov = mode === 0 ? 70 : 70;
    cam.position.x += (Math.random() - 0.5) * sh * 0.03; cam.position.y += (Math.random() - 0.5) * sh * 0.03;
  } else {
    const dist = mode === 2 ? 6.4 : 9.8, hgt = mode === 2 ? 1.95 : 2.9;
    let dh = c.h - R.camH; while (dh > Math.PI) dh -= 2 * Math.PI; while (dh < -Math.PI) dh += 2 * Math.PI;
    R.camH += dh * Math.min(1, dt * 5.5);
    const ch = R.camH + (R.lookBack ? Math.PI : 0);
    const tx = c.x - Math.sin(ch) * dist, tz = c.z - Math.cos(ch) * dist;
    const ty = Math.max(c.y + hgt, arrAt(T, T.py, c.s) + 0.8);
    if (!W.camPos) W.camPos = new THREE.Vector3(tx, ty, tz);
    W.camPos.x = tx; W.camPos.z = tz; W.camPos.y = lerp(W.camPos.y, ty, Math.min(1, dt * 6));
    cam.position.copy(W.camPos);
    cam.position.x += (Math.random() - 0.5) * sh * 0.08; cam.position.y += (Math.random() - 0.5) * sh * 0.08;
    cam.up.set(0, 1, 0);
    cam.lookAt(c.x + Math.sin(ch) * 3, c.y + 0.85, c.z + Math.cos(ch) * 3);
    fov = (mode === 2 ? 64 : 58) + clamp(Math.abs(c.v) * 0.05, 0, 9);
  }
  if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = mode === 'tv' ? fov : lerp(cam.fov, fov, Math.min(1, dt * 4)); cam.updateProjectionMatrix(); }
  // güneş gölge kamerası oyuncuyu izler
  W.sun.target.position.set(c.x, c.y, c.z); W.sun.position.set(c.x + W.sunDir.x * 300, c.y + W.sunDir.y * 300, c.z + W.sunDir.z * 300);
  W.sky.position.copy(cam.position); W.clouds.position.x = cam.position.x * 0.9; W.clouds.position.z = cam.position.z * 0.9;
  // tünel karanlığı
  const pr = projectGlobalFast(T, cam.position.x, cam.position.z);
  const inTun = T.tunnel[pr.i] && Math.abs(pr.d) < T.halfW + 4 && cam.position.y < T.py[pr.i] + 7 ? 1 : 0;
  W.tun = lerp(W.tun || 0, inTun, Math.min(1, dt * 4));
  W.sun.intensity = (W.sunBase ?? 2.1) * (1 - W.tun * 0.92); W.hemi.intensity = (W.hemiBase ?? 0.62) * (1 - W.tun * 0.55);
}

function updateRacingLine() {
  const ln = W.O.line; if (!ln) return;
  ln.visible = S.racingLine > 0 && R.phase !== 'finish' && !R.player.auto;
  if (!ln.visible) return;
  const T = W.T, c = R.player, N = T.N; const ahead = 75;
  ln.material.uniforms.uS.value = c.i; ln.material.uniforms.uAhead.value = ahead;
  const col = ln.geometry.attributes.color; const u = Math.max(0, c.v);
  const gripF = Math.sqrt(Math.max(0.3, tyreGrip(c, R.wet) / TYRES.S.mu)) * Math.pow(c.team.perf, 0.6);
  const m = PHYS.mass + c.fuel; const aero = c.aero || T.aero;
  const cap = PHYS.refMu * gripF * (PHYS.g + 0.5 * PHYS.rho * aero.ClA * u * u / m) * 0.85;
  const vmax = 80;
  for (let k = 0; k <= ahead; k++) {
    const j = (c.i + k) % N; const vt = T.prof[j] * gripF * 0.98; const dist = Math.max(1, k * T.ds);
    let r = 0.1, g = 0.95, b = 0.2;
    const need = (u * u - vt * vt) / (2 * dist);
    if (u > vt && need > cap * 0.82) { r = 1; g = 0.12; b = 0.1; }
    else if (u > vt * 0.97 && need > cap * 0.35 || u > vt + 1) { r = 1; g = 0.82; b = 0.1; }
    if (S.racingLine === 1 && T.prof[j] > vmax && r < 0.5) { r = g = b = 0; }
    col.setXYZ(j * 2, r, g, b); col.setXYZ(j * 2 + 1, r, g, b);
    if (j === 0) { col.setXYZ(N * 2, r, g, b); col.setXYZ(N * 2 + 1, r, g, b); }
  }
  col.needsUpdate = true;
}

function spawnDebris(c, part, n) {
  if (!W.debris) return;
  const fx = Math.sin(c.h), fz = Math.cos(c.h), lx = fz, lz = -fx;
  const off = part === 'rw' ? -2.2 : part === 'susp' || part === 'tyre' ? 0 : 2.5;
  const lat = part === 'fwl' ? 0.6 : part === 'fwr' ? -0.6 : 0;
  for (let k = 0; k < n; k++) {
    const d = W.debris[W.debIdx++ % W.debris.length];
    d.m.visible = true; d.life = 9;
    d.m.material = part === 'tyre' ? sharedMats().black : Math.random() < 0.5 ? sharedMats().carbon : teamMats(c.team).p1;
    const sc = part === 'tyre' ? rnd(0.4, 0.8) : rnd(0.5, 1.8); d.m.scale.set(sc, 1, sc * rnd(0.5, 1.5));
    d.m.position.set(c.x + fx * off + lx * lat + rnd(-0.6, 0.6), c.y + 0.35, c.z + fz * off + lz * lat + rnd(-0.6, 0.6));
    d.v.set(c.vx * rnd(0.3, 0.85) + rnd(-5, 5), rnd(2, 7), c.vz * rnd(0.3, 0.85) + rnd(-5, 5));
    d.w.set(rnd(-14, 14), rnd(-14, 14), rnd(-14, 14));
  }
}
function updateDebris(dt) {
  if (!W.debris) return; const T = W.T;
  for (const d of W.debris) {
    if (d.life <= 0) continue;
    d.life -= dt; if (d.life <= 0) { d.m.visible = false; continue; }
    d.v.y -= 9.81 * dt; d.m.position.addScaledVector(d.v, dt);
    d.m.rotation.x += d.w.x * dt; d.m.rotation.y += d.w.y * dt; d.m.rotation.z += d.w.z * dt;
    const pr = projectGlobalFast(T, d.m.position.x, d.m.position.z); const gy = (pr.i >= 0 ? T.py[pr.i] : 0) + 0.02;
    if (d.m.position.y < gy) { d.m.position.y = gy; d.v.y *= -0.3; d.v.x *= 0.6; d.v.z *= 0.6; d.w.multiplyScalar(0.6); }
  }
}
function sparks(c, n) {
  const fx = Math.sin(c.h), fz = Math.cos(c.h);
  for (let k = 0; k < n; k++) {
    const o = rnd(-2, 2.4);
    emit(W.PS, c.x + fx * o + rnd(-0.6, 0.6), c.y + 0.08, c.z + fz * o + rnd(-0.6, 0.6), c.vx * 0.7 + rnd(-5, 5), rnd(1, 4), c.vz * 0.7 + rnd(-5, 5), rnd(0.15, 0.4), 0.12, 0.03, 1, 1.0, 0.62, 0.22);
  }
}

// ---------------------------------------------------------------------------
// Pit stop animasyonu: krikocular, bijon tabancacıları, lastik taşıyıcılar, lolipop
// ---------------------------------------------------------------------------
const sm01 = (a, b, t) => smooth01((t - a) / (b - a));
function createPitAnim(c) {
  const grp = new THREE.Group(); grp.position.set(c.x, c.y, c.z); grp.rotation.y = c.h; W.scene.add(grp);
  const A = { grp, carriers: [], gunners: [] };
  const WS = wheelShared();
  c.mesh.userData.wheels.forEach((w, k) => {
    const sx = w.base.x > 0 ? 1 : -1, z = w.base.z;
    const gun = makeCrew(c.team, 'kneel'); gun.position.set(sx * 1.25, 0, z); gun.rotation.y = sx > 0 ? -Math.PI / 2 : Math.PI / 2; grp.add(gun);
    const tool = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.35, 8), sharedMats().carbon); tool.rotation.z = Math.PI / 2; tool.position.set(0, 0.65, 0.42); gun.add(tool);
    A.gunners.push(gun);
    const car = makeCrew(c.team, 'stand'); car.position.set(sx * 1.6, 0, z + (k < 2 ? 0.75 : -0.75)); car.rotation.y = sx > 0 ? -Math.PI / 2 : Math.PI / 2; grp.add(car);
    const ty = new THREE.Mesh(k < 2 ? WS.tyreF : WS.tyreR, WS.rubber); ty.position.set(0, 1.0, 0.5); ty.rotation.y = Math.PI / 2; car.add(ty);
    A.carriers.push({ m: car, ty, sx, z, k });
  });
  const fj = makeCrew(c.team, 'stand'); fj.position.set(0, 0, 3.55); fj.rotation.y = Math.PI; grp.add(fj);
  const rj = makeCrew(c.team, 'stand'); rj.position.set(0, 0, -3.3); grp.add(rj);
  for (const [j, z0, z1] of [[fj, 3.0, 2.55], [rj, -2.9, -2.45]]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, Math.abs(z0 - z1) + 0.6), new THREE.MeshStandardMaterial({ color: lin('#c9cdd2'), metalness: 0.6, roughness: 0.4 }));
    bar.position.set(0, 0.25, (z0 + z1) / 2); bar.rotation.x = z0 > 0 ? 0.35 : -0.35; grp.add(bar);
  }
  const lol = makeCrew(c.team, 'stand'); lol.position.set(-0.7, 0, 4.2); lol.rotation.y = Math.PI; grp.add(lol);
  const pole = new THREE.Group(); pole.position.set(0.3, 1.1, 0.35); lol.add(pole);
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.4, 6), sharedMats().carbon); stick.position.y = 0.7; pole.add(stick);
  const signTex = canvasTex(128, 128, (g, w, h) => { g.fillStyle = '#d71920'; g.beginPath(); g.arc(64, 64, 62, 0, 7); g.fill(); g.fillStyle = '#fff'; g.font = 'bold 30px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('FREN', 64, 52); g.font = 'bold 22px Arial'; g.fillText('1. VİTES', 64, 82); }, { repeat: false });
  const sign = new THREE.Mesh(new THREE.CircleGeometry(0.3, 24), new THREE.MeshBasicMaterial({ map: signTex, side: THREE.DoubleSide })); sign.position.y = 1.45; sign.rotation.y = Math.PI; pole.add(sign);
  A.pole = pole;
  if (c.pit.dur > 6) { // kanat değişimi ekibi
    for (const sx of [-1, 1]) { const w = makeCrew(c.team, 'stand'); w.position.set(sx * 1.0, 0, 3.2); w.rotation.y = Math.PI + sx * 0.4; grp.add(w); }
  }
  grp.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return A;
}
function tickPitAnim(c) {
  const A = c.pitAnim, dur = c.pit.dur, tt = dur - c.pit.t;
  c.liftY = 0.075 * sm01(0.05, 0.3, tt) * (1 - sm01(dur - 0.5, dur - 0.3, tt));
  const out = sm01(0.35, 0.75, tt) * (1 - sm01(1.25, 1.75, tt));
  c.mesh.userData.wheels.forEach(w => { if (w.off) return; const sx = w.base.x > 0 ? 1 : -1; w.piv.position.set(w.base.x + sx * 0.6 * out, w.base.y + c.liftY * 0, w.base.z); });
  if (tt > 1.0) c.visTyre = c.pit.tyre;
  for (const cr of A.carriers) cr.m.position.x = cr.sx * (1.6 - 0.3 * sm01(0.2, 0.6, tt));
  for (const g of A.gunners) g.position.y = 0.0;
  A.pole.rotation.x = -1.3 * sm01(dur - 0.45, dur - 0.15, tt);
}
function updatePitAnims() {
  const cam = W.cam.position;
  for (const c of R.cars) {
    const stop = c.pit && c.pit.stage === 'stop';
    if (stop && !c.pitAnim && (c.isPlayer || Math.hypot(c.x - cam.x, c.z - cam.z) < 160)) c.pitAnim = createPitAnim(c);
    if (c.pitAnim) {
      if (stop) tickPitAnim(c);
      else { W.scene.remove(c.pitAnim.grp); c.pitAnim = null; c.liftY = 0; }
    }
  }
}

function updateEffects(dt) {
  const PS = W.PS, cam = W.cam.position, T = W.T;
  updateDebris(dt); updatePitAnims(); updateFlyWheels(dt);
  for (const c of R.cars) if (c.wrecked && Math.random() < 0.4) emit(PS, c.x + rnd(-1, 1), c.y + 0.6, c.z + rnd(-1, 1), rnd(-0.5, 0.5), rnd(1, 2.5), rnd(-0.5, 0.5), 2.5, 1.2, 5, 0.35, 0.55, 0.55, 0.58);
  { const pl = R.player; if ((pl.dirt || 0) > 0.3 && pl.surface !== 2 && pl.surface !== 3 && Math.abs(pl.v) > 10 && Math.random() < pl.dirt) { const fx = Math.sin(pl.h), fz = Math.cos(pl.h); emit(PS, pl.x - fx * 1.5 + rnd(-0.8, 0.8), pl.y + 0.15, pl.z - fz * 1.5 + rnd(-0.8, 0.8), pl.vx * 0.2, rnd(0.3, 1), pl.vz * 0.2, 0.8, 0.4, 2, 0.35, 0.55, 0.47, 0.33); }
    if ((pl.dirt || 0) > 0.8 && pl.surface < 2 && !pl.dirtMsg) { pl.dirtMsg = true; showMsg('Lastikler kirli', 'Birkaç saniye tutuş az, dikkatli gaz ver', 2); } if ((pl.dirt || 0) < 0.1) pl.dirtMsg = false; }
  for (const c of R.cars) if ((c.dm.fwl > 0.45 || c.dm.fwr > 0.45 || c.dm.punct >= 0) && Math.abs(c.v) > 25 && Math.random() < 0.5) sparks(c, 1);
  for (const c of R.cars) {
    const dx = c.x - cam.x, dz = c.z - cam.z; if (dx * dx + dz * dz > 200 * 200) continue;
    const fx = Math.sin(c.h), fz = Math.cos(c.h), rx = -fz, rz = fx;
    const v = Math.abs(c.v);
    if (R.wet > 0.2 && v > 14) {
      const n = Math.random() < R.wet * v / 60 * 2 ? 2 : 0;
      for (let k = 0; k < n; k++) { const s = Math.random() < 0.5 ? -1 : 1; emit(PS, c.x - fx * 2.0 + rx * s * 0.7, c.y + 0.3, c.z - fz * 2.0 + rz * s * 0.7, c.vx * 0.6 + rnd(-1, 1), rnd(1, 2.5), c.vz * 0.6 + rnd(-1, 1), rnd(0.5, 0.9), 1.2, 5 + v * 0.05, 0.22 * R.wet, 0.82, 0.85, 0.88); }
    }
    if (c.isPlayer) {
      if ((c.lock > 0.3 || c.spin > 0.3) && v > 3 && c.surface < 2) for (const s of [-1, 1]) emit(PS, c.x - fx * (c.lock > 0.3 ? -1.75 : 1.45) + rx * s * 0.72, c.y + 0.2, c.z - fz * (c.lock > 0.3 ? -1.75 : 1.45) + rz * s * 0.72, rnd(-1, 1), rnd(0.3, 1), rnd(-1, 1), 1.4, 0.6, 3.5, 0.35, 0.92, 0.92, 0.92);
      if ((c.surface === 2 || c.surface === 3) && v > 6) for (let k = 0; k < 2; k++) emit(PS, c.x - fx * 1.5 + rx * rnd(-0.8, 0.8), c.y + 0.2, c.z - fz * 1.5 + rz * rnd(-0.8, 0.8), c.vx * 0.3 + rnd(-1, 1), rnd(1, 3), c.vz * 0.3 + rnd(-1, 1), 1, 0.6, 3, 0.45, c.surface === 3 ? 0.78 : 0.45, c.surface === 3 ? 0.68 : 0.55, c.surface === 3 ? 0.5 : 0.3);
    }
  }
  PS.points.material.uniforms.uScale.value = VH * renderer.getPixelRatio() / (2 * Math.tan(W.cam.fov * Math.PI / 360));
  updateParticles(PS, dt);
  // yağmur damlaları
  if (W.rain.visible) {
    const p = W.rain.geometry.attributes.position.array; const sp = 22 * dt;
    for (let i = 0; i < p.length; i += 6) {
      p[i + 1] -= sp; p[i + 4] -= sp;
      if (p[i + 1] < -6) { const x = rnd(-40, 40), z = rnd(-40, 40), y = rnd(20, 30); p[i] = x; p[i + 1] = y; p[i + 2] = z; p[i + 3] = x + 0.05; p[i + 4] = y - 0.9; p[i + 5] = z; }
    }
    W.rain.geometry.attributes.position.needsUpdate = true; W.rain.position.copy(cam);
  }
}

function updateGhost() {
  const g = R.ghost, m = R.ghostMesh; if (!m) return;
  if (!g || !g.frames || R.player.p < 0) { m.visible = false; return; }
  const t = R.t - R.player.lapStart; const fr = g.frames;
  let k = R.ghostK || 0; if (k >= fr.length || fr[k][0] > t) k = 0;
  while (k < fr.length - 1 && fr[k + 1][0] <= t) k++;
  R.ghostK = k;
  if (t < fr[0][0] || k >= fr.length - 1) { m.visible = false; return; }
  const a = fr[k], b = fr[k + 1]; const u = clamp((t - a[0]) / Math.max(0.001, b[0] - a[0]), 0, 1);
  m.visible = true; m.position.set(lerp(a[1], b[1], u), lerp(a[2], b[2], u), lerp(a[3], b[3], u));
  let dh = b[4] - a[4]; while (dh > Math.PI) dh -= 2 * Math.PI; while (dh < -Math.PI) dh += 2 * Math.PI; m.rotation.y = a[4] + dh * u;
  R.ghostDelta = null;
}

// ---------------------------------------------------------------------------
// Ses
// ---------------------------------------------------------------------------
function updateAudio(dt) {
  if (!AUDIO.ready) return;
  const pl = R.player, cam = W.cam;
  const load = pl.throttle;
  AUDIO.setEngine(AUDIO.player, pl.rpm, load, 0.17 + load * 0.12 + (R.camMode >= 2 ? -0.03 : 0), 0, { ers: (pl.ers || 0) / 160000, speed: Math.abs(pl.v), brake: pl.brake });
  // en yakın 3 rakip
  const fx = -Math.sin(R.camH || pl.h), fz = Math.cos(R.camH || pl.h);
  const near = R.cars.filter(c => !c.isPlayer).map(c => ({ c, d: Math.hypot(c.x - cam.position.x, c.z - cam.position.z) })).sort((a, b) => a.d - b.d).slice(0, 3);
  AUDIO.others.forEach((e, k) => {
    const n = near[k]; if (!n) { AUDIO.setEngine(e, 4000, 0, 0); return; }
    const c = n.c; const vol = clamp(1 - n.d / 120, 0, 1) * 0.11;
    // doppler
    const dx = c.x - cam.position.x, dz = c.z - cam.position.z; const l = Math.max(1, n.d);
    const relV = ((c.vx - pl.vx) * dx + (c.vz - pl.vz) * dz) / l; const dop = clamp(1 - relV / 340, 0.8, 1.2);
    const pan = (dx * Math.cos(R.camH || 0) - dz * Math.sin(R.camH || 0)) / l;
    AUDIO.setEngine(e, c.rpm * dop, c.throttle, vol * vol * 9, -pan);
  });
  const v = Math.abs(pl.v);
  const sq = pl.isPlayer && pl.surface < 2 ? clamp(Math.max(pl.slip * 0.8, pl.lock, pl.spin * 0.8) * Math.min(1, v / 10), 0, 1) : 0;
  AUDIO.set('squeal', sq * 0.25, 1100 + sq * 600);
  AUDIO.set('wind', clamp(v / 90, 0, 1) * 0.12);
  AUDIO.set('rumble', pl.kerb && v > 5 ? 0.5 : 0);
  AUDIO.set('gravel', (pl.surface === 2 || pl.surface === 3) && v > 3 ? clamp(v / 30, 0, 1) * 0.3 : 0);
  AUDIO.set('rain', R.rainI * 0.12);
  AUDIO.set('crowd', R.phase === 'grid' || R.phase === 'lights' ? 0.05 : 0);
}

// ---------------------------------------------------------------------------
// HUD
// ---------------------------------------------------------------------------
const MSG = { t: 0 };
function showMsg(title, sub = '', dur = 2) {
  const el = $('#h-msg'); el.innerHTML = `<div>${title}${sub ? `<small>${sub}</small>` : ''}</div>`; MSG.t = dur; el.style.opacity = 1;
}

function drawDash() {
  const cv = $('#h-dash'); const g = cv.getContext('2d'); const w = cv.width, h = cv.height; const c = R.player;
  g.clearRect(0, 0, w, h);
  const cx = 400, cy = 270, rad = 165;
  const a0 = Math.PI * 0.78, a1 = Math.PI * 2.22; const frac = clamp(c.rpm / 13000, 0, 1);
  // gövde
  g.fillStyle = 'rgba(10,12,16,0.82)'; g.beginPath(); g.arc(cx, cy, rad + 34, 0, Math.PI * 2); g.fill();
  g.lineWidth = 2; g.strokeStyle = 'rgba(255,255,255,0.08)'; g.stroke();
  g.lineWidth = 20; g.strokeStyle = '#1f252d'; g.beginPath(); g.arc(cx, cy, rad, a0, a1); g.stroke();
  const red = 12000 / 13000;
  g.strokeStyle = '#4a1414'; g.beginPath(); g.arc(cx, cy, rad, a0 + (a1 - a0) * red, a1); g.stroke();
  const grad = g.createLinearGradient(cx - rad, 0, cx + rad, 0); grad.addColorStop(0, '#5cc8ff'); grad.addColorStop(0.7, '#e8f6ff'); grad.addColorStop(1, '#ff3b30');
  g.strokeStyle = c.rpm > 12100 ? '#ff3b30' : grad; g.beginPath(); g.arc(cx, cy, rad, a0, a0 + (a1 - a0) * frac); g.stroke();
  g.fillStyle = '#9aa6b5'; g.font = '600 20px "Share Tech Mono", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let k = 0; k <= 13; k++) {
    const a = a0 + (a1 - a0) * k / 13; const c1 = Math.cos(a), s1 = Math.sin(a);
    g.strokeStyle = k >= 12 ? '#ff5a4f' : '#7d8896'; g.lineWidth = k % 2 ? 2 : 4;
    g.beginPath(); g.moveTo(cx + c1 * (rad - 16), cy + s1 * (rad - 16)); g.lineTo(cx + c1 * (rad - (k % 2 ? 26 : 32)), cy + s1 * (rad - (k % 2 ? 26 : 32))); g.stroke();
    if (k % 2 === 0 || k === 13) g.fillText(k, cx + c1 * (rad - 52), cy + s1 * (rad - 52));
  }
  // vites
  g.fillStyle = c.rpm > 12200 && !R.assists.autoGear ? '#ff3b30' : '#ffffff'; g.font = 'italic 900 150px "Saira Condensed", Impact, sans-serif';
  g.fillText(c.v < -0.5 ? 'R' : (R.phase === 'grid' || R.phase === 'lights') ? 'N' : c.gear, cx, cy - 14);
  const kmh = Math.abs(c.v) * 3.6; const mph = S.units === 'mph';
  g.font = '400 52px "Share Tech Mono", monospace'; g.fillStyle = '#eef2f6'; g.fillText(Math.round(mph ? kmh / 1.609 : kmh), cx, cy + 82);
  g.font = '700 18px "Titillium Web", sans-serif'; g.fillStyle = '#8995a5'; g.fillText(mph ? 'MPH' : 'KM/S', cx, cy + 118);
  // vites ışıkları
  const leds = 15; const lit = clamp(Math.floor((c.rpm - 9800) / (12300 - 9800) * leds), 0, leds);
  for (let k = 0; k < leds; k++) {
    const x = cx - 182 + k * 26, y = 26; const col = k < 5 ? '#24d46d' : k < 10 ? '#ff3b30' : '#3d7bff';
    g.fillStyle = k < lit ? col : '#1a1f26'; g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill();
  }
  // hasar / lastik şeması (üstten araç)
  const tx = 62, ty = 150; const wear = c.tyre.wear, D = c.dm;
  const tc = x => { const t = clamp(x, 0, 1.2); return t < 0.5 ? '#24d46d' : t < 0.8 ? '#ffd23a' : '#ff3b30'; };
  const dc = x => x >= 0.45 ? '#ff3b30' : x > 0.15 ? '#ffd23a' : '#3d4652';
  g.fillStyle = 'rgba(10,12,16,0.82)'; g.fillRect(tx - 52, ty - 78, 132, 300);
  g.fillStyle = dc(D.fwl); g.fillRect(tx - 38, ty - 68, 40, 10); g.fillStyle = dc(D.fwr); g.fillRect(tx + 4, ty - 68, 40, 10);
  g.fillStyle = '#2a313a'; g.fillRect(tx - 4, ty - 56, 16, 150);
  const wf = [wear * 0.95, wear * 0.95, wear * 1.05, wear * 1.05];
  [[0, 0], [52, 0], [0, 80], [52, 80]].forEach(([x, y], k) => {
    const X = tx - 34 + x, Y = ty - 50 + y; g.fillStyle = D.punct === k ? '#ff3b30' : tc(wf[k]); g.fillRect(X, Y, 26, 52);
    if (D.punct === k) { g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.moveTo(X + 4, Y + 6); g.lineTo(X + 22, Y + 46); g.moveTo(X + 22, Y + 6); g.lineTo(X + 4, Y + 46); g.stroke(); }
    const sideL = k % 2 === 0; if (D.susp > 0.3 && (c.suspSide > 0) === sideL) { g.strokeStyle = '#ff8a00'; g.lineWidth = 3; g.strokeRect(X - 2, Y - 2, 30, 56); }
  });
  g.fillStyle = dc(D.rw * 0.75 + (D.rw >= 0.6 ? 0.3 : 0)); g.fillRect(tx - 30, ty + 100, 70, 10);
  g.fillStyle = '#eef2f6'; g.font = 'italic 800 26px "Saira Condensed", sans-serif'; g.fillText(TYRES[c.tyre.c].name.toUpperCase(), tx + 5, ty + 136);
  g.font = '400 18px "Share Tech Mono", monospace'; g.fillStyle = '#9aa6b5'; g.fillText('%' + Math.round(clamp(100 - wear * 100, 0, 100)), tx + 5, ty + 160);
  // DRS
  {
    g.font = 'italic 900 22px "Saira Condensed", Impact, sans-serif';
    g.fillStyle = c.drsOpen ? '#24d46d' : '#1a1f26'; g.fillRect(cx - 128, cy + 138, 82, 30); g.fillStyle = c.drsOpen ? '#04140a' : '#56606c'; g.fillText('X-MOD', cx - 87, cy + 154);
    g.fillStyle = c.ovOn ? '#b44dff' : c.drsAvail ? '#ffd23a' : '#1a1f26'; g.fillRect(cx + 46, cy + 138, 82, 30); g.fillStyle = c.ovOn || c.drsAvail ? '#0b0b0b' : '#56606c'; g.fillText('OVERRIDE', cx + 87, cy + 154);
    const soc = c.soc ?? 0; g.fillStyle = '#1a1f26'; g.fillRect(cx - 40, cy + 140, 80, 26); g.fillStyle = soc > 0.25 ? '#24d46d' : '#ff3b30'; g.fillRect(cx - 38, cy + 142, 76 * soc, 22);
    g.fillStyle = '#eef2f6'; g.font = '600 15px "Share Tech Mono", monospace'; g.fillText('ERS ' + Math.round(soc * 100), cx, cy + 154);
  }
  // yakıt
  if (R.mode === 'race') {
    const remain = Math.max(0, R.raceDist - Math.max(0, c.p)); const need = remain * R.fuelPerM * 0.88; const perLap = W.T.L * R.fuelPerM * 0.88;
    const delta = (c.fuel - need) / perLap;
    g.fillStyle = delta < 0 ? '#ff3b30' : '#24d46d'; g.font = '400 18px "Share Tech Mono", monospace';
    g.fillText('YAKIT ' + (delta >= 0 ? '+' : '') + delta.toFixed(1), tx + 5, ty + 184);
  }
}

function drawMap() {
  const cv = $('#h-map'); const g = cv.getContext('2d'); const w = cv.width, h = cv.height;
  g.clearRect(0, 0, w, h);
  g.fillStyle = 'rgba(10,12,16,0.62)'; g.beginPath(); g.arc(w / 2, h / 2, w / 2 - 2, 0, 7); g.fill();
  g.lineJoin = 'round'; g.strokeStyle = 'rgba(0,0,0,0.6)'; g.lineWidth = 16; g.stroke(W.mapPath);
  g.strokeStyle = '#d6dde6'; g.lineWidth = 8; g.stroke(W.mapPath);
  const [sx, sy] = W.map.map(W.T.px[0], W.T.pz[0]); g.fillStyle = '#ff3b30'; g.fillRect(sx - 3, sy - 9, 6, 18);
  const lead = R.order[0];
  for (const c of R.cars) {
    if (c.isPlayer) continue; const [x, y] = W.map.map(c.x, c.z);
    g.fillStyle = c.team.c1; g.strokeStyle = c === lead ? '#ffd23a' : '#0a0c0f'; g.lineWidth = 3; g.beginPath(); g.arc(x, y, 8, 0, 7); g.fill(); g.stroke();
  }
  if (R.ghostMesh && R.ghostMesh.visible) { const [x, y] = W.map.map(R.ghostMesh.position.x, R.ghostMesh.position.z); g.fillStyle = 'rgba(92,200,255,0.6)'; g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill(); }
  const [px, py] = W.map.map(R.player.x, R.player.z); g.fillStyle = '#5cc8ff'; g.strokeStyle = '#fff'; g.lineWidth = 4; g.beginPath(); g.arc(px, py, 12, 0, 7); g.fill(); g.stroke();
}

function updateHUD(dt) {
  MSG.t -= dt; if (MSG.t < 0.4) $('#h-msg').style.opacity = clamp(MSG.t / 0.4, 0, 1);
  drawDash(); drawMap();
  R.hudT -= dt; if (R.hudT > 0) return; R.hudT = 1 / 12;
  const c = R.player; const T = W.T;
  if (R.mode === 'race') {
    const pos = R.order.indexOf(c) + 1;
    $('#hp-pos').textContent = pos; $('#hp-tot').textContent = '/' + R.cars.length;
    $('#hp-lap').textContent = Math.min(R.laps, Math.max(1, c.lapsDone + 1)) + '/' + R.laps; $('#hp-lapl').textContent = 'TUR';
    UI.tower();
  } else {
    $('#hp-pos').textContent = R.mode === 'tt' ? 'ZK' : 'SR'; $('#hp-tot').textContent = '';
    $('#hp-lapl').textContent = R.mode === 'tt' ? 'TUR' : 'SIRALAMA'; $('#hp-lap').textContent = R.mode === 'tt' ? Math.max(1, c.lapsDone + 1) : 'Tek tur';
  }
  const cur = c.p < 0 ? (R.mode === 'race' ? R.t : 0) : R.t - c.lapStart;
  $('#ht-cur').textContent = fmtLap(Math.max(0, cur)).replace('-:--.---', '0:00.000');
  $('#ht-last').textContent = fmtLap(c.lapTimes[c.lapTimes.length - 1]);
  $('#ht-best').textContent = fmtLap(c.best);
  $('#ht-inv').textContent = c.invalid && R.mode !== 'race' ? 'TUR GEÇERSİZ' : '';
  // delta: en iyi tura göre (sektör bazlı tahmin)
  const dl = $('#ht-delta');
  if (isFinite(c.best) && c.p >= 0 && c.lapTimes.length) {
    const lapP = c.p - Math.floor(c.p / T.L) * T.L; const frac = lapP / T.L; const d = cur - c.best * frac;
    dl.textContent = fmtGap(d); dl.className = 'delta ' + (d < 0 ? 'neg' : 'pos');
  } else { dl.textContent = ''; }
  // bilgi satırı
  const parts = [];
  parts.push('ERS ' + ['ŞARJ', 'DENGELİ', 'ATAK'][c.mix - 1]);
  if (R.flashLeft > 0) parts.push('FLASHBACK ' + R.flashLeft);
  if (R.wet > 0.05) parts.push('PİST ' + (R.wet > 0.6 ? 'ÇOK ISLAK' : R.wet > 0.25 ? 'ISLAK' : 'NEMLİ'));
  if (c.auto && c.pit) parts.push('PİT LİMİTÖRÜ');
  if (R.mode === 'race' && R.laps >= 10 && R.wet < 0.15 && c.usedCompounds.size < 2) parts.push('İKİ HAMUR ZORUNLU');
  $('#h-info').textContent = parts.join('  ·  ');
}

// ---------------------------------------------------------------------------
// Ana döngü
// ---------------------------------------------------------------------------
let lastT = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.05, (now - lastT) / 1000); lastT = now;
  if (APP.state !== 'race' || !R) {
    if (APP.state === 'menu' || APP.state === 'loading') renderShowroom(dt);
    else if (APP.state === 'results' && W.scene && R) { tvIdle(dt); }
    readInputMenu();
    return;
  }
  const inp = readInput(dt);
  if (APP.paused) { renderWorld(); return; }
  if (R.redFlag) { updateRedFlag(dt); renderCars(dt); applyWeatherVisuals(); renderWorld(); return; }
  if (R.fb) { updateFlashback(dt); }
  else {
    R.player.steerVis = lerp(R.player.steerVis || 0, inp.steer, Math.min(1, dt * 12));
    if (R.phase !== 'done') simulate(dt, inp);
    else { for (const c of R.cars) if (!c.isPlayer) stepAI(c, W.T, dt, R); }
  }
  renderCars(dt);
  if (R.phase === 'finish' && R.real - R.endT > 6) { R.phase = 'done'; endRace(); return; }
  applyWeatherVisuals();
  updateCamera(dt);
  updateRacingLine();
  updateEffects(dt);
  if (R.mode === 'tt') updateGhost();
  updateHUD(dt);
  updateAudio(dt);
  renderWorld();
}
const GRADE_SHADER = {
  uniforms: { tDiffuse: { value: null }, sat: { value: 1.22 }, contrast: { value: 1.08 }, vig: { value: 0.32 }, lift: { value: 0.0 }, blur: { value: 0 }, sunP: { value: new THREE.Vector3(0.5, 0.5, 0) } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float sat, contrast, vig, lift, blur; uniform vec3 sunP; varying vec2 vUv;
    void main(){ vec3 c = texture2D(tDiffuse, vUv).rgb;
      vec2 dir = vUv - vec2(0.5, 0.56); float e = smoothstep(0.12, 0.6, length(dir)) * blur;
      if (e > 0.001) { vec3 acc = c; for (int k = 1; k < 7; k++) acc += texture2D(tDiffuse, vUv - dir * e * 0.022 * float(k)).rgb; c = acc / 7.0; }
      if (sunP.z > 0.0) { vec2 sd = (vUv - sunP.xy) * vec2(1.6, 1.0); float sl = texture2D(tDiffuse, sunP.xy).g; float vis = smoothstep(0.75, 0.95, sl); c += vec3(1.0, 0.85, 0.6) * vis * sunP.z * (0.35 * exp(-dot(sd, sd) * 18.0) + 0.06 * exp(-abs(sd.y) * 90.0) * exp(-abs(sd.x) * 2.5)); }
      c = max(c, 0.0);
      c = pow(c, vec3(1.0/2.2));
      float l = dot(c, vec3(0.299,0.587,0.114)); c = mix(vec3(l), c, sat);
      c = (c - 0.5) * contrast + 0.5 + lift;
      float d = distance(vUv, vec2(0.5)); c *= 1.0 - vig * smoothstep(0.38, 0.9, d);
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0); }`,
};
let COMP = null;
function setupComposer() {
  COMP = null;
  if (S.quality === 0 || !THREE.EffectComposer || !W.scene) return;
  try {
    const pr = renderer.getPixelRatio(); const opts = { type: THREE.HalfFloatType, format: THREE.RGBAFormat };
    const rt = renderer.capabilities.isWebGL2 && THREE.WebGLMultisampleRenderTarget ? new THREE.WebGLMultisampleRenderTarget(VW * pr, VH * pr, opts) : new THREE.WebGLRenderTarget(VW * pr, VH * pr, opts);
    const c = new THREE.EffectComposer(renderer, rt);
    c.rp = new THREE.RenderPass(W.scene, W.cam); c.addPass(c.rp);
    c.bloom = new THREE.UnrealBloomPass(new THREE.Vector2(VW, VH), 0.42, 0.55, 0.82); c.addPass(c.bloom);
    c.grade = new THREE.ShaderPass(GRADE_SHADER); c.addPass(c.grade);
    c.setSize(VW, VH); COMP = c;
  } catch (e) { COMP = null; }
}
function renderWorld() {
  renderer.setScissorTest(false); renderer.setViewport(0, 0, VW, VH);
  if (COMP && COMP.rp.scene === W.scene) { COMP.rp.camera = W.cam; COMP.bloom.strength = 0.42 - 0.2 * (R ? R.rainI : 0);
    const pl = R && R.player; const sp = pl ? Math.abs(pl.v) : 0;
    COMP.grade.uniforms.blur.value = (R && R.camMode !== 0 && R.phase === 'race') ? clamp((sp - 60) / 35, 0, 1) * 0.6 : clamp((sp - 65) / 35, 0, 1) * 0.35;
    _v.copy(W.sunDir).multiplyScalar(2000).add(W.cam.position).project(W.cam);
    const facing = W.cam.getWorldDirection(_v2).dot(W.sunDir) > 0.2 && Math.abs(_v.x) < 1.1 && Math.abs(_v.y) < 1.1;
    COMP.grade.uniforms.sunP.value.set(_v.x * 0.5 + 0.5, _v.y * 0.5 + 0.5, facing ? (1 - (R ? R.rainI : 0)) : 0);
    COMP.render(); }
  else renderer.render(W.scene, W.cam);
  const showMirror = S.mirror && (R.camMode === 0 || R.camMode === 1) && R.phase !== 'finish' && R.phase !== 'done' && !APP.paused;
  const mf = $('#h-mirror');
  if (showMirror) {
    const mw = Math.min(440, VW * 0.34), mh = mw / 3.6, mx = (VW - mw) / 2, my = 8;
    const c = R.player; c.mesh.updateMatrixWorld();
    _v.set(0, 1.0, -0.4).applyMatrix4(c.mesh.matrixWorld); _v2.set(0, 0.7, -30).applyMatrix4(c.mesh.matrixWorld);
    W.mirrorCam.position.copy(_v); W.mirrorCam.lookAt(_v2); W.mirrorCam.aspect = mw / mh; W.mirrorCam.updateProjectionMatrix();
    renderer.setScissorTest(true); renderer.setScissor(mx, VH - my - mh, mw, mh); renderer.setViewport(mx, VH - my - mh, mw, mh);
    const sh = W.sun.castShadow; renderer.shadowMap.autoUpdate = false;
    renderer.render(W.scene, W.mirrorCam); renderer.shadowMap.autoUpdate = true;
    renderer.setScissorTest(false); renderer.setViewport(0, 0, VW, VH);
    mf.hidden = false; mf.style.width = mw + 'px'; mf.style.height = mh + 'px';
  } else mf.hidden = true;
}
function tvIdle(dt) {
  // sonuç ekranının arkasında yarış devam eder
  for (const c of R.cars) { if (c.isPlayer && !c.auto) { c.auto = true; c.pace = 0.8; } if (R.mode === 'race') stepAI(c, W.T, dt, R); }
  renderCars(dt); R.phase = R.phase === 'race' ? R.phase : 'done'; updateCamera(dt);
  renderer.setScissorTest(false); renderer.setViewport(0, 0, VW, VH); renderer.render(W.scene, W.cam);
}
function readInputMenu() {
  const pads = navigator.getGamepads ? navigator.getGamepads() : []; const gp = pads && [...pads].find(p => p && p.connected);
  if (gp) { UI.padNav(gp, INP.padPrev); INP.padPrev = gp.buttons.map(b => b.pressed); }
}

function quitToMenu() {
  APP.state = 'menu'; APP.paused = false; $('#hud').hidden = true; AUDIO.silence();
  if (R) { for (const c of R.cars) W.scene.remove(c.mesh); if (R.ghostMesh) W.scene.remove(R.ghostMesh); }
  R = null;
}
function restartSession() { const cfg = R.cfg; APP.paused = false; UI.hide(); setupSession(cfg); }

// ---------------------------------------------------------------------------
// Başlangıç
// ---------------------------------------------------------------------------
function boot() {
  buildTextures(); buildShowroom(); resize(); setupTouch();
  addEventListener('resize', resize);
  showroomCar(S.team, S.seat);
  UI.init();
  requestAnimationFrame(frame);
}
