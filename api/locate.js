// GET /api/locate?q=...
// Finds any historical place or painting by name, so that it can be added to the map.
import { askGemini, endpoint, clean, AppError } from './_lib/gemini.js';
import { checkPlace, toMark, powerNames } from './_lib/place.js';
import { locateSystem, locatePrompt, locateSchema } from './_lib/prompts.js';

export default endpoint('GET', async (req, res) => {
  const q = clean(req.query.q, 100);
  if (q.length < 3) throw new AppError(400, 'Type at least three letters.');
  const { data } = await askGemini({ system: locateSystem, prompt: locatePrompt(q, powerNames), schema: locateSchema, temperature: 0.1, patience: 8_000, check: checkPlace });
  const mark = await toMark(data, `No historical place or painting called “${q}” was found. Check the spelling, or add a city.`);
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=2592000');
  res.status(200).json(mark);
});
