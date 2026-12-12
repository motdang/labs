/* Excel files (.xlsx) without a library: write a workbook of plain sheets, read the sheets of one. An .xlsx is a zip
   of XML files; reading unzips with the browser's own DecompressionStream. */
(function (root, factory) {
  const api = factory()
  if (typeof module === 'object' && module.exports) module.exports = api
  else root.StudioXLSX = api
})(globalThis, () => {
  'use strict'

  const enc = new TextEncoder(), dec = new TextDecoder()
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0 } return t })()
  const crc32 = (b) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 }

  /** A zip with stored (uncompressed) files: [{name, data: Uint8Array}] → Uint8Array. */
  function zip(files) {
    const parts = [], central = []
    let offset = 0
    const d = new Date(), time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()
    for (const f of files) {
      const name = enc.encode(f.name), crc = crc32(f.data), size = f.data.length
      const h = new DataView(new ArrayBuffer(30))
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true)
      h.setUint16(10, time, true); h.setUint16(12, date, true); h.setUint32(14, crc, true); h.setUint32(18, size, true); h.setUint32(22, size, true)
      h.setUint16(26, name.length, true); h.setUint16(28, 0, true)
      parts.push(new Uint8Array(h.buffer), name, f.data)
      const c = new DataView(new ArrayBuffer(46))
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true)
      c.setUint16(12, time, true); c.setUint16(14, date, true); c.setUint32(16, crc, true); c.setUint32(20, size, true); c.setUint32(24, size, true)
      c.setUint16(28, name.length, true); c.setUint32(42, offset, true)
      central.push(new Uint8Array(c.buffer), name)
      offset += 30 + name.length + size
    }
    const cdSize = central.reduce((n, p) => n + p.length, 0)
    const e = new DataView(new ArrayBuffer(22))
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, cdSize, true); e.setUint32(16, offset, true)
    const all = [...parts, ...central, new Uint8Array(e.buffer)]
    const out = new Uint8Array(all.reduce((n, p) => n + p.length, 0))
    let at = 0
    for (const p of all) { out.set(p, at); at += p.length }
    return out
  }

  const xml = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
  const colName = (i) => { let s = ''; i++; while (i) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26) } return s }
  const sheetName = (s, used) => {
    let n = String(s || 'Sheet').replace(/[\\/?*[\]:]/g, ' ').trim().slice(0, 31) || 'Sheet', k = 2
    while (used.has(n.toLowerCase())) n = n.slice(0, 28) + ' ' + k++
    used.add(n.toLowerCase())
    return n
  }

  /** sheets: [{name, rows: [[cell]], numeric: Set of column indexes}] → .xlsx bytes. Row 1 is bold and frozen. */
  function write(sheets) {
    const used = new Set()
    const named = sheets.map((s) => ({ ...s, name: sheetName(s.name, used) }))
    const files = []
    const add = (name, text) => files.push({ name, data: enc.encode(text) })
    add('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
      named.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('') + '</Types>')
    add('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>')
    add('xl/workbook.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' +
      named.map((s, i) => `<sheet name="${xml(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('') + '</sheets></workbook>')
    add('xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      named.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('') +
      `<Relationship Id="rId${named.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`)
    add('xl/styles.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/><family val="2"/></font><font><b/><sz val="11"/><name val="Calibri"/><family val="2"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>')
    named.forEach((s, si) => {
      const widths = []
      const body = s.rows.map((r, ri) => '<row r="' + (ri + 1) + '">' + r.map((v, ci) => {
        const ref = colName(ci) + (ri + 1), str = String(v ?? '')
        widths[ci] = Math.max(widths[ci] || 8, Math.min(60, [...str].length + 2))
        if (str === '') return ''
        const style = ri === 0 ? ' s="1"' : ''
        if (ri > 0 && s.numeric?.has(ci) && /^-?\d+(\.\d+)?$/.test(str)) return `<c r="${ref}"${style}><v>${str}</v></c>`
        return `<c r="${ref}" t="inlineStr"${style}><is><t xml:space="preserve">${xml(str)}</t></is></c>`
      }).join('') + '</row>').join('')
      const cols = widths.length ? '<cols>' + widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('') + '</cols>' : ''
      add(`xl/worksheets/sheet${si + 1}.xml`, '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' + cols + '<sheetData>' + body + '</sheetData></worksheet>')
    })
    return zip(files)
  }

  // ---- reading ----
  async function unzip(bytes) {
    const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength)
    let e = -1
    for (let i = b.length - 22; i >= Math.max(0, b.length - 70000); i--) if (v.getUint32(i, true) === 0x06054b50) { e = i; break }
    if (e < 0) throw Error('This file is not an Excel workbook (.xlsx)')
    const count = v.getUint16(e + 10, true)
    let p = v.getUint32(e + 16, true)
    const out = new Map()
    for (let k = 0; k < count; k++) {
      if (v.getUint32(p, true) !== 0x02014b50) throw Error('The workbook is damaged')
      const method = v.getUint16(p + 10, true), csize = v.getUint32(p + 20, true), nlen = v.getUint16(p + 28, true)
      const xlen = v.getUint16(p + 30, true), clen = v.getUint16(p + 32, true), off = v.getUint32(p + 42, true)
      const name = dec.decode(b.subarray(p + 46, p + 46 + nlen))
      p += 46 + nlen + xlen + clen
      out.set(name, { method, off, csize })
    }
    const read = async (name) => {
      const f = out.get(name)
      if (!f) return null
      const start = f.off + 30 + v.getUint16(f.off + 26, true) + v.getUint16(f.off + 28, true)
      const data = b.subarray(start, start + f.csize)
      if (f.method === 0) return dec.decode(data)
      if (f.method !== 8) throw Error('The workbook uses a compression this app cannot read')
      if (typeof DecompressionStream === 'undefined') throw Error('This browser cannot open .xlsx files. Save the sheet as CSV instead.')
      const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
      return dec.decode(await new Response(stream).arrayBuffer())
    }
    return { names: [...out.keys()], read }
  }

  const unxml = (s) => s.replace(/&(lt|gt|quot|apos|amp|#\d+|#x[0-9a-f]+);/gi, (m, e) => (
    { lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' }[e.toLowerCase()] ?? (e[1] === 'x' || e[1] === 'X' ? String.fromCodePoint(parseInt(e.slice(2), 16)) : String.fromCodePoint(Number(e.slice(1))))))
  const texts = (s) => [...s.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>|<t(?:\s[^>]*)?\/>/g)].map((m) => unxml(m[1] || '')).join('')
  const attr = (tag, a) => { const m = tag.match(new RegExp('\\s' + a + '="([^"]*)"')); return m ? unxml(m[1]) : '' }
  const colIndex = (ref) => { let n = 0; for (const ch of ref.replace(/\d+$/, '')) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1 }

  /** Excel's number styles that are dates (built in 14–22, 45–47, or a custom format with d, m and y). */
  function dateStyles(stylesXml) {
    const custom = new Map([...stylesXml.matchAll(/<numFmt\s[^>]*>/g)].map((m) => [Number(attr(m[0], 'numFmtId')), attr(m[0], 'formatCode')]))
    const xfs = (stylesXml.match(/<cellXfs[^>]*>([\s\S]*?)<\/cellXfs>/) || [, ''])[1]
    return [...xfs.matchAll(/<xf\s[^>]*?\/?>/g)].map((m) => {
      const id = Number(attr(m[0], 'numFmtId'))
      const code = custom.get(id) || ''
      return (id >= 14 && id <= 22) || (id >= 45 && id <= 47) || (/[dy]/i.test(code.replace(/"[^"]*"|\[[^\]]*\]/g, '')) && /m/i.test(code))
    })
  }
  const serialDate = (n) => {
    const d = new Date(Math.round((Number(n) - 25569) * 86400000))
    return isNaN(d) ? String(n) : d.toISOString().slice(0, n % 1 ? 16 : 10).replace('T', ' ')
  }

  /** .xlsx bytes → [{name, rows: [[text]]}], every sheet, values as shown (dates as YYYY-MM-DD). */
  async function read(bytes) {
    const z = await unzip(bytes)
    const wb = await z.read('xl/workbook.xml')
    if (!wb) throw Error('This file is not an Excel workbook (.xlsx)')
    const rels = (await z.read('xl/_rels/workbook.xml.rels')) || ''
    const target = new Map([...rels.matchAll(/<Relationship\s[^>]*>/g)].map((m) => [attr(m[0], 'Id'), attr(m[0], 'Target')]))
    const shared = [...((await z.read('xl/sharedStrings.xml')) || '').matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => texts(m[1]))
    const dates = dateStyles((await z.read('xl/styles.xml')) || '')
    const sheets = []
    for (const m of wb.matchAll(/<sheet\s[^>]*>/g)) {
      const name = attr(m[0], 'name'), id = attr(m[0], 'r:id')
      let path = target.get(id) || ''
      path = path.startsWith('/') ? path.slice(1) : 'xl/' + path.replace(/^\.\//, '')
      const x = await z.read(path)
      if (!x) continue
      const rows = []
      for (const r of x.matchAll(/<row\b([^>]*)>([\s\S]*?)<\/row>|<row\b[^>]*\/>/g)) {
        const rn = Number(attr('<row' + (r[1] || '') + '>', 'r')) || rows.length + 1
        const row = []
        let auto = 0
        for (const c of (r[2] || '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
          const tag = '<c' + c[1] + '>', body = c[2] || '', ref = attr(tag, 'r')
          const ci = ref ? colIndex(ref) : auto
          auto = ci + 1
          const t = attr(tag, 't'), vm = body.match(/<v>([\s\S]*?)<\/v>/), v = vm ? unxml(vm[1]) : ''
          let val = ''
          if (t === 's') val = shared[Number(v)] ?? ''
          else if (t === 'inlineStr') val = texts(body)
          else if (t === 'b') val = v === '1' ? 'TRUE' : 'FALSE'
          else if (t === 'str' || t === 'e') val = v
          else if (v !== '' && dates[Number(attr(tag, 's'))]) val = serialDate(v)
          else val = v === '' ? '' : String(Number(v)) === 'NaN' ? v : String(Number(Number(v).toPrecision(15)))
          row[ci] = val
        }
        rows[rn - 1] = Array.from(row, (x) => x ?? '')
      }
      const filled = Array.from(rows, (r) => r || []).filter((r) => r.some((x) => String(x).trim()))
      const width = Math.max(0, ...filled.map((r) => r.length))
      sheets.push({ name, rows: filled.map((r) => [...r, ...Array(width - r.length).fill('')]) })
    }
    return sheets
  }

  return { write, read, zip, crc32, colName }
})
