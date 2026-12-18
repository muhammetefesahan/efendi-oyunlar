'use strict';
// ---------------------------------------------------------------------------
// 2026 F1 aracı modeli: boyalı loft gövde, halo, aktif aero kanatlar (ön/arka flap
// flap'i ayrı), yuvarlatılmış lastikler, diffüzör, aynalar, pilot, direksiyon.
// ---------------------------------------------------------------------------

function liveryTexture(team, drv) {
  return canvasTex(1024, 512, (g, w, h) => {
    g.fillStyle = team.c1; g.fillRect(0, 0, w, h);
    const U = u => u * w, V = v => (1 - v) * h; // v: 0 kuyruk, 1 burun
    // alt yan şeritler (iki yan)
    g.fillStyle = team.c2;
    g.fillRect(U(0.9), V(0.86), U(0.1), V(0.12) - V(0.86)); g.fillRect(0, V(0.86), U(0.035), V(0.12) - V(0.86));
    g.fillRect(U(0.465), V(0.86), U(0.1), V(0.12) - V(0.86));
    // burun ucu
    g.fillRect(0, 0, w, V(0.9));
    // sırt çizgisi
    g.fillStyle = team.c3; g.fillRect(U(0.243), V(0.88), U(0.014), V(0.5) - V(0.88));
    // ince ayırıcı çizgiler
    g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(0, V(0.9) - 3, w, 3);
    // burun numarası (yukarıdan okunur)
    g.fillStyle = luminance(team.c1) > 0.55 ? '#111' : '#fff';
    g.font = 'italic 900 64px "Saira Condensed", Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(drv.num, U(0.25), V(0.74));
    // yan sponsor yazıları (kurgusal)
    const sp = SPONSORS[(team.id.charCodeAt(0) + team.id.charCodeAt(1)) % SPONSORS.length][0];
    g.font = 'italic 900 46px "Saira Condensed", Impact, sans-serif';
    g.fillStyle = luminance(team.c1) > 0.55 ? team.c2 : '#fff';
    g.save(); g.translate(U(0.08), V(0.62)); g.rotate(Math.PI / 2); g.fillText(sp, 0, 0); g.restore();
    g.save(); g.translate(U(0.42), V(0.62)); g.rotate(-Math.PI / 2); g.fillText(sp, 0, 0); g.restore();
    // ön kokpit kenarı / pilot adı
    g.font = '700 22px "Titillium Web", Arial, sans-serif';
    g.save(); g.translate(U(0.1), V(0.47)); g.rotate(Math.PI / 2); g.fillText(drv.code || '', 0, 0); g.restore();
    g.save(); g.translate(U(0.4), V(0.47)); g.rotate(-Math.PI / 2); g.fillText(drv.code || '', 0, 0); g.restore();
  }, { repeat: false });
}

function podTexture(team) {
  return canvasTex(512, 256, (g, w, h) => {
    g.fillStyle = team.c1; g.fillRect(0, 0, w, h);
    g.fillStyle = team.c2; g.fillRect(0, 0, w * 0.05, h); g.fillRect(w * 0.45, 0, w * 0.1, h); g.fillRect(w * 0.95, 0, w * 0.05, h);
    const sp = SPONSORS[((team.id + "xx").charCodeAt(2) + 3) % SPONSORS.length][0];
    g.fillStyle = luminance(team.c1) > 0.55 ? '#111' : '#fff';
    g.font = 'italic 900 34px "Saira Condensed", Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.save(); g.translate(w * 0.13, h * 0.5); g.rotate(Math.PI / 2); g.fillText(sp, 0, 0); g.restore();
    g.save(); g.translate(w * 0.37, h * 0.5); g.rotate(-Math.PI / 2); g.fillText(sp, 0, 0); g.restore();
    g.save(); g.translate(w * 0.63, h * 0.5); g.rotate(Math.PI / 2); g.fillText(sp, 0, 0); g.restore();
    g.save(); g.translate(w * 0.87, h * 0.5); g.rotate(-Math.PI / 2); g.fillText(sp, 0, 0); g.restore();
  }, { repeat: false });
}

function airfoilGeo(chord, thick, span, camber = 0.04) {
  const s = new THREE.Shape(); const n = 14;
  // üst yüzey (x: 0 hücum kenarı -> chord firar kenarı), ters kamburluk = bastırma kuvveti
  for (let i = 0; i <= n; i++) { const x = i / n; const t = 5 * thick * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4); const c = -camber * 4 * x * (1 - x); const p = [x * chord, (c + t) * chord]; i ? s.lineTo(...p) : s.moveTo(...p); }
  for (let i = n; i >= 0; i--) { const x = i / n; const t = 5 * thick * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4); const c = -camber * 4 * x * (1 - x); s.lineTo(x * chord, (c - t) * chord); }
  const g = new THREE.ExtrudeGeometry(s, { depth: span, bevelEnabled: false, curveSegments: 4 });
  g.rotateY(Math.PI / 2); g.translate(-span / 2, 0, 0);
  return g; // hücum kenarı z=0, firar kenarı z=-chord
}
function placeGeo(g, x, y, z, rx = 0, ry = 0, rz = 0) {
  g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)));
  return g;
}
function plateGeo(pts, thick) {
  // pts: [[z,y],...] yan profil, x kalınlığında levha (uç plakası)
  const s = new THREE.Shape(); pts.forEach((p, i) => i ? s.lineTo(p[0], p[1]) : s.moveTo(p[0], p[1]));
  const g = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false }); g.rotateY(-Math.PI / 2); g.translate(thick / 2, 0, 0);
  return g; // shape x -> car z, shape y -> car y
}

function tyreGeo(r, w) {
  // 18 inç düşük profilli lastik
  const pts = []; const ri = 0.262, bev = 0.045;
  pts.push(new THREE.Vector2(ri, -w / 2));
  for (let i = 0; i <= 6; i++) { const a = -Math.PI / 2 + i / 6 * Math.PI / 2; pts.push(new THREE.Vector2(r - bev + Math.cos(a) * bev, -w / 2 + bev + Math.sin(a) * bev)); }
  for (let i = 0; i <= 6; i++) { const a = i / 6 * Math.PI / 2; pts.push(new THREE.Vector2(r - bev + Math.cos(a) * bev, w / 2 - bev + Math.sin(a) * bev)); }
  pts.push(new THREE.Vector2(ri, w / 2));
  const g = new THREE.LatheGeometry(pts, 40); g.rotateZ(Math.PI / 2);
  return g;
}

const WHEEL_SHARED = {};
function wheelShared() {
  if (WHEEL_SHARED.tyreF) return WHEEL_SHARED;
  WHEEL_SHARED.tyreF = tyreGeo(0.36, 0.3); WHEEL_SHARED.tyreR = tyreGeo(0.36, 0.38);
  WHEEL_SHARED.rubber = new THREE.MeshStandardMaterial({ color: lin('#1e1e20'), roughness: 0.78, metalness: 0 });
  WHEEL_SHARED.rubberWet = new THREE.MeshStandardMaterial({ map: TEX.tread.W, roughness: 0.7, metalness: 0 });
  WHEEL_SHARED.rubberInt = new THREE.MeshStandardMaterial({ map: TEX.tread.I, roughness: 0.7, metalness: 0 });
  WHEEL_SHARED.rimGeo = new THREE.CircleGeometry(0.262, 32);
  WHEEL_SHARED.stripeGeo = new THREE.RingGeometry(0.3, 0.322, 48);
  WHEEL_SHARED.logoGeo = new THREE.RingGeometry(0.325, 0.345, 48, 1, 0.3, 1.0);
  WHEEL_SHARED.stripe = {}; for (const c of Object.keys(TYRES)) WHEEL_SHARED.stripe[c] = new THREE.MeshBasicMaterial({ color: lin(TYRES[c].color), side: THREE.DoubleSide });
  WHEEL_SHARED.logo = new THREE.MeshBasicMaterial({ color: lin('#e8e8e8'), side: THREE.DoubleSide });
  WHEEL_SHARED.drum = new THREE.MeshStandardMaterial({ color: lin('#15171a'), roughness: 0.6, metalness: 0.4 });
  return WHEEL_SHARED;
}

const RIM_TEX = {};
function rimCoverTex(team) {
  if (RIM_TEX[team.id]) return RIM_TEX[team.id];
  return (RIM_TEX[team.id] = canvasTex(256, 256, (g, w, h) => {
    const c = 128;
    const gr = g.createRadialGradient(c, c, 10, c, c, 128); gr.addColorStop(0, '#2b2e33'); gr.addColorStop(0.7, '#15171a'); gr.addColorStop(1, '#0b0c0e');
    g.fillStyle = gr; g.beginPath(); g.arc(c, c, 128, 0, 7); g.fill();
    g.strokeStyle = team.c2; g.lineWidth = 10; g.beginPath(); g.arc(c, c, 92, 0, 7); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,0.18)'; g.lineWidth = 3; for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; g.beginPath(); g.moveTo(c + Math.cos(a) * 30, c + Math.sin(a) * 30); g.lineTo(c + Math.cos(a) * 84, c + Math.sin(a) * 84); g.stroke(); }
    g.fillStyle = '#c9a227'; g.beginPath(); g.arc(c, c, 22, 0, 7); g.fill();
    g.fillStyle = '#0b0c0e'; g.beginPath(); g.arc(c, c, 10, 0, 7); g.fill();
  }, { repeat: false }));
}

function buildCarMesh(team, drv) {
  const M = teamMats(team), S = sharedMats(), WS = wheelShared();
  const root = new THREE.Group(); const body = new THREE.Group(); root.add(body);
  const livMat = new THREE.MeshPhysicalMaterial({ map: liveryTexture(team, drv), metalness: team.metal, roughness: team.rough, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1.3 });
  const podMat = new THREE.MeshPhysicalMaterial({ map: podTexture(team), metalness: team.metal, roughness: team.rough, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1.3 });
  const P1 = [], P2 = [], P3 = [], CB = [], BK = [];
  // --- Monokok + düşük burun + yüksek motor kapağı (2026)
  const mono = loftGeo([
    [-2.0, 0.34, 0.07, 0.1, 3], [-1.7, 0.4, 0.13, 0.18, 3], [-1.3, 0.48, 0.22, 0.28, 3], [-0.85, 0.52, 0.3, 0.33, 3], [-0.4, 0.5, 0.36, 0.3, 3],
    [0.05, 0.45, 0.4, 0.28, 3], [0.5, 0.42, 0.36, 0.26, 2.8], [0.95, 0.38, 0.29, 0.21, 2.6], [1.45, 0.32, 0.22, 0.16, 2.4], [1.95, 0.26, 0.16, 0.11, 2.3],
    [2.4, 0.21, 0.115, 0.075, 2.2], [2.7, 0.18, 0.075, 0.045, 2.1], [2.86, 0.17, 0.04, 0.025, 2]], 28);
  body.add(castMesh(mono, livMat));
  // airbox (üçgen giriş) ve sırt
  P1.push(loftGeo([[-1.55, 0.72, 0.05, 0.06], [-1.0, 0.86, 0.1, 0.12], [-0.55, 0.96, 0.13, 0.15], [-0.25, 1.0, 0.12, 0.13], [-0.13, 1.0, 0.09, 0.1]], 16));
  BK.push(placeGeo(new THREE.CircleGeometry(0.075, 3).rotateZ(Math.PI / 2), 0, 1.0, -0.125));
  P3.push(boxAt(0.14, 0.05, 0.09, 0, 1.12, -0.24)); // T-kamera
  // küçük motor kapağı yüzgeci
  const fin = new THREE.Shape(); fin.moveTo(-0.45, 1.05); fin.lineTo(-1.75, 0.98); fin.lineTo(-1.95, 0.78); fin.lineTo(-1.2, 0.78); fin.lineTo(-0.45, 1.05);
  const finGeo = new THREE.ShapeGeometry(fin); finGeo.rotateY(-Math.PI / 2);
  const finMat = new THREE.MeshStandardMaterial({ map: finTexture(team, drv), side: THREE.DoubleSide, metalness: team.metal * 0.6, roughness: 0.4 });
  const fu = finGeo.attributes.uv, fp = finGeo.attributes.position;
  for (let i = 0; i < fu.count; i++) fu.setXY(i, (fp.getZ(i) + 1.95) / 1.5, (fp.getY(i) - 0.78) / 0.27);
  body.add(castMesh(finGeo, finMat));
  // --- Yan pontonlar: yüksek giriş, derin alt oyuk (undercut)
  const pods = [];
  for (const sx of [-1, 1]) {
    const g = loftGeo([[-1.55, 0.25, 0.05, 0.05, 3], [-1.2, 0.3, 0.11, 0.1, 3], [-0.75, 0.37, 0.19, 0.15, 3], [-0.25, 0.42, 0.24, 0.17, 3.2], [0.25, 0.46, 0.23, 0.15, 3.4], [0.6, 0.48, 0.2, 0.12, 3.6], [0.66, 0.48, 0.19, 0.11, 3.6]], 22);
    g.translate(sx * 0.52, 0, 0); pods.push(g);
    BK.push(placeGeo(new THREE.CircleGeometry(0.15, 16).scale(1.2, 0.72, 1), sx * 0.52, 0.48, 0.665));
    // aynalar (ponton üstünde)
    const mh = new THREE.SphereGeometry(0.075, 12, 8); mh.scale(1.15, 0.55, 0.6); P1.push(placeGeo(mh, sx * 0.55, 0.78, 0.72));
    BK.push(placeGeo(new THREE.PlaneGeometry(0.15, 0.06), sx * 0.55, 0.78, 0.68, 0, Math.PI, 0));
    CB.push(placeGeo(new THREE.CylinderGeometry(0.012, 0.012, 0.2, 5), sx * 0.55, 0.68, 0.72));
    // taban kenarı ve kanatçıklar
    CB.push(plateGeo([[1.25, 0.04], [1.5, 0.04], [1.45, 0.24], [1.28, 0.2]], 0.015).translate(sx * 0.32, 0, 0));
    CB.push(boxAt(0.12, 0.03, 2.6, sx * 0.76, 0.06, -0.2));
  }
  body.add(castMesh(mergeGeos(pods), podMat));
  // kokpit açıklığı
  BK.push(placeGeo(new THREE.CircleGeometry(0.2, 20).scale(1.15, 1.9, 1), 0, 0.715, 0.18, -Math.PI / 2, 0, 0));
  // --- HALO
  const haloPts = [];
  for (let k = 0; k <= 24; k++) { const a = -Math.PI * 0.62 + k / 24 * Math.PI * 1.24; haloPts.push(new THREE.Vector3(Math.sin(a) * 0.34, 0.95 + Math.cos(a) * 0.05, Math.cos(a) * 0.4 + 0.02)); }
  haloPts.unshift(new THREE.Vector3(-0.3, 0.74, -0.38)); haloPts.push(new THREE.Vector3(0.3, 0.74, -0.38));
  const haloRing = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(haloPts), 48, 0.028, 8, false);
  const haloPil = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0, 1.0, 0.42), new THREE.Vector3(0, 0.92, 0.64), new THREE.Vector3(0, 0.66, 0.9)]), 12, 0.026, 8, false);
  const halo = castMesh(mergeGeos([haloRing, haloPil]), M.p1); body.add(halo);
  // kokpit kamerası için ince, yüksek ve geniş halo (görüş açısını kapatmaz)
  const thinPts = [];
  for (let k = 0; k <= 24; k++) { const a = -Math.PI * 0.62 + k / 24 * Math.PI * 1.24; thinPts.push(new THREE.Vector3(Math.sin(a) * 0.42, 1.06 + Math.cos(a) * 0.03, Math.cos(a) * 0.5 + 0.02)); }
  thinPts.unshift(new THREE.Vector3(-0.38, 0.76, -0.4)); thinPts.push(new THREE.Vector3(0.38, 0.76, -0.4));
  const thinRing = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(thinPts), 48, 0.011, 6, false);
  const thinPil = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0, 1.09, 0.52), new THREE.Vector3(0, 0.95, 0.75), new THREE.Vector3(0, 0.66, 0.92)]), 12, 0.009, 6, false);
  const haloThin = new THREE.Mesh(mergeGeos([thinRing, thinPil]), S.carbon); haloThin.visible = false; body.add(haloThin);
  // --- Taban, diffüzör
  CB.push(plateGeo([[-1.8, 0], [1.5, 0], [1.5, 0.03], [-1.8, 0.03]], 1.5).translate(0, 0.04, 0));
  for (let k = -3; k <= 3; k++) CB.push(placeGeo(new THREE.BoxGeometry(0.01, 0.16, 0.6), k * 0.14, 0.15, -1.95, 0.35, 0, 0));
  CB.push(placeGeo(new THREE.BoxGeometry(1.0, 0.012, 0.65), 0, 0.17, -1.95, 0.35, 0, 0));
  // --- Ön kanat (2026: aktif flaplar), sol/sağ yarılar ayrı kırılabilir
  const fwHalf = {}; const fwFlaps = [];
  for (const sx of [-1, 1]) {
    const grp = new THREE.Group(); body.add(grp);
    grp.add(castMesh(placeGeo(airfoilGeo(0.36, 0.06, 0.88, 0.05), sx * 0.46, 0.1, 2.92, 0.04), M.p2));
    const flap = new THREE.Group(); flap.position.set(sx * 0.5, 0.15, 2.62); flap.rotation.x = 0.4;
    flap.add(castMesh(mergeGeos([airfoilGeo(0.17, 0.08, 0.72, 0.06), placeGeo(airfoilGeo(0.13, 0.08, 0.66, 0.06), 0.02 * sx, 0.07, -0.13, 0.25)]), M.p1));
    grp.add(flap); fwFlaps.push(flap);
    const epShape = [[2.98, 0.05], [2.98, 0.22], [2.8, 0.32], [2.4, 0.33], [2.4, 0.07]];
    grp.add(castMesh(plateGeo(epShape, 0.025).translate(sx * 0.93, 0, 0), M.p2));
    fwHalf[sx > 0 ? 'L' : 'R'] = grp;
  }
  const epL = fwHalf.L, epR = fwHalf.R, fwFlap = new THREE.Group();
  // --- Arka kanat (2026: aktif flap, kuğu boynu tek direk, kiriş kanat yok)
  const rwEp = [[-1.95, 0.5], [-1.95, 1.0], [-2.1, 1.08], [-2.5, 1.08], [-2.58, 0.5]];
  P2.push(plateGeo(rwEp, 0.025).translate(0.52, 0, 0), plateGeo(rwEp, 0.025).translate(-0.52, 0, 0));
  const rwMain = castMesh(placeGeo(airfoilGeo(0.32, 0.1, 1.02, 0.06), 0, 0.88, -2.05, 0.1), M.p1); body.add(rwMain);
  const rwFlap = new THREE.Group(); rwFlap.position.set(0, 0.95, -2.35); rwFlap.rotation.x = 0.55;
  rwFlap.add(castMesh(airfoilGeo(0.2, 0.09, 1.02, 0.06), M.p2)); body.add(rwFlap);
  CB.push(placeGeo(new THREE.TorusGeometry(0.16, 0.022, 6, 12, Math.PI), 0, 0.88, -2.1, 0, Math.PI / 2, 0));
  CB.push(boxAt(0.05, 0.45, 0.08, 0, 0.55, -2.0));
  // --- Süspansiyon (itme çubuklu)
  const arm = (x1, y1, z1, x2, y2, z2, r = 0.016) => {
    const dx = x2 - x1, dy = y2 - y1, dz = z2 - z1; const l = Math.hypot(dx, dy, dz);
    const g = new THREE.CylinderGeometry(r, r, l, 6); g.rotateZ(Math.PI / 2); g.scale(1, 1, 2.4);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), new THREE.Vector3(dx / l, dy / l, dz / l));
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3((x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2), q, new THREE.Vector3(1, 1, 1))); CB.push(g);
  };
  for (const sx of [-1, 1]) {
    arm(sx * 0.18, 0.46, 1.75, sx * 0.66, 0.48, 1.9); arm(sx * 0.18, 0.46, 2.05, sx * 0.66, 0.48, 1.9);
    arm(sx * 0.14, 0.24, 2.1, sx * 0.66, 0.22, 1.9); arm(sx * 0.14, 0.24, 1.6, sx * 0.66, 0.22, 1.9); arm(sx * 0.66, 0.24, 1.9, sx * 0.22, 0.5, 1.75, 0.012);
    arm(sx * 0.25, 0.48, -1.35, sx * 0.62, 0.46, -1.5); arm(sx * 0.25, 0.24, -1.2, sx * 0.62, 0.22, -1.5); arm(sx * 0.25, 0.24, -1.8, sx * 0.62, 0.22, -1.5);
  }
  const add = (arr, mat) => { if (!arr.length) return; const m = castMesh(mergeGeos(arr), mat); body.add(m); return m; };
  add(P1, M.p1); add(P2, M.p2); add(P3, M.p3); add(CB, S.carbon); add(BK, S.black);
  // --- Pilot
  const suitMat = new THREE.MeshStandardMaterial({ color: lin(team.c1), roughness: 0.75 });
  const gloveMat = new THREE.MeshStandardMaterial({ color: lin('#1b1d21'), roughness: 0.8 });
  const helm = new THREE.Mesh(new THREE.SphereGeometry(0.15, 20, 14), new THREE.MeshStandardMaterial({ map: helmetTexture(drv.helm || ['#eee', '#c00']), roughness: 0.22, metalness: 0.3 }));
  helm.position.set(0, 0.8, 0.02); helm.scale.set(1, 1, 1.12); body.add(helm);
  const visor = new THREE.Mesh(new THREE.SphereGeometry(0.153, 16, 8, Math.PI / 2 - 0.9, 1.8, 1.2, 0.45), S.visor); visor.position.set(0, 0.8, 0.02); visor.scale.set(1, 1, 1.12); body.add(visor);
  const shoulders = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.42, 10), suitMat);
  shoulders.rotation.z = Math.PI / 2; shoulders.position.set(0, 0.57, 0.02); body.add(shoulders);
  // --- 2026 direksiyon: geniş ekran, döner düğmeler, renkli butonlar, kanatçık
  const wheel = new THREE.Group();
  const wb = new THREE.Shape(); wb.moveTo(-0.12, -0.075); wb.lineTo(0.12, -0.075); wb.quadraticCurveTo(0.17, -0.06, 0.17, 0.0); wb.lineTo(0.165, 0.04); wb.quadraticCurveTo(0.15, 0.085, 0.1, 0.085); wb.lineTo(-0.1, 0.085); wb.quadraticCurveTo(-0.15, 0.085, -0.165, 0.04); wb.lineTo(-0.17, 0.0); wb.quadraticCurveTo(-0.17, -0.06, -0.12, -0.075);
  const wg = new THREE.ExtrudeGeometry(wb, { depth: 0.04, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 2 }); wg.translate(0, 0, -0.02);
  wheel.add(new THREE.Mesh(wg, S.carbon));
  const grips = []; const gripMat = new THREE.MeshStandardMaterial({ color: lin('#202226'), roughness: 0.9 });
  for (const sx of [-1, 1]) {
    const gr = new THREE.Mesh(new THREE.CylinderGeometry(0.027, 0.03, 0.14, 12), gripMat); gr.position.set(sx * 0.16, -0.01, -0.008); wheel.add(gr);
    const glove = new THREE.Mesh(new THREE.SphereGeometry(0.047, 12, 10), gloveMat); glove.scale.set(1, 1.35, 1.1); glove.position.set(sx * 0.165, 0.0, -0.035); wheel.add(glove); grips.push(glove);
    const cols = [0xff2d2d, 0xffc400, 0x2b8cff, 0x2bd96b, 0xffffff, 0xff7a00];
    for (let k = 0; k < 6; k++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.012, 10), new THREE.MeshBasicMaterial({ color: cols[k] })); b.rotation.x = Math.PI / 2; b.position.set(sx * (0.075 + (k % 3) * 0.02), -0.035 - Math.floor(k / 3) * 0.022, -0.026); wheel.add(b); }
    for (let k = 0; k < 2; k++) { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.016, 14), new THREE.MeshStandardMaterial({ color: lin('#9aa0a6'), metalness: 0.8, roughness: 0.3 })); r.rotation.x = Math.PI / 2; r.position.set(sx * 0.05 * (k + 1), -0.06, -0.028); wheel.add(r); }
    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.11, 0.006), S.carbon); pad.position.set(sx * 0.13, 0.02, 0.03); wheel.add(pad);
  }
  const disp = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.07), new THREE.MeshBasicMaterial({ color: 0x0b2a1a })); disp.position.set(0, 0.025, -0.027); disp.rotation.y = Math.PI; wheel.add(disp);
  wheel.position.set(0, 0.64, 0.49); wheel.rotation.x = -0.25; body.add(wheel);
  const arms = [];
  for (const sx of [-1, 1]) { const a = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1, 8), suitMat); a.userData.side = sx; body.add(a); arms.push(a); }
  const rain = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.05, 0.03), S.rainOff); rain.position.set(0, 0.36, -2.06); body.add(rain);
  // --- Tekerlekler (18 inç, jant kapaklı)
  const wheels = [];
  const wpos = [[0.8, 1.9, 'F'], [-0.8, 1.9, 'F'], [0.76, -1.5, 'R'], [-0.76, -1.5, 'R']];
  const coverMat = new THREE.MeshStandardMaterial({ map: rimCoverTex(team), roughness: 0.35, metalness: 0.5 });
  for (const [x, z, fr] of wpos) {
    const piv = new THREE.Group(); piv.position.set(x, 0.36, z);
    const spin = new THREE.Group();
    const w = fr === 'F' ? 0.3 : 0.38;
    const tyre = new THREE.Mesh(fr === 'F' ? WS.tyreF : WS.tyreR, WS.rubber); tyre.castShadow = true; spin.add(tyre);
    const stripes = [];
    for (const side of [-1, 1]) {
      const rim = new THREE.Mesh(WS.rimGeo, coverMat); rim.position.x = side * (w / 2 - 0.015); rim.rotation.y = side * Math.PI / 2; spin.add(rim);
      const st = new THREE.Mesh(WS.stripeGeo, WS.stripe.S); st.position.x = side * (w / 2 + 0.002); st.rotation.y = side * Math.PI / 2; spin.add(st); stripes.push(st);
      const lg = new THREE.Mesh(WS.logoGeo, WS.logo); lg.position.x = side * (w / 2 + 0.003); lg.rotation.y = side * Math.PI / 2; spin.add(lg);
    }
    piv.add(spin);
    const duct = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.21, w * 0.55, 14), WS.drum); duct.rotation.z = Math.PI / 2; piv.add(duct);
    root.add(piv); wheels.push({ piv, spin, tyre, stripes, front: fr === 'F' });
  }
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 6.0), S.shadow); sh.rotation.x = -Math.PI / 2; sh.position.y = 0.03; sh.renderOrder = 1; root.add(sh);
  root.userData = { body, wheels, helm, visor, shoulders, wheel, grips, arms, disp, rain, epL, epR, fwFlap, fwFlaps, rwFlap, rwMain, halo, haloThin, shadow: sh, tyre: '' };
  for (const w of wheels) w.base = w.piv.position.clone();
  setCarTyre(root, 'S');
  root.updateMatrixWorld(true); updateArms(root.userData);
  return root;
}

function castMesh(g, m) { const mesh = new THREE.Mesh(g, m); mesh.castShadow = true; mesh.receiveShadow = true; return mesh; }

function setCarTyre(mesh, c) {
  const u = mesh.userData; if (u.tyre === c) return; u.tyre = c; const WS = wheelShared();
  for (const w of u.wheels) {
    w.tyre.material = c === 'W' ? WS.rubberWet : c === 'I' ? WS.rubberInt : WS.rubber;
    for (const s of w.stripes) { s.material = WS.stripe[c]; s.visible = true; }
  }
}

// Oyuncu direksiyon ekranı (2026: vites, hız, batarya, aktif aero, override)
let WHEEL_DISP = null;
function wheelDisplay(car) {
  if (!WHEEL_DISP) {
    const c = makeCanvas(320, 160); const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding;
    WHEEL_DISP = { c, g: c.getContext('2d'), t, mat: new THREE.MeshBasicMaterial({ map: t }), last: 0 };
  }
  const D = WHEEL_DISP; const u = car.mesh.userData;
  if (u.disp.material !== D.mat) u.disp.material = D.mat;
  const now = performance.now(); if (now - D.last < 80) return; D.last = now;
  const g = D.g; const W = 320, H = 160;
  g.fillStyle = '#05080c'; g.fillRect(0, 0, W, H);
  const leds = 15, lit = Math.max(0, Math.min(leds, Math.floor((car.rpm - 9800) / 2500 * leds)));
  for (let k = 0; k < leds; k++) { g.fillStyle = k < lit ? (k < 5 ? '#2bff6a' : k < 10 ? '#ff3020' : '#a64dff') : '#151c24'; g.beginPath(); g.arc(20 + k * 20, 13, 7, 0, 7); g.fill(); }
  g.fillStyle = '#ffffff'; g.font = 'bold 82px "Share Tech Mono", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(car.v < -0.5 ? 'R' : car.gear, 160, 82);
  g.font = 'bold 30px "Share Tech Mono", monospace'; g.textAlign = 'left'; g.fillStyle = '#9fe3ff'; g.fillText(Math.round(Math.abs(car.v) * 3.6), 10, 62);
  g.font = '18px "Share Tech Mono", monospace'; g.fillStyle = '#7e8a96'; g.fillText('KM/S', 12, 88);
  // batarya
  const soc = car.soc ?? 0.5; g.fillStyle = '#16212c'; g.fillRect(222, 44, 86, 22); g.fillStyle = soc > 0.25 ? '#2bd96b' : '#ff3b30'; g.fillRect(224, 46, 82 * soc, 18);
  g.fillStyle = '#d9e2ea'; g.font = '16px "Share Tech Mono", monospace'; g.textAlign = 'right'; g.fillText('ERS ' + Math.round(soc * 100) + '%', 308, 82);
  g.fillStyle = car.drsOpen ? '#2bd96b' : '#26313c'; g.fillRect(10, 112, 92, 26); g.fillStyle = car.drsOpen ? '#04140a' : '#7e8a96'; g.textAlign = 'center'; g.fillText('X-MOD', 56, 126);
  g.fillStyle = car.ovOn ? '#b44dff' : car.drsAvail ? '#ffd23a' : '#26313c'; g.fillRect(114, 112, 92, 26); g.fillStyle = car.ovOn || car.drsAvail ? '#0b0b0b' : '#7e8a96'; g.fillText('OVERRIDE', 160, 126);
  g.fillStyle = '#26313c'; g.fillRect(218, 112, 92, 26); g.fillStyle = '#d9e2ea'; g.fillText(TYRES[car.tyre.c].short + ' ' + Math.round(Math.max(0, 100 - car.tyre.wear * 100)) + '%', 264, 126);
  D.t.needsUpdate = true;
}

const _a1 = new THREE.Vector3(), _a2 = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
function updateArms(u) {
  u.body.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(u.body.matrixWorld).invert();
  for (let k = 0; k < 2; k++) {
    const a = u.arms[k]; const sx = a.userData.side;
    _a1.set(sx * 0.21, 0.6, 0.06);
    u.grips[k].getWorldPosition(_a2); _a2.applyMatrix4(inv);
    const d = _a2.clone().sub(_a1); const l = d.length();
    a.position.copy(_a1).addScaledVector(d, 0.5); a.scale.set(1, l, 1);
    a.quaternion.setFromUnitVectors(_up, d.normalize());
  }
}

// Pit ekibi üyesi (düşük poligon insan): tulum takım rengi, kask
const CREW_GEO = {};
function crewGeos(pose) {
  if (CREW_GEO[pose]) return CREW_GEO[pose];
  const suit = [], dark = [], helm = [];
  const kneel = pose === 'kneel';
  const limb = (r1, r2, x1, y1, z1, x2, y2, z2, arr) => {
    const dx = x2 - x1, dy = y2 - y1, dz = z2 - z1; const l = Math.hypot(dx, dy, dz);
    const g = new THREE.CylinderGeometry(r2, r1, l, 9);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx / l, dy / l, dz / l));
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3((x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2), q, new THREE.Vector3(1, 1, 1))); arr.push(g);
    const j = new THREE.SphereGeometry(r2, 8, 6); j.translate(x2, y2, z2); arr.push(j);
  };
  const hip = kneel ? 0.5 : 0.92;
  if (kneel) {
    limb(0.075, 0.065, 0.11, hip, 0, 0.11, 0.48, 0.42, suit); limb(0.065, 0.055, 0.11, 0.48, 0.42, 0.11, 0.05, 0.42, suit);
    limb(0.075, 0.065, -0.11, hip, 0, -0.11, 0.08, 0.05, suit); limb(0.065, 0.055, -0.11, 0.08, 0.05, -0.11, 0.08, -0.38, suit);
    dark.push(boxAt(0.12, 0.08, 0.24, 0.11, 0.04, 0.5));
  } else {
    for (const sx of [-1, 1]) { limb(0.08, 0.068, sx * 0.11, hip, 0, sx * 0.11, 0.48, 0.02, suit); limb(0.068, 0.055, sx * 0.11, 0.48, 0.02, sx * 0.11, 0.08, 0, suit); dark.push(boxAt(0.12, 0.08, 0.26, sx * 0.11, 0.04, 0.05)); }
  }
  const torso = new THREE.CylinderGeometry(0.19, 0.16, 0.58, 12); torso.scale(1, 1, 0.68); torso.translate(0, hip + 0.31, 0); suit.push(torso);
  const sh = new THREE.SphereGeometry(0.19, 12, 8); sh.scale(1.15, 0.55, 0.7); sh.translate(0, hip + 0.58, 0); suit.push(sh);
  const sy = hip + 0.55;
  for (const sx of [-1, 1]) { limb(0.06, 0.05, sx * 0.23, sy, 0, sx * 0.27, sy - 0.28, 0.2, suit); limb(0.05, 0.045, sx * 0.27, sy - 0.28, 0.2, sx * 0.2, sy - 0.25, 0.46, dark); }
  const neck = new THREE.CylinderGeometry(0.06, 0.07, 0.1, 8); neck.translate(0, sy + 0.08, 0); dark.push(neck);
  const hg = new THREE.SphereGeometry(0.135, 16, 12); hg.scale(1, 1.05, 1.1); hg.translate(0, sy + 0.25, 0); helm.push(hg);
  const vis = new THREE.SphereGeometry(0.138, 14, 6, Math.PI / 2 - 0.85, 1.7, 1.3, 0.5); vis.scale(1, 1.05, 1.1); vis.translate(0, sy + 0.25, 0); dark.push(vis);
  return (CREW_GEO[pose] = { suit: mergeGeos(suit), dark: mergeGeos(dark), helm: mergeGeos(helm) });
}
const CREW_MATS = {};
function crewMats(team) {
  if (CREW_MATS[team.id]) return CREW_MATS[team.id];
  return (CREW_MATS[team.id] = { suit: new THREE.MeshStandardMaterial({ color: lin(team.c1), roughness: 0.8 }), helm: new THREE.MeshStandardMaterial({ color: lin(team.c2), roughness: 0.3, metalness: 0.2 }), dark: new THREE.MeshStandardMaterial({ color: lin('#141518'), roughness: 0.7 }) });
}
function makeCrew(team, pose = 'stand') {
  const g = crewGeos(pose), m = crewMats(team); const grp = new THREE.Group();
  grp.add(castMesh(g.suit, m.suit), castMesh(g.dark, m.dark), castMesh(g.helm, m.helm));
  return grp;
}
