// Token counting engine. Everything loads from this page's own files: no network calls to anyone else.
// Exact: OpenAI o200k (gpt-tokenizer) and open models (Hugging Face tokenizer files as JS modules).
// Estimate: Claude, whose tokenizer is not public, scaled from the o200k split by kind of text.
import * as o200k from './vendor/gpt-tokenizer-o200k.mjs';
import { Tokenizer } from './vendor/tokenizers.mjs';

// Claude (Opus 4.7 and later) versus o200k, per kind of line.
// Measured with Anthropic's count_tokens on Claude Sonnet 5.6 (Dec 29, 2026): English 1.50, German 2.31,
// Russian 1.67, Armenian 1.97, Chinese 1.46, Python 1.47. Other Latin-script languages also from a
// published test (Spanish, French, Portuguese about 1.8), so Latin-script non-English uses 2.1. Each kind measured on one short sample.
const CLAUDE = { prose: 1.5, latin: 2.1, cyrillic: 1.67, other: 1.97, cjk: 1.46, code: 1.47 };
const SPREAD = { prose: 0.1, latin: 0.15, cyrillic: 0.15, other: 0.15, cjk: 0.15, code: 0.1 };
const NONE = { allowedSpecial: new Set(), disallowedSpecial: new Set() };

const hf = new Map();
export async function load(id) {
  if (hf.has(id)) return;
  const m = await import(`./tok/${id}.js`);
  hf.set(id, new Tokenizer(m.default, m.config || {}));
}
export const ready = id => id === 'o200k' || hf.has(id);

function ids(id, text) {
  if (!text) return [];
  if (id === 'o200k') return o200k.encode(text, NONE);
  return hf.get(id).encode(text, { add_special_tokens: false }).ids;
}
export function count(id, text) {
  if (!text) return 0;
  if (id === 'o200k') return o200k.countTokens(text, NONE);
  return ids(id, text).length;
}

const CJK = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af\uf900-\ufaff]/gu;
const LATIN = /[A-Za-z\u00c0-\u024f]/gu;
const LETTER = /\p{L}/gu;
const CYR = /[\u0370-\u03ff\u0400-\u052f]/gu;
const ACCENT = /[\u00c0-\u024f]/gu;
const EN = /\b(the|and|of|to|is|are|for|that|with|we|you|it|this|on|in|be|have)\b/gi;
const FOREIGN = /\b(der|die|das|und|ist|nicht|mit|für|wir|ein|eine|el|la|los|las|que|y|es|por|para|una|les|des|une|et|est|pour|nous|não|com|uma|il|che|di|per|non|het|een|niet|och|att|jest|nie|się)\b/gi;
const CODEISH = /(^\s{2,}\S|[{};]\s*$|=>|::|\)\s*\{|^\s*(def|class|function|const|let|var|import|from|return|if|for|while|#include|public|private|SELECT|FROM|WHERE)\b|^\s*["']?[\w-]+["']?\s*:\s*["'{\[\d]|<\/?\w+[^>]*>)/;
export function kind(line) {
  const t = line.trim();
  if (!t) return 'prose';
  const cjk = (t.match(CJK) || []).length;
  const letters = (t.match(LETTER) || []).length;
  if (cjk && cjk / Math.max(letters, 1) > 0.3) return 'cjk';
  const latin = (t.match(LATIN) || []).length;
  if (letters > 4 && (letters - latin - cjk) / letters > 0.4) return (t.match(CYR) || []).length / letters > 0.4 ? 'cyrillic' : 'other';
  const sym = (t.match(/[^\p{L}\p{N}\s]/gu) || []).length;
  if (CODEISH.test(line) || sym / t.length > 0.18) return 'code';
  const en = (t.match(EN) || []).length, fo = (t.match(FOREIGN) || []).length;
  if (fo > en || (t.match(ACCENT) || []).length / Math.max(letters, 1) > 0.03) return 'latin';
  return 'prose';
}
export function claude(text) {
  if (!text) return { n: 0, lo: 0, hi: 0 };
  const groups = { prose: [], latin: [], cyrillic: [], other: [], cjk: [], code: [] };
  for (const l of text.split('\n')) groups[kind(l)].push(l);
  let n = 0, lo = 0, hi = 0;
  for (const k in groups) {
    if (!groups[k].length) continue;
    const e = count('o200k', groups[k].join('\n')) * CLAUDE[k];
    n += e; lo += e * (1 - SPREAD[k]); hi += e * (1 + SPREAD[k]);
  }
  return { n: Math.round(n), lo: Math.round(lo), hi: Math.round(hi) };
}

// Tokens as text pieces. Bytes of one character split over tokens are joined into one piece.
export function pieces(id, text, limit) {
  const all = ids(id, text);
  const list = all.slice(0, limit);
  const out = [];
  if (id === 'o200k') {
    let i = 0;
    while (i < list.length) {
      let j = i, s = o200k.decode([list[i]]);
      while (s.includes('\uFFFD') && j < list.length - 1 && j - i < 6) { j++; s = o200k.decode(list.slice(i, j + 1)); }
      out.push([s, list.slice(i, j + 1)]);
      i = j + 1;
    }
  } else {
    const tk = hf.get(id);
    const st = tk.decode_stream({ skip_special_tokens: false, clean_up_tokenization_spaces: false });
    let held = [];
    for (const t of list) {
      held.push(t);
      const s = st ? st.step(t) : tk.decode([t], { clean_up_tokenization_spaces: false });
      if (s !== '') { out.push([s, held]); held = []; }
    }
    if (held.length) out.push([st ? st.finish() : '', held]);
  }
  return { pieces: out, total: all.length };
}
