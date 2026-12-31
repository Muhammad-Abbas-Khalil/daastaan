// All network calls made by the browser. The AI itself is only ever called by our own server.

async function call(url, options) {
  let res;
  try { res = await fetch(url, options); }
  catch { throw new Error('You seem to be offline. Check your connection and try again.'); }
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) throw new Error(data?.error || 'The server did not answer properly. Try again.');
  return data;
}
const post = (url, body) => call(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

// A story that Gemini has already written is opened from its saved copy. Otherwise it is asked for now.
export async function fetchPower(id) {
  const saved = await fetch(`data/stories/${id}.json`).then(r => r.ok ? r.json() : null).catch(() => null);
  return saved?.scenes?.length ? saved : call('/api/power?' + new URLSearchParams({ id }));
}
export const fight = (first, second, rules) => call('/api/clash?' + new URLSearchParams({ first, second, rules }));
export const judge = body => post('/api/save', body);
export const fetchHistory = i => call('/api/history?' + new URLSearchParams({ name: i.name, where: i.where, kind: i.kind, wiki: i.wiki || '' }));
export const locate = q => call('/api/locate?' + new URLSearchParams({ q }));
export const recognise = image => post('/api/photo', { image });

const lands = new Map();
export function fetchLand(id) {
  if (!lands.has(id)) lands.set(id, fetch(`data/land/${id}.json`).then(r => { if (!r.ok) throw new Error('The map of this empire could not be loaded.'); return r.json(); }).catch(e => { lands.delete(id); throw e; }));
  return lands.get(id);
}

// Photo of a place, straight from Wikipedia. Returns null if there is no free picture.
export async function fetchPicture(title) {
  if (!title) return null;
  try {
    const res = await fetch('https://en.wikipedia.org/w/api.php?' + new URLSearchParams({
      action: 'query', format: 'json', formatversion: '2', redirects: '1', origin: '*',
      prop: 'pageimages', piprop: 'thumbnail', pithumbsize: '800', titles: title,
    }));
    return (await res.json()).query.pages[0].thumbnail?.source || null;
  } catch { return null; }
}

// Saved in this browser only. Storage can be full or blocked, so failures are ignored.
export const store = {
  get(key, fallback) { try { return JSON.parse(localStorage.getItem('daastaan.' + key)) ?? fallback; } catch { return fallback; } },
  set(key, value) { try { localStorage.setItem('daastaan.' + key, JSON.stringify(value)); } catch { /* not saved */ } },
};

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const yearText = y => y < 0 ? `${-y} BCE` : y < 1000 ? `${y} CE` : String(y);
export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
