/* what-moved: did the camera move between two pictures? Plain JavaScript, no dependencies, runs in a page and in Node. (MIT)
   A picture is {w, h, g: Float32Array} in grey, its longer side 640.
   When a camera moves, EVERYTHING in the picture moves together. When a thing or a person moves, the rest stands still.
   So two stories compete for every little piece of edge: "nothing moved" and "all moved by the same turn, shift and zoom".
   A move M is a 3x3 matrix about the middle of the picture (a perspective move, as a turning camera makes it). */
const Look = (() => {
  const CX = 8, CY = 6, ONE = [1, 0, 0, 0, 1, 0, 0, 0, 1]        // the picture in 48 fields, so that one busy corner cannot decide
  const rng = s => () => ((s = Math.imul(s ^ s >>> 15, 0x2c1b3c6d) + 0x6d2b79f5 | 0, s ^= s >>> 12) >>> 0) / 4294967296

  // ---- moves
  const go = (M, x, y) => { const z = M[6] * x + M[7] * y + M[8]; return [(M[0] * x + M[1] * y + M[2]) / z, (M[3] * x + M[4] * y + M[5]) / z] }
  const norm = M => M.map(v => v / M[8])
  const then = (P, Q) => { const o = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) o.push(Q[3 * i] * P[j] + Q[3 * i + 1] * P[3 + j] + Q[3 * i + 2] * P[6 + j]); return norm(o) }      // first P, then Q
  const undo = M => { const [a, b, c, d, e, f, g, h, i] = M; return norm([e * i - f * h, c * h - b * i, b * f - c * e, f * g - d * i, a * i - c * g, c * d - a * f, d * h - e * g, b * g - a * h, a * e - b * d]) }
  const SPOTS = [[-.35, -.35], [.35, -.35], [0, 0], [-.35, .35], [.35, .35]]
  /** how far a move shifts the picture on average, in pixels */
  const far = (M, w = 640, h = 480) => { let s = 0; for (const [x, y] of SPOTS) { const [u, v] = go(M, x * w, y * h); s += Math.hypot(u - x * w, v - y * h) } return s / 5 }
  /** in words a person can use: shift of the middle, turn in degrees (clockwise on the picture), zoom */
  const parts = M => { const [x0, y0] = go(M, 0, 0), [x1, y1] = go(M, 1, 0), [x2, y2] = go(M, 0, 1), a = x1 - x0, b = y1 - y0, c = x2 - x0, d = y2 - y0; return { dx: x0, dy: y0, turn: Math.atan2(b - c, a + d) * 180 / Math.PI, zoom: Math.sqrt(Math.abs(a * d - b * c)) } }

  // ---- pictures
  function blur(a, w, h, r) {
    const t = new Float32Array(a.length), o = new Float32Array(a.length), n = 2 * r + 1
    for (let y = 0; y < h; y++) { const q = y * w; let s = 0; for (let x = -r; x <= r; x++) s += a[q + Math.min(w - 1, Math.max(0, x))]
      for (let x = 0; x < w; x++) { t[q + x] = s / n; s += a[q + Math.min(w - 1, x + r + 1)] - a[q + Math.max(0, x - r)] } }
    for (let x = 0; x < w; x++) { let s = 0; for (let y = -r; y <= r; y++) s += t[Math.min(h - 1, Math.max(0, y)) * w + x]
      for (let y = 0; y < h; y++) { o[y * w + x] = s / n; s += t[Math.min(h - 1, y + r + 1) * w + x] - t[Math.max(0, y - r) * w + x] } }
    return o
  }
  function half(p, n = 2) { const w = p.w / n | 0, h = p.h / n | 0, g = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) s += p.g[(y * n + j) * p.w + x * n + i]; g[y * w + x] = s / n / n } return { w, h, g } }
  const PAIRS = (() => { const r = rng(7), o = new Int8Array(1024), n = () => Math.max(-14, Math.min(14, Math.round((r() + r() + r() - 1.5) * 13))); for (let i = 0; i < 1024; i++) o[i] = n(); return o })()

  /** Edges and corners of a picture; kept with the picture, because it is compared many times. */
  function prepare(p) {
    if (p.ready) return p.ready
    const W = p.w, H0 = p.h, fine = blur(p.g, W, H0, 1), G = 16, E = []
    for (let by = 0; by < H0 / G; by++) for (let bx = 0; bx < W / G; bx++) { let top = 0, X = 0, Y = 0           // in every little block the point with the strongest edge
      for (let y = Math.max(12, by * G); y < Math.min(H0 - 12, by * G + G); y += 2) for (let x = Math.max(12, bx * G); x < Math.min(W - 12, bx * G + G); x += 2) { const i = y * W + x, d = Math.abs(fine[i + 2] - fine[i - 2]) + Math.abs(fine[i + 2 * W] - fine[i - 2 * W]); if (d > top) { top = d; X = x; Y = y } }
      if (top < 7) continue
      let a = 0, b = 0, c = 0; for (let y = -5; y <= 5; y++) for (let x = -5; x <= 5; x++) { const i = (Y + y) * W + X + x, u = fine[i + 1] - fine[i - 1], v = fine[i + W] - fine[i - W]; a += u * u; b += v * v; c += u * v }
      const t = Math.atan2(2 * c, a - b) / 2, d = Math.hypot(a - b, 2 * c); E.push({ x: X, y: Y, nx: Math.cos(t), ny: Math.sin(t), both: (a + b - d) / (a + b + d) > .12, top, f: (Y * CY / H0 | 0) * CX + (X * CX / W | 0) }) }
    // every part of the picture gets the same number of votes, or one box full of pattern would outvote the whole room
    { const per = new Map; E.sort((a, b) => b.top - a.top); for (const e of E) per.set(e.f, (per.get(e.f) || 0) + 1 <= 9 ? (e.keep = true, (per.get(e.f) || 0) + 1) : 9); let k = 0; for (const e of E) if (e.keep) E[k++] = e; E.length = k }
    // corners with a short description of their surroundings, to find big moves
    const Q = half(p), { w, h } = Q, s = blur(Q.g, w, h, 1), S = blur(blur(Q.g, w, h, 2), w, h, 2), xx = new Float32Array(w * h), yy = xx.slice(), xy = xx.slice(), e = xx.slice()
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x, a = s[i + 1] - s[i - 1], b = s[i + w] - s[i - w]; xx[i] = a * a; yy[i] = b * b; xy[i] = a * b }
    const A = blur(xx, w, h, 2), B = blur(yy, w, h, 2), C = blur(xy, w, h, 2), cells = Array.from({ length: CX * CY }, () => []), m = 16, pts = []
    for (let i = 0; i < e.length; i++) { const d = (A[i] - B[i]) / 2; e[i] = (A[i] + B[i]) / 2 - Math.sqrt(d * d + C[i] * C[i]) }
    for (let y = m; y < h - m; y++) for (let x = m; x < w - m; x++) { const i = y * w + x, v = e[i]; if (v < 6) continue; let top = true; for (let a = -3; a <= 3 && top; a++) for (let b = -3; b <= 3; b++) if (e[i + a * w + b] > v) { top = false; break } if (top) cells[(y * CY / h | 0) * CX + (x * CX / w | 0)].push([v, x, y]) }
    for (const c of cells) { c.sort((a, b) => b[0] - a[0]); pts.push(...c.slice(0, 14)) }
    const D = new Uint32Array(pts.length * 8); pts.forEach(([, x, y], k) => { const i = y * w + x; for (let b = 0; b < 256; b++) if (S[i + PAIRS[4 * b] * w + PAIRS[4 * b + 1]] < S[i + PAIRS[4 * b + 2] * w + PAIRS[4 * b + 3]]) D[k * 8 + (b >> 5)] |= 1 << (b & 31) })
    // a very small picture of the edges alone, for a first guess of plain shifts
    const T = half(p, 8), ed = new Float32Array(T.w * T.h); for (let y = 1; y < T.h - 1; y++) for (let x = 1; x < T.w - 1; x++) { const i = y * T.w + x; ed[i] = Math.min(24, Math.hypot(T.g[i + 1] - T.g[i - 1], T.g[i + T.w] - T.g[i - T.w])) }
    return p.ready = { w: W, h: H0, fine, E, n: pts.length, x: pts.map(q => 2 * q[1]), y: pts.map(q => 2 * q[2]), D, tw: T.w, th: T.h, ed: blur(ed, T.w, T.h, 1) }
  }

  /** likeness (-1..1) of the patch of A around (ax, ay) with the patch of B around (bx, by), which may lie between pixels */
  function like(A, B, ax, ay, bx, by, R) {
    const w = A.w, a = A.fine, b = B.fine, x0 = Math.floor(bx), y0 = Math.floor(by); if (x0 < R || y0 < R || x0 >= B.w - R - 1 || y0 >= B.h - R - 1 || ax < R || ay < R || ax >= w - R || ay >= A.h - R) return -2
    const f = bx - x0, g = by - y0, k0 = (1 - f) * (1 - g), k1 = f * (1 - g), k2 = (1 - f) * g, k3 = f * g; let s = 0, q = 0, t = 0, u = 0, c = 0
    for (let y = -R; y <= R; y++) { let p = (ay + y) * w + ax - R, r = (y0 + y) * w + x0 - R; for (let x = -R; x <= R; x++, p++, r++) { const v = a[p], z = k0 * b[r] + k1 * b[r + 1] + k2 * b[r + w] + k3 * b[r + w + 1]; s += v; q += v * v; t += z; u += z * z; c += v * z } }
    const N = (2 * R + 1) ** 2, va = q - s * s / N, vb = u - t * t / N; return va < N * 2 || vb < N * 1.2 ? -1 : (c - s * t / N) / Math.sqrt(va * vb)
  }
  function solve(H, g) { const n = g.length; for (let i = 0; i < n; i++) { let p = i; for (let r = i + 1; r < n; r++) if (Math.abs(H[r][i]) > Math.abs(H[p][i])) p = r; [H[i], H[p]] = [H[p], H[i]];[g[i], g[p]] = [g[p], g[i]]; if (Math.abs(H[i][i]) < 1e-12) return null; for (let r = i + 1; r < n; r++) { const f = H[r][i] / H[i][i]; for (let c = i; c < n; c++) H[r][c] -= f * H[i][c]; g[r] -= f * g[i] } } for (let i = n - 1; i >= 0; i--) { for (let c = i + 1; c < n; c++) g[i] -= H[i][c] * g[c]; g[i] /= H[i][i] } return g }

  /** Every edge is asked how far it lies from where M puts it, across itself; then M is corrected so that most edges agree. */
  function align(A, B, M, reach) {
    const cx = A.w / 2, cy = A.h / 2, S = A.w / 2, all = A.E
    for (let it = 0; it < reach.length; it++) { const r = reach[it], last = it > reach.length - 3, rows = []
      for (const e of all) { const [u, v] = go(M, e.x - cx, e.y - cy)
        for (let k = 0; k < (e.both ? 2 : 1); k++) { const nx = k ? -e.ny : e.nx, ny = k ? e.nx : e.ny, st = r > 3 ? 1.5 : r > 1.5 ? 1 : .75, n = Math.ceil(r / st), L = []; let b = -1, best = .72
          for (let i = -n; i <= n; i++) { const q = like(A, B, e.x, e.y, u + cx + i * st * nx, v + cy + i * st * ny, 5); L.push(q); if (q > best) { best = q; b = i + n } }
          if (b < 1 || b >= 2 * n) continue; const l = L[b - 1], z = L[b + 1], d = l + z - 2 * best, o = (b - n + (d < -1e-6 ? Math.max(-.5, Math.min(.5, (l - z) / (2 * d))) : 0)) * st
          rows.push([u / S, v / S, nx, ny, o, best]) } }
      if (rows.length < 10) return null
      const J = rows.map(([X, Y, nx, ny]) => [nx, nx * X, nx * Y, ny, ny * X, ny * Y, (nx * X + ny * Y) * X, (nx * X + ny * Y) * Y]); let a = new Array(8).fill(0)
      for (let k = 0, c = Math.max(1, r / 1.5); k < 10; k++, c = Math.max(last ? .6 : 1, c * .75)) {
        const H = Array.from({ length: 8 }, () => new Array(8).fill(0)), g = new Array(8).fill(0); let sum = 0
        rows.forEach((q, i) => { let e = q[4]; const j = J[i]; for (let c = 0; c < 8; c++) e -= j[c] * a[c]; const w = (q[5] - .6) / (1 + (e / c) ** 2) ** 2; sum += w; for (let s = 0; s < 8; s++) { g[s] += w * j[s] * q[4]; for (let t = 0; t < 8; t++) H[s][t] += w * j[s] * j[t] } })
        // What a camera can do: shift, turn and zoom freely; keystone only as far as a turn of this size makes it (a lens about as long as the picture is wide), slant only a little.
        const pen = (v, goal, sd) => { const k = .3 / (sd * sd); for (let s = 0; s < 8; s++) { g[s] += k * v[s] * goal; for (let t = 0; t < 8; t++) H[s][t] += k * v[s] * v[t] } }, d = Math.hypot(M[2], M[5])
        pen([-.14, 0, 0, 0, 0, 0, 1, 0], .14 * M[2] + M[6] * S * S, .1 * d + .15); pen([0, 0, 0, -.14, 0, 0, 0, 1], .14 * M[5] + M[7] * S * S, .1 * d + .15)
        pen([0, 1, 0, 0, 0, -1, 0, 0], -(M[0] - M[4]) * S, .05 * d + .3); pen([0, 0, 1, 0, 1, 0, 0, 0], -(M[1] + M[3]) * S, .05 * d + .3); pen([0, 1, 0, 0, 0, 1, 0, 0], 0, 20); pen([0, 0, 1, 0, -1, 0, 0, 0], 0, 20)
        a = solve(H, g); if (!a) return null }
      const U = [1 + a[1] / S, a[2] / S, a[0], a[4] / S, 1 + a[5] / S, a[3], -a[6] / S / S, -a[7] / S / S, 1]; M = then(M, U)
      const z = parts(M).zoom; if (!(z > .5 && z < 2)) return null }
    return M
  }
  /** 1 when these edges lie all over the picture, little when they sit together in one object */
  const spread = (A, L) => { const n = L.length; if (n < 4) return .1; let x = 0, y = 0, q = 0, r = 0; for (const e of L) { x += e.x; y += e.y; q += e.x * e.x; r += e.y * e.y } return Math.min(1, Math.sqrt(Math.sqrt((q / n - (x / n) ** 2) * (r / n - (y / n) ** 2)) / (.28 * Math.sqrt(A.w * A.h)))) }
  /** the edges that sit where M says: how many, and weighed by how widely they are spread */
  const backs = (A, B, M) => { const L = [], cx = A.w / 2, cy = A.h / 2; for (const e of A.E) { const [u, v] = go(M, e.x - cx, e.y - cy); if (like(A, B, e.x, e.y, u + cx, v + cy, 6) > .85) L.push(e) } return [L.length, L.length * spread(A, L)] }

  const bits = v => { v -= v >>> 1 & 0x55555555; v = (v & 0x33333333) + (v >>> 2 & 0x33333333); return Math.imul(v + (v >>> 4) & 0x0f0f0f0f, 0x01010101) >>> 24 }
  const dist = (A, i, B, j) => { let s = 0; for (let k = 0; k < 8; k++) s += bits(A[i * 8 + k] ^ B[j * 8 + k]); return s }
  /** a first guess for big moves: corners that look alike, and the shift, turn and zoom most of them agree on */
  function guess(A, B) {
    const cx = A.w / 2, cy = A.h / 2, pairs = [], first = new Int32Array(A.n).fill(-1), back = new Int32Array(B.n), bd = new Int32Array(B.n).fill(999), away = (i, j) => (B.x[i] - B.x[j]) ** 2 + (B.y[i] - B.y[j]) ** 2 > 64
    for (let i = 0; i < A.n; i++) { let d1 = 999, d2 = 999, j1 = -1
      for (let j = 0; j < B.n; j++) { const d = dist(A.D, i, B.D, j); if (d < d1) { if (j1 >= 0 && away(j, j1)) d2 = d1; d1 = d; j1 = j } else if (d < d2 && away(j, j1)) d2 = d; if (d < bd[j]) { bd[j] = d; back[j] = i } }
      if (d1 < 70 && d1 < .88 * d2) first[i] = j1 }
    for (let i = 0; i < A.n; i++) if (first[i] >= 0 && back[first[i]] === i) pairs.push([A.x[i] - cx, A.y[i] - cy, B.x[first[i]] - cx, B.y[first[i]] - cy])
    if (pairs.length < 6) return null
    const r = rng(11); let best = null, most = 5
    for (let k = 0; k < 900; k++) { const p = pairs[r() * pairs.length | 0], q = pairs[r() * pairs.length | 0], x = q[0] - p[0], y = q[1] - p[1], s = x * x + y * y; if (s < 2500) continue
      const u = q[2] - p[2], v = q[3] - p[3], a = (x * u + y * v) / s, b = (x * v - y * u) / s, z = Math.hypot(a, b); if (z < .6 || z > 1.67 || Math.abs(Math.atan2(b, a)) > .6) continue
      const c = p[2] - a * p[0] + b * p[1], d = p[3] - b * p[0] - a * p[1]; let n = 0; for (const t of pairs) if ((a * t[0] - b * t[1] + c - t[2]) ** 2 + (b * t[0] + a * t[1] + d - t[3]) ** 2 < 36) n++
      if (n > most) { most = n; best = [a, -b, c, b, a, d, 0, 0, 1] } }
    return best
  }
  /** a first guess for plain shifts: small pictures of the edges, laid over each other */
  function slide(A, B, r = 14) {
    const w = A.tw, h = A.th; let top = -1, bx = 0, by = 0
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { let c = 0, p = 0, q = 0; for (let y = Math.max(0, -dy); y < Math.min(h, h - dy); y++) for (let x = Math.max(0, -dx), i = y * w + x, j = (y + dy) * w + x + dx; x < Math.min(w, w - dx); x++, i++, j++) { const u = A.ed[i], v = B.ed[j]; c += u * v; p += u * u; q += v * v } const s = c / Math.sqrt(p * q + 1); if (s > top) { top = s; bx = dx; by = dy } }
    return [1, 0, 8 * bx, 0, 1, 8 * by, 0, 0, 1]
  }

  /** The move that takes picture A to picture B. -> {say: 'same' | 'moved' | 'unsure', px, dx, dy, turn, zoom, M, ...}
      firm: it stands still and next to nothing speaks against it */
  function compare(pa, pb) {
    const A = prepare(pa), B = prepare(pb), cx = A.w / 2, cy = A.h / 2, n = A.E.length, size = M => far(M, A.w, A.h), tell = (say, M, more) => ({ say, M, px: size(M), ...parts(M), edges: n, corners: A.n, ...more })
    if (n < 25 || B.E.length < 25) return tell('unsure', ONE, { blank: true })
    const near = align(A, B, ONE, [4, 3, 2, 2, 1.5]), [sn, wn] = near ? backs(A, B, near) : [0, 0]
    if (near && size(near) < 1 && sn >= .5 * n) return tell('same', near, { firm: true, back: sn, es: sn, ea: 0 })
    let M = near || ONE, top = sn, win = wn
    for (const g of [guess(A, B), slide(A, B)]) if (g) { const m = align(A, B, g, [8, 5, 4, 3, 2, 1.5]); if (!m) continue; const [s, w] = backs(A, B, m); if (w > win * 1.1 + 2) { top = s; win = w; M = m } }
    const px = size(M), still = near && size(near) < 2 ? near : ONE
    if (px >= 1 && px < 2.5 && top >= .3 * n) return tell('same', M, { firm: true, back: top, es: top, ea: 0 })          // the same place, measured to a pixel or two
    if (px < 1) return tell(top >= 25 && top >= .15 * n ? 'same' : 'unsure', M, { firm: top >= .25 * n, back: top, es: top, ea: 0 })
    // The vote: which story explains this piece of edge clearly better?
    let es = 0, ea = 0, hs = 0, ha = 0, seen = 0; const Ls = [], La = []; const Fs = new Set, Fa = new Set, reach = px < 3 ? 0 : Math.min(3, .06 * px)
    const at = (e, M) => { const [u, v] = go(M, e.x - cx, e.y - cy); let b = like(A, B, e.x, e.y, u + cx, v + cy, 8); if (reach > .4 && b > -2) for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) b = Math.max(b, like(A, B, e.x, e.y, u + cx + i * reach, v + cy + j * reach, 8)); return b }
    for (const e of A.E) { const [u, v] = go(M, e.x - cx, e.y - cy); const du = u - e.x + cx, dv = v - e.y + cy; if ((e.both ? Math.hypot(du, dv) : Math.abs(e.nx * du + e.ny * dv)) < 1 + 2 * reach) continue;        // an edge that slides along itself cannot tell
      const s0 = at(e, still), s1 = at(e, M); if (s0 < -1 || s1 < -1) continue; seen++
      if (s0 > .75 && 1 - s1 > 2 * (1 - s0) + .03) { es++; Ls.push(e); Fs.add(e.f); if (s0 > .93 && 1 - s1 > 3 * (1 - s0) + .05) hs++ } else if (s1 > .75 && 1 - s0 > 2 * (1 - s1) + .03) { ea++; La.push(e); Fa.add(e.f); if (s1 > .93) ha++ } }
    const ws = es * spread(A, Ls), wa = ea * spread(A, La), more = { ws, wa, es, ea, hs, ha, seen, back: top, fields: Fa.size }
    // Things that stand still settle it: after a real move of the camera nothing stands where it stood. An arm, a cloth or a board also "moves together", but the room around it does not.
    if (es >= 8 && Fs.size >= 3 && (hs >= 5 && hs >= .05 * ea && ws > .1 * wa || ws >= .4 * wa || ws >= .25 * wa && hs >= .15 * ha)) { const c = calm(pa, pb); return c >= .1 ? tell('same', still, { ...more, part: true, calm: c, firm: ws >= wa && c >= .2 }) : tell('unsure', M, more) }       // too little of the picture stands where it stood: another view
    if (ea >= 20 && Fa.size >= 6 && ea >= (px > 6 ? .1 : .04) * seen && ws <= .4 * wa && wa >= 12) return tell('moved', M, { ...more, rough: ea < .3 * seen, doubt: ws > .15 * wa })
    return tell('unsure', M, more)
  }
  /** Turned or slid? A turn moves near and far things alike, a slide moves near things more. With a camera that looks over a table the lower part of the picture is near and the upper part far.
      -> how much further the near part is off than the far part [dx, dy], or null */
  function depth(pa, pb, M) {
    const A = prepare(pa), B = prepare(pb), cx = A.w / 2, cy = A.h / 2
    const part = L => { let d = [0, 0], n = 0; for (const r of [9, 5, 3]) { const Q = []
        for (const e of L) { const [u, v] = go(M, e.x - cx, e.y - cy), X = u + cx + d[0], Y = v + cy + d[1]; for (let k = 0; k < (e.both ? 2 : 1); k++) { const nx = k ? -e.ny : e.nx, ny = k ? e.nx : e.ny; let top = .75, o = null; for (let i = -r; i <= r; i++) { const q = like(A, B, e.x, e.y, X + i * nx, Y + i * ny, 5); if (q > top) { top = q; o = i } } if (o !== null && Math.abs(o) < r) Q.push([nx, ny, o]) } }
        if (Q.length < 7) return null; let a = [0, 0]; for (let k = 0; k < 8; k++) { let p = .3, q = 0, s = .3, f = 0, g = 0; n = 0; for (const [x, y, o] of Q) { const w = 1 / (1 + ((o - x * a[0] - y * a[1]) / 1.2) ** 2) ** 2; n += w; p += w * x * x; q += w * x * y; s += w * y * y; f += w * x * o; g += w * y * o } const D = p * s - q * q; a = [(f * s - g * q) / D, (g * p - f * q) / D] } if (n < 4.5) return null; d = [d[0] + a[0], d[1] + a[1]] } return d }
    const Y = A.E.map(e => e.y).sort((a, b) => a - b), q = Y.length, y0 = Y[q * .4 | 0], y1 = Y[q * .6 | 0]; if (q < 40 || Y[q * .8 | 0] - Y[q * .2 | 0] < .14 * A.h) return null
    const lo = part(A.E.filter(e => e.y > y1)), up = part(A.E.filter(e => e.y < y0)); return lo && up ? [lo[0] - up[0], lo[1] - up[1]] : null
  }
  /** The share of the picture that stands where it stood (0..1), field by field. A camera on the arm sees only its own gripper stand still. */
  function calm(pa, pb) { const A = prepare(pa), B = prepare(pb), all = new Map, ok = new Map; for (const e of A.E) { all.set(e.f, (all.get(e.f) || 0) + 1); if (like(A, B, e.x, e.y, e.x, e.y, 6) > .8) ok.set(e.f, (ok.get(e.f) || 0) + 1) } let n = 0, k = 0; for (const [f, c] of all) if (c > 1) { n++; if ((ok.get(f) || 0) >= .3 * c) k++ } return n ? k / n : 0 }
  /** One still picture out of several: the middle value of every pixel, so that whatever passes by disappears. */
  function middle(ps) {
    const n = ps.length, L = ps[0].g.length, g = new Float32Array(L), t = new Float32Array(n)
    for (let i = 0; i < L; i++) { for (let k = 0; k < n; k++) { let v = ps[k].g[i], j = k; while (j && t[j - 1] > v) { t[j] = t[j - 1]; j-- } t[j] = v } g[i] = n & 1 ? t[n >> 1] : (t[n / 2] + t[n / 2 - 1]) / 2 }
    return { w: ps[0].w, h: ps[0].h, g }
  }
  /** Where should a seam be laid so that the break between the two pictures is easy to see? The place where a clear, fairly level edge is off by most. -> {x, y} as shares of the picture, or null */
  function spot(pa, pb, M, wide = .06) {
    const A = prepare(pa), B = prepare(pb), cx = A.w / 2, cy = A.h / 2; let top = 0, at = null
    for (const e of A.E) { const x = e.x / A.w, y = e.y / A.h; if (Math.abs(x - .5) > wide || y < .2 || y > .8) continue
      const [u, v] = go(M, e.x - cx, e.y - cy), nx = Math.abs(e.ny) > Math.abs(e.nx) ? e.nx : -e.ny, ny = Math.abs(e.ny) > Math.abs(e.nx) ? e.ny : e.nx; if (Math.abs(ny) < .8 || !e.both && Math.abs(e.ny) < .8) continue
      if (like(A, B, e.x, e.y, u + cx, v + cy, 6) < .8) continue; const long = Math.min(...[-22, -11, 11, 22].map(t => like(A, A, e.x, e.y, e.x - t * ny, e.y + t * nx, 5))); if (long < .6) continue         // a line that goes on to both sides, not a spot
      const off = Math.abs((nx * (u + cx - e.x) + ny * (v + cy - e.y)) / ny), s = (Math.min(off, 16) + .3) * Math.min(e.top, 60) * long ** 2 * (1 - .5 * Math.abs(y - .55)); if (s > top) { top = s; at = wide < .1 ? { x: .5, y: y + (.5 - x) * A.w * -nx / ny / A.h } : { x, y } } }
    return at || (wide < .3 ? spot(pa, pb, M, .3) : null)          // near the middle if there is such a line, else anywhere
  }
  return { compare, spot, calm, depth, middle, prepare, go, then, undo, far, parts, align, guess, ONE }
})()
if (typeof module !== 'undefined') module.exports = Look
