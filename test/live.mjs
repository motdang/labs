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
const UA = 'Mozilla/5.0 (Linux; Android 10; SM-A107F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36 MotDangLabs/test'
let bad = 0
const ok = (t, v, x = '') => { if (!v) bad++; console.log(v ? '✓' : '✗', t, x) }
// the visit counter stays out of it, so a test is never counted as a person
const phone = async (o = {}) => { const c = await b.newContext({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: UA, acceptDownloads: true, ...o }); await c.route('**/static.cloudflareinsights.com/**', r => r.abort()); return c }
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
ok('arrival by a link is told once', sent.filter(x => x.item === 'lab:in').length === 1 && sent[0].page.includes('via=test'))
{ const s2 = sent.filter(x => x.item.startsWith('lab:fractals')); ok('reaction and note', s2.length === 2 && s2[0].item === 'lab:fractals:love' && s2[0].x === 1 && s2[1].note.includes('test note') && s2[1].page.includes('via=test'), JSON.stringify(s2[1])) }
for (const id of ['hongnam', 'motdang-app', 'baan', 'wiankhwa', 'thai-drawn']) {
  await p.goto(BASE + id + '/'); const o = p.locator('[data-open=apk]'); if (await o.count()) await o.tap()
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 30000 }), p.locator('a[download]').tap()]); const f = fs.readFileSync(await dl.path())
  ok('APK ' + id, f.subarray(0, 2).toString() === 'PK', Math.round(f.length / 1e3) + ' KB')
}
await p.goto(BASE + 'key/'); ok('key button goes to the group', !reg.testers.live || (await p.locator('[data-takekey]').getAttribute('href')) === reg.testers.url)
{ // states, and an app tried at this version moves down
  const apps = reg.inventions.filter(r => r.android && r.answers), now = apps.filter(r => !r.states.includes('public') && (r.states.includes('testing') || r.states.includes('apk')))
  ok('key page: who wants a tester', await p.locator('#now .app').count() === now.length, now.map(r => r.id).join(' ')); ok('key page: opening next', await p.locator('#next .app').count() === apps.filter(r => r.states.includes('opening')).length)
  ok('each app has its own package name', new Set(apps.map(r => r.android.package)).size === apps.length)
  await p.goto(BASE + now[0].id + '/'); await p.locator('[data-r=love]').tap(); await p.goto(BASE + 'key/'); ok('a tried app moves to Tried', await p.locator(`#done .app[data-app=${now[0].id}]`).count() === 1)
  await p.evaluate(([i]) => localStorage.setItem('lab-t:' + i, '0.0.1'), [now[0].id]); await p.reload(); ok('a new version comes back up', await p.locator(`#now .app.again[data-app=${now[0].id}]`).count() === 1)
}
{ // key holder: paint, pass, back room
  await p.goto(BASE + 'back/'); ok('back room is shut without a key', await p.locator('.toybox:visible').count() === 0)
  await p.evaluate(() => localStorage.setItem('lab-key', '1')); await p.goto(BASE + 'key/'); await p.locator('[data-ant="#3f78c9"]').tap(); ok('the ant takes its paint', await p.evaluate(() => getComputedStyle(document.querySelector('.badge ellipse')).fill) === 'rgb(63, 120, 201)')
  const [dl] = await Promise.all([p.waitForEvent('download'), p.evaluate(() => { navigator.canShare = undefined; document.querySelector('[data-pass]').click() })]); const f = fs.readFileSync(await dl.path()); ok('lab pass saves as a picture', f.subarray(1, 4).toString() === 'PNG', dl.suggestedFilename() + ' ' + Math.round(f.length / 1e3) + ' KB')
  await p.goto(BASE + 'back/'); await p.waitForTimeout(1500); const t = p.locator('.toybox figure:visible'), a = await t.innerText(); await p.locator('[data-step="1"]').tap(); await p.waitForTimeout(600); ok('back room: next toy', await t.innerText() !== a, a.trim())
}
{ // the shop: buying goes to Hongdam with the word, asking goes to the sales desk
  await p.goto(BASE + 'shop/'); const goods = reg.inventions.filter(r => r.trade); ok('shop lists everything for sale', await p.locator('.good:not(.all)').count() === goods.length, goods.length); ok('shop: no sideways scroll', await p.evaluate(() => document.documentElement.scrollWidth) <= 360)
  ok('every price is filled', await p.locator('a.offer[href*="hongdam.net/buy"]').evaluateAll(x => x.every(a => /[฿$]\d/.test(a.querySelector('.op').textContent))))
  await p.locator('.langs button[data-set=th]').tap(); await p.evaluate(() => addEventListener('click', e => { if (e.target.closest('a.offer')) e.preventDefault() })); const o = p.locator('a.offer[href*="c=wholesale-studio"]').first(); await o.tap(); ok('buy link carries language and word', /hongdam\.net\/th\/buy\/\?c=wholesale-studio&utm_source=labs\.test/.test(await o.getAttribute('href')), await o.getAttribute('href'))
  const asked = []; await p.route('https://hongdam.net/api/contact', r => { asked.push(JSON.parse(r.request().postData())); r.fulfill({ json: { ok: true, ref: 'Q-TEST00' }, headers: { 'access-control-allow-origin': '*' } }) })
  await p.locator('#machine-aquarium [data-ask=resell]').tap(); await p.locator('#ask textarea').fill('test'); await p.locator('#ask input').fill('test@example.org'); await p.locator('#ask .btn').tap(); await p.locator('#ask .yes:visible').waitFor({ timeout: 5000 })
  ok('a request reaches the desk', asked[0]?.service === 'Labs: Machine Aquarium · Reseller' && asked[0].email === 'test@example.org' && asked[0].via === 'labs.test' && asked[0].lang === 'th' && /^[a-z0-9]{8,24}$/.test(asked[0].k), JSON.stringify(asked[0])); ok('the request is counted for that invention', sent.some(x => x.item === 'lab:machine-aquarium:ask'))
  await p.unroute('https://hongdam.net/api/contact')
  // the desk itself, from this page: its trap field makes the answer come back without a ticket
  ok('Hongdam answers this page', await p.evaluate(() => fetch('https://hongdam.net/api/contact', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ website: 'x', message: 'x', email: 'a@example.org' }) }).then(r => r.json()).then(j => j.ok, () => false)))
}
{ // who made it
  await p.goto(BASE + 'record/'); ok('record lists every invention', await p.locator('.rec li').count() === reg.inventions.filter(r => r.answers).length)
  const j = await (await fetch(BASE + 'record.json', { headers: { 'user-agent': UA } })).json(), x = await (await fetch(BASE + 'feed.xml', { headers: { 'user-agent': UA } })).text(); ok('record.json and feed', j.inventions.length > 80 && j.creator.name === 'Nan Peacock' && x.includes('<entry>'))
  await p.goto(BASE + 'fractals/'); await p.locator('.ttl').tap(); ok('an invention names its maker', (await p.locator('#about .facts').innerText()).includes('Nan Peacock') && (await p.locator('#about .cite').innerText()).includes('Peacock, N.'))
}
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
