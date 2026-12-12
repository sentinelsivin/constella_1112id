/* Данные Фотоохоты: символы, задания, туманности, колоды и цветовые расчёты. */
window.FD = (() => {
  const L = window.I18N ? window.I18N.tr : (x) => x;
  // ---------- Символы (контуры из Lunajour) ----------
  function starPath() {
    let d = '';
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? 4.8 : 12, a = -Math.PI / 2 + i * Math.PI / 5;
      d += (i ? 'L' : 'M') + (12 + r * Math.cos(a)).toFixed(2) + ' ' + (12.6 + r * Math.sin(a)).toFixed(2);
    }
    return d + 'Z';
  }
  const SYM = {
    star: starPath(),
    sparkle: 'M12 0C12.8 7.6 16.4 11.2 24 12C16.4 12.8 12.8 16.4 12 24C11.2 16.4 7.6 12.8 0 12C7.6 11.2 11.2 7.6 12 0Z',
    cloud: 'M1 15a5 5 0 1 1 10 0a5 5 0 1 1-10 0ZM6 10a6 6 0 1 1 12 0a6 6 0 1 1-12 0ZM14 15a4.5 5 0 1 1 9 0a4.5 5 0 1 1-9 0ZM6 13h13v7H6Z',
    moon: 'M10.998 2.050A10 10 0 1 0 21.346 15.556A8 9 0 0 1 10.998 2.050Z',
    heart: 'M12 22C3 15 1 11 1 7.5C1 4 3.6 2 6.6 2C8.8 2 10.8 3.2 12 5.4C13.2 3.2 15.2 2 17.4 2C20.4 2 23 4 23 7.5C23 11 21 15 12 22Z',
  };
  const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];

  const CATS = {
    form: { name: 'Форма', sym: 'sparkle' },
    color: { name: 'Цвет', sym: 'heart' },
    light: { name: 'Свет', sym: 'moon' },
    texture: { name: 'Фактура', sym: 'cloud' },
    story: { name: 'История', sym: 'star' },
  };
  Object.values(CATS).forEach((c) => { c.name = L(c.name); });

  // ---------- Задания (обычные колоды) ----------
  const TASKS = [
    ['f1', 'form', 'Случайная симметрия', 'Не архитектура, а то, что совпало само: лужа, тень, две одинаковые машины.', 'nature'],
    ['f2', 'form', 'Круг, которого никто не замечает', 'Люк, крышка, пятно, колесо, выглядывающее из-за угла.', 'city'],
    ['f3', 'form', 'Три одинаковых', 'Три вещи рядом или вразброс, но явно родственники.', 'nature'],
    ['f4', 'form', 'Линия, которая ведёт взгляд', 'Бордюр, провод, трещина. Пусть уводит в глубину кадра.', 'city'],
    ['f5', 'form', 'Лицо там, где его нет', 'Розетка, фасад, кора. Что-то на тебя смотрит.', 'city'],
    ['f6', 'form', 'Идеальный квадрат', 'Плитка, окно, табличка. Снимай строго в лоб.', 'city'],
    ['f7', 'form', 'Треугольник', 'Крыша, тень от столба, сложенный зонт.', 'city'],
    ['f8', 'form', 'Спираль', 'Лестница, улитка, завиток ограды, шланг.', 'nature'],
    ['f9', 'form', 'Рамка в рамке', 'Окно, арка, ветки. Сними сквозь них что-то ещё.', 'city'],
    ['f10', 'form', 'Ритм', 'Столбы, ступени, окна. Повтор, который почти музыка.', 'city'],
    ['f11', 'form', 'Смелая диагональ', 'Наклони мир: перила, тень, провод из угла в угол.', ''],
    ['c1', 'color', 'Пятно красного', 'Одна маленькая красная деталь в большом сером кадре.', 'city'],
    ['c2', 'color', 'Два цвета спорят', 'Сочетание, от которого режет глаз. И всё-таки красиво.', 'city'],
    ['c3', 'color', 'Всё одного цвета', 'Кадр, где почти всё одного оттенка.', 'nature'],
    ['c4', 'color', 'Небо на земле', 'Найди внизу то, что совпадает по цвету с сегодняшним небом.', 'nature'],
    ['l1', 'light', 'Тень интереснее предмета', 'Снимай тень, а не то, что её отбрасывает.', 'city'],
    ['l2', 'light', 'Отражение', 'Лужа, витрина, ложка, чьи-то очки.', 'city'],
    ['l3', 'light', 'Свет сквозь что-то', 'Листья, занавеска, пальцы, пакет.', 'nature'],
    ['l4', 'light', 'Самое светлое место', 'Найди, куда прямо сейчас падает больше всего света.', 'nature'],
    ['l5', 'light', 'Силуэт', 'Встань против света. Пусть останется только контур.', ''],
    ['l6', 'light', 'Солнечный зайчик', 'Пятно света, отражённое от стекла или воды.', 'city'],
    ['l7', 'light', 'Длинные тени', 'Утро или вечер: тени длиннее своих хозяев.', ''],
    ['l8', 'light', 'Свет из окна', 'Тёплое окно снаружи или полоса света внутри.', 'city'],
    ['l9', 'light', 'Блик', 'Металл, капля, экран. Одна сверкающая точка.', ''],
    ['l10', 'light', 'Первый фонарь', 'Сумерки и первый зажёгшийся свет.', 'city'],
    ['t1', 'texture', 'Шершавое вплотную', 'Подойди так близко, чтобы стало непонятно, что это.', 'nature'],
    ['t2', 'texture', 'Узор, который повторяется', 'Кирпич, плитка, жалюзи, рябь на воде.', 'city'],
    ['t3', 'texture', 'Трещина', 'Асфальт, краска, лёд. Трещина как рисунок.', 'city'],
    ['t4', 'texture', 'Мягкое среди твёрдого', 'Мох на бетоне, шарф на перилах, кот на капоте.', 'nature'],
    ['s1', 'story', 'Забытая вещь', 'Перчатка на заборе, игрушка на лавке. Придумай ей историю.', 'city'],
    ['s2', 'story', 'Маленькое внутри большого', 'Человек у огромной стены, росток в асфальте.', 'nature'],
    ['s3', 'story', 'Кто-то здесь только что был', 'Следы, недопитый стакан, ещё качающиеся качели.', 'city'],
    ['s4', 'story', 'Вид снизу', 'Присядь или ляг. Мир с высоты кошки.', 'nature'],
    ['s5', 'story', 'То, что скоро исчезнет', 'Снег, пена, закат, объявление на столбе.', 'nature'],
    ['s6', 'story', 'Знак не по назначению', 'Надпись, которая вне контекста звучит смешно.', 'city'],
  ].map(([id, cat, title, hint, tags]) => ({ id, cat, title: L(title), hint: L(hint), tags: tags ? tags.split(' ') : [] }));
  const T = Object.fromEntries(TASKS.map((t) => [t.id, t]));

  // ---------- Цвета ----------
  const COLORS = [
    { id: 'red', name: 'Красный', hex: '#e0453a' },
    { id: 'orange', name: 'Оранжевый', hex: '#f08a2c' },
    { id: 'yellow', name: 'Жёлтый', hex: '#f2cf3a' },
    { id: 'green', name: 'Зелёный', hex: '#4fb36a' },
    { id: 'cyan', name: 'Голубой', hex: '#4fb8e0' },
    { id: 'blue', name: 'Синий', hex: '#3460d6' },
    { id: 'violet', name: 'Фиолетовый', hex: '#8a5ad6' },
    { id: 'pink', name: 'Розовый', hex: '#ec7ab0' },
  ].map((c) => ({ ...c, name: L(c.name) }));
  const MONO = [
    ['Самый тёмный оттенок', 'Найди его версию почти в тени, глубокую и густую.'],
    ['Самый светлый оттенок', 'Выцветший, пыльный, почти белый, но ещё узнаваемый.'],
    ['На сером фоне', 'Только этот цвет, всё вокруг бесцветное.'],
    ['Его никто не красил', 'Природный: лист, небо, фрукт, ржавчина.'],
    ['Крошечное пятно', 'Совсем маленькая деталь, но глаз цепляется сразу.'],
    ['Во весь кадр', 'Подойди так близко, чтобы кроме цвета ничего не осталось.'],
    ['Рядом с противоположным', 'Найди, где он соседствует со своим антиподом.'],
    ['В движении', 'Машина, одежда прохожего, флаг на ветру.'],
  ].map(([a, b]) => [L(a), L(b)]);
  const RAINBOW = [
    ['Что-то красное', 'Светофор, ягода, почтовый ящик.'],
    ['Что-то оранжевое', 'Конус, апельсин, жилет дорожника.'],
    ['Что-то жёлтое', 'Такси, лист, разметка.'],
    ['Что-то зелёное', 'Мох, вывеска аптеки, бутылочное стекло.'],
    ['Что-то голубое', 'Небо в луже, дверь, бирюза.'],
    ['Что-то синее', 'Табличка, джинсы, вечернее окно.'],
    ['Что-то фиолетовое', 'Цветок, граффити, сумерки.'],
  ].map(([a, b]) => [L(a), L(b)]);
  const DAY = [
    ['Цвет, который зацепил', 'Сними что угодно, если тебе нравится его цвет. Из этого кадра родится палитра дня.', null],
    ['В тон', 'Тот же оттенок, но в совсем другом предмете.', 'same'],
    ['Противоположный', 'Цвет с другой стороны круга. Пусть спорит с первым.', 'opposite'],
    ['Светлее и нежнее', 'Та же краска, но будто разбавленная молоком.', 'lighter'],
    ['Темнее и глубже', 'Та же краска, но в тени или ночью.', 'darker'],
  ].map(([a, b, r]) => [L(a), L(b), r]);

  // ---------- Туманности и колоды ----------
  const NEBULAE = [
    { id: 'core', name: 'Ядро', long: 'Ядро галактики', sub: 'Всего понемногу', hex: '#f0ede5', decks: ['mix'] },
    { id: 'color', name: 'Цвет', long: 'Туманность Цвета', sub: 'Охота за оттенками', hex: '#ec6a8e', decks: ['mono', 'rainbow', 'day'] },
    { id: 'light', name: 'Свет', long: 'Туманность Света', sub: 'Тени, блики, отражения', hex: '#f2c46b', decks: ['light'] },
    { id: 'form', name: 'Форма', long: 'Туманность Формы', sub: 'Линии, круги, симметрия', hex: '#6c9fe0', decks: ['form'] },
    { id: 'city', name: 'Город', long: 'Туманность Города', sub: 'Улицы и их секреты', hex: '#a78bfa', decks: ['city'] },
    { id: 'nature', name: 'Природа', long: 'Туманность Природы', sub: 'Парки, небо, вода', hex: '#5cc8a8', decks: ['nature'] },
  ].map((n) => ({ ...n, name: L(n.name), long: L(n.long), sub: L(n.sub) }));
  const NEB = Object.fromEntries(NEBULAE.map((n) => [n.id, n]));
  const DECKS = {
    mix: { name: 'Всего понемногу', n: 5 },
    city: { name: 'Город', n: 5 },
    nature: { name: 'Природа', n: 5 },
    light: { name: 'Свет', n: 5 },
    form: { name: 'Форма', n: 5 },
    mono: { name: 'Один цвет', n: 5, note: 'Пять оттенков одного цвета' },
    rainbow: { name: 'Радуга', n: 7, fixed: true, shape: 'arc', note: 'Семь звёзд, по одной на цвет' },
    day: { name: 'Цвет дня', n: 5, fixed: true, note: 'Первый кадр задаёт палитру остальным' },
  };
  Object.values(DECKS).forEach((d) => { d.name = L(d.name); if (d.note) d.note = L(d.note); });

  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const fromT = (t) => ({ key: t.id, cat: t.cat, title: t.title, hint: t.hint });
  const CAT_ORDER = Object.keys(CATS);

  // пул для перетасовки одной карты
  function pool(deck, slot) {
    if (deck === 'mix') return TASKS.filter((t) => t.cat === CAT_ORDER[slot]).map(fromT);
    if (deck === 'city' || deck === 'nature') return TASKS.filter((t) => t.tags.includes(deck)).map(fromT);
    if (deck === 'light') return TASKS.filter((t) => t.cat === 'light' || t.id === 'c2' || t.id === 'c4').map(fromT);
    if (deck === 'form') return TASKS.filter((t) => t.cat === 'form' || t.cat === 'texture').map(fromT);
    if (deck === 'mono') return MONO.map(([title, hint], i) => ({ key: 'm' + i, cat: 'color', title, hint }));
    return [];
  }
  // ---------- Настоящие созвездия ----------
  const SKY = window.SKY || { LIST: [], BY: {} };
  const COLOR_DECKS = ['mono', 'rainbow', 'day'];
  // какие созвездия подходят колоде: у фиксированных раскладов число звёзд строгое
  const consFor = (deck) => SKY.LIST.filter((c) => (DECKS[deck].fixed ? c.n === DECKS[deck].n : deck === 'mono' ? c.n <= MONO.length : true));
  const mythTask = (c) => ({ key: 'y' + c.id, cat: 'story', title: c.myth[0], hint: c.myth[1], myth: true });

  // раздать карты; extra — выбранный цвет для «Одного цвета»; con — созвездие, его звёзды = число кадров
  function deal(deck, conId) {
    const extra = deck === 'mono' ? pick(COLORS).id : null;
    const fits = consFor(deck), con = (conId && fits.find((c) => c.id === conId)) || pick(fits) || null;
    const n = con ? con.n : DECKS[deck].n;
    let tasks;
    if (deck === 'mix') { tasks = []; for (let i = 0; i < n; i++) tasks.push(pick(pool(deck, i % CAT_ORDER.length).filter((t) => !tasks.some((x) => x.key === t.key)))); }
    else if (deck === 'rainbow') tasks = RAINBOW.map(([title, hint], i) => ({ key: 'r' + i, cat: 'color', title, hint, target: COLORS[i].hex }));
    else if (deck === 'day') tasks = DAY.map(([title, hint, rel], i) => ({ key: 'd' + i, cat: 'color', title, hint, rel }));
    else if (deck === 'mono') tasks = pool(deck).slice(0, n);
    else tasks = shuffle(pool(deck)).slice(0, n);
    if (deck === 'mono') { const c = COLORS.find((x) => x.id === extra); tasks.forEach((t) => { t.target = c.hex; }); }
    // одна звезда — задание из мифа созвездия (кроме цветных охот)
    if (con && !COLOR_DECKS.includes(deck)) tasks[con.mythAt] = mythTask(con);
    return { tasks, extra, con: con ? con.id : null };
  }
  // форма созвездия прогулки: точки в долях [-0.5..0.5] и линии; null для старых прогулок
  function shapeOf(w) {
    const c = w && w.con && SKY.BY[w.con];
    return c && c.n === w.tasks.length ? c : null;
  }

  // ---------- Цвет ----------
  function hexToHsl(hex) {
    const n = parseInt(hex.slice(1), 16), r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
    let h = 0, s = 0;
    if (d) {
      s = d / (1 - Math.abs(2 * l - 1));
      h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
      h = (h * 60 + 360) % 360;
    }
    return [h, s, l];
  }
  function hslToHex(h, s, l) {
    s = Math.max(0, Math.min(1, s)); l = Math.max(0, Math.min(1, l));
    const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2;
    const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
    return '#' + [r, g, b].map((v) => Math.round((v + m) * 255).toString(16).padStart(2, '0')).join('');
  }
  // цель для «Цвета дня» от первого кадра
  function relTarget(base, rel) {
    const [h, s, l] = hexToHsl(base);
    if (rel === 'same') return hslToHex(h, Math.max(s, .45), Math.min(Math.max(l, .35), .6));
    if (rel === 'opposite') return hslToHex((h + 180) % 360, Math.max(s, .5), Math.min(Math.max(l, .4), .6));
    if (rel === 'lighter') return hslToHex(h, s * .7, Math.min(.86, l + .28));
    if (rel === 'darker') return hslToHex(h, Math.max(s, .4), Math.max(.14, l - .26));
    return base;
  }
  // главный цвет снимка: средний оттенок с упором на насыщенные пиксели
  function dominant(src) {
    const c = document.createElement('canvas'); c.width = c.height = 32;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(src, 0, 0, 32, 32);
    const d = x.getImageData(0, 0, 32, 32).data;
    let hx = 0, hy = 0, sw = 0, ss = 0, sl = 0, wl = 0;
    for (let i = 0; i < d.length; i += 4) {
      const hex = '#' + [d[i], d[i + 1], d[i + 2]].map((v) => v.toString(16).padStart(2, '0')).join('');
      const [h, s, l] = hexToHsl(hex);
      const w = s * (1 - Math.abs(2 * l - 1)) ** 1.5 + 0.002;
      hx += Math.cos(h * Math.PI / 180) * w; hy += Math.sin(h * Math.PI / 180) * w;
      ss += s * w; sw += w; sl += l; wl++;
    }
    const h = (Math.atan2(hy, hx) * 180 / Math.PI + 360) % 360;
    const s = ss / sw, l = sl / wl;
    return hslToHex(h, Math.min(1, s * 1.15), Math.min(.68, Math.max(.38, l)));
  }


  // ---------- Кометы: редкие бонусные задания ----------
  const COMETS = [
    ['Буква в неожиданном месте', 'Ветки, трещины или тени сложились в букву. Какую найдёшь?'],
    ['Что-то, похожее на животное', 'Облако-кит, пень-медведь, пакет-медуза.'],
    ['Самая старая вещь вокруг', 'Камень, дверь, табличка. Что видело больше всех?'],
    ['Кто-то смотрит в окно', 'Человек, кот, манекен. Или ты сама в отражении.'],
    ['Идеально ровный ряд', 'Только не трогай руками: найди, а не построй.'],
    ['Неожиданный цветок', 'В асфальте, на шапке, на граффити.'],
    ['Звук, который можно снять', 'Колокол, птица, музыкант. Как показать звук?'],
    ['Половина чего-то', 'Надкусанное, полуоткрытое, наполовину в тени.'],
    ['Самое маленькое живое', 'Муравей, росток, мох. Подойди ближе.'],
    ['Секретная дверь', 'Дверь, которая явно ведёт не туда, куда кажется.'],
    ['Погода в одном кадре', 'Покажи сегодняшнюю погоду, не снимая неба.'],
    ['Два одинаковых человека', 'Одинаковые шапки, позы, собаки. Совпадения бывают.'],
    ['Свет в форме фигуры', 'Солнечное пятно, похожее на сердце, круг или ромб.'],
    ['Что-то потерянное', 'Ключ, варежка, записка. Не забирай, просто сними.'],
    ['Синее, которого не ждёшь', 'Синяя еда, синее дерево, синяя кошка на граффити.'],
    ['Место, где хочется остаться', 'Лавка, окно, лестница. Сними, почему.'],
  ].map(([title, hint], i) => ({ key: 'k' + i, cat: 'story', title: L(title), hint: L(hint) }));

  // ---------- Время суток прогулки ----------
  const TIMES = {
    dawn: { name: 'рассвет', hex: '#f4a6b8' },
    day: { name: 'день', hex: '#fff2cf' },
    evening: { name: 'вечер', hex: '#f2b45a' },
    night: { name: 'ночь', hex: '#6b8cff' },
  };
  Object.values(TIMES).forEach((t) => { t.name = L(t.name); });
  function timeOf(w) {
    const hs = w.tasks.filter((t) => t.photo).map((t) => new Date(t.shot || t.at || w.created).getHours() + new Date(t.shot || t.at || w.created).getMinutes() / 60);
    if (!hs.length) return null;
    let x = 0, y = 0;
    hs.forEach((h) => { x += Math.cos(h / 24 * Math.PI * 2); y += Math.sin(h / 24 * Math.PI * 2); });
    const h = ((Math.atan2(y, x) / (Math.PI * 2)) * 24 + 24) % 24;
    const id = h >= 5 && h < 8.5 ? 'dawn' : h >= 8.5 && h < 17 ? 'day' : h >= 17 && h < 21 ? 'evening' : 'night';
    return { id, ...TIMES[id] };
  }

  // ---------- Созвездие по настоящему маршруту ----------
  // точки в долях [-0.5..0.5]; null, если координат меньше трёх или прогулка на одном месте
  function route(w) {
    const g = w.tasks.map((t) => t.geo || null);
    const known = g.map((p, i) => (p ? i : -1)).filter((i) => i >= 0);
    if (known.length < 3) return null;
    const lat0 = known.reduce((a, i) => a + g[i][0], 0) / known.length * Math.PI / 180;
    const xy = g.map((p) => (p ? [p[1] * Math.cos(lat0) * 111320, -p[0] * 110540] : null));
    const xs = known.map((i) => xy[i][0]), ys = known.map((i) => xy[i][1]);
    const w0 = Math.max(...xs) - Math.min(...xs), h0 = Math.max(...ys) - Math.min(...ys), size = Math.max(w0, h0);
    if (size < 25) return null;
    const cx = (Math.max(...xs) + Math.min(...xs)) / 2, cy = (Math.max(...ys) + Math.min(...ys)) / 2;
    const pts = xy.map((p) => (p ? [(p[0] - cx) / size, (p[1] - cy) / size] : null));
    // точки без координат — между соседями
    pts.forEach((p, i) => {
      if (p) return;
      let a = i - 1; while (a >= 0 && !pts[a]) a--;
      let b = i + 1; while (b < pts.length && !g[b]) b++;
      const A = a >= 0 ? pts[a] : null, B = b < pts.length ? pts[b] : null;
      pts[i] = A && B ? [(A[0] + B[0]) / 2 + .06, (A[1] + B[1]) / 2 - .06] : [(A || B)[0] + .1, (A || B)[1] + .08];
    });
    return pts;
  }
  const metres = (w) => {
    const g = w.tasks.map((t) => t.geo).filter(Boolean);
    let m = 0;
    for (let i = 1; i < g.length; i++) {
      const [a, b] = [g[i - 1], g[i]], k = Math.PI / 180;
      const d = Math.sin((b[0] - a[0]) * k / 2) ** 2 + Math.cos(a[0] * k) * Math.cos(b[0] * k) * Math.sin((b[1] - a[1]) * k / 2) ** 2;
      m += 12742000 * Math.asin(Math.sqrt(d));
    }
    return m;
  };

  // ---------- Код расклада для друга ----------
  function encode(deck, hand) {
    const keys = DECKS[deck].fixed ? [] : hand.tasks.map((t) => t.key);
    return ['deal', deck, hand.extra || 'x', ...(hand.con ? ['s' + hand.con] : []), ...keys].join('-');
  }
  function decode(code) {
    const parts = String(code).trim().replace(/^#/, '').split('-');
    if (parts[0] !== 'deal' || !DECKS[parts[1]]) return null;
    const deck = parts[1], extra = parts[2] !== 'x' ? parts[2] : null;
    let rest = parts.slice(3), con = null;
    if (rest[0] && /^s[a-z]{3}$/.test(rest[0]) && SKY.BY[rest[0].slice(1)]) { con = rest[0].slice(1); rest = rest.slice(1); }
    if (DECKS[deck].fixed) return { deck, hand: deal(deck, con) };
    const lookup = (k) => (T[k] ? fromT(T[k]) : /^m\d$/.test(k) && MONO[+k.slice(1)] ? { key: k, cat: 'color', title: MONO[+k.slice(1)][0], hint: MONO[+k.slice(1)][1] }
      : /^y[a-z]{3}$/.test(k) && SKY.BY[k.slice(1)] ? mythTask(SKY.BY[k.slice(1)]) : null);
    const tasks = rest.map(lookup);
    if (!tasks.length || tasks.some((t) => !t)) return null;
    const col = extra && COLORS.find((c) => c.id === extra);
    if (deck === 'mono') { if (!col) return null; tasks.forEach((t) => { t.target = col.hex; }); }
    if (con && SKY.BY[con].n !== tasks.length) con = null;
    return { deck, hand: { tasks, extra: col ? col.id : null, con } };
  }
  const nebOfDeck = (deck) => (NEBULAE.find((n) => n.decks.includes(deck)) || NEBULAE[0]).id;

  // ---------- Перенос старых прогулок ----------
  const MOOD_TO = { mix: ['core', 'mix'], city: ['city', 'city'], nature: ['nature', 'nature'], glow: ['light', 'light'] };
  function normalize(w) {
    if (!w.nebula) { const [n, d] = MOOD_TO[w.mood] || MOOD_TO.mix; w.nebula = n; w.deck = d; }
    w.tasks.forEach((t) => {
      if (!t.title && t.id && T[t.id]) Object.assign(t, fromT(T[t.id]));
      // сохранённый текст показываем на текущем языке (tr работает в обе стороны)
      if (t.title) t.title = L(t.title);
      if (t.hint) t.hint = L(t.hint);
    });
    return w;
  }

  return { SKY, consFor, shapeOf, SYM, ROMAN, CATS, TASKS, COLORS, NEBULAE, NEB, DECKS, COMETS, TIMES, pool, deal, pick, relTarget, dominant, hexToHsl, hslToHex, normalize, timeOf, route, metres, encode, decode, nebOfDeck };
})();
