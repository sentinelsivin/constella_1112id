/* Languages. Source strings are Russian; window.EN (en-data.js, en-ui.js) maps them to English.
   tr(s, vars): translate s into the current language; {name} placeholders are filled from vars.
   Works both ways, so a walk saved in one language reads correctly in the other. */
window.I18N = (() => {
  let saved = null;
  try { saved = localStorage.getItem('lang'); } catch {}
  const lang = saved === 'ru' || saved === 'en' ? saved : /^(ru|uk|be|kk)\b/i.test(navigator.language || '') ? 'ru' : 'en';
  const EN = window.EN || {};
  const RU = {};
  Object.keys(EN).forEach((k) => { if (!(EN[k] in RU)) RU[EN[k]] = k; });
  function tr(s, vars) {
    if (s == null) return s;
    let r = lang === 'en' ? (EN[s] != null ? EN[s] : s) : (RU[s] != null ? RU[s] : s);
    if (vars) r = r.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));
    return r;
  }
  // число и форма слова: plural(n, 'кадр', 'кадра', 'кадров') → «кадра» или «shots»
  function plural(n, a, b, c) {
    if (lang === 'en') return Math.abs(n) === 1 ? tr(a) : tr(c);
    return n % 10 === 1 && n % 100 !== 11 ? a : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? b : c;
  }
  function setLang(l) { try { localStorage.setItem('lang', l); } catch {} location.reload(); }
  document.documentElement.lang = lang;
  return { lang, tr, plural, setLang, locale: lang === 'en' ? 'en-GB' : 'ru-RU' };
})();
