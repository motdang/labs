// cards.mjs: the 1200×630 picture each page shows when its link is shared.
//   node tools/cards.mjs [id ...]     no ids = every invention, the index and the key
import { chromium } from 'playwright-core'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
const root = path.resolve(import.meta.dirname, '..'), cache = path.join(os.homedir(), 'Library/Caches/ms-playwright')
const d = fs.readdirSync(cache).filter(x => x.startsWith('chromium_headless_shell')).sort().pop()
const b = await chromium.launch({ executablePath: process.env.CHROME || path.join(cache, d, 'chrome-headless-shell-mac-arm64/chrome-headless-shell') })
const p = await b.newPage({ viewport: { width: 1200, height: 630 } })
const b64 = f => fs.readFileSync(path.join(root, f)).toString('base64')
const faces = [['Prompt', 600, 'prompt-600'], ['Prompt', 400, 'prompt-400'], ['Chonburi', 400, 'chonburi-400']].flatMap(([n, w, f]) => ['latin', 'thai'].map(s => `@font-face{font-family:${n};font-weight:${w};src:url(data:font/woff2;base64,${b64(`src/fonts/${f}-${s}.woff2`)});unicode-range:${s === 'thai' ? 'U+0E00-0E7F' : 'U+0-24FF'}}`)).join('')
const bench = execFileSync('python3', ['-c', 'import sys;sys.path.insert(0,"tools");import labs;print(labs.bench())'], { cwd: root }).toString()
const ant = execFileSync('python3', ['-c', 'import sys;sys.path.insert(0,"tools");import labs;print(labs.MINI)'], { cwd: root }).toString()
const css = `${faces}*{box-sizing:border-box}body{margin:0;width:1200px;height:630px;overflow:hidden;color:#2a1e16;font:400 34px/1.35 Prompt;background:#d9f0ea;background-image:linear-gradient(#c3e2da 4px,transparent 4px),linear-gradient(90deg,#c3e2da 4px,transparent 4px);background-size:90px 90px}h1{font:400 78px/1.12 Chonburi;margin:0}.f{border:7px solid #2a1e16;border-radius:36px;overflow:hidden;background:#fdf0d2;box-shadow:0 12px 0 #2a1e16}.prize,.say,.cap,.bub{display:none}.tag{background:#c13a2e;color:#fff;border:5px solid #2a1e16;border-radius:99px;padding:6px 26px;font-weight:600;font-size:28px;display:inline-block}`
async function shot(name, body) { await p.setContent(`<style>${css}</style>${body}`); await p.evaluate(() => document.fonts.ready); await p.evaluate(() => { const h = document.querySelector('[data-fit]'); for (let z = h ? parseFloat(h.style.fontSize) : 0; h && h.scrollWidth > h.clientWidth && z > 30;) h.style.fontSize = --z + 'px' }); await p.waitForTimeout(60); await p.screenshot({ path: path.join(root, 'cards', name + '.jpg'), type: 'jpeg', quality: 80 }) }
fs.mkdirSync(path.join(root, 'cards'), { recursive: true })
const want = process.argv.slice(2), regs = fs.readdirSync(path.join(root, 'registry')).map(f => JSON.parse(fs.readFileSync(path.join(root, 'registry', f))))
const e = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')
for (const r of regs) {
  if (want.length && !want.includes(r.id) || !fs.existsSync(path.join(root, 'posters', r.id + '.webp'))) continue
  const n = r.name.en, big = n.length > 24 ? 52 : n.length > 15 ? 62 : 76
  await shot(r.id, `<div style="position:absolute;left:44px;top:60px;width:640px;height:490px;" class="f"><img src="data:image/webp;base64,${b64(`posters/${r.id}.webp`)}" style="width:100%;height:100%;object-fit:cover;display:block"></div><div style="position:absolute;left:726px;right:36px;top:40px;bottom:134px;display:flex;flex-direction:column;justify-content:center;gap:16px"><h1 data-fit style="font-size:${big}px">${e(n)}</h1>${r.name.th !== n ? `<div style="font-weight:600;font-size:38px">${e(r.name.th)}</div>` : ''}<div style="font-size:31px">${e(r.line.en)}</div></div><div style="position:absolute;left:726px;bottom:34px;display:flex;align-items:center;gap:14px"><div style="width:96px">${ant}</div><b style="font-size:27px">motdang.net/labs</b></div>`)
}
if (!want.length || want.includes('index')) await shot('index', `<div style="position:absolute;left:44px;top:34px;right:44px;display:flex;align-items:baseline;gap:34px"><h1 style="font-size:86px;white-space:nowrap">Mot Dang Labs</h1><h1 style="font-size:58px;white-space:nowrap">แล็บมดแดง</h1></div><div class="f" style="position:absolute;left:44px;right:44px;top:160px;height:424px"><div style="margin-top:-96px">${bench}</div></div>`)
if (!want.length || want.includes('key')) await shot('key', `<div style="position:absolute;left:60px;top:80px;width:560px"><h1 style="font-size:92px">The lab key</h1><h1 style="font-size:62px;margin-top:18px">กุญแจแล็บ</h1><p>Android apps, before they reach the shop.</p></div><div style="position:absolute;right:70px;top:110px;width:420px;transform:rotate(-16deg)"><svg viewBox="0 0 60 60"><g fill="#f3c34b" stroke="#2a1e16" stroke-width="2.4" stroke-linejoin="round"><path d="M27 27h6v26h10v-7h-5v-5h5v-5h-10"/><circle cx="30" cy="17" r="13"/><circle cx="30" cy="17" r="5" fill="#d9f0ea"/></g></svg></div><b style="position:absolute;left:60px;bottom:44px;font-size:30px">motdang.net/labs/key</b>`)
if (!want.length || want.includes('shop')) await shot('shop', `<div style="position:absolute;left:54px;top:66px;width:560px"><h1 style="font-size:88px">Take one home</h1><h1 style="font-size:58px;margin-top:16px">เอากลับบ้าน</h1><p>Buy one. Put your name on it. Sell it.</p></div>${['wholesale-studio', 'voight-kampff', 'machine-aquarium'].map((i, k) => `<div class="f" style="position:absolute;width:400px;height:270px;right:${[250, 60, 130][k]}px;top:${[50, 140, 310][k]}px;transform:rotate(${[-7, 6, -3][k]}deg)"><img src="data:image/webp;base64,${b64(`posters/${i}.webp`)}" style="width:100%;height:100%;object-fit:cover;display:block"></div>`).join('')}<b style="position:absolute;left:54px;bottom:40px;font-size:30px">motdang.net/labs/shop</b>`)
if (!fs.existsSync(path.join(root, 'src/ant-192.png')) || want.includes('icon')) {
  const svg = ant.replace('viewBox="-90 -100 190 170" aria-hidden="true"', 'xmlns="http://www.w3.org/2000/svg" viewBox="-100 -112 210 200"').replace('>', '><rect x="-100" y="-112" width="210" height="200" rx="44" fill="#f3c34b"/>').trim()
  fs.writeFileSync(path.join(root, 'src/ant.svg'), svg); await p.setViewportSize({ width: 192, height: 192 }); await p.setContent(`<body style="margin:0;background:#f3c34b">${svg.replace('<svg', '<svg width="192" height="192"')}`); await p.screenshot({ path: path.join(root, 'src/ant-192.png') })
}
await b.close()
