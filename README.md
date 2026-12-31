<p align="center">
  <a href="https://daastaan-history.vercel.app"><img src="docs/cover.jpg" alt="Could you have saved this empire? The Mughal Empire as a block of gold, breaking apart" width="100%"></a>
</p>

<h1 align="center">Daastaan</h1>

<p align="center">
  <b>An AI-powered living map of world history.</b><br>
  Watch 39 empires rise and fall, then take the throne and try to change how it ends.
</p>

<p align="center">
  <a href="https://daastaan-history.vercel.app"><img src="https://img.shields.io/badge/Play_it_now-daastaan--history.vercel.app-c8321f?style=for-the-badge" alt="Play it now"></a>
</p>

---

At school we learn the dates when empires rose and fell, but rarely why. A textbook gives one map of the Mughal Empire at its largest. It doesn't show how the land grew after each war, or how fast it disappeared.

Daastaan shows both, and then asks a harder question: **what would you have done?** (In Urdu and Persian, a *daastaan* is a long story or tale.)

## What you can do

<table>
  <tr>
    <td width="50%"><img src="docs/map.jpg" alt="The world map on a laptop and a phone"></td>
    <td width="50%"><img src="docs/watch.jpg" alt="The Battle of Panipat and the Taj Mahal as animated scenes"></td>
  </tr>
  <tr>
    <td valign="top"><b>Explore 5,000 years on one map.</b> Drag the slider to see who ruled where in any year from 3000 BCE to 1997. The map also has 86 historical places and 29 paintings.</td>
    <td valign="top"><b>Watch an empire's whole story.</b> The years run, the land grows and shrinks, and battles, new rulers and disasters are acted out on the map.</td>
  </tr>
  <tr>
    <td><img src="docs/throne.jpg" alt="The verdict on buying tanks in 1739: it backfires, minus 101 years"></td>
    <td><img src="docs/clash.jpg" alt="The Mughal and Ottoman empires facing each other"></td>
  </tr>
  <tr>
    <td valign="top"><b>Take the throne.</b> Stop at any moment, give your orders, and the AI judges what would probably have happened. You get three chances. In one game, buying tanks in 1739 cost the Mughals 101 years.</td>
    <td valign="top"><b>Make any two empires fight.</b> Five rounds and one deciding battle, even if they never met. Then the AI explains how the loser could have won.</td>
  </tr>
</table>

You can also **add a photo** of a historical place or painting. The AI names it, says how sure it is, and the map flies there.

## How it works

```mermaid
flowchart LR
  A["Browser<br>map, films, game"] -->|request| B["Serverless function<br>checks the input"]
  B -->|article| C[("Wikipedia")]
  C --> B
  B -->|prompt + JSON schema| D{{"Google Gemini"}}
  D --> B
  B -->|checked JSON| A
  E[("Cliopatria<br>real borders")] --> A
```

The browser never talks to Gemini. Every AI request goes through a serverless function, which holds the API key, fetches the source article, and checks the reply before sending it back.

### Keeping the AI honest

| Risk | What Daastaan does |
|---|---|
| Invented borders | The AI never draws a map. All borders come from [Cliopatria](https://github.com/Seshat-Global-History-Databank/cliopatria), a research dataset. |
| Invented history | Gemini is given the Wikipedia article and told to take its facts from it. The source is named on screen. |
| A judge that always agrees | The prompt says to respect the technology of the time, let rivals react, and not be generous. |
| Broken replies | Each request has a JSON schema. The server checks the reply and removes events dated before the player's change. |
| Imagined events mistaken for real ones | Everything imagined is labelled, and imagined land is striped. |
| Prompt injection | Text from users, photos and articles is marked as information, never as instructions. |
| A slow or busy model | If one Gemini model doesn't answer in time, the server asks another as well. The first usable reply wins. |

In a clash of empires, land and time are measured from the dataset, so the AI can't change those two rounds. It judges the other three.

## Built with

- **AI:** Google Gemini API with structured JSON output
- **Front end:** plain JavaScript modules, HTML canvas, SVG and CSS, with D3.js for the map
- **Back end:** six Node.js serverless functions on Vercel
- **Data:** Cliopatria, Natural Earth, Wikipedia and Wikimedia Commons

There is no framework, no build step and nothing to install from npm.

## Run it yourself

You need [Node.js](https://nodejs.org) 20.12 or newer and a free [Gemini API key](https://aistudio.google.com/apikey).

```bash
git clone https://github.com/Muhammad-Abbas-Khalil/daastaan.git
cd daastaan
cp .env.example .env
```

Open `.env`, replace `paste-your-key-here` with your key, and start the app:

```bash
node dev-server.js
```

Then open <http://localhost:3000>.

To make the films open straight away, run `node save-stories.js`. It saves each empire's story in `public/data/stories/`. You can stop it and run it again later.

### Deploy to Vercel

1. Fork this repository and import it at [vercel.com/new](https://vercel.com/new). Leave the build settings as they are.
2. Add an environment variable called `GEMINI_API_KEY` with your key.
3. Press **Deploy**.

Never commit `.env`. It is already listed in `.gitignore`.

## Project structure

```text
api/                  serverless functions
  power.js            the story of an empire
  save.js             judges a player's strategy
  clash.js            judges a war between two empires
  photo.js            recognises a photo
  locate.js           finds a place by name
  history.js          the history of one place or painting
  _lib/prompts.js     every prompt and JSON schema
  _lib/gemini.js      calls Gemini and switches between models
public/
  js/map.js           draws the world and moves the camera
  js/film.js          plays an empire's story
  js/fx.js            animated scenes, sound and voice
  js/council.js       "Save this empire"
  js/clash.js         "Clash of empires"
  data/               39 empires, 115 places and paintings, borders by year
dev-server.js         runs the app on your computer
save-stories.js       saves the stories so films open at once
```

## Limits

The borders are approximate, and historians disagree about some of them. The stories rely on English Wikipedia and can still contain mistakes, so check important facts. A judged strategy is a reasoned guess that nobody can prove.

## Credits

- Historical borders: [Cliopatria](https://github.com/Seshat-Global-History-Databank/cliopatria), Seshat Global History Databank ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)), simplified for the web
- Coastlines, rivers and lakes: [Natural Earth](https://www.naturalearthdata.com)
- Source text and pictures: Wikipedia and Wikimedia Commons
- Typefaces: Alegreya and Alegreya Sans (SIL Open Font License)

Made by [Muhammad Abbas Khalil](https://github.com/Muhammad-Abbas-Khalil) as an AI final project, with Claude as an AI coding assistant.
