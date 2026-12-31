// Talks to the Gemini API. This file only ever runs on the server,
// so the API key is never sent to the browser.

const BASE = process.env.GEMINI_BASE_URL || 'https://generativelanguage.googleapis.com/v1beta';

// Tried in order. If one is busy, over its free quota or retired, the next one is used.
const MODELS = ['gemini-3.8-flash', 'gemini-3.5-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'];

export class AppError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

// Gemini has had more than one way to ask for JSON. We try the common one first,
// then simpler requests, so a change on Google's side does not break the app.
function requestBodies({ system, prompt, schema, temperature, image }) {
  const picture = image ? [{ inlineData: { mimeType: 'image/jpeg', data: image } }] : [];
  const common = {
    systemInstruction: { parts: [{ text: system }] },
    contents: [{ role: 'user', parts: [...picture, { text: prompt }] }],
  };
  const json = { temperature, responseMimeType: 'application/json', responseSchema: schema };
  return [
    { ...common, generationConfig: { ...json, thinkingConfig: { thinkingLevel: 'low' } } },
    { ...common, generationConfig: json },
    { ...common, contents: [{ role: 'user', parts: [...picture, { text: prompt + '\n\nReply with JSON only, matching this schema:\n' + JSON.stringify(schema) }] }], generationConfig: { temperature } },
  ];
}

function readJson(text) {
  const start = text.indexOf('{'), end = text.lastIndexOf('}');
  if (start < 0 || end < start) throw new Error('no JSON in the reply');
  return JSON.parse(text.slice(start, end + 1));
}

const wait = ms => new Promise(done => setTimeout(done, ms));

// Asks one model. Returns { data, model }, or throws. An AppError means that no other model would do better.
async function askModel(model, bodies, { key, check, deadline, stop, note }) {
  for (const body of bodies) {
    const left = deadline - Date.now();
    if (left < 1_000) throw new Error('out of time');
    const res = await fetch(`${BASE}/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify(body),
      signal: AbortSignal.any([stop, AbortSignal.timeout(left)]),
    });

    if (res.ok) {
      const reply = await res.json();
      const candidate = reply.candidates?.[0];
      if (reply.promptFeedback?.blockReason || candidate?.finishReason === 'SAFETY') {
        throw new AppError(422, 'The AI declined to write about that. Try wording it differently.');
      }
      const text = (candidate?.content?.parts || []).filter(p => !p.thought).map(p => p.text || '').join('');
      return { data: check(readJson(text)), model };
    }

    const problem = (await res.text()).slice(0, 400);
    if (res.status === 401 || ([400, 403].includes(res.status) && /API[_ ]key/i.test(problem))) {
      throw new AppError(500, 'Gemini did not accept the server’s API key. Check GEMINI_API_KEY in the hosting settings.');
    }
    if (res.status === 429) note.overQuota = true;
    // 400 = it disliked the request format, so try a simpler one. Anything else = give up on this model.
    if (res.status !== 400) throw new Error(`${res.status} ${problem}`);
  }
  throw new Error('refused every request format');
}

// Asks Gemini and returns { data, model }. `check` cleans the reply and throws if it is unusable.
// The free models are sometimes very slow. If one has not answered after `patience` milliseconds,
// the next is asked as well, and the first usable answer wins.
export async function askGemini({ system, prompt, schema, temperature = 0.4, image, check, patience = 15_000 }) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new AppError(500, 'The server has no Gemini API key yet. Add GEMINI_API_KEY in the hosting settings, then redeploy.');

  const models = [...new Set([process.env.GEMINI_MODEL, ...MODELS].filter(Boolean))];
  const bodies = requestBodies({ system, prompt, schema, temperature, image });
  const deadline = Date.now() + 112_000, stop = new AbortController(), note = { overQuota: false };
  const running = new Set();
  let answer, final;

  try {
    for (const model of models) {
      const attempt = askModel(model, bodies, { key, check, deadline, stop: stop.signal, note })
        .then(a => { answer ??= a; }, e => {
          if (e instanceof AppError) final ??= e;
          else if (!stop.signal.aborted) console.warn(model, e.message);
        })
        .finally(() => running.delete(attempt));
      running.add(attempt);
      // Wait for this answer, but not for ever. If every model asked so far has failed, move on at once.
      const until = Date.now() + patience;
      while (!answer && !final && running.size && Date.now() < until) {
        await Promise.race([...running, wait(until - Date.now())]);
      }
      if (answer || final) break;
    }
    while (!answer && !final && running.size) await Promise.race(running);
  } finally { stop.abort(); }

  if (answer) return answer;
  if (final) throw final;
  if (note.overQuota) throw new AppError(429, 'The free AI quota is used up for the moment. Wait a minute and try again.');
  if (Date.now() >= deadline - 1_000) throw new AppError(504, 'The AI took too long to answer. Try again.');
  throw new AppError(502, 'The AI could not be reached. Try again in a moment.');
}

// Shared error handling for every endpoint.
export const endpoint = (method, fn) => async (req, res) => {
  try {
    if (req.method !== method) throw new AppError(405, `Use ${method} for this address.`);
    await fn(req, res);
  } catch (e) {
    if (!(e instanceof AppError)) console.error(e);
    res.setHeader('Cache-Control', 'no-store');
    res.status(e.status || 500).json({ error: e instanceof AppError ? e.message : 'Something broke on the server. Try again.' });
  }
};

export const clean = (value, max) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
