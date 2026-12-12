// shots.mjs: photograph inventions at phone size for their posters.
//   node tools/shots.mjs [id ...]      no ids = those without a poster
// Picks the largest drawing in the first screens; a registry "shot" overrides:
//   {"y": 900}            top of the crop, in page pixels
//   {"sel": "#stage"}     centre the crop on this element
//   {"wait": 6000}        ms before the picture
//   {"land": true}        phone held sideways
//   {"hide": true}        leave words out of the picture
//   {"click": "button"}   tap this first
import { chromium } from 'playwright-core'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import http from 'node:http'
import { execFileSync } from 'node:child_process'

const root = path.resolve(import.meta.dirname, '..')
const cache = path.join(os.homedir(), 'Library/Caches/ms-playwright')
const exe = process.env.CHROME || (() => {
  const d = fs.readdirSync(cache).filter(x => x.startsWith('chromium_headless_shell')).sort().pop()
  return path.join(cache, d, 'chrome-headless-shell-mac-arm64/chrome-headless-shell')
})()
let ids = process.argv.slice(2)
const all = fs.readdirSync(path.join(root, 'registry')).map(f => JSON.parse(fs.readFileSync(path.join(root, 'registry', f))))
const jobs = all.filter(r => r.url && (ids.length ? ids.includes(r.id) : !fs.existsSync(path.join(root, 'posters', r.id + '.webp'))))
const srv = http.createServer((q, s) => {
  let p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (p.endsWith('/')) p += 'index.html'
  fs.readFile(p, (e, b) => { s.writeHead(e ? 404 : 200, { 'content-type': p.endsWith('.html') ? 'text/html' : 'application/octet-stream' }); s.end(b) })
}).listen(0)
const port = srv.address().port
const CH = 309
const browser = await chromium.launch({ executablePath: exe, args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] })
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'shots-'))
async function one(r) {
  const [W, H] = r.shot?.land ? [820, 412] : [412, 820], CW = r.shot?.land ? 549 : 412, CX = r.shot?.land ? (r.shot.x ?? 135) : 0, CY = r.shot?.land ? 412 : CH
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true, locale: 'en-US',
    userAgent: 'Mozilla/5.0 (Linux; Android 13; Pixel 6a) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36', extraHTTPHeaders: {} })
  const page = await ctx.newPage()
  try {
    const s = r.shot || {}
    await page.goto(/^https?:/.test(r.url) ? r.url : `http://127.0.0.1:${port}/${r.url}`, { waitUntil: 'load', timeout: 45000 })
    await page.waitForTimeout(2500)
    if (s.click) { await page.click(s.click, { timeout: 4000 }).catch(() => {}); await page.waitForTimeout(1200) }
    if (s.hide) await page.addStyleTag({ content: 'h1,h2,h3,p,nav,header,footer,button,a,.btn,.lede,.sub,[class*=lang],[class*=hint],[class*=sticky]{visibility:hidden!important}' + (s.hide === true ? '' : s.hide + '{visibility:hidden!important}') })
    const y = s.y ?? await page.evaluate(({ sel, CH }) => {
      const box = e => { const b = e.getBoundingClientRect(); return { y: b.top + scrollY, h: b.height, w: b.width, a: Math.min(b.width, innerWidth) * Math.min(b.height, 420) } }
      const els = sel ? [document.querySelector(sel)].filter(Boolean) : [...document.querySelectorAll('canvas,svg,video,img')].filter(e => { const b = box(e); return b.w > 220 && b.h > 150 && b.y < innerHeight * 4 && getComputedStyle(e).visibility !== 'hidden' })
      if (!els.length) return 0
      const best = els.map(e => ({ e, ...box(e) })).sort((a, b) => (b.e.tagName === 'CANVAS') * 40000 + b.a - (a.e.tagName === 'CANVAS') * 40000 - a.a)[0]
      return Math.max(0, best.h > CH * 1.8 ? best.y + Math.min(120, best.h * .15) : best.y + best.h / 2 - CH / 2)
    }, { sel: s.sel, CH })
    await page.evaluate(v => scrollTo(0, v), Math.max(0, y - 100))
    await page.waitForTimeout(s.wait ?? 2600)
    const top = await page.evaluate(() => scrollY)
    const png = path.join(tmp, r.id + '.png')
    await page.screenshot({ path: png, clip: { x: CX, y: Math.max(0, Math.min(H - CY, y - top)), width: CW, height: CY } })
    execFileSync('cwebp', ['-quiet', '-q', '62', '-resize', '480', '360', png, '-o', path.join(root, 'posters', r.id + '.webp')])
    console.log('✓', r.id, Math.round(y), fs.statSync(path.join(root, 'posters', r.id + '.webp')).size)
  } catch (e) { console.log('✗', r.id, String(e).split('\n')[0].slice(0, 120)) }
  await ctx.close()
}
const q = [...jobs]
await Promise.all([1, 2, 3, 4].map(async () => { while (q.length) await one(q.shift()) }))
await browser.close(); srv.close()
