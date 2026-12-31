// POST /api/save  { id, past, event, next, causes, strategy, maps, turn }
// The player rules for a moment. The AI judges the strategy and works out what follows.
import { askGemini, endpoint, clean, AppError } from './_lib/gemini.js';
import { POWERS } from './_lib/powers.js';
import { saveSystem, savePrompt, saveSchema } from './_lib/prompts.js';

const whole = v => Math.round(Number(v)) || 0;
const tidy = e => ({ year: whole(e?.year), title: clean(e?.title, 200), story: clean(e?.story, 700) });
const items = (l, n) => (Array.isArray(l) ? l : []).slice(-n);
const score = s => Object.fromEntries(['army', 'money', 'unity', 'rule'].map(k => [k, Math.min(100, Math.max(0, whole(s?.[k])))]));

export default endpoint('POST', async (req, res) => {
  const b = req.body || {};
  const power = POWERS.find(p => p.id === b.id);
  const strategy = clean(b.strategy, 400), event = tidy(b.event);
  if (!power || !event.title) throw new AppError(400, 'Choose a moment in the timeline first.');
  if (strategy.length < 6) throw new AppError(400, 'Write what you would do as the ruler, in a few words.');
  const maps = items(b.maps, 70).map(m => ({ year: whole(m?.year), area: Number(m?.area) || 0 }));

  const { data, model } = await askGemini({
    system: saveSystem,
    prompt: savePrompt({
      power, event, strategy, maps,
      past: items(b.past, 18).map(tidy), next: items(b.next, 14).map(tidy),
      causes: items(b.causes, 6).map(c => clean(c, 80)), turn: Math.min(3, Math.max(1, whole(b.turn))),
    }),
    schema: saveSchema,
    temperature: 0.9, // higher: this part needs imagination
    check(d) {
      if (d.ok === false) throw new AppError(422, clean(d.problem, 200) || 'Write a decision that a ruler could make at that moment.');
      // Nothing in the new branch may happen before the moment that was changed.
      d.events = (d.events || []).filter(e => Number.isFinite(e.year) && e.title && e.year >= event.year).sort((x, y) => x.year - y.year);
      if (d.events.length < 2 || !d.answer) throw new Error('branch is incomplete');
      for (const e of d.events) if (!(Math.abs(e.lat) <= 85 && Math.abs(e.lng) <= 180)) e.lat = e.lng = null;
      d.endYear = Math.min(new Date().getFullYear(), Math.max(d.events.at(-1).year, whole(d.endYear)));
      d.before = score(d.before); d.after = score(d.after);
      // Snap to a year that really has a map.
      if (maps.length) d.mapYear = maps.reduce((a, m) => Math.abs(m.year - d.mapYear) < Math.abs(a.year - d.mapYear) ? m : a).year;
      return d;
    },
  });
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({ ...data, model });
});
