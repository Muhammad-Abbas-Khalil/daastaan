// Fetches the Wikipedia article that the AI must work from. Giving the model a real
// source text ("grounding") is what keeps the histories from being made up.

const API = process.env.WIKI_BASE_URL || 'https://en.wikipedia.org/w/api.php';

export async function getArticle(title, maxChars = 14000) {
  if (!title) return null;
  const query = new URLSearchParams({
    action: 'query', format: 'json', formatversion: '2', redirects: '1',
    prop: 'extracts|coordinates', explaintext: '1', titles: title,
  });
  try {
    const res = await fetch(`${API}?${query}`, {
      headers: { 'user-agent': 'Daastaan/2.0 (student history project)' },
      signal: AbortSignal.timeout(8000),
    });
    const page = (await res.json()).query?.pages?.[0];
    if (!page || page.missing || !page.extract) return null;
    return { title: page.title, text: page.extract.slice(0, maxChars), lat: page.coordinates?.[0]?.lat, lng: page.coordinates?.[0]?.lon };
  } catch {
    return null; // the history can still be written, and the reader is told it had no source
  }
}
