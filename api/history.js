// GET /api/history?name=...&where=...&kind=...&wiki=...
// The real history of one place or painting.
import { askGemini, endpoint, clean, AppError } from './_lib/gemini.js';
import { getArticle } from './_lib/wikipedia.js';
import { historySystem, historyPrompt, historySchema } from './_lib/prompts.js';

export default endpoint('GET', async (req, res) => {
  const item = {
    name: clean(req.query.name, 100), where: clean(req.query.where, 100),
    kind: clean(req.query.kind, 20), wiki: clean(req.query.wiki, 150),
  };
  if (!item.name) throw new AppError(400, 'No place or painting was named.');

  const article = await getArticle(item.wiki || item.name);
  const { data, model } = await askGemini({
    system: historySystem,
    prompt: historyPrompt(item, article),
    schema: historySchema,
    temperature: 0.3, // low: this part has to be true
    check(d) {
      if (!(d.chapters?.length > 1)) throw new Error('history is incomplete');
      return d;
    },
  });

  // The same history is right for every visitor, so let the host keep a copy for 30 days.
  // This makes the second visit instant and saves the free AI quota.
  res.setHeader('Cache-Control', `public, max-age=0, s-maxage=${article ? 2592000 : 3600}`);
  res.status(200).json({ ...data, model, source: article?.title || null });
});
