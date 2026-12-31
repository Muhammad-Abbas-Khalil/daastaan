// GET /api/clash?first=mongol&second=rome&rules=own
// Two powers fight an imagined war. Land and years are measured facts. The AI judges the rest.
import { askGemini, endpoint, clean, AppError } from './_lib/gemini.js';
import { getArticle } from './_lib/wikipedia.js';
import { POWERS } from './_lib/powers.js';
import { PEAKS } from '../public/data/peaks.js';
import { clashSystem, clashPrompt, clashSchema } from './_lib/prompts.js';

const strength = v => Math.min(100, Math.max(1, Math.round(Number(v)) || 0));

export default endpoint('GET', async (req, res) => {
  const [first, second] = [req.query.first, req.query.second].map(id => {
    const p = POWERS.find(p => p.id === id);
    return p && { ...p, peak: PEAKS[p.id][0], area: PEAKS[p.id][1], years: p.to - p.from };
  });
  if (!first || !second || first === second || first.id === second.id) throw new AppError(400, 'Choose two different empires.');
  const rules = req.query.rules === 'equal' ? 'equal' : 'own';
  const articles = await Promise.all([first, second].map(p => getArticle(p.wiki, 9000)));

  const { data, model } = await askGemini({
    system: clashSystem, prompt: clashPrompt({ first, second, articles, rules }), schema: clashSchema,
    patience: 18_000, temperature: 0.7, // it has to reason from facts, but the war itself is imagined
    check(d) {
      if (!['first', 'second'].includes(d.winner) || !d.battle?.story || !d.upset) throw new Error('the verdict is incomplete');
      for (const key of ['army', 'money', 'unity']) {
        const r = d[key];
        if (!r?.story) throw new Error(`the ${key} round is missing`);
        r.first = strength(r.first); r.second = strength(r.second);
        if (r.first === r.second) r[d.winner] += r[d.winner] < 100 ? 1 : -1; // no round ends level
        if (r.first === r.second) r[d.winner === 'first' ? 'second' : 'first'] -= 2;
      }
      const b = d.battle;
      if (!(Math.abs(b.lat) <= 85 && Math.abs(b.lng) <= 180)) Object.assign(b, { lat: second.lat, lng: second.lng, place: b.place || second.where });
      b.place = clean(b.place, 60);
      return d;
    },
  });
  // The same question gets the same verdict, so the host may keep it for a week.
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=604800');
  res.status(200).json({ ...data, model, sources: articles.map(a => a?.title || null) });
});
