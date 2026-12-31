// The film of one power: its land grows and shrinks on the map while the storyteller tells what happened.
import { fetchPower, fetchLand, store, esc, yearText, calm } from './api.js';
import { sound } from './fx.js';

const GOLD = { fill: '#f2b632', stroke: '#7a4a00', width: 2.200, strength: .8, z: 2 };
const FOES = ['#b8382a', '#8a3ea3', '#137a5e', '#2f6fb0', '#a45f00', '#b3245f', '#4f5d8f', '#6a7a1e'];
const words = text => text.split(/\s+/).length;

export function createFilm({ panel, life, curtain, map, fx, onClose, onSave, onFight, onToast }) {
  let power = null, land = null, story = null, trouble = '', mode = 'intro'; // intro, roll, scene, end, imagined
  let year = 0, index = -1, scene = -1, paused = false, runId = 0, area = [], foeColor = {}, timer = null;

  const landAt = y => Math.max(0, land.m.findIndex((m, i) => y <= m[1] || i === land.m.length - 1));
  const biggest = () => land.m.reduce((a, m, i) => m[2] > land.m[a][2] ? i : a, 0);
  const middle = i => { const poly = land.m[i][3].reduce((a, p) => p[0].length > a[0].length ? p : a); const xs = poly[0].map(p => p[0]), ys = poly[0].map(p => p[1]); return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2]; };

  /* ----- what the map shows ----- */
  function paintLand(y, { rivals = true } = {}) {
    const i = landAt(y), list = [], names = [];
    if (!(mode === 'end' || y > land.m.at(-1)[1])) { list.push({ id: `own${i}`, shape: land.m[i][3], ...GOLD }); if (mode !== 'scene') names.push({ text: power.name, at: middle(i), kind: 'own' }); }
    if (rivals) land.r.forEach((r, n) => { if (y >= r[1] && y <= r[2]) { list.push({ id: `foe${n}`, shape: r[3], fill: foeColor[r[0]], stroke: foeColor[r[0]], strength: .42, width: 1.200, z: 1 }); names.push({ text: r[0], at: [r[4], r[5]], kind: 'rival', size: r[3].reduce((a, p) => a + p[0].length, 0) }); } });
    // Keep names away from the scene that is being acted out.
    const s = mode === 'scene' && story?.scenes[scene]; if (s) names.push({ kind: 'clear', at: [s.lng, s.lat], w: 300, up: 130, down: 95 });
    map.setLands(list, names);
    return i;
  }

  /* ----- the bar at the bottom: how much land it held, from beginning to end ----- */
  const across = y => (y - power.from) / (power.to - power.from) * 1000;
  // Scenes that are close in time would cover each other, so their dots are kept a little apart.
  function dotPlaces() {
    const xs = (story?.scenes || []).map(s => across(s.year) / 10), gap = innerWidth < 760 ? 5.4 : 1.7;
    for (let i = 1; i < xs.length; i++) xs[i] = Math.max(xs[i], xs[i - 1] + gap);
    if (xs.length) xs[xs.length - 1] = Math.min(100, xs.at(-1));
    for (let i = xs.length - 2; i >= 0; i--) xs[i] = Math.min(xs[i], xs[i + 1] - gap);
    return xs;
  }
  function drawLife() {
    const dots = dotPlaces();
    const max = Math.max(...land.m.map(m => m[2]));
    let d = 'M0 100'; for (const m of land.m) { const h = 100 - m[2] / max * 84; d += `L${across(Math.max(power.from, m[0])).toFixed(1)} ${h.toFixed(1)}L${across(Math.min(power.to, m[1] + 1)).toFixed(1)} ${h.toFixed(1)}`; }
    d += 'L1000 100Z';
    life.innerHTML = `<div class="plot"><svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true"><path d="${d}" class="ahead"/><g class="done"><path d="${d}"/></g></svg><i class="needle"></i>
      ${(story?.scenes || []).map((s, i) => `<button class="dot ${s.kind}" data-scene="${i}" style="left:${dots[i]}%" aria-label="${esc(yearText(s.year))}: ${esc(s.title)}" title="${esc(yearText(s.year))}: ${esc(s.title)}"></button>`).join('')}
      <input type="range" aria-label="Year" min="${power.from}" max="${power.to}" value="${year}"></div>
      <div class="ends"><span>${yearText(power.from)}</span><span><b>Land held over time. </b>Approximate borders: <a href="https://github.com/Seshat-Global-History-Databank/cliopatria" target="_blank" rel="noopener">Cliopatria</a> (CC BY 4.0).</span><span>${yearText(power.to)}</span></div>`;
    markLife();
  }
  function markLife() {
    const x = Math.min(100, Math.max(0, across(year) / 10));
    life.style.setProperty('--x', x + '%'); const range = life.querySelector('input'); if (range && +range.value !== year) range.value = year;
    life.querySelectorAll('.dot').forEach((d, i) => { d.classList.toggle('past', story.scenes[i].year <= year); d.classList.toggle('now', i === scene && mode === 'scene'); });
  }

  /* ----- the panel ----- */
  const close = '<button class="close" data-do="close" aria-label="Back to the world map"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 3l10 10M13 3 3 13"/></svg></button>';
  function drawPanel() {
    panel.dataset.mode = mode;
    if (mode === 'intro') {
      const last = store.get('best.' + power.id, null);
      panel.innerHTML = `${close}<h2>${esc(power.name)}</h2>
        <p class="meta">${yearText(power.from)} to ${yearText(power.to)}${power.founder ? `<br>Founded by ${esc(power.founder)}` : ''}</p>
        ${story ? `<p class="telling">${esc(story.opening)}</p>` : trouble ? `<div class="trouble"><p>${esc(trouble)}</p><button class="plain" data-do="retry">Try again</button></div>` : `<div class="writing" role="status"><i></i><p>The storyteller is preparing. The first telling can take a minute.</p></div>`}
        <div class="cta"><button class="go big" data-do="watch" ${story || trouble ? '' : 'disabled'}>${trouble && !story ? 'Watch the map without the story' : 'Watch the whole story'}</button>
        <button class="go second" data-do="save" ${story ? '' : 'disabled'}>Save this empire${last ? ` (best: ${last > 0 ? '+' : ''}${last} years)` : ''}</button></div>
        <button class="plain versus" data-do="fight">Fight another empire</button>`;
    } else if (mode === 'roll' || mode === 'scene') {
      const s = story?.scenes[scene];
      panel.innerHTML = `${close}<div class="clock"><strong>${yearText(year)}</strong></div>
        <p class="meta ruler">${esc(s?.ruler || '')}</p>
        <div class="scene">${s && mode === 'scene' ? `<h2>${esc(s.title)}</h2>
          ${s.foe ? `<p class="foe ${s.outcome}">Against ${esc(s.foe)}${s.outcome === 'won' ? ': won' : s.outcome === 'lost' ? ': lost' : ''}</p>` : ''}
          <p class="telling">${s.story.split(/\s+/).map((w, i) => `<span style="--i:${i}">${esc(w)}</span>`).join(' ')}</p>` : ''}</div>
        <div class="controls"><button data-do="pause">${paused ? 'Play' : 'Pause'}</button><button data-do="sound" aria-pressed="${sound.on}">${sound.on ? 'Voice on' : 'Voice off'}</button><button class="next" data-do="next"><i></i><span>${scene >= (story?.scenes.length || 0) - 1 && mode === 'scene' ? 'Why it fell' : 'Next'}</span></button></div>`;
    } else if (mode === 'end') {
      panel.innerHTML = `${close}<h2>Why it fell</h2>
        ${story ? `<ol class="causes">${story.causes.map((c, i) => `<li style="--i:${i}"><h3>${esc(c.title)}</h3><p>${esc(c.text)}</p></li>`).join('')}</ol>
        <div class="challenge"><h3>Now you take the throne</h3><p>Pick any moment, give your orders, and see if the ${esc(power.name)} lives longer. You have three chances.</p><button class="go big" data-do="save">Save this empire</button><button class="plain versus" data-do="fight">Fight another empire</button></div>
        <h3>What it left behind</h3><ul class="legacy">${story.legacy.map(l => `<li>${esc(l)}</li>`).join('')}</ul>
        <p class="source">Written by AI (${esc(story.model)}) ${story.source ? `from the Wikipedia article <a href="https://en.wikipedia.org/wiki/${encodeURIComponent(story.source.replace(/ /g, '_'))}" target="_blank" rel="noopener">${esc(story.source)}</a>` : 'without a source article, so take extra care'}. Check important facts before you rely on them.</p>` : ''}
        <button class="plain" data-do="watch">Watch it again</button>`;
    }
    panel.scrollTop = 0;
  }

  /* ----- playing ----- */
  const alive = id => id === runId;
  // Waits, but stands still while paused. Ends early when the run is replaced.
  const wait = (ms, id) => new Promise(done => { let left = ms, last = performance.now(); const step = () => { if (!alive(id)) return done(false); const now = performance.now(); if (!paused) left -= now - last; last = now; left <= 0 ? done(true) : timer = setTimeout(step, 60); }; step(); });

  async function titleCard(id) {
    curtain.hidden = false;
    curtain.innerHTML = `<div class="door l"></div><div class="door r"></div><div class="card"><p>${yearText(power.from)}</p><h2>${esc(power.name)}</h2><p>${power.founder ? esc(power.founder) : 'A people without a name for their king'}</p></div>`;
    sound.effect('conquest');
    await wait(calm ? 1200 : 3000, id);
    curtain.classList.add('open'); await wait(calm ? 0 : 1100, id);
    curtain.classList.remove('open'); curtain.hidden = true;
  }

  // Lets the years run from now until `goal`, changing the land on the way.
  function roll(goal, id) {
    return new Promise(done => {
      const span = power.to - power.from, speed = Math.max(4, span / 17), begin = year; let exact = begin, last = performance.now(), ticked = 0;
      if (goal <= begin) return done(alive(id));
      (function step(now) {
        if (!alive(id)) return done(false);
        if (!paused) {
          exact = Math.min(goal, exact + Math.min(.1, (now - last) / 1000) * speed); year = Math.round(exact);
          const clock = panel.querySelector('.clock strong'); if (clock) clock.textContent = yearText(year);
          const i = landAt(year); if (i !== index) { const before = index; index = paintLand(year); if (before >= 0 && Math.abs(land.m[index][2] - area[0]) / area[0] > .22) { area = [land.m[index][2]]; map.frameLand(land.m[index][3], [], 1300); } }
          markLife(); if (now - ticked > 130) { ticked = now; sound.effect('tick'); }
        }
        last = now; exact >= goal ? done(true) : requestAnimationFrame(step);
      })(last);
    });
  }

  async function perform(n, id) {
    const s = story.scenes[n], from = middle(landAt(s.year - 1));
    scene = n; mode = 'scene'; year = s.year; index = paintLand(year); area = [land.m[index][2]];
    drawPanel(); markLife();
    // The camera moves in close for a scene, and pulls back again while the years run.
    const wide = map.frameLand(land.m[index][3], [[s.lng, s.lat], from], 1300, 8);
    if (s.kind !== 'conquest' && s.kind !== 'fall') map.framePoint(s.lng, s.lat, Math.min(9, wide * 1.7), 1500);
    if (!(await wait(calm ? 0 : 900, id))) return false;
    fx.play(s, from); sound.effect(s.kind);
    if (s.kind === 'fall') { mode = 'scene'; map.setLands([{ id: 'ghost', shape: land.m[biggest()][3], fill: '#5a4a3a', stroke: '#2b2018', strength: .28, dash: true, z: 1 }], []); }
    const ms = Math.max(7000, words(s.story) * 255);
    panel.querySelector('.next')?.style.setProperty('--wait', ms + 'ms'); panel.querySelector('.next')?.classList.add('counting');
    const voice = sound.say(`${s.title}. ${s.story}`);
    if (voice) { let spoken = false; voice.then(() => { spoken = true; }); if (!(await wait(ms * .5, id))) return false; while (!spoken && sound.on) if (!(await wait(250, id))) return false; return wait(700, id); }
    return wait(ms, id);
  }

  async function play(from = 0) {
    const id = ++runId; paused = false; document.body.classList.remove('paused'); sound.hush(); fx.clear(); map.hideMarks(true); panel.classList.add('playing');
    if (from === 0) { year = power.from; index = -1; scene = -1; mode = 'roll'; drawPanel(); index = paintLand(year); area = [land.m[index][2]]; map.framePoint(power.lng, power.lat, 6, 0); await titleCard(id); if (!alive(id)) return; }
    if (story) for (let n = from; n < story.scenes.length; n++) {
      if (n > from || from === 0) { fx.clear(); if (story.scenes[n].year > year) { mode = 'roll'; if (n > from) { drawPanel(); index = paintLand(year); map.frameLand(land.m[index][3], [], 1100); } if (!(await roll(story.scenes[n].year, id))) return; } }
      if (!(await perform(n, id))) return;
    } else { map.frameLand(land.m[index][3]); if (!(await roll(power.to, id))) return; }
    finish();
  }

  function finish() {
    runId++; sound.hush(); fx.clear(); mode = 'end'; year = power.to; panel.classList.remove('playing');
    const big = land.m[biggest()][3];
    map.setLands([{ id: 'ghost', shape: big, fill: '#5a4a3a', stroke: '#2b2018', strength: .22, dash: true, z: 1 }], [{ text: `${power.name}, at its largest`, box: big, kind: 'ghost' }]);
    map.frameLand(big); map.hideMarks(false); drawPanel(); markLife();
  }

  // Jump straight to a scene, for example with Next or by pressing a dot.
  function jump(n) { if (!story || n >= story.scenes.length) return finish(); curtain.hidden = true; play(Math.max(0, n)); }

  function intro() {
    runId++; sound.hush(); fx.clear(); mode = 'intro'; panel.classList.remove('playing'); curtain.hidden = true;
    const i = biggest(); year = Math.max(power.from, land.m[i][0]); scene = -1; index = i;
    map.setLands([{ id: `own${i}`, shape: land.m[i][3], ...GOLD }], [{ text: power.name, at: middle(i), kind: 'own' }]);
    map.frameLand(land.m[i][3], [[power.lng, power.lat]]); map.hideMarks(false); drawPanel(); drawLife();
  }

  async function loadStory(p) {
    trouble = ''; story = store.get('power.' + p.id, null);
    if (story) return;
    try { const s = await fetchPower(p.id); store.set('power.' + p.id, s); if (power === p) story = s; }
    catch (e) { if (power === p) trouble = e.message; }
    if (power === p && land && mode === 'intro') { drawPanel(); drawLife(); }
  }

  /* ----- buttons ----- */
  panel.addEventListener('click', e => {
    const what = e.target.closest('[data-do]')?.dataset.do;
    if (what === 'close') onClose();
    else if (what === 'retry') { trouble = ''; drawPanel(); loadStory(power); }
    else if (what === 'watch') play();
    else if (what === 'save') onSave(power, story, land);
    else if (what === 'fight') onFight(power);
    else if (what === 'next') { jump(scene + 1); }
    else if (what === 'back') onSave(power, story, land);
    else if (what === 'pause') { paused = !paused; sound.pause(paused); document.body.classList.toggle('paused', paused); e.target.textContent = paused ? 'Play' : 'Pause'; }
    else if (what === 'sound') { const on = sound.toggle(), b = e.target.closest('button'); b.setAttribute('aria-pressed', String(on)); b.textContent = on ? 'Voice on' : 'Voice off'; if (on && mode === 'scene') { const s = story.scenes[scene]; sound.say(`${s.title}. ${s.story}`); } }
  });
  life.addEventListener('click', e => { const d = e.target.closest('.dot'); if (d) jump(+d.dataset.scene); });
  life.addEventListener('input', e => {
    const first = mode !== 'roll' || !paused;
    runId++; sound.hush(); fx.clear(); curtain.hidden = true; year = +e.target.value; paused = true; mode = 'roll'; scene = -1;
    if (story) scene = story.scenes.findLastIndex(s => s.year <= year);
    index = paintLand(year);
    if (first) { map.hideMarks(true); map.frameLand(land.m[biggest()][3]); panel.classList.add('playing'); drawPanel(); }
    const now = story?.scenes[scene], ruler = panel.querySelector('.ruler'); if (ruler) ruler.textContent = now?.ruler || '';
    const box = panel.querySelector('.scene'); if (box && box.dataset.n !== String(scene)) { box.dataset.n = scene; box.innerHTML = now ? `<h2>${esc(now.title)}</h2><p class="telling">${esc(now.story)}</p>` : ''; }
    panel.querySelector('.clock strong').textContent = yearText(year); markLife();
    const b = panel.querySelector('[data-do="pause"]'); if (b) b.textContent = 'Play';
  });
  // Playing on after dragging the bar carries on from the nearest scene.
  panel.addEventListener('click', e => { if (e.target.closest('[data-do="pause"]') && !paused && mode === 'roll' && scene >= 0) jump(scene); });

  return {
    async open(p) {
      power = p; land = null; story = null; runId++; fx.clear(); mode = 'intro'; panel.hidden = false; panel.innerHTML = `${close}<h2>${esc(p.name)}</h2><p class="meta">Unrolling its maps</p>`;
      const loading = loadStory(p);
      try { const l = await fetchLand(p.id); if (power !== p) return; land = l; } catch (e) { onToast(e.message); return onClose(); }
      foeColor = {}; [...new Set(land.r.map(r => r[0]))].forEach((n, i) => { foeColor[n] = FOES[i % FOES.length]; });
      life.hidden = false; intro(); panel.focus({ preventScroll: true }); await loading;
    },
    // Shows the land of an imagined timeline.
    imagine(branch) {
      runId++; mode = 'imagined'; panel.hidden = false; life.hidden = true; panel.dataset.mode = mode; panel.classList.remove('playing');
      const i = landAt(branch.data.mapYear), shape = land.m[i][3], color = branch.color.line, pins = branch.data.events.filter(e => e.lat != null);
      // An empire that has lost nearly everything has no land worth striping, so show what it lost instead.
      const big = land.m[biggest()], gone = land.m[i][2] < big[2] * .02;
      if (gone) { map.setLands([{ id: 'ghost', shape: big[3], fill: '#5a4a3a', stroke: '#2b2018', strength: .2, dash: true, z: 1 }], [{ text: 'The land it lost', box: big[3], kind: 'ghost' }, ...pins.map(e => ({ kind: 'clear', at: [e.lng, e.lat], w: 170, up: 17, down: 17 }))]); }
      else map.setLands([{ id: 'dream' + branch.id, shape, fill: color, stroke: color, strength: .35, hatch: true, width: 2.500, dash: true, z: 2 }], [{ text: 'Imagined', at: middle(i), kind: 'own' }, ...pins.map(e => ({ kind: 'clear', at: [e.lng, e.lat], w: 170, up: 17, down: 17 }))]);
      map.frameLand(gone ? big[3] : shape, pins.map(e => [e.lng, e.lat])); map.hideMarks(true); fx.pins(pins, color);
      panel.innerHTML = `<button class="plain" data-do="back">Back to the throne</button><h2>${esc(branch.data.title)}</h2>
        <p class="tag imagined" style="--c:${color}">Imagined</p><p>${gone ? 'Almost no land is left to rule. The dashed line shows what the empire held at its largest.' : `The striped land is the size this empire might reach. Its shape is borrowed from the real map of ${yearText(land.m[i][0])}.`}</p>
        <ol class="dream" style="--c:${color}">${pins.map(e => `<li><strong>${yearText(e.year)}: ${esc(e.title)}</strong><br>${esc(e.place)}</li>`).join('')}</ol>`;
    },
    hide() { runId++; sound.hush(); fx.clear(); panel.hidden = true; life.hidden = true; curtain.hidden = true; document.body.classList.remove('paused'); map.setLands([]); map.hideMarks(false); },
    pauseForCouncil() { runId++; sound.hush(); fx.clear(); curtain.hidden = true; document.body.classList.remove('paused'); },
    resume() { life.hidden = false; intro(); },
    get power() { return power; }, get story() { return story; }, get land() { return land; },
  };
}
