// Run on your own computer:  node save-stories.js
// Asks Gemini for the story of every power and keeps each one in public/data/stories.
// The website then opens those films at once, and the free AI quota is left for judging strategies.
// It is safe to stop and run again: stories that are already saved are skipped.
// To write only some of them:  node save-stories.js mughal mongol
import { mkdirSync, existsSync, writeFileSync } from 'node:fs';
import { POWERS } from './api/_lib/powers.js';
import { tellStory } from './api/_lib/story.js';

try { process.loadEnvFile('.env'); } catch { /* the check below explains */ }
if (!process.env.GEMINI_API_KEY) { console.log('No key found. Put GEMINI_API_KEY=your-key in the .env file in this folder.'); process.exit(1); }

const folder = 'public/data/stories', only = process.argv.slice(2);
mkdirSync(folder, { recursive: true });
const list = POWERS.filter(p => !only.length || only.includes(p.id));
let saved = 0, failed = 0, inARow = 0;

for (const [i, power] of list.entries()) {
  const file = `${folder}/${power.id}.json`, name = `${i + 1}/${list.length} ${power.name}`;
  if (existsSync(file)) { console.log(`${name}: already saved`); saved++; continue; }
  const start = Date.now();
  try {
    const story = await tellStory(power);
    writeFileSync(file, JSON.stringify(story));
    console.log(`${name}: saved in ${Math.round((Date.now() - start) / 1000)} seconds`);
    saved++; inARow = 0;
  } catch (e) {
    console.log(`${name}: not saved. ${e.message}`);
    failed++; inARow++;
    if (inARow === 3) { console.log('Three failures in a row, so stopping here. Run the same command again later.'); break; }
    await new Promise(done => setTimeout(done, 20_000));
  }
}
console.log(`${saved} of ${list.length} stories are saved.${saved < list.length ? ' The website asks the AI live for the others.' : ''}`);
process.exit(0);
