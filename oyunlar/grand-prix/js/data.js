'use strict';
// ---------------------------------------------------------------------------
// Sezon verisi: 2010 grid'i, pistler, puan sistemi, röportaj soruları
// ---------------------------------------------------------------------------

const TEAMS = [
  { id: 'mer', name: 'Mercedes', engine: 'Mercedes', perf: 1.000, c1: '#1a1c1f', c2: '#00d7b6', c3: '#c6cbd0', metal: 0.55, rough: 0.28, drivers: [
    { name: 'George Russell', code: 'RUS', num: 63, sk: 93, helm: ['#0a1a3a', '#00d7b6'] },
    { name: 'Kimi Antonelli', code: 'ANT', num: 12, sk: 88, helm: ['#f5f5f5', '#00a4e4'] }] },
  { id: 'fer', name: 'Ferrari', engine: 'Ferrari', perf: 0.995, c1: '#d40017', c2: '#f4f4f4', c3: '#121212', metal: 0.25, rough: 0.3, drivers: [
    { name: 'Charles Leclerc', code: 'LEC', num: 16, sk: 95, helm: ['#f5f5f5', '#d40017'] },
    { name: 'Lewis Hamilton', code: 'HAM', num: 44, sk: 93, helm: ['#7a2bd6', '#ffd400'] }] },
  { id: 'mcl', name: 'McLaren', engine: 'Mercedes', perf: 0.994, c1: '#ff8000', c2: '#141414', c3: '#47c7fc', metal: 0.2, rough: 0.3, drivers: [
    { name: 'Lando Norris', code: 'NOR', num: 1, sk: 95, helm: ['#d4ff2a', '#121212'] },
    { name: 'Oscar Piastri', code: 'PIA', num: 81, sk: 94, helm: ['#0b2a6b', '#ff8000'] }] },
  { id: 'rbr', name: 'Red Bull Racing', engine: 'Red Bull Ford', perf: 0.988, c1: '#1b2a6b', c2: '#e3132b', c3: '#ffd100', metal: 0.15, rough: 0.55, drivers: [
    { name: 'Max Verstappen', code: 'VER', num: 3, sk: 98, helm: ['#0b1f5c', '#ff6a00'] },
    { name: 'Isack Hadjar', code: 'HAD', num: 6, sk: 87, helm: ['#f5f5f5', '#1b2a6b'] }] },
  { id: 'alp', name: 'Alpine', engine: 'Mercedes', perf: 0.978, c1: '#0a6cd6', c2: '#ff5fb4', c3: '#0b1220', metal: 0.3, rough: 0.3, drivers: [
    { name: 'Pierre Gasly', code: 'GAS', num: 10, sk: 89, helm: ['#0b1f5c', '#f5f5f5'] },
    { name: 'Franco Colapinto', code: 'COL', num: 43, sk: 84, helm: ['#7fc6ff', '#f5f5f5'] }] },
  { id: 'haa', name: 'Haas', engine: 'Ferrari', perf: 0.978, c1: '#f2f2f2', c2: '#d4001a', c3: '#121212', metal: 0.2, rough: 0.35, drivers: [
    { name: 'Esteban Ocon', code: 'OCO', num: 31, sk: 87, helm: ['#f5f5f5', '#0b5bd6'] },
    { name: 'Oliver Bearman', code: 'BEA', num: 87, sk: 87, helm: ['#121212', '#e8e8e8'] }] },
  { id: 'rb', name: 'Racing Bulls', engine: 'Red Bull Ford', perf: 0.976, c1: '#f4f6fa', c2: '#1634cc', c3: '#e3132b', metal: 0.2, rough: 0.35, drivers: [
    { name: 'Liam Lawson', code: 'LAW', num: 30, sk: 85, helm: ['#121212', '#ff8000'] },
    { name: 'Arvid Lindblad', code: 'LIN', num: 41, sk: 83, helm: ['#f5f5f5', '#1634cc'] }] },
  { id: 'wil', name: 'Williams', engine: 'Mercedes', perf: 0.975, c1: '#0d1f4f', c2: '#00a3e0', c3: '#f4f4f4', metal: 0.3, rough: 0.3, drivers: [
    { name: 'Carlos Sainz', code: 'SAI', num: 55, sk: 91, helm: ['#d40017', '#ffd400'] },
    { name: 'Alexander Albon', code: 'ALB', num: 23, sk: 89, helm: ['#0b5bd6', '#ff3b8a'] }] },
  { id: 'aud', name: 'Audi', engine: 'Audi', perf: 0.97, c1: '#bfc4ca', c2: '#121212', c3: '#e10600', metal: 0.75, rough: 0.25, drivers: [
    { name: 'Nico Hülkenberg', code: 'HUL', num: 27, sk: 87, helm: ['#f5f5f5', '#121212'] },
    { name: 'Gabriel Bortoleto', code: 'BOR', num: 5, sk: 85, helm: ['#ffd400', '#00843d'] }] },
  { id: 'ast', name: 'Aston Martin', engine: 'Honda', perf: 0.962, c1: '#03564a', c2: '#cdff00', c3: '#0b0b0b', metal: 0.35, rough: 0.28, drivers: [
    { name: 'Fernando Alonso', code: 'ALO', num: 14, sk: 94, helm: ['#0b1f5c', '#ffd400'] },
    { name: 'Lance Stroll', code: 'STR', num: 18, sk: 82, helm: ['#f5f5f5', '#03564a'] }] },
  { id: 'cad', name: 'Cadillac', engine: 'Ferrari', perf: 0.955, c1: '#0d0d0f', c2: '#f2f2f2', c3: '#b8a46a', metal: 0.4, rough: 0.3, drivers: [
    { name: 'Sergio Pérez', code: 'PER', num: 11, sk: 86, helm: ['#0b2a6b', '#00a650'] },
    { name: 'Valtteri Bottas', code: 'BOT', num: 77, sk: 86, helm: ['#0b5bd6', '#f5f5f5'] }] },
];

// Pist tanımları "kaplumbağa" komutlarıyla: ['S', uzunluk, bitişYüksekliği, etiket]
// düzlük; ['T', açı(+sağ / -sol), yarıçap, bitişYüksekliği, etiket] viraj.
// Kod düzlükleri ayarlayarak pisti kapatır ve gerçek uzunluğa ölçekler.
const TRACKS = [
  { id: 'montreal', name: 'Gilles Villeneuve', gp: 'Kanada Grand Prix', country: 'Kanada', round: 7, date: '24 Mayıs 2026',
    len: 4361, laps: 70, width: 12.5, theme: 'island', pitSide: 1, pitIn: 260, pitOut: 260, wing: 4, rain: 0.25,
    sun: [-0.5, 0.7, 0.4], corners: ['Virage Senna', 'L\'Epingle', 'Şampiyonlar Duvarı'],
    segs: [['S', 300, 0], ['T', -30, 60, 0], ['S', 30, 0], ['T', 170, 16, 1], ['S', 250, 1], ['T', 40, 300, 2], ['S', 200, 2], ['T', -45, 30, 2],
      ['S', 40, 2], ['T', 55, 30, 2], ['S', 350, 1], ['T', 45, 25, 1], ['S', 25, 1], ['T', -45, 25, 1], ['S', 450, 0], ['T', 180, 14, 0],
      ['S', 600, 1], ['T', -20, 400, 1], ['S', 500, 0], ['T', 55, 15, 0], ['S', 15, 0], ['T', -45, 15, 0], ['S', 300, 0]] },
  { id: 'monaco', name: 'Monte Carlo', gp: 'Monako Grand Prix', country: 'Monako', round: 8, date: '7 Haziran 2026',
    len: 3340, laps: 78, width: 10.5, theme: 'city', pitSide: -1, pitIn: 135, pitOut: 210, wing: 11, rain: 0.15,
    sun: [0.55, 0.8, 0.3], corners: ['Sainte Dévote', 'Massenet', 'Casino', 'Mirabeau', 'Grand Hotel', 'Portier', 'Tünel', 'Nouvelle Chicane', 'Tabac', 'Piscine', 'La Rascasse', 'Anthony Noghes'],
    segs: [['S', 220, 0], ['T', 95, 16, 1], ['S', 380, 32], ['T', -15, 200, 35], ['T', -80, 45, 38], ['S', 40, 40], ['T', 90, 22, 40], ['S', 120, 34],
      ['T', 100, 15, 30], ['S', 90, 25], ['T', -180, 10, 20], ['S', 60, 15], ['T', 80, 15, 10], ['S', 70, 5], ['T', 90, 16, 3], ['S', 90, 3, 'tunnel'],
      ['T', 55, 250, 3, 'tunnel'], ['S', 90, 2], ['T', -40, 12, 1], ['S', 10, 1], ['T', 40, 12, 1], ['S', 110, 0], ['T', -60, 40, 0], ['S', 60, 0],
      ['T', -30, 25, 0], ['S', 30, 0], ['T', 30, 25, 0], ['S', 40, 0], ['T', 30, 25, 0], ['S', 25, 0], ['T', -30, 25, 0], ['S', 70, 0], ['T', 100, 12, 0],
      ['S', 40, 0], ['T', 90, 15, 0], ['S', 150, 0]] },
  { id: 'silverstone', name: 'Silverstone', gp: 'Britanya Grand Prix', country: 'Birleşik Krallık', round: 11, date: '5 Temmuz 2026',
    len: 5891, laps: 52, width: 15, theme: 'open', pitSide: -1, pitIn: 380, pitOut: 230, wing: 6, rain: 0.45,
    sun: [0.3, 0.6, -0.7], corners: ['Copse', 'Maggotts', 'Becketts', 'Chapel', 'Stowe', 'Vale', 'Club', 'Abbey', 'Village', 'The Loop', 'Brooklands', 'Luffield', 'Woodcote'],
    segs: [['S', 250, 0], ['T', 90, 80, 0], ['S', 200, 1], ['T', -40, 120, 2], ['T', 70, 60, 2], ['T', -70, 50, 2], ['T', 40, 100, 2], ['S', 800, 1],
      ['T', 100, 70, 0], ['S', 300, -1], ['T', -45, 20, -1], ['S', 30, -1], ['T', 120, 40, 0], ['S', 300, 0], ['T', 60, 80, 0], ['S', 100, 0],
      ['T', -30, 150, 0], ['S', 150, 0], ['T', 100, 25, 0], ['S', 80, 0], ['T', -150, 15, 0], ['S', 60, 0], ['T', -50, 60, 0], ['S', 700, 1],
      ['T', -80, 30, 1], ['S', 30, 1], ['T', 180, 40, 0], ['S', 150, 0], ['T', 60, 120, 0], ['S', 400, 0]] },
  { id: 'spa', name: 'Spa-Francorchamps', gp: 'Belçika Grand Prix', country: 'Belçika', round: 12, date: '19 Temmuz 2026',
    len: 7004, laps: 44, width: 14, theme: 'forest', pitSide: -1, pitIn: 150, pitOut: 220, wing: 4, rain: 0.55,
    sun: [0.6, 0.55, 0.4], corners: ['La Source', 'Eau Rouge', 'Raidillon', 'Kemmel', 'Les Combes', 'Rivage', 'Pouhon', 'Stavelot', 'Blanchimont', 'Bus Stop'],
    segs: [['S', 260, 0], ['T', 170, 15, 0], ['S', 350, -28], ['T', -30, 60, -30], ['T', 50, 70, -12], ['T', -20, 120, 2], ['S', 1200, 15],
      ['T', 60, 30, 18], ['S', 30, 18], ['T', -60, 30, 17], ['S', 150, 14], ['T', 80, 40, 10], ['S', 300, 2], ['T', 150, 20, -8], ['S', 250, -20],
      ['T', -40, 120, -28], ['S', 200, -32], ['T', -100, 90, -40], ['S', 300, -38], ['T', 50, 40, -36], ['S', 40, -36], ['T', -50, 40, -38],
      ['S', 200, -42], ['T', 110, 70, -44], ['S', 500, -38], ['T', 40, 200, -30], ['S', 700, -18], ['T', -50, 300, -8], ['S', 500, -4],
      ['T', 70, 15, -3], ['S', 15, -3], ['T', -70, 15, -2], ['S', 220, 0]] },
  { id: 'monza', name: 'Monza', gp: 'İtalya Grand Prix', country: 'İtalya', round: 15, date: '6 Eylül 2026',
    len: 5793, laps: 53, width: 14, theme: 'park', pitSide: -1, pitIn: 400, pitOut: 450, wing: 1, rain: 0.15,
    sun: [-0.4, 0.75, -0.4], corners: ['Rettifilo', 'Curva Grande', 'Roggia', 'Lesmo 1', 'Lesmo 2', 'Ascari', 'Parabolica'],
    segs: [['S', 600, 0], ['T', 70, 12, 0], ['S', 10, 0], ['T', -70, 12, 0], ['S', 150, 0], ['T', 90, 380, 1], ['S', 450, 2], ['T', -50, 15, 2],
      ['S', 8, 2], ['T', 50, 15, 2], ['S', 250, 3], ['T', 65, 60, 4], ['S', 120, 4], ['T', 70, 55, 4], ['S', 900, 2], ['T', -45, 50, 1],
      ['T', 45, 70, 1], ['T', -45, 60, 1], ['S', 950, 0], ['T', 60, 90, 0], ['T', 120, 200, 0], ['S', 500, 0]] },
  { id: 'interlagos', name: 'Interlagos', gp: 'Brezilya Grand Prix', country: 'Brezilya', round: 21, date: '8 Kasım 2026',
    len: 4309, laps: 71, width: 13, theme: 'hills', pitSide: 1, pitIn: 280, pitOut: 180, wing: 7, rain: 0.4,
    sun: [0.2, 0.8, 0.5], corners: ['Senna S', 'Curva do Sol', 'Descida do Lago', 'Ferradura', 'Pinheirinho', 'Bico de Pato', 'Mergulho', 'Junção'],
    segs: [['S', 200, -6], ['T', -80, 25, -14], ['S', 10, -15], ['T', 60, 30, -16], ['S', 100, -17], ['T', -60, 120, -18], ['S', 650, -20],
      ['T', -110, 60, -28], ['S', 250, -25], ['T', 50, 60, -20], ['S', 60, -18], ['T', 30, 60, -16], ['S', 150, -12], ['T', -90, 25, -10],
      ['S', 120, -12], ['T', 150, 15, -14], ['S', 150, -20], ['T', -90, 50, -26], ['S', 100, -30], ['T', -110, 30, -34], ['S', 300, -25],
      ['T', -110, 250, -10], ['S', 300, 0]] },
  { id: 'istanbul', name: 'Istanbul Park', gp: 'Türkiye Grand Prix', country: 'Türkiye', round: 0, date: 'Bonus pist',
    len: 5338, laps: 58, width: 14, theme: 'dry', pitSide: 1, pitIn: 140, pitOut: 330, wing: 7, rain: 0.1,
    sun: [0.4, 0.75, -0.5], corners: ['Viraj 1', 'Viraj 3', 'Viraj 8 (dört tepeli)', 'Viraj 9', 'Viraj 12'],
    segs: [['S', 400, 0], ['T', -100, 35, -18], ['S', 40, -22], ['T', 45, 40, -24], ['S', 100, -20], ['T', -70, 90, -14], ['S', 250, -10],
      ['T', 80, 30, -8], ['S', 120, -14], ['T', -110, 25, -20], ['S', 200, -15], ['T', -190, 120, -5], ['S', 150, 0], ['T', 100, 30, 2],
      ['S', 150, 4], ['T', -60, 30, 5], ['S', 150, 4], ['T', -30, 300, 2], ['S', 600, -2], ['T', -100, 25, -4], ['S', 100, -3],
      ['T', 50, 20, -2], ['S', 20, -1], ['T', 25, 40, 0], ['S', 150, 0]] }
];

const POINTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];

const TYRES = {
  S: { name: 'Yumuşak', short: 'Y', mu: 1.03, wear: 1.0, color: '#e8202a' },
  M: { name: 'Orta', short: 'O', mu: 1.015, wear: 0.74, color: '#ffd12e' },
  H: { name: 'Sert', short: 'S', mu: 1.0, wear: 0.55, color: '#f2f2f2' },
  I: { name: 'Ara', short: 'A', mu: 0.9, wear: 0.9, color: '#3ec54a' },
  W: { name: 'Yağmur', short: 'YĞ', mu: 0.86, wear: 0.8, color: '#2a7de1' },
};

const SPONSORS = [
  ['KRONOS', 'chronographs', '#0d0d0d', '#e8c25a'], ['VOLTA', 'energy drink', '#ffd400', '#111'], ['NORDLUBE', 'racing oils', '#0b3d91', '#fff'],
  ['AEROTEL', 'mobile network', '#e2001a', '#fff'], ['PIRAMIT', 'bank', '#123', '#7fd1ff'], ['SOLARIS', 'tyres & rubber', '#f6f6f6', '#c00'],
  ['MERIDIAN', 'airlines', '#4b1d6b', '#fff'], ['KUZEY', 'beverages', '#0a6b3b', '#fff'], ['ORBITA', 'logistics', '#ff6a00', '#111'],
  ['TEMPEST', 'fuel', '#1b1b1b', '#33d17a'],
];

const INTERVIEW = [
  { q: 'Bu hafta sonu takımın temposundan memnun musun?', a: [
    ['Araç harika hissettiriyor, podyumu hedefliyoruz.', 2], ['Çalışmamız gereken şeyler var ama doğru yoldayız.', 0], ['Açıkçası mühendislerden daha fazlasını bekliyordum.', -2]] },
  { q: 'Takım arkadaşınla aranızdaki rekabet hakkında ne düşünüyorsun?', a: [
    ['Ona saygı duyuyorum, pistte de temiz yarışıyoruz.', 1], ['Pistte arkadaşlık yok, onu yenmek için buradayım.', 2], ['Bu konuda yorum yapmayacağım.', -1]] },
  { q: 'Yağmur ihtimali stratejinizi nasıl etkiler?', a: [
    ['Yağmur sürpriz yaratır, bize fırsat olabilir.', 1], ['Pit duvarına güveniyorum, doğru kararı verecekler.', 0], ['Kuru bir yarış istiyorum, yağmur piyango.', -1]] },
  { q: 'Lastik aşınması bu pistte ne kadar önemli olacak?', a: [
    ['Lastikleri koruyan kazanır, sabırlı olacağım.', 1], ['Ben atak sürerim, gerekirse fazladan pite gireriz.', 0], ['Bu soruyu mühendisime sorun.', -1]] },
  { q: 'Şampiyonluk yarışında kendini nerede görüyorsun?', a: [
    ['Her yarış bir final, puan toplamaya devam.', 1], ['Bu sezon zirveye oynuyoruz.', 2], ['Henüz söylemek için erken.', 0]] },
  { q: 'Geçen yarıştaki performansını nasıl değerlendiriyorsun?', a: [
    ['Hatalarımdan ders aldım, daha güçlü döneceğim.', 1], ['Aracın limitine kadar zorladım.', 1], ['Şanssızdık, başka söyleyecek bir şey yok.', -1]] },
];

const DIFFICULTY = [
  { id: 'easy', name: 'Kolay', pace: 0.86, flash: 6 },
  { id: 'medium', name: 'Orta', pace: 0.915, flash: 4 },
  { id: 'hard', name: 'Zor', pace: 0.955, flash: 2 },
  { id: 'legend', name: 'Efsane', pace: 0.985, flash: 0 },
];

const RACE_LENGTHS = [
  { id: 'l3', laps: 3, name: '3 tur' }, { id: 'l5', laps: 5, name: '5 tur' }, { id: 'l10', laps: 10, name: '10 tur' },
  { id: 'p25', frac: 0.25, name: '%25 mesafe' }, { id: 'p50', frac: 0.5, name: '%50 mesafe' }, { id: 'p100', frac: 1, name: 'Tam mesafe' },
];
