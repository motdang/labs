// live.mjs: play the published Labs on a small, slow phone.
//   node test/live.mjs [base]      base defaults to https://motdang.net/labs/
// Reactions are sent for real once, to lab:selftest, and taken back.
import { chromium } from 'playwright-core'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
const BASE = process.argv[2] || 'https://motdang.net/labs/'
const cache = path.join(os.homedir(), 'Library/Caches/ms-playwright')
const d = fs.readdirSync(cache).filter(x => x.startsWith('chromium_headless_shell')).sort().pop()
const b = await chromium.launch({ executablePath: process.env.CHROME || path.join(cache, d, 'chrome-headless-shell-mac-arm64/chrome-headless-shell') })
const UA = 'Mozilla/5.0 (Linux; Android 10; SM-A107F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36'
let bad = 0
const ok = (t, v, x = '') => { if (!v) bad++; console.log(v ? '✓' : '✗', t, x) }
const phone = (o = {}) => b.newContext({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: UA, acceptDownloads: true, ...o })
const reg = await (await fetch(BASE + 'registry.json', { headers: { 'user-agent': UA } })).json()

{ // first visit: slow 3G-ish line, slow processor
  const c = await phone(), p = await c.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message))
  const s = await c.newCDPSession(p); await s.send('Network.enable'); await s.send('Network.emulateNetworkConditions', { offline: false, latency: 300, downloadThroughput: 1.6e6 / 8, uploadThroughput: 75e4 / 8 }); await s.send('Emulation.setCPUThrottlingRate', { rate: 4 })
  let bytes = 0; s.on('Network.loadingFinished', e => { bytes += e.encodedDataLength })
  const t = Date.now(); await p.goto(BASE, { waitUntil: 'domcontentloaded' }); await p.waitForSelector('.bench svg')
  const fcp = await p.evaluate(() => new Promise(r => { const f = performance.getEntriesByName('first-contentful-paint')[0]; f ? r(f.startTime) : new PerformanceObserver(l => r(l.getEntries()[0].startTime)).observe({ type: 'paint', buffered: true }) }))
  await p.waitForLoadState('load'); await p.waitForTimeout(1500)
  ok('first paint on a slow phone', fcp < 4000, Math.round(fcp) + ' ms'); ok('first load', bytes < 400e3, Math.round(bytes / 1e3) + ' KB in ' + (Date.now() - t - 1500) + ' ms')
  ok('every invention is listed', await p.locator('.card').count() === reg.inventions.filter(r => r.answers).length, await p.locator('.card').count())
  ok('no sideways scroll', await p.evaluate(() => document.documentElement.scrollWidth) <= 360); ok('no script errors', !errs.length, errs.join('; '))
  await c.close()
}
for (const [loc, l, w] of [['th-TH', 'th', 'แล็บมดแดง'], ['en-GB', 'en', 'Mot Dang Labs'], ['my-MM', 'my', 'ဓာတ်ခွဲခန်း']]) {
  const c = await phone({ locale: loc }), p = await c.newPage(); await p.goto(BASE)
  ok('language from the phone: ' + loc, (await p.locator('h1').innerText()).includes(w) && await p.evaluate(() => document.documentElement.lang) === l); await c.close()
}
const c = await phone(), p = await c.newPage(), sent = []
await p.route('**/feedback', (r) => { sent.push(JSON.parse(r.request().postData())); r.fulfill({ json: { ok: true } }) })
await p.goto(BASE + '?via=test'); await p.locator('.langs button[data-set=th]').tap(); ok('language button', (await p.locator('h1').innerText()).includes('แล็บมดแดง'))
await p.locator('.langs button[data-set=en]').tap()
await p.locator('.ant').first().tap({ position: { x: 30, y: 60 } }); ok('the ant answers', await p.locator('.ant.j').count() === 1)
await p.locator('rect[data-pull]').tap({ force: true }); await p.locator('.prize a').waitFor(); const to = await p.locator('.prize a').getAttribute('href'); await p.locator('.prize a').tap(); await p.waitForURL('**' + to); ok('the machine gives out an invention', true, to)
await p.locator('.ib.home').tap(); await p.waitForURL(BASE + '*'); ok('the ant goes back to the lab', await p.locator('.card').count() > 9); if (await p.locator('.prize:visible').count()) await p.locator('.prize .x').tap()
await p.locator('.chips button[data-g=android]').tap()
ok('Android shelf', await p.locator('.card:visible').count() === reg.inventions.filter(r => r.android).length); await p.locator('.chips button[data-g=all]').tap()
{ // a thumbnail plays
  const v = p.locator('canvas[data-toy=magnets]'); await v.scrollIntoViewIfNeeded(); await p.waitForTimeout(2500); const a = await v.screenshot(); await v.tap({ position: { x: 12, y: 12 } }); await p.waitForTimeout(150); ok('thumbnail answers a tap', !a.equals(await v.screenshot()))
}
await p.goto(BASE + 'fractals/'); await p.waitForTimeout(5000)
ok('invention plays in its page', !!(await p.frames()[1]?.locator('canvas').count()), p.frames()[1]?.url())
await p.locator('[data-r=love]').tap(); await p.locator('.note textarea').fill('test note'); await p.locator('.note button').tap(); await p.locator('.ok:visible').waitFor({ timeout: 4000 })
ok('reaction and note', sent.length === 2 && sent[0].item === 'lab:fractals:love' && sent[0].x === 1 && sent[1].note.includes('test note') && sent[1].page.includes('via=test'), JSON.stringify(sent[1]))
for (const id of ['hongnam', 'motdang-app', 'baan', 'wiankhwa', 'thai-drawn']) {
  await p.goto(BASE + id + '/'); const o = p.locator('[data-open=apk]'); if (await o.count()) await o.tap()
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 30000 }), p.locator('a[download]').tap()]); const f = fs.readFileSync(await dl.path())
  ok('APK ' + id, f.subarray(0, 2).toString() === 'PK', Math.round(f.length / 1e3) + ' KB')
}
await p.goto(BASE + 'key/'); ok('key button goes to the group', !reg.testers.live || (await p.locator('[data-takekey]').getAttribute('href')) === reg.testers.url); ok('lab key page', await p.locator('.apps a').count() === reg.inventions.filter(r => r.android && r.answers).length, reg.testers.live ? 'key is on' : 'key waits for the group')
await c.close()
{ // the feedback service itself, then take the vote back
  const u = 'https://mot-dang-claims.nanobotco.workers.dev/feedback', post = x => fetch(u, { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://motdang.net' }, body: JSON.stringify({ item: 'lab:selftest', x, page: '/labs/', lang: 'en', who: 'labs-selftest-0001' }) }).then(r => r.json())
  const a = await post(1), z = await post(0); ok('feedback is saved', a.ok && z.ok)
}
{ // every invention page, and every frame inside one
  const q = [...reg.inventions], miss = []
  await Promise.all([1].map(async () => { // one page every few seconds: motdang.net's gate allows 20 a minute
    await new Promise(r => setTimeout(r, 60000)); const c = await phone(), p = await c.newPage()
    while (q.length) {
      const r = q.shift(), e = []; try {
        const s = await p.goto(BASE + r.id + '/', { waitUntil: 'domcontentloaded', timeout: 45000 }); if (s.status() !== 200) e.push(s.status())
        const sw = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth, document.styleSheets.length, (document.querySelector('.stage') || document.body).getBoundingClientRect().height].join('/')); if (parseInt(sw) > 360) e.push('wide ' + sw)
        if (r.url && r.embed !== false) { const f = await (await p.waitForSelector('iframe', { state: 'attached' })).contentFrame(); await f.waitForLoadState('domcontentloaded', { timeout: 45000 }).catch(() => {}); await p.waitForTimeout(700); const n = await f.evaluate(() => document.body ? document.body.innerHTML.length : 0); if (!/^https?:/.test(f.url()) || n < 200) e.push('empty frame ' + f.url()) }
      } catch (x) { e.push(String(x).split('\n')[0].slice(0, 90)) }
      await p.waitForTimeout(r.url && r.url.includes('motdang.net') || !/^http/.test(r.url || 'http') ? 5500 : 2600)
      if (e.length) miss.push(r.id + ': ' + e.join(', '))
    } await c.close()
  })); ok(reg.inventions.length + ' invention pages', !miss.length, miss.join(' | '))
}
await b.close(); console.log(bad ? bad + ' failed' : 'all good'); process.exit(bad ? 1 : 0)
