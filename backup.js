/* Резервная копия: вся галактика в одном .zip (без сжатия — фото и так JPEG).
   Внутри: galaxy.json (прогулки без фото) и photos/<прогулка>-<номер>.jpg. */
window.Backup = (() => {
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = (u8) => { let c = 0xffffffff; for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const enc = new TextEncoder(), dec = new TextDecoder();

  async function zip(entries) {   // entries: [{name, data: Uint8Array}]
    const parts = [], central = [];
    let offset = 0;
    for (const e of entries) {
      const name = enc.encode(e.name), crc = crc32(e.data), size = e.data.length;
      const h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true);
      h.setUint32(14, crc, true); h.setUint32(18, size, true); h.setUint32(22, size, true); h.setUint16(26, name.length, true);
      parts.push(h.buffer, name, e.data);
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true);
      c.setUint32(16, crc, true); c.setUint32(20, size, true); c.setUint32(24, size, true); c.setUint16(28, name.length, true); c.setUint32(42, offset, true);
      central.push(c.buffer, name);
      offset += 30 + name.length + size;
    }
    const cSize = central.reduce((a, b) => a + (b.byteLength || b.length), 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, entries.length, true); end.setUint16(10, entries.length, true);
    end.setUint32(12, cSize, true); end.setUint32(16, offset, true);
    return new Blob([...parts, ...central, end.buffer], { type: 'application/zip' });
  }
  async function unzip(blob) {   // только наши архивы: без сжатия
    const buf = new Uint8Array(await blob.arrayBuffer()), dv = new DataView(buf.buffer), out = {};
    let p = 0;
    while (p + 30 <= buf.length && dv.getUint32(p, true) === 0x04034b50) {
      const method = dv.getUint16(p + 8, true), size = dv.getUint32(p + 18, true), nl = dv.getUint16(p + 26, true), xl = dv.getUint16(p + 28, true);
      const name = dec.decode(buf.subarray(p + 30, p + 30 + nl)), start = p + 30 + nl + xl;
      if (method !== 0) throw new Error('compressed');
      out[name] = buf.subarray(start, start + size);
      p = start + size;
    }
    return out;
  }

  async function exportAll(walks) {
    const entries = [], meta = [];
    for (const w of walks) {
      const copy = { ...w, tasks: [] };
      for (let i = 0; i < w.tasks.length; i++) {
        const t = { ...w.tasks[i] };
        if (t.photo) {
          const name = `photos/${w.id}-${i}.jpg`;
          entries.push({ name, data: new Uint8Array(await t.photo.arrayBuffer()) });
          t.photo = name;
        }
        copy.tasks.push(t);
      }
      meta.push(copy);
    }
    entries.unshift({ name: 'galaxy.json', data: enc.encode(JSON.stringify({ app: 'fotookhota', v: 1, saved: Date.now(), walks: meta })) });
    return zip(entries);
  }
  async function importAll(file) {
    const files = await unzip(file);
    if (!files['galaxy.json']) throw new Error('not ours');
    const data = JSON.parse(dec.decode(files['galaxy.json']));
    if (data.app !== 'fotookhota') throw new Error('not ours');
    return data.walks.map((w) => {
      w.tasks.forEach((t) => { if (typeof t.photo === 'string') t.photo = files[t.photo] ? new Blob([files[t.photo]], { type: 'image/jpeg' }) : null; });
      return w;
    });
  }
  return { exportAll, importAll };
})();
