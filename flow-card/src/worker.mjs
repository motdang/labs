// worker.mjs — motdang.net/labs/f/<code>: the share page; <code>.png: its card, drawn by resvg and cached at the edge; <code>.json: the result, for scripts.
import { initWasm, Resvg } from '@resvg/resvg-wasm'
import wasm from '@resvg/resvg-wasm/index_bg.wasm'
import { solve, wide } from './flow.mjs'
import { parse, page, HOME } from './page.mjs'
import f1 from '../fonts/Prompt-ExtraBold.ttf'
import f2 from '../fonts/Prompt-SemiBold.ttf'
import f3 from '../fonts/Prompt-Regular.ttf'

const FONTS = [f1, f2, f3].map((b) => new Uint8Array(b))
let ready = null

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url), p = parse(url.pathname)
    if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('', { status: 405 })
    if (!p) return Response.redirect(HOME, 302)
    if (p.json) {
      const s = solve(p.code)
      if (!s) return new Response('{"error":"code"}', { status: 404, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' } })
      const { th, v, gain, text, stamp, hook, ...out } = s
      return new Response(JSON.stringify({ ...out, card: 'https://motdang.net/labs/f/' + s.code + '.png', notes: 'https://motdang.net/labs/play/flow-03/llms.txt' }), { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=86400', 'access-control-allow-origin': '*' } })
    }
    if (!p.png) {
      const html = page(p.code)
      return html ? new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=3600' } }) : Response.redirect(HOME, 302)
    }
    const key = new Request(url.origin + url.pathname), hit = await caches.default.match(key)
    if (hit) return hit
    if (!solve(p.code)) return new Response('', { status: 404 })
    try {
      ready = ready || initWasm(wasm)
      await ready
      const png = new Resvg(wide(), { font: { fontBuffers: FONTS, loadSystemFonts: false, defaultFontFamily: 'Prompt' } }).render().asPng()
      const res = new Response(png, { headers: { 'content-type': 'image/png', 'cache-control': 'public, max-age=604800' } })
      ctx.waitUntil(caches.default.put(key, res.clone()))
      return res
    } catch (e) {
      console.error('card', String(e?.stack || e))
      return Response.redirect('https://motdang.net/labs/c/flow-03.jpg', 302)
    }
  },
}
