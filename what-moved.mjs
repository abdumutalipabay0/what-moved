#!/usr/bin/env node
/* what-moved for agents and scripts: the same page, without a window. Needs Node 22+ and Chrome, nothing else. (MIT)

     node what-moved.mjs user/dataset                    did a camera move inside the recording?
     node what-moved.mjs user/dataset user/eval_dataset  does the camera stand where it stood?
     node what-moved.mjs ./my_dataset                    a folder on this computer works too, in both places

     --json              the numbers
     --picture out.png   the page as a picture

   Exit code 0: nothing moved. 1: something moved. 2: could not look. */
import { start } from './chrome.mjs'; import fs from 'node:fs'; import path from 'node:path'
const args = process.argv.slice(2), at = args.indexOf('--picture'), picture = at >= 0 ? args.splice(at, 2)[1] : null, json = args.includes('--json'), names = args.filter(x => !x.startsWith('--')).slice(0, 2)
if (!names.length) { console.log(fs.readFileSync(new URL(import.meta.url), 'utf8').split('*/')[0].split('/*')[1].trim()); process.exit(2) }

// a folder is handed to the page through the small server of this tool, under /0/ or /1/; it does not leave the computer
const folder = s => /^[.~/\\]|^[A-Za-z]:/.test(s) || fs.existsSync(path.join(s, 'meta/info.json')), local = names.map(s => folder(s) ? path.resolve(s.replace(/^~(?=\/)/, process.env.HOME || '~')) : null)
const map = p => { const m = /^\/([01])\/(.+)$/.exec(p), root = m && local[m[1]]; if (!root) return; const f = path.join(root, m[2]); return f.startsWith(root + path.sep) ? f : undefined }
const ask = names.map((s, i) => local[i] ? { base: `/${i}/`, name: path.basename(local[i]) } : s.replace(/^https?:\/\/huggingface\.co\/(datasets\/)?/, '').split(/[?#]/)[0].split('/').slice(0, 2).join('/'))

let code = 2, c
try {
  for (const f of local) if (f && !fs.existsSync(path.join(f, 'meta/info.json'))) throw Error(`${f} has no meta/info.json, so it is not a LeRobot recording`)
  c = await start([], map); const p = await c.open('index.html'); await p.until('window.toy', 30000); await p.js((a, b) => { look(a, b) }, ask[0], ask[1] || null); await p.until('window.report', 600000); const r = await p.js('window.report')
  if (picture) await p.shot(picture, true)
  if (json) console.log(JSON.stringify(r, null, 1))
  else if (r.error) console.log('Could not look. ' + r.error)
  else {
    console.log(`${r.answer.head}\n${r.answer.text}\n\n${r.recording}${r.today ? ' and ' + r.today : ''}, ${r.episodes} episodes. Pixels of a picture 640 wide.`)
    for (const k of r.cameras) { console.log(`\n${k.camera}: ${k.short}${k.today ? `\n  today: ${k.today.short}. ${k.today.text}` : ''}`); if (k.places?.length > 1) console.log(k.places.map(p => `  place ${p.place}: episodes ${p.from} to ${p.to}, ${p.px === null ? 'cannot be measured' : p.px + ' px from A'}`).join('\n')) }
  }
  code = r.error || !r.cameras.some(k => k.places) ? 2 : r.cameras.some(k => k.today ? k.today.state !== 'still' : ['moved', 'crept'].includes(k.state)) ? 1 : 0
} catch (e) { console.log(json ? JSON.stringify({ error: e.message }) : 'Could not look. ' + e.message) } finally { await c?.stop(); process.exit(code) }
