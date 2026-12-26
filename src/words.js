/* what-moved: the findings as sentences, the same for the page and for an agent. (MIT) */
const Words = (() => {
  /** What people type or paste -> {id: 'owner/name'}, or {why} in a sentence. Nothing that is not a name is ever sent to anybody. */
  function name(typed) {
    let t = typed.trim().replace(/^["'`“]+|["'`”,;]+$/g, '').replace(/^-*(dataset\.|policy\.)?(repo_id|dataset)[=\s]+["']?/, ''); try { t = decodeURIComponent(t) } catch { } if (!t) return { why: '' }
    const web = /^(hf:\/\/|https?:\/\/|(www\.)?(huggingface\.co|hf\.co)\/|[\w-]+\.hf\.space\/)/i.test(t), path = !web && (/^([.~/\\]|[A-Za-z]:)|\\/.test(t) || t.replace(/^datasets\/|\/$/g, '').split('/').length > 2)
    if (path) return { why: `“${t}” looks like a folder on this computer. Press “open a folder” below the field and choose it there.`, path }
    if (web) { const show = /visualize[-_]dataset/i.test(t), q = show && /[?&]path=\/?([^/&\s]+\/[^/&\s]+)/.exec(t); t = q ? q[1] : t.split(/[?#]/)[0].replace(/^\w+:\/\//, '').replace(/^[^/]*\//, m => /^hf:/i.test(typed.trim()) && !/^datasets\//.test(m) ? m : ''); t = t.replace(/^datasets\//, '') } else t = t.replace(/^datasets\/(?=.+\/)/, '')
    t = t.replace(/\s*\/\s*/g, '/').split('/').slice(0, 2).join('/'); if (/^[\w.-]+\/[\w.-]+$/.test(t) && !/^(spaces|models|docs|blog|api|papers)\//.test(t)) return { id: t }
    return { why: `“${typed.trim()}” is not the name of a recording. A name has the form owner/name, as in the address of its page on Hugging Face, for example lerobot/svla_so101_pickplace.` }
  }
  const px = v => v < 10 ? (Math.round(v * 10) / 10).toString() : Math.round(v).toString(), s = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`
  /** M: the move of the picture. Where does the camera look now, compared with before? */
  function where(M) {
    const p = Look.parts(M), o = [], ax = Math.abs(p.dx), ay = Math.abs(p.dy), big = Math.max(ax, ay)
    if (ax >= 1 && ax > .3 * big) o.push(`${px(ax)} px further ${p.dx > 0 ? 'left' : 'right'}`); if (ay >= 1 && ay > .3 * big) o.push(`${px(ay)} px ${p.dy > 0 ? 'higher' : 'lower'}`)
    let t = o.length ? 'looks ' + o.join(' and ') : ''; if (Math.abs(p.turn) >= .4) t += (t ? ', and is ' : 'is ') + `tilted ${Math.abs(p.turn).toFixed(1)}° ${p.turn > 0 ? 'counter-clockwise' : 'clockwise'}`
    if (Math.abs(p.zoom - 1) > .015) t += (t ? ', and is ' : 'is ') + (p.zoom > 1 ? 'closer' : 'further away'); return t || 'looks almost the same way'
  }
  /** What to do next to bring it back: the one step that helps most. r: the answer of Look.compare(old view, now); D: Look.depth of the two, if known. */
  function next(r, D, w = 640) {
    const p = Look.parts(r.M), a = .32 * w
    if (D && r.px < 14 && Math.hypot(...D) > Math.max(2.5, .6 * r.px)) { const x = Math.abs(D[0]) >= Math.abs(D[1]), q = Math.abs(D[x ? 0 : 1]); return { px: q, way: x ? D[0] > 0 ? 'right' : 'left' : D[1] > 0 ? 'down' : 'up', slide: true, text: (x ? `Slide the camera to the ${D[0] > 0 ? 'right' : 'left'}` : D[1] > 0 ? 'Lower the camera' : 'Raise the camera') + ', without turning it', fits: false } }
    const c = [[Math.abs(p.dx), p.dx > 0 ? 'right' : 'left', 'Turn the camera ' + (p.dx > 0 ? 'right' : 'left')], [Math.abs(p.dy), p.dy > 0 ? 'down' : 'up', 'Tip the camera ' + (p.dy > 0 ? 'down' : 'up')], [Math.abs(p.turn) * Math.PI / 180 * a, p.turn > 0 ? 'cw' : 'ccw', 'Roll the camera ' + (p.turn > 0 ? 'clockwise' : 'counter-clockwise') + ` by ${Math.abs(p.turn).toFixed(1)}°`], [Math.abs(p.zoom - 1) * a, p.zoom > 1 ? 'back' : 'near', p.zoom > 1 ? 'Move the camera back a little' : 'Move the camera a little closer']].sort((a, b) => b[0] - a[0])[0]
    return { px: c[0], way: c[1], text: c[2], slide: false, fits: r.say !== 'unsure' && r.px < 2 }
  }
  const letter = i => i < 26 ? String.fromCharCode(65 + i) : 'A' + (i - 25)
  /** 7 -> '7' ; 3.0004 -> '3 at 0:40' */
  const num = n => { const e = Math.floor(n + 1e-9), t = Math.round((n - e) * 1e5); return t > 0 ? `${e} at ${t / 60 | 0}:${String(t % 60).padStart(2, '0')}` : `${e}` }
  const range = (a, b) => a === b ? `episode ${num(a)}` : `episodes ${num(a)} to ${num(b)}`
  /** one camera of a recording -> {state: 'still'|'moved'|'crept'|'rides'|'restless'|'blank', title, text} */
  function camera(name, o) {
    if (o.kind === 'rides') return { state: 'rides', title: `${name} rides on the arm`, short: o.byArm === 'rides' ? 'rides on the arm: its picture changes with the joints. Left out' : 'rides on the arm, left out', text: o.byArm === 'rides' ? 'Its picture changes nearly everywhere whenever the joints of the arm move, so it sits on the arm and has no fixed place.' : 'Its picture moves all the time, so there is no fixed place to compare.' }
    if (o.kind === 'blank') return { state: 'blank', short: 'shows too few edges to measure', title: `${name} shows too little`, text: 'There are not enough edges in this picture to say whether the camera moved.' }
    if (o.kind === 'restless') return { state: 'restless', short: 'looks different in almost every episode', title: `${name} looks different in almost every episode`, text: 'A camera on a person, a simulation with changing cameras, or a scene that is rebuilt each time. The page cannot name one place.' }
    // what was seen but not counted belongs into the answer too
    const odd = o.looks.filter(x => x.skip), rest = (odd.length ? ` Not counted, because only ${odd.length === 1 ? 'this one shows' : 'these single ones show'} another view: ${odd.slice(0, 5).map(x => `${o.episodes === 1 ? num(x.n).split(' at ')[1] || '0:00' : 'episode ' + num(x.n)}${x.odd ? ` (about ${px(x.odd)} px)` : ''}`).join(', ')}${odd.length > 5 ? ` and ${odd.length - 5} more` : ''}.` : '') + (o.unread ? ` ${s(o.unread, o.split ? 'piece' : 'episode')} could not be read.` : '')
    if (o.looks.length < 2) return { state: 'single', short: 'is too short to compare with itself', title: `${name} is too short to compare with itself`, text: 'One short episode gives only one view, so nothing can be said about a move inside it. It can be compared with today.' + rest }
    const S = o.steps.filter(x => x.lost || x.px >= 2.5), lost = S.filter(x => x.lost).length, all = o.split ? `${s(o.episodes, 'episode')} in ${o.of} pieces` : o.picked < o.of ? `${o.picked} of ${o.of} episodes` : s(o.of, 'episode'), ev = x => x.b.r?.say === 'moved' ? x.b.r : x.b.p, end = S.length > 0 && S.every(x => x.only) && !o.inside.length, doubt = end || S.length > 0 && S.every(x => x.lost || x.only || ev(x)?.doubt) && !o.inside.length && S.some(x => !x.lost), rough = end ? ` Only the last ${o.split ? 'piece of the recording' : 'episode'} is seen from there, and one alone is no proof. Look at the pictures.` : doubt ? ' But part of the scene stands where it stood, so perhaps a board or another big thing was moved and not the camera. Look at the pictures.' : S.some(x => ev(x)?.rough) ? ' The amount is rough: look at the pictures.' : ''
    const from = x => x.from ?? x.a.n, to = x => x.to ?? x.b.n, when = x => to(x) % 1 > 1e-9 ? `${o.episodes === 1 ? 'About ' + num(to(x)).split(' at ')[1] : 'In episode ' + num(to(x)).replace(' at ', ', about ')} min in,` : `After episode ${num(from(x))}`
    const bit = o.crept && o.most >= 2.5 && o.most < 4 ? ` Perhaps it moved a little, about ${px(o.most)} px in all. That is too little to be sure.` : ''
    if (!S.length && !o.inside.length) return o.crept && o.most >= 4 ? { state: 'crept', short: `crept slowly, ${px(o.most)} px in all`, title: `${name} crept by ${px(o.most)} px`, text: `No single jump, but a slow drift between the first and the last of ${all}. A mount that sinks looks like this.${rest}` } : { state: 'still', short: `stood still, within ${px(Math.max(.1, o.most))} px`, title: `${name} stood still`, text: `Checked ${all}. The largest difference is ${px(o.most)} px.${bit}${rest}`, rest: (bit + rest).trim(), over: !o.split && o.picked < o.of ? `${o.picked} of ${o.of} episodes, spread over the recording` : 'the whole recording' }
    const T = S.map(x => x.lost ? `${when(x)} the view is a different one, too different to measure.` : `${when(x)} the camera ${where(x.M)}.`).concat(o.inside.map(i => `While episode ${num(i.x.n)} was running the camera moved: at its end it ${where(i.M)}.`)), n = S.length + o.inside.length
    const one = S[0] || o.inside[0], at1 = !S.length ? `during episode ${num(one.x.n)}` : when(one).replace(/^After/, 'after').replace(/^About (.*) min in,$/, 'at $1 min').replace(/^In (.*) min in,$/, 'in $1 min')
    const size = n === 1 && one.px != null ? one.px : o.most          // one move: how far that move went; several: the largest distance between two places
    return { state: 'moved', doubt, times: n, head: lost === n ? `“${name}” was set up anew ${at1}` : `“${name}” ${doubt ? 'may have moved' : 'moved'} ${n === 1 ? at1 : n === 2 ? 'twice' : (n > 4 ? 'about ' : '') + n + ' times'}, by ${n > 1 ? 'up to ' : ''}${px(size)} px`, short: lost === n ? 'was set up anew' : `${doubt ? 'may have moved' : 'moved'} ${n === 1 ? at1 : n === 2 ? 'twice' : (n > 4 ? 'about ' : '') + n + ' times'}, ${n > 1 ? 'up to ' : ''}${px(size)} px`, title: lost === n ? `${name} was set up anew` : `${name} ${doubt ? 'may have moved' : 'moved'} ${n === 1 ? 'once' : n === 2 ? 'twice' : (n > 4 ? 'about ' : '') + n + ' times'}, by ${n > 1 ? 'up to ' : ''}${px(size)} px`, text: T.slice(0, 4).join(' ') + (T.length > 4 ? ` And ${T.length - 4} more.` : '') + rough + rest }
  }
  /** today's run against the recording; o: what is known of the camera in the recording, with its places */
  function today(name, L, o) {
    const place = i => { const P = o?.places || [], p = P.find(p => p.segs.includes(i)); return P.length > 1 && p ? `place ${p.name} (${range(p.from, p.to)})` : 'the recording' }
    const ok = L.filter(x => x.r), far = ok.map(x => x.r.px).sort((a, b) => a - b), m = far[far.length >> 1]; if (ok.length < .4 * L.length) return { state: 'lost', short: 'today shows another view', title: `${name}: today's view cannot be matched`, text: 'No place of the old recording can be found again in today’s pictures. Either the camera stands somewhere else entirely, or too much of the scene has changed to tell. Look at the two pictures.' }
    const q = ok[ok.map(x => x.r.px).indexOf(m)]; if (m < 2.5) return { state: 'still', px: m, short: `stands where it stood, within ${px(Math.max(m, .1))} px`, title: `${name} stands where it stood`, text: `Compared with ${place(q.place)}, the camera is within ${px(Math.max(m, .1))} px. If the policy fails, it is probably not this camera's place.` }
    return { state: 'moved', px: m, short: `stands ${px(m)} px away${q.r.doubt ? ', perhaps' : ''}`, title: `${name} stands ${px(m)} px away from the nearest place in the old recording`, text: `Compared with ${place(q.place)}, the camera now ${where(q.r.M)}. ${q.r.doubt ? 'But part of the scene stands where it stood, so perhaps a big thing was moved and not the camera. Look at the pictures.' : 'This view is not in the recording.'}`, M: q.r.M, place: q.place, doubt: q.r.doubt }
  }
  const RANK = ['swapped', 'moved', 'lost', 'crept', 'still', 'single', 'restless', 'blank', 'rides', 'unread'], rank = x => RANK.indexOf(x.state)
  /** All cameras together -> the answer to the question: the head of the page and the first line of the tool.
      L: [{camera, state, short, title, text, largest, today}] as in the report; today: was there a second recording? */
  function answer(L, today) {
    const said = x => `“${x.camera}”`, stand = L.filter(k => rank(k) < 6), unread = L.filter(k => k.state === 'unread'), blind = unread.length ? ` ${unread.map(said).join(' and ')} could not be read.` : ''
    if (!stand.length) return { state: 'none', head: 'There is no standing camera here', text: L.map(k => k.title ? `${k.title}. ${k.text}` : `${k.camera}: ${k.text}`).join(' ') }
    const S = (today ? stand.filter(k => k.today).map(k => ({ camera: k.camera, ...k.today })) : stand.map(k => ({ px: k.largest, ...k }))).sort((a, b) => rank(a) - rank(b))
    if (!S.length) return { state: 'none', head: 'Today’s run has no camera to compare', text: 'No camera of today’s run has the name or the view of a standing camera in the recording.' + blind }
    const gone = today ? stand.filter(k => !k.today) : [], miss = (gone.length ? ` Today’s run has no camera ${gone.map(said).join(' or ')}.` : '') + blind
    const top = S[0], more = S.slice(1).filter(x => x.state !== 'still' && !(top.state === 'swapped' && x.state === 'swapped')), out = { state: top.state, camera: top.camera, px: top.px ?? null, doubt: !!top.doubt }, text = top.text + (more.length ? ` Also: ${more.map(x => `${said(x)} ${x.short}`).join('; ')}.` : '') + miss, many = S.length > 1
    const rides = L.filter(k => k.state === 'rides'), rode = rides.map(said).join(' and ')
    if (top.state === 'single') return { ...out, state: 'none', head: 'The recording is too short to compare with itself', text: 'One short episode gives only one view, so nothing can be said about a move inside it. Compare it with today: type a run recorded today, or use the live camera.' + blind }
    if (top.state === 'still') return today
      ? { ...out, head: many ? 'Yes. The cameras stand where they stood' : 'Yes. The camera stands where it stood', text: `${S.map(x => `${said(x)}: within ${px(Math.max(.1, x.px))} px`).join(', ')}. If the policy fails today, the place of ${many ? 'these cameras' : 'this camera'} is probably not the reason.${rode ? ` ${rode} on the arm ${rides.length > 1 ? 'were' : 'was'} not checked.` : ''}${miss} Look at the light, the objects, the gripper and the zero of the joints.` }
      : { ...out, head: many ? 'The cameras stood still' : 'The camera stood still', text: `${S.map(x => `${said(x)}: within ${px(Math.max(.1, x.px))} px`).join(', ')}, over ${top.over || 'the whole recording'}.${S.filter(x => x.rest).map(x => many ? ` ${said(x)}: ${x.rest}` : ' ' + x.rest).join('')}${miss} Now compare it with today: type a run recorded today, or use the live camera.` }
    const head = !today ? top.head || `${said(top)} ${top.short}` : top.state === 'swapped' ? 'Two cameras have changed places' : top.state === 'lost' ? `${said(top)} shows another view today` : top.doubt ? `Perhaps not. ${said(top)} looks ${px(top.px)} px off` : `No. ${said(top)} stands ${px(top.px)} px off`
    return { ...out, head, text }
  }
  return { name, px, answer, RANK, where, next, camera, today, letter, range, num, s }
})()
