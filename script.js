// ---------- Plant profiles: ideal ranges ----------
const PLANTS = [
  { name: 'Monstera',    emoji: '🪴', m: [40, 70], t: [18, 29], h: [50, 80], l: [30, 75] },
  { name: 'Basil',       emoji: '🌿', m: [50, 80], t: [18, 30], h: [40, 70], l: [60, 100] },
  { name: 'Snake plant', emoji: '🌵', m: [15, 40], t: [15, 32], h: [30, 60], l: [10, 70] }
];
const MAX = { m: 100, t: 40, h: 100, l: 100 };
const UNIT = { m: '%', t: '°C', h: '%', l: '%' };
const LABEL = { m: 'Soil moisture', t: 'Temperature', h: 'Humidity', l: 'Light' };
const KEYS = ['m', 't', 'h', 'l'];
const ID = { m: 'M', t: 'T', h: 'H', l: 'L' };

const state = PLANTS.map(p => ({ m: (p.m[0] + p.m[1]) / 2, t: 22, h: 55, l: 50, hist: [] }));
let cur = 0, lastLevel = {};

const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ---------- DATA SOURCE ----------
// Simulated sensor feed. To use real hardware, replace getReading()
// with a fetch() to your API, or push values from a WebSocket:
//   const ws = new WebSocket('wss://your-server/plants');
//   ws.onmessage = e => handle(JSON.parse(e.data)); // {plant:0, m:.., t:.., h:.., l:..}
function getReading(i) {
  const s = state[i], r = () => Math.random() - 0.5;
  s.m = clamp(s.m - 0.25 + r() * 1.2, 0, 100);
  s.t = clamp(s.t + r() * 0.6, 10, 40);
  s.h = clamp(s.h + r() * 1.5, 10, 95);
  s.l = clamp(s.l + r() * 6, 0, 100);
  return { m: s.m, t: s.t, h: s.h, l: s.l };
}

// ---------- Health logic ----------
function level(v, [lo, hi]) {
  const pad = (hi - lo) * 0.2;
  if (v < lo - pad || v > hi + pad) return 'bad';
  if (v < lo || v > hi) return 'warn';
  return 'ok';
}
function metricScore(v, [lo, hi]) {
  if (v >= lo && v <= hi) return 1;
  const dist = v < lo ? lo - v : v - hi;
  return Math.max(0, 1 - dist / ((hi - lo) * 0.8));
}

// ---------- Plant tabs ----------
function buildPills() {
  const nav = $('pills');
  nav.innerHTML = '' ;
   PLANTS.forEach((p, i) => {
    const b = document.createElement('button');
    b.className = 'pill';
    b.textContent = p.emoji + ' ' + p.name;
    b.setAttribute('aria-pressed', i === cur);
    b.onclick = () => {
      cur = i;
      [...nav.children].forEach((c, j) => c.setAttribute('aria-pressed', j === i));
      render();
    };
    nav.appendChild(b);
  });
}

// ---------- Update loop ----------
function tick() {
  PLANTS.forEach((p, i) => {
    const d = getReading(i), s = state[i];
    s.hist.push(d);
    if (s.hist.length > 60) s.hist.shift();
    checkAlerts(i, d);
  });
  render();
  $('upd').textContent = 'Updated ' + new Date().toLocaleTimeString();
}

function checkAlerts(i, d) {
  const p = PLANTS[i];
  KEYS.forEach(k => {
    const lv = level(d[k], p[k]), key = i + k;
    if (lv === 'bad' && lastLevel[key] !== 'bad') {
      const dir = d[k] < p[k][0] ? 'too low' : 'too high';
      addAlert(`${p.name}: ${LABEL[k].toLowerCase()} ${dir} (${d[k].toFixed(0)}${UNIT[k]})`, 'bad');
    }
    lastLevel[key] = lv;
  });
}

function addAlert(msg, type = 'info') {
  const ul = $('alerts');
  if (ul.firstElementChild && ul.firstElementChild.classList.contains('empty')) ul.innerHTML = '';
  const li = document.createElement('li');
  li.className = type;
  const t = document.createElement('time');
  t.textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const sp = document.createElement('span');
  sp.textContent = msg;
  li.append(t, sp);
  ul.prepend(li);
}

// ---------- Render ----------
function render() {
  const p = PLANTS[cur], s = state[cur], d = s.hist[s.hist.length - 1];
  if (!d) return;

  const levels = [], scores = [];
  KEYS.forEach(k => {
    const id = ID[k], l = level(d[k], p[k]);
    levels.push(l);
    scores.push(metricScore(d[k], p[k]));
    const card = document.querySelector(`.metric[data-k="${k}"]`);
    card.className = 'card metric ' + l;
    $('v' + id).textContent = d[k].toFixed(k === 't' ? 1 : 0) + UNIT[k];
    $('r' + id).textContent = `Ideal ${p[k][0]}–${p[k][1]}${UNIT[k]}`;
    $('band' + id).style.left = (p[k][0] / MAX[k] * 100) + '%';
    $('band' + id).style.width = ((p[k][1] - p[k][0]) / MAX[k] * 100) + '%';
    $('pin' + id).style.left = (d[k] / MAX[k] * 100) + '%';
  });

  // Overall score + ring
  const score = Math.round(scores.reduce((a, b) => a + b, 0) / scores.length * 100);
  $('score').textContent = score;
  $('ringFg').style.strokeDashoffset = 326.7 * (1 - score / 100);

  const worst = levels.includes('bad') ? 'bad' : levels.includes('warn') ? 'warn' : 'ok';
  const T = {
    ok:   ['Looking happy', 'All readings are in the ideal range.'],
    warn: ['Needs a little care', 'Some readings are drifting out of range.'],
    bad:  ['Needs help now', 'One or more readings are far outside the ideal range.']
  }[worst];
  let hint = '';
  if (level(d.m, p.m) !== 'ok') hint = d.m < p.m[0] ? ' Soil is dry, so water soon.' : ' Soil is too wet, so hold off watering.';
  $('sTitle').textContent = p.emoji + ' ' + p.name + ': ' + T[0];
  $('sText').textContent = T[1] + hint;

  drawChart();
}

// ---------- Chart (smooth lines, retina-sharp) ----------
function drawChart() {
  const cv = $('cv'), dpr = window.devicePixelRatio || 1;
  const W = cv.clientWidth, H = cv.clientHeight;
  if (cv.width !== W * dpr) { cv.width = W * dpr; cv.height = H * dpr; }
  const c = cv.getContext('2d');
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.clearRect(0, 0, W, H);

  const css = getComputedStyle(document.documentElement);
  const line = css.getPropertyValue('--line').trim(), mute = css.getPropertyValue('--mute').trim();
  const L = 30, B = 12, T = 8, h = state[cur].hist;

  c.font = '600 11px Nunito, system-ui'; c.fillStyle = mute; c.lineWidth = 1;
  for (let v = 0; v <= 100; v += 25) {
    const y = H - B - (v / 100) * (H - B - T);
    c.strokeStyle = line; c.beginPath(); c.moveTo(L, y); c.lineTo(W, y); c.stroke();
    c.fillText(v, 2, y + 4);
  }

  const series = [['m', '#4aa3df', 100], ['t', '#f08a3c', 40], ['h', '#9a6ad8', 100]];
  series.forEach(([k, col, max], idx) => {
    const pts = h.map((d, i) => [L + (i / 59) * (W - L), H - B - (d[k] / max) * (H - B - T)]);
    if (pts.length < 2) return;
    const path = () => {
      c.beginPath(); c.moveTo(...pts[0]);
      for (let i = 1; i < pts.length; i++) {
        const mx = (pts[i - 1][0] + pts[i][0]) / 2, my = (pts[i - 1][1] + pts[i][1]) / 2;
        c.quadraticCurveTo(pts[i - 1][0], pts[i - 1][1], mx, my);
      }
      c.lineTo(...pts[pts.length - 1]);
    };
    if (idx === 0) { // soft fill under moisture line
      path(); c.lineTo(pts[pts.length - 1][0], H - B); c.lineTo(pts[0][0], H - B); c.closePath();
      const g = c.createLinearGradient(0, T, 0, H - B);
      g.addColorStop(0, col + '55'); g.addColorStop(1, col + '00');
      c.fillStyle = g; c.fill(); c.fillStyle = mute;
    }
    path(); c.strokeStyle = col; c.lineWidth = 2.5; c.lineJoin = 'round'; c.stroke();
    const last = pts[pts.length - 1];
    c.beginPath(); c.arc(last[0], last[1], 4, 0, 7); c.fillStyle = col; c.fill();
  });
}

// ---------- Events ----------
$('water').addEventListener('click', () => {
  const p = PLANTS[cur];
  state[cur].m = Math.min(100, (p.m[0] + p.m[1]) / 2 + 10);
  addAlert(p.name + ' marked as watered');
  tick();
});
window.addEventListener('resize', drawChart);

// ---------- Start ----------
buildPills();
for (let i = 0; i < 30; i++) PLANTS.forEach((p, j) => state[j].hist.push(getReading(j)));
state[1].m = 48; // Basil starts a little dry so you can see alerts
tick();
setInterval(tick, 2000);
document.getElementById('year').textContent = new Date().getFullYear();
const PLANT_DB = [
  { name:'Monstera', alias:['swiss cheese plant'], wiki:'Monstera deliciosa', emoji:'🪴', m:[40,70], t:[18,29], h:[50,80], l:[30,75],
    water:'When the top 2–3 cm of soil is dry (about every 7–10 days).', light:'Bright, indirect light.', difficulty:'Easy', toxic:'Toxic if eaten', tip:'Give it a moss pole to climb and wipe the leaves now and then.' },
  { name:'Basil', alias:[], wiki:'Basil', emoji:'🌿', m:[50,80], t:[18,30], h:[40,70], l:[60,100],
    water:'Keep soil evenly moist, never soggy.', light:'6+ hours of direct sun.', difficulty:'Easy', toxic:'Generally pet-safe', tip:'Pinch off flower buds so the leaves keep growing.' },
  { name:'Snake plant', alias:['sansevieria','mother in law tongue'], wiki:'Dracaena trifasciata', emoji:'🌵', m:[15,40], t:[15,32], h:[30,60], l:[10,70],
    water:'Every 2–3 weeks. Let soil dry out fully.', light:'Low to bright light.', difficulty:'Very easy', toxic:'Mildly toxic if eaten', tip:'Overwatering is the main way to kill it.' },
  { name:'Aloe vera', alias:['aloe'], wiki:'Aloe vera', emoji:'🌵', m:[10,35], t:[13,30], h:[30,50], l:[60,100],
    water:'Every 2–3 weeks. Soil must dry between waterings.', light:'Bright light, some direct sun.', difficulty:'Easy', toxic:'Mildly toxic to pets', tip:'Use a pot with drainage holes and sandy soil.' },
  { name:'Pothos', alias:['money plant','devils ivy'], wiki:'Epipremnum aureum', emoji:'🍃', m:[35,65], t:[16,30], h:[40,70], l:[20,70],
    water:'When the top 2–3 cm of soil is dry.', light:'Low to bright indirect light.', difficulty:'Very easy', toxic:'Toxic if eaten', tip:'Trim long vines to keep it bushy.' },
  { name:'Peace lily', alias:['spathiphyllum'], wiki:'Spathiphyllum', emoji:'🌼', m:[50,75], t:[18,28], h:[50,80], l:[20,60],
    water:'Keep soil lightly moist. It droops when thirsty.', light:'Low to medium indirect light.', difficulty:'Easy', toxic:'Toxic if eaten', tip:'Brown leaf tips often mean dry air or tap water minerals.' },
  { name:'Spider plant', alias:['chlorophytum'], wiki:'Chlorophytum comosum', emoji:'🌱', m:[35,65], t:[13,27], h:[40,70], l:[30,75],
    water:'When the top of the soil feels dry.', light:'Bright, indirect light.', difficulty:'Very easy', toxic:'Pet-safe', tip:'It grows baby plantlets you can re-pot for free.' },
  { name:'Rubber plant', alias:['ficus elastica'], wiki:'Ficus elastica', emoji:'🪴', m:[35,60], t:[16,28], h:[40,70], l:[40,80],
    water:'When the top 4–5 cm of soil is dry.', light:'Bright, indirect light.', difficulty:'Easy', toxic:'Mildly toxic (sap)', tip:'Wipe the big leaves so they can absorb light.' },
  { name:'ZZ plant', alias:['zamioculcas'], wiki:'Zamioculcas', emoji:'🌿', m:[15,40], t:[15,30], h:[30,60], l:[10,60],
    water:'Every 2–3 weeks. Very drought tolerant.', light:'Low to bright indirect light.', difficulty:'Very easy', toxic:'Toxic if eaten', tip:'Wash your hands after handling it.' },
  { name:'Tulsi', alias:['holy basil'], wiki:'Ocimum tenuiflorum', emoji:'🌿', m:[50,75], t:[20,35], h:[40,70], l:[70,100],
    water:'Keep soil moist but well drained.', light:'Full sun, 5–6 hours.', difficulty:'Easy', toxic:'Generally pet-safe', tip:'Harvest regularly to keep it from going woody.' },
  { name:'Mint', alias:['peppermint','spearmint'], wiki:'Mentha', emoji:'🌿', m:[55,80], t:[15,27], h:[40,70], l:[40,85],
    water:'Keep soil consistently moist.', light:'Partial to full sun.', difficulty:'Very easy', toxic:'Can upset pets in large amounts', tip:'Grow it in its own pot because it spreads fast.' },
  { name:'Jade plant', alias:['crassula'], wiki:'Crassula ovata', emoji:'🪴', m:[10,35], t:[10,27], h:[30,50], l:[60,100],
    water:'Every 2–3 weeks. Let the soil dry out.', light:'Bright light, a few hours of sun.', difficulty:'Easy', toxic:'Mildly toxic to pets', tip:'Wrinkled leaves mean it is thirsty, soft leaves mean too much water.' },
  { name:'Cactus', alias:['cacti'], wiki:'Cactus', emoji:'🌵', m:[5,25], t:[10,35], h:[20,45], l:[70,100],
    water:'Every 3–4 weeks in summer, rarely in winter.', light:'Full sun.', difficulty:'Easy', toxic:'Mostly pet-safe, but spines hurt', tip:'Use gritty cactus soil and a pot with drainage.' },
  { name:'Orchid', alias:['phalaenopsis','moth orchid'], wiki:'Phalaenopsis', emoji:'🌸', m:[40,65], t:[18,28], h:[50,80], l:[30,65],
    water:'About once a week. Let the bark dry slightly.', light:'Bright, indirect light.', difficulty:'Medium', toxic:'Pet-safe', tip:'Water in the morning and never let water sit in the crown.' },
  { name:'Tomato', alias:['tomatoes'], wiki:'Tomato', emoji:'🍅', m:[50,75], t:[18,30], h:[50,75], l:[70,100],
    water:'Deeply, 2–3 times a week. Keep soil evenly moist.', light:'Full sun, 6–8 hours.', difficulty:'Medium', toxic:'Leaves and stems are toxic to pets', tip:'Water the soil, not the leaves, to avoid disease.' }
];
const DEFAULT_PROFILE = { emoji:'🌱', m:[40,70], t:[18,29], h:[40,70], l:[30,75] };

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
}

function findLocal(q) {
  q = q.trim().toLowerCase();
  return PLANT_DB.find(p => p.name.toLowerCase() === q || p.alias.includes(q)) ||
         PLANT_DB.find(p => p.name.toLowerCase().includes(q) || p.alias.some(a => a.includes(q)));
}

async function wikiInfo(title) {
  const url = 'https://en.wikipedia.org/api/rest_v1/page/summary/' + encodeURIComponent(title.replace(/ /g, '_'));
  const r = await fetch(url);
  if (!r.ok) throw new Error('not found');
  const d = await r.json();
  if (d.type === 'disambiguation') throw new Error('ambiguous');
  return d;
}

async function searchPlant() {
  const q = $('plantQ').value.trim();
  if (!q) return;
  const box = $('finderResult');
  box.hidden = false;
  box.replaceChildren(el('p', 'muted', 'Searching…'));

  const local = findLocal(q);
  let info = null;
  try { info = await wikiInfo(local ? local.wiki : q); }
  catch (e) {
    if (!local) { try { info = await wikiInfo(q + ' (plant)'); } catch (e2) {} }
  }
  if (!local && !info) {
    box.replaceChildren(el('p', 'muted', 'No information found. Check the spelling or try the scientific name.'));
    return;
  }
  showResult(local, info, q);
}

function showResult(local, info, q) {
  const box = $('finderResult');
  const name = local ? local.name : (info ? info.title : q);
  box.replaceChildren();

  if (info && info.thumbnail) {
    const img = el('img');
    img.src = info.thumbnail.source;
    img.alt = name;
    box.append(img);
  }

  const body = el('div', 'r-body');
  body.append(el('h4', '', (local ? local.emoji : '🌱') + ' ' + name));
  if (info && info.extract) {
    const t = info.extract.length > 420 ? info.extract.slice(0, 420).trim() + '…' : info.extract;
    body.append(el('p', '', t));
  }

  if (local) {
    const facts = el('ul', 'facts');
    [['💧 Water', local.water], ['☀️ Light', local.light],
     ['🌡️ Temperature', local.t[0] + '–' + local.t[1] + ' °C'],
     ['☁️ Humidity', local.h[0] + '–' + local.h[1] + '%'],
     ['🌱 Soil moisture', local.m[0] + '–' + local.m[1] + '%'],
     ['⭐ Difficulty', local.difficulty], ['🐾 Pets', local.toxic],
     ['💡 Tip', local.tip]
    ].forEach(([k, v]) => {
      const li = el('li');
      li.append(el('b', '', k), document.createTextNode(v));
      facts.append(li);
    });
    body.append(facts);
  } else {
    body.append(el('p', 'muted', 'Detailed care data is not in the list for this plant, so general ranges will be used when you add it.'));
  }

  if (info && info.content_urls && info.content_urls.desktop.page.startsWith('https://en.wikipedia.org/')) {
    const a = el('a', '', 'Read more on Wikipedia');
    a.href = info.content_urls.desktop.page;
    a.target = '_blank';
    a.rel = 'noopener';
    body.append(a);
  }

  const act = el('div', 'r-actions');
  const btn = el('button', 'btn-main', '➕ Add to my monitor');
  btn.onclick = () => addToMonitor(local ? local : { name, ...DEFAULT_PROFILE });
  act.append(btn);
  body.append(act);
  box.append(body);
}

function addToMonitor(p) {
  let i = PLANTS.findIndex(x => x.name.toLowerCase() === p.name.toLowerCase());
  if (i === -1) {
    PLANTS.push({ name: p.name, emoji: p.emoji, m: p.m, t: p.t, h: p.h, l: p.l });
    i = PLANTS.length - 1;
    const mid = r => (r[0] + r[1]) / 2;
    state.push({ m: mid(p.m), t: mid(p.t), h: mid(p.h), l: mid(p.l), hist: [] });
    for (let n = 0; n < 30; n++) state[i].hist.push(getReading(i));
    addAlert(p.name + ' added to your monitor');
  }
  cur = i;
  buildPills();
  render();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

PLANT_DB.forEach(p => { const o = document.createElement('option'); o.value = p.name; $('plantList').append(o); });
$('plantGo').addEventListener('click', searchPlant);
$('plantQ').addEventListener('keydown', e => { if (e.key === 'Enter') searchPlant(); });
function rgb2hsv(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0;
  if (d) {
    if (mx === r) h = ((g - b) / d) % 6;
    else if (mx === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return [h, mx ? d / mx : 0, mx];
}

function scanImage(file) {
  if (!file || !file.type.startsWith('image/')) return;
  const url = URL.createObjectURL(file), img = new Image();
  img.onload = () => { URL.revokeObjectURL(url); analysePhoto(img); };
  img.onerror = () => { URL.revokeObjectURL(url); alert('Could not read that image.'); };
  img.src = url;
  const data = new FormData();
data.append('leaf', file);
fetch('http://localhost:3000/api/upload-leaf', { method: 'POST', body: data })
.then(res => {
    if (!res.ok) throw new Error();
    document.getElementById('saveMsg').textContent = 'Photo saved!';
  })
  .catch(() => {
    document.getElementById('saveMsg').textContent = 'Photo not saved.';
  });
}

function analysePhoto(img) {
  // Shrink the photo so the scan is fast
  const sc = Math.min(1, 260 / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * sc)), h = Math.max(1, Math.round(img.height * sc));
  const cv = $('scanCv');
  cv.width = w; cv.height = h;
  const c = cv.getContext('2d', { willReadFrequently: true });
  c.drawImage(img, 0, 0, w, h);
  const data = c.getImageData(0, 0, w, h), px = data.data;

  // Count green, yellow and brown pixels (greys, whites and shadows are ignored)
  let green = 0, yellow = 0, brown = 0, bright = 0;
  for (let i = 0; i < px.length; i += 4) {
    const [H, S, V] = rgb2hsv(px[i], px[i + 1], px[i + 2]);
    if (S < 0.2 || V < 0.15) continue;
    if (H >= 70 && H <= 170) { green++; bright += V; }
    else if (H >= 42 && H < 70 && S > 0.35) { yellow++; bright += V; px[i] = 245; px[i + 1] = 185; px[i + 2] = 30; }
    else if (H >= 8 && H < 42 && V < 0.8) { brown++; bright += V; px[i] = 226; px[i + 1] = 60; px[i + 2] = 90; }
  }
  c.putImageData(data, 0, 0); // shows yellow / brown areas highlighted

  const plant = green + yellow + brown;
  $('scanOut').hidden = false;
  const notes = $('scanNotes');
  notes.replaceChildren();
  const addNote = t => notes.append(el('li', '', t));

  if (plant / (w * h) < 0.06) {
    $('scanScore').textContent = '–';
    $('scanLabel').textContent = 'Not enough leaf found';
    $('scanBars').replaceChildren();
    addNote('Take a closer photo of a single leaf in daylight, with a plain background.');
    return;
  }

  const pct = n => Math.round(n / plant * 100);
  const pG = pct(green), pY = pct(yellow), pB = pct(brown);
  const score = Math.round(100 * (green + 0.4 * yellow) / plant);
  $('scanScore').textContent = score;
  $('scanLabel').textContent = score >= 80 ? 'Looks healthy' : score >= 55 ? 'Mild stress' : 'Needs attention';

  const bars = $('scanBars');
  bars.replaceChildren();
  [['Healthy green', pG, 'var(--ok)'], ['Yellowing', pY, 'var(--warn)'], ['Brown / dry', pB, 'var(--bad)']]
    .forEach(([name, v, col]) => {
      const row = el('div', 'sbar'), top = el('div', 'row');
      top.append(el('span', '', name), el('span', '', v + '%'));
      const tr = el('div', 'track'), f = el('div', 'sfill');
      f.style.width = v + '%'; f.style.background = col;
      tr.append(f); row.append(top, tr); bars.append(row);
    });

  if (pY > 15) addNote('Yellowing: often overwatering, poor drainage, low light or a nutrient shortage. Check the soil moisture first.');
  if (pB > 12) addNote('Brown or dry patches: often underwatering, hot direct sun, low humidity or fertiliser burn. Trim badly damaged leaves.');
  if (pY <= 15 && pB <= 12) addNote('Leaves look green and even. Keep your current watering and light routine.');
  if (bright / plant < 0.3) addNote('The photo is quite dark. Retake it in daylight for a more reliable result.');

  if (pY > 15 || pB > 12) {
    const d = state[cur].hist[state[cur].hist.length - 1], p = PLANTS[cur];
    if (d && level(d.m, p.m) !== 'ok') {
      addNote(`Your sensor shows soil moisture at ${d.m.toFixed(0)}% (ideal ${p.m[0]}–${p.m[1]}%) for the selected plant, which may be related.`);
    }
  }
}

$('scanFile').addEventListener('change', e => { scanImage(e.target.files[0]); e.target.value = ''; });
