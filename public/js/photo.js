// Find a place from a photo: choose or drop a picture, the AI names it, and the map flies there.
import { recognise, esc } from './api.js';

const SIDE = 1024; // the longest side sent to the AI; bigger photos are made smaller first

async function shrink(file) {
  const img = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => { throw new Error('That file could not be opened as a photo. Try a JPG or PNG.'); });
  const s = Math.min(1, SIDE / Math.max(img.width, img.height)), c = document.createElement('canvas');
  c.width = Math.round(img.width * s); c.height = Math.round(img.height * s); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', .85);
}

export function createPhoto({ dialog, onFound }) {
  let picture = '', run = 0;
  const close = '<button class="close" data-close aria-label="Close"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 3l10 10M13 3 3 13"/></svg></button>';
  const pick = '<input type="file" id="photo-file" accept="image/*" hidden>';

  function start(message = '') {
    run++; dialog.innerHTML = `${close}${pick}<h2>What is this place?</h2><p>Add a photo of a place or a painting, and the map will take you there.</p>
      <label class="drop" for="photo-file" tabindex="0"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8h4l2-3h6l2 3h4v11H3z"/><circle cx="12" cy="13" r="3.600"/></svg><strong>Choose a photo</strong><span>or drop it here</span></label>
      ${message ? `<div class="trouble"><p>${esc(message)}</p></div>` : ''}<p class="small">The photo is sent to Google Gemini to be recognised. This app does not keep it.</p>`;
  }
  async function look(file) {
    const id = ++run;
    try {
      picture = await shrink(file);
      dialog.innerHTML = `${close}<h2>Looking for clues</h2><div class="shot"><img src="${picture}" alt="Your photo"><i class="beam"></i>${[[28, 30], [66, 24], [48, 52], [24, 70], [74, 66]].map(([x, y], i) => `<b style="left:${x}%;top:${y}%;--i:${i}"></b>`).join('')}</div><p role="status">Studying the shape, the stone and the style.</p>`;
      const found = await recognise(picture.split(',')[1]);
      if (id !== run) return;
      dialog.innerHTML = `${close}${pick}<h2>${esc(found.name)}</h2><div class="shot found"><img src="${picture}" alt="Your photo"></div>
        <p class="sure ${esc(found.sure)}">${{ certain: 'Almost certainly', likely: 'Very likely' }[found.sure] || 'My best guess'}</p><p>${esc(found.where)}. ${esc(found.clues)}</p>
        ${found.other ? `<p class="small">Not right? It could also be ${esc(found.other)}.</p>` : ''}<div class="row"><button class="go" data-go>Take me there</button><label class="plain" for="photo-file" tabindex="0">Another photo</label></div>`;
      dialog.querySelector('[data-go]').onclick = () => { dialog.close(); onFound(found); };
      dialog.querySelector('[data-go]').focus();
    } catch (e) { if (id === run) start(e.message); }
  }
  dialog.addEventListener('change', e => { if (e.target.files?.[0]) look(e.target.files[0]); });
  dialog.addEventListener('click', e => { if (e.target === dialog || e.target.closest('[data-close]')) dialog.close(); });
  dialog.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('label[for="photo-file"]')) { e.preventDefault(); dialog.querySelector('#photo-file').click(); } });
  dialog.addEventListener('dragover', e => { e.preventDefault(); dialog.querySelector('.drop')?.classList.add('over'); });
  dialog.addEventListener('dragleave', () => dialog.querySelector('.drop')?.classList.remove('over'));
  dialog.addEventListener('drop', e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) look(f); });
  dialog.addEventListener('close', () => run++);
  return { open() { start(); dialog.showModal(); } };
}
