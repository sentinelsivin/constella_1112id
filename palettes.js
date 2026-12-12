/* Palettes: each nebula has its own family of harmonious palettes.
   Every walk (constellation) gets one of them; colours go from darkest to lightest.
   To add a palette: put { id, name, colors: [[name, hex] ×5] } into the nebula's list.
   Keep the five colours in one family: a deep base, two mids, a soft tint and a cream. */
window.PALETTES = {
  core: [
    { id: 'bluehour', name: 'Blue Hour', colors: [['midnight blue', '#27344A'], ['twilight blue', '#626B91'], ['dusty lavender', '#A99BB8'], ['faded rose', '#D6A6A5'], ['moon cream', '#F0E6D8']] },
    { id: 'moonmilk', name: 'Moon Milk', colors: [['night ink', '#1F2430'], ['slate', '#4A5568'], ['fog blue', '#9AA5B8'], ['oat', '#D9D4C7'], ['milk', '#F6F1E7']] },
    { id: 'stardust', name: 'Stardust', colors: [['deep space', '#2B2140'], ['nebula violet', '#5B4B8A'], ['lilac glow', '#B79CD9'], ['peach dust', '#F2C6B4'], ['star cream', '#FBF3E4']] },
  ],
  color: [
    { id: 'winedusk', name: 'Wine Dusk', colors: [['midnight violet', '#160029'], ['wine plum', '#773344'], ['lobster pink', '#D44D5C'], ['almond silk', '#E3B5A4'], ['linen', '#F5E9E2']] },
    { id: 'rosesorbet', name: 'Rose Sorbet', colors: [['cherry', '#7A2E3B'], ['coral rose', '#E2566E'], ['flamingo', '#F98787'], ['blush', '#FCE7E3'], ['lemon milk', '#FCF8D2']] },
    { id: 'peachfizz', name: 'Peach Fizz', colors: [['terracotta', '#B5543F'], ['tangerine', '#F08A5D'], ['apricot', '#F9C784'], ['peach cream', '#FCE9D0'], ['shell', '#FFF8EE']] },
  ],
  light: [
    { id: 'goldenhour', name: 'Golden Hour', colors: [['espresso', '#3A2A1A'], ['terracotta', '#C1664F'], ['caramel', '#D4A373'], ['honey', '#F2C46B'], ['ivory', '#EFE1CE']] },
    { id: 'dreamlit', name: 'Dreamlit Horizon', colors: [['dusk blue', '#3E668F'], ['dreamy blue', '#81A9EE'], ['silky lilac', '#AAB4E7'], ['butter honey', '#FFDB83'], ['vanilla milk', '#FFF2D0']] },
    { id: 'candle', name: 'Candlelight', colors: [['cocoa', '#4A3426'], ['amber', '#B9783F'], ['wheat', '#E2B97A'], ['cream glow', '#F6DFA8'], ['wax', '#FBF4E6']] },
  ],
  form: [
    { id: 'icebutter', name: 'Ice & Butter', colors: [['deep navy', '#2F4860'], ['soft cobalt', '#7DA7D9'], ['ice blue', '#DCEEFF'], ['butter yellow', '#FFF4C2'], ['clean white', '#FFFFFF']] },
    { id: 'bluematcha', name: 'Blue Matcha', colors: [['deep ocean', '#31465A'], ['airy blue', '#89B9E6'], ['matcha green', '#C7DFA3'], ['frozen aqua', '#D9F0FF'], ['vanilla milk', '#FFFDF7']] },
    { id: 'dustyblue', name: 'Dusty Blue', colors: [['ink blue', '#2B3A55'], ['deep blue', '#4A6FA5'], ['dusty blue', '#B8C5D6'], ['oatmeal', '#E8E4D9'], ['paper', '#F7F5F0']] },
  ],
  city: [
    { id: 'neondusk', name: 'Neon Dusk', colors: [['night violet', '#1B1530'], ['electric indigo', '#4B3B8F'], ['lavender', '#A78BFA'], ['pink haze', '#F4A6B8'], ['streetlight', '#F3EFE7']] },
    { id: 'concrete', name: 'Concrete', colors: [['asphalt', '#2A2A2E'], ['graphite', '#5E5E66'], ['pigeon grey', '#A3A1A8'], ['plaster', '#D9D6D0'], ['chalk', '#F2EFEA']] },
    { id: 'lavnight', name: 'Lavender Night', colors: [['indigo night', '#232046'], ['periwinkle', '#5D5A9E'], ['wisteria', '#9E9BD6'], ['lilac mist', '#D8C7E8'], ['moon white', '#F6F0FA']] },
  ],
  nature: [
    { id: 'morningmint', name: 'Morning Mint', colors: [['sage', '#5E7D63'], ['mint leaf', '#A8C3A0'], ['misty mint', '#D9E4E0'], ['pale lime', '#EEF1DE'], ['butter', '#F1F0C8']] },
    { id: 'softgreen', name: 'Soft Green', colors: [['moss', '#4F6B3A'], ['soft green', '#718D53'], ['pale green', '#CCDFD3'], ['sand', '#E9D9B0'], ['cream', '#F4EDE4']] },
    { id: 'honeydew', name: 'Honeydew', colors: [['forest', '#3E7D52'], ['emerald', '#75C97F'], ['willow green', '#AAD480'], ['vanilla custard', '#EEE59F'], ['honeydew', '#F0F7EA']] },
  ],
};

/* Palette of a walk and the colour of its stars.
   Colour hunts (rainbow, one colour, colour of the day) keep the real photo colour: there it is the point.
   Every other constellation shines in its palette, so constellations of one nebula match each other. */
(() => {
  const P = window.PALETTES;
  const COLOR_DECKS = ['mono', 'rainbow', 'day'];
  const list = (neb) => (P[neb] && P[neb].length ? P[neb] : P.core);
  function defaultId(neb, con) {
    let h = 0;
    String(con || 'x').split('').forEach((c) => { h = (h * 31 + c.charCodeAt(0)) >>> 0; });
    const L = list(neb); return L[h % L.length].id;
  }
  function of(w) {
    const L = list(w.nebula || 'core');
    return L.find((p) => p.id === w.pal) || L.find((p) => p.id === defaultId(w.nebula || 'core', w.con)) || L[0];
  }
  // same hue as the palette, but saturated and bright enough to glow on the dark sky
  function glow(hex) {
    const n = parseInt(hex.slice(1), 16), r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    let h = 0, s = 0, l = (mx + mn) / 2;
    if (d) { s = d / (1 - Math.abs(2 * l - 1)); h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h = (h * 60 + 360) % 360; }
    s = s < .08 ? s : Math.max(s, .62); l = Math.min(.7, Math.max(.6, l));
    const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2;
    const [R, G, B] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
    return '#' + [R, G, B].map((v) => Math.round((v + m) * 255).toString(16).padStart(2, '0')).join('');
  }
  // star i of walk w: palette colour (skipping the darkest one), or the photo colour in colour hunts
  function star(w, i) {
    const t = w.tasks[i];
    let photo = false; try { photo = localStorage.getItem('starColors') === 'photo'; } catch {}
    if (!t || photo || COLOR_DECKS.includes(w.deck) || w.id === 'atlas' || w.kind === 'comet') return t && t.color;
    const c = of(w).colors;
    return glow(c[1 + (i % (c.length - 1))][1]);
  }
  const on = () => { try { return localStorage.getItem('starColors') !== 'photo'; } catch { return true; } };
  Object.defineProperties(P, { on: { get: on }, list: { value: list }, defaultId: { value: defaultId }, of: { value: of }, star: { value: star } });
})();
