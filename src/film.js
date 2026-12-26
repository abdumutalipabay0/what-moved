/* what-moved: reads single frames out of an mp4 without loading the film: finds the table of contents, then asks for the bytes of the wanted key frames only. (MIT) */
const Film = (() => {
  const u32 = (d, i) => d.getUint32(i), name = (d, i) => String.fromCharCode(d.getUint8(i), d.getUint8(i + 1), d.getUint8(i + 2), d.getUint8(i + 3))
  let traffic = 0, asked = 0
  /** Where bytes come from: a web address or a File. -> read(a, b) gives bytes a..b-1 */
  function source(x) {
    if (x instanceof Blob) return { size: x.size, here: true, async read(a, b) { return x.slice(a, b).arrayBuffer() } }
    const s = { size: null, url: x, paid: 0, async read(a, b) {
      for (let k = 0; ; k++) {
        let r; try { r = await fetch(s.url, { cache: 'no-store', signal: AbortSignal.timeout([9000, 15000, 30000, 60000][k] || 60000), headers: { Range: `bytes=${a}-${b - 1}` } }) } catch (e) { if (k > 4) throw Object.assign(Error('the line broke'), { name: 'LineError' }); await new Promise(o => setTimeout(o, 500 * 2 ** k)); continue }
        asked++
        if (r.status === 429 || r.status >= 500) { if (k > 4) throw Error('the server asks us to wait (' + r.status + ')'); await new Promise(o => setTimeout(o, (+r.headers.get('retry-after') || 2 ** k) * 1000)); continue }
        if (r.status === 403 && s.url !== x) { s.url = x; continue }
        if (r.status === 401 || r.status === 404) throw Object.assign(Error('not there, or not public: ' + x), { code: r.status })
        if (r.status !== 206) throw Error('no single frames from this server (' + r.status + ')')
        const m = /\/(\d+)/.exec(r.headers.get('content-range') || ''); if (m) s.size = +m[1]
        if (r.redirected) s.url = r.url                       // the signed address, so that only the first question goes to the hub
        const o = await r.arrayBuffer(); traffic += o.byteLength; s.paid += o.byteLength; return o
      } } }
    return s
  }
  function* boxes(d, a, b) { while (a + 8 <= b) { let n = u32(d, a), h = 8; if (n === 1) { n = Number(d.getBigUint64(a + 8)); h = 16 } else if (n === 0) n = b - a; if (n < h) return; yield [name(d, a + 4), a + h, a + n]; a += n } }
  const inside = (d, a, b, path) => { for (const p of path) { let f = null; for (const [n, s, e] of boxes(d, a, b)) if (n === p) { f = [s, e]; break } if (!f) return null;[a, b] = f } return [a, b] }

  async function open(x) {
    const src = source(x); let at = 0, moov = null
    let head = new DataView(await src.read(0, 65536)), base = 0; const first = String.fromCharCode(...new Uint8Array(head.buffer, 0, Math.min(40, head.byteLength)))
    for (let k = 0; k < 40 && !moov; k++) {
      if (at + 16 > base + head.byteLength) { if (src.size !== null && at >= src.size) break; base = at; head = new DataView(await src.read(at, at + 65536)) ; if (!head.byteLength) break }
      const i = at - base; let n = u32(head, i); const t = name(head, i + 4); if (n === 1) n = Number(head.getBigUint64(i + 8)); if (n < 8) break
      if (t === 'moov') { const have = head.byteLength - i; if (have >= n) moov = new DataView(head.buffer, i, n); else { const rest = await src.read(at + have, at + n), all = new Uint8Array(n); all.set(new Uint8Array(head.buffer, i)); all.set(new Uint8Array(rest), have); moov = new DataView(all.buffer) } }
      at += n
    }
    if (!moov) throw Object.assign(Error('no table of contents in this film'), { code: 'broken', file: x.webkitRelativePath || x.path || x.name || String(x).split('?')[0].split('/').slice(-3).join('/'), lfs: /^version https:\/\/git-lfs/.test(first) })
    const d = new DataView(moov.buffer.slice(moov.byteOffset, moov.byteOffset + moov.byteLength)), L = d.byteLength
    for (const [box, a, b] of boxes(d, 8, L)) { if (box !== 'trak') continue
      const h = inside(d, a, b, ['mdia', 'hdlr']); if (!h || name(d, h[0] + 8) !== 'vide') continue
      const mdhd = inside(d, a, b, ['mdia', 'mdhd'])[0], scale = u32(d, mdhd + (d.getUint8(mdhd) ? 20 : 12)), [sa, sb] = inside(d, a, b, ['mdia', 'minf', 'stbl']), T = {}; for (const [k, s, e] of boxes(d, sa, sb)) T[k] = [s, e]
      const q = T.stsd[0] + 8, kind = name(d, q + 4), w = d.getUint16(q + 32), hh = d.getUint16(q + 34), conf = {}; for (const [k, s, e] of boxes(d, q + 86, q + u32(d, q))) conf[k] = [s, e]
      const n = u32(d, T.stsz[0] + 8), one = u32(d, T.stsz[0] + 4), size = new Uint32Array(n), pos = new Float64Array(n), time = new Float64Array(n)
      for (let i = 0; i < n; i++) size[i] = one || u32(d, T.stsz[0] + 12 + 4 * i)
      for (let i = 0, k = 0, t = 0, m = u32(d, T.stts[0] + 4); k < m; k++) { const c = u32(d, T.stts[0] + 8 + 8 * k), dt = u32(d, T.stts[0] + 12 + 8 * k); for (let j = 0; j < c && i < n; j++, i++) { time[i] = t / scale; t += dt } }
      const big = !!T.co64, co = (T.co64 || T.stco)[0], nc = u32(d, co + 4), sc = T.stsc[0], ns = u32(d, sc + 4)
      for (let c = 0, i = 0, k = 0; c < nc; c++) { while (k + 1 < ns && u32(d, sc + 8 + 12 * (k + 1)) <= c + 1) k++; let p = big ? Number(d.getBigUint64(co + 8 + 8 * c)) : u32(d, co + 8 + 4 * c); for (let j = u32(d, sc + 12 + 12 * k); j-- && i < n; i++) { pos[i] = p; p += size[i] } }
      let key; if (T.stss) { key = new Uint32Array(u32(d, T.stss[0] + 4)); for (let i = 0; i < key.length; i++) key[i] = u32(d, T.stss[0] + 8 + 4 * i) - 1 } else key = Uint32Array.from({ length: n }, (_, i) => i)
      const hx = v => v.toString(16).padStart(2, '0'), by = i => d.getUint8(i); let codec, description
      if (conf.av1C) { const c = conf.av1C[0], l = by(c + 1), f = by(c + 2); codec = `av01.${l >> 5}.${String(l & 31).padStart(2, '0')}${f >> 7 ? 'H' : 'M'}.${f & 64 ? f & 32 ? 12 : 10 : '08'}` }
      else if (conf.avcC) { const [c, e] = conf.avcC; codec = 'avc1.' + hx(by(c + 1)) + hx(by(c + 2)) + hx(by(c + 3)); description = d.buffer.slice(c, e) }
      else if (conf.hvcC) { const [c, e] = conf.hvcC, z = by(c + 1); let r = 0, v = u32(d, c + 2); for (let i = 0; i < 32; i++) { r = r * 2 + (v & 1); v >>>= 1 } codec = `hvc1.${['', 'A', 'B', 'C'][z >> 6]}${z & 31}.${r.toString(16)}.${z & 32 ? 'H' : 'L'}${by(c + 12)}.${hx(by(c + 6))}`; description = d.buffer.slice(c, e) }
      else if (conf.vpcC) { const c = conf.vpcC[0]; codec = `vp09.${String(by(c + 4)).padStart(2, '0')}.${String(by(c + 5)).padStart(2, '0')}.${String(by(c + 6) >> 4).padStart(2, '0')}` }
      else throw Object.assign(Error(`These films are stored as “${kind}”. The page opens H.264, H.265, AV1 and VP9.`), { code: 'codec', kind })
      return { src, w, h: hh, n, time, size, pos, key, codec, description, length: n ? time[n - 1] + (n > 1 ? time[1] - time[0] : 0) : 0 }
    }
    throw Error('no picture track in this file')
  }

  // the last key frame at or before frame i, as an index into key
  const before = (f, i) => { let a = 0, b = f.key.length - 1; while (a < b) { const m = a + b + 1 >> 1; if (f.key[m] <= i) a = m; else b = m - 1 } return a }
  const at = (f, t) => { let a = 0, b = f.n - 1; while (a < b) { const m = a + b + 1 >> 1; if (f.time[m] <= t + 1e-6) a = m; else b = m - 1 } return a }

  const asked_ = new Map
  /** Can this browser open this film? A clear answer now is better than a black picture later. */
  async function can(f) {
    if (!('VideoDecoder' in globalThis)) throw Object.assign(Error('This browser cannot take single pictures out of a film.'), { code: 'browser' })
    if (!asked_.has(f.codec)) asked_.set(f.codec, VideoDecoder.isConfigSupported({ codec: f.codec, codedWidth: f.w, codedHeight: f.h, ...f.description && { description: f.description } }).then(r => r.supported, () => false))
    if (!await asked_.get(f.codec)) { const kind = { av01: 'AV1', avc1: 'H.264', hvc1: 'H.265', vp09: 'VP9' }[f.codec.slice(0, 4)] || f.codec; throw Object.assign(Error(`This browser cannot open ${kind} films, and this recording is stored as ${kind}.`), { code: 'codec', kind }) }
  }
  /** Frames near the times ts (seconds), each inside [from, to). -> [{t, img}] ; img is a VideoFrame, close it */
  async function frames(f, ts, from = 0, to = 1e9) {
    await can(f)
    const lo = at(f, from + 1e-3), hi = at(f, Math.min(to, f.length) - 1.5 * (f.time[1] - f.time[0] || .03)), jobs = []
    for (const t of ts) { const i = Math.min(hi, Math.max(lo, at(f, t))), k = before(f, i); let a = f.key[k]
      const next = f.key[k + 1]; if (a < lo && next <= hi) a = next; if (i - a > 12 && next <= hi && next - i < i - a) a = next
      const step = f.key.length > 1 ? (f.n / f.key.length) : f.n, end = a >= lo && !(f.src.here && i - a <= 12) && (step <= 60 || i - a < 30) ? a : i       // a key frame near the wanted time is as good; only a film with rare key frames is read on, and one that lies on this computer, where a few more pictures cost nothing
      jobs.push([a, Math.max(a, end)]) }
    return Promise.all(jobs.map(async ([a, b]) => { const p0 = f.pos[a], buf = new Uint8Array(await f.src.read(p0, f.pos[b] + f.size[b])); return turn(() => decode(f, a, b, buf, p0)) }))
  }
  async function decode(f, a, b, buf, p0) {
    let img = null, err = null, give; const failed = new Promise(o => give = o), dec = new VideoDecoder({ output: v => { img?.close(); img = v }, error: e => { err = e; give() } })
    dec.configure({ codec: f.codec, codedWidth: f.w, codedHeight: f.h, ...f.description && { description: f.description } })
    for (let i = a; i <= b; i++) dec.decode(new EncodedVideoChunk({ type: i === a ? 'key' : 'delta', timestamp: Math.round(f.time[i] * 1e6), data: buf.subarray(f.pos[i] - p0, f.pos[i] - p0 + f.size[i]) }))
    await Promise.race([dec.flush().catch(e => err ||= e), failed, new Promise(o => setTimeout(o, 8000))]); if (dec.state !== 'closed') dec.close()
    if (!img) throw err || Error('the browser could not decode a picture'); return { t: f.time[b], i: b, img }
  }
  let busy = 0; const queue = []                          // browsers hand out only a few decoders at a time and let the others wait for ever
  async function turn(job) { if (busy >= 6) await new Promise(o => queue.push(o)); else busy++; try { return await job() } finally { queue.length ? queue.shift()() : busy-- } }
  return { open, frames, source, get traffic() { return traffic }, get asked() { return asked } }
})()
