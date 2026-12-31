// "Save this empire": the player steps into any moment, gives an order, and the AI judges it.
// Real history is the gold line. Every strategy grows a coloured vine from the moment it changes.
// A branch: { id, parent: branchId|null, at: index of the changed moment, strategy, color, data }
import { judge, store, esc, yearText, calm } from './api.js';
import { sound } from './fx.js';

const COLORS = [{ line: '#ff7a5c', ink: '#b52a18' }, { line: '#5fd0a4', ink: '#0f6b50' }, { line: '#c79bff', ink: '#6b2fa8' }];
const COL = 372, GAP = 66, CHANCES = 3;
const METERS = [['army', 'Army'], ['money', 'Money'], ['unity', 'Unity'], ['rule', 'Rulers']];
const VERDICTS = { works: 'It works', 'half works': 'It half works', backfires: 'It backfires' };

export function createCouncil({ root, onBack, onMap, onToast }) {
  let power = null, story = null, land = null, branches = [], open = null, pending = null, clock = null, facts = null, fresh = null;

  const eventsOf = id => id ? branches.find(b => b.id === id).data.events : story.scenes;
  const save = () => store.set('branches.' + power.id, branches);
  const gain = b => b.data.endYear - power.to;
  const best = () => branches.length ? Math.max(...branches.map(gain)) : null;
  const years = n => n === 0 ? 'No extra years' : `${n > 0 ? '+' : '\u2212'}${Math.abs(n)} ${Math.abs(n) === 1 ? 'year' : 'years'}`;

  // Everything that has happened in a line before moment `at`, following the splits back to the start.
  function pastOf(id, at) {
    const own = eventsOf(id).slice(0, at);
    if (!id) return own;
    const b = branches.find(b => b.id === id), split = eventsOf(b.parent)[b.at];
    return [...pastOf(b.parent, b.at), { ...split, title: `${split.title}. The ruler then decided: ${b.strategy}` }, ...own];
  }

  /* ----- pieces ----- */
  const composer = (e, key) => `<form class="order" data-key="${key}">
      <label for="order-text">It is ${yearText(e.year)}. You rule ${/empire|dynasty|caliphate|sultanate|kingdom|civilisation/i.test(power.name) ? 'the ' : ''}${esc(power.name)}. What do you do?</label>
      ${(e.strategies || []).slice(0, 2).map(w => `<button type="button" class="idea">${esc(w)}</button>`).join('')}
      <textarea id="order-text" rows="3" maxlength="400" placeholder="Or write your own strategy"></textarea>
      <div><button class="go">Give the order</button><button type="button" class="plain" data-cancel>Cancel</button></div>
    </form>`;

  const moments = id => eventsOf(id).map((e, i) => {
    const key = `${id || ''}:${i}`, used = branches.filter(b => b.parent === id && b.at === i).length, left = branches.length < CHANCES && !pending;
    return `<li class="moment${used ? ' split' : ''}${open === key ? ' open' : ''}" data-key="${key}" style="--i:${i}"><div class="card">
      <div class="top"><time>${yearText(e.year)}</time><span class="tag ${id ? 'imagined' : 'real'}">${id ? 'Imagined' : 'Real'}</span></div>
      <h3>${esc(e.title)}</h3>${e.because ? `<p class="because">Because ${esc(e.because.replace(/^because\s+/i, '').replace(/^([A-Z])(?=[a-z])/, (m, c, o, s) => /^(The|A|An|His|Her|Its|Their|With|When|After|Without|No|This|That|These|Those|It|He|She|They|Many|Some|Most)\b/.test(s) ? c.toLowerCase() : c))}</p>` : ''}
      <details><summary>${esc(e.story)}</summary></details>
      ${open === key ? composer(e, key) : left ? `<button class="alter" data-alter="${key}">Rule from here</button>` : ''}
    </div></li>`;
  }).join('');

  const meter = d => `<div class="meters">${METERS.map(([k, name]) => { const a = d.before[k], b = d.after[k]; return `<div class="${b >= a ? 'up' : 'down'}"><span>${name}</span><i><b style="--a:${a}%;--b:${b}%"></b><u style="left:${a}%"></u></i><em>${b > a ? '+' : b < a ? '\u2212' : ''}${Math.abs(b - a)}</em></div>`; }).join('')}</div>`;

  const branchHead = b => `<header class="card head"><p class="asked">You ordered: ${esc(b.strategy)}</p>
      <div class="stamp ${b.data.verdict.replace(' ', '-')}">${VERDICTS[b.data.verdict] || 'It half works'}</div>
      <p>${esc(b.data.answer)}</p>${meter(b.data)}</header>`;
  const branchFoot = b => `<div class="card foot"><p class="result ${gain(b) > 0 ? 'more' : gain(b) < 0 ? 'less' : ''}">${years(gain(b))}</p>
      <p>${b.data.endYear >= new Date().getFullYear() - 1 ? 'It is still there today.' : `It ends in ${yearText(b.data.endYear)}, not ${yearText(power.to)}.`} ${esc(b.data.ending)}</p>
      <h3>What this teaches</h3><p>${esc(b.data.lesson)}</p><button class="alter" data-map="${b.id}">See its land on the map</button></div>`;

  function render() {
    const old = root.querySelector('.scroll'), keep = old ? [old.scrollLeft, old.scrollTop] : [0, 0], left = CHANCES - branches.length - (pending ? 1 : 0), b = best();
    root.innerHTML = `<header class="bar"><button class="back" data-back>Back to the map</button>
        <div><h2>Save the ${esc(power.name.replace(/^the /i, ''))}</h2><p>${left ? 'The gold line is what really happened. Choose a moment and rule from there.' : 'You have used all your chances.'}</p></div>
        <div class="score"><span class="chances" aria-label="${left} chances left">${Array.from({ length: CHANCES }, (_, i) => `<i class="${i < left ? 'on' : ''}"></i>`).join('')}</span><strong>${b == null ? `${left} chances` : `Best: ${years(b)}`}</strong>${branches.length && !pending ? '<button class="back" data-reset>Start again</button>' : ''}</div></header>
      <div class="scroll"><div class="cloth"><svg aria-hidden="true"></svg>
        <section class="line real" data-line="" aria-label="What really happened"><ol>${moments(null)}</ol></section>
        ${branches.map(b => `<section class="line vine${b.id === fresh ? ' fresh' : ''}" data-line="${b.id}" style="--c:${b.color.line};--ink:${b.color.ink}" aria-label="${esc(b.data.title)}"><h2 class="name">${esc(b.data.title)}</h2>${branchHead(b)}<ol>${moments(b.id)}</ol>${branchFoot(b)}</section>`).join('')}
      </div></div>
      ${pending ? astrolabe() : ''}`;
    root.querySelector('.scroll').scrollTo(...keep);
    layout();
  }

  // Put every vine level with the moment it grows from, then draw the stems, leaves and flowers.
  function layout() {
    const cloth = root.querySelector('.cloth'), svg = cloth.querySelector('svg'), spot = {}, art = [];
    let bottom = 0;
    const put = (id, parent, at, color) => {
      const el = cloth.querySelector(`[data-line="${id}"]`), col = Object.keys(spot).length, x = 34 + col * (COL + GAP);
      let topY = 26, start = 26;
      if (at != null) {
        const from = spot[parent || ''], ev = from.el.querySelector(`[data-key="${parent || ''}:${at}"] .card`);
        start = from.top + ev.getBoundingClientRect().top - from.el.getBoundingClientRect().top + 30; topY = start - 14;
        spot[id] = { el, x, top: topY, joins: [from.x + COL - 4, start] };
      } else spot[id] = { el, x, top: topY };
      el.style.left = x + 'px'; el.style.top = topY + 'px';
      const end = topY + el.offsetHeight; bottom = Math.max(bottom, end);
      if (at == null) { art.push(`<path d="M${x + 8} 0V${end + 20}" stroke="#f2b632" stroke-width="7"/><path d="M${x} 0V${end + 20}M${x + 16} 0V${end + 20}" stroke="#f2b632" stroke-width="1.500"/>`); return; }
      const [jx, jy] = spot[id].joins, vx = x + 8, first = jy + 46, c = color.line, isNew = id === fresh && !calm;
      let d = `M${jx} ${jy}C${jx + 60} ${jy - 4} ${vx - 4} ${jy - 34} ${vx} ${first}`, y = first, side = 1;
      const leaves = [];
      while (y < end - 30) { const ny = Math.min(end - 10, y + 92); d += `C${vx + 15 * side} ${y + 30} ${vx - 15 * side} ${ny - 30} ${vx} ${ny}`; leaves.push([vx + 4 * side, y + 34, side > 0 ? -28 : 208], [vx - 4 * side, y + 66, side > 0 ? 196 : -14]); y = ny; side = -side; }
      const long = Math.min(5, 1.6 + (end - first) / 900), when = yy => ((yy - jy) / Math.max(1, end - jy) * long).toFixed(2);
      art.push(`<g class="${isNew ? 'grow' : ''}" style="--long:${long}s"><path class="stem" pathLength="100" d="${d}" stroke="${c}" stroke-width="6"/>${leaves.map(([lx, ly, a], i) => `<g transform="translate(${lx} ${ly}) rotate(${a})"><g class="leaf" style="--d:${when(ly)}s;--i:${i % 5}"><path d="M0 0C8-14 24-15 33-4 22 5 9 7 0 0z" fill="${c}"/><path d="M3 0Q14-5 26-4" stroke="#142457" stroke-opacity=".5" stroke-width="1.300"/></g></g>`).join('')}
        ${[...el.querySelectorAll('.moment')].map(m => { const fy = topY + m.getBoundingClientRect().top - el.getBoundingClientRect().top + 24; return `<g transform="translate(${vx} ${fy})"><g class="flower" style="--d:${when(fy)}s"><g fill="${c}"><circle cy="-10" r="7.500"/><circle cx="9.500" cy="-3" r="7.500"/><circle cx="6" cy="8" r="7.500"/><circle cx="-6" cy="8" r="7.500"/><circle cx="-9.500" cy="-3" r="7.500"/></g><circle r="5.500" fill="#f2b632" stroke="#142457" stroke-width="1.500"/></g></g>`; }).join('')}</g>`);
      if (isNew) el.querySelectorAll('.card, .name').forEach(card => card.style.setProperty('--d', when(topY + card.getBoundingClientRect().top - el.getBoundingClientRect().top) + 's'));
    };
    put('', null, null);
    for (const b of branches) put(b.id, b.parent, b.at, b.color);
    const width = 60 + Object.keys(spot).length * (COL + GAP);
    cloth.style.width = width + 'px'; cloth.style.height = bottom + 70 + 'px'; svg.setAttribute('width', width); svg.setAttribute('height', bottom + 70); svg.innerHTML = art.join('');
  }
  function show(id) {
    const el = root.querySelector(`[data-line="${id}"]`), s = root.querySelector('.scroll');
    if (el) s.scrollTo({ left: el.offsetLeft - Math.max(12, s.clientWidth - COL * 2 - GAP - 80), top: el.offsetTop - 30, behavior: calm ? 'auto' : 'smooth' });
  }

  /* ----- waiting: an astrolabe turns the years back ----- */
  const astrolabe = () => `<div class="turning" role="status"><svg viewBox="-210 -210 420 420" aria-hidden="true"><circle r="204" fill="#0c1639" stroke="#f2b632" stroke-width="4"/><circle r="190" fill="none" stroke="#f2b632" stroke-width="14" stroke-dasharray="2 9.940"/><circle r="172" fill="none" stroke="#f2b632" stroke-width="2"/>
      <g class="ring back"><g fill="none" stroke="#f2b632" stroke-width="2.500"><circle r="150"/><circle cy="-42" r="104"/><path d="M-150 0H-92M92 0H150M0 150V62M0-150v10"/></g><path d="M0-172l9 24H-9zM172 0l-24 9v-18zM0 172l-9-24H9zM-172 0l24-9v18z" fill="#f2b632"/><g fill="#ff7a5c"><circle cx="104" cy="-42" r="7"/><circle cx="-104" cy="-42" r="7"/><circle cy="62" r="7"/></g></g>
      <g class="ring forth"><circle r="122" fill="none" stroke="#5fd0a4" stroke-width="3" stroke-dasharray="1 14" stroke-linecap="round"/><path d="M0-130l5 12H-5zM0 130l5-12H-5z" fill="#5fd0a4"/></g><circle r="88" fill="#142457" stroke="#f2b632" stroke-width="4"/></svg>
      <strong>${yearText(power.to)}</strong><p class="order-said">${esc(pending.strategy)}</p><p class="fact"></p></div>`;

  function turnBack(goal) {
    const began = performance.now(), long = calm ? 1 : 4200, el = () => root.querySelector('.turning');
    clearInterval(clock); clearInterval(facts);
    clock = setInterval(() => {
      const p = Math.min(1, (performance.now() - began) / long), e = p < .5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2, y = Math.round(power.to + (goal - power.to) * e);
      const s = el()?.querySelector('strong'); if (s) s.textContent = yearText(y); sound.effect('tick');
      // The future becomes uncertain, latest events first.
      root.querySelectorAll('.line.real .moment').forEach((m, i) => m.classList.toggle('faded', story.scenes[i].year > Math.max(y, goal)));
      if (p === 1) clearInterval(clock);
    }, 90);
    let n = 0; const list = story.facts || [], next = () => { const f = el()?.querySelector('.fact'); if (!f) return; f.innerHTML = n === 0 ? 'Turning back the years' : list.length ? `<b>Did you know?</b> ${esc(list[(n - 1) % list.length])}` : 'Your advisers are arguing'; f.classList.remove('in'); void f.offsetWidth; f.classList.add('in'); n++; };
    next(); facts = setInterval(next, 6500);
  }
  const rest = ms => new Promise(r => setTimeout(r, calm ? 0 : ms));

  async function order(key, strategy) {
    const [pid, i] = key.split(':'), parent = pid || null, at = +i, list = eventsOf(parent), moment = list[at], mine = power;
    open = null; fresh = null; pending = { strategy }; render(); turnBack(moment.year);
    root.querySelector(`[data-key="${key}"]`)?.classList.add('chosen');
    const began = performance.now(); let data = null;
    try {
      data = await judge({
        id: power.id, strategy, event: moment, past: pastOf(parent, at).map(({ year, title }) => ({ year, title })), next: list.slice(at + 1).map(({ year, title }) => ({ year, title })),
        causes: story.causes.map(c => c.title), maps: land.m.map(m => ({ year: m[0], area: m[2] })), turn: branches.length + 1,
      });
    } catch (e) { onToast(e.message); }
    if (power !== mine) return;
    if (data) {
      await rest(4500 - (performance.now() - began));
      const chosen = root.querySelector(`[data-key="${key}"]`); chosen?.classList.add('struck'); root.querySelector('.turning')?.classList.add('gone'); await rest(1500);
    }
    if (power !== mine) return;
    clearInterval(clock); clearInterval(facts); pending = null;
    if (data) { const b = { id: 'b' + Date.now().toString(36), parent, at, strategy, color: COLORS[branches.length % COLORS.length], data }; branches.push(b); fresh = b.id; save(); store.set('best.' + power.id, best()); sound.effect('split'); render(); show(b.id); }
    else { open = key; render(); const box = root.querySelector('#order-text'); box.value = strategy; box.focus({ preventScroll: true }); box.scrollIntoView({ block: 'center' }); }
  }

  root.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if ('back' in d) onBack();
    else if ('reset' in d) { if (confirm('Clear your strategies and start again with three chances?')) { branches = []; open = null; save(); render(); root.querySelector('.scroll').scrollTo(0, 0); } }
    else if (d.alter) { open = d.alter; fresh = null; render(); const box = root.querySelector('#order-text'); box.focus({ preventScroll: true }); root.querySelector('.order').scrollIntoView({ block: 'nearest', behavior: calm ? 'auto' : 'smooth' }); }
    else if ('cancel' in d) { const key = open; open = null; render(); root.querySelector(`[data-alter="${key}"]`)?.focus({ preventScroll: true }); }
    else if (b.classList.contains('idea')) { const box = root.querySelector('#order-text'); box.value = b.textContent; box.focus(); }
    else if (d.map) onMap(branches.find(x => x.id === d.map));
  });
  root.addEventListener('toggle', () => { fresh = null; layout(); }, true);
  root.addEventListener('submit', e => { e.preventDefault(); if (pending) return; const box = root.querySelector('#order-text'), text = box.value.trim(); if (text.length < 6) { onToast('Write what you would do as the ruler, in a few words.'); return box.focus(); } order(e.target.dataset.key, text); });
  root.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && e.target.id === 'order-text') { e.preventDefault(); e.target.form.requestSubmit(); } });
  addEventListener('resize', () => { if (!root.hidden && power) layout(); });

  return {
    open(p, s, l) { if (power !== p) { open = null; pending = null; clearInterval(clock); clearInterval(facts); } power = p; story = s; land = l; fresh = null; branches = store.get('branches.' + p.id, []); root.hidden = false; render(); root.focus({ preventScroll: true }); },
    close() { root.hidden = true; }, isOpen: () => !root.hidden,
  };
}
