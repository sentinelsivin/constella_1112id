/* Карта-галактика: галактика → туманность → созвездие → звезда.
   Плюс кометы, планеты за постоянство, дымка времени суток и режим «галактика за год». */
window.Galaxy = (() => {
  const { NEBULAE, ROMAN, SYM, CATS, shapeOf, route, timeOf, hexToHsl, hslToHex } = window.FD;
  const { tr } = window.I18N;
  const TAU = Math.PI * 2;
  const NEB_R = 560;          // радиус, на котором лежат туманности
  const STAR_R = 4;           // радиус звезды в мире
  const CON_W = 64;           // ширина созвездия в мире
  const COMET_R = 660;        // орбита летящей кометы
  const PER_PLANET = 5;       // прогулок на одну планету

  function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
  const gauss = (r) => (r() + r() + r() - 1.5) / 1.5;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const ease = (t) => (t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
  const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`; };
  const GREY = '#7c8494';
  const photoColors = (w) => w.tasks.map((t, i) => t.photo && (window.PALETTES.star(w, i) || t.color)).filter(Boolean);
  function avgColor(list, fallback) {
    if (!list.length) return fallback;
    let x = 0, y = 0, s = 0, l = 0;
    list.forEach((c) => { const [h, ss, ll] = hexToHsl(c); x += Math.cos(h * Math.PI / 180); y += Math.sin(h * Math.PI / 180); s += ss; l += ll; });
    return hslToHex((Math.atan2(y, x) * 180 / Math.PI + 360) % 360, s / list.length, l / list.length);
  }

  // форма созвездия в долях: зигзаг или дуга
  function shape(seed, n, kind) {
    const r = rng(seed), pts = [];
    if (kind === 'arc') {
      for (let i = 0; i < n; i++) { const a = Math.PI * (1.08 + .84 * i / (n - 1)); pts.push([Math.cos(a) * .5, Math.sin(a) * .5 + .22]); }
      return pts;
    }
    for (let i = 0; i < n; i++) pts.push([-.5 + i / (n - 1) + (r() - .5) * .08, (i % 2 ? .12 : -.18) + (r() - .5) * .22]);
    return pts;
  }

  function create(cv, { onTap, onView, onFly }) {
    const ctx = cv.getContext('2d');
    let W = 0, H = 0, dpr = 1;
    const cam = { x: 0, y: 0, z: 1 };
    let fly = null, walks = [], comets = [], model = { nebs: [], cons: [], stars: [], planets: [], comets: [] }, dust = [], bg = [], highlight = null;
    let liveComet = null, timeline = null;   // timeline: { t, caption }
    const thumbs = new Map();

    const base = () => Math.min(W, H) / 2;
    const zGal = () => base() / 740;
    const zNeb = () => base() / 230;
    const zCon = () => base() / 46;
    const level = (z = cam.z) => (z < Math.sqrt(zGal() * zNeb()) ? 'galaxy' : z < Math.sqrt(zNeb() * zCon()) ? 'nebula' : 'constellation');
    const visible = (created) => !timeline || created <= timeline.t;

    // ---------- модель ----------
    function build() {
      const nebs = NEBULAE.map((n, i) => {
        const a = -Math.PI / 2 + (i - 1) * TAU / 5;
        return { ...n, x: i ? Math.cos(a) * NEB_R : 0, y: i ? Math.sin(a) * NEB_R : 0, a, walks: [], r: 210, firstAt: Infinity };
      });
      const byId = Object.fromEntries(nebs.map((n) => [n.id, n]));
      const cons = [], stars = [], planets = [];
      walks.slice().sort((a, b) => a.created - b.created).forEach((w) => {
        const n = byId[w.nebula] || byId.core;
        const k = n.walks.length;
        n.walks.push(w);
        n.firstAt = Math.min(n.firstAt, w.created);
        const ga = k * 2.39996 + n.a, rr = (n.id === 'core' ? 120 : 62) * Math.sqrt(k + .7);
        const cx = n.x + Math.cos(ga) * rr, cy = n.y + Math.sin(ga) * rr;
        const sh = shapeOf(w), rt = sh ? null : route(w);
        let pts;
        if (sh) pts = sh.pts.map(([x, y]) => [cx + x * CON_W * 1.2, cy + y * CON_W * 1.2]);
        else if (rt) pts = rt.map(([x, y]) => [cx + x * CON_W * 1.1, cy + y * CON_W * 1.1]);
        else {
          const r = rng(w.seed), rot = (r() - .5) * .7;
          pts = shape(w.seed, w.tasks.length, w.deck === 'rainbow' ? 'arc' : 'zig').map(([x, y]) => {
            const px = x * CON_W, py = y * CON_W;
            return [cx + px * Math.cos(rot) - py * Math.sin(rot), cy + px * Math.sin(rot) + py * Math.cos(rot)];
          });
        }
        const con = { walk: w, neb: n, x: cx, y: cy, pts, lines: sh ? sh.lines : null, route: !!rt || !!sh, time: timeOf(w) };
        cons.push(con);
        n.r = Math.max(n.r, rr + CON_W * .8);
        pts.forEach(([x, y], i) => stars.push({ x, y, con, i, task: w.tasks[i] }));
        // планета за каждые PER_PLANET прогулок в туманности
        if ((k + 1) % PER_PLANET === 0) {
          const group = n.walks.slice(-PER_PLANET), idx = (k + 1) / PER_PLANET - 1, r = rng(w.seed + 11);
          planets.push({
            neb: n, idx, created: w.created, color: avgColor(group.flatMap(photoColors), n.hex),
            orbit: 0, size: 7 + Math.min(idx, 4) * 1.6, phase: r() * TAU, speed: .02 + r() * .02, tilt: .45 + r() * .2,
            ring: idx % 3 === 2,
          });
        }
      });
      // орбиты планет — за краем облака созвездий
      planets.forEach((p) => { p.orbit = p.neb.r + 20 + p.idx * 34; p.neb.rOut = Math.max(p.neb.rOut || 0, p.orbit + 20); });
      const cm = comets.slice().sort((a, b) => a.created - b.created).map((w) => {
        const r = rng(w.seed), a = r() * TAU, rr = 690 + r() * 70;
        return { walk: w, x: Math.cos(a) * rr, y: Math.sin(a) * rr, dir: a + Math.PI * (.8 + r() * .4), color: (w.tasks[0] && w.tasks[0].color) || '#cfe3ff' };
      });
      model = { nebs, cons, stars, byId, planets, comets: cm };
      buildDust();
    }
    function buildDust() {
      const r = rng(42);
      dust = [];
      model.nebs.forEach((n) => {
        if (n.id === 'core') {
          for (let i = 0; i < 900; i++) { const rr = Math.abs(gauss(r)) * 170, a = r() * TAU; dust.push([Math.cos(a) * rr, Math.sin(a) * rr, '#f6e7c8', '#f6e7c8', .15 + r() * .5, r() < .1 ? 2 : 1, n]); }
          return;
        }
        for (let i = 0; i < 650; i++) {
          const t = r() ** .8, rr = 120 + t * 900, th = n.a + (rr - NEB_R) / NEB_R * 1.05, spread = (18 + rr * .09) * gauss(r);
          const x = Math.cos(th) * rr + Math.cos(th + Math.PI / 2) * spread, y = Math.sin(th) * rr + Math.sin(th + Math.PI / 2) * spread;
          const pale = r() < .3;
          dust.push([x, y, pale ? '#d9dfeb' : n.hex, pale ? '#d9dfeb' : GREY, r(), r() < .08 ? 2 : 1, n]);
        }
      });
      const b = rng(9);
      bg = Array.from({ length: 220 }, () => [b(), b(), b() * 1.2 + .3, b() * .5 + .15, b()]);
    }
    const litNeb = (n) => n.id === 'core' || n.firstAt <= (timeline ? timeline.t : Infinity);
    const nebCount = (n) => (timeline ? n.walks.filter((w) => w.created <= timeline.t).length : n.walks.length);

    // ---------- миниатюры фото ----------
    function thumb(photo) {
      if (!photo) return null;
      if (thumbs.has(photo)) return thumbs.get(photo);
      thumbs.set(photo, null);
      createImageBitmap(photo).then((bmp) => {
        const s = 160, c = document.createElement('canvas'); c.width = c.height = s;
        const k = Math.max(s / bmp.width, s / bmp.height), sw = s / k, sh = s / k;
        c.getContext('2d').drawImage(bmp, (bmp.width - sw) / 2, (bmp.height - sh) / 2, sw, sh, 0, 0, s, s);
        thumbs.set(photo, c);
      }).catch(() => {});
      return null;
    }

    // ---------- летящая комета ----------
    function cometPos(now) {
      if (!liveComet) return null;
      const t = (now - liveComet.since) / 1000, a = liveComet.phase + t * .035;
      return { x: Math.cos(a) * COMET_R, y: Math.sin(a) * COMET_R * .9, dir: a + Math.PI / 2 };
    }

    // ---------- рисование ----------
    const sx = (x) => (x - cam.x) * cam.z + W / 2;
    const sy = (y) => (y - cam.y) * cam.z + H / 2;
    const off = (x, y, r) => x + r < 0 || x - r > W || y + r < 0 || y - r > H;
    let lastNow = 0;
    function frame(now) {
      lastNow = now;
      if (fly) step(now);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#050508'; ctx.fillRect(0, 0, W, H);
      const z = cam.z, t = now / 1000;

      bg.forEach(([u, v, s, a, ph]) => {
        const x = ((u * W - cam.x * z * .015) % W + W) % W, y = ((v * H - cam.y * z * .015) % H + H) % H;
        ctx.globalAlpha = a * (.7 + .3 * Math.sin(t * 1.3 + ph * 20));
        ctx.fillStyle = '#c9d3e6'; ctx.fillRect(x, y, s, s);
      });
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'lighter';

      // облака туманностей
      model.nebs.forEach((n) => {
        const lit = litNeb(n) && (n.id === 'core' || nebCount(n) > 0), col = n.id === 'core' ? '#ffe9c4' : lit ? n.hex : GREY;
        const r0 = rng(n.id.length * 97 + 5);
        for (let k = 0; k < 6; k++) {
          const ox = (r0() - .5) * 180, oy = (r0() - .5) * 180, rad = (110 + r0() * 120) * (n.id === 'core' ? 1.3 : 1);
          const x = sx(n.x + ox), y = sy(n.y + oy), R = rad * z;
          if (off(x, y, R)) continue;
          const g = ctx.createRadialGradient(x, y, 0, x, y, R);
          const a = (lit ? .16 : .06) * (1 + .12 * Math.sin(t * .6 + k)) * clamp(zNeb() * 1.3 / z, .22, 1);
          g.addColorStop(0, rgba(col, a)); g.addColorStop(1, rgba(col, 0));
          ctx.fillStyle = g; ctx.fillRect(x - R, y - R, R * 2, R * 2);
        }
      });

      // пыль рукавов
      const ps = clamp(z * 1.6, .8, 2.2);
      for (let i = 0; i < dust.length; i++) {
        const d = dust[i], x = sx(d[0]), y = sy(d[1]);
        if (x < -2 || x > W + 2 || y < -2 || y > H + 2) continue;
        const lit = litNeb(d[6]) && (d[6].id === 'core' || nebCount(d[6]) > 0);
        ctx.globalAlpha = lit ? .2 + d[4] * .5 : .1 + d[4] * .28; ctx.fillStyle = lit ? d[2] : d[3];
        const s = ps * d[5]; ctx.fillRect(x, y, s, s);
      }
      ctx.globalAlpha = 1;

      // планеты на орбитах туманностей
      model.planets.forEach((p) => {
        if (!visible(p.created)) return;
        const a = p.phase + t * p.speed, cx = sx(p.neb.x), cy = sy(p.neb.y), R = p.orbit * z;
        ctx.globalCompositeOperation = 'source-over';
        if (z > zGal() * 1.2) { ctx.strokeStyle = rgba(p.color, .22); ctx.lineWidth = 1; ctx.setLineDash([2, 6]); ctx.beginPath(); ctx.ellipse(cx, cy, R, R * p.tilt, 0, 0, TAU); ctx.stroke(); ctx.setLineDash([]); }
        const x = cx + Math.cos(a) * R, y = cy + Math.sin(a) * R * p.tilt, r = clamp(p.size * z * 1.5, 4.5, 60);
        p.sx = x; p.sy = y; p.sr = r;
        if (off(x, y, r * 3)) return;
        ctx.globalCompositeOperation = 'lighter';
        const hg = ctx.createRadialGradient(x, y, r * .6, x, y, r * 3);
        hg.addColorStop(0, rgba(p.color, .35)); hg.addColorStop(1, rgba(p.color, 0));
        ctx.fillStyle = hg; ctx.fillRect(x - r * 3, y - r * 3, r * 6, r * 6);
        ctx.globalCompositeOperation = 'source-over';
        const g = ctx.createRadialGradient(x - r * .4, y - r * .4, r * .05, x, y, r);
        g.addColorStop(0, '#fff'); g.addColorStop(.3, p.color); g.addColorStop(1, rgba(hslToHex(hexToHsl(p.color)[0], hexToHsl(p.color)[1], .18), 1));
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
        if (p.ring) { ctx.strokeStyle = rgba(p.color, .7); ctx.lineWidth = Math.max(1, r * .18); ctx.beginPath(); ctx.ellipse(x, y, r * 1.8, r * .5, -.35, 0, TAU); ctx.stroke(); }
      });

      // пойманные кометы, застывшие на окраине
      model.comets.forEach((c) => { if (visible(c.walk.created)) drawComet(c.x, c.y, c.dir, c.color, .8, z, c.walk); });
      // летящая комета
      const cp = cometPos(now);
      if (cp && !timeline) { drawComet(cp.x, cp.y, cp.dir, '#cfe3ff', 1, z, null, true); liveComet.sx = sx(cp.x); liveComet.sy = sy(cp.y); }

      // созвездия
      const lineA = clamp((z / zGal() - 1.6) / 2.5, 0, 1);
      model.cons.forEach((c) => {
        if (!visible(c.walk.created)) return;
        const x = sx(c.x), y = sy(c.y), R = CON_W * z;
        if (off(x, y, R)) return;
        // дымка времени суток
        if (c.time && lineA > 0) {
          ctx.globalCompositeOperation = 'lighter';
          const g = ctx.createRadialGradient(x, y, 0, x, y, R * .9);
          g.addColorStop(0, rgba(c.time.hex, .13 * lineA)); g.addColorStop(1, rgba(c.time.hex, 0));
          ctx.fillStyle = g; ctx.fillRect(x - R, y - R, R * 2, R * 2);
          if (c.time.id === 'night' && z > zNeb() * .8) {
            ctx.globalCompositeOperation = 'source-over';
            const ms = clamp(z * 5, 8, 22);
            ctx.save(); ctx.translate(x + R * .55, y - R * .5); ctx.scale(ms / 24, ms / 24); ctx.fillStyle = rgba('#cfd9ff', .55 * lineA); ctx.fill(new Path2D(SYM.moon)); ctx.restore();
          }
        }
        if (lineA > 0) {
          ctx.globalCompositeOperation = 'source-over';
          ctx.strokeStyle = rgba(c.route ? '#d9c8ff' : '#b8c5d6', (c.route ? .5 : .35) * lineA); ctx.lineWidth = clamp(z * (c.route ? .5 : .35), .5, 2);
          ctx.setLineDash(z > zNeb() && !c.route ? [2, 5] : []);
          ctx.beginPath();
          if (c.lines) c.lines.forEach(([i, j]) => { ctx.moveTo(sx(c.pts[i][0]), sy(c.pts[i][1])); ctx.lineTo(sx(c.pts[j][0]), sy(c.pts[j][1])); });
          else c.pts.forEach(([px, py], i) => { const a = sx(px), b = sy(py); i ? ctx.lineTo(a, b) : ctx.moveTo(a, b); });
          ctx.stroke(); ctx.setLineDash([]);
        }
      });
      model.stars.forEach((s) => {
        if (!visible(s.con.walk.created)) return;
        const x = sx(s.x), y = sy(s.y), r = STAR_R * z;
        if (off(x, y, r * 4)) return;
        const col = s.task.photo ? window.PALETTES.star(s.con.walk, s.i) || s.task.color || '#b8c5d6' : null;
        const tw = .85 + .15 * Math.sin(t * 2 + s.i * 1.7 + s.con.walk.seed);
        ctx.globalCompositeOperation = 'lighter';
        const gr = Math.max(3, r * 3.2) * tw;
        const g = ctx.createRadialGradient(x, y, 0, x, y, gr);
        g.addColorStop(0, rgba(col || GREY, col ? .75 : .3)); g.addColorStop(1, rgba(col || GREY, 0));
        ctx.fillStyle = g; ctx.fillRect(x - gr, y - gr, gr * 2, gr * 2);
        ctx.globalCompositeOperation = 'source-over';
        const img = r > 9 ? thumb(s.task.photo) : null;
        if (img) {
          ctx.save(); ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.clip(); ctx.drawImage(img, x - r, y - r, r * 2, r * 2); ctx.restore();
          ctx.strokeStyle = col; ctx.lineWidth = clamp(r * .12, 1.2, 3); ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
        } else if (r > 9 && !s.task.photo) {
          ctx.fillStyle = 'rgba(17,17,17,.85)'; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
          ctx.strokeStyle = 'rgba(184,197,214,.3)'; ctx.lineWidth = 1; ctx.stroke();
          ctx.save(); ctx.translate(x - r * .45, y - r * .45); ctx.scale(r * .9 / 24, r * .9 / 24);
          ctx.fillStyle = s.task.target ? rgba(s.task.target, .8) : 'rgba(184,197,214,.45)';
          ctx.fill(new Path2D(SYM[(CATS[s.task.cat] || CATS.story).sym])); ctx.restore();
        } else {
          ctx.fillStyle = col ? '#fff' : 'rgba(200,206,220,.55)';
          ctx.beginPath(); ctx.arc(x, y, clamp(r * .45, .9, 3), 0, TAU); ctx.fill();
        }
      });

      // вспышка у новой прогулки
      if (highlight && now - highlight.t0 < 3200 && now > highlight.t0) {
        const c = model.cons.find((k) => k.walk.id === highlight.id);
        if (c) {
          const p = ((now - highlight.t0) % 1600) / 1600;
          ctx.strokeStyle = rgba('#a78bfa', 1 - p); ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(sx(c.x), sy(c.y), (CON_W * .7 + p * 40) * z, 0, TAU); ctx.stroke();
        }
      }

      labels(z);
      if (timeline) timelineOverlay();
      requestAnimationFrame(frame);
    }

    function drawComet(wx, wy, dir, color, alpha, z, walk, live) {
      const x = sx(wx), y = sy(wy), len = clamp(70 * z, 26, 220) * (live ? 1.3 : 1), r = clamp(4 * z, 2.2, 14) * (live ? 1.2 : 1);
      if (off(x, y, len)) return;
      const tx = x - Math.cos(dir) * len, ty = y - Math.sin(dir) * len;
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createLinearGradient(x, y, tx, ty);
      g.addColorStop(0, rgba(color, .85 * alpha)); g.addColorStop(1, rgba(color, 0));
      ctx.strokeStyle = g; ctx.lineCap = 'round';
      [r * 1.6, r * .7].forEach((lw, k) => { ctx.lineWidth = lw; ctx.globalAlpha = k ? 1 : .35; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(tx, ty); ctx.stroke(); });
      ctx.globalAlpha = 1;
      const h = ctx.createRadialGradient(x, y, 0, x, y, r * 3.5);
      h.addColorStop(0, rgba('#ffffff', alpha)); h.addColorStop(.25, rgba(color, .8 * alpha)); h.addColorStop(1, rgba(color, 0));
      ctx.fillStyle = h; ctx.fillRect(x - r * 3.5, y - r * 3.5, r * 7, r * 7);
      ctx.globalCompositeOperation = 'source-over';
      const img = walk && r > 9 ? thumb(walk.tasks[0].photo) : null;
      if (img) { ctx.save(); ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.clip(); ctx.drawImage(img, x - r, y - r, r * 2, r * 2); ctx.restore(); }
    }

    function text(str, x, y, font, color, align = 'center', alpha = 1) {
      ctx.globalAlpha = alpha; ctx.font = font; ctx.textAlign = align; ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(5,5,8,.55)'; ctx.fillText(str, x + 1, y + 1);
      ctx.fillStyle = color; ctx.fillText(str, x, y); ctx.globalAlpha = 1;
    }
    const plural = (n) => window.I18N.plural(n, 'прогулка', 'прогулки', 'прогулок');
    function labels(z) {
      ctx.globalCompositeOperation = 'source-over';
      const aNeb = clamp(1 - (z / zGal() - 1.3) / 1.2, 0, 1);
      if (aNeb > 0) model.nebs.forEach((n) => {
        const x = sx(n.x), y = sy(n.y) + (n.id === 'core' ? Math.max(46, 150 * z) : 0);
        const cnt = nebCount(n), lit = cnt > 0;
        text(n.name, x, y - 8, '400 22px Sexsmith, Georgia, serif', lit || n.id === 'core' ? '#f0ede5' : '#9aa2b2', 'center', aNeb);
        text(lit ? `${cnt} ${plural(cnt)}` : n.id === 'core' ? n.sub.toLowerCase() : tr('не открыта'), x, y + 14, '400 12px "Golos Text", system-ui, sans-serif', lit ? (n.id === 'core' ? '#b8c5d6' : n.hex) : '#7c8494', 'center', aNeb);
      });
      if (liveComet && liveComet.sx != null && !timeline && z < zNeb() * 1.2) text(tr('комета'), liveComet.sx, liveComet.sy + 22, '500 12px "Golos Text", system-ui, sans-serif', '#cfe3ff', 'center', .9);
      const aStar = clamp((z / zCon() - .6) * 3, 0, 1);
      const f = focus();
      if (aStar > 0 && f.con) f.con.pts.forEach(([px, py], i) => {
        const tk = f.con.walk.tasks[i], r = STAR_R * z;
        text(ROMAN[i], sx(px), sy(py) - r - 10, '400 13px Sexsmith, Georgia, serif', '#6c9fe0', 'center', aStar);
        let tt = tk.title; if (tt.length > 22) tt = tt.slice(0, 21) + '…';
        text(tt, sx(px), sy(py) + r + 12, '500 11px "Golos Text", system-ui, sans-serif', '#e6e9f0', 'center', aStar * (z > zCon() * 1.25 || i % 2 === 0 ? 1 : 0));
      });
    }
    function timelineOverlay() {
      const d = new Date(timeline.t);
      ctx.globalCompositeOperation = 'source-over';
      text('Constella', W / 2, Math.max(48, H * .09), `400 ${Math.round(Math.min(W, H) * .1)}px Sexsmith, Georgia, serif`, '#f0ede5');
      text(d.toLocaleDateString(window.I18N.locale, { day: 'numeric', month: 'long', year: 'numeric' }), W / 2, H - Math.max(130, H * .17), `500 ${Math.round(Math.min(W, H) * .05)}px "Golos Text", system-ui, sans-serif`, '#c9d3e6');
      if (timeline.caption) text(timeline.caption, W / 2, H - Math.max(100, H * .13), `400 ${Math.round(Math.min(W, H) * .035)}px "Golos Text", system-ui, sans-serif`, '#8f98aa');
    }

    // ---------- что в фокусе ----------
    function focus() {
      let neb = null, con = null, bd = Infinity;
      model.nebs.forEach((n) => { const d = Math.hypot(n.x - cam.x, n.y - cam.y); if (d < bd) { bd = d; neb = n; } });
      if (bd > 420) neb = null;
      let cd = Infinity;
      model.cons.forEach((c) => { const d = Math.hypot(c.x - cam.x, c.y - cam.y); if (d < cd) { cd = d; con = c; } });
      if (cd > CON_W * 1.2) con = null;
      return { neb: con ? con.neb : neb, con };
    }
    let lastKey = '';
    function emit() {
      const lv = level(), f = focus();
      const v = { level: lv, neb: lv === 'galaxy' ? null : f.neb, con: lv === 'constellation' ? f.con : null };
      const key = `${v.level}|${v.neb && v.neb.id}|${v.con && v.con.walk.id}`;
      if (key !== lastKey) { lastKey = key; onView && onView(v); }
    }

    // ---------- камера ----------
    function setCam(x, y, z) {
      cam.z = clamp(z, zGal() * .6, zCon() * 5);
      cam.x = clamp(x, -1250, 1250); cam.y = clamp(y, -1250, 1250);
      emit();
    }
    function flyTo(x, y, z, dur = 900) {
      const d = Math.hypot(x - cam.x, y - cam.y) * Math.min(cam.z, z);
      const bump = Math.max(0, Math.log(d / Math.min(W, H) + 1)) * .9;  // отлёт назад на длинных перелётах
      fly = { a: { ...cam }, b: { x, y, z }, t0: performance.now(), dur: dur + bump * 300, bump };
      if (Math.abs(Math.log(z / cam.z)) > .6 || bump > .3) onFly && onFly();
    }
    function step(now) {
      const p = clamp((now - fly.t0) / fly.dur, 0, 1), e = ease(p);
      const lz = Math.log(fly.a.z) + (Math.log(fly.b.z) - Math.log(fly.a.z)) * e - fly.bump * Math.sin(Math.PI * e);
      setCam(fly.a.x + (fly.b.x - fly.a.x) * e, fly.a.y + (fly.b.y - fly.a.y) * e, Math.exp(lz));
      if (p >= 1) fly = null;
    }
    const toGalaxy = () => flyTo(0, 0, zGal());
    const toNeb = (n) => flyTo(n.x, n.y, base() / Math.max(230, (n.rOut || n.r) + 40));
    const toCon = (c) => flyTo(c.x, c.y, zCon());
    function back() { const lv = level(), f = focus(); if (lv === 'constellation' && f.neb) toNeb(f.neb); else toGalaxy(); }

    // ---------- касания ----------
    const ptrs = new Map();
    let moved = false, pinch = null;
    const world = (px, py) => [(px - W / 2) / cam.z + cam.x, (py - H / 2) / cam.z + cam.y];
    function zoomAt(px, py, k) {
      const [wx, wy] = world(px, py), nz = clamp(cam.z * k, zGal() * .6, zCon() * 5);
      setCam(wx - (px - W / 2) / nz, wy - (py - H / 2) / nz, nz);
    }
    cv.addEventListener('pointerdown', (e) => {
      if (timeline) return;
      cv.setPointerCapture(e.pointerId);
      ptrs.set(e.pointerId, { x: e.offsetX, y: e.offsetY, x0: e.offsetX, y0: e.offsetY });
      if (ptrs.size === 1) moved = false;
      fly = null;
    });
    cv.addEventListener('pointermove', (e) => {
      const p = ptrs.get(e.pointerId);
      if (!p) return;
      const dx = e.offsetX - p.x, dy = e.offsetY - p.y;
      p.x = e.offsetX; p.y = e.offsetY;
      if (Math.hypot(p.x - p.x0, p.y - p.y0) > 6) moved = true;
      if (ptrs.size === 1 && moved) setCam(cam.x - dx / cam.z, cam.y - dy / cam.z, cam.z);
      if (ptrs.size === 2) {
        const [a, b] = [...ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
        if (pinch) { zoomAt(mx, my, d / pinch.d); setCam(cam.x - (mx - pinch.mx) / cam.z, cam.y - (my - pinch.my) / cam.z, cam.z); }
        pinch = { d, mx, my };
        moved = true;
      }
    });
    const up = (e) => {
      const p = ptrs.get(e.pointerId);
      ptrs.delete(e.pointerId);
      if (ptrs.size < 2) pinch = null;
      if (p && !moved && ptrs.size === 0) tap(p.x, p.y);
    };
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', (e) => { ptrs.delete(e.pointerId); pinch = null; });
    cv.addEventListener('wheel', (e) => { if (timeline) return; e.preventDefault(); fly = null; zoomAt(e.offsetX, e.offsetY, Math.exp(-e.deltaY * .0015)); }, { passive: false });
    cv.addEventListener('dblclick', (e) => { if (timeline) return; const [wx, wy] = world(e.offsetX, e.offsetY); flyTo(wx, wy, cam.z * 2.2, 500); });

    function tap(px, py) {
      const [wx, wy] = world(px, py), lv = level();
      const nearPx = (list, maxPx) => { let best = null, bd = maxPx; list.forEach((o) => { if (o.sx == null) return; const d = Math.hypot(o.sx - px, o.sy - py); if (d < bd) { bd = d; best = o; } }); return best; };
      const near = (list, maxPx) => { let best = null, bd = maxPx / cam.z; list.forEach((o) => { const d = Math.hypot(o.x - wx, o.y - wy); if (d < bd) { bd = d; best = o; } }); return best; };
      if (liveComet && liveComet.sx != null && Math.hypot(liveComet.sx - px, liveComet.sy - py) < 36) { onTap && onTap({ type: 'comet' }); return; }
      const cm = near(model.comets.filter((c) => visible(c.walk.created)), 30);
      if (cm) { onTap && onTap({ type: 'cometCaught', walk: cm.walk }); return; }
      const pl = nearPx(model.planets, 24);
      if (pl) { onTap && onTap({ type: 'planet', planet: pl }); return; }
      if (lv === 'constellation') {
        const s = near(model.stars, Math.max(26, STAR_R * cam.z * 1.4));
        if (s) { onTap && onTap({ type: 'star', walk: s.con.walk, i: s.i }); return; }
      }
      if (lv !== 'galaxy') { const c = near(model.cons, Math.max(48, CON_W * .6 * cam.z)); if (c) { toCon(c); return; } }
      const n = near(model.nebs, Math.max(70, 190 * cam.z));
      if (n) toNeb(n);
    }

    // ---------- размер ----------
    function resize() {
      const r = cv.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const first = !W;
      W = r.width; H = r.height; dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      if (first) cam.z = zGal();
      emit();
    }
    new ResizeObserver(resize).observe(cv);

    build();
    requestAnimationFrame(frame);

    return {
      setWalks(list) { walks = list.filter((w) => w.kind !== 'comet'); comets = list.filter((w) => w.kind === 'comet'); build(); lastKey = ''; emit(); },
      setComet(c) { liveComet = c ? { ...c, phase: c.phase != null ? c.phase : 0, since: performance.now() - ((Date.now() - c.created) % 180000) } : null; },
      back, toGalaxy,
      level: () => level(),
      focusWalk(id, flash) {
        const c = model.cons.find((k) => k.walk.id === id);
        if (!c) return;
        if (flash) highlight = { id, t0: performance.now() + 600 };
        toCon(c);
      },
      focusNeb(id) { const n = model.byId[id]; if (n) toNeb(n); },
      focusComet() { const p = cometPos(lastNow); if (p) flyTo(p.x, p.y, zNeb() * .9); },
      setTimeline(tl) { const was = timeline; timeline = tl; if (tl && !was) { fly = null; setCam(0, 0, zGal() * 1.02); } },
      canvas: cv,
    };
  }
  return { create };
})();
