/* what-moved: goes through a recording and finds the places where the camera stood. (MIT) */
const Scan = (() => {
  const LONG = 640
  let can, ctx
  /** any picture (VideoFrame, image, video element, canvas) -> {w, h, g, k}; k = pixels of the original per pixel here */
  function grey(img, W = img.codedWidth || img.videoWidth || img.naturalWidth || img.width, H = img.codedHeight || img.videoHeight || img.naturalHeight || img.height) {
    const k = Math.max(W, H) / LONG, w = Math.round(W / k) & ~1, h = Math.round(H / k) & ~1
    can ||= document.createElement('canvas'); if (can.width !== w || can.height !== h) { can.width = w; can.height = h; ctx = null } ctx ||= can.getContext('2d', { willReadFrequently: true })
    ctx.drawImage(img, 0, 0, w, h); const d = ctx.getImageData(0, 0, w, h).data, g = new Float32Array(w * h); for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = .299 * d[j] + .587 * d[j + 1] + .114 * d[j + 2]
    return { w, h, g, k }
  }
  function small(img, w = 320) { const W = img.codedWidth || img.width, H = img.codedHeight || img.height, c = document.createElement('canvas'); c.width = w; c.height = Math.round(w * H / W); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); return c }
  const PLACES = [.01, .17, .33, .5, .67, .83, .99]
  /** Fewer than ten episodes: cut them into pieces of time, so that a move inside one long run shows up too. A piece is numbered 3.0004 : episode 3, 40 seconds in. */
  function pieces(set) {
    if (set.cut) return set.cut; const n = set.eps.length; if (n >= 10) return set.cut = set.eps
    return set.cut = set.eps.flatMap(e => { const d = e.len / set.fps, k = Math.max(1, Math.min(Math.ceil(14 / n), Math.floor(d / 6))); return k < 2 ? [e] : Array.from({ length: k }, (_, i) => ({ ...e, n: e.n + Math.round(i * d / k) / 1e5, sub: [i * d / k, (i + 1) * d / k] })) })
  }
  const film = (set, e, cam) => { const f = set.film(e.sub ? { ...e, n: Math.floor(e.n) } : e, cam); return e.sub ? { file: f.file, from: f.from + e.sub[0], to: Math.min(f.to, f.from + e.sub[1]) } : f }
  async function look(set, cam, e, places = PLACES) {
    const f = film(set, e, cam), reel = await set.reel(f.file), d = f.to - f.from, F = await Film.frames(reel, places.map(p => f.from + p * d), f.from, f.to), o = { n: e.n, t: F.map(x => x.t - f.from), len: d, pic: small(F[0].img), shots: F.map(x => grey(x.img)), size: [F[0].img.codedWidth, F[0].img.codedHeight] }
    F.forEach(x => x.img.close()); o.bg = Look.middle(o.shots); o.bg.k = o.shots[0].k; return o
  }
  async function pool(jobs, n, f) { let i = 0; await Promise.all(Array.from({ length: Math.min(n, jobs.length) }, async () => { while (i < jobs.length) { const k = i++; await f(jobs[k], k) } })) }

  /** The whole recording for one camera. -> {kind, eps: [{n, M, px, seg}], segs, steps, inside, ...}
      stands: the owner says that it stands, so do not ask whether it rides.
      kind: 'fixed' | 'rides' (the camera sits on the arm or never stands still) | 'blank' (too little to see) */
  async function camera(set, cam, { max = 60, tell = () => { }, many = 10, stands = false } = {}) {
    const all = pieces(set), n = all.length, m = Math.min(max, n), pick = Array.from({ length: m }, (_, i) => all[m > 1 ? Math.round(i * (n - 1) / (m - 1)) : 0]), L = []; let done = 0, bad = 0, why = null
    await pool(pick, many, async (e, i) => { try { L[i] = await look(set, cam, e) } catch (x) { bad++; L[i] = null; why ||= x; if (x.code === 'codec' || x.code === 'browser' || bad > 3 && bad > done) throw x } tell(++done, m, L[i]?.pic) })
    const A = L.filter(Boolean); if (!A.length) throw why; const same = A.filter(x => x.shots[0].w === A[0].shots[0].w && x.shots[0].h === A[0].shots[0].h)
    const out = { cam, picked: m, of: n, split: all !== set.eps && all.some(e => e.sub), episodes: set.eps.length, size: A[0].size, looks: same, unread: bad, other: A.length - same.length, segs: [], steps: [], inside: [] }
    // Does the camera itself ride? Then even inside one episode hardly anything stays where it was.
    for (const x of same) { x.half = Look.compare(x.shots[0], x.shots[3]); x.whole = Look.compare(x.shots[0], x.shots[6]) }
    out.quiet = same.filter(x => x.half.say === 'same' || x.whole.say === 'same').length / same.length
    out.calm = same.map(x => Math.max(Look.calm(x.shots[0], x.shots[3]), Look.calm(x.shots[0], x.shots[5]))).sort((a, b) => a - b)[same.length >> 1]
    out.edges = same.map(x => x.half.edges).sort((a, b) => a - b)[same.length >> 1]
    // The joints know better: a picture that changes nearly everywhere whenever the arm moves comes from a camera on the arm, also when the table below is empty.
    const some = same.length > 16 ? Array.from({ length: 16 }, (_, i) => same[Math.round(i * (same.length - 1) / 15)]) : same, E = []
    for (const x of some) { const e = all.find(e => e.n === x.n), f = await set.readings?.(e); if (f) E.push({ shots: x.shots, q: x.t.map(t => f(Math.round((t + (e.sub ? e.sub[0] : 0)) * set.fps))) }) }
    out.arm = Ride.measure(E, set.joints?.names); out.byArm = Ride.verdict(out.arm)
    if (out.byArm === 'rides' && !stands) { out.kind = 'rides'; return out }
    if (out.edges < 40) { out.kind = 'blank'; return out }
    if (!stands && (out.quiet < .5 || out.calm < .37 || out.quiet < .85 && out.calm < .5)) { out.kind = out.byArm === 'stands' ? 'blank' : 'rides'; return out }          // it stands, but next to nothing in its picture does
    out.kind = 'fixed'
    // Walk through the episodes; ref is a clean still picture of the place where the camera stands now.
    let seg = null; const same_ = r => r.say === 'same' || r.say === 'moved' && r.px < 2
    const fresh = (i, M) => { seg = { from: i, to: i, refs: [same[i].bg], ref: same[i].bg, M: M || Look.ONE, lost: !M, isle: seg ? seg.isle + (M ? 0 : 1) : 0 }; out.segs.push(seg); same[i].M = seg.M; same[i].seg = out.segs.length - 1 }
    const join = (i, M) => { same[i].M = M; same[i].seg = out.segs.length - 1; seg.to = i }
    // A camera that moved stays at its new place. A new place counts only if one of the next three episodes is seen from there too.
    const stays = i => same.slice(i + 1, i + 4).some(z => Look.compare(same[i].bg, z.bg).firm)
    // After the last episode nothing comes that could say so. There the beginning, the middle and the end of the episode must all agree on the same move; then it is named, but as a "perhaps".
    const atEnd = (x, r) => x === same[same.length - 1] && r.say === 'moved' && r.px >= 2.5 && !r.doubt && [0, 3, 6].every(k => { const q = Look.compare(seg.ref, x.shots[k]); return q.say === 'moved' && Math.hypot(q.dx - r.dx, q.dy - r.dy) < Math.max(1.5, .15 * r.px) })
    fresh(0, Look.ONE)
    for (let i = 1; i < same.length; i++) {
      const x = same[i], q0 = same.slice(0, i).findLast(z => !z.skip), r = Look.compare(seg.ref, x.bg), p = Look.compare(q0.bg, x.bg); x.r = r; x.p = p
      if (same_(r)) { join(i, Look.then(seg.M, r.M)); if (r.px < .7 && !r.part && seg.refs.length < 5) { seg.refs.push(x.bg); const k = seg.ref.k; seg.ref = Look.middle(seg.refs); seg.ref.k = k } continue }
      if (same_(p)) { join(i, Look.then(q0.M, p.M)); continue }
      // Somewhere else. An older place, a new one, or just a person in front of the camera?
      let M = r.say === 'moved' ? Look.then(seg.M, r.M) : p.say === 'moved' ? Look.then(q0.M, p.M) : null
      for (let s = out.segs.length - 2; s >= 0; s--) { if (out.segs[s].isle !== seg.isle) continue; const q = Look.compare(out.segs[s].ref, x.bg); if (q.firm) { M = Look.then(out.segs[s].M, q.M); break } if (!M && q.say === 'moved') M = Look.then(out.segs[s].M, q.M) }
      if (!M && Look.calm(seg.ref, x.bg) >= .3) { join(i, q0.M); x.vague = true }          // much still stands where it stood: hard to see, but not another view
      else if (stays(i)) fresh(i, M); else if (M && atEnd(x, r)) { fresh(i, M); x.only = true } else { x.skip = true; x.M = null; x.seg = -1; x.odd = M ? Look.far(M, x.bg.w, x.bg.h) : null }
    }
    const W = same[0].bg.w, H = same[0].bg.h
    for (const x of same) if (x.M) x.px = Look.far(x.M, W, H)
    for (let i = 0; i + 1 < same.length; i++) { const a = same[i], b = same.slice(i + 1).find(z => !z.skip); if (a.skip || !b) continue; if (a.seg !== b.seg) { const lost = out.segs[b.seg].lost, only = !!b.only, M = lost ? null : Look.then(Look.undo(a.M), b.M); out.steps.push({ a, b, M, px: M ? Look.far(M, W, H) : null, lost, only }) } }
    // a move while an episode was running: the start is seen from the place before, the end from the place after
    same.forEach((x, i) => { if (x.whole.say !== 'moved' || x.whole.px < 2) return; x.restless = true; const a = same.slice(Math.max(0, i - 2), i), b = same.slice(i + 1, i + 3), firm = (u, v) => Look.compare(u, v).firm
      if (a.length && b.length && a.some(z => firm(z.bg, x.shots[0])) && b.some(z => firm(x.shots[6], z.bg)) && !a.some(u => b.some(v => firm(u.bg, v.bg)))) out.inside.push({ x, M: x.whole.M, px: x.whole.px }) })
    let most = 0; const ok = same.filter(x => x.M); for (const a of ok) for (const b of ok) { if (out.segs[a.seg].isle !== out.segs[b.seg].isle) continue; const d = Look.far(Look.then(Look.undo(a.M), b.M), W, H); if (d > most) most = d }
    // The largest distance must also show when its two episodes are laid side by side; small errors of many steps could add up otherwise.
    if (!out.steps.some(x => x.lost || x.px >= 2.5) && most >= 2.5) { let p = null, w = 0; for (const a of ok) for (const b of ok) if (b.n > a.n) { const d = Look.far(Look.then(Look.undo(a.M), b.M), W, H); if (d > w) { w = d; p = [a, b] } } const r = Look.compare(p[0].bg, p[1].bg); out.crept = r.say === 'moved' && r.px > .5 * most && !r.doubt; out.far = p; if (!out.crept) most = Math.min(most, Math.max(r.say === 'same' ? r.px : 0, 2.4)) }
    out.most = Math.max(most, ...out.inside.map(x => x.px)); out.skipped = same.filter(x => x.skip).length; if (out.skipped > .3 * same.length || out.steps.length && out.skipped + same.filter(x => x.vague).length > .2 * same.length && out.skipped > 2 || same.filter(x => x.restless).length > .25 * same.length || out.steps.filter(x => x.lost).length > 2 || out.steps.length > 3 && out.steps.length > .25 * same.length) out.kind = 'restless'; out.W = W; out.H = H; return out
  }
  /** Between which two neighbouring episodes did it happen? Looks at episodes in the middle until they are neighbours. */
  async function pin(set, cam, out, step) {
    let a = step.a, b = step.b; const all = pieces(set), at = n => all.findIndex(e => e.n === n), sa = out.segs[a.seg].ref, sb = out.segs[b.seg].ref
    for (let k = 0; k < 9 && at(b.n) - at(a.n) > 1; k++) {
      const x = await look(set, cam, all[at(a.n) + at(b.n) >> 1]).catch(() => null); if (!x) break
      const p = Look.compare(sa, x.bg), q = Look.compare(sb, x.bg), da = p.say === 'unsure' ? 1e3 : p.px, db = q.say === 'unsure' ? 1e3 : q.px; if (da === db) break
      if (da < db) a = { ...a, n: x.n } ; else b = { ...b, n: x.n } }
    step.from = a.n; step.to = b.n; return step
  }
  /** The first picture of an episode in colour, for the eye. */
  async function still(set, cam, n, most = 1280) {
    const e = pieces(set).find(e => e.n === n) || pieces(set)[0], f = film(set, e, cam), reel = await set.reel(f.file), [{ img }] = await Film.frames(reel, [f.from + PLACES[0] * (f.to - f.from)], f.from, f.to)
    const k = Math.min(1, most / Math.max(img.codedWidth, img.codedHeight)), c = document.createElement('canvas'); c.width = Math.round(img.codedWidth * k); c.height = Math.round(img.codedHeight * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); img.close(); return c
  }
  /** A picture against all places of a recording -> the nearest place and the move from there to the picture */
  function nearest(out, pic) {
    let top = null; out.segs.forEach((s, i) => { if (s.ref.w !== pic.w || s.ref.h !== pic.h) return; const r = Look.compare(s.ref, pic); if ((r.firm || r.say === 'moved' || r.say === 'same' && r.calm >= .3) && (!top || r.px < top.r.px)) top = { place: i, r } }); return top
  }
  /** Another recording (today's run) against the places of this one. -> [{n, place, r}] */
  async function against(out, set, cam, max = 10, tell = () => { }) {
    const n = set.eps.length, m = Math.min(max, n), pick = Array.from({ length: m }, (_, i) => set.eps[m > 1 ? Math.round(i * (n - 1) / (m - 1)) : 0]), L = []; let k = 0
    await pool(pick, 8, async (e, i) => { const x = await look(set, cam, e).catch(() => null); if (x) L[i] = { n: e.n, x, ...nearest(out, x.bg) }; tell(++k, m, x?.pic) }); return L.filter(Boolean)
  }
  return { pieces, grey, small, look, pool, camera, pin, still, nearest, against, PLACES }
})()
