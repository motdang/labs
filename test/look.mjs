// look.mjs: photograph the built pages at phone size, from out/, without publishing.
//   node test/look.mjs <folder> [path[:lang] ...]
import { chromium } from 'playwright-core'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import http from 'node:http'
const [dir, ...want] = process.argv.slice(2), root = path.resolve(import.meta.dirname, '../out'), cache = path.join(os.homedir(), 'Library/Caches/ms-playwright')
const T = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.woff2': 'font/woff2', '.json': 'application/json', '.xml': 'application/xml' }
const srv = http.createServer((q, s) => { let p = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (p.endsWith('/')) p += 'index.html'; fs.readFile(p, (e, b) => { s.writeHead(e ? 404 : 200, { 'content-type': T[path.extname(p)] || 'application/octet-stream' }); s.end(b) }) }).listen(0)
const d = fs.readdirSync(cache).filter(x => x.startsWith('chromium_headless_shell')).sort().pop()
const b = await chromium.launch({ executablePath: process.env.CHROME || path.join(cache, d, 'chrome-headless-shell-mac-arm64/chrome-headless-shell') })
for (const w of want.length ? want : ['', 'shop/', 'key/', 'back/', 'record/', 'mottie/', 'machine-aquarium/']) {
  const [p0, l = 'en', key = ''] = w.split(':'), c = await b.newContext({ viewport: { width: 360, height: 740 }, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (Linux; Android 10; SM-A107F) Chrome/120 Mobile MotDangLabs/test' }), p = await c.newPage()
  await p.route('**/feedback', r => r.fulfill({ json: { ok: true } })); p.on('pageerror', e => console.log('✗', w, e.message)); p.on('console', m => m.type() === 'error' && !/Failed to load/.test(m.text()) && console.log('·', w, m.text()))
  await p.addInitScript(([l, k]) => { localStorage.setItem('lab-lang', l); if (k) localStorage.setItem('lab-key', '1') }, [l, key])
  const [pp, tap] = p0.split('#'); await p.goto(`http://127.0.0.1:${srv.address().port}/labs/${pp}`); await p.waitForTimeout(1200)
  if (tap) { await p.locator(tap === 'about' ? '[data-open=about]' : `[data-ask=${tap}]`).first().tap(); await p.waitForTimeout(500) }
  const wide = await p.evaluate(() => document.documentElement.scrollWidth); if (wide > 360) console.log('✗ wide', w, wide)
  await p.screenshot({ path: path.join(dir, (w.replace(/[/:#]/g, '_') || 'index') + '.png'), fullPage: !tap && !/^$/.test(pp) && pp !== 'mottie/' ? true : false }); await c.close()
}
await b.close(); srv.close()
