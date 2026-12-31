// Draws the world, the land held by each power, and the marks.
// Three layers: the land (canvas), the empires on top of it (canvas), and the marks (real buttons,
// so that they can be reached with the keyboard and read by a screen reader).
import { calm, esc } from './api.js';
const d3 = window.d3;

const ICONS = {
  power: 'M2.500 12.500h11M3 10.500 2 4.500l3.500 2.500L8 3l2.500 4L14 4.500l-1 6z',
  fort: 'M3 14V4h2v2h2V4h2v2h2V4h2v10H9v-3a1 1 0 0 0-2 0v3z',
  sacred: 'M8 1v2M3 14V9c0-3 3-3.500 5-6 2 2.500 5 3 5 6v5H3z',
  city: 'M2 14h12M3 5l5-3 5 3zM4 6v7M8 6v7M12 6v7',
  monument: 'M8 1 6 4l-1 9h6l-1-9zM3 14h10',
  painting: 'M2 3h12v10H2zM4 11l3-4 2 2 1.500-1.500L12 11z',
};
export const icon = kind => `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="${ICONS[kind] || ICONS.monument}"/></svg>`;

const C = { land: '#d3e0c6', coast: '#16296a', river: '#6d8fc4', halo: ['rgba(120,160,225,.16)', 'rgba(120,160,225,.22)', 'rgba(150,185,238,.36)'] };
const MAX_ZOOM = 70;

export async function createMap({ canvas, overlay, layer, items, onOpen }) {
  const ctx = canvas.getContext('2d'), top = overlay.getContext('2d');
  const world = await (await fetch('data/world.json')).json();
  const projection = d3.geoNaturalEarth1(), path = d3.geoPath(projection);
  let W, H, dpr, land = [], rivers, lakes, t = null, dots = [], queued = false, edges;
  let show = () => true, selected = null, hideMarks = false, inset = { left: 0, right: 0, bottom: 0 };
  let layers = new Map(), captions = [], shapes = new WeakMap(), fading = false;
  const followers = new Set();

  /* ----- set-up ----- */
  function resize() {
    W = innerWidth; H = innerHeight; dpr = Math.min(devicePixelRatio || 1, 2);
    for (const c of [canvas, overlay]) { c.width = W * dpr; c.height = H * dpr; c.style.width = W + 'px'; c.style.height = H + 'px'; }
    // Fill the window with the world, whichever way the window is shaped.
    projection.scale(1).translate([0, 0]);
    const box = path.bounds({ type: 'MultiPoint', coordinates: [[-180, 0], [180, 0], [0, -56], [0, 78]] });
    const scale = Math.max(W / (box[1][0] - box[0][0]), H / (box[1][1] - box[0][1]));
    projection.scale(scale).translate([W / 2 - scale * (box[0][0] + box[1][0]) / 2, H / 2 - scale * (box[0][1] + box[1][1]) / 2]);
    land = world.land.coordinates.map(c => { const g = { type: 'Polygon', coordinates: c }; return { path: new Path2D(path(g)), box: path.bounds(g) }; });
    rivers = new Path2D(path(world.rivers)); lakes = new Path2D(path(world.lakes));
    const [px, py] = projection.translate();
    edges = [[scale * box[0][0] + px - 40, scale * box[0][1] + py - 60], [scale * box[1][0] + px + 40, scale * box[1][1] + py + 90]];
    shapes = new WeakMap();
    setLimits(); place();
    d3.select(canvas).call(zoom.transform, t || home());
  }
  // The first view. A phone cannot fit the whole world, so it starts on Europe, Africa and Asia.
  function home() {
    if (W >= 760) return d3.zoomIdentity;
    const [x, y] = projection([52, 28]), k = .62;
    return d3.zoomIdentity.translate(W / 2 - x * k, (H + 320) / 2 - y * k).scale(k);
  }
  // Panels cover part of the map, so allow scrolling and zooming out by that much more.
  function setLimits() {
    const phone = W < 760, room = Math.max(.4, (W - inset.left - inset.right) / W);
    zoom.extent([[0, 0], [W, H]]).scaleExtent([phone ? .4 : room, MAX_ZOOM])
      .translateExtent([[edges[0][0] - Math.max(380, inset.left * 1.6), edges[0][1] - (phone ? 340 : 60)], [edges[1][0] + inset.right * 1.4, edges[1][1] + inset.bottom * 1.6 + (phone ? H * .6 : 0)]]);
  }
  // Marks that share a spot (such as the Louvre) are nudged apart, so that zooming in separates them.
  function place() {
    dots = items.map(item => { const [x, y] = projection([item.lng, item.lat]); return { item, x, y }; });
    const gap = W / 1400;
    for (let round = 0; round < 30; round++) for (let i = 0; i < dots.length; i++) for (let j = 0; j < i; j++) {
      const a = dots[i], b = dots[j]; let dx = a.x - b.x, dy = a.y - b.y; const real = Math.hypot(dx, dy);
      if (real >= gap) continue;
      let d = real; if (d < 1e-6) { dx = Math.cos(i); dy = Math.sin(i); d = 1; }
      const push = (gap - real) / 2; a.x += dx / d * push; a.y += dy / d * push; b.x -= dx / d * push; b.y -= dy / d * push;
    }
  }

  /* ----- drawing the world ----- */
  function drawLand() {
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(dpr * t.k, 0, 0, dpr * t.k, dpr * t.x, dpr * t.y);
    const [l, u] = t.invert([-20, -20]), [r, b] = t.invert([W + 20, H + 20]);
    const seen = land.filter(p => p.box[0][0] < r && p.box[1][0] > l && p.box[0][1] < b && p.box[1][1] > u);
    ctx.lineJoin = 'round';
    [15, 9, 4].forEach((w, i) => { ctx.strokeStyle = C.halo[i]; ctx.lineWidth = w / t.k; for (const p of seen) ctx.stroke(p.path); });
    ctx.fillStyle = C.land; for (const p of seen) ctx.fill(p.path);
    ctx.strokeStyle = C.river; ctx.lineWidth = Math.min(1.8, .5 + t.k * .12) / t.k; ctx.stroke(rivers);
    ctx.fillStyle = C.river; ctx.fill(lakes);
    ctx.strokeStyle = C.coast; ctx.lineWidth = .9 / t.k; for (const p of seen) ctx.stroke(p.path);
  }

  /* ----- drawing the empires ----- */
  // Turns longitude and latitude rings into a drawable path, once per window size.
  function shapeOf(polygons) {
    let s = shapes.get(polygons);
    if (!s) {
      const p = new Path2D(); let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const poly of polygons) for (const ring of poly) {
        ring.forEach((q, i) => { const [x, y] = projection(q); i ? p.lineTo(x, y) : p.moveTo(x, y); if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; });
        p.closePath();
      }
      shapes.set(polygons, s = { path: p, box: [[x0, y0], [x1, y1]] });
    }
    return s;
  }
  function drawEmpires() {
    top.setTransform(1, 0, 0, 1, 0, 0); top.clearRect(0, 0, overlay.width, overlay.height);
    top.setTransform(dpr * t.k, 0, 0, dpr * t.k, dpr * t.x, dpr * t.y); top.lineJoin = 'round';
    for (const l of [...layers.values()].sort((a, b) => a.z - b.z)) {
      if (l.alpha <= 0) continue;
      const { path: p } = shapeOf(l.shape);
      top.globalAlpha = l.alpha * l.strength; top.fillStyle = l.fill; top.fill(p, 'evenodd');
      if (l.hatch) hatch(p, l.stroke);
      top.globalAlpha = l.alpha; top.strokeStyle = l.stroke; top.lineWidth = (l.width || 1.6) / t.k; if (l.dash) top.setLineDash([7 / t.k, 5 / t.k]); top.stroke(p); top.setLineDash([]);
    }
    top.globalAlpha = 1;
  }
  // Imagined land is striped, so that nobody takes it for a real border.
  function hatch(p, color) {
    top.save(); top.clip(p, 'evenodd'); top.beginPath();
    const [l, u] = t.invert([0, 0]), [r, b] = t.invert([W, H]), step = 13 / t.k, h = b - u;
    for (let x = l - h; x < r; x += step) { top.moveTo(x, b); top.lineTo(x + h, u); }
    top.globalAlpha *= .5; top.strokeStyle = color; top.lineWidth = 2.5 / t.k; top.stroke(); top.restore();
  }
  // Give the full list of what should be visible. New entries fade in and missing ones fade out.
  function setLands(list, labels = []) {
    const want = new Map(list.map(l => [l.id, l]));
    for (const [id, l] of layers) if (!want.has(id)) l.to = 0;
    for (const [id, l] of want) { const old = layers.get(id); layers.set(id, { z: 0, strength: .75, ...l, alpha: old?.alpha ?? (calm ? 1 : 0), to: 1 }); }
    captions = labels;
    if (!fading) { fading = true; let last = performance.now(); requestAnimationFrame(function step(now) {
      const by = calm ? 1 : Math.min(.2, (now - last) / 520); last = now; let busy = false;
      for (const [id, l] of layers) { if (l.alpha < l.to) l.alpha = Math.min(l.to, l.alpha + by); else if (l.alpha > l.to) l.alpha = Math.max(l.to, l.alpha - by); if (l.alpha === 0 && l.to === 0) layers.delete(id); else if (l.alpha !== l.to) busy = true; }
      drawEmpires(); if (busy) requestAnimationFrame(step); else fading = false;
    }); }
    drawMarkers();
  }

  /* ----- marks and names ----- */
  function drawMarkers() {
    const r = 16, on = [];
    if (!hideMarks) for (const d of dots) {
      if (d.item !== selected && !show(d.item)) continue;
      const [sx, sy] = t.apply([d.x, d.y]);
      if (sx < -60 || sy < -40 || sx > W + 60 || sy > H + 40) continue;
      on.push({ d, sx, sy });
    }
    // Marks that would overlap are gathered into one numbered mark. The open one always stands alone.
    const groups = []; on.sort((a, b) => (b.d.item === selected) - (a.d.item === selected));
    for (const m of on) {
      const g = m.d.item === selected ? null : groups.find(g => !g.solo && Math.hypot(g.sx - m.sx, g.sy - m.sy) < r * 1.75);
      if (g) g.list.push(m); else groups.push({ sx: m.sx, sy: m.sy, list: [m], solo: m.d.item === selected });
    }
    // Names never sit on top of each other. The empire's own name is placed first, then the names of
    // places, then its rivals. A name that has no free spot moves aside, and is left out if there is none.
    const html = [], boxes = groups.map(g => [g.sx - r, g.sy - r, g.sx + r, g.sy + r]);
    const hits = (a, skip) => boxes.some((b, j) => j !== skip && b[0] < a[2] && b[2] > a[0] && b[1] < a[3] && b[3] > a[1]);
    const phone = W < 760, view = [phone ? 6 : inset.left + 14, 24, W - (phone ? 6 : inset.right + 14), H - inset.bottom - 12];
    for (const c of captions) if (c.kind === 'clear') { const [x, y] = t.apply(projection(c.at)); boxes.push([x - c.w / 2, y - c.up, x + c.w / 2, y + c.down]); }
    const caption = c => {
      const big = c.kind === 'own' ? (phone ? 21 : 27) : c.kind === 'ghost' ? 22 : 16;
      top.font = c.kind === 'own' ? `800 ${big}px Alegreya` : c.kind === 'ghost' ? `italic 500 ${big}px Alegreya` : `700 ${big}px 'Alegreya Sans'`;
      const w = top.measureText(c.text).width / 2 + 7, h = big * .62 + 2;
      const at = c.box ? shapeOf(c.box).box : null, [ax, ay] = t.apply(at ? [(at[0][0] + at[1][0]) / 2, (at[0][1] + at[1][1]) / 2] : projection(c.at));
      if (c.kind === 'rival' && (ax < view[0] || ax > view[2] || ay < view[1] || ay > view[3])) return;
      const x = Math.min(view[2] - w, Math.max(view[0] + w, ax)), y = Math.min(view[3] - h, Math.max(view[1] + h, ay)), step = big * 1.15, reach = c.kind === 'rival' ? 2 : 7;
      // Try the middle first, then a little further away each time.
      const tries = [[0, 0]]; for (let n = 1; n <= reach; n++) tries.push([0, -n * step], [0, n * step], [-n * step * 1.7, 0], [n * step * 1.7, 0], [-n * step * 1.7, -n * step], [n * step * 1.7, n * step], [n * step * 1.7, -n * step], [-n * step * 1.7, n * step]);
      for (const [dx, dy] of tries) {
        const b = [x + dx - w, y + dy - h, x + dx + w, y + dy + h];
        if (b[0] < view[0] - 1 || b[2] > view[2] + 1 || b[1] < view[1] - 1 || b[3] > view[3] + 1 || hits(b)) continue;
        boxes.push(b); return html.push(`<div class="caption ${c.kind}" style="transform:translate(${(x + dx).toFixed(1)}px,${(y + dy).toFixed(1)}px) translate(-50%,-50%)">${esc(c.text)}</div>`);
      }
    };
    captions.filter(c => c.kind === 'own' || c.kind === 'ghost').forEach(caption);
    groups.forEach((g, i) => {
      const at = `transform:translate(${g.sx.toFixed(1)}px,${g.sy.toFixed(1)}px);--i:${i % 24}`;
      if (g.list.length > 1) return html.push(`<button class="mark group" data-group="${g.list.map(m => m.d.item.id).join(' ')}" style="${at}" aria-label="${g.list.length} marks here. Zoom in."><i>${g.list.length}</i></button>`);
      const it = g.list[0].d.item; top.font = "700 15.5px 'Alegreya Sans'";
      const w = top.measureText(it.name).width + 22, label = [g.sx + r, g.sy - 10, g.sx + r + w, g.sy + 10], fits = g.solo || !hits(label, i);
      if (fits) boxes.push(label);
      html.push(`<button class="mark ${it.kind === 'painting' ? 'painting' : it.kind === 'power' ? 'crown' : 'place'}${it === selected ? ' selected' : ''}" data-id="${it.id}" style="${at}" aria-label="${esc(it.name)}"><i>${icon(it.kind)}</i><span class="${fits ? '' : 'quiet'}">${esc(it.name)}</span></button>`);
    });
    // Bigger rivals get to place their name first.
    captions.filter(c => c.kind === 'rival').sort((a, b) => (b.size || 0) - (a.size || 0)).forEach(caption);
    // Redrawing replaces the buttons, so give the keyboard focus back to the same mark.
    const had = layer.contains(document.activeElement) ? document.activeElement.dataset : null;
    layer.innerHTML = html.join('');
    if (had) layer.querySelector(had.id ? `[data-id="${had.id}"]` : `[data-group="${had.group}"]`)?.focus({ preventScroll: true });
  }

  const redraw = () => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; drawLand(); drawEmpires(); drawMarkers(); for (const f of followers) f(); }); };

  /* ----- moving about ----- */
  const zoom = d3.zoom().scaleExtent([1, MAX_ZOOM]).on('zoom', e => { t = e.transform; redraw(); });
  const go = (target, ms = 1100) => (calm || !ms ? d3.select(canvas) : d3.select(canvas).transition().duration(ms).ease(d3.easeCubicInOut)).call(zoom.transform, target);
  // Moves the camera so that a box (in map units) fills the free part of the window.
  function frame([[x0, y0], [x1, y1]], maxK, ms, fill = .72) {
    const phone = W < 760, room = [W - (phone ? 0 : inset.left + inset.right), H - inset.bottom], left = phone ? 0 : inset.left;
    const k = Math.max(zoom.scaleExtent()[0], Math.min(maxK, fill * Math.min(room[0] / Math.max(1e-6, x1 - x0), room[1] / Math.max(1e-6, y1 - y0))));
    const wanted = d3.zoomIdentity.translate(left + room[0] / 2 - (x0 + x1) / 2 * k, room[1] / 2 - (y0 + y1) / 2 * k).scale(k);
    go(zoom.constrain()(wanted, [[0, 0], [W, H]], zoom.translateExtent()), ms);
    return k;
  }

  d3.select(canvas).call(zoom).on('dblclick.zoom', null);
  layer.addEventListener('wheel', e => { e.preventDefault(); canvas.dispatchEvent(new WheelEvent('wheel', e)); }, { passive: false });
  layer.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.id) return onOpen(items.find(i => i.id === b.dataset.id));
    const ids = b.dataset.group.split(' '), pts = dots.filter(d => ids.includes(d.item.id));
    frame([[Math.min(...pts.map(d => d.x)), Math.min(...pts.map(d => d.y))], [Math.max(...pts.map(d => d.x)), Math.max(...pts.map(d => d.y))]], MAX_ZOOM, 900, .6);
  });
  addEventListener('resize', resize);
  resize();

  return {
    redraw, setLands,
    zoomBy: f => f ? d3.select(canvas).transition().duration(250).call(zoom.scaleBy, f) : go(home()),
    setFilter(fn) { show = fn; redraw(); },
    refresh() { place(); redraw(); },
    setInset(next) { inset = { left: 0, right: 0, bottom: 0, ...next }; setLimits(); },
    goHome: ms => go(home(), ms),
    select(item, k = 5) { selected = item; if (item) { const d = dots.find(d => d.item === item); frame([[d.x, d.y], [d.x, d.y]], Math.max(t.k, k)); } redraw(); },
    hideMarks(v) { hideMarks = v; redraw(); },
    // Camera on some land, making sure that extra points ([lng, lat]) are in view as well.
    frameLand(polygons, points = [], ms = 1200, maxK = 9) {
      const b = shapeOf(polygons).box.map(p => [...p]);
      for (const q of points) { const [x, y] = projection(q); b[0][0] = Math.min(b[0][0], x); b[0][1] = Math.min(b[0][1], y); b[1][0] = Math.max(b[1][0], x); b[1][1] = Math.max(b[1][1], y); }
      return frame(b, maxK, ms);
    },
    framePoint(lng, lat, k, ms = 1200) { const p = projection([lng, lat]); frame([p, p], k, ms); },
    toScreen: (lng, lat) => t.apply(projection([lng, lat])),
    scale: () => t.k,
    follow(fn) { followers.add(fn); return () => followers.delete(fn); },
  };
}
