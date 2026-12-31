// Tells the whole story of one power. Used by /api/power and by save-stories.js.
import { askGemini } from './gemini.js';
import { getArticle } from './wikipedia.js';
import { powerSystem, powerPrompt, powerSchema } from './prompts.js';

const KINDS = ['battle', 'conquest', 'ruler', 'build', 'trade', 'crisis', 'fall'];

export async function tellStory(power) {
  const article = await getArticle(power.wiki, 24000);
  const { data, model } = await askGemini({
    system: powerSystem, prompt: powerPrompt(power, article), schema: powerSchema,
    patience: 20_000, temperature: 0.5, // some colour in the telling, but this part has to be true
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
  return { ...data, model, source: article?.title || null };
}
