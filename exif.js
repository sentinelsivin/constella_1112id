/* Минимальное чтение EXIF из JPEG: координаты и время съёмки. Остальное не нужно. */
window.Exif = (() => {
  async function read(file) {
    try {
      const buf = await file.slice(0, 256 * 1024).arrayBuffer();
      const v = new DataView(buf);
      if (v.getUint16(0) !== 0xffd8) return {};
      let p = 2;
      while (p + 4 < v.byteLength) {
        const marker = v.getUint16(p), len = v.getUint16(p + 2);
        if (marker === 0xffe1 && v.getUint32(p + 4) === 0x45786966) return tiff(v, p + 10);
        if ((marker & 0xff00) !== 0xff00) break;
        p += 2 + len;
      }
    } catch {}
    return {};
  }
  function tiff(v, t) {
    const le = v.getUint16(t) === 0x4949;
    const u16 = (o) => v.getUint16(t + o, le), u32 = (o) => v.getUint32(t + o, le);
    const ifd = (o) => { const n = u16(o), tags = {}; for (let i = 0; i < n; i++) { const e = o + 2 + i * 12; tags[u16(e)] = e; } return tags; };
    const rat = (o, k) => u32(o + k * 8) / (u32(o + k * 8 + 4) || 1);
    const str = (e) => { const n = u32(e + 4), o = n > 4 ? u32(e + 8) : e + 8; let s = ''; for (let i = 0; i < n - 1; i++) s += String.fromCharCode(v.getUint8(t + o + i)); return s; };
    const out = {};
    const root = ifd(u32(4));
    if (root[0x8769]) {
      const ex = ifd(u32(root[0x8769] + 8));
      const e = ex[0x9003] || ex[0x9004];
      if (e) {
        const m = str(e).match(/(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d)/);
        if (m) out.time = new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5]).getTime();
      }
    }
    if (root[0x8825]) {
      const g = ifd(u32(root[0x8825] + 8));
      if (g[2] && g[4]) {
        const dms = (e) => { const o = u32(e + 8); return rat(o, 0) + rat(o, 1) / 60 + rat(o, 2) / 3600; };
        let lat = dms(g[2]), lon = dms(g[4]);
        if (g[1] && String.fromCharCode(v.getUint8(g[1] + t + 8)) === 'S') lat = -lat;
        if (g[3] && String.fromCharCode(v.getUint8(g[3] + t + 8)) === 'W') lon = -lon;
        if (lat || lon) out.geo = [+lat.toFixed(6), +lon.toFixed(6)];
      }
    }
    return out;
  }
  return { read };
})();
