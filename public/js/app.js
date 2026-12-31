// Ties everything together: the opening, search, filters, the year slider, places, and moving between screens.
import { POWERS } from '../data/powers.js';
import { ITEMS } from '../data/items.js';
import { createMap, icon } from './map.js';
import { createFx } from './fx.js';
import { createFilm } from './film.js';
import { createCouncil } from './council.js';
import { createPhoto } from './photo.js';
import { createClash } from './clash.js';
import { fetchHistory, fetchPicture, locate, store, esc, yearText, calm } from './api.js';

const $ = s => document.querySelector(s);
const items = [...POWERS, ...ITEMS, ...store.get('pins', [])];
const heldBy = await (await fetch('data/held.json')).json().catch(() => ({}));
const story = $('#story'), masthead = $('#masthead');
const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f’‘']/g, '').toLowerCase();
let place = null, history = null, filter = 'power', worldYear = null, worldLands = null;

function toast(text) { const el = $('#toast'); el.textContent = text; el.classList.add('on'); clearTimeout(toast.timer); toast.timer = setTimeout(() => el.classList.remove('on'), 7000); }

const map = await createMap({ canvas: $('#map'), overlay: $('#lands'), layer: $('#markers'), items, onOpen: open });
const fx = createFx({ root: $('#fx'), stage: $('#stage'), shade: $('#shade'), map });
const film = createFilm({ panel: $('#power'), life: $('#life'), curtain: $('#curtain'), map, fx, onClose: home, onToast: toast, onSave: (p, s, l) => { film.pauseForCouncil(); council.open(p, s, l); }, onFight: p => openClash(p) });
const council = createCouncil({ root: $('#council'), onToast: toast, onBack() { council.close(); film.resume(); }, onMap(b) { council.close(); film.imagine(b); } });
const clash = createClash({ root: $('#clash'), panel: $('#war'), map, fx, onToast: toast, onHome: home, onMap() {
  film.hide(); document.body.classList.add('in-power', 'in-war');
  map.setInset(phone() ? { bottom: innerHeight * .5 } : { left: 440, bottom: 16 }); map.select(null); map.hideMarks(true);
} });
$('#to-clash').addEventListener('click', () => openClash());
const photo = createPhoto({ dialog: $('#photo'), onFound: addMark });

/* ---------- Moving between screens ---------- */
const phone = () => innerWidth < 760;
const link = id => window.history.replaceState(null, '', id ? '#' + id : location.pathname);

function open(item) { item.kind === 'power' ? openPower(item) : openPlace(item); }

function openPower(p) {
  closePlace(); council.close(); clash.close(); document.body.classList.remove('in-war'); document.body.classList.add('in-power'); map.select(null);
  map.setInset(phone() ? { bottom: innerHeight * .56 } : { left: 400, bottom: 112 });
  // While an empire is open, the map shows the places that stood on its land.
  map.setFilter(i => i.kind !== 'power' && (heldBy[i.id] || [i.power]).includes(p.id));
  link(p.id); film.open(p);
}
function openClash(p) { film.hide(); link(''); clash.open(p); }
function home() {
  closePlace(); council.close(); clash.close(); film.hide(); document.body.classList.remove('in-power', 'in-war');
  map.setInset({}); map.select(null); applyFilter(); map.goHome(); link('');
}

/* ---------- A place or a painting ---------- */
function openPlace(item) {
  if (film.power && document.body.classList.contains('in-power')) { film.hide(); document.body.classList.remove('in-power'); applyFilter(); }
  place = item; history = store.get('history.' + item.id, null);
  document.body.classList.add('reading'); story.hidden = false;
  map.setInset(phone() ? { bottom: innerHeight * .6 } : { right: 480 });
  map.select(item); link(item.id); drawPlace(); story.scrollTop = 0; story.focus({ preventScroll: true }); showPicture(item);
  if (!history) loadHistory(item);
}
function closePlace() { if (!place) return; story.hidden = true; place = null; document.body.classList.remove('reading'); }

async function loadHistory(item) {
  try { const h = await fetchHistory(item); store.set('history.' + item.id, h); if (place === item) { history = h; drawPlace(); showPicture(item); } }
  catch (e) { if (place === item) story.querySelector('.body').innerHTML = `<div class="trouble"><p>${esc(e.message)}</p><button class="go" data-retry>Try again</button></div>`; }
}
const pictures = new Map();
async function showPicture(item) {
  if (!pictures.has(item.id)) pictures.set(item.id, await fetchPicture(item.wiki));
  const src = pictures.get(item.id), box = story.querySelector('figure');
  if (place !== item || !box || box.querySelector('img')) return;
  if (!src) return box.classList.add('empty');
  const img = new Image(); img.alt = item.name; img.src = src; img.onload = () => box.classList.add('ready'); img.onerror = () => box.classList.add('empty'); box.append(img);
}
function drawPlace() {
  const i = place, powers = (heldBy[i.id] || (i.power ? [i.power] : [])).map(id => POWERS.find(p => p.id === id)).filter(Boolean);
  const wiki = i.wiki && `https://en.wikipedia.org/wiki/${encodeURIComponent(i.wiki.replace(/ /g, '_'))}`;
  story.innerHTML = `<button class="close" data-close aria-label="Close this story"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 3l10 10M13 3 3 13"/></svg></button>
    <figure class="${i.kind === 'painting' ? 'art' : ''}">${icon(i.kind)}</figure>
    <header><h2>${esc(i.name)}</h2><p class="meta">${i.artist ? `${esc(i.artist)}, ${yearText(i.year)}` : `Begun around ${yearText(i.year)}`}<br>${esc(i.where)}</p></header>
    ${powers.length ? `<div class="held"><h3>${heldBy[i.id] ? 'Empires that held this land' : 'The empire behind it'}</h3>${powers.map(p => `<button data-power="${p.id}">${icon('power')}${esc(p.name)}</button>`).join('')}</div>` : ''}
    <div class="body">${history ? `<p class="summary">${esc(history.summary)}</p>${history.chapters.map(c => `<h3>${esc(c.heading)}</h3><p>${esc(c.text)}</p>`).join('')}
      ${history.unsure?.length ? `<div class="unsure"><h3>What historians are not sure of</h3><ul>${history.unsure.map(u => `<li>${esc(u)}</li>`).join('')}</ul></div>` : ''}
      <p class="source">Written by AI (${esc(history.model)}) ${history.source ? `from the Wikipedia article <a href="${wiki}" target="_blank" rel="noopener">${esc(history.source)}</a>, which is also where the picture comes from` : 'without a source article, so take extra care'}. Check important facts before you rely on them.</p>`
    : `<div class="writing" role="status"><i></i><p>Gathering the story of ${esc(i.name)}. The first telling takes 10 to 30 seconds.</p></div>`}</div>`;
}
story.addEventListener('click', e => {
  const d = e.target.closest('button')?.dataset; if (!d) return;
  if ('close' in d) home(); else if ('retry' in d) { drawPlace(); showPicture(place); loadHistory(place); } else if (d.power) openPower(POWERS.find(p => p.id === d.power));
});

// Puts something the AI found on the map, unless it is there already.
function addMark(found) {
  let item = items.find(i => i.kind !== 'power' && (plain(i.name) === plain(found.name) || (found.wiki && i.wiki === found.wiki)));
  if (!item) {
    const { name, kind, artist, year, where, lat, lng, wiki, power } = found;
    item = { name, kind, artist, year, where, lat, lng, wiki, power, id: 'pin-' + (plain(name).replace(/[^a-z0-9]+/g, '-') || Date.now()) };
    items.push(item); store.set('pins', items.filter(i => i.id.startsWith('pin-'))); map.refresh();
  }
  open(item);
}

/* ---------- Search ---------- */
const q = $('#q'), results = $('#results'); let active = -1;
function suggest() {
  const text = q.value.trim(), key = plain(text); active = -1;
  if (!key) { results.hidden = true; q.setAttribute('aria-expanded', 'false'); return; }
  const hits = items.filter(i => plain(`${i.name} ${i.where} ${i.artist || ''} ${i.founder || ''}`).includes(key))
    .sort((a, b) => plain(b.name).startsWith(key) - plain(a.name).startsWith(key) || (b.kind === 'power') - (a.kind === 'power')).slice(0, 7);
  results.innerHTML = hits.map(h => `<li role="option" data-id="${h.id}" class="${h.kind === 'power' ? 'crown' : ''}">${icon(h.kind)}<span>${esc(h.name)}<small>${h.kind === 'power' ? `${yearText(h.from)} to ${yearText(h.to)}` : esc(h.artist || h.where)}</small></span></li>`).join('')
    + (text.length > 2 && !hits.some(h => plain(h.name) === key) ? `<li role="option" class="ask" data-ask>Find a place or painting called “${esc(text)}”</li>` : '');
  results.hidden = !results.children.length; q.setAttribute('aria-expanded', String(!results.hidden));
}
async function choose(li) {
  if (!li) return;
  if (li.dataset.id) { results.hidden = true; q.value = ''; q.blur(); return open(items.find(i => i.id === li.dataset.id)); }
  if (masthead.classList.contains('busy')) return;
  const text = q.value.trim(); li.textContent = `Looking for “${text}”`; masthead.classList.add('busy');
  try { const found = await locate(text); results.hidden = true; q.value = ''; addMark(found); } catch (e) { results.hidden = true; toast(e.message); }
  masthead.classList.remove('busy');
}
q.addEventListener('input', suggest); q.addEventListener('focus', suggest);
q.addEventListener('keydown', e => {
  const list = [...results.children]; if (e.key === 'Escape') { results.hidden = true; return; }
  if (!list.length || (e.key !== 'ArrowDown' && e.key !== 'ArrowUp')) return;
  e.preventDefault(); active = (active + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length; list.forEach((li, i) => li.setAttribute('aria-selected', String(i === active)));
});
$('#search').addEventListener('submit', e => { e.preventDefault(); choose(results.children[Math.max(active, 0)]); });
results.addEventListener('mousedown', e => { e.preventDefault(); choose(e.target.closest('li')); });
q.addEventListener('blur', () => setTimeout(() => { if (!masthead.classList.contains('busy')) results.hidden = true; }, 100));
$('#camera').addEventListener('click', () => photo.open());

/* ---------- Filters and the year slider ---------- */
const applyFilter = () => { map.setFilter(i => (filter === 'power' ? i.kind === 'power' && (worldYear == null || (worldYear >= i.from && worldYear <= i.to)) : filter === 'painting' ? i.kind === 'painting' : i.kind !== 'power' && i.kind !== 'painting') && (worldYear == null || i.year <= worldYear)); paintWorld(); };
$('#filters').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; filter = b.dataset.filter; for (const x of $('#filters').children) x.setAttribute('aria-pressed', String(x === b)); applyFilter(); });

const PIGMENTS = ['#e0a526', '#c8321f', '#2f8f6b', '#8a3ea3', '#2f6fb0', '#d4682b', '#b3245f', '#6a7a1e', '#178a94', '#7a4a2a', '#5a5fc0'];
async function paintWorld() {
  if (document.body.classList.contains('in-power')) return;
  if (worldYear == null) return map.setLands([]);
  if (!worldLands) { worldLands = fetch('data/land/all.json').then(r => r.json()); }
  const all = await worldLands.catch(() => { worldLands = null; toast('The maps could not be loaded. Try again.'); return null; });
  if (!all || worldYear == null || document.body.classList.contains('in-power')) return;
  const list = [];
  POWERS.forEach((p, n) => { const y = worldYear; if (y < p.from || y > p.to) return; const i = Math.max(0, all[p.id].findIndex((m, i) => y <= m[1] || i === all[p.id].length - 1)); list.push({ id: `${p.id}${i}`, shape: all[p.id][i][2], fill: PIGMENTS[n % 11], stroke: '#2b1a08', strength: .62, width: 1.200 }); });
  map.setLands(list);
}
// The slider gives recent centuries more room, because more is known about them.
const STOPS = [[0, -3000], [14, -1000], [34, 1], [52, 700], [70, 1300], [88, 1750], [99, 1997]];
$('#year').addEventListener('input', e => {
  const v = +e.target.value;
  if (v > 99) worldYear = null; else { const i = Math.max(1, STOPS.findIndex(s => s[0] >= v)), [[a, ya], [b, yb]] = [STOPS[i - 1], STOPS[i]], y = ya + (yb - ya) * (v - a) / (b - a), step = y < 0 ? 50 : 10; worldYear = Math.round(y / step) * step || 1; }
  $('#year-label').textContent = worldYear == null ? 'Drag to see who ruled the world in any year' : `The world in ${yearText(worldYear)}`; applyFilter();
});
$('#zoom').addEventListener('click', e => { const b = e.target.closest('button'); if (b) map.zoomBy(+b.dataset.zoom); });

addEventListener('keydown', e => {
  if (e.key !== 'Escape' || e.target === q || $('#photo').open) return;
  if (council.isOpen()) $('#council [data-back]').click(); else if (clash.isOpen() || place || document.body.classList.contains('in-power')) home();
});
const linked = () => items.find(i => i.id === location.hash.slice(1));
addEventListener('hashchange', () => { const i = linked(); if (i) open(i); });

/* ---------- The opening ---------- */
applyFilter();
document.fonts.ready.then(map.redraw);
if (linked() || calm) { document.body.classList.remove('opening'); if (linked()) open(linked()); }
else setTimeout(() => document.body.classList.remove('opening'), 4200);
