/* what-moved: the few parts of the Parquet format that LeRobot recordings use (snappy or none, plain or dictionary). Reads only the columns asked for. (MIT) */
const Parquet = (() => {
  function thrift(b, p = 0) {                            // thrift compact protocol -> objects with field numbers as keys
    const vi = () => { let r = 0, m = 1; for (;;) { const c = b[p++]; r += (c & 127) * m; if (c < 128) return r; m *= 128 } }, zz = () => { const v = vi(); return v % 2 ? -(v + 1) / 2 : v / 2 }
    const val = t => { switch (t) { case 1: return true; case 2: return false; case 3: return b[p++] << 24 >> 24; case 4: case 5: case 6: return zz(); case 7: p += 8; return null
      case 8: { const n = vi(), s = b.subarray(p, p + n); p += n; return s } case 9: case 10: { const h = b[p++]; let n = h >> 4; if (n === 15) n = vi(); const e = h & 15, o = []; for (let i = 0; i < n; i++) o.push(e < 3 ? b[p++] === 1 : val(e)); return o }
      case 11: { const n = vi(); if (!n) return []; const h = b[p++]; for (let i = 0; i < n; i++) { val(h >> 4); val(h & 15) } return [] } case 12: return obj() } throw Error('this table is written in a way the page cannot read') }
    const obj = () => { const o = {}; let id = 0; for (;;) { const h = b[p++]; if (!h) return o; const d = h >> 4; id = d ? id + d : zz(); o[id] = val(h & 15) } }
    const o = obj(); return [o, p]
  }
  function snappy(s) {
    let p = 0, n = 0, m = 1; for (;;) { const c = s[p++]; n += (c & 127) * m; if (c < 128) break; m *= 128 } const o = new Uint8Array(n); let q = 0
    while (p < s.length) { const c = s[p++], t = c & 3; let len, off
      if (!t) { len = c >> 2; if (len > 59) { const k = len - 59; len = 0; for (let i = 0; i < k; i++) len += s[p++] * 256 ** i } len++; o.set(s.subarray(p, p + len), q); p += len; q += len; continue }
      if (t === 1) { len = (c >> 2 & 7) + 4; off = (c >> 5) << 8 | s[p++] } else { len = (c >> 2) + 1; off = s[p] | s[p + 1] << 8; p += 2; if (t === 3) { off += s[p] * 65536 + s[p + 1] * 16777216; p += 2 } }
      for (let i = 0; i < len; i++, q++) o[q] = o[q - off] }
    return o
  }
  function runs(b, p, end, w, n) {                       // the run-length / bit-packed mix
    const o = new Uint32Array(n); let k = 0; const B = (w + 7) >> 3
    while (k < n && p < end) { let h = 0, m = 1; for (;;) { const c = b[p++]; h += (c & 127) * m; if (c < 128) break; m *= 128 }
      if (h & 1) { const c = (h >> 1) * 8; let bit = 0; for (let i = 0; i < c; i++, bit += w) if (k < n) { let v = 0; for (let j = 0; j < w; j++) v += (b[p + (bit + j >> 3)] >> (bit + j & 7) & 1) * 2 ** j; o[k++] = v } p += c * w / 8 }
      else { let v = 0; for (let i = 0; i < B; i++) v += b[p++] * 256 ** i; for (let c = h >> 1; c-- && k < n;) o[k++] = v } }
    return o
  }
  const plain = (b, type, n) => { const d = new DataView(b.buffer, b.byteOffset, b.byteLength), o = new Array(n); let p = 0
    for (let i = 0; i < n; i++) { if (type === 1) { o[i] = d.getInt32(p, true); p += 4 } else if (type === 2) { o[i] = Number(d.getBigInt64(p, true)); p += 8 } else if (type === 4) { o[i] = d.getFloat32(p, true); p += 4 } else if (type === 5) { o[i] = d.getFloat64(p, true); p += 8 } else if (type === 0) o[i] = b[i >> 3] >> (i & 7) & 1; else if (type === 6) { const l = d.getUint32(p, true); o[i] = new TextDecoder().decode(b.subarray(p + 4, p + 4 + l)); p += 4 + l } else throw Error('a kind of number this page cannot read') }
    return o }
  /** read(src, ['action', ...], limit) -> {name: flat array}; lists come one after the other. limit: stop after the row group that brings the wanted columns over so many bytes */
  async function read(src, names, limit = Infinity) {
    if (!src.size) await src.read(0, 16)
    if (src.size < 6e6) { const all = await src.read(0, src.size), size = src.size; src = { size, read: async (a, b) => all.slice(a, b) } }      // one question instead of hundreds
    let tail = new Uint8Array(await src.read(Math.max(0, src.size - 65536), src.size)); const L = tail.length
    // The table of contents of such a file is its last part. A program that stops before it has closed the file leaves one without it.
    if (L < 12 || String.fromCharCode(...tail.subarray(L - 4)) !== 'PAR1') throw Object.assign(Error('this table has no end'), { code: 'open', lfs: /^version https:\/\/git-lfs/.test(String.fromCharCode(...tail.subarray(0, 40))) })
    const n = new DataView(tail.buffer).getUint32(L - 8, true)
    if (n + 8 > L) tail = new Uint8Array(await src.read(src.size - n - 8, src.size))
    const [F] = thrift(tail, tail.length - 8 - n), txt = x => new TextDecoder().decode(x), out = {}
    // how deep each column is nested
    const deep = {}; { let i = 1; const walk = (kids, path, D, R) => { for (; kids--;) { const e = F[2][i++], q = [...path, txt(e[4])], d = D + (e[3] ? 1 : 0), r = R + (e[3] === 2 ? 1 : 0); if (e[5]) walk(e[5], q, d, r); else deep[q.join('.')] = [d, r] } }; walk(F[2][0][5], [], 0, 0) }
    let spent = 0; const wanted = m => { const full = m[3].map(txt).join('.'); return names.some(x => full === x || full.startsWith(x + '.')) }
    for (const g of F[4]) { if (spent && spent + g[1].reduce((a, c) => a + (wanted(c[3]) ? c[3][7] : 0), 0) > limit) break; for (const c of g[1]) { const m = c[3], full = m[3].map(txt).join('.'), name = names.find(x => full === x || full.startsWith(x + '.')); if (!name) continue; spent += m[7]
      const from = Math.min(m[9], m[11] || 1e18), b = new Uint8Array(await src.read(from, from + m[7])), [D, R] = deep[full]; let p = 0, dict = null, left = m[5]; const o = out[name] ||= []
      while (left > 0 && p < b.length) { const [h, q] = thrift(b, p); let raw = b.subarray(q, q + h[3]); p = q + h[3]; const v2 = h[8], open = x => { if (m[4] === 0) return x; if (m[4] === 1) return snappy(x); throw Error('this table is packed in a way the page cannot open') }
        if (h[1] === 2) { dict = plain(open(raw), m[1], h[7][1]); continue } if (h[1] !== 0 && h[1] !== 3) continue
        const cnt = (h[5] || v2)[1], enc = v2 ? v2[4] : h[5][2]; let def = null, k = 0; const w = x => 32 - Math.clz32(x)
        if (v2) { const rl = v2[6], dl = v2[5]; if (D) def = runs(raw, rl, rl + dl, w(D), cnt); const body = raw.subarray(rl + dl); raw = v2[7] === false ? body : open(body) }
        else { raw = open(raw); const len = () => { const z = raw[k] | raw[k + 1] << 8 | raw[k + 2] << 16 | raw[k + 3] << 24; k += 4 + z; return z }; if (R) len(); if (D) { const s = k + 4, z = len(); def = runs(raw, s, s + z, w(D), cnt) } }
        let have = cnt; if (def) { have = 0; for (const x of def) if (x === D) have++ }
        const body = raw.subarray(k); let v; if (enc === 0) v = plain(body.slice(), m[1], have); else if (enc === 2 || enc === 8) v = Array.from(runs(body, 1, body.length, body[0], have), i => dict[i]); else throw Error('a column is written in a way the page cannot read (' + enc + ')')
        for (const x of v) o.push(x); left -= cnt } } }
    return out
  }
  return { read, thrift, snappy }
})()
