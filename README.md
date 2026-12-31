# Daastaan

Watch the great powers of history rise and fall on a living map. Then take the throne at any moment, give your own strategy, and an AI judge tells you whether you could have saved the empire.

- 39 powers, from the Indus Valley to the Sikh Empire, with their real land year by year
- A film for each one: rulers, battles, conquests, inventions, crises and the fall
- "Save this empire": three chances to change history
- "Clash of empires": any two powers fight five rounds and a deciding battle on the map
- Photo search: add a photo of a place or painting and the map flies to it
- 115 historical places and paintings, each linked to the empires that held it

## Run it on a Mac

Needs Node.js 20.12 or newer (https://nodejs.org). There are no packages to install.

1. Open Terminal, type `cd ` (with a space), drag this folder in, and press Enter.
2. Run `cp .env.example .env` and then `open -e .env`
3. Replace `paste-your-key-here` with your Gemini key from https://aistudio.google.com/apikey and save.
4. Run `node dev-server.js` and open http://localhost:3000

To make the films open at once, run `node save-stories.js`. Gemini writes the story of each power and a copy is kept in `public/data/stories/`. You can stop it and run it again.

## Put it online with Vercel

1. Create a new repository on GitHub, choose "uploading an existing file", and drag in everything that is *inside* this folder. Never upload `.env`. (It is hidden in Finder, so it is normally left out.)
2. Sign in at https://vercel.com with GitHub, choose Add New > Project, and pick the repository. Leave the framework as "Other" and the build settings empty.
3. Open Environment Variables and add `GEMINI_API_KEY` with your key as the value.
4. Press Deploy. Open the link in a private window and try one empire, one strategy and one photo.

If you add or change the key later, redeploy so that it takes effect.

## How it works

    Browser (public/)              Server (api/)                       Outside
    map, film, throne   ----->     1. check the input
                                   2. fetch the source article  -----> Wikipedia
                                   3. prompt + JSON schema      -----> Gemini
                                   4. check and clean the reply
    acts it out on map  <-----     5. send JSON back

| File | What it does |
|---|---|
| `public/data/powers.js` | The 39 powers. |
| `public/data/land/` | The land of each power, year by year, and its rivals. |
| `public/js/map.js` | Draws the world, the empires, the marks, and moves the camera. |
| `public/js/film.js` | Plays the story: runs the years, changes the land, shows each scene. |
| `public/js/fx.js` | The animated battles, conquests and collapses, the sound and the voice. |
| `public/js/council.js` | "Save this empire": the timeline, the strategies and the vines. |
| `public/js/clash.js` | "Clash of empires": the choice, the five rounds and the deciding battle. |
| `public/data/peaks.js` | The greatest size of each power, worked out from the land files. |
| `public/js/photo.js` | Makes a photo smaller and sends it to be recognised. |
| `api/power.js` | Asks for the story of a power. |
| `api/save.js` | Asks the AI to judge a strategy. |
| `api/clash.js` | Asks the AI to judge a war between two powers. |
| `api/photo.js`, `api/locate.js` | Find a place from a photo or a name. |
| `api/history.js` | The history of one place or painting. |
| `api/_lib/prompts.js` | Every prompt, and the JSON shape Gemini must reply in. |
| `api/_lib/story.js` | Asks for the story of a power and checks the reply. |
| `api/_lib/gemini.js` | Calls Gemini. If one model is slow or busy, it asks another as well. |
| `save-stories.js` | Saves the stories of all the powers, so that the films open at once. |

## Questions you may be asked

- **Where do the borders come from?** From Cliopatria, a research dataset by the Seshat Global History Databank. They are approximate. The AI does not draw them.
- **What does the AI do?** It writes the story from the Wikipedia article, judges the player's strategy, and recognises photos.
- **How do you stop it making things up?** For real history it is given the Wikipedia article and told to take its facts from it, with a fairly low temperature (0.5 for films, 0.3 for places). The source is named on screen.
- **Is the AI live?** Judging a strategy, searching for a place and recognising a photo always are. The stories of the powers were written by Gemini earlier and saved, because the real history does not change and the free AI can be slow. A story with no saved copy is asked for live.
- **How does it judge a strategy?** The server sends what happened before that moment, what came next, the real causes of the fall and the player's order. The prompt tells the AI to think in causes and effects, to let rivals react, and not to be generous. The temperature is 0.9 because this part needs imagination.
- **How is a clash of empires decided?** There are five rounds. Land and time are measured from the dataset, so the AI cannot change them. The AI judges the army, the money and the rulers from both Wikipedia articles, then picks a winner and explains the deciding battle. The page says which rounds were measured and which were judged.
- **Is the imagined part true?** No. It is a reasoned guess. Every imagined card is labelled, and imagined land is striped.
- **Where does the imagined land come from?** The AI picks the year from the empire's own real maps whose size fits best. It never invents borders.
- **Why is the API key safe?** Only the code in `api/` uses it, and that code runs on the server.
- **What happens to a photo?** The browser makes it smaller, the server passes it to Gemini, and this app does not save it.

## Credits

Historical borders: Cliopatria, Seshat Global History Databank (CC BY 4.0), https://github.com/Seshat-Global-History-Databank/cliopatria, simplified for the web. Coastlines, rivers and lakes: Natural Earth. Text source and pictures: Wikipedia and Wikimedia Commons. Map maths: D3. Typefaces: Alegreya and Alegreya Sans (SIL Open Font Licence).
