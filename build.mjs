// node build.mjs : puts src/ together into one file, index.html, that opens by itself, also without the net
import fs from 'node:fs'; import path from 'node:path'
const at = f => new URL('src/' + f, import.meta.url), read = f => fs.readFileSync(at(f), 'utf8'), base64 = f => fs.readFileSync(at(f)).toString('base64')
const folder = d => Object.fromEntries(fs.readdirSync(at(d), { recursive: true }).map(f => f.split(path.sep).join('/')).filter(f => fs.statSync(at(d + '/' + f)).isFile() && f !== 'truth.json').sort().map(f => [f, base64(d + '/' + f)]))
const example = { desk: folder('example/desk'), desk_today: folder('example/desk_today') }
const js = ['look.js', 'film.js', 'parquet.js', 'lerobot.js', 'ride.js', 'scan.js', 'words.js', 'stage.js', 'page.js'].map(read).join('\n').replaceAll('</script', '<\\/script')
const page = read('page.html').replace('/*CSS*/', () => read('page.css')).replace('/*THEN*/', () => base64('example/then.jpg')).replace('/*NOW*/', () => base64('example/now.jpg')).replace('/*EXAMPLE*/', () => JSON.stringify(example)).replace('/*JS*/', () => js)
if (process.argv.includes('--check')) { const same = fs.readFileSync(new URL('index.html', import.meta.url), 'utf8') === page; console.log(same ? 'index.html is up to date' : 'index.html is older than src/. Run: node build.mjs'); process.exit(same ? 0 : 1) }
fs.writeFileSync(new URL('index.html', import.meta.url), page)
