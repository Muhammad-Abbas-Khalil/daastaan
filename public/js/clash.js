// "Clash of empires": two powers, even from different ages, fight five rounds and one deciding battle.
// Land and time are measured facts from the dataset. The AI judges the army, the money and the unity.
import { POWERS } from '../data/powers.js';
import { PEAKS } from '../data/peaks.js';
import { fight, fetchLand, store, esc, yearText, calm } from './api.js';
import { sound, act } from './fx.js';

const d3 = window.d3;
const COLORS = ['#f2b632', '#d8452c'], EDGES = ['#7a4a00', '#5c1206'];
const ROUNDS = [
  { key: 'land', name: 'Land', play: 'conquest', fact: true },
  { key: 'army', name: 'Army', play: 'battle' },
  { key: 'money', name: 'Money and resources', play: 'trade' },
  { key: 'unity', name: 'Rulers and unity', play: 'ruler' },
  { key: 'time', name: 'Time', play: 'build', fact: true },
];
const RULES = {
  own: ['Their own weapons', 'Each side fights as it really was in its greatest year.'],
  equal: ['Equal weapons', 'Only people, land, money and leaders count.'],
};
const byId = id => POWERS.find(p => p.id === id);
// "the Mongol Empire", but "Rome" and "Napoleon’s Empire".
const named = (p, start) => /’s /.test(p.name) || !/empire|dynasty|caliphate|sultanate|kingdom|civilisation/i.test(p.name) ? p.name : `${start ? 'The' : 'the'} ${p.name}`;
const area = p => PEAKS[p.id][1], lasted = p => p.to - p.from;
const size = p => `${area(p) < 1 ? area(p).toFixed(2) : area(p).toFixed(1)} million km²`;

export function createClash({ root, panel, map, fx, onToast, onHome, onMap }) {
  let sides = [byId('mongol'), byId('rome')], rules = 'own', step = 'pick'; // pick, wait, ready, 0 to 4, battle, result
  let verdict = null, guess = null, run = 0, lands = [null, null];

  /* ----- the two lands, drawn at the same scale ----- */
  const biggest = land => land.m.reduce((a, m) => m[2] > a[2] ? m : a)[3];
  function outline(polygons) {
    // Turn the globe until this empire faces us, on a projection that keeps areas true.
    // An empire spread around the world is easier to recognise on a flat world map (Equal Earth), which has the same scale.
    let x = 0, y = 0, z = 0; const r = Math.PI / 180;
    for (const p of polygons) for (const [lng, lat] of p[0]) { x += Math.cos(lat * r) * Math.cos(lng * r); y += Math.cos(lat * r) * Math.sin(lng * r); z += Math.sin(lat * r); }
    const centre = [Math.atan2(y, x) / r, Math.atan2(z, Math.hypot(x, y)) / r];
    const wide = polygons.some(p => p[0].some(q => d3.geoDistance(q, centre) > 1.5));
    const project = (wide ? d3.geoEqualEarth() : d3.geoAzimuthalEqualArea().rotate([-centre[0], -centre[1]])).scale(100).translate([0, 0]).precision(0);
    let d = '', x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of polygons) for (const ring of p) d += ring.map((q, i) => { const [a, b] = project(q); x0 = Math.min(x0, a); x1 = Math.max(x1, a); y0 = Math.min(y0, b); y1 = Math.max(y1, b); return `${i ? 'L' : 'M'}${a.toFixed(1)} ${b.toFixed(1)}`; }).join('') + 'Z';
    return { d, w: x1 - x0, h: y1 - y0, x: (x0 + x1) / 2, y: (y0 + y1) / 2 };
  }
  async function drawLands() {
    const mine = sides.map(s => s.id).join();
    try { lands = await Promise.all(sides.map(s => fetchLand(s.id))); } catch (e) { return onToast(e.message); }
    if (mine !== sides.map(s => s.id).join()) return;
    const shapes = lands.map(l => outline(biggest(l))), k = Math.min(...shapes.map(s => Math.min(320 / s.w, 230 / s.h)));
    root.querySelectorAll('.shape').forEach((el, i) => {
      const s = shapes[i], small = Math.max(s.w, s.h) * k < 34;
      el.innerHTML = `<svg viewBox="-170 -125 340 250" role="img" aria-label="${esc(`The land of ${sides[i].name}: ${size(sides[i])}`)}">${small ? `<circle r="34" fill="none" stroke="#fff" stroke-width="2" stroke-dasharray="4 5"/>` : ''}
        <g class="mass"><path transform="scale(${k}) translate(${-s.x} ${-s.y})" d="${s.d}" fill="${COLORS[i]}" fill-rule="evenodd" stroke="#fff" stroke-width="${1.4 / k}" stroke-linejoin="round"/></g></svg>`;
    });
  }

  /* ----- who won what ----- */
  const values = r => r.key === 'land' ? sides.map(area) : r.key === 'time' ? sides.map(lasted) : [verdict[r.key].a, verdict[r.key].b];
  const taker = r => { const [a, b] = values(r); return a > b ? 0 : 1; };
  const shown = r => r.key === 'land' ? sides.map(size) : r.key === 'time' ? sides.map(s => `${lasted(s)} years`) : values(r).map(String);
  const text = r => r.fact ? verdict[r.key] : verdict[r.key].story;
  const won = (i, until = 5) => ROUNDS.slice(0, until).filter(r => taker(r) === i).length;
  const done = () => step === 'battle' || step === 'result' ? 5 : typeof step === 'number' ? step + 1 : 0;

  /* ----- the arena ----- */
  const picker = i => `<label class="pick"><span>${i ? 'Second' : 'First'} empire</span><select data-side="${i}">${POWERS.map(p => `<option value="${p.id}" ${p === sides[i] ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>`;
  const corner = i => { const p = sides[i], n = verdict ? won(i, done()) : 0; return `<section class="corner ${i ? 'b' : 'a'}">
      ${step === 'pick' ? picker(i) : `<h3>${esc(p.name)}</h3>`}
      <div class="shape"></div>
      <p>${size(p)} in ${yearText(PEAKS[p.id][0])}<br>Lasted ${lasted(p)} years</p>
      ${step === 'pick' ? '' : `<div class="crowns" aria-label="${n} rounds won">${ROUNDS.map((_, j) => `<svg viewBox="-42 -34 84 62" class="${j < n ? 'on' : ''}" aria-hidden="true"><path d="M-30 14L-36-16-16-2 0-26 16-2 36-16 30 14zM-30 14h60v9h-60z"/></svg>`).join('')}</div>`}
    </section>`; };
  const bar = r => { const [a, b] = values(r), [x, y] = shown(r), at = Math.min(96, Math.max(4, a / (a + b) * 100)); return `<div class="tug"><span>${x}</span><i style="--at:${at}%"><b></b></i><span>${y}</span></div>`; };

  function middle() {
    if (step === 'pick') return `<div class="versus-sign">versus</div>
      <fieldset class="rules"><legend>How should they fight?</legend>${Object.entries(RULES).map(([k, [name, what]]) => `<label><input type="radio" name="rules" value="${k}" ${k === rules ? 'checked' : ''}><span><b>${name}</b>${what}</span></label>`).join('')}</fieldset>
      <button class="go big" data-do="start">Start the war</button><button class="plain" data-do="random">Surprise me</button>`;
    if (step === 'wait' || step === 'ready') return `<div class="emblem">${act('battle', { outcome: 'none', colors: COLORS })}</div>
      <h3>${guess == null ? 'Who do you think will win?' : `You chose ${esc(named(sides[guess]))}`}</h3>
      <div class="guess">${sides.map((s, i) => `<button data-guess="${i}" aria-pressed="${guess === i}" class="${i ? 'b' : 'a'}">${esc(s.name)}</button>`).join('')}</div>
      ${step === 'ready' ? `<p class="telling">${esc(verdict.opening)}</p><button class="go big" data-do="next">Begin round 1</button>` : `<div class="writing" role="status"><i></i><p>The armies are gathering, and the judge is studying both sides. It can take a minute.</p></div>`}`;
    const r = ROUNDS[step], t = taker(r);
    return `<p class="count">Round ${step + 1} of 5</p><h3>${r.name}</h3>
      <div class="emblem">${act(r.play, { outcome: t ? 'lost' : 'won', colors: COLORS })}</div>
      ${bar(r)}
      <p class="takes ${t ? 'b' : 'a'}">${esc(named(sides[t], true))} takes it</p>
      <p class="telling">${esc(text(r))}</p>
      <p class="how">${r.fact ? 'Measured from the historical record' : 'Judged by AI'}</p>
      <button class="go big" data-do="next">${step < 4 ? `Round ${step + 2}` : 'The deciding battle'}</button>`;
  }
  function render() {
    root.hidden = false; panel.hidden = true; root.dataset.step = typeof step === 'number' ? 'round' : step;
    root.innerHTML = `<header class="bar"><button class="back" data-do="home">Back to the map</button><div><h2>Clash of empires</h2><p>${step === 'pick' ? 'Choose any two, even if they never met. Both lands are drawn at the same scale.' : `${RULES[rules][0]}. An imagined war.`}</p></div>
        <div class="score">${step === 'pick' ? '' : `<button class="back" data-do="sound" aria-pressed="${sound.on}">${sound.on ? 'Voice on' : 'Voice off'}</button><button class="back" data-do="again">Choose again</button>`}</div></header>
      <div class="arena"><div class="ring-floor">${corner(0)}<section class="middle" aria-live="polite">${middle()}</section>${corner(1)}</div></div>`;
    drawLands();
  }

  /* ----- the war ----- */
  async function start() {
    const id = ++run, pair = [...sides].sort((x, y) => x.id < y.id ? -1 : 1), flipped = pair[0] !== sides[0], key = `clash.${pair[0].id}.${pair[1].id}.${rules}`;
    document.querySelector('#toast').classList.remove('on');
    step = 'wait'; guess = null; verdict = null; render(); sound.effect('conquest'); root.querySelector('.arena').scrollTop = 0;
    try {
      let d = store.get(key, null);
      if (d) await new Promise(r => setTimeout(r, calm ? 0 : 2200)); else { d = await fight(pair[0].id, pair[1].id, rules); store.set(key, d); }
      if (id !== run) return;
      // The server sorts the two by name, so that A against B and B against A get the same verdict.
      const turn = r => ({ a: flipped ? r.second : r.first, b: flipped ? r.first : r.second, story: r.story });
      verdict = { ...d, army: turn(d.army), money: turn(d.money), unity: turn(d.unity), winner: (d.winner === 'first') !== flipped ? 0 : 1, sources: flipped ? [...d.sources].reverse() : d.sources };
      step = 'ready'; render(); root.querySelector('[data-do="next"]').focus({ preventScroll: true });
    } catch (e) { if (id === run) { step = 'pick'; render(); onToast(e.message); } }
  }
  function next() {
    sound.hush();
    if (step === 'ready') step = 0; else if (step < 4) step++; else return battle();
    const r = ROUNDS[step]; render(); sound.effect(r.play); sound.say(`${r.name}. ${text(r)}`);
    root.querySelector('.arena').scrollTop = 0; root.querySelector('.middle [data-do="next"]').focus({ preventScroll: true });
  }

  /* ----- the deciding battle, on the map ----- */
  const corners = shape => { let a = 180, b = 90, c = -180, d = -90; for (const p of shape) for (const [x, y] of p[0]) { a = Math.min(a, x); c = Math.max(c, x); b = Math.min(b, y); d = Math.max(d, y); } return [[a, b], [c, d]]; };
  const heart = shape => { const [[a, b], [c, d]] = corners([shape.reduce((m, p) => p[0].length > m[0].length ? p : m)]); return [(a + c) / 2, (b + d) / 2]; };
  function paint(finished) {
    const shapes = lands.map(biggest), w = verdict.winner, b = verdict.battle;
    map.setLands(shapes.map((shape, i) => finished && i !== w
      ? { id: 'taken' + i, shape, fill: COLORS[w], stroke: EDGES[w], strength: .5, hatch: true, dash: true, width: 2.200, z: 3 }
      : { id: 'side' + i, shape, fill: COLORS[i], stroke: EDGES[i], strength: i ? .62 : .78, width: 2.200, z: i }),
    [{ kind: 'clear', at: [b.lng, b.lat], ...(innerWidth < 760 ? { w: 170, up: 75, down: 50 } : { w: 300, up: 130, down: 95 }) }, ...shapes.map((s, i) => ({ text: sides[i].name, at: heart(s), kind: 'own' }))]);
    return shapes;
  }
  function battle() {
    step = 'battle'; const b = verdict.battle; root.hidden = true; panel.hidden = false; onMap();
    const shapes = paint(false);
    map.frameLand(shapes[0], [...corners(shapes[1]), [b.lng, b.lat]], 1500, 8);
    panel.innerHTML = `<p class="tag imagined" style="--c:#ffd9d0">Imagined</p><h2>${esc(b.title)}</h2><p class="meta">${esc(b.place)}</p>
      <p class="telling">${b.story.split(/\s+/).map((w, i) => `<span style="--i:${i}">${esc(w)}</span>`).join(' ')}</p>
      <button class="go big" data-do="result">Who won?</button>`;
    panel.scrollTop = 0; panel.focus({ preventScroll: true }); sound.effect('battle'); sound.say(`${b.title}. ${b.story}`);
    // Each army comes from the side of the map where its land is.
    const west = heart(shapes[0])[0] <= heart(shapes[1])[0] ? 0 : 1;
    fx.play({ kind: 'battle', outcome: verdict.winner === west ? 'won' : 'lost', place: b.place, lat: b.lat, lng: b.lng, colors: west ? [...COLORS].reverse() : COLORS });
  }
  function result() {
    step = 'result'; const w = verdict.winner, winner = sides[w], loser = sides[1 - w], a = won(w), b = verdict.battle; sound.hush(); sound.effect('ruler');
    const shapes = paint(true); map.frameLand(shapes[0], corners(shapes[1]), 1500, 8);
    fx.play({ kind: 'ruler', place: b.place, lat: b.lat, lng: b.lng });
    panel.innerHTML = `<p class="tag imagined" style="--c:#ffd9d0">Imagined</p><h2 class="${w ? 'b' : 'a'}">${esc(named(winner, true))} wins</h2>
      <p class="meta">${a >= 3 ? `It took ${a} of the 5 rounds.` : `It took only ${a} of the 5 rounds, but won the battle that mattered.`}${guess == null ? '' : guess === w ? ' You called it.' : ` You chose ${esc(named(loser))}.`}</p>
      <p class="telling">${esc(b.turning)} ${esc(verdict.aftermath)}</p>
      <h3>How ${esc(named(loser))} could have won</h3><p>${esc(verdict.upset)}</p>
      <h3>All five rounds</h3><ul class="tally">${ROUNDS.map(r => `<li><span>${r.name}</span>${bar(r)}</li>`).join('')}</ul>
      <h3>What this teaches</h3><p>${esc(verdict.lesson)}</p>
      <button class="go big" data-do="again">Another war</button><button class="go second" data-do="home">Back to the world map</button>
      <p class="source">Land and years come from the dataset. Everything else is a reasoned guess by AI (${esc(verdict.model)})${verdict.sources.some(Boolean) ? `, using the Wikipedia articles ${verdict.sources.filter(Boolean).map(s => `<a href="https://en.wikipedia.org/wiki/${encodeURIComponent(s.replace(/ /g, '_'))}" target="_blank" rel="noopener">${esc(s)}</a>`).join(' and ')}` : ''}.</p>`;
    panel.scrollTop = 0; panel.focus({ preventScroll: true });
  }

  /* ----- buttons ----- */
  function click(e) {
    const b = e.target.closest('button'), d = b?.dataset; if (!d) return;
    if (d.guess) { guess = +d.guess; const y = root.querySelector('.arena').scrollTop; render(); root.querySelector('.arena').scrollTop = y; root.querySelector(`[data-guess="${guess}"]`).focus({ preventScroll: true }); }
    else if (d.do === 'home') onHome();
    else if (d.do === 'start') start();
    else if (d.do === 'next') next();
    else if (d.do === 'result') result();
    else if (d.do === 'again') { run++; sound.hush(); fx.clear(); step = 'pick'; verdict = null; render(); root.focus({ preventScroll: true }); }
    else if (d.do === 'random') { const list = [...POWERS].sort(() => Math.random() - .5); sides = [list[0], list[1]]; render(); root.querySelector('[data-do="random"]').focus({ preventScroll: true }); }
    else if (d.do === 'sound') { const on = sound.toggle(); b.setAttribute('aria-pressed', String(on)); b.textContent = on ? 'Voice on' : 'Voice off'; if (on && typeof step === 'number') sound.say(text(ROUNDS[step])); }
  }
  root.addEventListener('click', click); panel.addEventListener('click', click);
  root.addEventListener('change', e => {
    if (e.target.name === 'rules') { rules = e.target.value; return; }
    const i = +e.target.dataset.side, p = byId(e.target.value);
    if (p === sides[1 - i]) sides[1 - i] = sides[i]; // the same empire twice: swap them
    sides[i] = p; render(); root.querySelector(`[data-side="${i}"]`).focus({ preventScroll: true });
  });

  return {
    open(p) { run++; if (p) sides = [p, sides[1] === p ? sides[0] : sides[1]]; step = 'pick'; verdict = null; guess = null; render(); root.focus({ preventScroll: true }); },
    close() { if (root.hidden && panel.hidden) return; run++; sound.hush(); fx.clear(); root.hidden = true; panel.hidden = true; map.hideMarks(false); },
    isOpen: () => !root.hidden || !panel.hidden,
  };
}
