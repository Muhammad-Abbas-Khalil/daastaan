// POST /api/photo  { image }   (a JPEG as base64, made smaller by the browser first)
// Recognises the place or painting in a photo. The photo is not stored anywhere by this app.
import { askGemini, endpoint, clean, AppError } from './_lib/gemini.js';
import { checkPlace, toMark, powerNames } from './_lib/place.js';
import { locateSystem, photoPrompt, photoSchema } from './_lib/prompts.js';

export default endpoint('POST', async (req, res) => {
  const image = String(req.body?.image || '');
  if (!/^[A-Za-z0-9+/]+=*$/.test(image)) throw new AppError(400, 'Choose a photo first.');
  if (image.length > 3_000_000) throw new AppError(413, 'That photo is too large. Try a smaller one.');

  const { data } = await askGemini({ system: locateSystem, prompt: photoPrompt(powerNames), schema: photoSchema, temperature: 0.1, patience: 10_000, image, check: checkPlace });
  const clues = clean(data.clues, 240);
  const mark = await toMark(data, `No historical place or painting was recognised. ${clues}`);
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({ ...mark, sure: data.sure, clues, other: clean(data.other, 100) });
});
