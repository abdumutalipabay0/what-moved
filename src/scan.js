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
    const out = { cam, picked: m, of: n, split: all !== set.eps && all.some(e => e.sub), episodes: set.eps.length, size: A[0].size, looks: same, unread: bad, other: A.length - same.length, missing: pick.filter((_, i) => !same.includes(L[i])).map(e => e.n), segs: [], steps: [], inside: [] }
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
    const W = same[0].bg.w, H = same[0].bg.h, firm = (u, v) => Look.compare(u, v).firm
    // Was the camera moved while an episode was running? Such an episode begins at the place of the episodes before it and ends at the place of those after it. Its middle picture is a mixture that fits a little to both, so it belongs to neither and must not be a link between them.
    same.forEach((x, i) => { if (x.whole.say === 'same') return; if (x.whole.say === 'moved' && x.whole.px >= 2) x.restless = true
      const a = same.slice(Math.max(0, i - 2), i), b = same.slice(i + 1, i + 3); if (!a.length || !b.length || a.some(u => b.some(v => firm(u.bg, v.bg)))) return
      const A = x.shots.map(s => a.some(z => firm(z.bg, s))), B = x.shots.map(s => b.some(z => firm(s, z.bg))), j = A.indexOf(true), k = B.lastIndexOf(true); if (j < 0 || k <= j) return
      const r = x.restless ? x.whole : Look.compare(x.shots[j], x.shots[k]); if (r.say === 'moved' && r.px >= 2) { x.during = true; out.inside.push({ x, M: r.M, px: r.px, t: (x.t[A.lastIndexOf(true)] + x.t[B.indexOf(true)]) / 2 }) } })
    // Walk through the episodes; ref is a clean still picture of the place where the camera stands now.
    let seg = null; const same_ = r => r.say === 'same' || r.say === 'moved' && r.px < 2
    const fresh = (i, M, by) => { seg = { from: i, to: i, refs: [same[i].bg], ref: same[i].bg, M: M || Look.ONE, lost: !M, isle: seg ? seg.isle + (M ? 0 : 1) : 0, by }; out.segs.push(seg); same[i].M = seg.M; same[i].seg = out.segs.length - 1 }
    const join = (i, M) => { same[i].M = M; same[i].seg = out.segs.length - 1; seg.to = i }
    // not counted: this episode has no place, and no other episode is measured from it. unsure: nobody can say where it was filmed, and the answer has to say so.
    const leave = (x, unsure) => { x.skip = true; x.M = null; x.seg = -1; if (unsure) x.unsure = true }
    // A camera that moved stays at its new place. A new place counts only if one of the next three episodes is seen from there too.
    const stays = i => same.slice(i + 1).filter(z => !z.during && !z.torn).slice(0, 3).some(z => firm(same[i].bg, z.bg))
    // After the last episode nothing comes that could say so. There the beginning, the middle and the end of the episode must all agree on the same move; then it is named, but as a "perhaps".
    const atEnd = (x, r) => x === same[same.length - 1] && r.say === 'moved' && r.px >= 2.5 && !r.doubt && [0, 3, 6].every(k => { const q = Look.compare(seg.ref, x.shots[k]); return q.say === 'moved' && Math.hypot(q.dx - r.dx, q.dy - r.dy) < Math.max(1.5, .15 * r.px) })
    for (const x of same) if (x.during) leave(x)
    // An episode that begins and ends with different views, though nothing around it explains why: the first or the last one, or a camera that was pushed and put back. Two pairs of pictures have to say so.
    if (same.filter(x => x.restless).length <= .25 * same.length) for (const x of same) { const w = x.whole; if (x.during || !x.restless || w.px < 5 || w.doubt) continue
      if ([[0, 5], [1, 6]].some(([j, k]) => { const q = Look.compare(x.shots[j], x.shots[k]); return q.say === 'moved' && Math.hypot(q.dx - w.dx, q.dy - w.dy) < Math.max(1.5, .15 * w.px) })) { leave(x, true); x.torn = w.px } }
    const first = Math.max(0, same.findIndex(x => !x.skip)); fresh(first, Look.ONE)
    for (let i = first + 1; i < same.length; i++) {
      const x = same[i]; if (x.skip) continue
      const q0 = same.slice(0, i).findLast(z => !z.skip), r = Look.compare(seg.ref, x.bg), p = Look.compare(q0.bg, x.bg); x.r = r
      // Two questions: does it look like the clean picture of the place (r), and like the episode before (p)? When the two answers put the camera at different places, one of them is wrong, and the weaker one must not win unnoticed.
      const Mr = Look.then(seg.M, r.M), Mp = Look.then(q0.M, p.M), clash = r.say !== 'unsure' && p.say !== 'unsure' && Look.far(Look.then(Look.undo(Mr), Mp), W, H) > Math.max(2.5, .2 * Math.max(r.px, p.px)), other = clash && same_(r) && !r.firm && p.say === 'moved' && !p.doubt
      if (same_(r) && !r.firm && p.firm) { join(i, Mp); x.weak = !!q0.weak; continue }
      if (same_(r) && !r.firm && clash && !other) { leave(x, true); continue }
      if (same_(r) && !other) { join(i, Mr); x.weak = !r.firm; if (r.px < .7 && !r.part && seg.refs.length < 5) { seg.refs.push(x.bg); const k = seg.ref.k; seg.ref = Look.middle(seg.refs); seg.ref.k = k } continue }
      if (same_(p)) {
        if (!clash) { join(i, Mp); x.weak = !p.firm || q0.weak; continue }
        // The episodes before that were only loosely tied to the place and look like this one share its fate.
        for (let j = i - 1; j > first && (same[j].skip || !same[j].r?.firm); j--) if (!same[j].skip && firm(same[j].bg, x.bg)) leave(same[j], true)
        if (r.doubt || p.firm && !q0.weak) { leave(x, true); continue } }
      // Somewhere else. An older place, a new one, or just a person in front of the camera?
      let M = r.say === 'moved' && !other ? Mr : p.say === 'moved' ? Mp : null
      for (let s = out.segs.length - 2; s >= 0; s--) { if (out.segs[s].isle !== seg.isle) continue; const q = Look.compare(out.segs[s].ref, x.bg); if (q.firm) { M = Look.then(out.segs[s].M, q.M); break } if (!M && q.say === 'moved') M = Look.then(out.segs[s].M, q.M) }
      if (!M) { const u = same.slice(0, i).findLast(z => !z.during && !z.torn); x.vague = Look.calm(seg.ref, x.bg) >= .3; if (x.vague || u.unsure && same_(Look.compare(u.bg, x.bg))) { leave(x, true); continue } }          // much still stands where it stood: hard to see, but no proof of another view
      const by = r.say === 'moved' && !other ? r : p; if (stays(i)) fresh(i, M, by); else if (clash && (other || same_(p))) leave(x, true); else { if (M && atEnd(x, r)) { fresh(i, M, by); x.only = true } else { leave(x, !M); x.alone = true; x.odd = M ? Look.far(M, W, H) : null } }          // nothing else was filmed from there
    }
    // An unclear episode is asked again when all places are known: it belongs to the place before or after it if the clear episodes there say "the same" and hardly one says "moved", in both directions. Unclear ones that look alike are asked together.
    for (let i = 1; i < same.length; i++) { if (!same[i].unsure || same[i].torn || same[i].asked) continue; const U = [same[i]]; for (let j = i + 1; same[j]?.unsure && !same[j].torn && firm(U.at(-1).bg, same[j].bg) && firm(same[j].bg, U.at(-1).bg); j++) U.push(same[j])
      const a = same.slice(0, i).filter(z => !z.skip).slice(-4), b = same.slice(same.indexOf(U.at(-1)) + 1).filter(z => !z.skip).slice(0, 4), near = [...a.reverse().filter(z => z.seg === a[0].seg), ...b.filter(z => z.seg === b[0].seg)], votes = new Map
      for (const x of U) { x.asked = true; for (const z of near) { const v = votes.get(z.seg) || votes.set(z.seg, { yes: 0, no: 0, by: new Map }).get(z.seg), q = Look.compare(z.bg, x.bg); for (const c of [q, Look.compare(x.bg, z.bg)]) same_(c) ? v.yes++ : c.say === 'moved' && v.no++; if (same_(q) && (!v.by.has(x) || q.firm && !v.by.get(x)[1].firm)) v.by.set(x, [z, q]) } }
      const hit = [...votes].filter(([, v]) => v.yes >= 3 * U.length && v.no <= .1 * v.yes && v.by.size === U.length).sort((a, b) => b[1].yes - a[1].yes)[0]; if (!hit) continue
      for (const x of U) { const [z, q] = hit[1].by.get(x); x.M = Look.then(z.M, q.M); x.seg = z.seg; x.skip = x.unsure = false } }
    out.segs.forEach((g, k) => { g.from = same.findIndex(z => z.seg === k); g.to = same.findLastIndex(z => z.seg === k) })
    for (const x of same) if (x.M) x.px = Look.far(x.M, W, H)
    for (let i = 0; i + 1 < same.length; i++) { const a = same[i], b = same.slice(i + 1).find(z => !z.skip); if (a.skip || !b) continue; if (a.seg !== b.seg) { const lost = out.segs[b.seg].lost, only = !!b.only; let M = lost ? null : Look.then(Look.undo(a.M), b.M)
      // the amount: small errors of many episodes add up in a.M, so for a small step the two pictures beside it are asked directly
      const d = M ? Look.far(M, W, H) : 0; if (d >= 2.5 && d < 25) { const q = Look.compare(a.bg, b.bg); if (q.say === 'moved' && !q.doubt && q.px >= 2.5 && q.px < 25 && Look.far(Look.then(Look.undo(M), q.M), W, H) > 1.5) M = q.M }
      out.steps.push({ a, b, M, px: M ? Look.far(M, W, H) : null, lost, only, by: out.segs[b.seg].by }) } }
    // A move during an episode and the step from the episode before it to the one after it are one and the same event.
    for (const s of out.steps) { const at = x => same.indexOf(x), I = out.inside.filter(i => at(i.x) > at(s.a) && at(i.x) < at(s.b)); if (!I.length) continue; const n = x => all.findIndex(e => e.n === x.n)
      if (!s.lost && s.px < 2.5) { out.inside = out.inside.filter(i => !I.includes(i)); for (const { x } of I) Object.assign(x, { during: false, skip: false, M: s.a.M, seg: s.a.seg, px: s.a.px }); continue }          // too little to be called a move
      if (out.split) { const x = I[0].x, e = all[n(x)]; s.from = s.to = Math.floor(x.n + 1e-9) + Math.max(1, Math.round((e.sub?.[0] || 0) + I[0].t)) / 1e5; out.inside = out.inside.filter(i => !I.includes(i)); continue }          // one long run: only the time counts
      const dark = new Set(same.filter(x => x.skip).map(x => x.n)), clear = e => !dark.has(e.n); s.inside = I; s.from = all.slice(0, n(I[0].x)).findLast(clear).n; s.to = all.slice(n(I.at(-1).x) + 1).find(clear).n; if (I.length === 1 && s.M) Object.assign(I[0], { M: s.M, px: s.px }) }
    let most = 0; const ok = same.filter(x => x.M); for (const a of ok) for (const b of ok) { if (out.segs[a.seg].isle !== out.segs[b.seg].isle) continue; const d = Look.far(Look.then(Look.undo(a.M), b.M), W, H); if (d > most) most = d }
    // The largest distance must also show when its two episodes are laid side by side; small errors of many steps could add up otherwise.
    if (!out.steps.some(x => x.lost || x.px >= 2.5) && most >= 2.5) { let p = null, w = 0; for (const a of ok) for (const b of ok) if (b.n > a.n) { const d = Look.far(Look.then(Look.undo(a.M), b.M), W, H); if (d > w) { w = d; p = [a, b] } } const r = Look.compare(p[0].bg, p[1].bg); out.crept = r.say === 'moved' && r.px > .5 * most && !r.doubt; out.far = p; if (!out.crept) most = Math.min(most, Math.max(r.say === 'same' ? r.px : 0, 2.4)) }
    out.most = Math.max(most, ...out.inside.map(x => x.px)); out.skipped = same.filter(x => x.alone).length; if (out.skipped > .3 * same.length || out.steps.length && out.skipped + same.filter(x => x.vague).length > .2 * same.length && out.skipped > 2 || same.filter(x => x.restless && !x.during).length > .25 * same.length || out.steps.filter(x => x.lost).length > 2 || out.steps.length > 3 && out.steps.length > .25 * same.length) out.kind = 'restless'; out.W = W; out.H = H; return out
  }
  /** Between which two neighbouring episodes did it happen? Looks at episodes in the middle until they are neighbours. */
  async function pin(set, cam, out, step) {
    if (step.from != null) return step
    let a = step.a, b = step.b; const dark = new Set(out.looks.filter(x => x.unsure || x.during).map(x => x.n)), all = pieces(set).filter(e => !dark.has(e.n)), at = n => all.findIndex(e => e.n === n), sa = out.segs[a.seg].ref, sb = out.segs[b.seg].ref
    for (let k = 0; k < 9 && at(b.n) - at(a.n) > 1; k++) {
      const x = await look(set, cam, all[at(a.n) + at(b.n) >> 1]).catch(() => null); if (!x) break
      const p = Look.compare(sa, x.bg), q = Look.compare(sb, x.bg), da = p.say === 'unsure' ? 1e3 : p.px, db = q.say === 'unsure' ? 1e3 : q.px; if (da === db) break
      if (da < db) a = { ...a, n: x.n } ; else b = { ...b, n: x.n } }
    step.from = a.n; step.to = b.n; return step
  }
  /** The first picture of an episode in colour, for the eye; end: the last one. */
  async function still(set, cam, n, end = false, most = 1280) {
    const e = pieces(set).find(e => e.n === n) || pieces(set)[0], f = film(set, e, cam), reel = await set.reel(f.file), [{ img }] = await Film.frames(reel, [f.from + PLACES[end ? 6 : 0] * (f.to - f.from)], f.from, f.to)
    const k = Math.min(1, most / Math.max(img.codedWidth, img.codedHeight)), c = document.createElement('canvas'); c.width = Math.round(img.codedWidth * k); c.height = Math.round(img.codedHeight * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); img.close(); return c
  }
  /** A picture against all places of a recording -> the nearest place and the move from there to the picture */
  function nearest(out, pic) {
    let top = null; const ask = (s, i, ref, M) => { if (ref.w !== pic.w || ref.h !== pic.h) return; let r = Look.compare(ref, pic); if (!(r.firm || r.say === 'moved' || r.say === 'same' && r.calm >= .3)) return; if (M) { M = Look.then(M, r.M); r = { ...r, ...Look.parts(M), M, px: Look.far(M, pic.w, pic.h) } } if (!top || r.px < top.r.px) top = { place: i, r } }
    out.segs.forEach((s, i) => ask(s, i, s.ref)); if (top) return top
    // The table may look quite different after many episodes, though the camera never moved: ask the last episode of every place too.
    out.segs.forEach((s, i) => { const x = out.looks[s.to]; ask(s, i, x.bg, Look.then(Look.undo(s.M), x.M)) }); return top
  }
  /** Another recording (today's run) against the places of this one. -> [{n, place, r}] */
  async function against(out, set, cam, max = 10, tell = () => { }) {
    const n = set.eps.length, m = Math.min(max, n), pick = Array.from({ length: m }, (_, i) => set.eps[m > 1 ? Math.round(i * (n - 1) / (m - 1)) : 0]), L = []; let k = 0
    await pool(pick, 8, async (e, i) => { const x = await look(set, cam, e).catch(() => null); if (x) L[i] = { n: e.n, x, ...nearest(out, x.bg) }; tell(++k, m, x?.pic) }); return L.filter(Boolean)
  }
  return { pieces, grey, small, look, pool, camera, pin, still, nearest, against, PLACES }
})()
