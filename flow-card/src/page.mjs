// page.mjs — the share page for one code, and the address parsing. No Worker APIs, so Node can test it.
import { solve } from './flow.mjs'

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
export const HOME = 'https://motdang.net/labs/flow-03/'

/** /labs/f/<code>[.png|.json] → { code, png, json } or null */
export function parse(pathname) {
  const m = /^\/labs\/f\/([0-9d.-]{9,70}?)(\.png|\.json)?$/.exec(pathname)
  return m ? { code: m[1], png: m[2] === '.png', json: m[2] === '.json' } : null
}

export function page(code) {
  const s = solve(code)
  if (!s) return null
  const self = 'https://motdang.net/labs/f/' + s.code, to = HOME + '?via=share#c-' + s.code
  const title = s.stamp + ' · ' + (s.gain < 0 ? '−' : '+') + Math.abs(s.gain).toFixed(1) + (s.th ? ' ชม. · ' : ' h · ') + 'Flow 03'
  const alt = s.th ? 'การ์ดผลจำลองจังหวะไฟจราจร Flow 03: ' + s.stamp : 'Flow 03 traffic-light model result card: ' + s.stamp
  return `<!doctype html><html lang="${s.th ? 'th' : 'en'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="robots" content="noindex"><meta name="description" content="${esc(s.text)}">
<meta property="og:type" content="website"><meta property="og:site_name" content="Mot Dang Labs"><meta property="og:url" content="${self}">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(s.text)}">
<meta property="og:image" content="${self}.png"><meta property="og:image:type" content="image/png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="${esc(alt)}">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:image" content="${self}.png">
<style>body{margin:0;background:#071824;color:#fff;font:20px/1.5 system-ui,sans-serif;padding:24px;text-align:center}img{max-width:100%;height:auto;border-radius:12px}a{display:inline-block;margin-top:16px;padding:14px 22px;border-radius:12px;background:#88edcb;color:#09232b;font-weight:bold;text-decoration:none}</style>
<script>location.replace(${JSON.stringify(to)})</script></head>
<body><img src="${self}.png" width="1200" height="630" alt="${esc(alt)}"><p>${esc(s.text)}</p><a href="${esc(to)}">${s.th ? 'เปิด Flow 03' : 'Open Flow 03'}</a></body></html>`
}
