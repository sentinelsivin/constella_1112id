/* Фотоохота: карта-галактика, расклад, охота, готовая серия. Всё хранится на устройстве. */
{
  const $ = (s) => document.querySelector(s);
  const { tr, plural } = window.I18N;
  // статичный текст и подписи из index.html — на текущем языке
  {
    const CYR = /[\u0400-\u04ff]/;
    const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n; (n = tw.nextNode());) { const s = n.nodeValue.trim(); if (s && CYR.test(s)) n.nodeValue = n.nodeValue.replace(s, tr(s)); }
    document.querySelectorAll('[aria-label],[alt],[placeholder],[title]').forEach((el) => ['aria-label', 'alt', 'placeholder', 'title'].forEach((a) => {
      const v = el.getAttribute(a); if (v && CYR.test(v)) el.setAttribute(a, tr(v));
    }));
  }
  const { SKY, consFor, shapeOf, SYM, ROMAN, CATS, NEBULAE, NEB, DECKS, COLORS, COMETS, pool, deal, pick, relTarget, dominant, hexToHsl, normalize, encode, decode, nebOfDeck, metres, timeOf } = window.FD;
  const Sound = window.Sound;
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const svgSym = (name, size, cls = '') => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" class="${cls}" aria-hidden="true"><path d="${SYM[name]}"/></svg>`;
  const LAYOUTS = [['sky', tr('Созвездие')], ['film', tr('Плёнка')], ['grid', tr('Сетка')]];

  // ---------- Хранилище (IndexedDB, без него — только память) ----------
  const mem = new Map();
  let dbp = null;
  function db() {
    if (!dbp) dbp = new Promise((res) => {
      try {
        const r = indexedDB.open('fotookhota', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('walks', { keyPath: 'id' });
        r.onsuccess = () => res(r.result);
        r.onerror = () => res(null);
      } catch { res(null); }
    });
    return dbp;
  }
  async function tx(mode, fn) {
    const d = await db();
    if (!d) return fn(null);
    return new Promise((res) => {
      const t = d.transaction('walks', mode), s = t.objectStore('walks');
      const r = fn(s);
      t.oncomplete = () => res(r && r.result);
      t.onerror = () => res(null);
    });
  }
  // постоянное хранилище: просим браузер не стирать данные при нехватке места
  let persisted = null;
  async function persist() {
    try {
      if (!navigator.storage || !navigator.storage.persist) return null;
      persisted = (await navigator.storage.persisted()) || (await navigator.storage.persist());
    } catch { persisted = null; }
    return persisted;
  }
  const saveWalk = (w) => { mem.set(w.id, w); if (persisted === null) persist(); return tx('readwrite', (s) => s && s.put(w)); };
  const delWalk = (id) => { mem.delete(id); return tx('readwrite', (s) => s && s.delete(id)); };
  async function allWalks() {
    const list = await tx('readonly', (s) => s && s.getAll());
    (list || []).forEach((w) => { if (!mem.has(w.id)) mem.set(w.id, normalize(w)); });
    return [...mem.values()].sort((a, b) => b.created - a.created);
  }
  const ls = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} } };
  const urls = new WeakMap();
  const urlOf = (blob) => { if (!blob) return ''; if (!urls.has(blob)) urls.set(blob, URL.createObjectURL(blob)); return urls.get(blob); };

  // у старых снимков ещё нет цвета — досчитать в фоне
  async function backfillColors(walks) {
    for (const w of walks) {
      let changed = false;
      for (const t of w.tasks) {
        if (t.photo && !t.color) { try { t.color = dominant(await createImageBitmap(t.photo)); changed = true; } catch {} }
      }
      if (changed) { await saveWalk(w); galaxy.setWalks([...mem.values()]); }
    }
  }

  // ---------- Состояние ----------
  let walk = null, sel = 0, layout = 'sky', outFiles = [];
  let dealNeb = 'core', dealDeck = 'mix', hand = deal('mix');

  const count = (w) => w.tasks.filter((t) => t.photo).length;
  // цвет звезды: из палитры созвездия (в цветных охотах — цвет самого кадра)
  function setStarColors(on) { ls.set('starColors', on ? null : 'photo'); galaxy.setWalks([...mem.values()]); if (!$('#deal').hidden) renderDeal(); if (!$('#hunt').hidden && walk) renderHunt && renderHunt(); }
  const starCol = (w, i) => (w.tasks[i] && w.tasks[i].photo ? window.PALETTES.star(w, i) || w.tasks[i].color : null);
  const fmtDate = (ts, o = { day: 'numeric', month: 'long' }) => new Date(ts).toLocaleDateString(window.I18N.locale, o);
  const targetOf = (w, i) => { const t = w.tasks[i]; if (t.target) return t.target; if (t.rel && w.tasks[0].color) return relTarget(w.tasks[0].color, t.rel); return null; };
  // насколько цвет снимка попал в цель, 0–100
  function match(a, b) {
    const [h1, s1, l1] = hexToHsl(a), [h2, s2, l2] = hexToHsl(b);
    const dh = Math.min(Math.abs(h1 - h2), 360 - Math.abs(h1 - h2)) / 180;
    const d = dh * Math.min(1, (s1 + s2)) * 1.6 + Math.abs(l1 - l2) * .9 + Math.abs(s1 - s2) * .3;
    return Math.round(Math.max(0, 1 - d) * 100);
  }

  // ---------- Экраны ----------
  const screens = ['home', 'deal', 'hunt', 'result', 'atlas'];
  function show(id) {
    closeSheet();
    if (replay) stopReplay();
    screens.forEach((s) => { $('#' + s).hidden = s !== id; });
    document.body.classList.toggle('on-map', id === 'home');
    window.scrollTo(0, 0);
    Sound.map(id === 'home');
    if (id === 'home') renderHome();
    if (id === 'atlas') renderAtlas();
    if (id === 'deal') renderDeal();
    if (id === 'hunt') renderHunt();
    if (id === 'result') renderResult();
  }
  document.addEventListener('click', (e) => { const g = e.target.closest('[data-go]'); if (g) show(g.dataset.go); });
  function toast(text) {
    const t = $('#toast');
    t.textContent = text;
    t.classList.add('show');
    clearTimeout(toast.t);
    toast.t = setTimeout(() => t.classList.remove('show'), 2200);
  }

  // ---------- Галактика ----------
  let view = { level: 'galaxy' };
  const galaxy = window.Galaxy.create($('#galaxy'), {
    onView: (v) => { view = v; renderPanel(); },
    onTap: (o) => {
      Sound.tap();
      if (o.type === 'star') openSheet(o.walk, o.i);
      if (o.type === 'comet') openCometSheet();
      if (o.type === 'cometCaught') openCaughtComet(o.walk);
      if (o.type === 'planet') openPlanet(o.planet);
    },
    onFly: () => Sound.fly(),
  });
  async function renderHome() {
    const walks = await allWalks();
    galaxy.setWalks(walks);
    $('#emptyHint').hidden = walks.some((w) => w.kind !== 'comet');
    cometTick(walks);
    renderPanel();
    backfillColors(walks);
  }
  // имя прогулки без даты: расклад и цвет охоты
  const deckName = (w) => DECKS[w.deck].name + (w.extra ? ' · ' + ((COLORS.find((c) => c.id === w.extra) || {}).name || '').toLowerCase() : '');
  const walkName = (w) => { const sh = shapeOf(w); return sh ? sh.name : deckName(w); };
  // собранные созвездия: снято хотя бы 60% звёзд
  const collected = () => new Set([...mem.values()].filter((w) => { const sh = shapeOf(w); return sh && count(w) >= Math.ceil(sh.n * .6); }).map((w) => w.con));
  const curWalk = () => { const w = mem.get(ls.get('current')); return w && !w.done ? w : null; };
  function renderPanel() {
    const v = view, p = $('#mapPanel'), cr = $('#crumbs');
    const crumbs = [`<button data-crumb="galaxy">${tr('Галактика')}</button>`];
    if (v.neb) crumbs.push(`<button data-crumb="neb" data-id="${v.neb.id}">${esc(v.neb.long)}</button>`);
    if (v.con) crumbs.push(`<button data-crumb="con">${esc(walkName(v.con.walk))}</button>`);
    cr.innerHTML = crumbs.join('<span aria-hidden="true">›</span>');
    $('#zoomOut').hidden = v.level === 'galaxy';
    const cur = curWalk();
    const resume = cur ? `<button class="btn resume" data-act="resume"><span class="dot" style="--c:${NEB[cur.nebula].hex}"></span>${tr('Продолжить охоту')} · ${count(cur)} / ${cur.tasks.length}</button>` : '';
    if (v.level === 'galaxy' || !v.neb) {
      p.style.setProperty('--neb', '#6c9fe0');
      const cm = cometState(), real = [...mem.values()].filter((w) => w.kind !== 'comet' && count(w));
      const last = +ls.get('lastBackup') || 0, needBackup = real.length >= 3 && Date.now() - last > 14 * DAY;
      p.innerHTML = `${cm ? `<button class="btn comet-chip" data-act="comet">☄ ${tr('Комета · улетит через {t}', { t: left(cm.expires - Date.now()) })}</button>` : ''}${resume}<button class="btn primary big holo-edge" data-act="new">${tr('Новая охота')}</button>
        ${needBackup ? `<button class="link-btn" data-act="backup">${tr('Давно не было резервной копии — сохранить')}</button>` : `<p class="panel-hint">${tr('Приближай пальцами или нажми на туманность')}</p>`}`;
    } else if (v.level === 'nebula' || !v.con) {
      const n = v.neb, walks = [...mem.values()].filter((w) => w.nebula === n.id);
      const planets = Math.floor(walks.length / 5), toNext = 5 - (walks.length % 5), shotsN = walks.reduce((a, w) => a + count(w), 0);
      p.style.setProperty('--neb', n.id === 'core' ? '#6c9fe0' : n.hex);
      p.innerHTML = `<div class="panel-card">
          <h3 class="neb-name">${esc(n.long)}</h3>
          <p>${esc(n.sub)} · ${walks.length ? `${walks.length} ${plural(walks.length, 'прогулка', 'прогулки', 'прогулок')}, ${shotsN} ${plural(shotsN, 'кадр', 'кадра', 'кадров')}` : tr('здесь ещё никто не охотился')}</p>
          <div class="deck-chips">${n.decks.map((d) => `<span>${esc(DECKS[d].name)}</span>`).join('')}<span class="planet-chip">${planets ? `${planets} ${plural(planets, 'планета', 'планеты', 'планет')} · ` : ''}${tr('до новой планеты: {n}', { n: toNext })}</span></div>
        </div>${resume}<button class="btn primary big neb-btn" data-act="new" data-neb="${n.id}">${tr('Охотиться здесь')}</button>`;
    } else {
      const w = v.con.walk, n = NEB[w.nebula], done = count(w), tm = timeOf(w), m = metres(w);
      p.style.setProperty('--neb', n.hex);
      p.innerHTML = `<div class="panel-card">
          <h3 class="neb-name">${esc(walkName(w))}</h3>
          <p>${shapeOf(w) ? esc(deckName(w)) + ' · ' : ''}${tr('{n} из {m}', { n: done, m: w.tasks.length })}${tm ? ' · ' + tm.name : ''}${m > 30 ? ` · ${tr('маршрут')} ${m >= 1000 ? (m / 1000).toLocaleString(window.I18N.locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' ' + tr('км') : Math.round(m) + ' ' + tr('м')}` : ''}${w.from ? ' · ' + tr('расклад от друга') : ''}</p>
          <div class="strip">${w.tasks.map((t, i) => `<i style="--c:${starCol(w, i) || 'transparent'}" class="${t.photo ? '' : 'empty'}"></i>`).join('')}</div>
        </div>
        <div class="row2">
          ${w.done ? '' : `<button class="btn" data-act="continue" data-id="${w.id}">${tr('Доснять')}</button>`}
          <button class="btn primary" data-act="series" data-id="${w.id}" ${done ? '' : 'disabled'}>${tr('Смотреть серию')}</button>
        </div>`;
    }
  }
  $('#crumbs').addEventListener('click', (e) => {
    const b = e.target.closest('[data-crumb]');
    if (!b) return;
    if (b.dataset.crumb === 'galaxy') galaxy.toGalaxy();
    if (b.dataset.crumb === 'neb') galaxy.focusNeb(b.dataset.id);
  });
  $('#zoomOut').onclick = () => galaxy.back();
  $('#mapPanel').addEventListener('click', (e) => {
    const a = e.target.closest('[data-act]');
    if (!a) return;
    const act = a.dataset.act;
    if (act === 'new') startDeal(a.dataset.neb || (view.neb && view.neb.id) || 'core');
    if (act === 'resume') { walk = curWalk(); sel = firstEmpty(); show('hunt'); }
    if (act === 'continue') { walk = mem.get(a.dataset.id); walk.done = false; ls.set('current', walk.id); sel = firstEmpty(); show('hunt'); }
    if (act === 'series') { walk = mem.get(a.dataset.id); layout = walk.layout || 'sky'; show('result'); }
    if (act === 'comet') { galaxy.focusComet(); setTimeout(openCometSheet, 500); }
    if (act === 'backup') sheetActions.backupSave();
  });
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { if (replay) stopReplay(false); else if (!$('#sheet').hidden) closeSheet(); else if (!$('#home').hidden) galaxy.back(); }
  });

  // ---------- Звезда крупно ----------
  function openSheet(w, i) {
    const t = w.tasks[i], n = NEB[w.nebula], tg = targetOf(w, i);
    const sh = $('#sheet');
    sh.style.setProperty('--neb', n.hex);
    sh.innerHTML = `<button class="icon-btn sheet-x" data-x aria-label="${tr('Закрыть')}">×</button>
      ${t.photo ? `<div class="sheet-photo"><img src="${urlOf(t.photo)}" alt="${esc(t.title)}"></div>` : `<div class="sheet-photo empty">${svgSym((CATS[t.cat] || CATS.story).sym, 44)}<span>${tr('не поймано')}</span></div>`}
      <div class="sheet-body">
        <span class="tag">${ROMAN[i]} · ${esc(n.long)} · ${esc(fmtDate(w.created))}</span>
        <h3>${esc(t.title)}</h3>
        <p>${esc(t.hint)}</p>
        ${swatches(t, tg)}
        <div class="row2">
          <button class="btn" data-sheet="hunt">${t.photo ? tr('Переснять') : tr('Доснять')}</button>
          <button class="btn primary" data-sheet="series" ${count(w) ? '' : 'disabled'}>${tr('Вся серия')}</button>
        </div>
        ${t.photo ? `<button class="link-btn" data-sheet="dlPhoto">${tr('Скачать это фото')}</button>` : ''}
      </div>`;
    sh.dataset.id = w.id; sh.dataset.i = i;
    openSheetEl();
  }
  function openSheetEl() { const sh = $('#sheet'); sh.scrollTop = 0; sh.hidden = false; $('#sheetBack').hidden = false; requestAnimationFrame(() => sh.classList.add('open')); }
  // общий лист: заголовок, текст, кнопки; цвет — по туманности
  function panelSheet(html, hex = '#6c9fe0') {
    const sh = $('#sheet');
    sh.style.setProperty('--neb', hex);
    sh.innerHTML = `<button class="icon-btn sheet-x" data-x aria-label="${tr('Закрыть')}">×</button>${html}`;
    openSheetEl();
  }
  function closeSheet() { $('#sheet').classList.remove('open'); $('#sheet').hidden = true; $('#sheetBack').hidden = true; }
  $('#sheetBack').onclick = closeSheet;
  $('#sheet').addEventListener('click', (e) => {
    if (e.target.closest('[data-x]')) return closeSheet();
    const b = e.target.closest('[data-sheet]');
    if (!b) return;
    sheetActions[b.dataset.sheet] && sheetActions[b.dataset.sheet](b, e);
  });
  const sheetActions = {
    hunt() { walk = mem.get($('#sheet').dataset.id); sel = +$('#sheet').dataset.i; walk.done = false; ls.set('current', walk.id); show('hunt'); },
    series() { walk = mem.get($('#sheet').dataset.id); layout = walk.layout || 'sky'; show('result'); },
  };
  function swatches(t, tg) {
    if (!tg && !t.color) return '';
    const m = tg && t.color ? match(t.color, tg) : null;
    return `<div class="swatches">
      ${tg ? `<span><i style="--c:${tg}"></i>${tr('цель')}</span>` : ''}
      ${t.color ? `<span><i style="--c:${t.color}"></i>${tg ? tr('поймано') : tr('цвет кадра')}</span>` : ''}
      ${m != null ? `<b>${tr('{m}% попадание', { m })}</b>` : ''}</div>`;
  }

  // ---------- Раздача ----------
  function startDeal(nebId) {
    dealNeb = nebId;
    dealDeck = NEB[nebId].decks[0];
    const got = collected(), fresh = consFor(dealDeck).filter((c) => !got.has(c.id));
    hand = deal(dealDeck, fresh.length ? fresh[Math.floor(Math.random() * fresh.length)].id : null);
    show('deal');
  }
  function tabs(box, items, cur, onPick) {
    box.innerHTML = items.map(([id, name]) => `<button role="tab" aria-selected="${id === cur}" class="${id === cur ? 'on' : ''}" data-id="${id}">${esc(name)}</button>`).join('');
    box.onclick = (e) => { const b = e.target.closest('button'); if (b) onPick(b.dataset.id); };
  }
  function cardHTML(t, i, fixed) {
    const c = CATS[t.cat] || CATS.story;
    const glyph = t.target ? `<span class="chip-swatch" style="--c:${t.target}"></span>` : t.rel ? `<span class="chip-swatch q">${i ? '?' : '✦'}</span>` : svgSym(c.sym, 34, 'g-sym');
    return `<article class="card" style="--i:${i}" data-i="${i}">
      <div class="glyph"><b>${ROMAN[i]}</b>${glyph}</div>
      <div><span class="tag">${esc(c.name)}</span><h3>${esc(t.title)}</h3><p>${esc(t.hint)}</p></div>
      ${fixed ? '<span></span>' : `<button class="reroll" aria-label="${tr('Другое задание')}">↻</button>`}</article>`;
  }
  function renderDeal() {
    const n = NEB[dealNeb], d = DECKS[dealDeck];
    $('#deal').style.setProperty('--neb', n.hex);
    $('#nebs').innerHTML = NEBULAE.map((x) => `<button role="tab" aria-selected="${x.id === dealNeb}" class="${x.id === dealNeb ? 'on' : ''}" data-id="${x.id}" style="--c:${x.hex}"><i></i>${esc(x.name)}</button>`).join('');
    tabs($('#decks'), n.decks.map((id) => [id, DECKS[id].name]), dealDeck, (id) => { dealDeck = id; hand = deal(id, hand.con); renderDeal(); });
    $('#decks').hidden = n.decks.length < 2;
    const col = hand.extra && COLORS.find((c) => c.id === hand.extra);
    $('#deckNote').innerHTML = col
      ? `<div class="color-pick"><span class="chip-swatch big" style="--c:${col.hex}"></span><div><small>${tr('Цвет охоты')}</small><b>${col.name}</b></div><button class="reroll" id="recolor" aria-label="${tr('Другой цвет')}">↻</button></div>`
      : d.note ? `<p>${esc(d.note)}</p>` : '';
    $('#dealSub').textContent = d.fixed ? `${n.long} · ${tr('расклад фиксированный')}` : `${n.long} · ${tr('не нравится карта — нажми ↻')}`;
    $('#reshuffle').hidden = !!d.fixed;
    if (!hand.seed) { hand.seed = (Math.random() * 1e9) | 0; dealSel = 0; }
    renderCons();
    dealSel = Math.min(dealSel, hand.tasks.length - 1);
    const sky = dealView === 'sky', fixed = d.fixed || hand.from;
    $('#dealView').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === dealView));
    $('#dealSky').hidden = $('#dealCard').hidden = !sky; $('#cards').hidden = sky;
    if (sky) {
      renderSky($('#dealSky'), { seed: hand.seed, deck: dealDeck, con: hand.con, nebula: dealNeb, pal: hand.pal, preview: true, tasks: hand.tasks.map((t) => ({ ...t, photo: null, color: null })) }, dealSel);
      $('#dealCard').innerHTML = cardHTML(hand.tasks[dealSel], dealSel, fixed) +
        `<div class="deal-nav"><button data-step="-1" aria-label="${tr('Предыдущее задание')}">‹</button><span>${tr('{n} из {m}', { n: dealSel + 1, m: hand.tasks.length })} · ${tr('нажми на звезду')}</span><button data-step="1" aria-label="${tr('Следующее задание')}">›</button></div>`;
      fillGlyphs($('#dealCard'));
    } else {
      $('#cards').innerHTML = hand.tasks.map((t, i) => cardHTML(t, i, fixed)).join('');
      fillGlyphs($('#cards'));
    }
    $('#friendBanner').hidden = !hand.from;
    $('#reshuffle').hidden = !!d.fixed || !!hand.from;
  }
  // выбор созвездия: число звёзд = число кадров
  function miniShape(c, size = 34) {
    const pts = fitShape(c.pts, size, size, .82, .82);
    const ln = c.lines.map(([a, b]) => `M${pts[a][0].toFixed(1)} ${pts[a][1].toFixed(1)}L${pts[b][0].toFixed(1)} ${pts[b][1].toFixed(1)}`).join('');
    return `<svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" aria-hidden="true"><path d="${ln}" class="ms-l"/>${pts.map(([x, y], i) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${c.colors[i] ? 2.2 : 1.6}" fill="${c.colors[i] || '#f0ede5'}"/>`).join('')}</svg>`;
  }
  // одна кнопка с выбранным созвездием; все созвездия — в листе по нажатию
  function renderCons() {
    const got = collected(), cur = SKY.BY[hand.con];
    $('#consHead').innerHTML = cur ? `<button class="con-pick" id="conPick" ${hand.from ? 'disabled' : ''}>
        ${miniShape(cur, 40)}
        <span><b>${esc(cur.name)}</b><small>${cur.n} ${plural(cur.n, 'кадр', 'кадра', 'кадров')} · ${tr('собрано {n} из {m}', { n: got.size, m: SKY.LIST.length })}</small></span>
        ${hand.from ? '' : `<i>${tr('Все созвездия')}</i>`}
      </button>` : '';
    const L = palList(dealNeb);
    if (!L.some((p) => p.id === hand.pal)) hand.pal = defaultPal(dealNeb, hand.con);
    const p = L.find((x) => x.id === hand.pal);
  }
  // смена палитры — тихо, внутри листа созвездий; выключается в меню
  function palPickHTML() {
    const L = palList(dealNeb), p = L.find((x) => x.id === hand.pal);
    if (!p || !window.PALETTES.on || ['mono', 'rainbow', 'day'].includes(dealDeck) || L.length < 2) return '';
    return `<div class="pal-choose">${L.map((x) => `<button class="${x.id === p.id ? 'on' : ''}" data-sheet="pickPal" data-pal="${x.id}"><span class="pal-dots">${x.colors.map(([, c]) => `<i style="--c:${c}"></i>`).join('')}</span><small>${esc(x.name)}</small></button>`).join('')}</div>`;
  }
  sheetActions.pickPal = (b) => { hand.pal = b.dataset.pal; closeSheet(); renderDeal(); };
  function openConSheet() {
    const got = collected(), fits = consFor(dealDeck), groups = {};
    fits.forEach((c) => { (groups[c.n] = groups[c.n] || []).push(c); });
    panelSheet(`<div class="sheet-body con-sheet">
      <h3>${tr('Созвездия')}</h3>
      <p>${tr('Сколько звёзд — столько кадров. Собрано {n} из {m}.', { n: got.size, m: SKY.LIST.length })}</p>
      ${palPickHTML()}
      ${Object.keys(groups).sort((a, b) => a - b).map((n) => `<h4>${n} ${plural(+n, 'кадр', 'кадра', 'кадров')}</h4>
        <div class="con-grid">${groups[n].map((c) => `<button class="con-chip ${c.id === hand.con ? 'on' : ''} ${got.has(c.id) ? 'got' : ''}" data-sheet="pickCon" data-con="${c.id}">
          ${miniShape(c, 46)}<span>${esc(c.name)}</span>${got.has(c.id) ? `<small>✓ ${tr('собрано')}</small>` : ''}</button>`).join('')}</div>`).join('')}
    </div>`, NEB[dealNeb].hex);
  }
  sheetActions.pickCon = (b) => { closeSheet(); hand = deal(dealDeck, b.dataset.con); dealSel = 0; renderDeal(); };
  $('#consHead').addEventListener('click', (e) => {
    if (e.target.closest('#conPick') && !hand.from) openConSheet();
  });
  function fillGlyphs(root) {
    root.querySelectorAll('.g-sym').forEach((s, i) => {
      if (s.querySelector('defs')) return;
      const id = 'gg' + Math.random().toString(36).slice(2, 7);
      s.insertAdjacentHTML('afterbegin', `<defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f0ede5"/><stop offset=".45" stop-color="var(--neb, #6c9fe0)"/><stop offset="1" stop-color="#a78bfa"/></linearGradient></defs>`);
      s.querySelector('path').setAttribute('fill', `url(#${id})`);
    });
  }
  $('#nebs').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { dealNeb = b.dataset.id; dealDeck = NEB[dealNeb].decks[0]; hand = deal(dealDeck, hand.con); renderDeal(); } });
  $('#deckNote').addEventListener('click', (e) => {
    if (!e.target.closest('#recolor')) return;
    const others = COLORS.filter((c) => c.id !== hand.extra), c = pick(others);
    hand.extra = c.id; hand.tasks.forEach((t) => { t.target = c.hex; });
    renderDeal();
  });
  function onReroll(e) {
    const st = e.target.closest('[data-step]');
    if (st) { dealSel = (dealSel + +st.dataset.step + hand.tasks.length) % hand.tasks.length; return renderDeal(); }
    const b = e.target.closest('.reroll');
    if (!b) return;
    const card = b.closest('.card'), i = +card.dataset.i;
    const taken = hand.tasks.map((t) => t.title);
    const options = pool(dealDeck, i).filter((t) => !taken.includes(t.title));
    if (!options.length) return toast(tr('Других карт в этой колоде нет'));
    const nt = pick(options);
    if (hand.tasks[i].target) nt.target = hand.tasks[i].target;
    hand.tasks[i] = nt;
    if (dealView === 'sky') { renderDeal(); const c = $('#dealCard .card'); c.style.animation = 'none'; c.classList.add('flip'); return; }
    const tmp = document.createElement('div');
    tmp.innerHTML = cardHTML(nt, i, false);
    const el = tmp.firstElementChild;
    el.style.animation = 'none';
    el.classList.add('flip');
    card.replaceWith(el);
    fillGlyphs($('#cards'));
  }
  $('#cards').addEventListener('click', onReroll);
  $('#dealCard').addEventListener('click', onReroll);
  $('#dealSky').addEventListener('click', (e) => { const g = e.target.closest('.node'); if (g) { dealSel = +g.dataset.i; renderDeal(); } });
  $('#dealView').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { dealView = b.dataset.v; ls.set('dealView', dealView); renderDeal(); } });
  $('#reshuffle').onclick = () => { hand = deal(dealDeck, hand.con); renderDeal(); };
  let dealSel = 0, dealView = ls.get('dealView') || 'sky';
  $('#goHunt').onclick = async () => {
    walk = {
      id: 'w' + Date.now(), created: Date.now(), nebula: dealNeb, deck: dealDeck, extra: hand.extra || null, from: hand.from || null, con: hand.con || null, pal: hand.pal || defaultPal(dealNeb, hand.con),
      seed: hand.seed || ((Math.random() * 1e9) | 0), tasks: hand.tasks.map((t) => ({ ...t, photo: null, color: null })), done: false, layout: 'sky',
    };
    ls.set('current', walk.id);
    await saveWalk(walk);
    sel = 0;
    show('hunt');
  };

  // ---------- Созвездие охоты (SVG) ----------
  function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
  function layoutStars(w, W, H) {
    const n = w.tasks.length, r = rng(w.seed), pts = [];
    const sh = shapeOf(w);
    if (sh) return relax(fitShape(sh.pts, W, H, .84, .76), W * .14, W, H);
    const rt = window.FD.route(w);
    if (rt) { const k = Math.min(W, H) * .82; return rt.map(([x, y]) => [W / 2 + x * k * 1.25, H / 2 + y * k]); }
    if (w.deck === 'rainbow') {
      for (let i = 0; i < n; i++) { const a = Math.PI * (1.06 + .88 * i / (n - 1)); pts.push([W / 2 + Math.cos(a) * W * .42, H * .88 + Math.sin(a) * H * .64]); }
      return pts;
    }
    for (let i = 0; i < n; i++) {
      const x = W * (.1 + .8 * i / (n - 1)) + (r() - .5) * W * .05;
      const band = i % 2 ? [.55, .8] : [.18, .42];
      pts.push([x, H * (band[0] + r() * (band[1] - band[0]))]);
    }
    return pts;
  }
  // вписать точки [-0.5..0.5] в прямоугольник с сохранением пропорций
  function fitShape(src, W, H, fx, fy) {
    const xs = src.map((p) => p[0]), ys = src.map((p) => p[1]);
    const bw = Math.max(...xs) - Math.min(...xs) || .01, bh = Math.max(...ys) - Math.min(...ys) || .01;
    const k = Math.min(W * fx / bw, H * fy / bh), cx = (Math.max(...xs) + Math.min(...xs)) / 2, cy = (Math.max(...ys) + Math.min(...ys)) / 2;
    return src.map(([x, y]) => [W / 2 + (x - cx) * k, H / 2 + (y - cy) * k]);
  }
  // раздвинуть слишком близкие звёзды (пояс Ориона, Плеяды), чтобы кружки не слипались
  function relax(pts, minD, W, H) {
    pts = pts.map((p) => p.slice());
    for (let it = 0; it < 60; it++) {
      let moved = false;
      for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
        const dx = pts[j][0] - pts[i][0], dy = pts[j][1] - pts[i][1], d = Math.hypot(dx, dy) || .01;
        if (d >= minD) continue;
        const k = (minD - d) / 2 / d; moved = true;
        pts[i][0] -= dx * k; pts[i][1] -= dy * k; pts[j][0] += dx * k; pts[j][1] += dy * k;
      }
      pts.forEach((p) => { p[0] = Math.max(minD * .45, Math.min(W - minD * .45, p[0])); p[1] = Math.max(minD * .4, Math.min(H - minD * .55, p[1])); });
      if (!moved) break;
    }
    return pts;
  }
  // линии созвездия: у настоящих — их фигура, у старых прогулок — плавная кривая
  function figure(w, pts, only) {
    const sh = shapeOf(w);
    if (!sh) return curve(pts);
    return sh.lines.filter(([a, b]) => !only || (only(a) && only(b))).map(([a, b]) => `M${pts[a][0].toFixed(1)} ${pts[a][1].toFixed(1)}L${pts[b][0].toFixed(1)} ${pts[b][1].toFixed(1)}`).join('');
  }
  // след настоящего маршрута поверх фигуры
  function trail(w, W, H) {
    const rt = shapeOf(w) && window.FD.route(w);
    return rt ? fitShape(rt, W, H, .9, .86) : null;
  }
  function curve(pts) {
    let d = `M${pts[0][0]} ${pts[0][1]}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
      const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6], c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
      d += ` C${c1[0].toFixed(1)} ${c1[1].toFixed(1)} ${c2[0].toFixed(1)} ${c2[1].toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
    }
    return d;
  }
  function renderSky(svg, w, current) {
    const W = 360, H = 250, pts = layoutStars(w, W, H), p = svg.id, n = w.tasks.length;
    const r0 = rng(w.seed * 7 + 3);
    let dust = '';
    for (let i = 0; i < 70; i++) dust += `<circle class="dust" cx="${(r0() * W).toFixed(1)}" cy="${(r0() * H).toFixed(1)}" r="${(r0() * 1.1 + .3).toFixed(2)}" opacity="${(r0() * .5 + .15).toFixed(2)}"/>`;
    const doneUpTo = w.tasks.reduce((k, t, i) => (t.photo && k === i ? i + 1 : k), 0);
    const R = n > 5 ? 19 : 22;
    let s = `<defs>
      <linearGradient id="${p}S" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#b8c5d6"/><stop offset=".5" stop-color="var(--neb)"/><stop offset="1" stop-color="#a78bfa"/></linearGradient>
      <radialGradient id="${p}H"><stop offset="0" stop-color="var(--neb)" stop-opacity=".55"/><stop offset="1" stop-color="var(--neb)" stop-opacity="0"/></radialGradient>
    </defs>${dust}`;
    const trl = trail(w, W, H);
    if (trl) s += `<polyline class="trail" points="${trl.map((q) => q.map((v) => v.toFixed(1)).join(',')).join(' ')}"/>`;
    s += `<path class="path" d="${figure(w, pts)}"/>`;
    if (shapeOf(w)) { const dp = figure(w, pts, (k) => !!w.tasks[k].photo); if (dp) s += `<path class="path done" stroke="url(#${p}S)" d="${dp}"/>`; }
    else if (doneUpTo > 1) s += `<path class="path done" stroke="url(#${p}S)" d="${curve(pts.slice(0, doneUpTo))}"/>`;
    pts.forEach(([x, y], i) => {
      const t = w.tasks[i], tg = targetOf(w, i), sc = starCol(w, i);
      const cls = ['node', t.photo ? 'done' : '', current === i ? 'current' : ''].join(' ');
      const inner = t.photo
        ? `<clipPath id="${p}c${i}"><circle r="${R - 3}"/></clipPath><image href="${urlOf(t.photo)}" x="${3 - R}" y="${3 - R}" width="${(R - 3) * 2}" height="${(R - 3) * 2}" preserveAspectRatio="xMidYMid slice" clip-path="url(#${p}c${i})"/>`
        : tg ? `<circle r="${R * .42}" fill="${tg}"/>`
          : `<path fill="${w.preview && window.PALETTES.on && window.PALETTES.star(w, i) || `url(#${p}S)`}" d="${SYM[(CATS[t.cat] || CATS.story).sym]}" transform="translate(-9 -9) scale(.75)"/>`;
      const ring = t.photo ? `stroke="${sc || `url(#${p}S)`}"` : current === i ? `stroke="url(#${p}S)"` : '';
      s += `<g class="${cls}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)})" data-i="${i}" tabindex="0" role="button" aria-label="${ROMAN[i]}: ${esc(t.title)}">
        <circle class="halo" fill="${sc ? sc : `url(#${p}H)`}" r="${R + 14}" ${sc ? 'opacity=".25"' : ''}/><circle class="ring" r="${R}" ${ring}/>${inner}<text class="num" y="${R + 17}">${ROMAN[i]}</text></g>`;
    });
    svg.innerHTML = s;
    svg.classList.toggle('real', !!shapeOf(w));
  }

  // ---------- Охота ----------
  const firstEmpty = () => { const i = walk.tasks.findIndex((t) => !t.photo); return i < 0 ? 0 : i; };
  function renderHunt() {
    if (!walk) return show('home');
    const n = count(walk), N = walk.tasks.length, neb = NEB[walk.nebula];
    $('#hunt').style.setProperty('--neb', neb.hex);
    $('#progress').textContent = `${shapeOf(walk) ? walkName(walk) + ' · ' : ''}${neb.long} · ${n} / ${N}`;
    renderSky($('#huntSky'), walk, sel);
    const t = walk.tasks[sel], c = CATS[t.cat] || CATS.story, tg = targetOf(walk, sel);
    const needFirst = t.rel && !walk.tasks[0].color && sel > 0;
    const minFinish = Math.ceil(N * .6);
    $('#task').innerHTML = `
      <div><span class="tag">${ROMAN[sel]} · ${esc(c.name)}</span><h3>${esc(t.title)}</h3></div>
      <p>${esc(t.hint)}</p>
      ${needFirst ? `<p class="note">${tr('Сначала сними I: из него появится палитра дня.')}</p>` : swatches(t, tg)}
      ${t.photo
        ? `<div class="photo"><img alt="${esc(t.title)}" src="${urlOf(t.photo)}"></div>
           <div class="row"><button class="btn" data-act="cam">${tr('Переснять')}</button><button class="btn ghost" data-act="gal">${tr('Из галереи')}</button></div>`
        : `<div class="shots"><button class="btn primary shot-btn" data-act="cam"><i></i>${tr('Снять')}</button><button class="btn ghost" data-act="gal">${tr('Галерея')}</button></div>`}
      ${n >= minFinish ? `<button class="btn ${n === N ? 'primary big' : ''} finish" data-act="finish">${n === N ? tr('Собрать серию ✦') : `${tr('Закончить и собрать серию')} · ${n} / ${N}`}</button>` : ''}`;
  }
  function pickNode(e) { const g = e.target.closest('.node'); if (!g) return; sel = +g.dataset.i; renderHunt(); }
  $('#huntSky').addEventListener('click', pickNode);
  $('#huntSky').addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pickNode(e); } });
  $('#task').addEventListener('click', (e) => {
    const a = e.target.closest('[data-act]');
    if (!a) return;
    if (a.dataset.act === 'cam') pickPhoto('cam', 'walk');
    if (a.dataset.act === 'gal') pickPhoto('gal', 'walk');
    if (a.dataset.act === 'finish') { walk.done = true; saveWalk(walk); ls.set('current', null); layout = walk.layout || 'sky'; show('result'); }
  });

  async function prep(file) {
    let src;
    try { src = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
    catch { src = await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = URL.createObjectURL(file); }); }
    const w = src.width, h = src.height, k = Math.min(1, 1600 / Math.max(w, h));
    const cv = document.createElement('canvas');
    cv.width = Math.round(w * k); cv.height = Math.round(h * k);
    cv.getContext('2d').drawImage(src, 0, 0, cv.width, cv.height);
    const color = dominant(cv);
    const blob = await new Promise((res) => cv.toBlob(res, 'image/jpeg', 0.88));
    return { blob, color };
  }
  // маршрут: координаты из EXIF снимка, а для съёмки камерой — ещё и с телефона
  const routeOn = () => ls.get('route') !== '0';
  let geoPromise = null, fileTarget = 'walk';
  function askGeo() {
    if (!routeOn() || !navigator.geolocation) return null;
    return new Promise((res) => {
      const done = setTimeout(() => res(null), 8000);
      try { navigator.geolocation.getCurrentPosition((p) => { clearTimeout(done); res([+p.coords.latitude.toFixed(6), +p.coords.longitude.toFixed(6)]); }, () => { clearTimeout(done); res(null); }, { enableHighAccuracy: true, maximumAge: 60000, timeout: 7500 }); }
      catch { clearTimeout(done); res(null); }
    });
  }
  function pickPhoto(kind, target) {
    fileTarget = target;
    geoPromise = kind === 'cam' ? askGeo() : null;
    $(kind === 'cam' ? '#camIn' : '#galIn').click();
  }
  async function readFile(f) {
    const [meta, img] = await Promise.all([window.Exif.read(f), prep(f)]);
    let geo = routeOn() ? meta.geo || null : null;
    if (!geo && geoPromise) geo = await geoPromise;
    geoPromise = null;
    return { ...img, geo, shot: meta.time || Date.now() };
  }
  async function onFile(e) {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f) return;
    if (fileTarget === 'comet') return catchComet(f);
    if (!walk) return;
    try {
      const { blob, color, geo, shot } = await readFile(f);
      const t = walk.tasks[sel];
      t.photo = blob; t.color = color; t.at = Date.now(); t.shot = shot; t.geo = geo;
      await saveWalk(walk);
      const n = count(walk), N = walk.tasks.length, tg = targetOf(walk, sel);
      toast(n === N ? tr('Все звёзды пойманы ✦') : tg ? tr('Поймано! Попадание в цвет {m}%', { m: match(color, tg) }) : `${tr('Поймано!')} ${n} / ${N}`);
      n === N ? Sound.complete() : Sound.catch();
      if (n < N) { const next = walk.tasks.findIndex((x, i) => !x.photo && i > sel); sel = next >= 0 ? next : firstEmpty(); }
      renderHunt();
    } catch { toast(tr('Не получилось открыть фото')); }
  }
  $('#camIn').onchange = onFile;
  $('#galIn').onchange = onFile;

  // ---------- Серия (холст) ----------
  const bitmaps = () => Promise.all(walk.tasks.map((t) => (t.photo ? createImageBitmap(t.photo).catch(() => null) : null)));
  function holo(ctx, x0, y0, x1, y1, mid) {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    [['#f0ede5', 0], ['#b8c5d6', .3], [mid || '#3171c6', .62], ['#a78bfa', .85], ['#f0ede5', 1]].forEach(([c, o]) => g.addColorStop(o, c));
    return g;
  }
  function cover(ctx, img, x, y, w, h) { const k = Math.max(w / img.width, h / img.height), sw = w / k, sh = h / k; ctx.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, x, y, w, h); }
  function wrap(ctx, text, maxW) {
    const lines = []; let line = '';
    text.split(' ').forEach((w) => { const t = line ? line + ' ' + w : w; if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t; });
    lines.push(line); return lines;
  }
  function symbolAt(ctx, name, x, y, size, fill) { ctx.save(); ctx.translate(x - size / 2, y - size / 2); ctx.scale(size / 24, size / 24); ctx.fillStyle = fill; ctx.fill(new Path2D(SYM[name])); ctx.restore(); }
  const rgbaHex = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`; };
  function background(ctx, W, H) {
    const neb = NEB[walk.nebula].hex;
    ctx.fillStyle = '#07070a'; ctx.fillRect(0, 0, W, H);
    const g = ctx.createRadialGradient(W * .5, -H * .05, 10, W * .5, -H * .05, H * .8);
    g.addColorStop(0, rgbaHex(neb, .28)); g.addColorStop(1, rgbaHex(neb, 0));
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    const r = rng(walk.seed);
    for (let i = 0; i < 240; i++) { ctx.globalAlpha = r() * .5 + .1; ctx.fillStyle = '#b8c5d6'; ctx.beginPath(); ctx.arc(r() * W, r() * H, r() * 1.8 + .4, 0, 7); ctx.fill(); }
    ctx.globalAlpha = 1;
  }
  function grainOver(ctx, W, H) { ctx.save(); ctx.globalAlpha = .07; ctx.fillStyle = ctx.createPattern(grainTile(), 'repeat'); ctx.fillRect(0, 0, W, H); ctx.restore(); }
  function header(ctx, x, y, size) {
    const neb = NEB[walk.nebula];
    ctx.font = `400 ${size}px Sexsmith, Georgia, serif`; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = holo(ctx, x, y - size, x + ctx.measureText('Constella').width, y, neb.hex);
    ctx.fillText('Constella', x, y);
    ctx.font = '400 26px "Golos Text", system-ui, sans-serif'; ctx.fillStyle = '#b8c5d6';
    ctx.fillText(walk.caption ? `${tr('Атлас')} · ${walk.caption} · ${count(walk)} ${plural(count(walk), 'кадр', 'кадра', 'кадров')}` : `${fmtDate(walk.created)} · ${neb.long.toLowerCase()} · ${tr('{n} из {m}', { n: count(walk), m: walk.tasks.length })}`, x, y + 44);
  }
  function placeholder(ctx, x, y, w, h, t, round, tg) {
    ctx.save();
    ctx.fillStyle = '#16191f';
    if (round) { ctx.beginPath(); ctx.arc(x + w / 2, y + h / 2, w / 2, 0, 7); ctx.fill(); } else ctx.fillRect(x, y, w, h);
    if (tg) { ctx.fillStyle = tg; ctx.globalAlpha = .7; ctx.beginPath(); ctx.arc(x + w / 2, y + h / 2 - 10, Math.min(w, h) * .12, 0, 7); ctx.fill(); ctx.globalAlpha = 1; }
    else symbolAt(ctx, (CATS[t.cat] || CATS.story).sym, x + w / 2, y + h / 2 - 10, Math.min(w, h) * .22, 'rgba(184,197,214,.35)');
    ctx.font = '400 22px "Golos Text", sans-serif'; ctx.fillStyle = 'rgba(184,197,214,.45)'; ctx.textAlign = 'center';
    ctx.fillText(tr('не поймано'), x + w / 2, y + h / 2 + Math.min(w, h) * .2);
    ctx.restore();
  }
  function drawSky(imgs) {
    const n = walk.tasks.length, R = n > 5 ? 118 : 132, step = n > 5 ? 236 : 268;
    const W = 1080, H = 300 + n * step + 120, cv = canvas(W, H), ctx = cv.getContext('2d');
    background(ctx, W, H);
    header(ctx, 72, 150, 96);
    const pts = walk.tasks.map((_, i) => [i % 2 ? 770 : 310, 400 + i * step]);
    ctx.lineWidth = 4; ctx.strokeStyle = holo(ctx, 0, 300, W, H, NEB[walk.nebula].hex); ctx.setLineDash([3, 16]); ctx.lineCap = 'round';
    ctx.stroke(new Path2D(curve(pts))); ctx.setLineDash([]);
    pts.forEach(([x, y], i) => {
      const t = walk.tasks[i], col = starCol(walk, i) || NEB[walk.nebula].hex;
      const halo = ctx.createRadialGradient(x, y, R * .8, x, y, R * 1.55);
      halo.addColorStop(0, rgbaHex(col, .5)); halo.addColorStop(1, rgbaHex(col, 0));
      ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(x, y, R * 1.55, 0, 7); ctx.fill();
      ctx.save(); ctx.beginPath(); ctx.arc(x, y, R, 0, 7); ctx.clip();
      if (imgs[i]) cover(ctx, imgs[i], x - R, y - R, R * 2, R * 2); else placeholder(ctx, x - R, y - R, R * 2, R * 2, t, true, targetOf(walk, i));
      ctx.restore();
      ctx.lineWidth = 6; ctx.strokeStyle = holo(ctx, x - R, y - R, x + R, y + R, col); ctx.beginPath(); ctx.arc(x, y, R, 0, 7); ctx.stroke();
      const left = i % 2 === 0, tx = left ? x + R + 46 : x - R - 46;
      ctx.textAlign = left ? 'left' : 'right';
      ctx.font = '400 40px Sexsmith, Georgia, serif'; ctx.fillStyle = col; ctx.fillText(ROMAN[i], tx, y - 34);
      ctx.font = '500 34px "Golos Text", sans-serif'; ctx.fillStyle = '#f0ede5';
      wrap(ctx, t.title, 330).slice(0, 3).forEach((l, k) => ctx.fillText(l, tx, y + 10 + k * 42));
    });
    grainOver(ctx, W, H);
    return cv;
  }
  function drawFilm(imgs) {
    const n = walk.tasks.length, W = 1080, FW = 820, FH = 547, gap = 96, top = 250, H = top + n * (FH + gap) + 90;
    const cv = canvas(W, H), ctx = cv.getContext('2d');
    background(ctx, W, H);
    header(ctx, 72, 140, 92);
    const sx = (W - FW) / 2 - 60, sw = FW + 120;
    ctx.fillStyle = '#050505'; ctx.fillRect(sx, top - 40, sw, H - top - 20);
    ctx.fillStyle = '#1c1c1c';
    for (let y = top - 20; y < H - 70; y += 44) { roundRect(ctx, sx + 16, y, 26, 18, 4); roundRect(ctx, sx + sw - 42, y, 26, 18, 4); }
    walk.tasks.forEach((t, i) => {
      const x = (W - FW) / 2, y = top + i * (FH + gap);
      if (imgs[i]) cover(ctx, imgs[i], x, y, FW, FH); else placeholder(ctx, x, y, FW, FH, t, false, targetOf(walk, i));
      ctx.font = '400 22px "JetBrains Mono", monospace'; ctx.textAlign = 'left'; ctx.fillStyle = '#d9b46a';
      ctx.fillText(`${String(i + 1).padStart(2, '0')}  ▸  ${t.title.toUpperCase()}`, x, y + FH + 40);
      if (t.color) { ctx.fillStyle = t.color; ctx.beginPath(); ctx.arc(x + FW - 12, y + FH + 33, 12, 0, 7); ctx.fill(); }
    });
    grainOver(ctx, W, H);
    return cv;
  }
  function drawGrid(imgs) {
    const n = walk.tasks.length, cells = n + 1, rows = Math.ceil(cells / 2);
    const W = 1080, m = 48, g = 32, cw = (W - m * 2 - g) / 2, ch = 410, ph = ch - 92, H = m * 2 + rows * ch + (rows - 1) * g;
    const cv = canvas(W, H), ctx = cv.getContext('2d');
    background(ctx, W, H);
    walk.tasks.forEach((t, i) => {
      const x = m + (i % 2) * (cw + g), y = m + Math.floor(i / 2) * (ch + g);
      ctx.fillStyle = '#f0ede5'; roundRect(ctx, x, y, cw, ch, 10);
      if (imgs[i]) cover(ctx, imgs[i], x + 16, y + 16, cw - 32, ph - 16); else placeholder(ctx, x + 16, y + 16, cw - 32, ph - 16, t, false, targetOf(walk, i));
      ctx.textAlign = 'left'; ctx.font = '400 30px Sexsmith, Georgia, serif'; ctx.fillStyle = t.color || '#3171c6';
      ctx.fillText(ROMAN[i], x + 20, y + ph + 50);
      ctx.font = '500 26px "Golos Text", sans-serif'; ctx.fillStyle = '#1b2438';
      const line = wrap(ctx, t.title, cw - 120)[0];
      ctx.fillText(line + (line === t.title ? '' : '…'), x + 96, y + ph + 50);
    });
    const x = m + (n % 2) * (cw + g), y = m + Math.floor(n / 2) * (ch + g), neb = NEB[walk.nebula].hex;
    ctx.fillStyle = holo(ctx, x, y, x + cw, y + ch, neb); roundRect(ctx, x, y, cw, ch, 10);
    ctx.fillStyle = 'rgba(10,10,10,.35)'; roundRect(ctx, x, y, cw, ch, 10);
    ctx.textAlign = 'center'; ctx.font = '400 74px Sexsmith, Georgia, serif'; ctx.fillStyle = '#f0ede5';
    ctx.fillText('Constella', x + cw / 2, y + ch / 2 + 6);
    ctx.font = '400 26px "Golos Text", sans-serif'; ctx.fillText(`${fmtDate(walk.created)} · ${tr('{n} из {m}', { n: count(walk), m: n })}`, x + cw / 2, y + ch / 2 + 56);
    symbolAt(ctx, 'sparkle', x + cw / 2, y + ch / 2 - 90, 40, '#f0ede5');
    grainOver(ctx, W, H);
    return cv;
  }
  function roundRect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h); ctx.fill(); }
  function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

  async function renderResult() {
    if (!walk) return show('home');
    $('#result').style.setProperty('--neb', NEB[walk.nebula].hex);
    const atlas = walk.id === 'atlas', token = ++renderToken;
    $('#resultSub').textContent = atlas ? `${tr('Атлас')} · ${walk.caption} · ${count(walk)} ${plural(count(walk), 'кадр', 'кадра', 'кадров')}` : `${shapeOf(walk) ? walkName(walk) + ' · ' : ''}${fmtDate(walk.created)} · ${NEB[walk.nebula].long} · ${tr('{n} из {m}', { n: count(walk), m: walk.tasks.length })}`;
    $('#deleteWalk').hidden = atlas;
    $('#toMap').textContent = atlas ? tr('К атласу') : tr('На карту');
    $('#deleteWalk').textContent = tr('Удалить прогулку'); delete $('#deleteWalk').dataset.armed;
    tabs($('#formats'), FORMATS, fmt, (id) => { fmt = id; renderResult(); });
    const subs = fmt === 'poster' ? LAYOUTS : SUBS[fmt], cur = fmt === 'poster' ? layout : subOf[fmt];
    $('#layouts').hidden = !subs;
    if (subs) tabs($('#layouts'), subs, cur, (id) => {
      if (fmt === 'poster') { layout = id; walk.layout = id; if (!atlas) saveWalk(walk); } else subOf[fmt] = id;
      renderResult();
    });
    const key = subs && fmt !== 'poster' ? `${fmt}-${cur}` : fmt;
    $('#shareHint').textContent = HINTS[key] || '';
    renderOpts(key);
    stopAnim();
    try { await Promise.all([document.fonts.load('400 40px Sexsmith'), document.fonts.load('500 30px "Golos Text"'), document.fonts.load('400 20px "JetBrains Mono"')]); } catch {}
    const imgs = await bitmaps();
    if (token !== renderToken) return;
    const shots = shotsOf(imgs), base = baseName();
    let files = [], video = false;
    const STORIES = { sky: storySky, film: storyFilm, chart: storyChart, grid: storyGrid };
    if (fmt === 'carousel' && cur === 'minimal') files = await toFiles([minCover(shots.length), ...shots.map((i, k) => minPhoto(imgs[i], i, k, shots.length)), ...(shots.length > 1 ? [minEnd(imgs, shots)] : [])], base + '-slide');
    else if (fmt === 'carousel') files = await toFiles([slideCover(shots.length), ...shots.map((i) => slidePhoto(imgs[i], i)), ...(shots.length > 1 ? [slideSheet(imgs, shots)] : [])], base + '-slide');
    else if (fmt === 'story' && cur === 'video') video = true;
    else if (fmt === 'story') files = await toFiles([(STORIES[cur] || storySky)(imgs)], `${base}-story-${cur}`);
    else if (fmt === 'frames' && cur === 'clean') files = shots.map((i) => { const b = walk.tasks[i].photo; return new File([b], `${base}-${i + 1}.${/png/.test(b.type) ? 'png' : 'jpg'}`, { type: b.type || 'image/jpeg' }); });
    else if (fmt === 'frames') files = await toFiles(shots.map((i) => (cur === 'polaroid' ? framePolaroid : frameCard)(imgs[i], i)), `${base}-${cur}`);
    else files = await toFiles([{ sky: drawSky, film: drawFilm, grid: drawGrid }[layout](imgs)], `${base}-${layout}`, 'png');
    if (token !== renderToken) return;
    outFiles = files;
    showPreview(files, video);
    if (video) startAnim(imgs);
    const n = files.length, btn = $('#saveBtn');
    btn.disabled = false;
    btn.textContent = video ? tr('Записать видео') : n > 1 ? `${tr('Сохранить')} ${n} ${plural(n, 'картинку', 'картинки', 'картинок')}` : tr('Сохранить картинку');
  }
  function backToMap() {
    if (walk && walk.id === 'atlas') return show('atlas');
    const id = walk && walk.id; show('home'); if (id) setTimeout(() => galaxy.focusWalk(id, true), 250);
  }
  $('#resultBack').onclick = backToMap;
  $('#toMap').onclick = backToMap;

  // сохранение: в опубликованной странице — через платформу, в приложении — «Поделиться» или файл
  let downloads = null;
  try { window.claude && window.claude.use && window.claude.use('downloads').then((d) => { downloads = d; }).catch(() => {}); } catch {}
  async function saveBlob(blob, name, ok = tr('Сохранено'), share = true) {
    if (downloads) { try { await downloads.save({ filename: name, data: blob }); toast(ok); } catch { toast(tr('Сохранение отменено')); } return; }
    const file = new File([blob], name, { type: blob.type });
    if (share && navigator.canShare && navigator.canShare({ files: [file] }) && matchMedia('(pointer: coarse)').matches) {
      try { await navigator.share({ files: [file], title: 'Constella' }); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
    download(blob, name);
    toast(ok);
  }
  function download(blob, name) {
    if (window.NATIVE) { window.NATIVE.save(blob, name).then(() => toast(tr('Сохранено в Документы/Constella'))).catch(() => toast(tr('Не получилось сохранить'))); return; }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  const stamp = (ts) => new Date(ts).toLocaleDateString('ru-RU', { year: 'numeric', month: '2-digit', day: '2-digit' }).replace(/\./g, '-');
  $('#saveBtn').onclick = () => { if (fmt === 'story' && subOf.story === 'video') recordStory(); else saveFiles(outFiles, outFiles.length > 1 ? tr('Картинки сохранены') : tr('Картинка сохранена')); };
  $('#deleteWalk').onclick = async (e) => {
    const b = e.currentTarget;
    if (!b.dataset.armed) { b.dataset.armed = '1'; b.textContent = tr('Нажми ещё раз, чтобы удалить'); return; }
    await delWalk(walk.id);
    if (ls.get('current') === walk.id) ls.set('current', null);
    walk = null;
    toast(tr('Прогулка удалена'));
    show('home');
  };

  // ---------- Меню: хранилище, копия, год, код друга, настройки ----------
  const canRecord = (() => { try { return !!(window.MediaRecorder && HTMLCanvasElement.prototype.captureStream); } catch { return false; } })();
  $('#menuBtn').onclick = openMenu;
  $('#atlasBtn').onclick = () => { atlasOpen = null; show('atlas'); };
  async function openMenu() {
    const walks = [...mem.values()], real = walks.filter((w) => w.kind !== 'comet');
    const photos = walks.reduce((a, w) => a + count(w), 0);
    let mb = '';
    try { const est = navigator.storage && navigator.storage.estimate && await navigator.storage.estimate(); if (est && est.usage) mb = (est.usage / 1048576).toLocaleString(window.I18N.locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' ' + tr('МБ'); } catch {}
    if (persisted === null) await persist();
    const last = +ls.get('lastBackup') || 0;
    panelSheet(`<div class="sheet-body menu">
      <h3>${tr('Твоя галактика')}</h3>
      <p>${real.length} ${plural(real.length, 'прогулка', 'прогулки', 'прогулок')} · ${photos} ${plural(photos, 'кадр', 'кадра', 'кадров')}${mb ? ' · ' + mb : ''}</p>
      <p>${tr('Небо: собрано {n} из {m} созвездий', { n: collected().size, m: SKY.LIST.length })}</p>
      <p class="note">${persisted ? tr('✦ Браузер разрешил хранить данные постоянно и не стирать их сам.') : tr('Браузер может стереть данные, если на телефоне кончится место.')} ${tr('Всё хранится только на этом устройстве, в этом браузере.')}</p>
      <div class="menu-group">
        <h4>${tr('Резервная копия')}</h4>
        <p class="note">${tr('Вся галактика с фото в одном файле. Из него можно восстановить её здесь или на другом телефоне.')}${last ? ' ' + tr('Последняя копия: {d}.', { d: fmtDate(last) }) : ''}</p>
        <div class="row2"><button class="btn" data-sheet="backupSave">${tr('Сохранить файл')}</button><button class="btn" data-sheet="backupLoad">${tr('Восстановить')}</button></div>
      </div>
      <div class="menu-group">
        <h4>${tr('Галактика за год')}</h4>
        <p class="note">${tr('Как карта росла от первой звезды до сегодня.')}</p>
        <div class="row2"><button class="btn" data-sheet="replay">${tr('Смотреть')}</button>${canRecord ? `<button class="btn" data-sheet="replayRec">${tr('Записать видео')}</button>` : ''}</div>
      </div>
      <div class="menu-group">
        <h4>${tr('Расклад от друга')}</h4>
        <form class="code-form" data-code><input name="code" placeholder="deal-mix-x-…" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="${tr('Код расклада')}"><button class="btn">${tr('Открыть')}</button></form>
      </div>
      <div class="menu-group">
        <label class="toggle"><input type="checkbox" data-toggle="route" ${routeOn() ? 'checked' : ''}><span>${tr('Созвездие по маршруту')}<small>${tr('Место съёмки берётся из фото или телефона, и созвездие повторяет твой путь')}</small></span></label>
        <label class="toggle"><input type="checkbox" data-toggle="pal" ${window.PALETTES.on ? 'checked' : ''}><span>${tr('Звёзды в цветах палитры')}<small>${tr('Каждое созвездие светится своей палитрой. Выключи, и звёзды станут цветом своих фото')}</small></span></label>
        <label class="toggle"><input type="checkbox" data-toggle="sound" ${Sound.on ? 'checked' : ''}><span>${tr('Звук и вибрация')}<small>${tr('Тихий космос на карте, звон при поимке')}</small></span></label>
      </div>
      <div class="menu-group">
        <h4>${tr('Язык')}</h4>
        <div class="row2">${[['ru', 'Русский'], ['en', 'English']].map(([l, name]) => `<button class="btn ${window.I18N.lang === l ? 'primary' : ''}" data-sheet="lang" data-lang="${l}" aria-pressed="${window.I18N.lang === l}">${name}</button>`).join('')}</div>
      </div>
    </div>`);
  }
  sheetActions.lang = (b) => { if (b.dataset.lang !== window.I18N.lang) window.I18N.setLang(b.dataset.lang); };
  $('#sheet').addEventListener('change', (e) => {
    const t = e.target.closest('[data-toggle]');
    if (!t) return;
    if (t.dataset.toggle === 'route') { ls.set('route', t.checked ? '1' : '0'); if (t.checked) askGeo(); }
    if (t.dataset.toggle === 'pal') setStarColors(t.checked);
    if (t.dataset.toggle === 'sound') { if (Sound.on !== t.checked) Sound.toggle(); Sound.map(t.checked && !$('#home').hidden); if (t.checked) Sound.catch(); }
  });
  $('#sheet').addEventListener('submit', (e) => { e.preventDefault(); openCode(new FormData(e.target).get('code')); });

  // ---------- Резервная копия ----------
  Object.assign(sheetActions, {
    async backupSave() {
      toast(tr('Собираю копию…'));
      try {
        const blob = await window.Backup.exportAll([...mem.values()]);
        await saveBlob(blob, `constella-backup-${stamp(Date.now())}.zip`, tr('Резервная копия сохранена'), false);
        ls.set('lastBackup', String(Date.now()));
      } catch { toast(tr('Не получилось собрать копию')); }
    },
    backupLoad() { $('#backupIn').click(); },
  });
  $('#backupIn').onchange = async (e) => {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f) return;
    try {
      const list = await window.Backup.importAll(f);
      let added = 0;
      for (const w of list) { if (mem.has(w.id)) continue; await saveWalk(normalize(w)); added++; }
      toast(added ? `${tr('Восстановлено:')} ${added} ${plural(added, 'прогулка', 'прогулки', 'прогулок')}` : tr('Всё из копии уже есть в галактике'));
      show('home');
    } catch { toast(tr('Это не резервная копия Constella')); }
  };

  // ---------- Кометы ----------
  const DAY = 864e5;
  const cometState = () => { try { return JSON.parse(ls.get('comet') || 'null'); } catch { return null; } };
  function cometTick(walks) {
    const now = Date.now();
    let c = cometState();
    if (c && c.expires < now) { c = null; ls.set('comet', null); ls.set('cometNext', String(now + (2 + Math.random() * 2) * DAY)); }
    const hunted = walks.some((w) => w.kind !== 'comet' && count(w) > 0);
    if (!c && hunted && now >= (+ls.get('cometNext') || 0)) {
      const caught = new Set(walks.filter((w) => w.kind === 'comet').map((w) => w.tasks[0].key));
      const fresh = COMETS.filter((k) => !caught.has(k.key));
      const task = pick(fresh.length ? fresh : COMETS);
      c = { id: 'c' + now, key: task.key, created: now, expires: now + 2 * DAY, phase: Math.random() * Math.PI * 2 };
      ls.set('comet', JSON.stringify(c));
      setTimeout(() => { toast(tr('В галактике пролетает комета ☄')); Sound.comet(); }, 900);
    }
    galaxy.setComet(c);
    return c;
  }
  const left = (ms) => { const h = Math.max(0, Math.round(ms / 36e5)); return h >= 24 ? tr('{d} д {h} ч', { d: Math.floor(h / 24), h: h % 24 }) : tr('{h} ч', { h }); };
  function openCometSheet() {
    const c = cometState();
    if (!c) return;
    const task = COMETS.find((k) => k.key === c.key) || COMETS[0];
    panelSheet(`<div class="sheet-photo empty comet-art">${svgSym('sparkle', 40)}</div>
      <div class="sheet-body">
        <span class="tag">${tr('Комета · улетит через {t}', { t: left(c.expires - Date.now()) })}</span>
        <h3>${esc(task.title)}</h3>
        <p>${esc(task.hint)}</p>
        <p class="note">${tr('Бонусное задание. Поймаешь — комета навсегда застынет на краю твоей галактики.')}</p>
        <div class="row2"><button class="btn" data-sheet="cometGal">${tr('Из галереи')}</button><button class="btn primary" data-sheet="cometCam">${tr('Поймать камерой')}</button></div>
      </div>`, '#9cc4ff');
  }
  Object.assign(sheetActions, { cometCam() { pickPhoto('cam', 'comet'); }, cometGal() { pickPhoto('gal', 'comet'); } });
  async function catchComet(f) {
    const c = cometState();
    if (!c) return toast(tr('Комета уже улетела'));
    try {
      const task = COMETS.find((k) => k.key === c.key) || COMETS[0];
      const { blob, color, geo, shot } = await readFile(f);
      await saveWalk({ id: c.id, kind: 'comet', created: Date.now(), nebula: 'comet', deck: 'comet', seed: (Math.random() * 1e9) | 0, done: true,
        tasks: [{ ...task, photo: blob, color, geo, shot, at: Date.now() }] });
      ls.set('comet', null);
      ls.set('cometNext', String(Date.now() + (2 + Math.random() * 2) * DAY));
      Sound.comet();
      toast(tr('Комета поймана! Она останется на краю галактики'));
      closeSheet();
      renderHome();
    } catch { toast(tr('Не получилось открыть фото')); }
  }
  function openCaughtComet(w) {
    const t = w.tasks[0];
    panelSheet(`<div class="sheet-photo"><img src="${urlOf(t.photo)}" alt="${esc(t.title)}"></div>
      <div class="sheet-body"><span class="tag">${tr('Пойманная комета')} · ${esc(fmtDate(w.created))}</span><h3>${esc(t.title)}</h3><p>${esc(t.hint)}</p>${swatches(t, null)}</div>`, t.color || '#9cc4ff');
  }

  // ---------- Планеты ----------
  function openPlanet(p) {
    const n = p.neb, k = (p.idx + 1) * 5;
    panelSheet(`<div class="sheet-photo empty planet-art" style="--c:${p.color}"><i></i></div>
      <div class="sheet-body"><span class="tag">${esc(n.long)}</span><h3>${tr('Планета {n}', { n: ROMAN[p.idx] || p.idx + 1 })}</h3>
      <p>${tr('Появилась на орбите, когда здесь набралось {n} {walks}.', { n: k, walks: plural(k, 'прогулка', 'прогулки', 'прогулок') })} ${tr('Её цвет — средний цвет снимков этих пяти прогулок.')}</p>
      <p class="note">${p.ring ? tr('Каждая третья планета получает кольцо.') : tr('Каждые пять прогулок в туманности — новая планета.')}</p></div>`, n.id === 'core' ? '#6c9fe0' : n.hex);
  }

  // ---------- Расклад для друга ----------
  const shareLink = (code) => (window.top === window && /^https?:$/.test(location.protocol) ? location.href.split('#')[0] + '#' + code : '');
  $('#shareDeal').onclick = () => {
    const code = encode(dealDeck, hand), link = shareLink(code);
    panelSheet(`<div class="sheet-body">
        <span class="tag">${esc(NEB[dealNeb].long)} · ${esc(DECKS[dealDeck].name)}</span>
        <h3>${tr('Расклад для друга')}</h3>
        <p>${tr('Отправь код или ссылку: друг получит те же задания. Потом сравните, кто что увидел.')}</p>
        <div class="qr" id="qr" hidden></div>
        <div class="code-box"><code>${esc(code)}</code></div>
        <div class="row2"><button class="btn" data-sheet="copy" data-v="${esc(code)}">${tr('Копировать код')}</button>${link ? `<button class="btn" data-sheet="copy" data-v="${esc(link)}">${tr('Копировать ссылку')}</button>` : ''}</div>
        ${navigator.share ? `<button class="btn primary" data-sheet="shareCode" data-v="${esc(code)}">${tr('Поделиться')}</button>` : ''}
      </div>`, NEB[dealNeb].hex);
    drawQR(link || code);
  };
  let qrLib = null;
  function drawQR(text) {
    qrLib = qrLib || new Promise((res, rej) => {
      if (window.qrcode) return res(window.qrcode);
      const s = document.createElement('script');
      s.src = 'https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js';
      s.onload = () => res(window.qrcode); s.onerror = rej;
      document.head.append(s);
    });
    qrLib.then((qr) => {
      const box = $('#qr'); if (!box) return;
      const q = qr(0, 'M'); q.addData(text); q.make();
      box.innerHTML = q.createSvgTag({ cellSize: 5, margin: 3, scalable: true });
      box.hidden = false;
    }).catch(() => { qrLib = null; });
  }
  Object.assign(sheetActions, {
    copy(b) {
      const v = b.dataset.v;
      (navigator.clipboard ? navigator.clipboard.writeText(v) : Promise.reject()).then(() => toast(tr('Скопировано')), () => {
        const code = $('#sheet code'); if (code) { const r = document.createRange(); r.selectNodeContents(code); getSelection().removeAllRanges(); getSelection().addRange(r); }
        toast(tr('Выдели код и скопируй вручную'));
      });
    },
    shareCode(b) {
      const code = b.dataset.v, link = shareLink(code);
      navigator.share({ title: 'Constella', text: tr('Пойдём на фотоохоту с одинаковым раскладом! Код: {code}', { code }), url: link || undefined }).catch(() => {});
    },
  });
  function openCode(raw) {
    const res = decode(raw || '');
    if (!res) return toast(tr('Код не распознан'));
    dealDeck = res.deck; dealNeb = nebOfDeck(res.deck);
    hand = { ...res.hand, from: String(raw).trim().replace(/^#/, '') };
    show('deal');
  }

  // ---------- Атлас заданий ----------
  let atlasOpen = null;
  function atlasGroups() {
    const g = new Map();
    [...mem.values()].forEach((w) => w.tasks.forEach((t, i) => {
      if (!t.photo) return;
      const key = (w.kind === 'comet' ? '☄ ' : '') + t.title;
      if (!g.has(key)) g.set(key, { title: key, items: [] });
      g.get(key).items.push({ w, t, i });
    }));
    return [...g.values()].map((x) => { x.items.sort((a, b) => (b.t.at || b.w.created) - (a.t.at || a.w.created)); return x; })
      .sort((a, b) => b.items.length - a.items.length || a.title.localeCompare(b.title, window.I18N.lang));
  }
  function renderAtlas() {
    const groups = atlasGroups(), box = $('#atlasBody');
    const gr = atlasOpen && groups.find((x) => x.title === atlasOpen);
    if (atlasOpen && !gr) atlasOpen = null;
    if (gr) {
      $('#atlasTitle').textContent = gr.title;
      $('#atlasSub').textContent = `${gr.items.length} ${plural(gr.items.length, 'кадр', 'кадра', 'кадров')} ${tr('с разных прогулок')}`;
      box.innerHTML = `<div class="atlas-photos">${gr.items.map((it, k) => `<button class="atlas-ph" data-ph="${k}" style="--c:${it.t.color || '#333'}"><img src="${urlOf(it.t.photo)}" alt="${esc(it.t.title)}"><span>${esc(fmtDate(it.w.created, { day: 'numeric', month: 'short', year: 'numeric' }))}</span></button>`).join('')}</div>
        ${gr.items.length >= 2 ? `<button class="btn primary big" data-atlas-series>${tr('Собрать серию из этих кадров')}</button>` : `<p class="note">${tr('Сними это задание ещё раз на другой прогулке, и из кадров можно будет собрать серию.')}</p>`}`;
      box._items = gr.items;
      return;
    }
    const total = groups.reduce((a, x) => a + x.items.length, 0);
    $('#atlasTitle').textContent = tr('Атлас');
    $('#atlasSub').textContent = groups.length ? `${groups.length} ${plural(groups.length, 'задание', 'задания', 'заданий')} · ${total} ${plural(total, 'кадр', 'кадра', 'кадров')}` : tr('Все кадры, разложенные по заданиям');
    box.innerHTML = groups.length
      ? `<div class="atlas-grid">${groups.map((x) => `<button class="atlas-card" data-g="${esc(x.title)}"><div class="atlas-thumbs n${Math.min(4, x.items.length)}">${x.items.slice(0, 4).map((it) => `<img src="${urlOf(it.t.photo)}" alt="" style="--c:${it.t.color || '#333'}">`).join('')}</div><b>${esc(x.title)}</b><small>${x.items.length} ${plural(x.items.length, 'кадр', 'кадра', 'кадров')}</small></button>`).join('')}</div>`
      : `<p class="note">${tr('Здесь появятся все твои кадры, разложенные по заданиям: все «Отражения», все «Случайные симметрии»…')}</p>`;
  }
  $('#atlasBody').addEventListener('click', (e) => {
    const card = e.target.closest('[data-g]');
    if (card) { atlasOpen = card.dataset.g; renderAtlas(); window.scrollTo(0, 0); return; }
    const ph = e.target.closest('[data-ph]');
    if (ph) { const it = $('#atlasBody')._items[+ph.dataset.ph]; it.w.kind === 'comet' ? openCaughtComet(it.w) : openSheet(it.w, it.i); return; }
    if (e.target.closest('[data-atlas-series]')) {
      const items = $('#atlasBody')._items.slice(0, 8);
      const nebs = items.map((it) => it.w.nebula).filter((n) => NEB[n]);
      const neb = nebs.sort((a, b) => nebs.filter((x) => x === b).length - nebs.filter((x) => x === a).length)[0] || 'core';
      walk = { id: 'atlas', caption: atlasOpen.replace('☄ ', ''), created: Date.now(), nebula: neb, deck: 'mix', seed: [...atlasOpen].reduce((a, c) => a * 31 + c.charCodeAt(0) >>> 0, 7), done: true,
        tasks: items.map((it) => ({ title: fmtDate(it.w.created, { day: 'numeric', month: 'long', year: 'numeric' }), cat: it.t.cat, hint: '', photo: it.t.photo, color: it.t.color })) };
      layout = 'grid';
      show('result');
    }
  });
  $('#atlasBack').onclick = () => { if (atlasOpen) { atlasOpen = null; renderAtlas(); } else show('home'); };

  // ---------- Галактика за год ----------
  let replay = null;
  Object.assign(sheetActions, { replay() { startReplay(false); }, replayRec() { startReplay(true); } });
  function startReplay(record) {
    const walks = [...mem.values()].filter((w) => count(w) > 0);
    if (!walks.length) return toast(tr('Пока нечего показывать: сходи на первую охоту'));
    closeSheet();
    const now = Date.now(), first = Math.min(...walks.map((w) => w.created));
    const from = Math.max(first - Math.max((now - first) * .08, 36e5), now - 365 * DAY), dur = 11000;
    document.body.classList.add('replaying');
    $('#replayBar').hidden = false;
    $('#replayLabel').textContent = record ? tr('Запись видео…') : tr('Галактика за год');
    let rec = null;
    const chunks = [];
    if (record) {
      try {
        const stream = $('#galaxy').captureStream(30);
        const type = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find((t) => MediaRecorder.isTypeSupported(t));
        rec = new MediaRecorder(stream, type ? { mimeType: type, videoBitsPerSecond: 6e6 } : undefined);
        rec.ondataavailable = (ev) => { if (ev.data.size) chunks.push(ev.data); };
        rec.start(250);
      } catch { rec = null; toast(tr('Запись видео здесь не поддерживается')); }
    }
    const t0 = performance.now();
    replay = { rec, chunks, raf: 0 };
    const tick = (n) => {
      if (!replay) return;
      const p = Math.min(1, (n - t0) / dur), e = p < .5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2, t = from + (now - from) * e;
      const vis = walks.filter((w) => w.created <= t), nw = vis.filter((w) => w.kind !== 'comet').length, nf = vis.reduce((a, w) => a + count(w), 0);
      galaxy.setTimeline({ t, caption: `${nw} ${plural(nw, 'прогулка', 'прогулки', 'прогулок')} · ${nf} ${plural(nf, 'кадр', 'кадра', 'кадров')}` });
      if (p < 1) replay.raf = requestAnimationFrame(tick); else replay.end = setTimeout(() => stopReplay(true), 1800);
    };
    replay.raf = requestAnimationFrame(tick);
  }
  function stopReplay(finished) {
    const r = replay; replay = null;
    if (!r) return;
    cancelAnimationFrame(r.raf); clearTimeout(r.end);
    document.body.classList.remove('replaying');
    $('#replayBar').hidden = true;
    galaxy.setTimeline(null);
    if (r.rec && r.rec.state !== 'inactive') {
      r.rec.onstop = () => {
        if (!finished) return;
        const type = (r.rec.mimeType || 'video/webm').split(';')[0];
        saveBlob(new Blob(r.chunks, { type }), `constella-galaxy-${stamp(Date.now())}.${type.includes('mp4') ? 'mp4' : 'webm'}`, tr('Видео сохранено'));
      };
      r.rec.stop();
    }
  }
  $('#replayStop').onclick = () => stopReplay(false);


  // ---------- Для соцсетей: карусель 4:5, сторис 9:16, отдельные кадры ----------
  const FORMATS = [['carousel', tr('Карусель')], ['story', tr('Сторис')], ['frames', tr('Кадры')], ['poster', tr('Постер')]];
  const SUBS = {
    carousel: [['space', tr('Космос')], ['minimal', tr('Минимал')]],
    story: [['sky', tr('Созвездие')], ['chart', tr('Карта неба')], ['grid', tr('Сетка')], ['film', tr('Плёнка')], ['video', tr('Видео')]],
    frames: [['card', tr('С подписью')], ['polaroid', tr('Полароид')], ['clean', tr('Без рамки')]],
  };
  const HINTS = {
    'carousel-space': tr('Листай слайды. На телефоне они уйдут одной каруселью в Instagram, VK или Telegram.'),
    'carousel-minimal': tr('Светлая бумага и много воздуха: спокойная карусель, где главное — кадры.'),
    'story-chart': tr('Старинная звёздная карта: кадры на звёздах, рядом их настоящие имена.'),
    'story-grid': tr('Ровная сетка кадров. Просто и аккуратно.'),
    'frames-polaroid': tr('Каждый кадр как полароид с подписью задания.'),
    'story-sky': tr('Картинка 9:16 для сторис: кадры сидят в звёздах созвездия.'),
    'story-film': tr('Картинка 9:16 для сторис: вся прогулка на одной плёнке.'),
    'story-video': tr('Ролик 9:16 на несколько секунд: созвездие прорисовывается, звёзды раскрываются в кадры.'),
    'frames-card': tr('Каждый кадр отдельно, с заданием и подписью.'),
    'frames-clean': tr('Сами фото, без рамок и подписей.'),
    poster: tr('Вся серия одной длинной картинкой.'),
  };
  let fmt = 'carousel', renderToken = 0, previewUrls = [], animRaf = 0, animT0 = 0, recording = false, storyImgs = null, storyL = null;
  const subOf = { carousel: 'space', story: 'sky', frames: 'card' };
  const SERIF = 'Sexsmith, Georgia, serif';
  const font = (w, s, f = '"Golos Text", system-ui, sans-serif') => `${w} ${s}px ${f}`;
  const clampN = (v, a, b) => Math.max(a, Math.min(b, v));
  const ease = (p) => { p = clampN(p, 0, 1); return 1 - (1 - p) ** 3; };
  const backOut = (p) => { p = clampN(p, 0, 1); const c = 1.6; return 1 + (c + 1) * (p - 1) ** 3 + c * (p - 1) ** 2; };
  const seriesName = (w) => w.caption || walkName(w);
  const shotsOf = (imgs) => walk.tasks.map((_, i) => i).filter((i) => imgs[i]);
  function infoLine(n) {
    if (walk.caption) return `${tr('атлас')} · ${n} ${plural(n, 'кадр', 'кадра', 'кадров')}`;
    const tm = timeOf(walk);
    return `${fmtDate(walk.created)}${tm ? ' · ' + tm.name : ''} · ${n} ${plural(n, 'кадр', 'кадра', 'кадров')}`;
  }
  function glowStar(ctx, x, y, r, col) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r * 4.5);
    g.addColorStop(0, rgbaHex(col, .65)); g.addColorStop(1, rgbaHex(col, 0));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 4.5, 0, 7); ctx.fill();
    const c = ctx.createRadialGradient(x - r * .3, y - r * .3, 0, x, y, r);
    c.addColorStop(0, '#fff'); c.addColorStop(.45, col); c.addColorStop(1, rgbaHex(col, .9));
    ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  }
  function dashed(ctx, pts, width, style) {
    const sh = shapeOf(walk);
    ctx.save(); ctx.lineWidth = width; ctx.strokeStyle = style; ctx.setLineDash(sh ? [] : [width, width * 4.5]); ctx.lineCap = 'round';
    if (sh) ctx.globalAlpha = .55;
    ctx.stroke(new Path2D(figure(walk, pts))); ctx.restore();
  }
  // маленькое созвездие в углу: горят звёзды до текущей
  function miniSky(ctx, x, y, w, h, cur) {
    const pts = layoutStars(walk, w, h).map(([a, b]) => [x + a, y + b]);
    dashed(ctx, pts, 2, 'rgba(184,197,214,.35)');
    pts.forEach(([px, py], i) => {
      const t = walk.tasks[i], col = starCol(walk, i) || NEB[walk.nebula].hex, on = t.photo && i <= cur;
      if (i === cur) glowStar(ctx, px, py, 8, col);
      else { ctx.fillStyle = on ? col : 'rgba(184,197,214,.25)'; ctx.beginPath(); ctx.arc(px, py, 5.5, 0, 7); ctx.fill(); }
    });
  }
  function clipTo(ctx, x, y, w, h, fn) { ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); fn(); ctx.restore(); }

  // --- карусель ---
  function slideCover(n) {
    const W = 1080, H = 1350, cv = canvas(W, H), ctx = cv.getContext('2d'), neb = NEB[walk.nebula];
    background(ctx, W, H);
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.font = font(400, 56, SERIF); ctx.fillStyle = holo(ctx, 80, 0, 420, 0, neb.hex); ctx.fillText('Constella', 80, 140);
    const pts = layoutStars(walk, 860, 600).map(([a, b]) => [110 + a, 250 + b]);
    dashed(ctx, pts, 3, holo(ctx, 110, 0, 970, 0, neb.hex));
    pts.forEach(([x, y], i) => {
      const t = walk.tasks[i], col = starCol(walk, i) || neb.hex;
      if (t.photo) glowStar(ctx, x, y, 15, col); else { ctx.fillStyle = 'rgba(184,197,214,.3)'; ctx.beginPath(); ctx.arc(x, y, 7, 0, 7); ctx.fill(); }
      ctx.font = font(400, 30, SERIF); ctx.fillStyle = rgbaHex(col, t.photo ? .95 : .4); ctx.textAlign = 'center'; ctx.fillText(ROMAN[i], x, y - 40);
    });
    ctx.textAlign = 'left'; ctx.font = font(400, 92, SERIF); ctx.fillStyle = '#f0ede5';
    const lines = wrap(ctx, seriesName(walk), 920).slice(0, 2);
    const y0 = lines.length > 1 ? 1050 : 1110;
    lines.forEach((l, k) => ctx.fillText(l, 80, y0 + k * 98));
    ctx.font = font(400, 32); ctx.fillStyle = '#b8c5d6'; ctx.fillText(infoLine(n), 80, y0 + (lines.length - 1) * 98 + 64);
    ctx.textAlign = 'right'; ctx.font = font(500, 30); ctx.fillStyle = neb.hex; ctx.fillText(tr('листай  →'), W - 80, H - 60);
    grainOver(ctx, W, H);
    return cv;
  }
  function slidePhoto(img, i) {
    const W = 1080, H = 1350, PH = 1100, cv = canvas(W, H), ctx = cv.getContext('2d'), t = walk.tasks[i], col = starCol(walk, i) || NEB[walk.nebula].hex;
    ctx.fillStyle = '#07070a'; ctx.fillRect(0, 0, W, H);
    cover(ctx, img, 0, 0, W, PH);
    const g = ctx.createLinearGradient(0, PH - 170, 0, PH);
    g.addColorStop(0, 'rgba(7,7,10,0)'); g.addColorStop(1, 'rgba(7,7,10,1)');
    ctx.fillStyle = g; ctx.fillRect(0, PH - 170, W, 170);
    ctx.fillStyle = '#07070a'; ctx.fillRect(0, PH, W, H - PH);
    clipTo(ctx, 0, PH, W, H - PH, () => grainOver(ctx, W, H));
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.font = font(400, 64, SERIF); const rw = ctx.measureText(ROMAN[i]).width;
    ctx.fillStyle = holo(ctx, 72, 0, 72 + rw, 0, col); ctx.fillText(ROMAN[i], 72, PH + 46);
    if (t.color) { ctx.fillStyle = t.color; ctx.beginPath(); ctx.arc(72 + rw + 30, PH + 26, 13, 0, 7); ctx.fill(); }
    ctx.font = font(500, 40); ctx.fillStyle = '#f0ede5';
    wrap(ctx, t.title, 640).slice(0, 2).forEach((l, k) => ctx.fillText(l, 72, PH + 112 + k * 50));
    miniSky(ctx, 790, PH + 24, 220, 190, i);
    return cv;
  }
  function slideSheet(imgs, shots) {
    const W = 1080, H = 1350, cv = canvas(W, H), ctx = cv.getContext('2d'), neb = NEB[walk.nebula], n = shots.length;
    background(ctx, W, H);
    ctx.textAlign = 'left'; ctx.font = font(400, 48, SERIF); ctx.fillStyle = holo(ctx, 80, 0, 380, 0, neb.hex); ctx.fillText('Constella', 80, 124);
    ctx.font = font(400, 30); ctx.fillStyle = '#b8c5d6'; ctx.fillText(seriesName(walk), 80, 172);
    const cols = n <= 4 ? 2 : 3, rows = Math.ceil(n / cols), gap = 22, aw = 920, ah = 880;
    const cw = (aw - (cols - 1) * gap) / cols, ch = Math.min((ah - (rows - 1) * gap) / rows, cw * 1.25);
    const top = 230 + (ah - (rows * ch + (rows - 1) * gap)) / 2;
    shots.forEach((i, k) => {
      const inRow = Math.min(cols, n - Math.floor(k / cols) * cols), rowW = inRow * cw + (inRow - 1) * gap;
      const x = 80 + (aw - rowW) / 2 + (k % cols) * (cw + gap), y = top + Math.floor(k / cols) * (ch + gap);
      ctx.save(); ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, cw, ch, 10) : ctx.rect(x, y, cw, ch); ctx.clip();
      cover(ctx, imgs[i], x, y, cw, ch); ctx.restore();
      ctx.font = font(400, 34, SERIF); ctx.fillStyle = '#f0ede5'; ctx.shadowColor = 'rgba(0,0,0,.7)'; ctx.shadowBlur = 12;
      ctx.fillText(ROMAN[i], x + 18, y + 46); ctx.shadowBlur = 0;
    });
    // палитра прогулки
    const cs = shots.map((i) => starCol(walk, i)).filter(Boolean);
    if (cs.length) {
      const bw = aw / cs.length;
      ctx.save(); ctx.beginPath(); ctx.roundRect ? ctx.roundRect(80, 1160, aw, 46, 23) : ctx.rect(80, 1160, aw, 46); ctx.clip();
      cs.forEach((c, k) => { ctx.fillStyle = c; ctx.fillRect(80 + k * bw, 1160, bw + 1, 46); });
      ctx.restore();
    }
    ctx.font = font(400, 28); ctx.fillStyle = '#b8c5d6'; ctx.fillText(infoLine(n), 80, 1272);
    symbolAt(ctx, 'sparkle', W - 100, 1262, 34, neb.hex);
    grainOver(ctx, W, H);
    return cv;
  }

  // --- сторис: созвездие из кадров (тот же рисунок — последний кадр ролика) ---
  function storyLayout() {
    const n = walk.tasks.length, X = 90, Y = 380, w = 900, h = 1300;
    let pts;
    const rt = window.FD.route(walk), sh = shapeOf(walk);
    if (sh) pts = relax(fitShape(sh.pts, w, h, .74, .82).map(([a, b]) => [X + a, Y + b]), 250, 1080, 1780);
    else if (rt) {
      // маршрут растягиваем на всю сторис, сохраняя пропорции
      const xs = rt.map((p) => p[0]), ys = rt.map((p) => p[1]), bw = Math.max(...xs) - Math.min(...xs) || 1, bh = Math.max(...ys) - Math.min(...ys) || 1;
      const k = Math.min(w * .62 / bw, h * .78 / bh), cx = (Math.max(...xs) + Math.min(...xs)) / 2, cy = (Math.max(...ys) + Math.min(...ys)) / 2;
      pts = rt.map(([x, y]) => [X + w / 2 + (x - cx) * k, Y + h / 2 + (y - cy) * k]);
    }
    else { const r = rng(walk.seed), step = h / n; pts = walk.tasks.map((_, i) => [X + w * (i % 2 ? .68 : .32) + (r() - .5) * 70, Y + step * (i + .5)]); }
    let md = 1e9;
    pts.forEach((a, i) => pts.forEach((b, j) => { if (j > i) md = Math.min(md, Math.hypot(a[0] - b[0], a[1] - b[1])); }));
    return { pts, R: clampN(md * .44, 70, n > 5 ? 120 : 150), top: Math.min(...pts.map((p) => p[1])) };
  }
  const storyDur = () => 1.4 + walk.tasks.length * .75 + .6 + 1.8;
  function drawStory(ctx, imgs, s, L) {
    const W = 1080, H = 1920, neb = NEB[walk.nebula], { pts, R } = L, n = walk.tasks.length;
    background(ctx, W, H);
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.globalAlpha = ease(s / .8);
    ctx.font = font(400, 60, SERIF); ctx.fillStyle = holo(ctx, 90, 0, 460, 0, neb.hex); ctx.fillText('Constella', 90, 160);
    ctx.font = font(400, 80, SERIF); ctx.fillStyle = '#f0ede5';
    const nm = wrap(ctx, seriesName(walk), 900)[0]; ctx.fillText(nm, 90, 258);
    ctx.font = font(400, 30); ctx.fillStyle = '#b8c5d6'; ctx.fillText(infoLine(shotsOf(imgs).length), 90, 312);
    ctx.globalAlpha = 1;
    const reveal = L.top - R + (H - L.top + R) * ease(s / 1.4);
    clipTo(ctx, 0, 0, W, reveal, () => dashed(ctx, pts, 4, holo(ctx, 0, 380, W, H, neb.hex)));
    pts.forEach(([x, y], i) => {
      if (y > reveal + 20) return;
      const t = walk.tasks[i], col = starCol(walk, i) || neb.hex, open = imgs[i] ? clampN((s - 1.4 - i * .75) / .6, 0, 1) : 0;
      if (!open) {
        if (imgs[i]) glowStar(ctx, x, y, 14, col); else { ctx.fillStyle = 'rgba(184,197,214,.3)'; ctx.beginPath(); ctx.arc(x, y, 8, 0, 7); ctx.fill(); }
        return;
      }
      const r = 14 + (R - 14) * backOut(open);
      const halo = ctx.createRadialGradient(x, y, r * .8, x, y, r * 1.6);
      halo.addColorStop(0, rgbaHex(col, .5 * open)); halo.addColorStop(1, rgbaHex(col, 0));
      ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(x, y, r * 1.6, 0, 7); ctx.fill();
      ctx.save(); ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.clip(); ctx.globalAlpha = ease(open * 1.4);
      cover(ctx, imgs[i], x - r, y - r, r * 2, r * 2); ctx.restore();
      ctx.lineWidth = 6; ctx.strokeStyle = holo(ctx, x - r, y - r, x + r, y + r, col); ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.stroke();
      ctx.globalAlpha = ease((open - .5) * 2);
      const left = x < W / 2;
      ctx.font = font(400, 44, SERIF); ctx.fillStyle = col; ctx.textAlign = left ? 'right' : 'left';
      ctx.fillText(ROMAN[i], left ? x - r - 28 : x + r + 28, y + 14);
      ctx.globalAlpha = 1;
    });
    const endA = ease((s - 1.4 - n * .75) / .6);
    if (endA > 0) {
      ctx.globalAlpha = endA; ctx.textAlign = 'center'; ctx.font = font(400, 30); ctx.fillStyle = '#b8c5d6';
      ctx.fillText(tr('✦  созвездие одной прогулки  ✦'), W / 2, H - 90); ctx.globalAlpha = 1;
    }
    grainOver(ctx, W, H);
  }
  function storySky(imgs) { const cv = canvas(1080, 1920); drawStory(cv.getContext('2d'), imgs, 1e6, storyLayout()); return cv; }
  function storyFilm(imgs) {
    const W = 1080, H = 1920, cv = canvas(W, H), ctx = cv.getContext('2d'), neb = NEB[walk.nebula], shots = shotsOf(imgs), n = Math.max(1, shots.length);
    background(ctx, W, H);
    ctx.textAlign = 'left'; ctx.font = font(400, 60, SERIF); ctx.fillStyle = holo(ctx, 90, 0, 460, 0, neb.hex); ctx.fillText('Constella', 90, 160);
    ctx.font = font(400, 30); ctx.fillStyle = '#b8c5d6'; ctx.fillText(infoLine(shots.length), 90, 214);
    const top = 290, bottom = 1830, sx = 150, sw = 780, fx = 210, fw = 660, gap = 30;
    const fh = (bottom - top - gap * (n + 1)) / n;
    ctx.fillStyle = '#050505'; ctx.fillRect(sx, top, sw, bottom - top);
    ctx.fillStyle = '#1c1c1c';
    for (let y = top + 14; y < bottom - 24; y += 42) { roundRect(ctx, sx + 16, y, 24, 17, 4); roundRect(ctx, sx + sw - 40, y, 24, 17, 4); }
    shots.forEach((i, k) => {
      const y = top + gap + k * (fh + gap), t = walk.tasks[i];
      cover(ctx, imgs[i], fx, y, fw, fh);
      const g = ctx.createLinearGradient(0, y + fh - 70, 0, y + fh); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.65)');
      ctx.fillStyle = g; ctx.fillRect(fx, y + fh - 70, fw, 70);
      ctx.font = font(400, 20, '"JetBrains Mono", monospace'); ctx.fillStyle = '#d9b46a'; ctx.textAlign = 'left';
      ctx.fillText(`${String(i + 1).padStart(2, '0')} ▸ ${t.title.toUpperCase()}`.slice(0, 46), fx + 16, y + fh - 18);
    });
    grainOver(ctx, W, H);
    return cv;
  }

  // --- отдельные кадры ---
  function frameCard(img, i) {
    const W = 1080, H = 1350, cv = canvas(W, H), ctx = cv.getContext('2d'), t = walk.tasks[i], neb = NEB[walk.nebula], col = starCol(walk, i) || neb.hex;
    background(ctx, W, H);
    cover(ctx, img, 60, 60, 960, 1010);
    ctx.lineWidth = 3; ctx.strokeStyle = holo(ctx, 60, 60, 1020, 1070, col); ctx.strokeRect(58.5, 58.5, 963, 1013);
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.font = font(400, 58, SERIF); ctx.fillStyle = col; ctx.fillText(ROMAN[i], 60, 1160);
    const rw = Math.max(90, ctx.measureText(ROMAN[i]).width + 34);
    ctx.font = font(500, 36); ctx.fillStyle = '#f0ede5';
    wrap(ctx, t.title, 960 - rw).slice(0, 2).forEach((l, k) => ctx.fillText(l, 60 + rw, 1148 + k * 46));
    ctx.font = font(400, 26); ctx.fillStyle = '#b8c5d6';
    ctx.fillText(walk.caption ? t.title === fmtDate(walk.created) ? '' : walk.caption : fmtDate(walk.created), 60, 1290);
    ctx.textAlign = 'right'; ctx.font = font(400, 34, SERIF); ctx.fillStyle = holo(ctx, 760, 0, 1020, 0, neb.hex); ctx.fillText('Constella', 1020, 1292);
    grainOver(ctx, W, H);
    return cv;
  }

  // --- новые шаблоны: спокойные светлые и пара необычных ---
  const PAPER = '#f3efe7', INK = '#1d1c21', MUTED = '#8a857c';
  // мини-настройки карточек: тёмный фон, подписи, цвета палитры
  const opts = Object.assign({ dark: false, caps: true, pal: false }, (() => { try { return JSON.parse(ls.get('cardOpts') || '{}'); } catch { return {}; } })());
  const OPT_LABELS = [['dark', tr('Тёмный фон')], ['caps', tr('Подписи')], ['pal', tr('Цвета палитры')]];
  const OPT_FOR = {
    'carousel-minimal': ['dark', 'caps', 'pal'], 'story-grid': ['dark', 'pal'], 'frames-polaroid': ['dark', 'caps', 'pal'],
    'story-chart': ['caps'],
  };
  function renderOpts(key) {
    const list = OPT_FOR[key] || [], box = $('#cardOpts');
    box.hidden = !list.length;
    box.innerHTML = OPT_LABELS.filter(([id]) => list.includes(id)).map(([id, name]) => `<button class="${opts[id] ? 'on' : ''}" data-opt="${id}" aria-pressed="${!!opts[id]}"><i></i>${esc(name)}</button>`).join('');
  }
  $('#cardOpts').addEventListener('click', (e) => {
    const b = e.target.closest('[data-opt]'); if (!b) return;
    opts[b.dataset.opt] = !opts[b.dataset.opt]; ls.set('cardOpts', JSON.stringify(opts)); renderResult();
  });
  // цвета светлых шаблонов с учётом настроек
  function theme() {
    const P = palHex(walk);
    const t = opts.pal
      ? (opts.dark ? { bg: P[0], ink: P[4], muted: rgbaHex(P[3], .75), table: P[0] } : { bg: P[4], ink: P[0], muted: rgbaHex(P[1], .85), table: P[3] })
      : (opts.dark ? { bg: '#131317', ink: '#efe9df', muted: '#8d8993', table: '#17171c' } : { bg: PAPER, ink: INK, muted: MUTED, table: '#e8e2d6' });
    t.accent = (i) => (opts.pal ? (opts.dark ? P[1 + (i % 4)] : P[i % 4]) : starCol(walk, i) || t.muted);
    return t;
  }
  function paperBg(ctx, W, H, col = PAPER) {
    ctx.fillStyle = col; ctx.fillRect(0, 0, W, H);
    ctx.save(); ctx.globalAlpha = .05; ctx.fillStyle = ctx.createPattern(grainTile(), 'repeat'); ctx.fillRect(0, 0, W, H); ctx.restore();
  }
  function txt(ctx, s, x, y, f, col, align = 'left') { ctx.font = f; ctx.fillStyle = col; ctx.textAlign = align; ctx.textBaseline = 'alphabetic'; ctx.fillText(s, x, y); }
  function photoAt(ctx, img, x, y, w, h, r = 0) {
    ctx.save(); ctx.beginPath(); r && ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h); ctx.clip(); cover(ctx, img, x, y, w, h); ctx.restore();
  }
  function shadowRect(ctx, x, y, w, h, fill, blur = 30, oy = 12, a = .22) {
    ctx.save(); ctx.shadowColor = `rgba(40,30,20,${a})`; ctx.shadowBlur = blur; ctx.shadowOffsetY = oy; ctx.fillStyle = fill; ctx.fillRect(x, y, w, h); ctx.restore();
  }
  // созвездие тонкими линиями — для светлых шаблонов
  function inkSky(ctx, x, y, w, h, line, dot) {
    const pts = layoutStars(walk, w, h).map(([a, b]) => [x + a, y + b]);
    ctx.save(); ctx.lineWidth = 1.6; ctx.strokeStyle = line; ctx.lineCap = 'round';
    if (!shapeOf(walk)) ctx.setLineDash([2, 8]);
    ctx.stroke(new Path2D(figure(walk, pts))); ctx.restore();
    pts.forEach(([px, py], i) => { ctx.fillStyle = starCol(walk, i) || dot; ctx.beginPath(); ctx.arc(px, py, 7, 0, 7); ctx.fill(); });
    return pts;
  }

  // Карусель «Минимал»: светлая бумага, много воздуха
  function minCover(n) {
    const W = 1080, H = 1350, cv = canvas(W, H), ctx = cv.getContext('2d'), th = theme();
    paperBg(ctx, W, H, th.bg);
    txt(ctx, 'CONSTELLA', 90, 130, font(500, 22, '"JetBrains Mono", monospace'), th.muted);
    const pts = inkSky(ctx, 140, 230, 800, 620, rgbaHex(opts.dark || opts.pal ? '#ffffff' : INK, .3), th.ink);
    if (opts.pal) pts.forEach(([x, y], i) => { ctx.fillStyle = th.accent(i); ctx.beginPath(); ctx.arc(x, y, 9, 0, 7); ctx.fill(); });
    ctx.font = font(400, 104, SERIF); const lines = wrap(ctx, seriesName(walk), 900).slice(0, 2);
    lines.forEach((l, k) => txt(ctx, l, 90, 1060 + k * 104 - (lines.length - 1) * 104, font(400, 104, SERIF), th.ink));
    txt(ctx, infoLine(n), 90, 1130, font(400, 30), th.muted);
    ctx.fillStyle = th.ink; ctx.fillRect(90, 1200, 60, 2);
    txt(ctx, tr('листай →'), W - 90, 1260, font(500, 26), th.muted, 'right');
    return cv;
  }
  function minPhoto(img, i, k, n) {
    const W = 1080, H = 1350, cv = canvas(W, H), ctx = cv.getContext('2d'), t = walk.tasks[i], th = theme();
    paperBg(ctx, W, H, th.bg);
    photoAt(ctx, img, 90, 90, 900, opts.caps ? 1020 : 1080);
    if (opts.caps) {
      txt(ctx, ROMAN[i], 90, 1196, font(400, 46, SERIF), th.accent(i));
      ctx.font = font(500, 34); const tl = wrap(ctx, t.title, 640)[0];
      txt(ctx, tl + (tl === t.title ? '' : '…'), 190, 1192, font(500, 34), th.ink);
      txt(ctx, `${k + 1} / ${n}`, W - 90, 1192, font(400, 24, '"JetBrains Mono", monospace'), th.muted, 'right');
    }
    ctx.fillStyle = th.accent(i); ctx.fillRect(90, opts.caps ? 1230 : 1200, 900, 6);
    return cv;
  }
  function minEnd(imgs, shots) {
    const W = 1080, H = 1350, cv = canvas(W, H), ctx = cv.getContext('2d'), n = shots.length, th = theme();
    paperBg(ctx, W, H, th.bg);
    const cols = n <= 4 ? 2 : 3, rows = Math.ceil(n / cols), g = 14, aw = 900, cw = (aw - g * (cols - 1)) / cols, ch = Math.min(cw * 1.2, (900 - g * (rows - 1)) / rows);
    shots.forEach((i, k) => photoAt(ctx, imgs[i], 90 + (k % cols) * (cw + g), 120 + Math.floor(k / cols) * (ch + g), cw, ch));
    const y = 120 + rows * (ch + g) + 50;
    (opts.pal ? palHex(walk) : shots.map((i) => th.accent(i))).forEach((c, k) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(110 + k * 52, y, 16, 0, 7); ctx.fill(); });
    txt(ctx, seriesName(walk), 90, H - 110, font(400, 54, SERIF), th.ink);
    txt(ctx, infoLine(n), 90, H - 66, font(400, 26), th.muted);
    return cv;
  }

  // Сторис «Сетка»: ровная сетка, ничего лишнего; есть тёмный вариант
  function storyGrid(imgs) {
    const W = 1080, H = 1920, cv = canvas(W, H), ctx = cv.getContext('2d'), shots = shotsOf(imgs), n = shots.length || 1, th = theme();
    paperBg(ctx, W, H, opts.dark || opts.pal ? th.bg : '#fbfaf7');
    txt(ctx, seriesName(walk), 80, 190, font(400, 76, SERIF), th.ink);
    txt(ctx, infoLine(shots.length), 80, 246, font(400, 28), th.muted);
    const cols = n <= 6 ? 2 : 3, rows = Math.ceil(n / cols), g = 16, top = 320, bottom = 1800;
    const cw = (W - 160 - g * (cols - 1)) / cols, ch = (bottom - top - g * (rows - 1)) / rows;
    shots.forEach((i, k) => {
      const inRow = Math.min(cols, n - Math.floor(k / cols) * cols), off = (cols - inRow) * (cw + g) / 2;
      photoAt(ctx, imgs[i], 80 + off + (k % cols) * (cw + g), top + Math.floor(k / cols) * (ch + g), cw, ch);
    });
    if (opts.pal) palHex(walk).forEach((c, k) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(96 + k * 44, 1856, 13, 0, 7); ctx.fill(); });
    txt(ctx, 'constella', W - 80, 1866, font(400, 30, SERIF), th.muted, 'right');
    return cv;
  }

  // Кадры «Полароид»
  function framePolaroid(img, i) {
    const W = 1080, H = 1350, cv = canvas(W, H), ctx = cv.getContext('2d'), t = walk.tasks[i], th = theme();
    paperBg(ctx, W, H, th.table);
    ctx.save(); ctx.translate(W / 2, H / 2); ctx.rotate((i % 2 ? 1.6 : -1.8) * Math.PI / 180);
    const pw = 880, ph = opts.caps ? 1060 : 1000, card = opts.pal ? palHex(walk)[4] : '#fdfcf8';
    shadowRect(ctx, -pw / 2, -ph / 2, pw, ph, card, 40, 18, opts.dark ? .5 : .28);
    photoAt(ctx, img, -pw / 2 + 44, -ph / 2 + 44, pw - 88, pw - 88);
    if (opts.caps) {
      ctx.font = font(400, 48, SERIF); const tl = wrap(ctx, t.title, pw - 120)[0];
      txt(ctx, tl, 0, ph / 2 - 112, font(400, 48, SERIF), opts.pal ? palHex(walk)[0] : '#2a2733', 'center');
      txt(ctx, `${ROMAN[i]} · ${seriesName(walk)}`, 0, ph / 2 - 56, font(400, 26), MUTED, 'center');
    }
    ctx.restore();
    return cv;
  }

  // Сторис «Карта неба»: старинная звёздная карта, кадры на звёздах и их настоящие имена
  function storyChart(imgs) {
    const W = 1080, H = 1920, cv = canvas(W, H), ctx = cv.getContext('2d'), sh = shapeOf(walk), n = walk.tasks.length;
    const BG = '#0d1a33', PAR = '#e9dcc0';
    ctx.fillStyle = BG; ctx.fillRect(0, 0, W, H);
    const g0 = ctx.createRadialGradient(W / 2, 980, 100, W / 2, 980, 900); g0.addColorStop(0, '#1a2c52'); g0.addColorStop(1, BG);
    ctx.fillStyle = g0; ctx.fillRect(0, 0, W, H);
    const cx = W / 2, cy = 1000, R = 470;
    ctx.save(); ctx.strokeStyle = PAR;
    ctx.globalAlpha = .55; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.stroke();
    ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(cx, cy, R + 16, 0, 7); ctx.stroke();
    ctx.globalAlpha = .14; [R * .33, R * .66].forEach((r) => { ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.stroke(); });
    for (let a = 0; a < 12; a++) { const t = a * Math.PI / 6; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(t) * R, cy + Math.sin(t) * R); ctx.stroke(); }
    ctx.globalAlpha = .5;
    for (let d = 0; d < 360; d += 5) { const t = d * Math.PI / 180, l = d % 30 ? 8 : 16; ctx.beginPath(); ctx.moveTo(cx + Math.cos(t) * R, cy + Math.sin(t) * R); ctx.lineTo(cx + Math.cos(t) * (R + l), cy + Math.sin(t) * (R + l)); ctx.stroke(); }
    ctx.globalAlpha = .6; ctx.font = font(400, 18, '"JetBrains Mono", monospace'); ctx.fillStyle = PAR; ctx.textAlign = 'center';
    for (let d = 0; d < 360; d += 30) { const t = (d - 90) * Math.PI / 180; ctx.fillText(d + '°', cx + Math.cos(t) * (R + 44), cy + Math.sin(t) * (R + 44) + 6); }
    ctx.restore();
    const r0 = rng(walk.seed + 5);
    for (let i = 0; i < 160; i++) { const a = r0() * 7, d = Math.sqrt(r0()) * R; ctx.globalAlpha = r0() * .6 + .1; ctx.fillStyle = PAR; ctx.beginPath(); ctx.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, r0() * 1.6 + .4, 0, 7); ctx.fill(); }
    ctx.globalAlpha = 1;
    const pr = n > 7 ? 56 : n > 5 ? 64 : 74, box = 740, pts = (sh ? relax(fitShape(sh.pts, box, box, .84, .84), pr * 2 + 64, box, box) : layoutStars(walk, box, box)).map(([a, b]) => [cx - box / 2 + a, cy - box / 2 + b]);
    ctx.save(); ctx.strokeStyle = PAR; ctx.globalAlpha = .7; ctx.lineWidth = 2; ctx.stroke(new Path2D(figure(walk, pts))); ctx.restore();
    pts.forEach(([x, y], i) => {
      const t = walk.tasks[i];
      if (imgs[i]) { photoAt(ctx, imgs[i], x - pr, y - pr, pr * 2, pr * 2, pr); }
      else { ctx.fillStyle = BG; ctx.beginPath(); ctx.arc(x, y, pr, 0, 7); ctx.fill(); }
      ctx.strokeStyle = PAR; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, pr, 0, 7); ctx.stroke();
      ctx.lineWidth = 1; ctx.globalAlpha = .5; ctx.beginPath(); ctx.arc(x, y, pr + 9, 0, 7); ctx.stroke(); ctx.globalAlpha = 1;
      const name = (sh && sh.names[i]) || ROMAN[i];
      ctx.font = 'italic ' + font(400, 24, 'Georgia, serif'); ctx.fillStyle = PAR; ctx.textAlign = 'center';
      ctx.shadowColor = BG; ctx.shadowBlur = 8; ctx.fillText(name, x, y + pr + 36); ctx.shadowBlur = 0;
    });
    txt(ctx, tr('КАРТА ПРОГУЛКИ'), W / 2, 170, font(500, 24, '"JetBrains Mono", monospace'), 'rgba(233,220,192,.7)', 'center');
    txt(ctx, seriesName(walk), W / 2, 280, font(400, 96, SERIF), PAR, 'center');
    txt(ctx, infoLine(shotsOf(imgs).length), W / 2, 338, font(400, 28), 'rgba(233,220,192,.7)', 'center');
    // легенда: звезда — задание
    ctx.font = font(400, 24); const items = opts.caps ? walk.tasks.map((t, i) => `${ROMAN[i]}  ${t.title}`).slice(0, 8) : [];
    const half = Math.ceil(items.length / 2);
    items.forEach((s, k) => { const col = k < half ? 0 : 1, row = k % half; txt(ctx, wrap(ctx, s, 420)[0], 90 + col * 470, 1600 + row * 40, font(400, 24), 'rgba(233,220,192,.8)'); });
    return cv;
  }

  // --- палитры созвездий ---
  const PALS = window.PALETTES || {};
  function palList(neb) { return PALS[neb] && PALS[neb].length ? PALS[neb] : PALS.core || []; }
  function defaultPal(neb, con) {
    const L = palList(neb); let h = 0;
    String(con || 'x').split('').forEach((c) => { h = (h * 31 + c.charCodeAt(0)) >>> 0; });
    return L.length ? L[h % L.length].id : null;
  }
  function palOf(w) {
    const L = palList(w.nebula || dealNeb);
    return L.find((p) => p.id === w.pal) || L.find((p) => p.id === defaultPal(w.nebula || dealNeb, w.con)) || L[0];
  }
  const palHex = (w) => palOf(w).colors.map((c) => c[1]);
  const rgbOf = (hex) => { const n = parseInt(hex.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
  const isLight = (hex) => hexToHsl(hex)[2] > .62;
  function sparkle(ctx, x, y, size, col) {
    ctx.save(); ctx.translate(x - size / 2, y - size / 2); ctx.scale(size / 24, size / 24); ctx.fillStyle = col; ctx.fill(new Path2D(SYM.sparkle)); ctx.restore();
  }
  // мягкий фон из размытого кадра или из цветов палитры
  function blurBg(ctx, W, H, img, P) {
    ctx.fillStyle = P[0]; ctx.fillRect(0, 0, W, H);
    ctx.save(); ctx.filter = 'blur(60px)';
    if (img) cover(ctx, img, -80, -80, W + 160, H + 160);
    else [[.2, .25, P[1]], [.8, .45, P[2]], [.35, .8, P[3]]].forEach(([fx, fy, c]) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(W * fx, H * fy, W * .45, 0, 7); ctx.fill(); });
    ctx.restore();
  }



  // --- экран: превью, вкладки, сохранение ---
  const toJpeg = (cv) => new Promise((r) => cv.toBlob(r, 'image/jpeg', .92));
  async function toFiles(cvs, base, type = 'jpg') {
    const out = [];
    for (let k = 0; k < cvs.length; k++) {
      const b = type === 'png' ? await new Promise((r) => cvs[k].toBlob(r, 'image/png')) : await toJpeg(cvs[k]);
      out.push(new File([b], `${base}${cvs.length > 1 ? '-' + String(k + 1).padStart(2, '0') : ''}.${type}`, { type: b.type }));
    }
    return out;
  }
  function stopAnim() { cancelAnimationFrame(animRaf); animRaf = 0; }
  function startAnim(imgs) {
    const cv = $('#storyCv'); cv.width = 1080; cv.height = 1920;
    const ctx = cv.getContext('2d');
    storyImgs = imgs; storyL = storyLayout(); animT0 = performance.now();
    const loop = (now) => {
      if ($('#result').hidden || fmt !== 'story' || subOf.story !== 'video') { animRaf = 0; return; }
      let s = (now - animT0) / 1000;
      if (s > storyDur() + .6 && !recording) { animT0 = now; s = 0; }
      drawStory(ctx, storyImgs, s, storyL);
      animRaf = requestAnimationFrame(loop);
    };
    stopAnim(); animRaf = requestAnimationFrame(loop);
  }
  function recordStory() {
    if (!canRecord) return toast(tr('Запись видео здесь не поддерживается'));
    if (recording) return;
    const cv = $('#storyCv'), chunks = [];
    let rec;
    try {
      const type = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find((t) => MediaRecorder.isTypeSupported(t));
      rec = new MediaRecorder(cv.captureStream(30), type ? { mimeType: type, videoBitsPerSecond: 8e6 } : undefined);
    } catch { return toast(tr('Запись видео здесь не поддерживается')); }
    recording = true; animT0 = performance.now();
    const btn = $('#saveBtn'); btn.disabled = true; btn.textContent = tr('Записываю…');
    rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    rec.onstop = () => {
      recording = false; btn.disabled = false; btn.textContent = tr('Записать видео');
      const type = (rec.mimeType || 'video/webm').split(';')[0];
      saveBlob(new Blob(chunks, { type }), `${baseName()}-story.${type.includes('mp4') ? 'mp4' : 'webm'}`, tr('Видео сохранено'));
    };
    rec.start(250);
    setTimeout(() => rec.state !== 'inactive' && rec.stop(), (storyDur() + .3) * 1000);
  }
  const baseName = () => `constella-${walk.id === 'atlas' ? 'atlas' : stamp(walk.created)}`;
  function showPreview(files, video) {
    previewUrls.forEach((u) => URL.revokeObjectURL(u)); previewUrls = [];
    const img = $('#posterImg'), slides = $('#slides'), cv = $('#storyCv');
    cv.hidden = !video; img.hidden = video || files.length !== 1; slides.hidden = video || files.length < 2;
    $('#posterBox').hidden = !video && files.length !== 1;
    $('#posterBox').classList.toggle('tall', video || fmt === 'story');
    if (video) return;
    const urls = files.map((f) => { const u = URL.createObjectURL(f); previewUrls.push(u); return u; });
    if (files.length === 1) img.src = urls[0];
    else { slides.innerHTML = urls.map((u, k) => `<img src="${u}" alt="${tr('Слайд {n}', { n: k + 1 })}" draggable="false">`).join(''); slides.scrollLeft = 0; }
    $('#slideNav').hidden = files.length < 2;
    slideCount();
  }
  // листание слайдов: палец, колесо мыши, перетаскивание мышью и стрелки
  const slideStep = () => { const im = $('#slides img'); return im ? im.getBoundingClientRect().width + 12 : 300; };
  function slideCount() {
    const s = $('#slides'), n = s.children.length;
    if (!n) return;
    const k = Math.min(n, Math.round(s.scrollLeft / slideStep()) + 1);
    $('#slideCount').textContent = `${k} / ${n}`;
  }
  $('#slides').addEventListener('scroll', slideCount, { passive: true });
  // ряды вкладок листаются колесом и перетаскиванием мышью; клик после перетаскивания не срабатывает
  function hScroll(el) {
    el.addEventListener('wheel', (e) => {
      if (el.scrollWidth <= el.clientWidth || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      e.preventDefault(); el.scrollLeft += e.deltaY;
    }, { passive: false });
    let d = null;
    el.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse' && el.scrollWidth > el.clientWidth) d = { x: e.clientX, l: el.scrollLeft, moved: false }; });
    el.addEventListener('pointermove', (e) => {
      if (!d) return; const dx = e.clientX - d.x;
      if (Math.abs(dx) > 5 && !d.moved) { d.moved = true; el.setPointerCapture(e.pointerId); el.classList.add('dragging'); }
      if (d.moved) el.scrollLeft = d.l - dx;
    });
    const end = () => { if (d && d.moved) { el.addEventListener('click', (e) => { e.stopPropagation(); e.preventDefault(); }, { capture: true, once: true }); } d = null; el.classList.remove('dragging'); };
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  }
  ['#formats', '#layouts', '#cardOpts', '#nebs', '#decks'].forEach((q) => $(q) && hScroll($(q)));
  $('#slides').addEventListener('wheel', (e) => {
    if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
    e.preventDefault(); $('#slides').scrollBy({ left: e.deltaY * 1.4 });
  }, { passive: false });
  {
    let drag = null;
    const s = $('#slides');
    s.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') return; drag = { x: e.clientX, l: s.scrollLeft }; s.classList.add('dragging'); s.setPointerCapture(e.pointerId); });
    s.addEventListener('pointermove', (e) => { if (drag) s.scrollLeft = drag.l - (e.clientX - drag.x); });
    const end = () => { if (!drag) return; drag = null; s.classList.remove('dragging'); const st = slideStep(); s.scrollTo({ left: Math.round(s.scrollLeft / st) * st, behavior: 'smooth' }); };
    s.addEventListener('pointerup', end); s.addEventListener('pointercancel', end);
  }
  $('#slideNav').addEventListener('click', (e) => { const b = e.target.closest('[data-d]'); if (b) $('#slides').scrollBy({ left: +b.dataset.d * slideStep(), behavior: 'smooth' }); });

  // просто скачать снимки как есть: без рамок, без меню «Поделиться»
  async function downloadRaw(list, base) {
    if (!list.length) return toast(tr('Пока нет пойманных кадров'));
    const files = list.map(({ photo, i }) => new File([photo], `${base}-${String(i + 1).padStart(2, '0')}.${/png/.test(photo.type) ? 'png' : 'jpg'}`, { type: photo.type || 'image/jpeg' }));
    if (downloads) { try { for (const f of files) await downloads.save({ filename: f.name, data: f }); toast(files.length > 1 ? tr('Фото скачаны') : tr('Фото скачано')); } catch { toast(tr('Скачивание отменено')); } return; }
    for (const f of files) { download(f, f.name); await new Promise((r) => setTimeout(r, 350)); }
    toast(files.length > 1 ? tr('Скачано фото: {n}', { n: files.length }) : tr('Фото скачано'));
  }
  $('#rawBtn').onclick = () => downloadRaw(walk.tasks.map((t, i) => ({ photo: t.photo, i })).filter((x) => x.photo), baseName());
  sheetActions.dlPhoto = () => {
    const w = mem.get($('#sheet').dataset.id), i = +$('#sheet').dataset.i;
    if (w && w.tasks[i].photo) downloadRaw([{ photo: w.tasks[i].photo, i }], `constella-${stamp(w.created)}`);
  };
  async function saveFiles(files, ok) {
    if (!files.length) return toast(tr('Пока нет пойманных кадров'));
    if (files.length === 1) return saveBlob(files[0], files[0].name, ok);
    if (downloads) { try { for (const f of files) await downloads.save({ filename: f.name, data: f }); toast(ok); } catch { toast(tr('Сохранение отменено')); } return; }
    if (navigator.canShare && navigator.canShare({ files }) && matchMedia('(pointer: coarse)').matches) {
      try { await navigator.share({ files, title: 'Constella' }); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
    for (const f of files) { download(f, f.name); await new Promise((r) => setTimeout(r, 350)); }
    toast(ok);
  }

  // Android: кнопка «Назад» закрывает лист, потом возвращает на карту, потом сворачивает приложение
  if (window.NATIVE && window.Capacitor.Plugins.App) {
    window.Capacitor.Plugins.App.addListener('backButton', () => {
      if (!$('#sheet').hidden) return closeSheet();
      if (!$('#result').hidden) return backToMap();
      if ($('#home').hidden) return show('home');
      window.Capacitor.Plugins.App.minimizeApp ? window.Capacitor.Plugins.App.minimizeApp() : window.Capacitor.Plugins.App.exitApp();
    });
  }
  // звук на карте включается от первого касания (так требуют браузеры)
  document.addEventListener('pointerdown', () => { if (!$('#home').hidden) Sound.map(true); }, { once: true });

  // ---------- Украшения: парящие символы и зерно ----------
  document.querySelectorAll('[data-floaters]').forEach((fl) => {
    [['sparkle', 8, 18, 26, 0, 6], ['star', 84, 10, 15, 2, 7.5], ['cloud', 62, 34, 26, 1.6, 7.5], ['moon', 90, 48, 20, 3, 6],
     ['sparkle', 4, 58, 13, 1, 5], ['star', 76, 72, 22, .4, 5], ['cloud', 10, 86, 20, 2.4, 6], ['sparkle', 58, 92, 17, 1.2, 6]].forEach(([n, x, y, s, d, t]) => {
      fl.insertAdjacentHTML('beforeend', svgSym(n, s));
      const el = fl.lastElementChild;
      Object.assign(el.style, { left: x + '%', top: y + '%' });
      el.style.setProperty('--t', t + 's'); el.style.setProperty('--d', `-${d}s`);
    });
  });
  let grainCache = null;
  function grainTile() {
    if (grainCache) return grainCache;
    const c = canvas(256, 256), x = c.getContext('2d'), img = x.createImageData(256, 256), r = rng(7);
    for (let i = 0; i < img.data.length; i += 4) { img.data[i] = img.data[i + 1] = img.data[i + 2] = r() * 255; img.data[i + 3] = 255; }
    x.putImageData(img, 0, 0);
    return (grainCache = c);
  }
  document.documentElement.style.setProperty('--grain', `url(${grainTile().toDataURL()})`);

  // ---------- Офлайн и установка на телефон ----------
  if ('serviceWorker' in navigator && window.top === window && location.protocol === 'https:' && !window.NATIVE) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }

  show('home');
  function hashCode() { if (/^#deal-/.test(location.hash)) { openCode(location.hash); try { history.replaceState(null, '', location.pathname + location.search); } catch {} } }
  hashCode();
  addEventListener('hashchange', hashCode);
}
