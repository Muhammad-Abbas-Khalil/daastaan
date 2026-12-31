// GET /api/power?id=mongol
// The whole story of one power: scenes for the map, why it fell, and what it left behind.
import { askGemini, endpoint, AppError } from './_lib/gemini.js';
import { getArticle } from './_lib/wikipedia.js';
import { POWERS } from './_lib/powers.js';
import { powerSystem, powerPrompt, powerSchema } from './_lib/prompts.js';

const KINDS = ['battle', 'conquest', 'ruler', 'build', 'trade', 'crisis', 'fall'];

export default endpoint('GET', async (req, res) => {
  const power = POWERS.find(p => p.id === req.query.id);
  if (!power) throw new AppError(404, 'That power is not on the map.');

  const article = await getArticle(power.wiki, 24000);
  const { data, model } = await askGemini({
    system: powerSystem, prompt: powerPrompt(power, article), schema: powerSchema,
    temperature: 0.5, // some colour in the telling, but this part has to be true
    check(d) {
      const seen = new Set();
      d.scenes = (d.scenes || [])
        .filter(s => Number.isFinite(s.year) && s.title && s.story && s.year >= power.from - 30 && s.year <= power.to + 10)
        .sort((a, b) => a.year - b.year)
        .filter(s => !seen.has(s.year) && seen.add(s.year));
      if (d.scenes.length < 5 || !d.causes?.length) throw new Error('story is incomplete');
      d.scenes.forEach((s, i) => {
        s.year = Math.min(power.to, Math.max(power.from, s.year));
        if (!KINDS.includes(s.kind) || (s.kind === 'fall' && i < d.scenes.length - 1)) s.kind = 'crisis';
        if (!(Math.abs(s.lat) <= 85 && Math.abs(s.lng) <= 180)) Object.assign(s, { lat: power.lat, lng: power.lng });
      });
      d.scenes.at(-1).kind = 'fall';
      return d;
    },
  });

  // The same story is right for every visitor, so let the host keep a copy for 30 days.
  // This makes the second visit instant and saves the free AI quota.
  res.setHeader('Cache-Control', `public, max-age=0, s-maxage=${article ? 2592000 : 3600}`);
  res.status(200).json({ ...data, model, source: article?.title || null });
});
