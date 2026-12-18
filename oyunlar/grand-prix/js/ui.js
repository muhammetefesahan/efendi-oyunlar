'use strict';
// ---------------------------------------------------------------------------
// Menüler, kariyer, sonuç ekranları ve HUD yardımcıları
// ---------------------------------------------------------------------------

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const OPT_DEFS = {
  racingLine: { label: 'Yarış çizgisi', sub: 'Fren noktalarını renkle gösterir', vals: [[0, 'Kapalı'], [1, 'Virajlar'], [2, 'Tam']] },
  brakeAssist: { label: 'Fren yardımı', sub: 'Viraj girişinde otomatik fren', vals: [[false, 'Kapalı'], [true, 'Açık']] },
  abs: { label: 'ABS', sub: 'Tekerlek kilitlenmesini önler', vals: [[false, 'Kapalı'], [true, 'Açık']] },
  tc: { label: 'Çekiş kontrolü', sub: 'Patinajı sınırlar', vals: [[0, 'Kapalı'], [1, 'Orta'], [2, 'Tam']] },
  autoGear: { label: 'Vites', vals: [[true, 'Otomatik'], [false, 'Manuel']] },
  steerAssist: { label: 'Direksiyon yardımı', sub: 'Klavyede yumuşak dönüş', vals: [[false, 'Kapalı'], [true, 'Açık']] },
  difficulty: { label: 'Yapay zekâ zorluğu', vals: DIFFICULTY.map((d, i) => [i, d.name]) },
  damage: { label: 'Hasar', vals: [[0, 'Kapalı'], [1, 'Azaltılmış'], [2, 'Tam']] },
  flashback: { label: 'Flashback', sub: 'R ile son saniyeleri geri sar', vals: [[false, 'Kapalı'], [true, 'Açık']] },
  cam: { label: 'Varsayılan kamera', vals: [[0, 'Kokpit (direksiyon)'], [1, 'T-kam'], [2, 'Yakın takip'], [3, 'Uzak takip']] },
  drs: { label: 'Aktif aero', sub: 'Düzlüklerde ön ve arka kanat otomatik açılır (X-modu)', vals: [[false, 'Kapalı'], [true, 'Açık']] },
  quality: { label: 'Grafik kalitesi', sub: 'Gölge, ağaç yoğunluğu, çözünürlük', vals: [[0, 'Düşük'], [1, 'Orta'], [2, 'Yüksek']] },
  mirror: { label: 'Dikiz aynası', sub: 'Kokpit ve T-kam görünümünde', vals: [[false, 'Kapalı'], [true, 'Açık']] },
  units: { label: 'Hız birimi', vals: [['kmh', 'km/s'], ['mph', 'mph']] },
  volume: { label: 'Ses seviyesi', vals: [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1].map(v => [v, Math.round(v * 10) + '/10']) },
  len: { label: 'Yarış uzunluğu', sub: 'Lastik aşınması ve yakıt mesafeye göre ölçeklenir', vals: RACE_LENGTHS.map(r => [r.id, r.name]) },
  weather: { label: 'Hava', vals: [['dry', 'Kuru'], ['wet', 'Yağmurlu'], ['dynamic', 'Dinamik']] },
  grid: { label: 'Grid', sub: 'Sıralama turu ya da hazır başlangıç', vals: [['quali', 'Tek tur sıralama'], ['team', 'Performans sırası'], ['random', 'Rastgele'], ['back', 'En arkadan']] },
  startTyre: { label: 'Başlangıç lastiği', vals: [['S', 'Yumuşak'], ['M', 'Orta'], ['H', 'Sert']] },
  wing: { label: 'Kanat seviyesi', sub: 'Düşük = yüksek son hız, yüksek = viraj tutuşu', vals: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(v => [v, v + ' / 11']) },
};

const UI = {
  root: null, flow: {}, back: null, career: null,
  init() {
    this.root = $('#ui');
    this.root.addEventListener('click', e => this.onClick(e));
    addEventListener('keydown', e => this.onKey(e));
    this.career = store.get('gp2026_career', null);
    this.title();
  },
  show(html, cls = 'dim', back = null, offset = true) {
    SR.offset = offset; updateShowroomOffset();
    this.back = back;
    this.root.innerHTML = `<div class="screen ${cls}">${html}</div>`;
    const f = this.root.querySelector('[autofocus], .mi, .tcard.sel, .team.sel, .btn.go, .opt');
    if (f && !IS_TOUCH) f.focus({ preventScroll: true });
  },
  hide() { this.root.innerHTML = ''; },
  onClick(e) {
    AUDIO.init();
    const dirB = e.target.closest('[data-dir]');
    const opt = e.target.closest('[data-opt]');
    if (opt) { this.cycleOpt(opt, dirB ? +dirB.dataset.dir : 1); return; }
    const a = e.target.closest('[data-act]'); if (!a) return;
    AUDIO.beep(1200, 0.04, 0.06, 'triangle');
    const fn = this.acts[a.dataset.act]; if (fn) fn.call(this, a.dataset.arg, a);
  },
  onKey(e) {
    if (e.target && e.target.tagName === 'INPUT') { if (e.key === 'Enter') { const n = this.root.querySelector('.btn.go'); n && n.click(); } return; }
    const inMenu = APP.state === 'menu' || APP.state === 'results' || (APP.state === 'race' && APP.paused);
    if (!inMenu || !this.root.firstChild) return;
    if (e.code === 'Escape' && APP.state === 'race') return; // pause tuşu game.js'te
    this.navKey(e.code, e);
  },
  navKey(code, e) {
    const items = [...this.root.querySelectorAll('.mi, .btn, .tcard, .team, .seat, .opt, .tabs button, input')].filter(x => x.offsetParent);
    const cur = document.activeElement; let i = items.indexOf(cur);
    const grid = cur && cur.classList.contains('tcard');
    if (code === 'ArrowDown' || code === 'ArrowUp' || (grid && (code === 'ArrowLeft' || code === 'ArrowRight'))) {
      e && e.preventDefault(); const d = code === 'ArrowDown' || code === 'ArrowRight' ? 1 : -1;
      i = i < 0 ? 0 : (i + d + items.length) % items.length; items[i] && items[i].focus(); AUDIO.beep(900, 0.03, 0.04, 'triangle');
      if (items[i] && items[i].classList.contains('team')) items[i].click();
    } else if ((code === 'ArrowLeft' || code === 'ArrowRight') && cur && cur.dataset.opt) {
      e && e.preventDefault(); this.cycleOpt(cur, code === 'ArrowRight' ? 1 : -1);
    } else if (code === 'Enter' || code === 'NumpadEnter') {
      if (cur && items.includes(cur) && !cur.dataset.opt) { e && e.preventDefault(); cur.click(); }
    } else if (code === 'Escape' || code === 'Backspace') {
      if (this.back) { e && e.preventDefault(); this.back(); }
    }
  },
  padNav(gp, prev) {
    const p = i => gp.buttons[i] && gp.buttons[i].pressed && !prev[i];
    if (APP.state === 'race' && !APP.paused) return;
    if (p(12)) this.navKey('ArrowUp'); if (p(13)) this.navKey('ArrowDown'); if (p(14)) this.navKey('ArrowLeft'); if (p(15)) this.navKey('ArrowRight');
    if (p(0)) { const c = document.activeElement; if (c && c.dataset.opt) this.cycleOpt(c, 1); else this.navKey('Enter'); }
    if (p(1)) this.navKey('Escape');
    if (p(9) && APP.state === 'race') togglePause();
  },
  optHTML(key, obj = S) {
    const d = OPT_DEFS[key]; const v = obj[key]; const cur = d.vals.find(x => x[0] === v) || d.vals[0];
    return `<div class="opt" tabindex="0" data-opt="${key}" data-obj="${obj === S ? 'S' : 'F'}"><div class="l">${d.label}${d.sub ? `<small>${d.sub}</small>` : ''}</div>
      <div class="v"><button data-dir="-1" tabindex="-1" aria-label="Önceki">◀</button><span>${cur[1]}</span><button data-dir="1" tabindex="-1" aria-label="Sonraki">▶</button></div></div>`;
  },
  cycleOpt(el, dir) {
    const key = el.dataset.opt; const obj = el.dataset.obj === 'S' ? S : this.flow; const d = OPT_DEFS[key];
    let i = d.vals.findIndex(x => x[0] === obj[key]); if (i < 0) i = 0;
    i = (i + dir + d.vals.length) % d.vals.length; obj[key] = d.vals[i][0];
    el.querySelector('.v span').textContent = d.vals[i][1];
    AUDIO.beep(1000, 0.03, 0.05, 'triangle');
    if (obj === S) {
      saveSettings();
      if (key === 'volume') AUDIO.setVolume(S.volume);
      if (key === 'quality') resize();
      if (R) { R.assists = makeAssists(); if (key === 'cam') { R.camMode = S.cam; W.camPos = null; } }
    }
  },

  // ---------------- Ekranlar
  title() {
    this.show(`<div class="wrap" style="justify-content:flex-end;gap:22px">
      <div class="kicker">2026 Formula 1 sezonundan esinlenen hayran yapımı</div>
      <div class="brand"><span class="gp">Grand Prix</span><span class="yr">2026</span></div>
      <button class="mi" data-act="main" style="width:max-content"><span class="press">${IS_TOUCH ? 'Başlamak için dokun' : 'Başlamak için Enter'}</span></button>
      <p class="foot">22 araç · 11 takım · 7 pist · aktif aero, override, ERS, hasar, kırmızı bayrak, pit ekibi. Klavye, gamepad ve dokunmatik ekran desteklenir.</p></div>`, 'dim', null);
  },
  main() {
    AUDIO.init(); APP.state = 'menu'; showroomCar(S.team, S.seat);
    const c = this.career;
    this.show(`<div class="wrap" style="justify-content:center">
      <div class="kicker">Ana menü</div>
      <div class="brand" style="margin-bottom:10px"><span class="gp" style="font-size:clamp(36px,5vw,58px)">Grand Prix <span style="color:var(--ice)">2026</span></span></div>
      <nav class="menu">
        <button class="mi" data-act="career"><span>Kariyer</span><small>${c ? 'Tur ' + Math.min(c.round + 1, TRACKS.length) + '/' + TRACKS.length + ' · ' + esc(TEAMS[c.team].name) : '7 yarışlık sezon'}</small></button>
        <button class="mi" data-act="quick"><span>Grand Prix</span><small>Tek yarış hafta sonu</small></button>
        <button class="mi" data-act="tt"><span>Zamana karşı</span><small>Hayalet araca karşı</small></button>
        <button class="mi" data-act="settings"><span>Ayarlar</span><small>Yardımlar, grafik, ses</small></button>
        <button class="mi" data-act="controls"><span>Kontroller</span></button>
      </nav>
      <p class="foot">Gayri resmi hayran oyunu. Takım ve pilot adları 2026 sezonuna saygı için kullanılır; resmî logo ya da lisans içermez.</p></div>`, 'dim', () => this.title());
  },
  trackSelect(next, backFn) {
    const sel = this.flow.trackId || S.track;
    const cards = TRACKS.map(t => {
      const rec = store.get('gp2026_tt_' + t.id, null);
      return `<button class="tcard ${t.id === sel ? 'sel' : ''}" data-act="pickTrack" data-arg="${t.id}">
        <span class="rn">${t.round ? 'R' + t.round : 'Bonus'} · ${t.date}</span><canvas width="320" height="200" data-outline="${t.id}"></canvas>
        <b>${t.name}</b><span style="font-size:13px">${t.gp}</span>
        <span class="meta"><span>${(t.len / 1000).toFixed(3)} km · ${t.laps} tur</span><span>${rec ? 'Rekor ' + fmtLap(rec.time) : ''}</span></span></button>`;
    }).join('');
    this.flow._trackNext = next;
    this.show(`<div class="wrap"><div class="head"><h1>Pist seç</h1><div class="btnrow"><button class="btn" data-act="back"><span>Geri</span></button></div></div>
      <div class="grid-tracks">${cards}</div></div>`, 'solid', backFn, false);
    this.root.querySelectorAll('canvas[data-outline]').forEach(cv => drawOutline(cv, TRACKS.find(t => t.id === cv.dataset.outline)));
  },
  teamSelect(next, backFn, title = 'Takım ve koltuk') {
    const f = this.flow; f.teamIdx = f.teamIdx ?? S.team; f.seat = f.seat ?? S.seat; f.name = f.name ?? S.name;
    showroomCar(f.teamIdx, f.seat);
    const team = TEAMS[f.teamIdx];
    const list = TEAMS.map((t, i) => `<button class="team ${i === f.teamIdx ? 'sel' : ''}" data-act="pickTeam" data-arg="${i}"><i class="sw" style="background:linear-gradient(${t.c1} 60%, ${t.c2} 60%)"></i><b>${t.name}</b><span>${t.engine}</span></button>`).join('');
    const perf = Math.round((team.perf - 0.93) / 0.07 * 100);
    this.flow._teamNext = next;
    this.show(`<div class="wrap" style="max-width:560px;margin:0"><div class="head"><h1>${title}</h1><div class="btnrow"><button class="btn" data-act="back"><span>Geri</span></button></div></div>
      <div class="panel"><div class="teams">${list}</div></div>
      <div class="panel" style="display:flex;flex-direction:column;gap:12px">
        <div class="field"><label>Kimin koltuğuna oturuyorsun?</label><div class="seats">${team.drivers.map((d, k) => `<button class="seat ${k === f.seat ? 'sel' : ''}" data-act="pickSeat" data-arg="${k}">#${d.num} ${esc(d.name)}</button>`).join('')}</div></div>
        <div class="field"><label for="pname">Pilot adın</label><input id="pname" maxlength="18" value="${esc(f.name)}"></div>
        <dl class="kv"><dt>Motor</dt><dd>${team.engine}</dd><dt>Araç performansı</dt><dd>${'█'.repeat(Math.max(1, Math.round(perf / 10)))}${'░'.repeat(10 - Math.max(1, Math.round(perf / 10)))} ${perf}</dd></dl>
      </div>
      <div class="btnrow"><button class="btn go" data-act="teamNext"><span>İleri</span></button></div></div>`, 'dim', backFn);
    const inp = $('#pname'); inp.addEventListener('input', () => { f.name = inp.value.trim() || 'Oyuncu'; });
  },
  options(mode, backFn) {
    const f = this.flow;
    for (const k of ['len', 'weather', 'grid', 'difficulty', 'damage']) if (f[k] === undefined) f[k] = S[k];
    if (f.wing === undefined) f.wing = TRACKS.find(t => t.id === f.trackId).wing;
    if (f.startTyre === undefined) f.startTyre = 'S';
    const t = TRACKS.find(x => x.id === f.trackId);
    let rows = '';
    if (mode === 'race') rows = ['len', 'weather', 'grid', 'difficulty', 'damage', 'startTyre', 'wing'].map(k => this.optHTML(k, f)).join('');
    else rows = ['weather', 'wing'].map(k => this.optHTML(k, f)).join('');
    this.show(`<div class="wrap" style="max-width:620px;margin:0"><div class="head"><h1>${mode === 'race' ? 'Hafta sonu ayarları' : 'Zamana karşı'}</h1><div class="btnrow"><button class="btn" data-act="back"><span>Geri</span></button></div></div>
      <div class="kicker">${t.gp} · ${t.name}</div>
      <div class="opts">${rows}</div>
      <div class="btnrow"><button class="btn go" data-act="startQuick" data-arg="${mode}"><span>${mode === 'race' ? 'Hafta sonuna başla' : 'Piste çık'}</span></button></div></div>`, 'dim', backFn);
  },
  settings(backFn) {
    const sec = (t, keys) => `<div class="optsec">${t}</div>` + keys.map(k => this.optHTML(k)).join('');
    this.show(`<div class="wrap" style="max-width:640px;margin:0"><div class="head"><h1>Ayarlar</h1><div class="btnrow"><button class="btn" data-act="back"><span>Geri</span></button></div></div>
      <div class="opts">${sec('Sürüş yardımları', ['racingLine', 'brakeAssist', 'abs', 'tc', 'autoGear', 'steerAssist'])}
      ${sec('Oyun', ['difficulty', 'damage', 'flashback', 'drs', 'cam', 'units'])}${sec('Görüntü ve ses', ['quality', 'mirror', 'volume'])}</div></div>`, 'dim', backFn || (() => this.main()));
  },
  controls(backFn) {
    const k = [['Gaz', 'W / ↑ · RT'], ['Fren', 'S / ↓ / Boşluk · LT'], ['Direksiyon', 'A D / ← → · Sol çubuk'], ['Vites yukarı / aşağı', 'E / Q · RB / LB'],
      ['Kamera değiştir', 'C · Y'], ['Geriye bak', 'B (basılı) · B'], ['Flashback', 'R · X'], ['Override modu', 'F / Sol Shift · A'], ['Pit isteği', 'P · Back'], ['Pit lastiği seç', '1–5'],
      ['ERS modu (şarj/dengeli/atak)', 'M'], ['Sıralama tablosu', 'H'], ['Duraklat', 'Esc · Start']];
    this.show(`<div class="wrap" style="max-width:820px;margin:0"><div class="head"><h1>Kontroller</h1><div class="btnrow"><button class="btn" data-act="back"><span>Geri</span></button></div></div>
      <div class="ctrl">${k.map(([a, b]) => `<div><span>${a}</span><kbd>${b}</kbd></div>`).join('')}</div>
      <p class="tip">Pit yolunda araç otomatik sürülür ve hız sınırlayıcı devreye girer. Kuru bir yarışta 10 tur ve üzerinde iki lastik hamurunu da kullanmak zorunludur; kullanmazsan 25 saniye ceza alırsın. Dokunmatik ekranda alt köşelerdeki düğmeleri kullan.</p></div>`, 'dim', backFn || (() => this.main()));
  },
  loading(cfg) {
    const t = TRACKS.find(x => x.id === cfg.trackId);
    const tips = ['Yarış çizgisi kırmızıya döndüğünde frene bas, yeşilde gaza yüklen.', 'Yağmur başladığında ara lastikler kuru lastiklerden saniyeler kazandırır.', 'Arkasında kaldığın aracın hava boşluğu düzlükte hız kazandırır, virajda tutuşu azaltır.', 'Zengin karışım güç verir ama yakıtı hızlı bitirir.', 'Flashback ile bir hatayı geri alabilirsin; Efsane zorlukta hakkın yok.'];
    this.show(`<div class="loading" style="display:flex;flex-direction:column;flex:1"><div class="kicker">${cfg.mode === 'quali' ? 'Sıralama' : cfg.mode === 'tt' ? 'Zamana karşı' : 'Yarış'} · ${t.round ? 'R' + t.round : 'Bonus'}</div>
      <div class="brand"><span class="gp" style="font-size:clamp(40px,7vw,80px)">${t.name}</span></div><div>${t.gp} · ${t.date}</div>
      <div class="bar"><i></i></div><p class="tip">${tips[(Math.random() * tips.length) | 0]}</p></div>`, 'solid', null, false);
  },
  pause() {
    const r = R;
    this.show(`<div class="wrap" style="justify-content:center"><div class="kicker">Duraklatıldı · ${esc(W.T.def.name)}</div>
      <nav class="menu"><button class="mi" data-act="resume"><span>Devam et</span></button>
      ${r.mode !== 'quali' || true ? `<button class="mi" data-act="restart"><span>Yeniden başlat</span></button>` : ''}
      <button class="mi" data-act="pauseSettings"><span>Ayarlar</span><small>Yardımlar, kamera</small></button>
      <button class="mi" data-act="pauseControls"><span>Kontroller</span></button>
      <button class="mi" data-act="quit"><span>Ana menüye dön</span></button></nav></div>`, 'dim', () => togglePause(), false);
  },
  qualiResults(rows) {
    const me = rows.findIndex(r => r.me) + 1; const pole = rows[0].time;
    const tr = rows.map((r, k) => `<tr class="${r.me ? 'me' : ''}"><td class="n">${k + 1}</td><td><i class="tc" style="background:${r.team.c1}"></i>${esc(r.drv.name)}</td><td>${r.team.name}</td><td class="n">${isFinite(r.time) ? fmtLap(r.time) : 'Zaman yok'}</td><td class="n">${k && isFinite(r.time) ? fmtGap(r.time - pole) : ''}</td></tr>`).join('');
    this.qualiRows = rows;
    this.show(`<div class="wrap"><div class="head"><h1>Sıralama sonuçları</h1><div class="kicker">${esc(W.T.def.gp)}</div></div>
      <div class="cols"><div class="panel tablewrap"><table class="res"><thead><tr><th>Poz</th><th>Pilot</th><th>Takım</th><th>Zaman</th><th>Fark</th></tr></thead><tbody>${tr}</tbody></table></div>
      <div style="display:flex;flex-direction:column;gap:14px"><div class="quote">${me === 1 ? 'Pole pozisyonu! Yarışa en önden başlıyorsun.' : isFinite(rows[me - 1].time) ? `Yarışa ${me}. sıradan başlayacaksın.` : 'Geçerli tur yok, gridin sonundan başlayacaksın.'}</div>
      <div class="btnrow"><button class="btn go" data-act="toRace"><span>Yarışa geç</span></button><button class="btn" data-act="retryQuali"><span>Tekrar dene</span></button></div></div></div></div>`, 'solid', null, false);
  },
  raceResults(res) {
    const pl = res.find(r => r.car.isPlayer);
    const tr = res.map(r => `<tr class="${r.car.isPlayer ? 'me' : ''}"><td class="n">${r.pos}</td><td><i class="tc" style="background:${r.car.team.c1}"></i>${esc(r.car.drv.name)}</td><td>${r.car.team.name}</td>
      <td class="n">${r.gap}${r.rule ? ' *' : ''}${r.penalty ? ' †' : ''}</td><td class="n">${fmtLap(r.best)}</td><td class="n">${r.stops}</td><td class="n">${r.grid}</td><td class="n">${r.pts || ''}</td></tr>`).join('');
    const fl = res.fastest ? `En hızlı tur: ${esc(res.fastest.car.drv.name)} · ${fmtLap(res.fastest.t)}` : '';
    const career = R.cfg.career;
    if (career) this.applyCareerResult(res);
    this.lastRes = res;
    const msg = pl.pos === 1 ? 'Zafer! Podyumun en üst basamağındasın.' : pl.pos <= 3 ? `Podyum! ${pl.pos}. oldun.` : pl.pos <= 10 ? `${pl.pos}. sırada bitirdin ve ${pl.pts} puan aldın.` : `${pl.pos}. sırada bitirdin. Puanlar ilk 10'a veriliyor.`;
    this.show(`<div class="wrap"><div class="head"><h1>Yarış sonucu</h1><div class="kicker">${esc(W.T.def.gp)} · ${R.laps} tur</div></div>
      <div class="quote">${msg}</div>
      <div class="panel tablewrap"><table class="res"><thead><tr><th>Poz</th><th>Pilot</th><th>Takım</th><th>Süre / fark</th><th>En iyi tur</th><th>Pit</th><th>Grid</th><th>Puan</th></tr></thead><tbody>${tr}</tbody></table></div>
      <p class="tip">${fl}${res.some(r => r.rule) ? ' · * İki lastik hamuru kuralı: +25 sn' : ''}${res.some(r => r.penalty) ? ' · † Pist limiti cezası' : ''}</p>
      <div class="btnrow">${career ? `<button class="btn go" data-act="toInterview"><span>Basın toplantısı</span></button>` : `<button class="btn go" data-act="raceAgain"><span>Tekrar yarış</span></button><button class="btn" data-act="quit"><span>Ana menü</span></button>`}</div></div>`, 'solid', null, false);
  },

  // ---------------- Kariyer
  careerHub() {
    const c = this.career; APP.state = 'menu';
    if (c.round >= TRACKS.length) return this.seasonEnd();
    const t = TRACKS[c.round];
    showroomCar(c.team, c.seat);
    const tab = this.flow.tab || 'd';
    this.show(`<div class="wrap"><div class="head"><h1>Kariyer · ${esc(TEAMS[c.team].name)}</h1><div class="btnrow"><button class="btn" data-act="main"><span>Ana menü</span></button></div></div>
      <div class="cols"><div style="display:flex;flex-direction:column;gap:14px">
        <div class="panel"><div class="kicker">Sıradaki yarış · ${c.round + 1}/${TRACKS.length}</div>
          <canvas width="320" height="170" data-outline="${t.id}" style="width:100%;max-width:420px;display:block;margin:8px 0"></canvas>
          <div class="brand"><span class="gp" style="font-size:40px">${t.name}</span></div><div>${t.gp} · ${t.date}</div></div>
        <dl class="kv panel"><dt>Pilot</dt><dd>${esc(c.name)} #${TEAMS[c.team].drivers[c.seat].num}</dd><dt>Basın itibarı</dt><dd>${'█'.repeat(Math.round(c.rep / 10))}${'░'.repeat(10 - Math.round(c.rep / 10))} ${c.rep}</dd>
          <dt>Takım hedefi</dt><dd>${teamGoal(c.team)}</dd><dt>Zorluk</dt><dd>${DIFFICULTY[c.diff].name} · ${RACE_LENGTHS.find(r => r.id === c.len).name}</dd></dl>
        <div class="btnrow"><button class="btn go" data-act="careerWeekend"><span>Hafta sonuna başla</span></button><button class="btn" data-act="careerReset"><span>Kariyeri sıfırla</span></button></div>
        <div id="confirm"></div>
      </div>
      <div class="panel" style="display:flex;flex-direction:column;gap:10px"><div class="tabs"><button class="${tab === 'd' ? 'sel' : ''}" data-act="tab" data-arg="d">Pilotlar</button><button class="${tab === 't' ? 'sel' : ''}" data-act="tab" data-arg="t">Takımlar</button></div>
        <div class="tablewrap">${standingsTable(c, tab)}</div></div></div></div>`, 'solid', () => this.main(), false);
    this.root.querySelectorAll('canvas[data-outline]').forEach(cv => drawOutline(cv, TRACKS.find(x => x.id === cv.dataset.outline)));
  },
  seasonEnd() {
    const c = this.career; const d = driverStandings(c); const me = d.findIndex(x => x.me) + 1; const champ = d[0];
    this.show(`<div class="wrap"><div class="head"><h1>Sezon sonu</h1><div class="btnrow"><button class="btn" data-act="main"><span>Ana menü</span></button></div></div>
      <div class="quote">${me === 1 ? 'Dünya şampiyonusun! 2026 senin yılın oldu.' : `Şampiyon ${esc(champ.name)}. Sen sezonu ${me}. sırada bitirdin.`}</div>
      <div class="panel tablewrap">${standingsTable(c, 'd')}</div>
      <div class="btnrow"><button class="btn go" data-act="careerNew"><span>Yeni kariyer</span></button></div></div>`, 'solid', () => this.main(), false);
  },
  interview() {
    const q = INTERVIEW[(Math.random() * INTERVIEW.length) | 0]; this.flow.q = q;
    this.show(`<div class="wrap" style="justify-content:center"><div class="kicker">Basın toplantısı · paddock</div>
      <div class="quote">“${q.q}”</div>
      <div class="answers">${q.a.map((a, k) => `<button class="mi" data-act="answer" data-arg="${k}"><span>${a[0]}</span></button>`).join('')}</div></div>`, 'dim', null);
  },
  applyCareerResult(res) {
    const c = this.career; if (c.applied === c.round) return; c.applied = c.round;
    for (const r of res) {
      const key = r.car.teamIdx + '-' + r.car.seat; c.dPts[key] = (c.dPts[key] || 0) + r.pts; c.tPts[r.car.team.id] = (c.tPts[r.car.team.id] || 0) + r.pts;
      c.wins = c.wins || {}; if (r.pos === 1) c.wins[key] = (c.wins[key] || 0) + 1;
    }
    c.history.push({ track: TRACKS[c.round].id, pos: res.find(r => r.car.isPlayer).pos });
    store.set('gp2026_career', c);
  },

  // ---------------- Eylemler
  acts: {
    main() { this.flow = {}; this.main(); },
    back() { this.back && this.back(); },
    quick() { this.flow = { mode: 'race' }; this.trackSelect('team', () => this.main()); },
    tt() { this.flow = { mode: 'tt' }; this.trackSelect('team', () => this.main()); },
    settings() { this.settings(); },
    controls() { this.controls(); },
    career() { if (this.career) this.careerHub(); else this.acts.careerNew.call(this); },
    careerNew() { this.flow = { mode: 'career' }; this.teamSelect('careerOpts', () => this.main(), 'Kariyer · takım seç'); },
    pickTrack(id) {
      this.flow.trackId = id; S.track = id; saveSettings();
      const mode = this.flow.mode; this.teamSelect('opts', () => this.trackSelect('team', () => this.main()));
    },
    pickTeam(i) {
      const f = this.flow; const ni = +i; if (f.teamIdx !== ni) f.seat = 0; f.teamIdx = ni; showroomCar(f.teamIdx, f.seat);
      const focusIdx = ni; const next = f._teamNext; const back = this.back;
      this.teamSelect(next, back, f.mode === 'career' ? 'Kariyer · takım seç' : 'Takım ve koltuk');
      const el = this.root.querySelectorAll('.team')[focusIdx]; el && el.focus({ preventScroll: false });
    },
    pickSeat(k) { this.flow.seat = +k; showroomCar(this.flow.teamIdx, this.flow.seat); this.root.querySelectorAll('.seat').forEach((s, i) => s.classList.toggle('sel', i === +k)); },
    teamNext() {
      const f = this.flow; S.team = f.teamIdx; S.seat = f.seat; S.name = f.name || 'Oyuncu'; saveSettings();
      if (f.mode === 'career') return this.careerOptions();
      this.options(f.mode === 'tt' ? 'tt' : 'race', () => this.teamSelect('opts', () => this.trackSelect('team', () => this.main())));
    },
    startQuick(mode) {
      const f = this.flow;
      for (const k of ['len', 'weather', 'grid', 'difficulty', 'damage']) if (f[k] !== undefined && mode === 'race') S[k] = f[k];
      saveSettings();
      const base = { trackId: f.trackId, teamIdx: f.teamIdx, seat: f.seat, name: f.name || S.name, len: f.len, weather: f.weather, grid: f.grid, diff: f.difficulty, damage: f.damage, wing: f.wing, startTyre: f.startTyre };
      if (mode === 'tt') return startSession({ ...base, mode: 'tt' });
      this.raceCfg = { ...base, mode: 'race' };
      if (f.grid === 'quali') startSession({ ...base, mode: 'quali' }); else startSession(this.raceCfg);
    },
    careerStart() {
      const f = this.flow;
      this.career = { team: f.teamIdx, seat: f.seat, name: f.name || 'Oyuncu', len: f.len, diff: f.difficulty, round: 0, rep: 50, dPts: {}, tPts: {}, history: [], applied: -1 };
      store.set('gp2026_career', this.career); this.flow = {}; this.careerHub();
    },
    careerWeekend() {
      const c = this.career; const t = TRACKS[c.round];
      const base = { trackId: t.id, teamIdx: c.team, seat: c.seat, name: c.name, len: c.len, weather: 'dynamic', diff: c.diff, damage: S.damage, wing: t.wing, startTyre: 'S', career: true };
      this.raceCfg = { ...base, mode: 'race' };
      startSession({ ...base, mode: 'quali' });
    },
    careerReset(arg) {
      const box = $('#confirm');
      if (arg !== 'yes') { box.innerHTML = `<div class="panel" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><span>Tüm kariyer ilerlemesi silinsin mi?</span><button class="btn" data-act="careerReset" data-arg="yes"><span>Evet, sil</span></button></div>`; return; }
      store.del('gp2026_career'); this.career = null; this.main();
    },
    tab(t) { this.flow.tab = t; this.careerHub(); },
    resume() { togglePause(); },
    restart() { restartSession(); },
    pauseSettings() { this.settings(() => this.pause()); },
    pauseControls() { this.controls(() => this.pause()); },
    quit() { quitToMenu(); this.flow = {}; this.main(); },
    toRace() {
      const rows = this.qualiRows; const order = rows.map(r => r.key);
      const pk = rows.find(r => r.me).key;
      if (!isFinite(rows.find(r => r.me).time)) { order.splice(order.indexOf(pk), 1); order.push(pk); }
      startSession({ ...this.raceCfg, gridOrder: order });
    },
    retryQuali() { startSession({ ...this.raceCfg, mode: 'quali' }); },
    raceAgain() { startSession({ ...R.cfg }); },
    toInterview() { quitToMenu(); this.interview(); },
    answer(k) {
      const c = this.career; const a = this.flow.q.a[+k]; c.rep = clamp(c.rep + a[1] * 4 + (this.lastRes && this.lastRes.find(r => r.car.isPlayer).pos <= 3 ? 4 : 0), 0, 100);
      c.round++; store.set('gp2026_career', c); this.flow = {}; this.careerHub();
    },
  },
  careerOptions() {
    const f = this.flow; f.len = f.len ?? S.len; f.difficulty = f.difficulty ?? S.difficulty;
    this.show(`<div class="wrap" style="max-width:620px;margin:0"><div class="head"><h1>Kariyer ayarları</h1><div class="btnrow"><button class="btn" data-act="back"><span>Geri</span></button></div></div>
      <div class="opts">${this.optHTML('len', f)}${this.optHTML('difficulty', f)}</div>
      <p class="tip">Her hafta sonu tek turluk bir sıralama ve yarıştan oluşur. Hava durumu pistin iklimine göre değişir. Yarış sonrası basın toplantısı itibarını etkiler.</p>
      <div class="btnrow"><button class="btn go" data-act="careerStart"><span>Sezona başla</span></button></div></div>`, 'dim', () => this.teamSelect('careerOpts', () => this.main(), 'Kariyer · takım seç'));
  },

  // ---------------- Kırmızı bayrak yayını
  news(on) {
    $('#h-news').hidden = !on;
    if (on) {
      const T = W.T; $('#nw-tick').textContent = `KIRMIZI BAYRAK · ${T.def.gp.toUpperCase()} · PİST TEMİZLENİYOR · TAKIMLARA ONARIM İZNİ VERİLDİ · DURAN START İLE YENİDEN BAŞLAYACAK · ${R.player.drv.name.toUpperCase()} MEDİKAL MERKEZDE KONTROL EDİLDİ · `;
      $('#nw-next').onclick = () => nextNewsLine();
    }
  },
  newsLine(text, idx, n) { this.nwText = text; this.nwStart = performance.now(); $('#nw-prog').textContent = (idx + 1) + ' / ' + n; },
  drawPresenter(t, talking) {
    const el = $('#nw-line'); const n = Math.min(this.nwText.length, Math.floor((performance.now() - this.nwStart) / 1000 * 30));
    if (el.textContent.length !== n) el.textContent = this.nwText.slice(0, n);
    const cv = $('#nw-cv'); const g = cv.getContext('2d'); const w = cv.width, h = cv.height;
    // stüdyo
    const bg = g.createLinearGradient(0, 0, w, h); bg.addColorStop(0, '#0d2a6b'); bg.addColorStop(1, '#050b1f'); g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(80,160,255,0.12)'; for (let k = 0; k < 6; k++) g.fillRect(k * 72 + ((t * 8) % 72) - 40, 0, 26, h);
    g.fillStyle = '#0a1430'; g.fillRect(250, 30, 130, 90); g.fillStyle = '#d40017'; g.fillRect(256, 36, 118, 78);
    g.fillStyle = '#fff'; g.font = 'italic 900 22px "Saira Condensed", Impact, sans-serif'; g.textAlign = 'center'; g.fillText('KIRMIZI', 315, 70); g.fillText('BAYRAK', 315, 94);
    const bob = Math.sin(t * 1.3) * 2, cx = 160, hy = 118 + bob;
    // gövde / takım elbise
    g.fillStyle = '#1b2333'; g.beginPath(); g.moveTo(40, h); g.quadraticCurveTo(52, 206 + bob, 108, 196 + bob); g.lineTo(212, 196 + bob); g.quadraticCurveTo(268, 206 + bob, 280, h); g.fill();
    g.fillStyle = '#f2f4f7'; g.beginPath(); g.moveTo(138, 196 + bob); g.lineTo(182, 196 + bob); g.lineTo(160, 262 + bob); g.fill();
    g.fillStyle = '#b3121f'; g.beginPath(); g.moveTo(154, 200 + bob); g.lineTo(166, 200 + bob); g.lineTo(170, 250 + bob); g.lineTo(160, 262 + bob); g.lineTo(150, 250 + bob); g.fill();
    g.fillStyle = '#121822'; g.beginPath(); g.moveTo(108, 196 + bob); g.lineTo(138, 196 + bob); g.lineTo(152, 240 + bob); g.fill(); g.beginPath(); g.moveTo(212, 196 + bob); g.lineTo(182, 196 + bob); g.lineTo(168, 240 + bob); g.fill();
    // boyun, kafa
    g.fillStyle = '#d29a74'; g.fillRect(146, 160 + bob, 28, 40);
    g.fillStyle = '#e2ad86'; g.beginPath(); g.ellipse(cx, hy, 42, 52, 0, 0, 7); g.fill();
    g.beginPath(); g.ellipse(cx - 42, hy + 4, 7, 12, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(cx + 42, hy + 4, 7, 12, 0, 0, 7); g.fill();
    g.fillStyle = '#3a2618'; g.beginPath(); g.ellipse(cx, hy - 34, 44, 24, 0, Math.PI, 0); g.fill(); g.fillRect(cx - 44, hy - 36, 10, 26); g.fillRect(cx + 34, hy - 36, 10, 26);
    g.fillStyle = '#8a6a55'; g.globalAlpha = 0.35; g.beginPath(); g.ellipse(cx, hy + 30, 30, 18, 0, 0, Math.PI); g.fill(); g.globalAlpha = 1;
    // kaşlar, gözler
    g.strokeStyle = '#2a1a10'; g.lineWidth = 4; g.lineCap = 'round';
    g.beginPath(); g.moveTo(cx - 28, hy - 16); g.lineTo(cx - 10, hy - 18); g.stroke(); g.beginPath(); g.moveTo(cx + 10, hy - 18); g.lineTo(cx + 28, hy - 16); g.stroke();
    const blink = (t % 3.7) < 0.13;
    for (const sx of [-1, 1]) {
      if (blink) { g.strokeStyle = '#2a1a10'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(cx + sx * 25, hy - 4); g.lineTo(cx + sx * 11, hy - 4); g.stroke(); }
      else { g.fillStyle = '#fff'; g.beginPath(); g.ellipse(cx + sx * 18, hy - 4, 9, 6, 0, 0, 7); g.fill(); g.fillStyle = '#3b2a1e'; g.beginPath(); g.arc(cx + sx * 18 + Math.sin(t * 0.7) * 1.5, hy - 4, 4, 0, 7); g.fill(); }
    }
    g.strokeStyle = '#b07e5e'; g.lineWidth = 3; g.beginPath(); g.moveTo(cx, hy - 2); g.lineTo(cx - 5, hy + 16); g.lineTo(cx + 3, hy + 18); g.stroke();
    // ağız
    const open = talking ? 3 + 8 * Math.abs(Math.sin(t * 13)) * (0.6 + 0.4 * Math.sin(t * 3.3)) : 1.5;
    g.fillStyle = '#7a2b2b'; g.beginPath(); g.ellipse(cx, hy + 31, 13, open, 0, 0, 7); g.fill();
    if (open > 4) { g.fillStyle = '#f4f4f4'; g.fillRect(cx - 9, hy + 31 - open + 1, 18, 3); }
    // masa
    const dg = g.createLinearGradient(0, 232, 0, h); dg.addColorStop(0, '#d9dee6'); dg.addColorStop(1, '#8b93a0'); g.fillStyle = dg; g.fillRect(0, 238, w, h - 238);
    g.fillStyle = '#d40017'; g.fillRect(0, 238, w, 6);
    g.fillStyle = '#0d2a6b'; g.font = 'italic 900 28px "Saira Condensed", Impact, sans-serif'; g.textAlign = 'left'; g.fillText('GP HABER', 18, 282);
    g.fillStyle = '#d40017'; g.fillRect(14, 12, 64, 24); g.fillStyle = '#fff'; g.font = 'bold 15px Arial'; g.fillText('● CANLI', 20, 29);
  },

  // ---------------- HUD yardımcıları
  hudSetup() {
    for (let k = 0; k < 3; k++) $('#ht-s' + k).className = '';
    $('#h-tower').hidden = R.mode !== 'race' || VW < 720; $('#h-pit').hidden = true; $('#h-flash').hidden = true;
    $('#h-msg').innerHTML = ''; MSG.t = 0;
    if (R.mode === 'quali') showMsg('Sıralama turu', 'Çizgiyi geçince zaman başlar · pist dışına çıkma', 3);
    else if (R.mode === 'tt') showMsg('Zamana karşı', R.ghost ? 'Rekor: ' + fmtLap(R.ghost.time) + ' · hayalet aktif' : 'İlk turunu at, hayaletin kaydedilecek', 3);
    else showMsg(W.T.def.gp, R.laps + ' tur · ' + (R.wet > 0.2 ? 'ıslak pist' : 'kuru pist'), 2.5);
  },
  tower() {
    const el = $('#h-tower'); if (el.hidden) return;
    const o = R.order; const me = o.indexOf(R.player); const lead = o[0];
    const idx = new Set([0, 1, 2]); for (let k = me - 2; k <= me + 2; k++) if (k >= 0 && k < o.length) idx.add(k);
    const L = W.T.L;
    el.innerHTML = [...idx].sort((a, b) => a - b).map(k => {
      const c = o[k]; let g = '';
      if (k === 0) g = c.finished ? 'BİTİŞ' : 'Lider';
      else if (c.pit) g = 'PİT';
      else { const lapsDown = Math.floor((lead.p - c.p) / L); if (lapsDown >= 1 && !c.finished) g = '+' + lapsDown + ' TUR'; else { const gp = gapTo(c, lead); g = gp === null ? '' : '+' + gp.toFixed(1); } }
      return `<div class="${c.isPlayer ? 'me' : ''}"><span class="pp">${k + 1}</span><i style="background:${c.team.c1}"></i><span class="c">${esc(c.drv.code)}</span><span class="g">${g}</span></div>`;
    }).join('');
  },
  sector(k, cls) {
    if (k === 0) for (let j = 1; j < 3; j++) $('#ht-s' + j).className = '';
    $('#ht-s' + k).className = cls;
  },
  lapDone(lt, valid, pb) {
    if (R.mode === 'quali') { showMsg(valid ? fmtLap(lt) : 'Tur geçersiz', valid ? 'Sıralama turu tamamlandı' : 'Pist limitleri aşıldı', 3); return; }
    showMsg(fmtLap(lt), !valid ? 'Geçersiz tur' : pb ? 'Kişisel en iyi tur' : 'Tur zamanı', 2.2);
  },
  pitPanel() {
    const pl = R.player; const el = $('#h-pit'); el.hidden = !pl.pitReq;
    if (!pl.pitReq) return;
    $('#hpit-cs').innerHTML = ['S', 'M', 'H', 'I', 'W'].map((c, k) => `<span class="${pl.pitTyre === c ? 'sel' : ''}"><b>${k + 1}</b>${TYRES[c].name}</span>`).join('');
  },
  lights(n) {
    const el = $('#h-lights'); el.querySelectorAll('i').forEach((i, k) => i.classList.toggle('on', k < n));
    if (n === 0) setTimeout(() => { if (R && R.phase === 'race') el.hidden = true; }, 900);
  },
};

function teamGoal(ti) {
  const p = TEAMS[ti].perf; return p >= 0.99 ? 'Şampiyonluk' : p >= 0.98 ? 'Podyumlar' : p >= 0.97 ? 'Düzenli puan' : p >= 0.96 ? 'Ara sıra puan' : 'Yeni takımların en iyisi ol';
}
function driverStandings(c) {
  const rows = [];
  TEAMS.forEach((t, ti) => t.drivers.forEach((d, si) => {
    const key = ti + '-' + si; const me = ti === c.team && si === c.seat;
    rows.push({ key, name: me ? c.name : d.name, team: t, pts: c.dPts[key] || 0, wins: (c.wins || {})[key] || 0, me });
  }));
  return rows.sort((a, b) => b.pts - a.pts || b.wins - a.wins);
}
function standingsTable(c, tab) {
  if (tab === 't') {
    const rows = TEAMS.map(t => ({ t, pts: c.tPts[t.id] || 0 })).sort((a, b) => b.pts - a.pts);
    return `<table class="res"><thead><tr><th>Poz</th><th>Takım</th><th>Puan</th></tr></thead><tbody>${rows.map((r, k) => `<tr class="${TEAMS[c.team] === r.t ? 'me' : ''}"><td class="n">${k + 1}</td><td><i class="tc" style="background:${r.t.c1}"></i>${r.t.name}</td><td class="n">${r.pts}</td></tr>`).join('')}</tbody></table>`;
  }
  const rows = driverStandings(c);
  return `<table class="res"><thead><tr><th>Poz</th><th>Pilot</th><th>Takım</th><th>Gal.</th><th>Puan</th></tr></thead><tbody>${rows.map((r, k) => `<tr class="${r.me ? 'me' : ''}"><td class="n">${k + 1}</td><td><i class="tc" style="background:${r.team.c1}"></i>${esc(r.name)}</td><td>${r.team.name}</td><td class="n">${r.wins || ''}</td><td class="n">${r.pts}</td></tr>`).join('')}</tbody></table>`;
}

const OUTLINE_CACHE = {};
function drawOutline(cv, def) {
  if (!OUTLINE_CACHE[def.id]) OUTLINE_CACHE[def.id] = closeTrack(def);
  const pts = OUTLINE_CACHE[def.id]; const g = cv.getContext('2d'); const w = cv.width, h = cv.height;
  let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9; for (const p of pts) { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z); }
  const pad = 16; const sc = Math.min((w - pad * 2) / (maxX - minX), (h - pad * 2) / (maxZ - minZ));
  const ox = (w - (maxX - minX) * sc) / 2, oz = (h - (maxZ - minZ) * sc) / 2;
  const m = p => [w - (ox + (p.x - minX) * sc), oz + (maxZ - p.z) * sc];
  g.clearRect(0, 0, w, h); g.lineJoin = 'round'; g.lineCap = 'round';
  g.beginPath(); pts.forEach((p, i) => { const [x, y] = m(p); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.closePath();
  g.strokeStyle = 'rgba(92,200,255,0.25)'; g.lineWidth = 10; g.stroke(); g.strokeStyle = '#eef2f6'; g.lineWidth = 3.5; g.stroke();
  const [sx, sy] = m(pts[0]); g.fillStyle = '#ff3b30'; g.beginPath(); g.arc(sx, sy, 5, 0, 7); g.fill();
}

boot();
