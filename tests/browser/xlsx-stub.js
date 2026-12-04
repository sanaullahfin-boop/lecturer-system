// Minimal SheetJS stand-in for tests: records downloads, returns window.__xlsxInput on read.
(function () {
  window.__downloads = [];
  function toAoa(ws) {
    if (ws.__aoa) return ws.__aoa;
    const rows = ws.__rows || [];
    if (!rows.length) return [];
    const keys = Object.keys(rows[0]);
    return [keys, ...rows.map(r => keys.map(k => r[k]))];
  }
  // --- tiny synchronous .xlsx reader (zip via pako.inflateRaw + DOMParser), test use only
  function unzip(u8) {
    const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    let eocd = -1;
    for (let i = u8.length - 22; i >= 0; i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) throw new Error('not a zip / xlsx file');
    const n = dv.getUint16(eocd + 10, true); let off = dv.getUint32(eocd + 16, true);
    const out = {};
    for (let k = 0; k < n; k++) {
      const method = dv.getUint16(off + 10, true), csize = dv.getUint32(off + 20, true);
      const nl = dv.getUint16(off + 28, true), el = dv.getUint16(off + 30, true), cl = dv.getUint16(off + 32, true);
      const lho = dv.getUint32(off + 42, true);
      const name = new TextDecoder().decode(u8.subarray(off + 46, off + 46 + nl));
      const lnl = dv.getUint16(lho + 26, true), lel = dv.getUint16(lho + 28, true);
      const raw = u8.subarray(lho + 30 + lnl + lel, lho + 30 + lnl + lel + csize);
      out[name] = method === 0 ? raw : pako.inflateRaw(raw);
      off += 46 + nl + el + cl;
    }
    return out;
  }
  function readRealXlsx(data) {
    const u8 = data instanceof Uint8Array ? data : new Uint8Array(data);
    const z = unzip(u8), td = new TextDecoder();
    const xml = p => z[p] ? new DOMParser().parseFromString(td.decode(z[p]), 'application/xml') : null;
    const ss = [];
    const sst = xml('xl/sharedStrings.xml');
    if (sst) Array.from(sst.getElementsByTagName('si')).forEach(si => ss.push(Array.from(si.getElementsByTagName('t')).map(t => t.textContent).join('')));
    const wbx = xml('xl/workbook.xml'), rels = xml('xl/_rels/workbook.xml.rels');
    const relMap = {};
    Array.from(rels.getElementsByTagName('Relationship')).forEach(r => { relMap[r.getAttribute('Id')] = r.getAttribute('Target'); });
    const wb = { SheetNames: [], Sheets: {} };
    Array.from(wbx.getElementsByTagName('sheet')).forEach(sh => {
      const name = sh.getAttribute('name');
      const rid = sh.getAttribute('r:id') || sh.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
      let target = relMap[rid]; target = target.startsWith('/') ? target.slice(1) : 'xl/' + target;
      const doc = xml(target); const aoa = [];
      Array.from(doc.getElementsByTagName('c')).forEach(c => {
        const ref = c.getAttribute('r'); const m = ref.match(/^([A-Z]+)(\d+)$/);
        let col = 0; for (const ch of m[1]) col = col * 26 + ch.charCodeAt(0) - 64; col--;
        const row = +m[2] - 1, t = c.getAttribute('t');
        const v = c.getElementsByTagName('v')[0];
        let val;
        if (t === 's') val = ss[+v.textContent];
        else if (t === 'inlineStr') val = Array.from(c.getElementsByTagName('t')).map(x => x.textContent).join('');
        else if (t === 'str') val = v ? v.textContent : '';
        else if (t === 'b') val = v && v.textContent === '1';
        else val = v ? +v.textContent : undefined;
        if (val === undefined) return;
        while (aoa.length <= row) aoa.push([]);
        aoa[row][col] = val;
      });
      const width = Math.max(0, ...aoa.map(r => r.length));
      const filled = aoa.map(r => { const o = []; for (let i = 0; i < width; i++) o.push(r[i] === undefined ? null : r[i]); return o; });
      const nonBlank = filled.filter(r => r.some(v => v !== null && v !== ''));
      wb.SheetNames.push(name); wb.Sheets[name] = { __aoa: nonBlank };
    });
    return wb;
  }
  window.XLSX = {
    utils: {
      book_new: () => ({ SheetNames: [], Sheets: {} }),
      json_to_sheet: (rows) => ({ __rows: rows }),
      aoa_to_sheet: (aoa) => ({ __aoa: aoa }),
      book_append_sheet: (wb, ws, name) => {
        if (wb.Sheets[name]) throw new Error('duplicate sheet name ' + name);
        if (name.length > 31) throw new Error('sheet name too long ' + name);
        wb.SheetNames.push(name); wb.Sheets[name] = ws;
      },
      sheet_to_json: (ws, opts) => {
        const aoa = toAoa(ws);
        if (opts && opts.header === 1) return aoa.map(r => r.map(v => (v === undefined || v === null) ? (opts.defval ?? '') : v));
        if (!aoa.length) return [];
        const [hdr, ...rest] = aoa;
        return rest.map(r => Object.fromEntries(hdr.map((k, i) => [k, r[i] === undefined || r[i] === null ? (opts && opts.defval !== undefined ? opts.defval : undefined) : r[i]])));
      }
    },
    writeFile: (wb, filename) => {
      window.__downloads.push({ filename, sheets: wb.SheetNames.map(n => ({ name: n, aoa: toAoa(wb.Sheets[n]) })) });
    },
    read: (data) => {
      if (window.__xlsxInput) return window.__xlsxInput;
      return readRealXlsx(data);
    }
  };
})();
