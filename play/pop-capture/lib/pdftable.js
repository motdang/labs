/* Tables from PDFs. Takes the words pdf.js finds on each page, with their positions, and gives rows and columns:
   lines from the height of the words, columns from the gaps that run down the whole table. Works on PDFs made from
   a spreadsheet, a price list or an invoice (text you can select). A scanned PDF is a picture: it has no words. */
(function (root, factory) {
  const api = factory()
  if (typeof module === 'object' && module.exports) module.exports = api
  else root.StudioPDF = api
})(globalThis, () => {
  'use strict'

  const isNum = (s) => /^[\s$€£¥฿(+-]*\d[\d,.\s]*%?\)?$/.test(s)

  /** items: [{str, x, y, w, h, page}] — x, y the start of the baseline (PDF units, y up), w the width, h the font size. */
  function lines(items) {
    const pages = new Map()
    for (const it of items) {
      const str = String(it.str ?? '')
      if (!str.trim()) continue
      if (!pages.has(it.page)) pages.set(it.page, [])
      pages.get(it.page).push({ ...it, str, h: Math.abs(it.h) || 10, w: Math.max(0, it.w || str.length * (Math.abs(it.h) || 10) * 0.5) })
    }
    const out = []
    for (const page of [...pages.keys()].sort((a, b) => a - b)) {
      const words = pages.get(page).sort((a, b) => b.y - a.y || a.x - b.x)
      const rows = []
      for (const w of words) {
        const row = rows.find((r) => Math.abs(r.y - w.y) < Math.min(r.h, w.h) * 0.5)
        if (row) { row.words.push(w); row.h = Math.max(row.h, w.h) } else rows.push({ y: w.y, h: w.h, page, words: [w] })
      }
      rows.sort((a, b) => b.y - a.y)
      for (const r of rows) out.push({ page, y: r.y, h: r.h, cells: cells(r.words) })
    }
    return out
  }

  /** Words on one line → cells: words closer than about one letter-height join into one cell. */
  function cells(words) {
    words = words.slice().sort((a, b) => a.x - b.x)
    const out = []
    for (const w of words) {
      const last = out[out.length - 1]
      const gap = last ? w.x - last.x1 : Infinity
      if (last && gap < Math.max(w.h, last.h) * 0.8) {
        last.text += (gap > Math.max(w.h, last.h) * 0.12 && !/\s$/.test(last.text) && !/^\s/.test(w.str) ? ' ' : '') + w.str
        last.x1 = Math.max(last.x1, w.x + w.w)
      } else out.push({ text: w.str, x0: w.x, x1: w.x + w.w, h: w.h })
    }
    return out.map((c) => ({ ...c, text: c.text.replace(/\s+/g, ' ').trim() })).filter((c) => c.text)
  }

  /** Column edges from the gaps that no (or almost no) table line covers. */
  function columns(tableLines) {
    let lo = Infinity, hi = -Infinity
    for (const l of tableLines) for (const c of l.cells) { lo = Math.min(lo, c.x0); hi = Math.max(hi, c.x1) }
    const bins = Math.ceil(hi - lo) + 2, cover = new Array(bins).fill(0)
    for (const l of tableLines) {
      const hit = new Uint8Array(bins)
      for (const c of l.cells) for (let x = Math.floor(c.x0 - lo); x <= Math.ceil(c.x1 - lo); x++) hit[x] = 1
      for (let x = 0; x < bins; x++) cover[x] += hit[x]
    }
    const allow = Math.max(0, Math.floor(tableLines.length * 0.04))
    const minGap = Math.max(3, Math.min(...tableLines.map((l) => l.h)) * 0.5)
    const cuts = []
    let start = -1
    for (let x = 0; x <= bins; x++) {
      const free = x < bins && cover[x] <= allow
      if (free && start < 0) start = x
      if (!free && start >= 0) { if (x - start >= minGap && start > 0 && x < bins) cuts.push(lo + (start + x) / 2); start = -1 }
    }
    return cuts
  }

  /** {headers, rows, pages, note} from the words of a PDF. */
  function table(items) {
    const all = lines(items)
    if (!all.length) return { headers: [], rows: [], note: 'empty' }
    const multi = all.filter((l) => l.cells.length >= 2)
    if (multi.length < 2) return { headers: [], rows: [], note: 'notable' }
    // the table runs from its first to its last line with two or more cells, on each page, and a line or two past
    // the last one (the end of a wrapped description)
    const inTable = new Set(multi)
    const byPage = new Map()
    for (const l of multi) { const p = byPage.get(l.page) || { top: -Infinity, bottom: Infinity, h: l.h }; p.top = Math.max(p.top, l.y); p.bottom = Math.min(p.bottom, l.y); byPage.set(l.page, p) }
    for (const l of all) { const p = byPage.get(l.page); if (p && l.y <= p.top && l.y >= p.bottom - p.h * 2.6) inTable.add(l) }
    const tLines = all.filter((l) => inTable.has(l))
    const cuts = columns(multi)
    const n = cuts.length + 1
    const colAt = (x) => { let i = 0; while (i < cuts.length && x > cuts[i]) i++; return i }
    const col = (c) => colAt((c.x0 + c.x1) / 2)
    let grid = tLines.map((l) => {
      const row = new Array(n).fill('')
      for (const c of l.cells) { const i = col(c); row[i] = row[i] ? row[i] + ' ' + c.text : c.text }
      // a line of one cell running across a column gap (a page footer, a note under the table) is not a table row
      const across = l.cells.length < 2 && l.cells.some((c) => colAt(c.x0 + 1) !== colAt(c.x1 - 1))
      return { row, single: l.cells.length < 2, across, y: l.y, h: l.h, page: l.page }
    })
    const firstRow = grid.findIndex((g) => !g.single)
    grid = grid.filter((g, k) => !g.across || k < firstRow)
    while (grid.length && grid[0].single) grid.shift()
    if (!grid.length) return { headers: [], rows: [], note: 'notable' }
    // header: the first line, when none of its cells is a number
    let headers = null
    const first = grid[0].row
    if (first.every((x) => !x || !isNum(x)) && first.filter(Boolean).length >= Math.ceil(n / 2)) {
      headers = first.map((x, i) => x || 'Column ' + (i + 1))
      const key = first.join('\u0001').toLowerCase()
      grid = grid.slice(1).filter((g) => g.row.join('\u0001').toLowerCase() !== key)   // the same header again on later pages
    }
    // A line with one cell and an empty first column is part of a wrapped cell: it joins the nearest row on its page
    // (a row whose other cells sit in the middle has wrapped lines above and below it).
    const isPiece = (g) => g.single && !g.row[0] && g.row.filter(Boolean).length === 1
    const full = grid.filter((g) => !isPiece(g) && g.row.some(Boolean) && !(g.single && g.row[0] && g.y < (byPage.get(g.page)?.bottom ?? -Infinity)))
    for (const g of full) g.parts = g.row.map((t) => (t ? [{ y: g.y, t }] : []))
    for (const g of grid) {
      if (!isPiece(g)) continue
      let best = null, d = Infinity
      for (const f of full) {
        if (f.page !== g.page) continue
        const dist = Math.abs(f.y - g.y)
        if (dist < d) { d = dist; best = f }
      }
      if (!best || d > g.h * 4) continue
      const i = g.row.findIndex(Boolean)
      best.parts[i].push({ y: g.y, t: g.row[i] })
    }
    const rows = full.map((f) => f.parts.map((ps) => ps.sort((a, b) => b.y - a.y).map((p) => p.t).join(' ')))
    // drop columns that are empty in every row
    const keep = [...Array(n).keys()].filter((i) => (headers && headers[i] && !/^Column \d+$/.test(headers[i])) || rows.some((r) => r[i]))
    const H = keep.map((i) => (headers ? headers[i] : 'Column ' + (i + 1)))
    // headers must be different from each other
    const seen = new Map()
    const uniq = H.map((h) => { const k = h.toLowerCase(); const c = (seen.get(k) || 0) + 1; seen.set(k, c); return c > 1 ? h + ' ' + c : h })
    return { headers: uniq, rows: rows.map((r) => keep.map((i) => r[i])), pages: new Set(items.map((i) => i.page)).size, guessedHeader: !!headers }
  }

  /** The words of a PDF file (ArrayBuffer), page by page, through pdf.js (globalThis.pdfjsLib). */
  async function words(buffer, { password, onPage } = {}) {
    const lib = globalThis.pdfjsLib
    if (!lib) throw Error('The PDF reader did not load')
    const task = lib.getDocument({ data: new Uint8Array(buffer), password, isEvalSupported: false, useSystemFonts: true, disableFontFace: true })
    const doc = await task.promise
    const out = []
    try {
      for (let p = 1; p <= doc.numPages; p++) {
        const page = await doc.getPage(p)
        const tc = await page.getTextContent()
        for (const it of tc.items) {
          if (!('str' in it)) continue
          const [a, b, , d, e, f] = it.transform
          out.push({ str: it.str, x: e, y: f, w: it.width, h: Math.hypot(b, d) || Math.abs(a) || it.height, page: p })
        }
        page.cleanup()
        if (onPage) onPage(p, doc.numPages)
      }
    } finally { task.destroy() }
    return out
  }

  return { lines, cells, columns, table, words, isNum }
})
