/* Android (Capacitor): system share sheet, saving files, back button. Does nothing in a browser. */
(() => {
  const C = window.Capacitor;
  if (!C || !C.isNativePlatform || !C.isNativePlatform()) return;
  const { Filesystem, Share } = C.Plugins;
  const b64 = (blob) => new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1]); fr.onerror = rej; fr.readAsDataURL(blob); });
  window.NATIVE = {
    // straight into Documents/Constella on the phone
    async save(blob, name) {
      await Filesystem.writeFile({ path: 'Constella/' + name, data: await b64(blob), directory: 'DOCUMENTS', recursive: true });
    },
  };
  // the Android WebView has no Web Share: route it to the system share sheet
  navigator.canShare = () => true;
  navigator.share = async ({ title, text, url, files } = {}) => {
    let uris;
    if (files && files.length) {
      uris = [];
      for (const f of files) { const r = await Filesystem.writeFile({ path: 'share/' + f.name, data: await b64(f), directory: 'CACHE', recursive: true }); uris.push(r.uri); }
    }
    try { await Share.share({ title, text, url, files: uris, dialogTitle: title }); }
    catch (e) { const err = new Error(String(e && e.message || e)); err.name = /cancel/i.test(err.message) ? 'AbortError' : 'Error'; throw err; }
  };
})();
