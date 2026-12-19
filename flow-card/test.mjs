// test.mjs — in Node: codes in and out, the page's tags, and every verdict drawn to out/. node test.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { initWasm, Resvg } from '@resvg/resvg-wasm'
import { solve, wide } from './src/flow.mjs'
import { parse, page } from './src/page.mjs'
import { read, post, plan, score } from './src/board.mjs'

const ok = (c, m) => { if (!c) { console.error('FAIL', m); process.exitCode = 1 } }
await initWasm(readFileSync(createRequire(import.meta.url).resolve('@resvg/resvg-wasm/index_bg.wasm')))
const FONTS = ['ExtraBold', 'SemiBold', 'Regular'].map((n) => new Uint8Array(readFileSync(new URL(`./fonts/Prompt-${n}.ttf`, import.meta.url))))
mkdirSync(new URL('./out/', import.meta.url), { recursive: true })

ok(parse('/labs/f/0-0-5-42-1').code === '0-0-5-42-1' && !parse('/labs/f/0-0-5-42-1').png, 'parse page')
ok(parse('/labs/f/0-0-4-42-0-58.58.58.47.73.png').png, 'parse png')
for (const bad of ['/labs/f/', '/labs/f/x', '/labs/f/9-0-5-42-1', '/labs/f/0-0-5-42-1/extra', '/labs/f/<script>']) ok(!parse(bad) || !solve(parse(bad).code), 'refuse ' + bad)
ok(solve('0-0-4-42-0').code === '0-0-0-42-0', 'My timing with no numbers falls back, as the app does')
const same = solve('0-0-4-42-0-52.52.52.17.47')
ok(Math.abs(same.gain) < 1e-9 && same.v === 3, 'reference numbers give no change')

const own = solve('0-0-5-42-0-d1660.590.700.411.296'), plain = solve('0-0-5-42-0')
ok(own && own.code === '0-0-5-42-0-d1660.590.700.411.296' && own.counts.v[0] === 1660, 'own counts ride in the code')
ok(Math.abs(own.hoursSaved - plain.hoursSaved) < 6, 'the model\'s own guesses as counts land near the plain result: ' + own.hoursSaved + ' / ' + plain.hoursSaved)
ok(plain.counts === null && solve('0-0-5-42-0').hoursSaved === plain.hoursSaved, 'own counts do not leak into the next code')
ok(parse('/labs/f/0-0-5-42-0-d1660.590.700.411.296.json').json && parse('/labs/f/0-0-5-42-0.json').code === '0-0-5-42-0', 'parse json')
ok(solve('0-0-4-42-0-58.58.58.46.79-d2400.1500.3000.60.60') !== undefined, 'heavy counts answer or give null, no throw')
// the leaderboard, on a stand-in store
const store = new Map(), kv = { get: async (k) => store.get(k) ?? null, put: async (k, v) => { store.set(k, v) } }
ok(plan([58, 58, 58, 46, 79]) === '58.58.58.46.79' && plan([52, 52, 52, 0, 7]) === '52.52.52.0.7', 'plan text')
for (const bad of [[57, 58, 58, 46, 79], [58, 58, 58, 46], [58, 58, 74, 0, 0], [58, 58, 58, 110, 0], ['58', 58, 58, 0, 0]]) ok(plan(bad) === null, 'refuse plan ' + bad)
const b0 = await read(kv, 0, 0)
ok(b0.top.length === 0 && b0.house.length === 5 && b0.house[0].score > 0, 'empty board with the five ideas')
ok((await post(kv, { site: 0, test: 0, plan: [58, 58, 58, 46, 79], face: 99, number: 1 })).why === 'input', 'refuse a face out of range')
ok((await post(kv, { site: 0, test: 0, plan: [72, 72, 72, 0, 0], face: 1, number: 1 })).ok === false, 'a plan that frowns or loses stays off')
const wave = [52, 52, 52, 47, 73], p1 = await post(kv, { site: 0, test: 0, plan: wave, face: 3, number: 42 }, 1000)
ok(p1.ok && p1.rank === 1 && p1.first && Math.abs(p1.score - b0.house[0].score) < 0.01, 'green wave as My timing scores as the idea does: ' + p1.score + ' / ' + b0.house[0].score)
const p2 = await post(kv, { site: 0, test: 0, plan: wave, face: 5, number: 7 }, 2000)
ok(p2.ok && !p2.first && p2.top.length === 1 && p2.top[0].a === 3, 'the first to post a timing keeps it')
ok(score(0, 0, 4, '52.52.52.47.73').clean === true, 'score is steady')
console.log('board ok', JSON.stringify(p1.top), b0.house.map((x) => x.score + (x.clean ? '' : '*')).join(' '))

const seen = new Set()
let slow = 0
for (const code of ['0-0-5-42-0', '0-0-5-42-1', '0-0-7-42-1', '0-0-3-42-0', '0-0-0-42-0', '0-0-4-42-0-52.52.52.17.47', '1-1-6-7-1', '2-5-9-123456789-0', '3-2-1-42-1', '0-2-9-42-0']) {
  const t = Date.now(), s = solve(code), svg = wide(), ms = Date.now() - t
  slow = Math.max(slow, ms)
  seen.add(s.v)
  const png = new Resvg(svg, { font: { fontBuffers: FONTS, loadSystemFonts: false, defaultFontFamily: 'Prompt' } }).render().asPng()
  ok(png.length > 20000, 'png ' + code)
  writeFileSync(new URL(`./out/${code}.png`, import.meta.url), png)
  const html = page(code)
  for (const tag of ['og:title', 'og:description', 'og:image:alt', 'summary_large_image', `/labs/f/${s.code}.png`, `#c-${s.code}`]) ok(html.includes(tag), tag + ' ' + code)
  console.log(code, s.stamp, s.gain.toFixed(1), ms + ' ms', (png.length / 1024 | 0) + ' KB')
}
ok(seen.size === 4, 'all four verdicts drawn: ' + [...seen])
console.log(process.exitCode ? 'FAILED' : 'card ok', '· slowest model run', slow, 'ms')
