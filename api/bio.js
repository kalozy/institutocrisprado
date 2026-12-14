/*
 * Páginas de links da bio.
 *   GET  /<endereço>          → (rota do vercel.json) página pública
 *   GET  /api/bio?img=<id>    → imagem enviada pelo painel
 *   POST /api/bio {s,t,i}     → conta visita (t=view) ou clique num link (t=click, i=id do link)
 */
import { query, readBody, send, siteOrigin } from '../lib/util.js';
import { getBio, getImage, renderBio, renderNotFound, track, isSlug, SITE_DIRS } from '../lib/bio.js';

function html(res, code, body, cache) {
  res.statusCode = code;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', cache);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(body);
}

export default async function handler(req, res) {
  const qs = query(req);
  try {
    if (req.method === 'POST') {
      const b = await readBody(req, 4096);
      await track(String(b.s || ''), String(b.t || ''), String(b.i || ''));
      return send(res, 200, { ok: true });
    }

    if (qs.img) {
      const im = await getImage(String(qs.img));
      if (!im) { res.statusCode = 404; return res.end(); }
      res.statusCode = 200;
      res.setHeader('Content-Type', im.mime);
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      return res.end(im.body);
    }

    const slug = String(qs.s || '').toLowerCase();
    // Pastas do site abertas sem a barra no fim: manda para a página certa.
    if (SITE_DIRS.has(slug)) {
      const rest = new URL(req.url, 'http://x').searchParams; rest.delete('s');
      const q = rest.toString();
      res.statusCode = 308; res.setHeader('Location', '/' + slug + '/' + (q ? '?' + q : '')); return res.end();
    }
    const page = isSlug(slug) ? await getBio(slug) : null;
    if (!page || !page.published) return html(res, 404, renderNotFound(), 'public, max-age=0, s-maxage=30');
    return html(res, 200, renderBio(page, { origin: siteOrigin(req) }), 'public, max-age=0, s-maxage=60, stale-while-revalidate=300');
  } catch (e) {
    console.error('bio', e);
    if (req.method === 'POST') return send(res, 200, { ok: false });
    return html(res, 500, renderNotFound(), 'no-store');
  }
}
