// test.mjs — in Node: codes in and out, the page's tags, and every verdict drawn to out/. node test.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { initWasm, Resvg } from '@resvg/resvg-wasm'
import { solve, wide } from './src/flow.mjs'
import { parse, page } from './src/page.mjs'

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
