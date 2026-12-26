/* what-moved: the two pictures and the seam between them. Left of the seam is then, right of it is now. A magnifier rides on the seam and shows whether the lines meet. (MIT) */
const $ = q => document.querySelector(q), el = (t, a = {}, ...k) => { const e = document.createElement(t); for (const [n, v] of Object.entries(a)) n === 'html' ? e.innerHTML = v : n.startsWith('on') ? e.addEventListener(n.slice(2), v) : e.setAttribute(n, v); e.append(...k); return e }
const Stage = (() => {
  const box = $('#stage'), pic = $('#pic'), then = $('#then'), now = $('#now'), lines = $('#lines'), loupe = $('#loupe'), arrow = $('#arrow')
  let at = { x: .5, y: .5 }, mode = 'seam', clock = 0, held = false, sources = [null, null], stale = true
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim()

  /** draws a picture into one of the two halves; the picture may be a canvas, an image, a video or a decoded frame */
  function put(c, img, w = img.width || img.videoWidth || img.codedWidth, h = img.height || img.videoHeight || img.codedHeight) { if (c.width !== w || c.height !== h) { c.width = w; c.height = h } c.getContext('2d').drawImage(img, 0, 0, w, h); stale = true }
  function show(a, b, { left, right, spot = null, live = false } = {}) {
    sources = [a, b]; if (a) put(then, a); if (b) put(now, b, live ? then.width : undefined, live ? then.height : undefined); else { now.width = then.width; now.height = then.height }
    pic.style.setProperty('--ratio', then.width / then.height); box.classList.toggle('one', !b); if (left != null) $('#left').textContent = left; if (right != null) $('#right').textContent = right
    if (spot) move(spot.x, spot.y); else paint()
  }
  function move(x, y) { at = { x: Math.max(0, Math.min(1, x)), y: Math.max(.02, Math.min(.98, y)) }; pic.style.setProperty('--x', at.x * 100 + '%'); pic.style.setProperty('--y', at.y * 100 + '%'); loupe.setAttribute('aria-valuenow', Math.round(at.x * 100)); paint() }

  // the magnifier: the same spot of both pictures, three times as large
  function paint() {
    const D = Math.round(loupe.clientWidth * Math.min(2, devicePixelRatio || 1)); if (!D || box.classList.contains('one')) return; if (loupe.width !== D) loupe.width = loupe.height = D
    const x = loupe.getContext('2d'), zoom = 3, k = pic.clientWidth ? loupe.clientWidth / pic.clientWidth / zoom : .05; x.fillStyle = '#111'; x.fillRect(0, 0, D, D)
    for (const [c, side] of [[then, 0], [now, 1]]) { x.save(); x.beginPath(); x.rect(side ? D / 2 : 0, 0, D / 2, D); x.clip(); x.drawImage(c, (at.x - k / 2) * c.width, at.y * c.height - k / 2 * c.width, k * c.width, k * c.width, 0, 0, D, D); x.restore() }
    x.fillStyle = '#fff'; x.fillRect(D / 2 - D / 140, 0, D / 70, D)
  }

  // the outlines of both pictures on top of each other: where they meet there is one line, where they do not there are two, in two colours
  function outline() {
    const [a, b] = [then, now].map(c => Scan.grey(c, c.width, c.height)), { w, h } = a; if (lines.width !== w || lines.height !== h) { lines.width = w; lines.height = h }
    const x = lines.getContext('2d'), d = x.createImageData(w, h), rgb = n => { const v = parseInt(css(n).slice(1), 16); return [v >> 16, v >> 8 & 255, v & 255] }, P = rgb('--paper'), A = rgb('--then'), B = rgb('--now'), dark = P[0] < 128
    const edge = (p, i) => Math.min(1, Math.max(0, Math.hypot(p.g[i + 1] - p.g[i - 1], p.g[i + w] - p.g[i - w]) - 10) / 45)
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const k = j * w + i, o = 4 * k, m = i && j && i < w - 1 && j < h - 1, p = m ? edge(a, k) : 0, q = m && b.w === w && b.h === h ? edge(b, k) : 0
      for (let c = 0; c < 3; c++) d.data[o + c] = dark ? Math.min(255, P[c] + p * (A[c] - P[c]) + q * (B[c] - P[c])) : P[c] * (1 - p + p * A[c] / 255) * (1 - q + q * B[c] / 255); d.data[o + 3] = 255 }
    x.putImageData(d, 0, 0); stale = false
  }
  function look(m) {
    mode = m; clearInterval(clock); clock = 0; box.dataset.mode = m; box.classList.remove('flip'); document.querySelectorAll('#modes button').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === m))
    if (m === 'lines') outline(); if (m === 'blink') clock = setInterval(() => box.classList.toggle('flip'), 650); if (m === 'seam') paint()
  }
  /** a new picture from the live camera */
  function live(img) { put(now, img, then.width, then.height); if (mode === 'lines') outline(); else if (mode === 'seam') paint() }

  // dragging: the seam follows the finger, the magnifier too
  const to = e => { const r = pic.getBoundingClientRect(); move((e.clientX - r.left) / r.width, e.target === loupe || e.pointerType === 'mouse' ? (e.clientY - r.top) / r.height : at.y) }
  pic.addEventListener('pointerdown', e => { if (mode !== 'seam' || box.classList.contains('one') || e.button) return; held = true; pic.setPointerCapture(e.pointerId); to(e.pointerType === 'mouse' ? e : { ...pos(e), target: e.target }) })
  const pos = e => ({ clientX: e.clientX, clientY: e.clientY, pointerType: e.pointerType })
  pic.addEventListener('pointermove', e => { if (held) to({ ...pos(e), target: loupe }) }); for (const n of ['pointerup', 'pointercancel']) pic.addEventListener(n, () => held = false)
  loupe.addEventListener('keydown', e => { const s = e.shiftKey ? .1 : .02, d = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, -s], ArrowDown: [0, s] }[e.key]; if (d) { e.preventDefault(); move(at.x + d[0], at.y + d[1]) } })
  new ResizeObserver(paint).observe(pic); document.querySelectorAll('#modes button').forEach(b => b.onclick = () => look(b.dataset.mode))
  matchMedia('(prefers-color-scheme:dark)').addEventListener?.('change', () => mode === 'lines' && outline())

  const TURN = { left: 180, right: 0, up: -90, down: 90 }, SHAPE = { straight: 'M12 50h70M56 22l28 28-28 28', near: 'M50 14v28M36 30l14 14 14-14M50 86V58M36 70l14-14 14 14', back: 'M50 42V14M36 28l14-14 14 14M50 58v28M36 72l14 14 14-14', cw: 'M22 66a32 32 0 1 1 28 16M62 66 46 82l18 12', ok: 'M22 54l19 19 38-44' }
  /** what to do with the camera, as a sign one can read from the robot */
  function point(way) { arrow.innerHTML = ''; if (!way) return; const d = SHAPE[way === 'ccw' ? 'cw' : way in TURN ? 'straight' : way], t = way in TURN ? `rotate(${TURN[way]} 50 50)` : way === 'ccw' ? 'matrix(-1 0 0 1 100 0)' : ''; arrow.innerHTML = `<svg viewBox="0 0 100 100"><g transform="${t}" fill="none" stroke-linecap="square" stroke-linejoin="miter"><path d="${d}" stroke="#111" stroke-width="15"/><path d="${d}" stroke="#fff" stroke-width="9"/></g></svg>` }

  /** the picture to take away: the answer, the two pictures with the seam, the magnifier, the numbers */
  function card({ head, text, left, right, off = 0 }) {
    const W = 1200, m = 48, H0 = Math.round((W - 2 * m) * then.height / then.width), c = document.createElement('canvas'), x = c.getContext('2d'), font = getComputedStyle(document.body).fontFamily, ink = '#16181a', PW = W - 2 * m
    const wrap = (t, size, weight, width) => { x.font = `${weight} ${size}px ${font}`; const L = []; let l = ''; for (const w of t.split(' ')) { if (x.measureText(l + ' ' + w).width > width && l) { L.push(l); l = w } else l = l ? l + ' ' + w : w } L.push(l); return L }
    const T = wrap(head, 54, 650, PW), S = wrap(text, 25, 400, PW), y0 = m + T.length * 62 + 14 + S.length * 36 + 22; c.width = W; c.height = y0 + H0 + 92; x.fillStyle = '#e9eae9'; x.fillRect(0, 0, W, c.height)
    x.textBaseline = 'alphabetic'; x.textAlign = 'center'; const seam = m + at.x * PW
    x.fillStyle = ink; x.font = `650 54px ${font}`; T.forEach((l, i) => { for (const side of [0, 1]) { x.save(); x.beginPath(); x.rect(side ? W / 2 : 0, 0, W / 2, y0); x.clip(); x.fillText(l, W / 2, m + 48 + i * 62 + side * off); x.restore() } })
    x.font = `400 25px ${font}`; x.fillStyle = '#4c5256'; S.forEach((l, i) => x.fillText(l, W / 2, m + T.length * 62 + 34 + i * 36))
    x.drawImage(then, m, y0, PW, H0); x.save(); x.beginPath(); x.rect(seam, y0, W, H0); x.clip(); x.drawImage(now, m, y0, PW, H0); x.restore(); x.fillStyle = '#b5124f'; x.fillRect(m, y0 - 6, seam - m, 6); x.fillStyle = '#006f9e'; x.fillRect(seam, y0 - 6, m + PW - seam, 6); x.fillStyle = '#fff'; x.fillRect(seam - 1.5, y0, 3, H0)
    const r = 118, cy = y0 + at.y * H0, z = 3, k = 2 * r / PW / z; x.save(); x.beginPath(); x.arc(seam, cy, r, 0, 7); x.clip(); for (const [q, side] of [[then, 0], [now, 1]]) { x.save(); x.beginPath(); x.rect(side ? seam : seam - r, cy - r, r, 2 * r); x.clip(); x.drawImage(q, (at.x - k / 2) * q.width, at.y * q.height - k / 2 * q.width, k * q.width, k * q.width, seam - r, cy - r, 2 * r, 2 * r); x.restore() } x.fillRect(seam - 1.5, cy - r, 3, 2 * r); x.restore()
    x.lineWidth = 4; x.strokeStyle = '#fff'; x.beginPath(); x.arc(seam, cy, r, 0, 7); x.stroke(); x.lineWidth = 1.5; x.strokeStyle = ink; x.beginPath(); x.arc(seam, cy, r + 2.6, 0, 7); x.stroke()
    x.font = `600 24px ${font}`; x.fillStyle = ink; x.textAlign = 'left'; x.fillText(left, m, y0 + H0 + 40); x.textAlign = 'right'; x.fillText(right, W - m, y0 + H0 + 40); x.font = `400 20px ${font}`; x.fillStyle = '#4c5256'; x.textAlign = 'center'; x.fillText(`What moved? Pixels of a picture 640 wide.${/^https:/.test(location.protocol) ? ' ' + location.host + location.pathname.replace(/index\.html$/, '') : ''}`, W / 2, y0 + H0 + 74)
    return c
  }
  look('seam')
  return { show, move, look, live, point, card, paint, get mode() { return mode }, get at() { return at } }
})()
