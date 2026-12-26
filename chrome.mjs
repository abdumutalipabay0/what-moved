/* A small driver for a throwaway Chrome without a window, used by the command line tool and the tests. It serves this folder on 127.0.0.1.
   Every page has a context of its own that lives in memory only; the profile folder is deleted at the end. Needs Node 22+ and Chrome, no package. (MIT) */
import { spawn } from 'node:child_process'; import fs from 'node:fs'; import http from 'node:http'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath } from 'node:url'
export const ROOT = path.dirname(fileURLToPath(import.meta.url)), sleep = ms => new Promise(ok => setTimeout(ok, ms))
const TYPES = { '.js': 'text/javascript', '.html': 'text/html; charset=utf-8', '.json': 'application/json', '.mp4': 'video/mp4', '.png': 'image/png', '.jpg': 'image/jpeg' }
const PLACES = [process.env.CHROME, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/snap/bin/chromium', 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe']

/** map: an own rule for some addresses, path -> file on the disk or undefined */
export async function serve(map = () => { }) {
  const site = http.createServer((q, a) => {
    let p; try { p = decodeURIComponent(new URL(q.url, 'http://x').pathname) } catch { return a.writeHead(400).end() }
    const f = map(p) || path.join(ROOT, path.normalize(p)), own = f.startsWith(ROOT + path.sep) || !!map(p); if (!own || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return a.writeHead(404).end('no')
    const n = fs.statSync(f).size, m = /bytes=(\d+)-(\d+)/.exec(q.headers.range || ''), h = { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }
    if (m) { const from = +m[1], to = Math.min(n, +m[2] + 1); if (from >= to) return a.writeHead(416, { ...h, 'content-range': `bytes */${n}` }).end(); a.writeHead(206, { ...h, 'content-range': `bytes ${from}-${to - 1}/${n}`, 'content-length': to - from }); return fs.createReadStream(f, { start: from, end: to - 1 }).pipe(a) }
    a.writeHead(200, { ...h, 'content-length': n }); fs.createReadStream(f).pipe(a)
  })
  await new Promise(ok => site.listen(0, '127.0.0.1', ok)); return { port: site.address().port, close: () => { site.close(); site.closeAllConnections?.() } }
}

export async function start(flags = [], map) {
  const CHROME = PLACES.find(p => p && fs.existsSync(p)); if (!CHROME) throw Error('Chrome was not found. Set the variable CHROME to its program file.')
  const site = await serve(map), home = fs.mkdtempSync(path.join(os.tmpdir(), 'what-moved-'))
  const child = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${home}`, '--no-first-run', '--disable-extensions', '--hide-scrollbars', '--disable-background-networking', '--disable-component-update', '--disable-sync', '--disable-default-apps', '--no-pings', '--disable-features=OptimizationHints,OptimizationGuideModelDownloading,AutofillServerCommunication,MediaRouter,Translate', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', ...process.env.CI ? ['--no-sandbox'] : [], ...flags, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] })
  const ended = new Promise(ok => child.once('exit', ok)), stop = async () => { child.kill(); const late = setTimeout(() => child.kill('SIGKILL'), 5000); await ended; clearTimeout(late); site.close(); fs.rmSync(home, { recursive: true, force: true, maxRetries: 5 }) }
  process.once('exit', () => { child.kill(); try { fs.rmSync(home, { recursive: true, force: true }) } catch { } }); for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.once(s, () => process.exit(1))
  const ws = new WebSocket(await new Promise((ok, no) => { let s = ''; child.stderr.on('data', d => { s += d; const m = s.match(/DevTools listening on (ws:\S+)/); if (m) ok(m[1]) }); child.once('exit', () => no(Error('Chrome stopped at once: ' + s.slice(-400)))); setTimeout(() => no(Error('Chrome did not start: ' + s.slice(-400))), 60000).unref() })); await new Promise(ok => ws.onopen = ok)
  const waits = new Map, heard = new Map; let id = 0, dead = false; const send = (method, params = {}, sessionId) => new Promise((ok, no) => { if (dead) return no(Error('Chrome has stopped')); waits.set(++id, [ok, no, method]); ws.send(JSON.stringify({ id, method, params, ...sessionId && { sessionId } })) })
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id) { const [ok, no, w] = waits.get(m.id); waits.delete(m.id); m.error ? no(Error(w + ': ' + m.error.message)) : ok(m.result) } else heard.get(m.sessionId)?.(m) }
  const gone = () => { dead = true; for (const [, no] of waits.values()) no(Error('Chrome has stopped')); waits.clear() }; ws.onclose = gone; child.once('exit', gone)          // nobody waits for a browser that is not there any more
  /** file: a path under this folder or a full address. first: JavaScript that runs before the page */
  async function open(file, { width = 1280, height = 860, mobile = false, dark = false, scale = 1, log = false, first = '' } = {}) {
    const { browserContextId } = await send('Target.createBrowserContext'), { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId, width, height }), { sessionId: s } = await send('Target.attachToTarget', { targetId, flatten: true }), errors = []
    heard.set(s, m => { const p = m.params; if (m.method === 'Runtime.exceptionThrown') errors.push(p.exceptionDetails.exception?.description || p.exceptionDetails.text); if (m.method === 'Runtime.consoleAPICalled') { const t = p.args.map(a => a.value ?? a.description).join(' '); if (p.type === 'error') errors.push(t); if (log) console.log(t) } })
    await send('Runtime.enable', {}, s); await send('Page.enable', {}, s); await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile }, s); if (mobile) await send('Emulation.setTouchEmulationEnabled', { enabled: true }, s); await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: dark ? 'dark' : 'light' }] }, s)
    if (first) await send('Page.addScriptToEvaluateOnNewDocument', { source: first }, s)
    await send('Page.navigate', { url: /^(file|https?):/.test(file) ? file : `http://127.0.0.1:${site.port}/${file}` }, s); await sleep(400)
    const js = async (f, ...a) => { const r = await send('Runtime.evaluate', { expression: typeof f === 'string' ? f : `(${f})(...${JSON.stringify(a)})`, awaitPromise: true, returnByValue: true, userGesture: true }, s); if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value }
    const until = async (f, ms = 60000) => { const t = Date.now(); for (;;) { if (await js(`Promise.resolve(${f}).then(Boolean)`).catch(() => false)) return Date.now() - t; if (dead) throw Error('Chrome has stopped'); if (Date.now() - t > ms) throw Error('waited too long for ' + f + ' ' + errors.join('|')); await sleep(60) } }
    const shot = async (p, full) => { if (full) { const h = await js('document.documentElement.scrollHeight'); await send('Emulation.setDeviceMetricsOverride', { width, height: h, deviceScaleFactor: scale, mobile }, s); await sleep(300) } const r = await send('Page.captureScreenshot', { format: 'png' }, s); if (full) await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile }, s); if (p) fs.writeFileSync(p, Buffer.from(r.data, 'base64')); return r.data }
    return { js, until, shot, errors, send: (m, p) => send(m, p, s), close: async () => { heard.delete(s); await send('Target.closeTarget', { targetId }).catch(() => { }); await send('Target.disposeBrowserContext', { browserContextId }).catch(() => { }) } }
  }
  return { open, stop, port: site.port, path: CHROME, pid: child.pid }
}
