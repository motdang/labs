// art.mjs: turn the hand-drawn art/<id>.svg files into posters/<id>.webp.
import { chromium } from 'playwright-core'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
const root = path.resolve(import.meta.dirname, '..'), cache = path.join(os.homedir(), 'Library/Caches/ms-playwright')
const d = fs.readdirSync(cache).filter(x => x.startsWith('chromium_headless_shell')).sort().pop()
const b = await chromium.launch({ executablePath: process.env.CHROME || path.join(cache, d, 'chrome-headless-shell-mac-arm64/chrome-headless-shell') })
const p = await b.newPage({ viewport: { width: 480, height: 360 } })
const font = f => fs.readFileSync(path.join(root, 'src/fonts', f)).toString('base64')
const css = ['latin', 'thai'].map(s => `@font-face{font-family:Prompt;font-weight:600;src:url(data:font/woff2;base64,${font(`prompt-600-${s}.woff2`)});unicode-range:${s === 'thai' ? 'U+0E00-0E7F' : 'U+0-24FF'}}`).join('')
for (const f of fs.readdirSync(path.join(root, 'art')).filter(f => f.endsWith('.svg'))) {
  const id = f.slice(0, -4); if (process.argv[2] && !process.argv.slice(2).includes(id)) continue
  await p.setContent(`<style>${css}body{margin:0}</style>${fs.readFileSync(path.join(root, 'art', f), 'utf8')}`); await p.evaluate(() => document.fonts.ready)
  const t = path.join(os.tmpdir(), id + '.png'); await p.screenshot({ path: t })
  execFileSync('cwebp', ['-quiet', '-q', '74', t, '-o', path.join(root, 'posters', id + '.webp')]); fs.unlinkSync(t)
}
await b.close()
