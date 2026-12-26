/* what-moved: does this camera ride on the arm? The recording knows how the arm moved; a picture that changes nearly everywhere, nearly every time the arm moves, comes from a camera on the arm. (MIT)
   A camera that stands sees the arm pass by: most parts of its picture are back to what they were as soon as the arm has gone. */
const Ride = (() => {
  const GX = 16, GY = 12, N = GX * GY
  /** the picture as 16 x 12 fields: how bright each is, and how much edge it holds */
  function fields(p) {
    const v = new Float32Array(N), e = new Float32Array(N), bw = p.w / GX, bh = p.h / GY, { w, g } = p
    for (let b = 0; b < GY; b++) for (let a = 0; a < GX; a++) {
      let s = 0, t = 0, n = 0
      for (let y = Math.floor(b * bh) + 1; y < (b + 1) * bh - 1; y += 2) for (let x = Math.floor(a * bw) + 1; x < (a + 1) * bw - 1; x += 2) { const i = y * w + x; s += g[i]; t += Math.hypot(g[i + 1] - g[i - 1], g[i + w] - g[i - w]); n++ }
      v[b * GX + a] = s / n; e[b * GX + a] = t / n
    }
    return [v, e]
  }
  /** The light may have changed between two pictures: the gain and offset that explain most fields. */
  function light(A, B) {
    let best = null
    for (const first of [1, .9, 1.1, .8, 1.2]) {
      let a = first, b = Array.from(B, (v, i) => v - a * A[i]).sort((x, y) => x - y)[N >> 1]
      for (let k = 0; k < 14; k++) {
        const c = Math.max(1, 8 * .75 ** k); let W = .001, X = 0, Y = 0, XX = 0, XY = 0
        for (let i = 0; i < N; i++) { const w = 1 / (1 + ((B[i] - a * A[i] - b) / c) ** 2) ** 2; W += w; X += w * A[i]; Y += w * B[i]; XX += w * A[i] * A[i]; XY += w * A[i] * B[i] }
        a = Math.max(.6, Math.min(1.6, (W * XY - X * Y + 30 * W) / (W * XX - X * X + 30 * W))); b = (Y - a * X) / W
      }
      let s = 0; for (let i = 0; i < N; i++) if (Math.abs(B[i] - a * A[i] - b) < 1.5) s++
      if (!best || s > best[2]) best = [a, b, s]
    }
    return best
  }
  const quantile = (a, q) => { const s = Array.from(a).sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(q * s.length))] }
  /** E: [{shots: seven pictures, q: seven lists of joint readings}], one per episode -> {tied, half, free, pairs} or null when there is too little to tell.
      tied: share of the picture that changes in more than half of the arm's bigger moves; half: how often the middle field changes; free: share that hardly ever changes */
  function measure(E, names = []) {
    if (E.length < 5) return null
    const n = E[0].q[0].length, all = E.flatMap(e => e.q), lo = [], hi = [], use = []; let grip = Array.from({ length: n }, (_, i) => names.length === n && /grip/i.test(names[i])); if (!grip.some(Boolean)) grip[n - 1] = n > 5       // opening the gripper is not moving the arm
    for (let i = 0; i < n; i++) { const c = all.map(q => q[i]); lo[i] = quantile(c, .02); hi[i] = quantile(c, .98); use[i] = !grip[i] && hi[i] - lo[i] > 1e-3 * Math.max(1, Math.abs(hi[i]), Math.abs(lo[i])) }
    if (!use.some(Boolean)) return null
    const P = []
    for (const { shots, q } of E) { const F = shots.map(fields); for (let i = 0; i < shots.length; i++) for (let j = i + 1; j < shots.length; j++) { let d = 0; for (let k = 0; k < n; k++) if (use[k]) d = Math.max(d, Math.abs(q[i][k] - q[j][k]) / (hi[k] - lo[k])); P.push({ d, A: F[i], B: F[j] }) } }
    const far = quantile(P.map(p => p.d), .4), hits = new Float32Array(N); let pairs = 0
    for (const { d, A, B } of P) { if (d <= far || d < .05) continue; pairs++; const [a, b] = light(A[0], B[0])
      for (let i = 0; i < N; i++) if (Math.abs(B[0][i] - a * A[0][i] - b) > 3 || Math.abs(B[1][i] - a * A[1][i]) > .35 * Math.max(3, A[1][i] + B[1][i])) hits[i]++ }
    if (pairs < 25) return null
    const f = hits.map(x => x / pairs), share = t => f.reduce((s, x) => s + t(x), 0) / N
    return { tied: share(x => x > .5), half: quantile(f, .5), free: share(x => x < .25), pairs }
  }
  /** 'rides' | 'stands' | null (cannot tell from this) */
  const verdict = m => !m ? null : m.tied >= .78 && m.half >= .7 ? 'rides' : m.half <= .3 && m.free >= .45 && m.tied <= .35 ? 'stands' : null
  return { measure, verdict }
})()
