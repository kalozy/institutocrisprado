/* Painel: páginas de links da bio (institutocrisprado.com.br/<endereço>). */
(function () {
  'use strict';
  var A = window.CPAdmin;
  if (!A) return;
  var $ = A.$, esc = A.esc, fmt = A.fmt;
  var B = { list: [], cur: null, stats: null, dirty: false, timer: 0, upload: null };
  var WA = 'https://wa.me/5511932361210?text=' + encodeURIComponent('Olá! Vim pelo Instagram e quero agendar minha avaliação com a Dra. Cris Prado.');
  var ICON = {
    up: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5 10 7.5l5 5"/></svg>',
    down: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 7.5 10 12.5l5-5"/></svg>',
    del: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h12M8 6V4.5h4V6m-6 0 .7 9.5h6.6L14 6"/></svg>'
  };

  function host() { return location.host; }
  function pageUrl(slug) { return location.origin + '/' + slug; }
  function imgUrl(id) { return '/api/bio?img=' + id; }
  function rid() { return Math.random().toString(36).slice(2, 9); }
  function show(edit) { $('#bioList').hidden = !!edit; $('#bioEdit').hidden = !edit; window.scrollTo(0, 0); }

  /* ---------- lista ---------- */
  function load() {
    if (B.cur && !$('#bioEdit').hidden) return; // já está editando
    $('#bioHost').textContent = host() + '/…';
    $('#bioEx').textContent = host() + '/cris';
    show(false);
    $('#bioRows').innerHTML = '<p class="empty">Carregando…</p>';
    A.api('bios').then(function (j) { B.list = j.items || []; renderList(); })
      .catch(function (e) { $('#bioRows').innerHTML = '<p class="empty">' + esc(e.message) + '</p>'; });
  }

  function renderList() {
    if (!B.list.length) {
      $('#bioRows').innerHTML = '<div class="bio-empty"><p>Nenhuma página de links ainda.</p><p>A primeira já vem com botões para os cursos, o WhatsApp de agendamento e o Instagram da Cris. É só revisar e publicar.</p><button type="button" class="btn pri" data-new>Criar a primeira página</button></div>';
      return;
    }
    $('#bioRows').innerHTML = B.list.map(function (b) {
      var url = pageUrl(b.slug);
      return '<div class="bio-row">' +
        (b.cover ? '<img class="bio-row__img" src="' + imgUrl(b.cover) + '" alt="" width="56" height="56" loading="lazy">' : '<span class="bio-row__img" aria-hidden="true"></span>') +
        '<div class="bio-row__main"><b>' + esc(b.title || b.slug) + '</b><span class="chip ' + (b.published ? 'on">No ar' : 'off">Fora do ar') + '</span>' +
        '<a class="bio-row__url" href="' + esc(url) + '" target="_blank" rel="noopener">' + esc(host() + '/' + b.slug) + '</a>' +
        '<div class="bio-row__meta num">' + fmt(b.links) + (b.links === 1 ? ' botão' : ' botões') + ' · ' + fmt(b.views) + (b.views === 1 ? ' visita e ' : ' visitas e ') + fmt(b.clicks) + (b.clicks === 1 ? ' clique' : ' cliques') + ' nos últimos 30 dias</div></div>' +
        '<div class="bio-row__act"><button type="button" class="btn sm" data-copy="' + esc(url) + '">Copiar link</button><a class="btn sm" href="' + esc(url) + '" target="_blank" rel="noopener">Abrir</a><button type="button" class="btn sm pri" data-edit="' + esc(b.slug) + '">Editar</button></div></div>';
    }).join('');
  }

  $('#bioRows').addEventListener('click', function (e) {
    var t = e.target.closest('button'); if (!t) return;
    if (t.hasAttribute('data-new')) return openEditor('');
    if (t.dataset.edit) return openEditor(t.dataset.edit);
    if (t.dataset.copy) copy(t.dataset.copy);
  });
  $('#bioNew').addEventListener('click', function () { openEditor(''); });

  function copy(text) {
    (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(function () { A.toast('Link copiado', text); })
      .catch(function () { window.prompt('Copie o link:', text); });
  }

  /* ---------- editor ---------- */
  function template() {
    var taken = B.list.map(function (b) { return b.slug; });
    return {
      old: '', slug: taken.indexOf('cris') < 0 ? 'cris' : '', published: true,
      data: {
        name: 'Dra. Cris Prado', subtitle: 'Harmonização facial e cursos para profissionais', cover: '', coverW: 0, coverH: 0,
        items: [
          { id: rid(), type: 'link', text: 'Quero agendar minha **avaliação**', url: WA, thumb: '', highlight: true },
          { id: rid(), type: 'section', text: 'Cursos para profissionais' },
          { id: rid(), type: 'link', text: 'Quero aprender o **Start Lips**', url: '/start-lips/', thumb: '', highlight: false },
          { id: rid(), type: 'link', text: 'Quero aprender o **Start Rino**', url: '/start-rino/', thumb: '', highlight: false },
          { id: rid(), type: 'link', text: 'Quero fazer a formação **Transforme Faces com Fios**', url: '/transforme-faces-com-fios/', thumb: '', highlight: false },
          { id: rid(), type: 'link', text: 'Quero participar do **Desafio Transforme Faces com Fios**', url: '/desafio-faces-com-fios/', thumb: '', highlight: false },
          { id: rid(), type: 'link', text: 'Conhecer o **Instituto Cris Prado**', url: '/', thumb: '', highlight: false }
        ],
        socials: [{ text: '@dra.crisprado', url: 'https://instagram.com/dra.crisprado' }]
      }
    };
  }

  function openEditor(slug) {
    B.stats = null; B.dirty = false;
    if (!slug) { B.cur = template(); renderEditor(); show(true); return; }
    A.api('bio', { slug: slug }).then(function (j) {
      var d = j.page.data || {};
      d.items = (d.items || []).map(function (i) { return Object.assign({ thumb: '', highlight: false, url: '' }, i); });
      d.socials = d.socials || [];
      B.cur = { old: j.page.slug, slug: j.page.slug, published: !!j.page.published, data: d };
      B.stats = j.stats || null;
      renderEditor(); show(true);
    }).catch(function (e) { A.toast('Não foi possível abrir', e.message); });
  }

  function renderEditor() {
    var c = B.cur, d = c.data;
    $('#beTitle').textContent = c.old ? 'Editar página' : 'Nova página';
    $('#beHostPrefix').textContent = host() + '/';
    $('#be-slug').value = c.slug; $('#be-name').value = d.name || ''; $('#be-sub').value = d.subtitle || '';
    $('#be-pub').checked = c.published !== false;
    $('#beDanger').hidden = !c.old;
    var open = $('#beOpen'); open.hidden = !c.old; if (c.old) open.href = pageUrl(c.old);
    clearErrors();
    renderCover(); renderItems(); renderSocials(); preview(true);
  }

  function renderCover() {
    var d = B.cur.data, el = $('#beCover');
    el.classList.toggle('has', !!d.cover);
    el.style.backgroundImage = d.cover ? 'url(' + imgUrl(d.cover) + ')' : '';
    el.setAttribute('aria-label', d.cover ? 'Trocar foto de capa' : 'Escolher foto de capa');
    $('#beCoverDel').hidden = !d.cover;
  }

  function renderItems() {
    var items = B.cur.data.items, n = items.length, clicks = (B.stats && B.stats.clicks) || {};
    $('#beItems').innerHTML = items.map(function (it, i) {
      var act = '<div class="bi__act"><button type="button" class="ib" data-act="up" aria-label="Subir"' + (i ? '' : ' disabled') + '>' + ICON.up + '</button>' +
        '<button type="button" class="ib" data-act="down" aria-label="Descer"' + (i < n - 1 ? '' : ' disabled') + '>' + ICON.down + '</button>' +
        '<button type="button" class="ib" data-act="del" aria-label="Remover">' + ICON.del + '</button></div>';
      if (it.type === 'section') {
        return '<div class="bi bi--sec" data-i="' + i + '"><div class="bi__top"><span class="bi__type">Título de seção</span>' + act + '</div>' +
          '<input type="text" data-f="text" maxlength="160" value="' + esc(it.text) + '" placeholder="Ex.: Cursos para profissionais" aria-label="Título da seção"></div>';
      }
      var c = clicks[it.id];
      return '<div class="bi" data-i="' + i + '"><div class="bi__top"><span class="bi__type">Botão</span>' +
        (B.stats ? '<span class="bi__clicks num">' + fmt(c || 0) + (c === 1 ? ' clique' : ' cliques') + ' em 30 dias</span>' : '') + act + '</div>' +
        '<div class="bi__grid"><button type="button" class="bi__thumb' + (it.thumb ? ' has' : '') + '" data-act="thumb" style="' + (it.thumb ? 'background-image:url(' + imgUrl(it.thumb) + ')' : '') + '" aria-label="' + (it.thumb ? 'Trocar miniatura' : 'Adicionar miniatura') + '"><span>+ foto</span></button>' +
        '<div class="bi__fields"><input type="text" data-f="text" maxlength="160" value="' + esc(it.text) + '" placeholder="Texto do botão, ex.: Quero aprender o **Start Rino**" aria-label="Texto do botão">' +
        '<input type="text" data-f="url" maxlength="1000" value="' + esc(it.url) + '" placeholder="https://…, @perfil ou /start-rino/" aria-label="Endereço do botão" inputmode="url" autocapitalize="none" spellcheck="false"></div></div>' +
        '<div class="bi__opts"><label><input type="checkbox" data-f="highlight"' + (it.highlight ? ' checked' : '') + '> Destacar este botão</label>' +
        (it.thumb ? '<button type="button" class="linkbtn" data-act="nothumb">Remover miniatura</button>' : '') + '</div></div>';
    }).join('') || '<p class="empty">Nenhum botão ainda.</p>';
  }

  function renderSocials() {
    var s = B.cur.data.socials;
    $('#beSocials').innerHTML = s.map(function (x, i) {
      return '<div class="soc" data-i="' + i + '"><input type="text" data-f="text" maxlength="60" value="' + esc(x.text) + '" placeholder="@dra.crisprado" aria-label="Texto">' +
        '<input type="text" data-f="url" maxlength="1000" value="' + esc(x.url) + '" placeholder="https://instagram.com/…" aria-label="Endereço" autocapitalize="none" spellcheck="false">' +
        '<button type="button" class="ib" data-act="del" aria-label="Remover">' + ICON.del + '</button></div>';
    }).join('');
  }

  function changed(full) { B.dirty = true; preview(false); if (full) renderItems(); }

  /* campos da página */
  $('#be-slug').addEventListener('input', function () {
    var v = this.value.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9-]+/g, '-').replace(/-{2,}/g, '-').replace(/^-/, '');
    if (v !== this.value) this.value = v;
    B.cur.slug = v; this.parentNode.classList.remove('err'); B.dirty = true;
  });
  $('#be-name').addEventListener('input', function () { B.cur.data.name = this.value; this.classList.remove('err'); changed(); });
  $('#be-sub').addEventListener('input', function () { B.cur.data.subtitle = this.value; changed(); });
  $('#be-pub').addEventListener('change', function () { B.cur.published = this.checked; B.dirty = true; });

  /* botões */
  $('#beItems').addEventListener('input', function (e) {
    var row = e.target.closest('[data-i]'); if (!row) return;
    var it = B.cur.data.items[Number(row.dataset.i)], f = e.target.dataset.f;
    if (!it || !f) return;
    it[f] = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    e.target.classList.remove('err'); row.classList.remove('bi--err');
    changed();
  });
  $('#beItems').addEventListener('click', function (e) {
    var b = e.target.closest('[data-act]'); if (!b) return;
    var row = b.closest('[data-i]'), i = Number(row.dataset.i), items = B.cur.data.items, act = b.dataset.act;
    if (act === 'up' && i > 0) { items.splice(i - 1, 0, items.splice(i, 1)[0]); changed(true); }
    else if (act === 'down' && i < items.length - 1) { items.splice(i + 1, 0, items.splice(i, 1)[0]); changed(true); }
    else if (act === 'del') { items.splice(i, 1); changed(true); }
    else if (act === 'nothumb') { items[i].thumb = ''; changed(true); }
    else if (act === 'thumb') pick({ kind: 'thumb', index: i });
  });
  $('#beAddLink').addEventListener('click', function () {
    B.cur.data.items.push({ id: rid(), type: 'link', text: '', url: '', thumb: '', highlight: false }); changed(true);
    var rows = document.querySelectorAll('#beItems .bi'); var last = rows[rows.length - 1]; if (last) { last.scrollIntoView({ block: 'center' }); last.querySelector('input').focus(); }
  });
  $('#beAddSec').addEventListener('click', function () {
    B.cur.data.items.push({ id: rid(), type: 'section', text: '' }); changed(true);
    var rows = document.querySelectorAll('#beItems .bi'); var last = rows[rows.length - 1]; if (last) { last.scrollIntoView({ block: 'center' }); last.querySelector('input').focus(); }
  });

  /* rodapé */
  $('#beSocials').addEventListener('input', function (e) {
    var row = e.target.closest('[data-i]'); if (!row) return;
    var s = B.cur.data.socials[Number(row.dataset.i)], f = e.target.dataset.f;
    if (s && f) { s[f] = e.target.value; changed(); }
  });
  $('#beSocials').addEventListener('click', function (e) {
    var b = e.target.closest('[data-act="del"]'); if (!b) return;
    B.cur.data.socials.splice(Number(b.closest('[data-i]').dataset.i), 1); renderSocials(); changed();
  });
  $('#beAddSoc').addEventListener('click', function () { B.cur.data.socials.push({ text: '', url: '' }); renderSocials(); var r = document.querySelectorAll('#beSocials .soc'); r[r.length - 1].querySelector('input').focus(); });

  /* fotos: reduzidas no navegador antes de subir */
  $('#beCover').addEventListener('click', function () { pick({ kind: 'cover' }); });
  $('#beCoverDel').addEventListener('click', function () { var d = B.cur.data; d.cover = ''; d.coverW = 0; d.coverH = 0; renderCover(); changed(); });
  function pick(target) { B.upload = target; var f = $('#beFile'); f.value = ''; f.click(); }
  $('#beFile').addEventListener('change', function () {
    var file = this.files && this.files[0], t = B.upload; if (!file || !t) return;
    var cover = t.kind === 'cover';
    A.toast('Enviando foto…', '');
    shrink(file, cover ? 1200 : 160, cover ? 1500 : 160, !cover).then(function (r) {
      return A.api('bio_upload', {}, { data: r.data }).then(function (j) {
        if (!j.id) throw new Error(j.error || 'Não foi possível enviar a foto.');
        if (cover) { B.cur.data.cover = j.id; B.cur.data.coverW = r.w; B.cur.data.coverH = r.h; renderCover(); changed(); }
        else if (B.cur.data.items[t.index]) { B.cur.data.items[t.index].thumb = j.id; changed(true); }
      });
    }).catch(function (e) { A.toast('Foto não enviada', e.message || 'Tente outra imagem (JPG ou PNG).'); });
  });

  function decode(file) {
    if (window.createImageBitmap) return createImageBitmap(file);
    return new Promise(function (res, rej) { var u = URL.createObjectURL(file), im = new Image(); im.onload = function () { res(im); }; im.onerror = function () { rej(new Error('Não foi possível ler essa imagem.')); }; im.src = u; });
  }
  function shrink(file, maxW, maxH, square) {
    return decode(file).then(function (src) {
      var sw = src.width, sh = src.height, sx = 0, sy = 0;
      if (square) { var s = Math.min(sw, sh); sx = (sw - s) / 2; sy = (sh - s) / 2; sw = sh = s; }
      var k = Math.min(1, maxW / sw, maxH / sh), w = Math.round(sw * k), h = Math.round(sh * k);
      var c = document.createElement('canvas'); c.width = w; c.height = h;
      var x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(src, sx, sy, sw, sh, 0, 0, w, h);
      return new Promise(function (res) {
        c.toBlob(function (b) { if (b && b.type === 'image/webp') return res(b); c.toBlob(res, 'image/jpeg', 0.86); }, 'image/webp', 0.84);
      }).then(function (blob) {
        if (!blob) throw new Error('Não foi possível converter essa imagem.');
        return new Promise(function (res, rej) { var r = new FileReader(); r.onload = function () { res({ data: r.result, w: w, h: h }); }; r.onerror = rej; r.readAsDataURL(blob); });
      });
    });
  }

  /* prévia */
  function preview(now) {
    clearTimeout(B.timer);
    B.timer = setTimeout(function () {
      var c = B.cur; if (!c) return;
      A.api('bio_preview', {}, { slug: c.slug || 'nova', data: c.data }).then(function (j) { if (j.html) $('#bePrev').srcdoc = j.html; }).catch(function () {});
    }, now ? 0 : 350);
  }

  /* salvar */
  function clearErrors() {
    document.querySelectorAll('#bioEdit .err').forEach(function (el) { el.classList.remove('err'); });
    document.querySelectorAll('#bioEdit .bi--err').forEach(function (el) { el.classList.remove('bi--err'); });
  }
  function markErrors(j) {
    if (j.field === 'slug') { $('#be-slug').parentNode.classList.add('err'); $('#be-slug').focus(); return; }
    (j.errors || []).forEach(function (er, k) {
      var target = null;
      if (er.field === 'name') target = $('#be-name');
      else if (er.field === 'item') { var row = document.querySelector('#beItems [data-i="' + er.index + '"]'); if (row) { row.classList.add('bi--err'); target = row.querySelector(/texto/.test(er.message) ? '[data-f="text"]' : '[data-f="url"]'); } }
      else if (er.field === 'social') { var s = document.querySelector('#beSocials [data-i="' + er.index + '"] [data-f="url"]'); target = s; }
      if (target) { target.classList.add('err'); if (!k) { target.scrollIntoView({ block: 'center' }); target.focus(); } }
    });
  }
  $('#beSave').addEventListener('click', function () {
    var c = B.cur, btn = this;
    clearErrors();
    if (!c.slug) { $('#be-slug').parentNode.classList.add('err'); $('#be-slug').focus(); return A.toast('Falta o endereço', 'Escolha o endereço da página, por exemplo: cris.'); }
    btn.disabled = true;
    A.api('bio_save', {}, { slug: c.slug, old: c.old, published: c.published, data: c.data }).then(function (j) {
      if (!j.ok) { markErrors(j); A.toast('Revise a página', j.message || j.error || 'Algo não está certo.'); return; }
      var renamed = c.old && c.old !== j.slug;
      c.old = j.slug; c.slug = j.slug; B.dirty = false;
      if (j.data && j.data.items) { // ids definitivos dos botões
        j.data.items.forEach(function (it, i) { if (c.data.items[i] && c.data.items[i].type === it.type) c.data.items[i].id = it.id; });
      }
      $('#beTitle').textContent = 'Editar página'; $('#beDanger').hidden = false;
      var open = $('#beOpen'); open.hidden = false; open.href = pageUrl(j.slug);
      A.toast(c.published ? 'Página publicada' : 'Página salva fora do ar', pageUrl(j.slug) + (renamed ? ' (o endereço antigo deixou de funcionar)' : '') + '. Mudanças aparecem em até 1 minuto.');
    }).catch(function (e) { A.toast('Não foi possível salvar', e.message); })
      .then(function () { btn.disabled = false; });
  });

  /* voltar e excluir */
  $('#beBack').addEventListener('click', function () {
    if (B.dirty && !window.confirm('Sair sem salvar as mudanças?')) return;
    B.cur = null; load();
  });
  $('#beDel').addEventListener('click', function () {
    var c = B.cur; if (!c || !c.old) return;
    if (!window.confirm('Excluir a página ' + host() + '/' + c.old + '? Isso apaga as fotos e as estatísticas dela.')) return;
    A.api('bio_delete', {}, { slug: c.old }).then(function () { A.toast('Página excluída', host() + '/' + c.old); B.cur = null; B.dirty = false; load(); })
      .catch(function (e) { A.toast('Não foi possível excluir', e.message); });
  });
  window.addEventListener('beforeunload', function (e) { if (B.dirty && B.cur) { e.preventDefault(); e.returnValue = ''; } });

  window.CPBio = { load: load };
  if (location.hash === '#bio' && !$('#app').hidden) load();
})();
