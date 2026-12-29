// Token Counter. Everything runs on this page from its own files; no API keys, no outside calls except the lead form.
{
const CONFIG = {
  formEndpoint: 'https://formspree.io/f/xlgzzlkg', // same form as metricailab.com's contact page
  tools: [
    { name: 'Token Saver', url: 'https://claude.ai/artifact/JUqHEhmbmCY3LC7UbQigg3' },
    { name: 'Serving Score', url: 'https://claude.ai/artifact/VhViNGA4quzg5echxuirTu' },
    { name: 'AI Readiness Ladder', url: 'https://claude.ai/artifact/N7iJd9easKoYt663GbJvXx' }
  ]
};

// tok: tokenizer to run. acc: exact | close | est. Order: newest releases first.
const MODELS = [
  { id: 'claude', name: 'Claude', c: '#e8590c', tok: 'o200k', acc: 'est',
    tip: 'Estimate. Claude’s tokenizer isn’t public, so we scale GPT’s count by ratios measured with Anthropic’s own counter: about 1.5× for English and code, 2× for Armenian and German. Usually within ±10 to 15%. Covers Claude Opus 4.7 and later, including Opus 5.6 and Sonnet 5.6.' },
  { id: 'gpt', name: 'GPT', c: '#0a5cff', tok: 'o200k', acc: 'exact' },
  { id: 'gemini', name: 'Gemini', c: '#f2a100', tok: 'gemma3', acc: 'close',
    tip: 'Very close. Uses the Gemma 3 tokenizer, which Google’s own offline counter uses for Gemini 2.0 and later. Newest models may differ slightly.' },
  { id: 'ayb', name: 'Ayb', c: '#e63946', tok: 'ayb', acc: 'exact' },
  { id: 'deepseek', name: 'DeepSeek', c: '#00a05a', tok: 'deepseek_v4', acc: 'exact' },
  { id: 'qwen', name: 'Qwen', c: '#7b3fe4', tok: 'qwen3', acc: 'exact' }
];
const LOAD = ['ayb', 'deepseek_v4', 'qwen3', 'gemma3'];
const LIMIT = 4000;
const SAMPLE = `You are a support assistant for an online store. Answer in the customer's language, keep replies under 80 words, and never promise refunds before checking the order.

Customer: Hi, my order #10293 arrived without the charger. Can you send it separately?

Բարև, պատվերս եկավ առանց լիցքավորիչի։ Կարո՞ղ եք այն առանձին ուղարկել։

{"order_id": "A-10293", "items": [{"sku": "KB-204", "qty": 1}], "status": "delivered"}`; // tokens coloured; the rest shows as plain text

const $ = id => document.getElementById(id);
const esc = s => s.replace(/[&<>]/g, c => c === '&' ? '&amp;' : c === '<' ? '&lt;' : '&gt;');
const fmt = n => Math.round(n).toLocaleString('en-US');
const src = $('src'), mirror = $('mirror');
let E = null;               // engine module, once loaded
const ready = new Set();    // tokenizers ready
const failed = new Set();
let sel = 'gpt', counts = {}, timer = 0, lastPieces = null;
try { sel = localStorage.getItem('tc:sel') || 'gpt'; } catch {}
if (!MODELS.some(m => m.id === sel)) sel = 'gpt';
const cur = () => MODELS.find(m => m.id === sel);

// ---------- model cells ----------
$('models').innerHTML = MODELS.map(m => `
  <div class="m" role="button" tabindex="0" data-id="${m.id}" style="--c:${m.c}" aria-pressed="${m.id === sel}">
    <span class="name">${m.name}${m.tip ? ` <span class="info" tabindex="0" role="note" aria-label="${m.tip}">i</span>` : ''}</span>
    <span class="num wait" id="n-${m.id}">0</span>
    <span class="meta" id="x-${m.id}"></span>
    ${m.tip ? `<span class="tip" aria-hidden="true">${m.tip}</span>` : ''}
  </div>`).join('');
// Links to the other tools are hidden for now; fill CONFIG.tools and uncomment to show them.
// $('tools').innerHTML = CONFIG.tools.map(t => `<a href="${t.url}">${t.name}</a>`).join('');

function pick(id) {
  sel = id;
  try { localStorage.setItem('tc:sel', id); } catch {}
  document.querySelectorAll('.m').forEach(el => el.setAttribute('aria-pressed', String(el.dataset.id === id)));
  paint(); colour();
}
$('models').addEventListener('click', e => {
  const info = e.target.closest('.info');
  if (info) { e.stopPropagation(); const m = info.closest('.m'); const open = !m.classList.contains('tipopen'); document.querySelectorAll('.m.tipopen').forEach(x => x.classList.remove('tipopen')); m.classList.toggle('tipopen', open); return; }
  const m = e.target.closest('.m'); if (m) pick(m.dataset.id);
});
$('models').addEventListener('keydown', e => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.classList.contains('m')) { e.preventDefault(); pick(e.target.dataset.id); }
});
document.addEventListener('click', e => { if (!e.target.closest('.info')) document.querySelectorAll('.m.tipopen').forEach(x => x.classList.remove('tipopen')); });

// ---------- counting ----------
function measure() {
  const t = src.value;
  if (!E) return;
  for (const m of MODELS) {
    if (m.acc === 'est') counts[m.id] = E.claude(t);
    else if (E.ready(m.tok)) counts[m.id] = { n: E.count(m.tok, t) };
  }
  paint();
}
function paint() {
  const t = src.value;
  const exact = MODELS.filter(m => m.acc !== 'est' && counts[m.id] && counts[m.id].n > 0);
  const low = exact.length > 1 ? Math.min(...exact.map(m => counts[m.id].n)) : 0;
  for (const m of MODELS) {
    const n = $('n-' + m.id), x = $('x-' + m.id), c = counts[m.id];
    if (!c) {
      n.textContent = failed.has(m.tok) ? '–' : '…';
      n.className = 'num wait';
      x.textContent = failed.has(m.tok) ? 'unavailable' : 'loading';
      x.className = 'meta';
      continue;
    }
    n.className = 'num' + (t ? '' : ' wait');
    n.textContent = (m.acc === 'est' && c.n ? '≈' : '') + fmt(c.n);
    if (!t) { x.textContent = ''; x.className = 'meta'; }
    else if (m.acc === 'est') { x.textContent = `${fmt(c.lo)} to ${fmt(c.hi)}`; x.className = 'meta'; }
    else if (low && c.n === low) { x.textContent = 'fewest'; x.className = 'meta low'; }
    else if (low) { x.textContent = `+${fmt((c.n / low - 1) * 100)}%`; x.className = 'meta'; }
    else { x.textContent = ''; x.className = 'meta'; }
  }
  const words = (t.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) || []).length;
  $('stats').innerHTML = `<b>${fmt([...t].length)}</b> characters · <b>${fmt(words)}</b> words`;
}

// ---------- the coloured copy under the textarea ----------
function plain() { mirror.innerHTML = esc(src.value) + ' '; lastPieces = null; $('box').classList.toggle('filled', !!src.value); }
function colour() {
  const t = src.value, m = cur();
  if (!$('show').checked || !t || !E || !E.ready(m.tok)) { plain(); return; }
  const p = E.pieces(m.tok, t, LIMIT);
  const shown = p.pieces.map(x => x[0]).join('');
  if (!t.startsWith(shown)) { plain(); return; } // never let the colours drift from the text
  mirror.innerHTML = p.pieces.map((x, i) => `<span class="c${i % 5}">${esc(x[0])}</span>`).join('') + esc(t.slice(shown.length)) + ' ';
  lastPieces = p;
}

function update() { measure(); colour(); }
src.addEventListener('input', () => {
  plain(); // keep the visible text in step on every keystroke
  clearTimeout(timer);
  timer = setTimeout(update, src.value.length > 30000 ? 280 : 70);
});
$('show').addEventListener('change', colour);
$('sample').addEventListener('click', () => { src.value = SAMPLE; src.dispatchEvent(new Event('input', { bubbles: true })); src.focus(); });

// ---------- loading: engine first (GPT and Claude), then the other tokenizers one by one ----------
plain(); paint();
import('./engine.js').then(async mod => {
  E = mod;
  update();
  for (const tok of LOAD) {
    await new Promise(r => setTimeout(r, 30));
    try { await E.load(tok); ready.add(tok); }
    catch (e) { failed.add(tok); console.error('tokenizer', tok, e); }
    measure();
    if (cur().tok === tok) colour();
  }
}).catch(e => {
  console.error(e);
  for (const m of MODELS) failed.add(m.tok);
  paint();
});

// ---------- lead form ----------
$('lead').addEventListener('submit', async e => {
  e.preventDefault();
  const email = $('lemail').value.trim(), use = $('luse').value.trim(), msg = $('leadmsg');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { msg.textContent = 'Please enter a valid email.'; return; }
  msg.textContent = 'Sending…';
  try {
    const r = await fetch(CONFIG.formEndpoint, { method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/json' }, body: JSON.stringify({ email, message: use, source: 'Token Counter', _subject: 'Token Counter: cost review request' }) });
    if (!r.ok) throw new Error(r.status);
    msg.textContent = 'Thanks. We’ll reply within two working days.';
    $('lemail').value = ''; $('luse').value = '';
  } catch {
    msg.textContent = 'This preview can’t send forms. On the live site this reaches Metric AI Lab directly.';
  }
});
}
