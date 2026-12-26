/* what-moved: where a LeRobot recording keeps its episodes and films. Works for a data set name on the hub and for a folder dropped on the page. Formats 2.0, 2.1, 3.0. (MIT) */
const LeRobot = (() => {
  const HUB = 'https://huggingface.co/datasets/'
  const fill = (s, o) => s.replace(/\{(\w+)(?::0?(\d+)d)?\}/g, (_, k, n) => n ? String(o[k]).padStart(+n, '0') : o[k])
  const OLD = v => Object.assign(Error(`It has the format ${v}. This page reads 2.0, 2.1 and 3.0.`), { head: 'This recording has an old format' })
  /** x: 'user/name' on the hub, {base: 'http://...'} for a folder somebody serves, or a list of Files with webkitRelativePath */
  async function open(x) {
    let get
    const path = p => p.split('/').map(encodeURIComponent).join('/')
    if (x.base) get = p => x.base + path(p)
    else if (typeof x === 'string') get = p => HUB + path(x) + '/resolve/main/' + path(p)
    else { const at = f => f.path || f.webkitRelativePath, deep = f => at(f).split('/').length, all = x.filter(f => /(^|\/)meta\/info\.json$/.test(at(f))).sort((a, b) => deep(a) - deep(b)), top = all.filter(f => deep(f) === deep(all[0])), root = all[0]
      if (!root) throw x.some(f => /(^|\/)meta_data\/info\.json$/.test(at(f))) ? OLD('1.x') : Object.assign(Error('It has no file meta/info.json. Open the folder that holds “meta”, “data” and “videos”.'), { head: 'This folder is not a LeRobot recording' })
      if (top.length > 1) { const names = top.map(f => at(f).split('/').slice(-3)[0]).sort(); throw Object.assign(Error(`${names.slice(0, 6).map(n => `“${n}”`).join(', ')}${names.length > 6 ? ` and ${names.length - 6} more` : ''}. Open only one of them.`), { head: `This folder holds ${top.length} recordings` }) }
      const base = at(root).replace(/meta\/info\.json$/, ''), m = new Map(x.map(f => [(f.path || f.webkitRelativePath), f])); get = p => m.get(base + p) || null }
    const ask = async g => { for (let k = 0; ; k++) try { return await fetch(g, { signal: AbortSignal.timeout(20000) }) } catch (e) { if (k > 1 || !navigator.onLine) throw e; await new Promise(o => setTimeout(o, 700 * 2 ** k)) } }          // a short break of the line is not the end
    const text = async p => { const g = get(p); if (!g) throw Object.assign(Error(`The folder has no file “${p}”.`), { head: 'This recording is not complete' }); if (g instanceof Blob) return g.text(); const r = await ask(g); if (!r.ok) throw Object.assign(Error('Hugging Face answered ' + r.status), { code: r.status, meta: p, gated: r.headers.get('x-error-code') === 'GatedRepo', id: typeof x === 'string' ? x : '' }); return r.text() }
    const info = await text('meta/info.json').then(s => { try { return JSON.parse(s) } catch { throw Object.assign(Error('The file meta/info.json is damaged.'), { head: 'This recording cannot be read' }) } }), v = parseFloat(String(info.codebase_version || '').replace('v', '')), cams = Object.keys(info.features || {}).filter(k => info.features[k].dtype === 'video').map(k => ({ key: k, name: k.replace(/^observation\.(images\.)?/, ''), shape: info.features[k].shape, depth: !!(info.features[k].info || {})['video.is_depth_map'] }))
    if (!(v >= 2)) throw OLD(info.codebase_version || 'without a number'); if (v >= 4) throw Object.assign(Error(`It has the format ${info.codebase_version}. This page reads 2.0, 2.1 and 3.0.`), { head: 'This recording is newer than this page' })
    if (!cams.length) throw Object.assign(Error(Object.values(info.features || {}).some(f => f.dtype === 'image') ? 'Its pictures lie one by one in the tables. This page reads only films (mp4).' : 'It holds only numbers.'), { head: 'This recording has no films' })
    const set = { id: typeof x === 'string' ? x : x.name || 'your folder', v, info, cams, get, fps: info.fps, robot: info.robot_type, eps: null }
    if (v < 3) { const L = (await text('meta/episodes.jsonl')).split('\n').filter(s => s.trim()).map(s => JSON.parse(s)); set.eps = L.map(e => ({ n: e.episode_index, len: e.length }))
      set.film = (e, cam) => ({ file: fill(info.video_path || 'videos/chunk-{episode_chunk:03d}/{video_key}/episode_{episode_index:06d}.mp4', { episode_chunk: Math.floor(e.n / (info.chunks_size || 1000)), video_key: cam, episode_index: e.n }), from: 0, to: e.len / info.fps }) }
    else { const T = {}, want = ['episode_index', 'length', 'data/chunk_index', 'data/file_index', ...cams.flatMap(c => ['chunk_index', 'file_index', 'from_timestamp', 'to_timestamp'].map(k => `videos/${c.key}/${k}`))]; let seen = 0
      for (let c = 0, f = 0; seen < info.total_episodes; f++) { const file = `meta/episodes/chunk-${String(c).padStart(3, '0')}/file-${String(f).padStart(3, '0')}.parquet`, g = get(file); let P; try { if (!g) throw { code: 404 }; P = await Parquet.read(Film.source(g), want) } catch (e) { if (e.code === 'open') Object.assign(e, { file, id: typeof x === 'string' ? x : x.name || '' }); if (e.code !== 404) throw e; if (!f) break; c++; f = -1; continue } for (const k in P) (T[k] ||= []).push(...P[k]); seen = T.episode_index.length }
      if (!T.episode_index) throw Object.assign(Error('The list of episodes (meta/episodes) is missing.'), { head: 'This recording is not complete' })
      set.eps = T.episode_index.map((n, i) => ({ n, len: T.length[i], i, data: T['data/chunk_index'] && [T['data/chunk_index'][i], T['data/file_index'][i]] })).sort((a, b) => a.n - b.n)
      set.film = (e, cam) => { const q = k => T[`videos/${cam}/${k}`][e.i]; return { file: fill(info.video_path, { video_key: cam, chunk_index: q('chunk_index'), file_index: q('file_index') }), from: q('from_timestamp'), to: q('to_timestamp') } } }
    if (!set.eps.length) throw Object.assign(Error('The list of episodes is empty.'), { head: 'This recording has no episodes' })
    // the joint readings: which numbers the arm reported at which picture
    const key = ['observation.state', 'action'].find(k => info.features[k]?.shape?.length === 1), wide = key ? info.features[key].shape[0] : 0, LIMIT = 3e6, sheets = new Map; let paid = 0          // the readings are a help, not worth more than a few megabytes
    set.joints = key ? { names: [info.features[key].names?.motors || info.features[key].names].flat().filter(x => typeof x === 'string'), wide } : null
    const sheet = file => { if (!sheets.has(file) && paid > LIMIT) return null; if (!sheets.has(file)) sheets.set(file, (async () => { const g = get(file); if (!g) return null; const src = Film.source(g), P = await Parquet.read(src, [key, 'episode_index'], LIMIT); paid += src.paid || 0; const at = new Map; P.episode_index.forEach((e, i) => at.has(e) || at.set(e, i)); return { v: P[key], at } })()); return sheets.get(file) }
    /** episode -> a function from the number of a picture to the readings of the joints, or null when they are not there */
    set.readings = async e => { if (!key) return null; const o = { episode_chunk: Math.floor(e.n / (info.chunks_size || 1000)), episode_index: Math.floor(e.n), chunk_index: e.data?.[0], file_index: e.data?.[1] }
      const s = await sheet(fill(info.data_path || 'data/chunk-{episode_chunk:03d}/episode_{episode_index:06d}.parquet', o))?.catch(() => null), a = s?.at.get(Math.floor(e.n)); if (a == null || (a + e.len) * wide > s.v.length) return null
      return i => { const k = (a + Math.max(0, Math.min(e.len - 1, i))) * wide; return s.v.slice(k, k + wide) } }
    const opened = new Map
    set.reel = file => { if (!opened.has(file)) { const g = get(file); opened.set(file, g ? Film.open(g) : Promise.reject(Object.assign(Error('missing in the folder: ' + file), { code: 'nofilm', file }))) } return opened.get(file) }
    return set
  }
  return { open }
})()
