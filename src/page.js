/* what-moved: the page. (MIT) */
const wrist = k => /wrist|hand|grip/i.test(k)
const EXAMPLE = JSON.parse($('#example').textContent || '{}'); [['then', '#soon0'], ['now', '#soon1']].forEach(([k, q]) => { EXAMPLE[k] = $(q).src.split(',')[1] })
const HF = 'lerobot/svla_so101_pickplace'
let run = 0, shown = null                                  // shown: what is on the page now: {set, late, recs, sel, first, second, own}
const folders = [null, null]

// ---------------------------------------------------------------- the head
/** M: how the picture is off. The right half of the head hangs lower or higher by a little, more when the picture is off by more; 0 makes it whole. */
const hang = (M, px) => { if (!M || !(px >= 2.5)) return 0; const p = Look.parts(M), v = Math.abs(p.dy) >= Math.abs(p.dx) ? p.dy : p.dx; return (v < 0 ? -1 : 1) * Math.min(.2, .05 + px / 220) }
function head(text, off = 0, pre = '') { const h = $('#head'); if (h.dataset.text !== text) { h.dataset.text = text; for (const s of h.children) s.textContent = text } h.style.setProperty('--off', off + 'em'); $('#pre').textContent = pre; $('#pre').hidden = !pre; shown && (shown.off = off) }
const tell = t => { $('#text').textContent = t }
const parts = { ask: '#ask', play: '#play', more: '#more', live: '#livebar', cameras: '#cameras', time: '#time', next: '#next', stage: '#stage', keep: '#keep', modes: '#modes' }
const only = (...names) => { const live = names.includes('live'); document.body.classList.toggle('live', live); document.body.classList.toggle('idle', names.includes('play')); if (!live) document.body.classList.remove('guide'); for (const [n, q] of Object.entries(parts)) $(q).hidden = n === 'ask' ? live : !names.includes(n) }

// ---------------------------------------------------------------- the example that needs no network
const bytes = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)), filesOf = name => { const L = Object.entries(EXAMPLE[name]).map(([p, b]) => { const f = new File([bytes(b)], p.split('/').pop()); f.path = p; return f }); L.name = name === 'desk' ? 'example/desk' : 'example/desk_today'; return L }
const picture = s => new Promise((ok, no) => { const i = new Image; i.onload = () => ok(i); i.onerror = no; i.src = 'data:image/jpeg;base64,' + s })
const toy = { x: 0, y: 0, r: 0, canvas: el('canvas', { width: 640, height: 480 }) }
async function idle() {
  const me = ++run; stopLive(); shown = null; window.report = null; busy(false); only('stage', 'play', 'more'); Stage.look('seam'); fill(0, ''); fill(1, ''); choose('run'); address('')
  head('Does the camera stand where it stood?', .1, 'Your policy worked. Now it does not.'); tell('When somebody pushes the camera by a few pixels, no log says so. This page compares the pictures of your LeRobot recording with today, says how far the camera moved, and helps you to put it back. Nothing is uploaded.')
  if (!EXAMPLE.then) return; const [a, b] = await Promise.all([picture(EXAMPLE.then), picture(EXAMPLE.now)]); if (me !== run) return
  Object.assign(toy, { x: 0, y: 0, r: 0, wide: b, ref: Scan.grey(a), a }); turnToy(null, true)
}
/** the example camera: a cut-out of a wider picture, which shifts and turns as the real picture does when a camera turns by a degree or two */
function turnToy(way, first) {
  const s = { left: ['x', -1], right: ['x', 1], up: ['y', -1], down: ['y', 1], ccw: ['r', -1], cw: ['r', 1] }[way]; if (s) { const r = toy.now, need = r && Look.parts(r.M), left = need ? { x: Math.abs(need.dx), y: Math.abs(need.dy), r: Math.abs(need.turn) }[s[0]] : 9; toy[s[0]] += s[1] * (s[0] === 'r' ? Math.min(.45, Math.max(.15, left)) : Math.min(4, Math.max(1, left))); toy.x = Math.max(-45, Math.min(45, toy.x)); toy.y = Math.max(-45, Math.min(45, toy.y)); toy.r = Math.max(-4, Math.min(4, toy.r)) }
  const x = toy.canvas.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.translate(320, 240); x.rotate(-toy.r * Math.PI / 180); x.translate(-toy.x, -toy.y); x.drawImage(toy.wide, -toy.wide.width / 2, -toy.wide.height / 2)
  const pic = Scan.grey(toy.canvas), r = toy.now = Look.compare(toy.ref, pic), n = Words.next(r, null, 640), fits = r.say !== 'unsure' && r.px < 1.6
  if (first) Stage.show(toy.a, toy.canvas, { left: 'example: recorded', right: 'example: today', spot: Look.spot(toy.ref, pic, r.M) }); else Stage.live(toy.canvas)
  document.querySelectorAll('[data-turn]').forEach(b => b.classList.toggle('hot', !fits && b.dataset.turn === n.way)); $('#play p').textContent = fits ? `It fits, within ${Words.px(Math.max(.1, r.px))} px. With your own camera an arrow leads you in the same way.` : `This is an example, a desk that we rendered. Today’s camera looks ${Words.px(r.px)} px away. Turn it until the lines meet.`
  if (first && window.innerWidth) head($('#head').dataset.text, hang(r.M, r.px), $('#pre').textContent); else head(fits ? 'Now the camera stands where it stood' : 'Does the camera stand where it stood?', fits ? 0 : hang(r.M, r.px), 'Your policy worked. Now it does not.'); window.toy = { px: r.px, fits, way: n.way }
}

// ---------------------------------------------------------------- what is asked
const side = () => document.querySelector('[name=now]:checked').value
function choose(v) { document.querySelector(`[name=now][value=${v}]`).checked = true; asked() }
function fill(i, v) { const f = $(i ? '#second' : '#first'); folders[i] = null; f.readOnly = false; f.value = v; hints() }
function asked() { const live = side() === 'live', s = $('#second'); s.disabled = live; s.placeholder = live ? 'the camera of this computer' : 'user/eval_dataset'; if (live && !folders[1]) s.value = ''; hints() }
function hints() {
  const again = i => [/^example\//.test(folders[i].name) ? 'The example, it is inside this page. ' : 'A folder of this computer. ', el('button', { type: 'button', class: 'link', onclick: () => fill(i, '') }, 'Use a name instead')], open = i => el('button', { type: 'button', class: 'link', onclick: () => pick(i) }, 'open a folder')
  $('#hint1').replaceChildren(...folders[0] ? again(0) : ['A LeRobot dataset on Hugging Face, or ', open(0)])
  $('#hint2').replaceChildren(...side() === 'live' ? ['Plug in the robot’s camera. You are asked before it opens.'] : folders[1] ? again(1) : ['A name, or ', open(1), '. Empty: only the recording is checked.'])
  $('#run').textContent = side() === 'live' ? 'Open camera' : $('#second').value.trim() ? 'Compare' : 'Look'
}
let slot = 0; const pick = i => { slot = i; $('#files').value = ''; $('#files').click() }
function take(i, F) { if (!F.length) return; if (i) choose('run'); folders[i] = F; const name = F.name || (F[0].path || F[0].webkitRelativePath || '').split('/')[0] || 'folder', f = $(i ? '#second' : '#first'); F.name = name; f.value = name; f.readOnly = true; hints() }
$('#files').onchange = e => take(slot, [...e.target.files]); $('#second').oninput = hints; for (const r of document.querySelectorAll('[name=now]')) r.onchange = asked
// a folder dropped on the left half is the recording, on the right half it is today
const half = e => +(innerWidth > 720 ? e.clientX > innerWidth / 2 : !!folders[0])
async function walk(entry, path = '') { if (entry.isFile) return new Promise((ok, no) => entry.file(f => { f.path = path + f.name; ok([f]) }, no)); const r = entry.createReader(), L = []; for (;;) { const k = await new Promise((ok, no) => r.readEntries(ok, no)); if (!k.length) break; L.push(...k) } return (await Promise.all(L.map(x => walk(x, path + entry.name + '/')))).flat() }
addEventListener('dragover', e => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; document.body.classList.add('drop') }); addEventListener('dragleave', e => { if (!e.relatedTarget) document.body.classList.remove('drop') })
addEventListener('drop', async e => { e.preventDefault(); document.body.classList.remove('drop'); const i = half(e), x = [...e.dataTransfer.items].map(q => q.webkitGetAsEntry?.()).find(q => q?.isDirectory); if (x) take(i, await walk(x)) })

/** the address after # names what is shown, so that it can be sent to somebody; inside a Hugging Face Space the page around it is told too */
function address(h) { history.replaceState(null, '', h || location.pathname + location.search); if (parent !== window && /\.hf\.space$/.test(location.hostname)) parent.postMessage({ hash: h || '' }, 'https://huggingface.co') }
const HASH = (a, b) => '#' + [a, b].filter(Boolean).join('+')
$('#ask').onsubmit = e => {
  e.preventDefault(); if ($('#ask').classList.contains('busy')) { const keep = [$('#first').value, $('#second').value], F = folders.slice(), v = side(); idle(); return [0, 1].forEach(i => F[i] ? take(i, F[i]) : fill(i, keep[i])) || choose(v) }          // stop, and keep what was typed
  const F = $('#first'), S = $('#second'), live = side() === 'live', A = folders[0] ? { id: folders[0] } : Words.name(F.value), B = live ? { id: 'live' } : folders[1] ? { id: folders[1] } : S.value.trim() ? Words.name(S.value) : { id: null }, a = A.id, b = B.id
  for (const [f, v] of [[F, A], [S, B]]) if (v.id === undefined) { f.focus(); head('Which recording?', .08); only(); return tell(v.why || 'Type the name of the recording you trained on, in the form owner/name, or open its folder.') }
  if (!folders[0]) F.value = a; if (b && !live && !folders[1]) S.value = b
  address(typeof a === 'string' && (!b || typeof b === 'string') ? HASH(a, live ? null : b) : ''); look(a, b)
}
$('#own').onclick = () => { address('#example'); example() }; $('#hub').onclick = () => { fill(0, HF); fill(1, ''); choose('run'); $('#ask').requestSubmit() }; $('#home').onclick = e => { e.preventDefault(); idle(); scrollTo(0, 0) }
const example = () => { take(0, filesOf('desk')); take(1, filesOf('desk_today')); return look(folders[0], folders[1]) }
document.querySelectorAll('[data-fold]').forEach(b => b.onclick = () => { const d = $('#' + b.dataset.fold); d.open = true; d.scrollIntoView({ behavior: 'smooth', block: 'center' }) })

// ---------------------------------------------------------------- looking
function busy(on) { $('#ask').classList.toggle('busy', on); $('#stage').classList.toggle('busy', on); if (on) $('#run').textContent = 'Stop'; else hints() }
/** while the pictures come in, the seam is the progress: left of it the newest picture, right of it nothing yet */
function progress(pic, share, right) { if (!pic) return Stage.move(share, .5); const [a, b] = right ? [progress.last || pic, pic] : [pic, blankLike(pic)]; if (!right) progress.last = pic; Stage.show(a, b, { left: right ? 'recorded' : '', right: right ? 'today' : '' }); Stage.move(share, .5) }
const blankLike = p => { const c = el('canvas', { width: p.width, height: p.height }), x = c.getContext('2d'); x.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--paper'); x.fillRect(0, 0, c.width, c.height); return c }

async function examine(set, late, c, me, stands, step) {
  const name = c.name, rec = { c, name, report: { camera: name } }
  try { rec.o = await Scan.camera(set, c.key, { stands, tell: (i, m, pic) => { if (me !== run) throw Error('stopped'); head(`Looking at “${name}”`); tell(`Episode ${i} of ${m}${m < set.eps.length ? ` (${set.eps.length} in all)` : ''}`); progress(pic, step(i / m * (late ? .7 : 1))) } }) } catch (e) { if (me !== run) throw e; rec.error = e; Object.assign(rec.report, { state: 'unread', short: 'could not be read', text: e.message }); return rec }
  const o = rec.o; if (me !== run) throw Error('stopped')
  if (o.kind === 'fixed') { tell('Finding the exact episode'); for (const s of o.steps) if (s.lost || s.px >= 2.5) await Scan.pin(set, c.key, o, s) } if (me !== run) throw Error('stopped')
  const w = rec.w = Words.camera(name, o); Object.assign(rec.report, w); delete rec.report.times; if (o.kind !== 'fixed') return rec
  places(o); Object.assign(rec.report, { places: o.places.map(p => ({ place: p.name, from: o.split ? Words.num(p.from) : p.from, to: o.split ? Words.num(p.to) : p.to, px: p.px == null ? null : +p.px.toFixed(1) })), largest: +o.most.toFixed(1) })
  if (!o.split) { const u = sort(set, [rec]).unsure.filter(n => !o.missing.includes(n)); if (u.length) rec.report.unsure = u }          // also those between two places that nobody looked at
  if (late) await compare(set, rec, late, me, step); return rec
}
/** today's run against one camera of the recording */
async function compare(set, rec, late, me, step) {
  const { o, c, name } = rec; let lc = late.cams.find(x => x.key === c.key), as = ''
  if (!lc) { const free = late.cams.filter(x => !x.depth && !wrist(x.name) && !set.cams.some(k => k.key === x.key)); let top = -1          // no camera of this name today: perhaps it has another name now
    for (const x of free) { const K = await Scan.against(o, late, x.key, 4), n = K.filter(q => q.r).length; if (me !== run) throw Error('stopped'); if (n > top) { top = n; lc = x } } if (!lc) return; as = ` Today this camera is called “${lc.name}”.` }
  const seen = (i, m, pic) => { if (me !== run) throw Error('stopped'); tell(`Today’s run, episode ${i} of ${m}`); progress(pic, step(.7 + .3 * i / m), true) }, L = await Scan.against(o, late, lc.key, 10, seen); if (me !== run) throw Error('stopped'); if (!L.length) return
  let now = { L, ...Words.today(name, L, o), cam: lc, n: L[L.length >> 1].n }; now.text += as
  // Not to be found, or very far off? Perhaps two cameras have changed places, or the computer has numbered them the other way round.
  if (!as && (now.state === 'lost' || now.state === 'moved' && now.px > 25)) for (const q of late.cams.filter(x => x.key !== lc.key && !x.depth)) {
    const K = await Scan.against(o, late, q.key, 6), hit = K.filter(x => x.r); if (!hit.length || hit.length < .6 * K.length) continue
    const best = hit.sort((a, b) => a.r.px - b.r.px)[hit.length >> 1]; if (now.state === 'moved' && best.r.px > .4 * now.px) continue; now = { L: K, state: 'swapped', short: `has changed places with “${q.name}”`, title: `${name} and ${q.name} are swapped`, text: `What “${name}” saw in the recording, “${q.name}” sees in today's run (${Words.px(best.r.px)} px off). The policy gets each picture in the wrong place. Swap the two camera numbers in the robot's settings.`, px: best.r.px, M: best.r.M, place: best.place, cam: q, n: best.n }; break }
  rec.now = now; rec.report.today = { state: now.state, short: now.short, title: now.title, text: now.text, px: now.px == null ? null : +now.px.toFixed(1), doubt: !!now.doubt }
}
/** places a person cares about: neighbours closer than 2.5 px are one place */
function places(o) {
  const P = []; o.segs.forEach((s, i) => { const from = o.looks[s.from].n, to = o.looks[s.to].n, step = o.steps.find(x => x.b.seg === i && x.a.seg !== i), q = P[P.length - 1]; if (q && step && !step.lost && step.px < 2.5) { q.to = to; q.segs.push(i) } else P.push({ from: step?.to ?? from, to, segs: [i], seg: i, isle: s.isle, M: s.M }); if (step?.from != null && P.length > 1 && P[P.length - 1].seg === i) P[P.length - 2].to = step.from })
  P.forEach((p, i) => { p.name = Words.letter(i); p.px = p.isle ? null : Look.far(p.M, o.W, o.H) }); return o.places = P
}

/** first: a name, a folder (list of Files) or {base}; second: the same, or null, or 'live' for the camera */
async function look(first, second = null) {
  const me = ++run; stopLive(); window.report = null; shown = null; if (second === 'live') return live(first, me); only('stage'); busy(true); Stage.look('seam'); Stage.show(blankLike({ width: 640, height: 480 }), null, { left: '', right: '' }); head('Reading the list of episodes'); tell('')
  const R = { recording: typeof first === 'string' ? first : first.name || 'folder', today: second && (typeof second === 'string' ? second : second.name || 'folder'), cameras: [] }
  try {
    const set = await LeRobot.open(first), late = second ? await LeRobot.open(second).catch(e => { throw Object.assign(e, { other: R.recording }) }) : null; if (me !== run) return; R.episodes = set.eps.length
    const cams = set.cams.filter(c => !c.depth), stand = cams.filter(c => !wrist(c.name)), use = stand.length ? stand : cams; if (!cams.length) throw Object.assign(Error('It has no films, only numbers or single pictures.'), { head: 'This recording has no films' })
    const recs = []; for (const [k, c] of use.entries()) recs.push(await examine(set, late, c, me, false, x => (k + x) / use.length))
    if (recs.every(r => r.error)) throw recs[0].error
    for (const c of cams.filter(c => !use.includes(c))) recs.push({ c, name: c.name, named: true, report: { camera: c.name, state: 'rides', short: 'on the arm by its name, left out', title: `${c.name} rides on the arm`, text: 'Left out by its name.' } })
    shown = { set, late, recs, first, second, own: R.recording.startsWith('example/'), R }; R.cameras = recs.map(r => r.report); await present(me); window.report = R
  } catch (e) { if (me !== run) return; busy(false); trouble(e); window.report = { ...R, error: `${$('#head').dataset.text}. ${$('#text').textContent}` } }
}
/** the answer, the rows, and the camera that matters most */
async function present(me) {
  const { recs, R, late } = shown, A = R.answer = Words.answer(R.cameras, !!late), top = recs.find(r => r.name === A.camera) || recs.find(r => r.o) || recs[0]
  await select(top, me); if (me !== run) return; busy(false); reply(A)
}
/** the answer, with the question above it */
const reply = A => { head(A.head, shown.off, shown.late ? 'Does the camera stand where it stood?' : 'Did the camera move in the recording?'); tell(A.text) }
const lab = (o, n) => o.episodes === 1 ? Words.num(n).split(' at ')[1] || '0:00' : Words.num(n), epi = (o, n) => o.episodes === 1 ? lab(o, n) : 'episode ' + lab(o, n)
/** which two pictures say most about this camera */
function pair(rec) {
  const { o, now } = rec; if (!o) return null; const A = i => ({ late: false, n: o.looks[i].n }), old = n => `recorded, ${epi(o, n)}`
  if (now) { const p = now.place != null ? o.segs[now.place] : now.L.find(x => x.r)?.place != null ? o.segs[now.L.find(x => x.r).place] : null, q = p || o.segs[0], a = o.looks[q ? q.from : 0].n, M = now.M || now.L.filter(x => x.r).sort((a, b) => a.r.px - b.r.px)[0]?.r.M || Look.ONE; return { a: { late: false, n: a }, b: { late: true, key: now.cam.key, n: now.n }, left: old(a), right: `today, episode ${Words.num(now.n)}`, M, px: now.state === 'lost' ? 40 : now.px ?? 0, free: now.state === 'lost' } }
  if (o.kind !== 'fixed') return { a: A(0), b: A(o.looks.length - 1), left: epi(o, A(0).n), right: epi(o, A(o.looks.length - 1).n), M: Look.ONE, px: 0, free: true }
  const big = o.steps.filter(s => s.lost || s.px >= 2.5).sort((a, b) => (b.px ?? 1e9) - (a.px ?? 1e9))[0], of = (x, y, M, px, free) => ({ a: { late: false, n: x }, b: { late: false, n: y }, left: epi(o, x), right: epi(o, y), M: M || Look.ONE, px, free })
  if (big) return of(big.a.n, big.b.n, big.M, big.px ?? 40, big.lost)
  if (o.inside.length) { const i = o.inside.slice().sort((a, b) => b.px - a.px)[0], k = o.looks.indexOf(i.x); return of(o.looks[Math.max(0, k - 1)].n, o.looks[Math.min(o.looks.length - 1, k + 1)].n, i.M, i.px) }
  if (o.crept && o.most >= 4) { const [a, b] = o.far; return of(a.n, b.n, Look.then(Look.undo(a.M), b.M), o.most) }
  const sure = o.looks.filter(x => !x.skip), dark = o.looks.find(x => x.unsure); if (dark?.torn) return { ...of(dark.n, dark.n, Look.ONE, 0), a: { late: false, n: dark.n }, b: { late: false, n: dark.n, end: true }, left: epi(o, dark.n) + ', beginning', right: 'its end' }          // an episode that is not clear should be seen
  return of(sure[0].n, (dark || sure[sure.length - 1]).n, Look.ONE, 0)
}
async function select(rec, me = run) {
  shown.sel = rec; const P = pair(rec), { set, late } = shown; rows(); if (!P) { only('cameras'); return }
  const [a, b] = await Promise.all([Scan.still(set, rec.c.key, P.a.n), Scan.still(P.b.late ? late : set, P.b.key || rec.c.key, P.b.n, P.b.end)]); if (me !== run || shown.sel !== rec) return
  $('#stage').classList.remove('busy'); shown.pair = P; Stage.show(a, b, { left: P.left, right: P.right, spot: spotOf(a, b, P) }); shown.off = P.free ? .2 : hang(P.M, P.px)
  only('stage', 'modes', 'keep', 'cameras', ...rec.o.kind === 'fixed' ? ['time', 'next'] : []); if (Stage.mode === 'ghost') Stage.look('seam'); if (rec.o.kind === 'fixed') { timeline(rec); next(rec) }
}
const spotOf = (a, b, P) => { if (P.free) return { x: .5, y: .5 }; const g = Scan.grey(a), h = Scan.grey(b); return g.w === h.w && g.h === h.h && Look.spot(g, h, P.M) || { x: .5, y: .5 } }
function rows() {
  $('#rows').replaceChildren(...shown.recs.map(r => { const dead = !r.o, v = r.now || r.report, off = v.state === 'rides'
    const pick = el('button', { type: 'button', class: 'pick', 'aria-pressed': r === shown.sel }, el('b', {}, r.name), el('span', {}, r.now && r.report.state !== 'still' ? `${v.short}. In the recording: ${r.report.short}` : v.short)); pick.disabled = dead; pick.onclick = async () => { await select(r); reply(Words.answer([r.report], !!shown.late)) }
    return el('li', {}, pick, ...off ? [el('button', { type: 'button', class: 'link', onclick: () => force(r) }, 'It stands. Check it')] : []) }))
}
/** the owner knows better: this camera stands */
async function force(rec) {
  const me = ++run, s = shown; only('stage'); busy(true); try { const r = await examine(s.set, s.late, rec.c, me, true, x => x); if (me !== run) return; shown = s; s.recs[s.recs.indexOf(rec)] = r; s.R.cameras = s.recs.map(x => x.report); await select(r, me); busy(false); if (r.error) { only('cameras'); return trouble(r.error) } reply(Words.answer([r.report], !!s.late)) } catch (e) { if (me === run) { busy(false); trouble(e) } }
}

// ---------------------------------------------------------------- the episodes, one dot each
function timeline(rec) {
  const { o, now } = rec, box = $('#time'), L = o.looks.flatMap(x => { if (!x.skip) return [x]; if (x.unsure) return [{ n: x.n, px: 0, dark: true }]; const s = x.during && o.steps.find(s => s.inside?.some(i => i.x === x)); return s ? [{ n: x.n, px: s.a.px, alone: true, say: ', at its beginning' }, { n: x.n, px: s.b.px, alone: true, end: true, say: ', at its end' }] : [{ n: x.n, px: x.odd, alone: true, say: ', not counted' }] }).filter(x => x.px != null), slim = innerWidth < 640, W = slim ? 360 : 800, H = slim ? 190 : 210, l = slim ? 34 : 40, end0 = now ? (slim ? 64 : 92) : 12, t = 34, b = 32
  const T = now && now.state !== 'swapped' ? now.L.filter(x => x.r).map(x => ({ n: x.n, px: Look.far(Look.then(o.segs[x.place].M, x.r.M), o.W, o.H) })).filter((_, i, a) => o.segs[now.place ?? 0].isle === 0) : [], first = o.looks[0].n, last = o.looks[o.looks.length - 1].n, most = Math.max(o.most, ...T.map(x => x.px), ...L.map(x => x.px))
  box.replaceChildren(el('h2', {}, o.episodes === 1 ? 'How far the picture is from the start, in pixels' : `How far the picture is from ${epi(o, o.looks.find(x => !x.skip)?.n ?? first)}, in pixels`)); if (L.length < 2) return void (box.hidden = true)
  const top = Math.max(8, most * 1.12), step = [2, 5, 10, 20, 50, 100, 200, 500].find(s => top / s <= 4) || 1000, at = n => { const i = o.looks.findIndex(x => x.n >= n - 1e-9); return i < 0 ? o.looks.length - 1 : i }, R = W - end0
  const X = o.split ? n => l + 8 + at(n) / Math.max(1, o.looks.length - 1) * (R - l - 16) : n => l + 8 + (n - first) / Math.max(1, last - first) * (R - l - 16), Y = v => H - b - v / top * (H - t - b), g = []
  for (let v = 0; v <= top; v += step) g.push(`<line x1="${l}" x2="${W - 12}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)" stroke-width="1"/><text x="${l - 8}" y="${Y(v) + 4}" text-anchor="end">${v}</text>`)
  const tick = (n, s) => g.push(`<text x="${X(n)}" y="${H - 8}" text-anchor="middle">${s}</text>`)
  if (o.split) o.looks.forEach((x, i) => { if (i % Math.ceil(o.looks.length / (slim ? 4 : 8)) === 0) tick(x.n, lab(o, x.n)) }); else { const every = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000].find(s => (last - first) / s <= (slim ? 5 : 10)) || 5000; for (let n = Math.ceil(first / every) * every; n <= last; n += every) tick(n, n) }
  for (const s of o.steps) if (s.px == null || s.px >= 2.5) { const x = (X(s.from ?? s.a.n) + X(s.to ?? s.b.n)) / 2; g.push(`<line x1="${x}" x2="${x}" y1="${t - 12}" y2="${H - b}" stroke="var(--ink)" stroke-width="1.5"/>`) }
  if (o.places.length > 1 && o.places.length <= 12) o.places.forEach(p => g.push(`<text class="b" x="${(X(p.from) + X(p.to)) / 2}" y="${t - 16}" text-anchor="middle">${o.places.length < 5 && !slim ? 'Place ' : ''}${p.name}</text>`))
  const dot = (x, y, c, k, open) => `<circle data-k="${k}" cx="${x}" cy="${y}" r="${slim ? 4.5 : 5}" fill="var(--${open ? 'page' : c})" stroke="var(--${open ? c : 'page'})" stroke-width="2"/>`; L.forEach((x, i) => g.push(x.dark ? `<text class="b" x="${X(x.n)}" y="${Y(0) - 8}" text-anchor="middle">?</text>` : dot(X(x.n), Y(x.px), 'then', i, x.alone)))
  if (now) { const x = W - end0 / 2 - 4; g.push(`<text class="b" x="${x}" y="${t - 16}" text-anchor="middle">Today</text>`); T.forEach((q, i) => g.push(dot(x + (T.length > 1 ? (i / (T.length - 1) - .5) * (slim ? 24 : 40) : 0), Y(q.px), 'now', 't' + i))); if (!T.length) g.push(`<text x="${x}" y="${(H - b + t) / 2}" text-anchor="middle">no match</text>`) }
  const c = el('div', { class: 'chart', html: `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Shift of the picture per episode, in pixels. ${Words.camera(rec.name, o).text}">${g.join('')}</svg>` }), tip = el('div', { class: 'tip' }), svg = c.firstChild; c.append(tip); box.append(c)
  const P = [...L.map((x, i) => ({ x: X(x.n), y: Y(x.px), n: x.n, px: x.px, name: epi(o, x.n) + (x.say || ''), dark: x.dark, end: x.end })), ...T.map((q, i) => ({ x: W - end0 / 2 - 4 + (T.length > 1 ? (i / (T.length - 1) - .5) * (slim ? 24 : 40) : 0), y: Y(q.px), n: q.n, px: q.px, name: `today, episode ${q.n}`, late: true }))], near = e => { const r = svg.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * W, y = (e.clientY - r.top) / r.height * H, d = q => Math.abs(q.x - x) + .02 * Math.abs(q.y - y); return P.reduce((a, c) => d(c) < d(a) ? c : a) }
  svg.onpointermove = e => { const q = near(e), k = svg.clientWidth / W; tip.textContent = q.dark ? `${q.name}: not sure` : `${q.name}: ${Words.px(q.px)} px`; tip.style.left = Math.max(70, Math.min(svg.clientWidth - 70, q.x * k)) + 'px'; tip.style.top = q.y * k + 'px'; tip.classList.add('on') }; svg.onpointerleave = () => tip.classList.remove('on')
  svg.onclick = async e => { const q = near(e), me = run, s = shown; const c = await Scan.still(q.late ? s.late : s.set, q.late ? now.cam.key : rec.c.key, q.n, q.end); if (me !== run || s.sel !== rec) return; if (q.late || !now) s.pair = { ...s.pair, right: q.name }; else s.pair = { ...s.pair, left: 'recorded, ' + q.name }; Stage.show(...q.late || !now ? [$copy('#then'), c] : [c, $copy('#now')], { left: s.pair.left, right: s.pair.right }) }
  svg.style.cursor = 'pointer'; box.append(el('p', { class: 'small', style: 'margin:6px 0 0' }, 'Choose a dot to see the picture of that episode.' + (o.looks.some(x => x.skip && !x.unsure && !x.during) ? ' An open dot is an episode that stands alone and was not counted.' : '') + (L.some(x => x.end) ? ' Two open dots: the camera moved during this episode.' : '') + (o.looks.some(x => x.unsure) ? ' A question mark: the page is not sure where this episode was filmed.' : '')))
}
const $copy = q => { const a = $(q), c = el('canvas', { width: a.width, height: a.height }); c.getContext('2d').drawImage(a, 0, 0); return c }

// ---------------------------------------------------------------- what to do: left of the line the recording, right of it the desk
/** The episodes seen from one and the same place by every standing camera. Those that have no place are kept apart, so that none of them gets into a list unnoticed:
    during: the camera moved while they were running; alone: nothing else was filmed from there; unsure: nobody can say. */
function sort(set, recs) {
  const whole = n => Math.floor(n + 1e-9), during = new Set, alone = new Set, unsure = new Set, G = new Map
  for (const { o, report } of recs) { for (const n of report.unsure || []) if (typeof n === 'number') unsure.add(n); for (const x of o.looks) if (x.skip) (x.during ? during : x.unsure ? unsure : alone).add(whole(x.n)); for (const n of o.missing) unsure.add(whole(n)); for (const p of o.places.slice(1)) if (p.from % 1 > 1e-9) during.add(whole(p.from)) }
  for (const { n } of set.eps) { if (during.has(n) || alone.has(n) || unsure.has(n)) continue; const k = recs.map(r => r.o.places.findIndex(p => n >= whole(p.from) && n <= whole(p.to))); if (k.includes(-1)) unsure.add(n); else G.set(k.join(), [...G.get(k.join()) || [], n]) }
  const list = (s, ...not) => [...s].filter(n => !not.some(q => q.has(n))).sort((a, b) => a - b), L = [...G.values()].sort((a, b) => b.length - a.length)
  return { keep: L[0] || [], groups: L.sort((a, b) => a[0] - b[0]), during: list(during), alone: list(alone, during), unsure: list(unsure, during, alone) }
}
function next(rec) {
  const { set, recs, R, own } = shown, { o } = rec, C = $('#clean'), B = $('#back'), name = R.recording, inside = o.split
  const S = sort(set, recs.filter(r => r.o?.kind === 'fixed')), out = set.eps.map(e => e.n).filter(n => !S.keep.includes(n)), id = /^[^/]+\/[^/]+$/.test(name) ? name : 'you/' + name
  const list = L => '[' + L.join(', ') + ']', runs = L => Words.runs(L).join(', '), it = L => L.length === 1 ? 'it' : 'them', cap = s => s[0].toUpperCase() + s.slice(1), one = o.episodes === 1, dark = one ? o.looks.filter(x => x.unsure).map(x => lab(o, x.n)) : S.unsure, alone = one ? o.looks.filter(x => x.skip && !x.unsure && !x.during).map(x => lab(o, x.n)) : [...S.alone, ...S.during].sort((a, b) => a - b)
  if (inside && o.places.length > 1) C.replaceChildren(el('h2', {}, 'In the recording'), el('p', {}, `The camera moved while an episode was running, ${rec.w.short.split(';')[0].replace(/^.*? (at|in) /, '$1 ')}. LeRobot can leave out whole episodes, not parts of one, so this one is best recorded again.`))
  else if (S.groups.length < 2) C.replaceChildren(el('h2', {}, 'In the recording'), el('p', {}, o.crept && o.most >= 4 ? 'The camera moved slowly, so there is no episode at which to cut. Fasten the mount before you record more.' : alone.length || dark.length ? `The recording comes from one place${alone.length ? `, except ${Words.which(alone, 8)}. Look at ${it(alone)} before you train.` : '.'}${dark.length ? ` But the page is not sure about ${Words.which(dark, 8)}. Look at ${it(dark)} before you train.` : ''}` : `${set.eps.length === 1 ? 'All of it comes' : `All ${set.eps.length} episodes come`} from one place. There is nothing to leave out.`))
  else {
    const rest = S.groups.filter(g => g !== S.keep).flat().sort((a, b) => a - b), other = out.filter(n => !rest.includes(n)), T = { 'Leave out': [`--dataset.exclude_episodes="${list(out)}"`, 'Add this to lerobot-train (LeRobot 0.7 or newer).'], 'Keep only': [`--dataset.episodes="${list(S.keep)}"`, 'Add this to lerobot-train, also in older versions.'], 'New copy': [`lerobot-edit-dataset \\\n  --repo_id ${id} \\\n  --new_repo_id ${id}_one_place \\\n  --operation.type delete_episodes \\\n  --operation.episode_indices "${list(out)}"`, 'Makes a second recording. The old one stays as it is.'], 'Split': [`lerobot-edit-dataset \\\n  --repo_id ${id} \\\n  --operation.type split \\\n  --operation.splits '{${S.groups.map((g, i) => `"place_${Words.letter(i).toLowerCase()}": ${list(g)}`).join(', ')}}'`, `Makes one recording for every place.${other.length ? ` ${cap(Words.which(other))} ${other.length === 1 ? 'is' : 'are'} in none of them.` : ''}`] }
    const pre = el('pre'), why = el('p'), copy = el('button', { type: 'button', onclick: async () => { copy.textContent = await copyText(pre.textContent) ? 'Copied' : 'Select the text and copy it'; setTimeout(() => copy.textContent = 'Copy', 1800) } }, 'Copy'), tabs = el('div', { class: 'tabs' }), set_ = k => { [...tabs.children].forEach(b => b.setAttribute('aria-pressed', b.textContent === k)); pre.textContent = T[k][0]; why.textContent = T[k][1] }
    for (const k of Object.keys(T)) tabs.append(el('button', { type: 'button', onclick: () => set_(k) }, k)); C.replaceChildren(el('h2', {}, 'In the recording'), el('p', {}, `${S.keep.length} of ${set.eps.length} episodes come from the most common place (${runs(S.keep)}). ${rest.length === 1 ? 'One comes' : rest.length + ' come'} from another: ${runs(rest)}.${S.during.length ? ` ${cap(Words.which(S.during))} ${S.during.length === 1 ? 'shows' : 'show'} two places, because the camera moved meanwhile.` : ''}${S.alone.length ? ` ${cap(Words.which(S.alone))} ${S.alone.length === 1 ? 'shows' : 'show'} a view that nothing else was filmed from.` : ''}${S.unsure.length ? ` The page is not sure about ${Words.which(S.unsure)}: look at ${it(S.unsure)}, and keep ${it(S.unsure)} if the view fits.` : ''}${other.length ? ` ${other.length === 1 ? 'It is' : 'They are'} in the list too.` : ''} Leaving out is a choice, not a must: whether it makes a policy better was not measured.`), tabs, pre, why, el('div', { class: 'buttons' }, copy)); set_('Leave out')
  }
  const size = p => o.looks.filter(x => x.n >= p.from && x.n <= p.to).length, P = o.places.slice().sort((a, b) => size(b) - size(a)), many = P.length > 1, say = p => many ? `Place ${p.name}, ${o.episodes === 1 ? lab(o, p.from) + ' to ' + lab(o, p.to) : Words.range(p.from, p.to)}` : 'Open the camera'
  if (own) B.replaceChildren(el('h2', {}, 'On the desk'), el('p', {}, 'With your own recording you can open the camera here. You see the old view as a ghost, and an arrow says how to turn the camera until it fits.'), el('div', { class: 'buttons' }, el('button', { type: 'button', onclick: idle }, 'Try it with the example camera')))
  else B.replaceChildren(el('h2', {}, 'On the desk'), el('p', {}, `Put the camera back${many ? ' to the place you want' : ''}: open it here. You see the old view as a ghost, and an arrow says how to turn the camera until it fits.`), el('div', { class: 'buttons' }, ...P.slice(0, 4).map((p, i) => el('button', { type: 'button', class: i ? '' : 'main', onclick: () => goLive(rec, p) }, say(p)))))
}
async function copyText(t) { try { await navigator.clipboard.writeText(t); return true } catch { const a = el('textarea', { style: 'position:fixed;opacity:0' }); a.value = t; document.body.append(a); a.select(); const ok = document.execCommand('copy'); a.remove(); return ok } }

// ---------------------------------------------------------------- to take away
const said = t => { $('#said').textContent = t; clearTimeout(said.t); said.t = setTimeout(() => $('#said').textContent = '', 5000) }
$('#link').onclick = async () => { const h = shown.own ? '#example' : typeof shown.first === 'string' && (!shown.second || typeof shown.second === 'string') ? HASH(shown.first, shown.second) : null; if (!h) return said('A folder on this computer has no link. Save the picture.'); const u = location.href.split('#')[0] + h, home = !/^https:/.test(location.protocol); window.copied = u; said(await copyText(u) ? home ? 'Copied. It opens only on this computer.' : 'Copied.' : u) }
$('#save').onclick = async () => { const s = shown, A = Words.answer([s.sel.report], !!s.late), c = Stage.card({ head: A.head, text: A.text.split(/(?<=\.) /).slice(0, 2).join(' '), left: s.pair.left, right: s.pair.right, off: Math.round(s.off * 54) }), b = window.saved = await new Promise(o => c.toBlob(o, 'image/png')), f = `what-moved-${s.sel.name.replace(/\W+/g, '-')}.png`
  const file = new File([b], f, { type: 'image/png' }); if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files: [file] })) return navigator.share({ files: [file] }).catch(() => { }); const a = el('a', { href: URL.createObjectURL(b), download: f }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); said('Saved as ' + f) }

// ---------------------------------------------------------------- the live camera: then | now, and one thing to do
let waiting = 0, stream = null, timer = 0, goals = [], goal = null, photo = null, hits = 0, none = 0, wanted = 0; const video = el('video', { muted: '', playsinline: '' }); video.muted = true
function stopStream() { wanted++; clearTimeout(timer); timer = 0; stream?.getTracks().forEach(t => t.stop()); stream = null; video.srcObject = null }
function stopLive() { stopStream(); photo = null; goal = null; goals = []; Stage.point(); window.judged = null }
const goalsOf = rec => rec.o.places.map(p => ({ rec, p, ref: rec.o.segs[p.seg].ref, n: rec.o.looks[rec.o.segs[p.seg].from].n }))
/** from the start page: read a few episodes of every standing camera, open the camera at the same time, and compare at once */
async function live(first, me) {
  only('stage'); busy(true); Stage.show(blankLike({ width: 640, height: 480 }), null, { left: '', right: '' }); head('Opening the camera'); tell('Say yes when the browser asks.')
  const cam = openCamera().then(() => null, e => e), R = { recording: typeof first === 'string' ? first : first.name || 'folder', cameras: [] }
  try {
    const set = await LeRobot.open(first), cams = set.cams.filter(c => !c.depth && !wrist(c.name)), recs = []; if (me !== run) return; if (!cams.length) throw Object.assign(Error('All its cameras are on the arm by their names, or it has no films.'), { head: 'This recording has no standing camera' })
    // all cameras at the same time; the comparison starts with the first one that is ready, the others join
    const share = cams.map(() => 0); let started = null
    const one = async (c, k) => {
      const rec = { c, name: c.name, report: { camera: c.name } }; recs[k] = rec
      try { rec.o = await Scan.camera(set, c.key, { max: 10, tell: (i, m, pic) => { if (me !== run) throw Error('stopped'); if (started) return; share[k] = i / m; head('Reading the recording'); tell(cams.map((c, j) => `“${c.name}” ${Math.round(share[j] * 100)} %`).join(', ')); progress(pic, share.reduce((a, b) => a + b) / cams.length) } }) } catch (e) { rec.error = e; return }
      Object.assign(rec.report, Words.camera(c.name, rec.o)); if (rec.o.kind !== 'fixed' || me !== run) return
      places(rec.o); if (started) { await started; if (me === run) goals.push(...goalsOf(rec)); return }
      shown = { set, late: null, recs, first, second: null, R }; let go; started = new Promise(o => go = o); waiting = cams.length - 1; await begin(goalsOf(rec), me, await cam); go()
    }
    await Promise.all(cams.map((c, k) => one(c, k).finally(() => { waiting = Math.max(0, waiting - 1) }))); waiting = 0; if (me !== run || started) return
    if (recs.every(r => r.error)) throw recs[0].error; throw Object.assign(Error(Words.answer(recs.filter(r => r.o).map(r => r.report)).text), { head: 'There is no standing camera here' })
  } catch (e) { if (me !== run) return; stopLive(); busy(false); trouble(e); window.report = { ...R, error: e.message } }
}
/** from a result: this camera, this place */
async function goLive(rec, p) { const me = ++run; stopLive(); busy(true); head('Opening the camera'); tell('Say yes when the browser asks.'); scrollTo({ top: 0, behavior: 'smooth' }); const e = await openCamera().then(() => null, e => e); if (me === run) await begin(goalsOf(rec).filter(g => g.p === p), me, e) }
async function begin(G, me, error) {
  goals = G; hits = none = 0; await aim(G[0]); if (me !== run) return stopLive(); busy(false); only('stage', 'live', 'modes'); Stage.look('ghost'); $('#stage').classList.remove('one'); goal = G.length === 1 && !waiting ? G[0] : null; $('#mixrow').hidden = false
  if (error) return noCamera(error); $('#again').hidden = true; $('#done').textContent = 'Close the camera'; await list(); tick()
}
async function aim(g) { g.still ||= await Scan.still(shown.set, g.rec.c.key, g.n); Stage.show(g.still, null, { left: `recorded, ${epi(g.rec.o, g.n)}`, right: 'live' }); $('#stage').classList.remove('one') }
/** The browser may ask for a long time. Whoever says yes after leaving, or after asking for another camera, must not get a camera that nobody watches. */
async function openCamera(id) {
  if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(Error('no'), { name: isSecureContext ? 'NoApi' : 'NotSecure' }); const mine = ++wanted; stream?.getTracks().forEach(t => t.stop())
  const s = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 640 }, height: { ideal: 480 }, resizeMode: { ideal: 'none' }, ...id && { deviceId: { exact: id } } } }); if (mine !== wanted) { s.getTracks().forEach(t => t.stop()); throw Object.assign(Error('too late'), { name: 'TooLate' }) } stream = s; s.getVideoTracks()[0].onended = () => { if (stream === s) { stopStream(); noCamera({ name: 'Gone' }) } }
   video.srcObject = s; await video.play()
}
async function list() { const D = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput'), now = stream.getVideoTracks()[0].getSettings().deviceId; $('#camrow').hidden = D.length < 2; $('#cams').replaceChildren(...D.map((d, i) => { const q = el('option', { value: d.deviceId }, d.label || 'camera ' + (i + 1)); q.selected = d.deviceId === now; return q })) }
function noCamera(e) {
  if (e.name === 'TooLate') return; document.body.classList.remove('guide');   Stage.point(); Stage.look('seam'); $('#stage').classList.add('one'); $('#modes').hidden = true; $('#again').hidden = false; $('#done').textContent = 'Back'; $('#camrow').hidden = $('#mixrow').hidden = true; const other = ' You can also take a picture with the robot’s camera today and choose it below.'
  const [h, t] = { NotSecure: ['This address may not open a camera', `Browsers give the camera only to pages with https and to localhost. This page came from ${location.protocol}//${location.host || 'a file'}. Open it at an https address, or start “python3 -m http.server” in its folder and open http://localhost:8000.`], NoApi: ['This browser has no way to the camera', 'Chrome, Edge, Firefox and Safari have one.'], NotAllowedError: ['The camera is not allowed', 'Click the sign beside the address, allow the camera for this page, then try again.'], NotFoundError: ['No camera was found', 'Plug in the robot’s camera and try again.'], Gone: ['The camera is gone', 'It was unplugged, or another program took it. Plug it in and try again.'], NotReadableError: ['Another program is using the camera', 'Close lerobot-record or any other program that shows it, then try again.'] }[e.name] || ['The camera did not open', e.message || e.name]; head(h, .1); tell(t + other); window.judged = { say: 'nocamera', why: e.name }
}
function tick() { if (!photo && !stream) return; if (photo || video.readyState >= 2) { const src = photo || video, pic = Scan.grey(src); Stage.live(src); judge(pic) } timer = setTimeout(tick, photo ? 700 : 120) }
function judge(pic) {
  document.body.classList.add('guide'); const state = o => window.judged = o, G = goal ? [goal] : goals, fit = G.filter(g => g.ref.w === pic.w && g.ref.h === pic.h)
  if (!fit.length) { Stage.point(); head('The picture has another shape', .1); tell(`The camera gives ${pic.w} × ${pic.h}, the recording is ${G[0].ref.w} × ${G[0].ref.h} (both brought to 640). Set the camera to the resolution of the recording.`); return state({ say: 'shape' }) }
  let best = null; for (const g of fit) { const r = Look.compare(g.ref, pic); if (r.say !== 'unsure' && (!best || r.px < best.r.px)) best = { g, r } }
  if (!best) { Stage.point(); hits = 0; none++; head('No match yet', .2); tell(none > 25 ? 'Still no match. Is it the right camera? Is much on the table different now? Move the camera until you recognise the old picture.' : 'Move the camera roughly until you recognise the old picture.'); return state({ say: 'unsure' }) }
  none = 0; const { g, r } = best; if (!goal && ++hits >= 3 && (!waiting || r.px < 25)) { goal = g; aim(g) }
  const n = Words.next(r, r.px < 14 ? Look.depth(g.ref, pic, r.M) : null, pic.w), o = g.rec.o, at = `“${g.rec.name}”${o.places.length > 1 ? `, place ${g.p.name}` : ''}`; state({ ...n, say: r.say, px: r.px, step: n.px, M: r.M, camera: g.rec.name, place: g.p.name })
  Stage.point(n.fits ? 'ok' : n.way); if (n.fits) { head('It fits. Fasten the camera', 0, 'Compared with ' + at); tell(`Within ${Words.px(Math.max(.1, r.px))} px of the recording. Look at the ghost once more: do the things on the table fit too?`) } else { head(n.text, hang(r.M, Math.max(2.5, r.px)), 'Compared with ' + at); tell(n.slide ? `The far things fit, the near ones are ${Words.px(n.px)} px off.` : `${Words.px(r.px)} px to go`) }
}
$('#cams').onchange = e => { hits = 0; openCamera(e.target.value).catch(noCamera) }; $('#done').onclick = () => { const s = shown; stopLive(); if (s?.R.answer) { shown = s; run++; present(run) } else idle() }; $('#mix').oninput = e => $('#stage').style.setProperty('--mix', e.target.value / 100)
$('#again').onclick = async () => { const G = goals, me = run; goals = G; const e = await openCamera().then(() => null, e => e); if (me === run && e?.name !== 'TooLate') begin(G, me, e) }
$('#shot').onchange = async e => { const f = e.target.files[0]; if (!f) return; const p = await createImageBitmap(f).catch(() => null); if (!p) return tell('This file is not a picture that the browser can open.'); if ($('#livebar').hidden) return; stopStream(); photo = p; $('#stage').classList.remove('one'); $('#modes').hidden = $('#mixrow').hidden = false; $('#again').hidden = true; Stage.look('ghost'); tick() }

// ---------------------------------------------------------------- when it does not work: what happened, and what helps
function trouble(e) {
  only(...shown ? ['cameras'] : []); const name = e.id || 'it', T = { 401: 0, 404: 0 }
  const own = 'open its folder on this computer. LeRobot keeps your recordings in ~/.cache/huggingface/lerobot. Nothing is uploaded.'
  if (e.meta && e.gated) { head('This recording asks for a login', .1); return tell(`“${name}” is open only to people whom its owner has let in. This page has no login. If you have the recording, ${own}`) }
  if (e.meta && e.code === 404) { head(e.meta === 'meta/info.json' ? 'This is not a LeRobot recording that the page can read' : 'This recording is not complete', .1); return tell(`“${name}” is on Hugging Face, but it has no file ${e.meta}. ${e.meta === 'meta/info.json' ? 'Perhaps it is another kind of dataset, or it was made before format 2.0. This page reads 2.0, 2.1 and 3.0.' : ''}`) }
  if (e.meta && e.code in T) { head('No public recording has this name', .1); return tell(`Hugging Face does not show “${name}”. Check the spelling. If the recording is private, ${own}`) }
  if (e.lfs) { head('The files are not on this computer yet', .1); return tell('This folder holds only the small stand-ins that Git leaves for large files. Run “git lfs pull” in the folder, then open it again.') }
  if (e.code === 'open') { head(e.id ? `“${e.id}” was never finished` : 'This recording was never finished', .1); return tell(`Its list of episodes (${e.file}) breaks off, so the page cannot tell where one episode ends and the next begins. LeRobot cannot open it either. This happens when the program stops, or uploads, before the recording is closed. ${e.other ? `The other recording, “${e.other}”, is not the problem: it can be checked alone. ` : ''}Perhaps the copy on the computer that recorded it is whole: open its folder here, or upload it again.`) }
  if (e.code === 'nofilm') { head('Films of this recording are missing', .1); return tell(`The folder has no “${e.file}”. Open the whole folder, with “meta”, “data” and “videos”.`) }
  if (e.code === 'broken') { head('A film of this recording cannot be read', .1); return tell(`“${e.file}” is empty or cut off. Perhaps the recording was stopped before the film was closed, or the download broke.`) }
  if (e.code in T) { head('Films of this recording are missing', .1); return tell(`The list of episodes is there, but a file it names is not (${e.message.split('/').slice(-3).join('/')}). The owner may have changed the recording in between.`) }
  if (e.code === 'codec') { head(e.kind ? `This browser cannot open ${e.kind} films` : 'This browser cannot open these films', .1); return tell(e.kind === 'AV1' ? 'LeRobot stores its films as AV1. Chrome or Edge on a computer can open them. Safari can only on newer Apple chips (M3 or later, iPhone 15 Pro or later), and on an iPhone every browser is Safari inside.' : `${e.message} Try Chrome on a computer.`) }
  if (e.code === 'browser') { head('This browser is too old for this page', .1); return tell('It cannot take single pictures out of a film. Chrome, Edge, or a newer Safari or Firefox can.') }
  if (e instanceof TypeError && /fetch|load|network/i.test(e.message) || e.name === 'TimeoutError' || e.name === 'LineError') { const some = Film.traffic > 0 && navigator.onLine; head(some ? 'The connection to Hugging Face broke' : 'Hugging Face does not answer', .1); return tell(some ? 'Some of it came, then nothing more. Press the button again.' : 'Is this computer online? The example works without the net.') }
  head(e.head || 'That did not work', .1); tell((e.other ? 'This is about today’s run. ' : '') + e.message)
}

for (const b of document.querySelectorAll('[data-turn]')) { const w = b.dataset.turn, d = { straight: 'M12 50h70M56 22l28 28-28 28', round: 'M22 66a32 32 0 1 1 28 16M62 66 46 82l18 12' }[w in { left: 1, right: 1, up: 1, down: 1 } ? 'straight' : 'round'], t = { left: 'rotate(180 50 50)', up: 'rotate(-90 50 50)', down: 'rotate(90 50 50)', ccw: 'matrix(-1 0 0 1 100 0)' }[w] || ''; b.innerHTML = `<svg viewBox="0 0 100 100" aria-hidden="true"><path transform="${t}" d="${d}" fill="none" stroke="currentColor" stroke-width="11"/></svg>`; b.onclick = () => turnToy(w) }
function fromHash() { let h = ''; try { h = decodeURIComponent(location.hash.slice(1)) } catch { } if (!h) return idle(); if (h === 'example') return example(); const [a, b] = h.split('+'); if (!a.includes('/')) return idle(); fill(0, a); fill(1, b || ''); choose('run'); $('#ask').requestSubmit() }
addEventListener('hashchange', fromHash); hints()
if (!('VideoDecoder' in window)) { idle(); trouble({ code: 'browser' }) } else fromHash()
