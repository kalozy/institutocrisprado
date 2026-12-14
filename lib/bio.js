/**
 * Páginas de links da bio (institutocrisprado.com.br/<endereço>).
 * Criadas e editadas no painel; o mesmo código monta a página pública e a prévia do painel.
 */
import crypto from 'node:crypto';
import { q } from './db.js';
import { incEvent } from './store.js';
import { nowLocal, today, addDays, str } from './util.js';

/** Endereços que já são usados pelo site (ou pelos atalhos) e não podem virar página de bio. */
export const RESERVED = new Set([
  'api', 'admin', 'assets', 'bio', 'index', 'www', 'robots', 'sitemap', 'favicon',
  'start-lips', 'start-rino', 'transforme-faces-com-fios', 'desafio-faces-com-fios',
  'startlips', 'startrino', 'transforme', 'desafio', 'cursos', 'sobre', 'procedimentos', 'contato', 'resultados'
]);
/** Pastas do site: se alguém abrir sem a barra no fim, manda para a página certa. */
export const SITE_DIRS = new Set(['admin', 'start-lips', 'start-rino', 'transforme-faces-com-fios', 'desafio-faces-com-fios']);

export const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/;
const ID_RE = /^[a-z0-9]{4,16}$/;
const IMG_RE = /^[a-f0-9]{24}$/;
const SITE_HOSTS = /^(www\.)?institutocrisprado\.com\.br$/i;
const LIMITS = { name: 80, subtitle: 240, text: 160, url: 1000, items: 60, socials: 10 };

export const isSlug = (s) => typeof s === 'string' && SLUG_RE.test(s) && !s.includes('--');

/* ---------- links ---------- */

/** Aceita https, http, mailto, tel e caminhos do próprio site; completa "@perfil", "wa.me/..." e "dominio.com". */
export function normalizeUrl(raw) {
  let u = String(raw || '').trim();
  if (!u) return '';
  if (/^@[A-Za-z0-9._]{1,30}$/.test(u)) return 'https://instagram.com/' + u.slice(1);
  if (u.startsWith('/') && !u.startsWith('//')) return u;
  if (/^(mailto|tel):/i.test(u)) return u;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(u)) u = 'https://' + u.replace(/^\/+/, '');
  try {
    const p = new URL(u);
    if (!/^https?:$/.test(p.protocol) || !p.hostname.includes('.')) return null;
    return p.toString();
  } catch { return null; }
}

/** Links para o próprio site ganham UTMs, para o lead aparecer no painel com origem "instagram / bio". */
function withUtm(url, slug) {
  try {
    const internal = url.startsWith('/');
    const p = new URL(url, 'https://institutocrisprado.com.br');
    if (!internal && !SITE_HOSTS.test(p.hostname)) return url;
    if ([...p.searchParams.keys()].some((k) => k.startsWith('utm_'))) return url;
    p.searchParams.set('utm_source', 'instagram');
    p.searchParams.set('utm_medium', 'bio');
    p.searchParams.set('utm_campaign', slug);
    return internal ? p.pathname + p.search + p.hash : p.toString();
  } catch { return url; }
}

/* ---------- dados ---------- */

const newId = () => crypto.randomBytes(4).toString('hex').slice(0, 7);
const img = (v) => (IMG_RE.test(String(v || '')) ? String(v) : '');
const dim = (v) => { const n = Math.round(Number(v) || 0); return n > 0 && n <= 4000 ? n : 0; };

/**
 * Limpa o que veio do painel. Devolve { data, errors }; errors aponta o campo com problema.
 */
export function cleanData(input) {
  const d = input && typeof input === 'object' ? input : {};
  const errors = [];
  const out = {
    name: str(d.name, LIMITS.name),
    subtitle: str(d.subtitle, LIMITS.subtitle),
    cover: img(d.cover), coverW: dim(d.coverW), coverH: dim(d.coverH),
    items: [], socials: []
  };
  if (!out.name) errors.push({ field: 'name', message: 'Escreva o nome que aparece no topo da página.' });
  const seen = new Set();
  (Array.isArray(d.items) ? d.items : []).slice(0, LIMITS.items).forEach((it, i) => {
    if (!it || typeof it !== 'object') return;
    let id = ID_RE.test(String(it.id || '')) ? String(it.id) : newId();
    while (seen.has(id)) id = newId();
    seen.add(id);
    const text = str(it.text, LIMITS.text);
    if (it.type === 'section') {
      if (text) out.items.push({ id, type: 'section', text });
      return;
    }
    const rawUrl = str(it.url, LIMITS.url);
    if (!text && !rawUrl) return; // linha vazia: ignora
    const url = normalizeUrl(rawUrl);
    if (!text) errors.push({ field: 'item', index: i, message: `Link ${i + 1}: escreva o texto do botão.` });
    if (!rawUrl) errors.push({ field: 'item', index: i, message: `Link ${i + 1}: cole o endereço para onde o botão leva.` });
    else if (!url) errors.push({ field: 'item', index: i, message: `Link ${i + 1}: o endereço "${rawUrl.slice(0, 60)}" não é válido. Use https://…, @perfil, mailto: ou tel:.` });
    out.items.push({ id, type: 'link', text, url: url || '', thumb: img(it.thumb), highlight: !!it.highlight });
  });
  (Array.isArray(d.socials) ? d.socials : []).slice(0, LIMITS.socials).forEach((s, i) => {
    if (!s || typeof s !== 'object') return;
    const text = str(s.text, 60); const rawUrl = str(s.url, LIMITS.url) || (/^@/.test(text) ? text : '');
    if (!text && !rawUrl) return;
    const url = normalizeUrl(rawUrl);
    if (!url) { errors.push({ field: 'social', index: i, message: `Rodapé, item ${i + 1}: o endereço não é válido.` }); return; }
    out.socials.push({ text: text || rawUrl, url });
  });
  return { data: out, errors };
}

/* ---------- banco ---------- */

const parse = (s) => { try { return JSON.parse(s || '{}'); } catch { return {}; } };

export async function getBio(slug) {
  const r = await q('SELECT slug, title, data, published, created_at, updated_at FROM bios WHERE slug = $1', [slug]);
  if (!r[0]) return null;
  return { ...r[0], data: parse(r[0].data) };
}

export async function listBios() {
  const rows = await q('SELECT slug, title, data, published, updated_at FROM bios ORDER BY updated_at DESC');
  const from = addDays(today(), -29);
  const ev = await q("SELECT product, name, SUM(n)::int AS n FROM events WHERE product LIKE 'bio:%' AND day >= $1 GROUP BY product, name", [from]);
  const stat = {};
  for (const e of ev) {
    const s = (stat[e.product.slice(4)] ||= { views: 0, clicks: 0 });
    if (e.name === 'view') s.views += e.n; else if (e.name.startsWith('click:')) s.clicks += e.n;
  }
  return rows.map((r) => {
    const d = parse(r.data);
    return {
      slug: r.slug, title: r.title, published: !!r.published, updated_at: r.updated_at,
      cover: d.cover || '', links: (d.items || []).filter((i) => i.type === 'link').length,
      views: stat[r.slug]?.views || 0, clicks: stat[r.slug]?.clicks || 0
    };
  });
}

/** Cliques por link nos últimos 30 dias. */
export async function bioClicks(slug) {
  const rows = await q("SELECT name, SUM(n)::int AS n FROM events WHERE product = $1 AND day >= $2 GROUP BY name", ['bio:' + slug, addDays(today(), -29)]);
  const out = { views: 0, clicks: {} };
  for (const r of rows) { if (r.name === 'view') out.views = r.n; else if (r.name.startsWith('click:')) out.clicks[r.name.slice(6)] = r.n; }
  return out;
}

/** Cria ou atualiza; com `old` diferente, troca o endereço e leva junto as estatísticas. */
export async function saveBio({ slug, old, data, published }) {
  const now = nowLocal();
  if (old && old !== slug) {
    const r = await q('UPDATE bios SET slug = $1, title = $2, data = $3, published = $4, updated_at = $5 WHERE slug = $6 RETURNING slug', [slug, data.name, JSON.stringify(data), published, now, old]);
    if (r[0]) {
      try { await q('UPDATE events SET product = $1 WHERE product = $2', ['bio:' + slug, 'bio:' + old]); } catch { /* estatísticas antigas ficam no endereço anterior */ }
      return;
    }
  }
  await q(`INSERT INTO bios (slug, title, data, published, created_at, updated_at) VALUES ($1, $2, $3, $4, $5, $5)
           ON CONFLICT (slug) DO UPDATE SET title = EXCLUDED.title, data = EXCLUDED.data, published = EXCLUDED.published, updated_at = EXCLUDED.updated_at`,
  [slug, data.name, JSON.stringify(data), published, now]);
}

export async function slugTaken(slug) {
  const r = await q('SELECT 1 FROM bios WHERE slug = $1', [slug]);
  return !!r[0];
}

export async function deleteBio(slug) {
  const page = await getBio(slug);
  if (!page) return false;
  const ids = [page.data.cover, ...(page.data.items || []).map((i) => i.thumb)].filter((x) => IMG_RE.test(String(x || '')));
  await q('DELETE FROM bios WHERE slug = $1', [slug]);
  if (ids.length) await q('DELETE FROM bio_images WHERE id = ANY($1::text[])', [ids]);
  await q('DELETE FROM events WHERE product = $1', ['bio:' + slug]);
  return true;
}

const MIMES = { 'image/webp': 1, 'image/jpeg': 1, 'image/png': 1 };
/** Guarda uma imagem já reduzida no navegador (data URL). Máximo 1,5 MB. */
export async function saveImage(dataUrl) {
  const m = /^data:(image\/(?:webp|jpeg|png));base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ''));
  if (!m || !MIMES[m[1]]) return { error: 'Envie uma imagem JPG, PNG ou WebP.' };
  const bytes = Math.floor(m[2].length * 3 / 4);
  if (bytes > 1.5 * 1024 * 1024) return { error: 'Imagem grande demais. Use uma foto com até 1,5 MB.' };
  const id = crypto.randomBytes(12).toString('hex');
  await q('INSERT INTO bio_images (id, mime, data, created_at) VALUES ($1, $2, $3, $4)', [id, m[1], m[2], nowLocal()]);
  return { id };
}

export async function getImage(id) {
  if (!IMG_RE.test(String(id || ''))) return null;
  const r = await q('SELECT mime, data FROM bio_images WHERE id = $1', [id]);
  return r[0] ? { mime: r[0].mime, body: Buffer.from(r[0].data, 'base64') } : null;
}

export async function track(slug, type, item) {
  if (!isSlug(slug)) return false;
  if (type !== 'view' && !(type === 'click' && ID_RE.test(String(item || '')))) return false;
  const r = await q('SELECT 1 FROM bios WHERE slug = $1 AND published', [slug]);
  if (!r[0]) return false;
  await incEvent('bio:' + slug, type === 'view' ? 'view' : 'click:' + item);
  return true;
}

/* ---------- HTML ---------- */

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
/** Texto do botão: escapa e transforma **trecho** em negrito. */
const rich = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
const plain = (s) => String(s || '').replace(/\*\*/g, '');
const imgUrl = (id) => '/api/bio?img=' + id;

const CHEVRON = '<svg class="bl__go" viewBox="0 0 20 20" aria-hidden="true"><path d="M7.5 4.5 13 10l-5.5 5.5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';

const CSS = `
@font-face{font-family:Cormorant;src:url(/assets/fonts/cormorant-normal.woff2) format("woff2");font-weight:300 700;font-display:swap}
@font-face{font-family:Montserrat;src:url(/assets/fonts/montserrat-normal.woff2) format("woff2");font-weight:300 700;font-display:swap}
:root{--paper:#FBF8F4;--card:#FFFDFB;--ink:#432F2B;--ink2:#74645E;--accent:#916B55;--gold:#D8BD97;--dark:#382722;--line:rgba(67,47,43,.13)}
*,*::before,*::after{box-sizing:border-box}
html{-webkit-text-size-adjust:100%;text-size-adjust:100%}
body{margin:0;background:#F1E9E1;color:var(--ink);font:400 15px/1.45 Montserrat,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;-webkit-font-smoothing:antialiased}
a{color:inherit}
:focus-visible{outline:2px solid var(--accent);outline-offset:3px;border-radius:8px}
.bio{max-width:520px;margin:0 auto;min-height:100dvh;background:var(--paper);padding-bottom:calc(36px + env(safe-area-inset-bottom))}
@media (min-width:560px){body{padding:28px 0}.bio{min-height:auto;border-radius:28px;overflow:hidden;box-shadow:0 30px 80px -40px rgba(56,39,34,.45)}}
.bio__cover{position:relative;margin:0;background:#E9DED4}
.bio__cover img{display:block;width:100%;height:100%;object-fit:cover}
.bio__cover::after{content:"";position:absolute;left:0;right:0;bottom:0;height:34%;background:linear-gradient(to bottom,rgba(251,248,244,0),var(--paper) 92%)}
.bio__head{text-align:center;padding:0 22px}
.bio__cover + .bio__head{margin-top:-46px;position:relative}
.bio__head:first-child{padding-top:44px}
.bio__name{font:600 clamp(34px,9vw,42px)/1 Cormorant,Georgia,serif;letter-spacing:-.01em;margin:0;text-wrap:balance}
.bio__sub{margin:10px auto 0;max-width:34ch;color:var(--ink2);font-size:14.5px;text-wrap:pretty}
.bio__links{display:grid;gap:11px;padding:26px 18px 0}
.bio__sec{font:600 24px/1.15 Cormorant,Georgia,serif;margin:18px 4px 2px;text-wrap:balance}
.bl{position:relative;display:flex;align-items:center;gap:14px;min-height:66px;padding:9px 46px 9px 9px;background:var(--card);border:1px solid var(--line);border-radius:18px;text-decoration:none;box-shadow:0 1px 0 rgba(67,47,43,.04);transition:transform .15s ease,box-shadow .2s ease,border-color .2s ease;-webkit-tap-highlight-color:transparent}
.bl:hover{border-color:rgba(145,107,85,.45);box-shadow:0 10px 24px -16px rgba(56,39,34,.5)}
.bl:active{transform:scale(.985)}
.bl--plain{padding-left:20px}
.bl__thumb{flex:none;width:48px;height:48px;border-radius:12px;overflow:hidden;background:#F1E7E1}
.bl__thumb img{display:block;width:100%;height:100%;object-fit:cover}
.bl__text{flex:1;min-width:0;font-size:15px;line-height:1.35;text-wrap:pretty}
.bl__text strong{font-weight:700}
.bl__go{position:absolute;right:16px;top:50%;width:18px;height:18px;margin-top:-9px;color:var(--accent);opacity:.8}
.bl--hi{background:var(--ink);border-color:var(--ink);color:var(--paper);box-shadow:0 14px 30px -18px rgba(56,39,34,.75)}
.bl--hi:hover{border-color:var(--gold)}
.bl--hi .bl__thumb{box-shadow:0 0 0 1.5px var(--gold)}
.bl--hi .bl__go{color:var(--gold);opacity:1}
.bio__foot{padding:30px 18px 0;text-align:center}
.socials{display:flex;flex-wrap:wrap;justify-content:center;gap:8px;margin:0;padding:0;list-style:none}
.socials a{display:inline-flex;align-items:center;min-height:40px;padding:0 16px;border:1px solid var(--line);border-radius:999px;text-decoration:none;font-weight:600;font-size:13.5px;background:var(--card)}
.socials a:hover{border-color:rgba(145,107,85,.45)}
.home{display:inline-block;margin-top:22px;color:var(--ink2);font-size:12.5px;text-decoration:none}
.home:hover{text-decoration:underline}
@media (prefers-reduced-motion:reduce){.bl{transition:none}}
`;

/** Página pública (ou prévia do painel, sem rastreamento e sem sair da página ao clicar). */
export function renderBio(page, { origin = '', preview = false } = {}) {
  const d = page.data || {};
  const slug = page.slug || 'nova';
  const name = d.name || 'Sem nome';
  const desc = d.subtitle || `Links de ${name}`;
  const ratio = d.coverW && d.coverH ? Math.min(Math.max(d.coverW / d.coverH, 0.75), 1.78) : 0.8;
  const cover = d.cover
    ? `<figure class="bio__cover" style="aspect-ratio:${ratio.toFixed(3)}"><img src="${imgUrl(d.cover)}" alt="" fetchpriority="high" decoding="async"${d.coverW ? ` width="${d.coverW}" height="${d.coverH}"` : ''}></figure>`
    : '';
  const items = (d.items || []).map((it) => {
    if (it.type === 'section') return `<h2 class="bio__sec">${esc(it.text)}</h2>`;
    if (!it.url) return '';
    const href = withUtm(it.url, slug);
    const thumb = it.thumb ? `<span class="bl__thumb"><img src="${imgUrl(it.thumb)}" alt="" width="48" height="48" loading="lazy" decoding="async"></span>` : '';
    const cls = 'bl' + (it.highlight ? ' bl--hi' : '') + (thumb ? '' : ' bl--plain');
    return `<a class="${cls}" href="${esc(href)}" data-i="${esc(it.id)}" data-n="${esc(plain(it.text).slice(0, 100))}">${thumb}<span class="bl__text">${rich(it.text)}</span>${CHEVRON}</a>`;
  }).join('\n    ');
  const socials = (d.socials || []).length
    ? `<ul class="socials">${d.socials.map((s) => `<li><a href="${esc(s.url)}" data-i="s" data-n="${esc(s.text)}">${esc(s.text)}</a></li>`).join('')}</ul>` : '';
  const abs = (p) => (origin ? origin + p : p);

  const tracking = preview
    ? '' // a prévia roda sem scripts; os links abrem "em nova aba", o que o quadro da prévia bloqueia
    : `<script>
(function(){
  var S=${JSON.stringify(slug)};
  function beacon(t,i){try{var b=JSON.stringify({s:S,t:t,i:i||''});if(navigator.sendBeacon&&navigator.sendBeacon('/api/bio',new Blob([b],{type:'application/json'})))return;fetch('/api/bio',{method:'POST',headers:{'Content-Type':'application/json'},body:b,keepalive:true});}catch(e){}}
  try{if(!sessionStorage.getItem('cp_bio_'+S)){sessionStorage.setItem('cp_bio_'+S,'1');beacon('view');}}catch(e){beacon('view');}
  document.addEventListener('click',function(e){
    var a=e.target.closest&&e.target.closest('a[data-i]');if(!a)return;
    var i=a.getAttribute('data-i');if(i!=='s')beacon('click',i);
    if(window.CP)CP.send('ClickBio',{content_name:a.getAttribute('data-n')||'',position:S});
    if(e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
    if(!(window.CP&&CP.isPixelReady()&&window.fbq&&window.fbq.callMethod))return;
    e.preventDefault();var u=a.href;setTimeout(function(){location.href=u;},250);
  });
})();
</script>`;

  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(name)}</title>
<meta name="description" content="${esc(desc)}">
${preview ? '<meta name="robots" content="noindex">\n<base target="_blank">' : `<link rel="canonical" href="${esc(abs('/' + slug))}">`}
<meta name="theme-color" content="#FBF8F4">
<link rel="icon" href="/assets/instituto/01-imagem.webp" type="image/webp">
<meta property="og:type" content="website">
<meta property="og:locale" content="pt_BR">
<meta property="og:title" content="${esc(name)}">
<meta property="og:description" content="${esc(desc)}">
${d.cover ? `<meta property="og:image" content="${esc(abs(imgUrl(d.cover)))}">\n<meta name="twitter:card" content="summary_large_image">` : ''}
<link rel="preload" href="/assets/fonts/montserrat-normal.woff2" as="font" type="font/woff2" crossorigin>
<style>${CSS}</style>
${preview ? '' : `<script>window.CP_PAGE={product:'bio'};</script>\n<script src="/assets/cp-track.js" defer></script>`}
</head>
<body>
<main class="bio">
  ${cover}
  <header class="bio__head">
    <h1 class="bio__name">${esc(name)}</h1>
    ${d.subtitle ? `<p class="bio__sub">${esc(d.subtitle)}</p>` : ''}
  </header>
  <nav class="bio__links" aria-label="Links">
    ${items}
  </nav>
  <footer class="bio__foot">
    ${socials}
    <a class="home" href="${esc(withUtm('/', slug))}" data-i="s" data-n="Instituto Cris Prado">Instituto Cris Prado</a>
  </footer>
</main>
${tracking}
</body>
</html>`;
}

export function renderNotFound() {
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Página não encontrada</title><style>${CSS}.nf{padding:80px 24px;text-align:center}.nf p{color:var(--ink2)}.nf a{display:inline-flex;margin-top:18px;min-height:46px;align-items:center;padding:0 22px;border-radius:999px;background:var(--ink);color:var(--paper);text-decoration:none;font-weight:600}</style></head><body><main class="bio nf"><h1 class="bio__name">Página não encontrada</h1><p>O endereço pode ter mudado ou a página foi tirada do ar.</p><a href="/">Ir para o Instituto Cris Prado</a></main></body></html>`;
}
