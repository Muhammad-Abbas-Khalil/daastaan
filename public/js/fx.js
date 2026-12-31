// The little plays that are acted out on the map, one for each kind of scene,
// plus the sound: a storyteller's voice and a few drums made in the browser.
import { calm, esc, store } from './api.js';

const RED = '#c8321f', GOLD = '#f2b632';
const FOE = '#8c1d10';

/* ----- drawings ----- */
const burst = (cls, s = 1) => `<g class="${cls}"><path transform="scale(${s})" d="M0-34L5-10 20-24 11-6 36 0 11 6 22 24 5 10 0 34-5 10-21 23-11 6-36 0-11-6-20-22-5-10z" fill="#fff" stroke="${GOLD}" stroke-width="3"/></g>`;
const soldier = (x, y, c, i) => `<g transform="translate(${x} ${y})"><g class="march" style="--i:${i}"><path d="M9 14V-30" stroke="#5a3a1a" stroke-width="2.500"/><path d="M9-38l4 9H5z" fill="#eef2ff" stroke="#142457" stroke-width="1.200"/><circle cy="-7" r="6" fill="#f0c9a0" stroke="#142457" stroke-width="1.500"/><path d="M-7-8Q0-19 7-8z" fill="${c}" stroke="#142457" stroke-width="1.500"/><path d="M-7 20V2q7-6 14 0v18z" fill="#fff7e0" stroke="#142457" stroke-width="1.500"/><circle cx="-5" cy="8" r="8" fill="${c}" stroke="#142457" stroke-width="1.800"/><circle cx="-5" cy="8" r="2.500" fill="#fff"/></g></g>`;
const banner = (x, c, sign) => `<g transform="translate(${x} -6)"><path d="M0 28V-58" stroke="#5a3a1a" stroke-width="3.500"/><g class="flap"><path d="M${sign} -56h${34 * sign}l${-9 * sign} 12 ${9 * sign} 12H${sign}z" fill="${c}" stroke="#142457" stroke-width="2" stroke-linejoin="round"/></g></g>`;
const army = (c, side) => { const s = side === 'left' ? -1 : 1; return banner(s * 58, c, side === 'left' ? 1 : -1) + [[78, 2], [58, 12], [38, 2], [22, 13]].map(([x, y], i) => soldier(s * x, y, c, i)).join(''); };
const swords = `<g class="swords"><g class="s1"><path d="M-3-52L0-60 3-52V6H-3z" fill="#eef2ff" stroke="#142457" stroke-width="1.800"/><path d="M-10 6h20M0 6v13" stroke="#7a4a00" stroke-width="5" stroke-linecap="round"/></g><g class="s2"><path d="M-3-52L0-60 3-52V6H-3z" fill="#eef2ff" stroke="#142457" stroke-width="1.800"/><path d="M-10 6h20M0 6v13" stroke="#7a4a00" stroke-width="5" stroke-linecap="round"/></g></g>`;
const crown = `<path d="M-30 14L-36-16-16-2 0-26 16-2 36-16 30 14z" fill="${GOLD}" stroke="#142457" stroke-width="3" stroke-linejoin="round"/><path d="M-30 14h60v9h-60z" fill="#d99a1c" stroke="#142457" stroke-width="3"/><circle cy="-26" r="4.500" fill="${RED}" stroke="#142457" stroke-width="2"/><circle cx="-36" cy="-16" r="4" fill="${RED}" stroke="#142457" stroke-width="2"/><circle cx="36" cy="-16" r="4" fill="${RED}" stroke="#142457" stroke-width="2"/>`;
const flame = (x, s, i) => `<g transform="translate(${x} 0) scale(${s})"><g class="flame" style="--i:${i}"><path d="M0 0C-20 0-24-20-13-34-11-24-6-24-7-32-8-46 2-54 7-64 7-46 24-36 20-16 17-3 9 0 0 0z" fill="#e2502c"/><path d="M1 0C-10 0-13-12-5-22-2-14 2-18 3-28 9-18 14-14 11-6 9-1 5 0 1 0z" fill="${GOLD}"/></g></g>`;
const coin = i => `<g class="coin" style="--i:${i}"><circle r="9" fill="${GOLD}" stroke="#7a4a00" stroke-width="2"/><path d="M-3-3h6v6h-6z" fill="none" stroke="#7a4a00" stroke-width="1.500"/></g>`;

const PLAYS = {
  battle: ({ outcome, colors = [GOLD, FOE] }) => `<g class="squad left ${outcome === 'lost' ? 'loses' : ''}">${army(colors[0], 'left')}</g><g class="squad right ${outcome === 'won' ? 'loses' : ''}">${army(colors[1], 'right')}</g>${swords}${burst('spark a')}${burst('spark b', .7)}${burst('spark c', .8)}`,
  conquest: () => `<g class="plant">${banner(0, GOLD, 1)}</g><ellipse class="thud" cy="24" rx="26" ry="8" fill="none" stroke="#fff" stroke-width="3"/>`,
  ruler: () => `<g class="rays">${Array.from({ length: 12 }, (_, i) => `<path transform="rotate(${i * 30})" d="M0-56L5-84H-5z" fill="${GOLD}"/>`).join('')}</g><circle r="48" fill="#101d4a" stroke="${GOLD}" stroke-width="5"/><circle r="40" fill="none" stroke="${GOLD}" stroke-width="1.500"/><g class="crowning" >${crown}</g>`,
  build: () => `<g class="raise"><path d="M-46 26v-44h92v44z" fill="#fbf5ea" stroke="#142457" stroke-width="2.500"/><path d="M-14 26V4q14-20 28 0v22z" fill="#1f3c88" stroke="#142457" stroke-width="2"/><path d="M-34 26V10q6-9 12 0v16zM22 26V10q6-9 12 0v16z" fill="#1f3c88"/><path d="M0-72C-4-54-30-46-26-18h52C30-46 4-54 0-72z" fill="${GOLD}" stroke="#142457" stroke-width="2.500"/><path d="M0-84v12" stroke="#142457" stroke-width="3"/><path d="M-60 26V-44h9V26zM51 26V-44h9V26z" fill="#fbf5ea" stroke="#142457" stroke-width="2.500"/><path d="M-62-44q6-16 13 0zM49-44q6-16 13 0z" fill="${GOLD}" stroke="#142457" stroke-width="2"/></g><path d="M-74 27H74" stroke="#142457" stroke-width="4" stroke-linecap="round"/>${burst('twinkle a', .35)}${burst('twinkle b', .28)}${burst('twinkle c', .4)}`,
  trade: () => `<circle r="50" fill="none" stroke="${GOLD}" stroke-width="3" stroke-dasharray="3 9" class="route"/>${[0, 1, 2, 3, 4, 5].map(coin).join('')}<g class="bobbing"><path d="M-26 8h52c-3 10-9 14-18 14H-10C-18 22-24 18-26 8z" fill="#7a2415" stroke="#fff" stroke-width="2"/><path d="M0 7V-34" stroke="#fff" stroke-width="3"/><path d="M3-32C22-22 24-8 23 2H3z" fill="#fff"/><path d="M-3-26C-14-18-18-8-19 2H-3z" fill="${GOLD}"/></g>`,
  crisis: () => `<g class="smoke">${[-26, 4, 30].map((x, i) => `<circle cx="${x}" cy="-50" r="${15 + i * 3}" style="--i:${i}"/>`).join('')}</g><g transform="translate(0 26)">${flame(-34, .9, 0)}${flame(0, 1.25, 1)}${flame(34, .8, 2)}</g>`,
  fall: () => `<g class="smoke">${[-30, 0, 32].map((x, i) => `<circle cx="${x}" cy="-44" r="${18 + i * 4}" style="--i:${i}"/>`).join('')}</g><g class="toppling">${crown}</g><path class="crack" d="M-64 34L-34 28-18 40 4 26 22 40 40 29 66 36" fill="none" stroke="#142457" stroke-width="4" stroke-linejoin="round"/>`,
};

// One of the plays on its own, for use away from the map.
export const act = (kind, scene = {}) => `<div class="play ${kind}"><svg viewBox="-130 -100 260 160" width="260" height="160">${PLAYS[kind](scene)}</svg></div>`;

/* ----- putting them on the map ----- */
export function createFx({ root, stage, shade, map }) {
  let anchors = [], arrow = null;
  const settle = () => {
    for (const a of anchors) { const [x, y] = map.toScreen(a.lng, a.lat); a.el.style.transform = `translate(${x}px,${y}px)`; }
    if (arrow) {
      const [x0, y0] = map.toScreen(...arrow.from), [x1, y1] = map.toScreen(...arrow.to), bend = Math.min(130, Math.hypot(x1 - x0, y1 - y0) * .28);
      const d = `M${x0} ${y0}Q${(x0 + x1) / 2} ${(y0 + y1) / 2 - bend} ${x1} ${y1}`;
      for (const p of arrow.el.querySelectorAll('path')) p.setAttribute('d', d);
      arrow.el.querySelector('.rider').style.offsetPath = `path('${d}')`;
    }
  };
  map.follow(settle);
  function clear() { root.innerHTML = ''; anchors = []; arrow = null; stage.classList.remove('shake'); shade.className = ''; }

  return {
    clear,
    play(scene, from) {
      clear();
      const kind = PLAYS[scene.kind] ? scene.kind : 'crisis';
      if (kind === 'conquest' && from && Math.hypot(from[0] - scene.lng, from[1] - scene.lat) > 1.5) {
        root.insertAdjacentHTML('beforeend', `<svg class="arrow"><path pathLength="100" class="under"/><path pathLength="100" class="over"/><g class="rider"><circle r="13" fill="${GOLD}" stroke="#142457" stroke-width="3"/><path d="M-6 5L6 0-6-5z" fill="#142457"/></g></svg>`);
        arrow = { el: root.lastElementChild, from, to: [scene.lng, scene.lat] };
      }
      root.insertAdjacentHTML('beforeend', `<div class="play ${kind}"><svg viewBox="-130 -100 260 160" width="260" height="160">${PLAYS[kind](scene)}</svg><b>${esc(scene.place)}</b></div>`);
      anchors.push({ el: root.lastElementChild, lng: scene.lng, lat: scene.lat });
      settle();
      if (calm) return;
      if (kind === 'battle' || kind === 'fall') setTimeout(() => stage.classList.add('shake'), kind === 'battle' ? 1500 : 900);
      shade.className = kind === 'crisis' ? 'red' : kind === 'fall' ? 'dark' : '';
    },
    // Numbered dots for an imagined timeline.
    pins(events, color) {
      clear();
      // Events in the same town share one pin with several numbers.
      const towns = [];
      events.filter(e => e.lat != null).forEach((e, i) => {
        const town = towns.find(t => Math.hypot(t.lat - e.lat, t.lng - e.lng) < .6);
        if (town) town.numbers.push(i + 1); else towns.push({ ...e, numbers: [i + 1] });
      });
      for (const t of towns) {
        root.insertAdjacentHTML('beforeend', `<div class="pin" style="--c:${color}">${t.numbers.map(n => `<b style="--i:${n}">${n}</b>`).join('')}<span>${esc(t.place)}</span></div>`);
        anchors.push({ el: root.lastElementChild, lng: t.lng, lat: t.lat });
      }
      settle();
    },
  };
}

/* ----- sound ----- */
let audio = null;
export const sound = {
  on: store.get('sound', false),
  toggle() { this.on = !this.on; store.set('sound', this.on); if (!this.on) this.hush(); return this.on; },
  hush() { try { speechSynthesis.cancel(); } catch { /* no voices here */ } },
  pause(yes) { try { yes ? speechSynthesis.pause() : speechSynthesis.resume(); } catch { /* no voices here */ } },
  // Reads the text aloud. Returns a promise that ends when the voice does (or null if there is no voice).
  say(text) {
    if (!this.on || !('speechSynthesis' in window)) return null;
    this.hush();
    return new Promise(done => {
      const u = new SpeechSynthesisUtterance(text), voices = speechSynthesis.getVoices().filter(v => v.lang.startsWith('en'));
      u.voice = voices.find(v => /natural|premium|enhanced|daniel|google uk english male/i.test(v.name)) || voices[0] || null;
      u.rate = .95; u.pitch = .95; u.onend = u.onerror = () => done(); speechSynthesis.speak(u);
    });
  },
  tone(freq, at, long, type = 'sine', loud = .2, to = freq) {
    const o = audio.createOscillator(), g = audio.createGain(), s = audio.currentTime + at;
    o.type = type; o.frequency.setValueAtTime(freq, s); o.frequency.exponentialRampToValueAtTime(to, s + long);
    g.gain.setValueAtTime(.0001, s); g.gain.exponentialRampToValueAtTime(loud, s + .015); g.gain.exponentialRampToValueAtTime(.0001, s + long);
    o.connect(g).connect(audio.destination); o.start(s); o.stop(s + long + .05);
  },
  effect(kind) {
    if (!this.on) return;
    try {
      audio ??= new AudioContext(); audio.resume();
      const drum = (at, loud = .5) => this.tone(130, at, .32, 'sine', loud, 42), bell = (f, at) => this.tone(f, at, 1.300, 'triangle', .12);
      if (kind === 'battle') [0, .3, .6, .75, 1.5, 2, 2.500].forEach(at => drum(at)), this.tone(1800, 1.5, .18, 'square', .04, 700);
      else if (kind === 'conquest') [0, .25, .5, .75, 1, 1.700].forEach(at => drum(at, .35));
      else if (kind === 'ruler') [392, 494, 587, 784].forEach((f, i) => bell(f, .5 + i * .16));
      else if (kind === 'build') [440, 554, 659].forEach((f, i) => bell(f, i * .25));
      else if (kind === 'trade') [880, 1175, 988].forEach((f, i) => bell(f, i * .14));
      else if (kind === 'crisis') this.tone(70, 0, 2, 'sawtooth', .07, 40), drum(.2), drum(1);
      else if (kind === 'fall') [0, .9, 1.800].forEach(at => drum(at, .6)), this.tone(220, .3, 2.800, 'triangle', .12, 55);
      else if (kind === 'tick') this.tone(1400, 0, .04, 'square', .025);
      else if (kind === 'split') [523, 659, 784, 1047].forEach((f, i) => bell(f, i * .09));
    } catch { /* no sound on this device */ }
  },
};
