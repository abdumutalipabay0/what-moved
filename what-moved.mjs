#!/usr/bin/env node
/* what-moved for agents and scripts: the same page, without a window. Needs Node 22+ and Chrome, nothing else. (MIT)

     node what-moved.mjs user/dataset                    did a camera move inside the recording?
     node what-moved.mjs user/dataset user/eval_dataset  does the camera stand where it stood?
     node what-moved.mjs ./my_dataset                    a folder on this computer works too, in both places

     --json              the numbers
     --picture out.png   the page as a picture

   Exit code 0: nothing moved. 1: something moved. 2: could not look, or not sure about some episodes.
   With two recordings the code is about the second one only. After 10 minutes it gives up with code 2. */
import { start } from './chrome.mjs'; import fs from 'node:fs'; import path from 'node:path'
const args = process.argv.slice(2), json = args.includes('--json'), say = t => console.log(json ? JSON.stringify({ error: t }) : 'Could not look. ' + t), stop = t => { say(t); process.exit(2) }
if (args.includes('--help') || args.includes('-h') || !args.length) { console.log(fs.readFileSync(new URL(import.meta.url), 'utf8').split('*/')[0].split('/*')[1].trim()); process.exit(args.length ? 0 : 2) }
const at = args.indexOf('--picture'), picture = at >= 0 ? args.splice(at, 2)[1] : null; if (at >= 0 && (!picture || picture.startsWith('--'))) stop('--picture needs a file name, for example --picture out.png')
const odd = args.find(x => x.startsWith('-') && x !== '--json'), names = args.filter(x => !x.startsWith('-')); if (odd) stop(`There is no option ${odd}. There are --json and --picture out.png.`)
if (!names.length || names.length > 2) stop(`Give one or two recordings, not ${names.length}.`)

// a folder is handed to the page through the small server of this tool, under /0/ or /1/; it does not leave the computer
const folder = s => /^[.~/\\]|^[A-Za-z]:/.test(s) || fs.statSync(s, { throwIfNoEntry: false })?.isDirectory(), local = names.map(s => folder(s) ? path.resolve(s.replace(/^~(?=\/)/, process.env.HOME || '~')) : null)
const map = p => { const m = /^\/([01])\/(.+)$/.exec(p), root = m && local[m[1]]; if (!root) return; const f = path.join(root, m[2]); return f.startsWith(root + path.sep) ? f : undefined }

let code = 2, c
try {
  for (const f of local) if (f && !fs.existsSync(path.join(f, 'meta/info.json'))) throw Error(fs.existsSync(f) ? `${f} has no meta/info.json, so it is not a LeRobot recording (or it is older than format 2.0)` : `There is no folder ${f}`)
  c = await start([], map); const p = await c.open('index.html'); await p.until('window.toy', 30000)
  const ask = []; for (const [i, s] of names.entries()) { if (local[i]) { ask.push({ base: `/${i}/`, name: path.basename(local[i]) }); continue } const n = await p.js(s => Words.name(s), s); if (!n.id) throw Error(n.path ? `There is no folder ${s}` : n.why || 'The name is empty.'); ask.push(n.id) }
  await p.js((a, b) => { look(a, b) }, ask[0], ask[1] || null); await p.until('window.report', 600000).catch(e => { throw /too long/.test(e.message) ? Error('It took longer than 10 minutes.') : e }); const r = await p.js('window.report')
  if (picture) await p.shot(picture, true)
  if (json) console.log(JSON.stringify(r, null, 1))
  else if (r.error) say(r.error)
  else {
    console.log(`${r.answer.head}\n${r.answer.text}\n\n${r.recording}${r.today ? ' and ' + r.today : ''}, ${r.episodes} episode${r.episodes === 1 ? '' : 's'}. Pixels of a picture 640 wide.`)
    for (const k of r.cameras) { console.log(`\n${k.camera}: ${k.short}${k.today ? `\n  today: ${k.today.short}. ${k.today.text}` : ''}`); if (k.places?.length > 1) console.log(k.places.map(p => `  place ${p.place}: ${p.from === p.to ? `episode ${p.from}` : `episodes ${p.from} to ${p.to}`}, ${p.px === null ? 'cannot be measured' : p.px + ' px from A'}`).join('\n')); if (k.during) console.log(`  in no place: ${await p.js(L => Words.which(L, 99), k.during)}, the camera moved meanwhile`); if (k.unsure) console.log(`  not sure: ${await p.js(L => Words.which(L, 99), k.unsure)}`) }
  }
  // "nothing moved" may only be said when every standing camera could be read, and every episode that was looked at has a place
  if (!r.error) code = r.answer.state === 'none' ? 2 : r.answer.state !== 'still' ? 1 : r.cameras.some(k => k.state === 'unread' || !r.today && (k.unsure || k.missing)) ? 2 : 0
} catch (e) { say(e.message) } finally { await c?.stop(); process.exit(code) }
