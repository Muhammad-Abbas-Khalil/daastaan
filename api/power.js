// GET /api/power?id=mongol
// The whole story of one power: scenes for the map, why it fell, and what it left behind.
import { endpoint, AppError } from './_lib/gemini.js';
import { POWERS } from './_lib/powers.js';
import { tellStory } from './_lib/story.js';

export default endpoint('GET', async (req, res) => {
  const power = POWERS.find(p => p.id === req.query.id);
  if (!power) throw new AppError(404, 'That power is not on the map.');
  const story = await tellStory(power);
  // The same story is right for every visitor, so let the host keep a copy for 30 days.
  // This makes the second visit instant and saves the free AI quota.
  res.setHeader('Cache-Control', `public, max-age=0, s-maxage=${story.source ? 2592000 : 3600}`);
  res.status(200).json(story);
});
