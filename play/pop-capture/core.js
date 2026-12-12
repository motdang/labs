/* POP Capture core: record types, parsing, numbers, dates, records, checks, exports, evidence, and the table read off
   OCR word boxes. No DOM. Loads in the page (window.Capture) and in Node (tests).
   0.1's functions keep their names and their results for the 0.1 record type (pop_items.v0).
   ocrGrid follows the column-finding method of scanner/docs/js/tables.js (NaN, MIT), run on image coordinates and
   carrying each cell's box and confidence. parseNumber's currency stripping and separator rules come from
   wholesale-studio/model.js (NaN). */
(function (root, factory) { const api = factory(); if (typeof module === 'object' && module.exports) module.exports = api; else root.Capture = api })(globalThis, function () {
  'use strict'

  // ------------------------------------------------------------------ record types
  const SCHEMAS = {
    'pop_items.v0': { fields: ['item', 'quantity', 'unit', 'unit_price', 'currency', 'reference'], required: ['item'], number: ['quantity', 'unit_price'], date: [], currency: [], contract: false },
    'stock_count.v1': { fields: ['item_code', 'item_label', 'location_code', 'quantity', 'unit', 'count_date'], required: ['item_code', 'location_code', 'quantity', 'unit', 'count_date'], number: ['quantity'], date: ['count_date'], currency: [], contract: true },
    'receiving.v1': { fields: ['item_code', 'external_lot', 'quantity', 'unit', 'received_date'], required: ['item_code', 'external_lot', 'quantity', 'unit', 'received_date'], number: ['quantity'], date: ['received_date'], currency: [], contract: true },
    'sample_accession.v1': { fields: ['external_sample_id', 'sample_label', 'received_date', 'condition_note'], required: ['external_sample_id', 'sample_label', 'received_date'], number: [], date: ['received_date'], currency: [], contract: true },
    'supplier_document.v1': { fields: ['external_item_code', 'source_description', 'pack_text', 'quoted_amount', 'currency', 'quote_date'], required: ['external_item_code', 'source_description', 'quoted_amount', 'currency', 'quote_date'], number: ['quoted_amount'], date: ['quote_date'], currency: ['currency'], contract: true }
  }
  const DEFAULT = 'pop_items.v0'
  const schemaOf = (id) => SCHEMAS[id] || SCHEMAS[DEFAULT]
  const fields = SCHEMAS[DEFAULT].fields

  // Column names, in any of the three languages, for each field. A header is tried whole, then each part of
  // "รหัส / Item", then without "(…)"; the first field of the record type that matches wins.
  const aliases = {
    item: ['item', 'product', 'description', 'name', 'รายการ', 'สินค้า', 'ชื่อสินค้า', 'ပစ္စည်း', 'အမည်', '品名', '商品', '名称', '货品', '產品', '品名規格'],
    quantity: ['quantity', 'qty', 'count', 'จำนวน', 'ปริมาณ', 'အရေအတွက်', 'qty.', 'จำนวนนับ', '数量', '數量', '盘点数量'],
    unit: ['unit', 'uom', 'หน่วย', 'ယူနစ်', 'units', '单位', '單位'],
    unit_price: ['unit price', 'price', 'unit_price', 'price per unit', 'ราคาต่อหน่วย', 'ราคา', 'တစ်ယူနစ်ဈေး', 'ဈေးနှုန်း', '单价', '單價', '价格', '價格'],
    currency: ['currency', 'ccy', 'สกุลเงิน', 'ငွေကြေး', '币种', '幣別', '货币'],
    reference: ['reference', 'ref', 'sku', 'code', 'รหัส', 'ကုဒ်', '编号', '編號', '货号', '代码'],
    item_code: ['item code', 'item_code', 'code', 'sku', 'รหัส', 'รหัสสินค้า', 'ကုဒ်', 'ပစ္စည်းကုဒ်', 'item no', 'item no.', 'id', '编号', '編號', '货号', '商品编码', '代码', '料号', '料號'],
    item_label: ['item', 'item label', 'item_label', 'description', 'name', 'label', 'product', 'รายการ', 'สินค้า', 'ชื่อสินค้า', 'ပစ္စည်း', 'အမည်', '品名', '商品', '名称', '货品', '商品名称'],
    location_code: ['location', 'location code', 'location_code', 'loc', 'bin', 'shelf', 'ตำแหน่ง', 'ที่เก็บ', 'ชั้นวาง', 'နေရာ', '库位', '儲位', '货位', '位置', '货架'],
    count_date: ['count date', 'count_date', 'date', 'วันที่', 'วันที่นับ', 'ရက်စွဲ', 'ရက်', '日期', '盘点日期'],
    external_lot: ['lot', 'lot no', 'lot no.', 'lot number', 'external lot', 'external_lot', 'batch', 'ล็อต', 'ล็อท', 'เลขล็อต', 'lot နံပါတ်', '批号', '批號', '批次'],
    received_date: ['received', 'received date', 'received_date', 'date', 'date received', 'วันที่รับ', 'วันที่', 'လက်ခံသည့်ရက်', 'ရက်စွဲ', '收货日期', '到货日期', '日期'],
    external_sample_id: ['sample id', 'sample', 'sample no', 'external sample id', 'external_sample_id', 'รหัสตัวอย่าง', 'ตัวอย่าง', 'နမူနာကုဒ်', 'နမူနာ', '样品编号', '樣品編號', '样品'],
    sample_label: ['label', 'sample label', 'sample_label', 'description', 'name', 'ชื่อตัวอย่าง', 'รายละเอียด', 'နမူနာအမည်', 'အမည်', '样品名称', '名称'],
    condition_note: ['condition', 'condition note', 'condition_note', 'note', 'notes', 'remarks', 'สภาพ', 'หมายเหตุ', 'အခြေအနေ', 'မှတ်ချက်', '备注', '備註', '状况', '状态'],
    external_item_code: ['code', 'item code', 'sku', 'supplier code', 'external_item_code', 'part no', 'รหัส', 'รหัสสินค้า', 'ကုဒ်', '编号', '货号', '商品编码', '料号'],
    source_description: ['description', 'item', 'product', 'name', 'source_description', 'รายการ', 'รายละเอียด', 'สินค้า', 'ပစ္စည်း', 'ဖော်ပြချက်', '品名', '描述', '名称', '商品名称'],
    pack_text: ['pack', 'pack size', 'packing', 'pack_text', 'size', 'unit', 'uom', 'หน่วย', 'ယူနစ်', 'ขนาด', 'ขนาดบรรจุ', 'บรรจุ', 'ထုပ်ပိုးမှု', 'အရွယ်', '规格', '規格', '包装', '单位'],
    quoted_amount: ['price', 'unit price', 'amount', 'quoted amount', 'quoted_amount', 'ราคา', 'ราคาต่อหน่วย', 'จำนวนเงิน', 'ဈေးနှုန်း', 'ပမာဏ', '单价', '單價', '价格', '金额'],
    quote_date: ['date', 'quote date', 'quote_date', 'วันที่', 'วันที่เสนอราคา', 'ရက်စွဲ', '报价日期', '日期']
  }
  const normHead = (s) => String(s ?? '').normalize('NFC').replace(/\u0e4d\u0e32/g, '\u0e33').trim().toLowerCase().replace(/[:：]+$/, '').replace(/\s+/g, ' ')
  function fieldFor(header, schema = DEFAULT) {
    const fs = schemaOf(schema).fields, h = normHead(header)
    const tries = [h, ...h.split(/\s*[\/|]\s*/), h.replace(/\s*[(\[].*?[)\]]\s*/g, ' ').trim()].filter(Boolean)
    for (const t of tries) { const f = fs.find((x) => (aliases[x] || []).includes(t)); if (f) return f }
    // OCR of a small or blurred scan spaces Thai and Burmese letters apart and misplaces tone marks
    const loose = (t) => t.replace(/\s+/g, '').replace(/[\u0e48-\u0e4b]/g, '')
    for (const t of tries.map(loose)) { const f = fs.find((x) => (aliases[x] || []).some((a) => loose(a) === t)); if (f) return f }
    return ''
  }
  function headerMap(row, schema = DEFAULT) {
    const used = new Set()
    return row.map((v) => { const f = fieldFor(v, schema); if (!f || used.has(f)) return ''; used.add(f); return f })
  }
  function detectHeader(row, schema = DEFAULT) { return !!row && headerMap(row, schema).filter(Boolean).length >= 2 }
  /** The header row among the first few (a title written above the table comes first on paper): its index, or -1. */
  function findHeader(rows, schema = DEFAULT) { for (let i = 0; i < Math.min(5, rows.length); i++) if (detectHeader(rows[i], schema)) return i; return -1 }

  // ------------------------------------------------------------------ text → rows (0.1, unchanged)
  function parseDelimited(text, sep) { let out = [], row = [], v = '', q = false; for (let i = 0; i < text.length; i++) { let c = text[i]; if (q) { if (c === '"') { if (text[i + 1] === '"') { v += '"'; i++ } else q = false } else v += c } else if (c === '"' && v === '') q = true; else if (c === sep) { row.push(v); v = '' } else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(v); if (row.some((x) => x.trim())) out.push(row); row = []; v = '' } else v += c } if (q) throw Error('Unclosed quoted field'); row.push(v); if (row.some((x) => x.trim())) out.push(row); return out }
  function table(text, mode = 'auto') { text = String(text).replace(/^﻿/, ''); if (!text.trim()) return { rows: [], mode: 'lines' }; const lines = text.split(/\r?\n/).filter((s) => s.trim()); if (mode === 'auto') { if (lines.some((s) => s.includes('\t'))) mode = 'tab'; else if (lines.filter((s) => s.includes(',')).length >= Math.min(2, lines.length) && lines[0].includes(',')) mode = 'csv'; else if (lines.filter((s) => /\S {2,}\S/.test(s)).length >= Math.min(2, lines.length)) mode = 'space'; else mode = 'lines' } let rows = mode === 'csv' ? parseDelimited(text, ',') : mode === 'tab' ? parseDelimited(text, '\t') : lines.map((s) => mode === 'space' ? s.trim().split(/ {2,}/) : [s]); return { rows, mode } }
  /** A grid back to tab-separated text, for the source text box (tabs and line breaks inside a cell become spaces). */
  const gridToTSV = (rows) => rows.map((r) => r.map((v) => String(v ?? '').replace(/[\t\r\n]+/g, ' ')).join('\t')).join('\n')

  // ------------------------------------------------------------------ numbers, dates, currency
  const thaiMyDigits = (s) => String(s ?? '').replace(/[๐-๙]/g, (c) => String(c.charCodeAt(0) - 0xe50)).replace(/[၀-၉]/g, (c) => String(c.charCodeAt(0) - 0x1040))
  const CURRENCIES = ['USD', 'THB', 'EUR', 'GBP', 'AUD', 'SGD', 'JPY', 'CAD', 'MYR', 'CNY', 'INR', 'NZD', 'KHR', 'LAK', 'MMK', 'VND', 'HKD', 'CHF', 'KRW', 'TWD', 'IDR', 'PHP']
  const CUR_SIGNS = [['THB', /฿|บาท|\bbaht\b/i], ['EUR', /€|\beuros?\b/i], ['GBP', /£/], ['VND', /₫|\bdong\b/i], ['LAK', /₭|\bkip\b/i], ['KHR', /៛|\briels?\b/i],
    ['INR', /₹|\brupees?\b/i], ['MMK', /\bkyats?\b|ကျပ်/i], ['USD', /\bus\$|\bdollars?\b/i], ['SGD', /\bs\$/i], ['AUD', /\ba\$/i], ['MYR', /\bringgit\b|\bRM(?=\s*\d)/i], ['JPY', /\byen\b/i], ['CNY', /\byuan\b|元/i]]
  /** The currency named or signed in a cell or a column name: "฿ 300" → THB, "Price (USD)" → USD, else ''. */
  function currencyIn(text) {
    const s = String(text || '')
    return CURRENCIES.find((c) => new RegExp('(^|[^A-Za-z])' + c + '([^A-Za-z]|$)', 'i').test(s)) || (CUR_SIGNS.find(([, re]) => re.test(s)) || [])[0] || ''
  }
  /** 0.1's reading of a number, unchanged: '' blank, null not a number, else the number as a plain decimal string. */
  function numeric(s) { let v = thaiMyDigits(s).trim(); if (v === '') return ''; if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(v)) v = v.replace(/,/g, ''); if (!/^-?\d+(\.\d+)?$/.test(v) || !Number.isFinite(Number(v))) return null; return v }
  /** numeric, plus: full-width digits, spaces, a currency sign or code before or after ("฿45.50", "120 บาท", "THB 12"),
      "1.200,50" and "1.200.000" (both marks, or the same mark twice: no guess), "+3". A lone comma ("12,5") stays
      unreadable: it could be 12.5 or 125. Returns {value, currency, transforms} or null. */
  function parseNumber(s) {
    const t = []
    let v = thaiMyDigits(String(s ?? '').normalize('NFKC')).trim()
    if (v !== String(s ?? '').trim()) t.push('digits')
    if (v === '') return { value: '', currency: '', transforms: t }
    const currency = currencyIn(v)
    const bare = v.replace(/[\s ]/g, '').replace(/[.,]-$/, '')
      .replace(/^(?:US\$|S\$|A\$|RM|Rp|[A-Z]{3}|[$€£¥฿₫₭៛₹])(?=[-+]?\d)/i, '').replace(/(?<=\d)(?:[A-Z]{3}|[$€£¥฿₫₭៛₹]|บาท|baht|kyats?|ကျပ်|đ|dong|euros?)$/i, '')
    if (bare !== v) t.push('currency-sign-removed')
    v = bare.replace(/^\+/, '')
    if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(v)) { v = v.replace(/,/g, ''); t.push('thousands-comma') }
    else if (/^-?\d{1,3}(\.\d{3})+,\d+$/.test(v)) { v = v.replace(/\./g, '').replace(',', '.'); t.push('thousands-dot-decimal-comma') }
    else if (/^-?\d{1,3}(\.\d{3}){2,}$/.test(v)) { v = v.replace(/\./g, ''); t.push('thousands-dot') }
    if (!/^-?\d+(\.\d+)?$/.test(v) || !Number.isFinite(Number(v))) return null
    return { value: v, currency, transforms: t }
  }
  /** Dates: YYYY-MM-DD (or / .), and D/M/YYYY only when the day is over 12 so it cannot be read two ways.
      A Buddhist Era year (2400–2700) is never turned into CE here: the reviewer changes it.
      Returns {value, hint} — value '' for blank, null when it cannot be read without a guess. */
  function parseDate(s) {
    const v = thaiMyDigits(String(s ?? '').normalize('NFKC')).trim()
    if (v === '') return { value: '', hint: '' }
    const ok = (y, m, d) => { const dt = new Date(Date.UTC(y, m - 1, d)); return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d }
    const iso = (y, m, d) => `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
    let m = v.match(/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})$/)
    if (m) {
      const [y, mo, d] = [+m[1], +m[2], +m[3]]
      if (y >= 2400 && y <= 2700) return { value: null, hint: 'be', ce: ok(y - 543, mo, d) ? iso(y - 543, mo, d) : '' }
      return ok(y, mo, d) ? { value: iso(y, mo, d), hint: '' } : { value: null, hint: 'date' }
    }
    m = v.match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{2}|\d{4})$/)
    if (m) {
      const [a, b, y] = [+m[1], +m[2], +m[3]]
      if (m[3].length === 2) return { value: null, hint: 'year2' }
      if (y >= 2400 && y <= 2700) return { value: null, hint: 'be', ce: a > 12 && ok(y - 543, b, a) ? iso(y - 543, b, a) : '' }
      if (a > 12 && ok(y, b, a)) return { value: iso(y, b, a), hint: '' }
      if (b > 12 && ok(y, a, b)) return { value: iso(y, a, b), hint: '' }
      return { value: null, hint: 'dm' }
    }
    return { value: null, hint: 'date' }
  }
  const UNREADABLE = '?'

  /** One field's value for export, read by the field's type: {value, ok, hint, transforms, currency}. */
  function canonical(r, f, schema = DEFAULT) {
    const sc = schemaOf(schema), raw = String(r[f] ?? '')
    if (raw.trim() === UNREADABLE) return { value: '', ok: false, hint: 'unreadable', transforms: [] }
    if (sc.number.includes(f)) {
      if (!sc.contract) { const n = numeric(raw); return { value: n ?? '', ok: n !== null && !(n !== '' && Number(n) < 0), hint: n === null ? 'number' : n !== '' && Number(n) < 0 ? 'negative' : '', transforms: [] } }
      const p = parseNumber(raw)
      if (!p) return { value: '', ok: false, hint: /^\s*-?\d+,\d{1,2}\s*$/.test(thaiMyDigits(raw)) ? 'comma' : 'number', transforms: [] }
      if (p.value !== '' && Number(p.value) < 0) return { value: '', ok: false, hint: 'negative', transforms: p.transforms }
      return { value: p.value, ok: true, hint: '', transforms: p.transforms, currency: p.currency }
    }
    if (sc.date.includes(f)) { const d = parseDate(raw); return { value: d.value ?? '', ok: d.value !== null, hint: d.hint, ce: d.ce, transforms: d.value && d.value !== raw.trim() ? ['date-iso'] : [] } }
    if (sc.currency.includes(f)) {
      const t = raw.trim(); if (!t) return { value: '', ok: true, hint: '', transforms: [] }
      if (/^[A-Za-z]{3}$/.test(t)) return { value: t.toUpperCase(), ok: true, hint: '', transforms: t === t.toUpperCase() ? [] : ['upper'] }
      const c = currencyIn(t); return c ? { value: c, ok: true, hint: '', transforms: ['currency-from-sign'] } : { value: '', ok: false, hint: 'currency', transforms: [] }
    }
    return { value: raw.normalize('NFC').trim(), ok: true, hint: '', transforms: [] }
  }

  // ------------------------------------------------------------------ records
  const uid = (i = 0) => globalThis.crypto?.randomUUID?.() || `${Date.now()}-${i}-${Math.random()}`
  /** Rows → records for review. 0.1's arguments work as before; opts adds the record type, the cells' evidence
      (from OCR), the page, the document id and hash, and a header row to read a currency from ("Price (฿)"). */
  function records(rows, map, source, start = 0, opts = {}) {
    const schema = opts.schema || DEFAULT, sc = schemaOf(schema), docId = opts.docId || 'doc-' + uid().slice(0, 8)
    const headCur = {}
    if (opts.headerRow) map.forEach((f, j) => { const c = currencyIn(opts.headerRow[j]); if (c && sc.number.includes(f)) headCur[f] = c })
    return rows.map((cells, i) => {
      const r = { id: uid(i), source, source_row: i + start + 1, raw: JSON.stringify(cells), reviewed: false, schema, doc_id: docId, row_id: 'r' + (i + 1 + (opts.rowOffset || 0)), sha256: opts.sha256 || '', page: opts.page || 0, evidence: {}, orig: {}, uncertain: [], transforms: {} }
      sc.fields.forEach((f) => (r[f] = ''))
      map.forEach((f, j) => {
        if (!sc.fields.includes(f) || cells[j] == null) return
        r[f] = String(cells[j]).trim()
        const ev = opts.cells && opts.cells[i] && opts.cells[i][j]
        if (ev && ev.box) { r.evidence[f] = { page: ev.page || 1, box: ev.box.map((n) => Math.round(n * 1e4) / 1e4), conf: ev.conf ?? null, ...(ev.pid ? { pid: ev.pid } : {}) }; if (ev.conf != null && ev.conf < (opts.threshold ?? 0.7)) r.uncertain.push(f) }
      })
      // a currency sign next to a price fills an empty currency field (recorded as a transform)
      if (sc.fields.includes('currency') && !r.currency) {
        const c = sc.number.map((f) => currencyIn(r[f]) || headCur[f]).find(Boolean)
        if (c) { r.currency = c; r.transforms.currency = ['currency-from-' + (sc.number.some((f) => currencyIn(r[f])) ? 'sign' : 'header')] }
      }
      sc.fields.forEach((f) => (r.orig[f] = r[f]))
      return r
    })
  }
  /** The fields that stop a row from being approved. 0.1's rule for 0.1's type; contract types add required
      fields, dates, currency codes and "?" (written where the paper cannot be read). */
  function errors(r, schema) {
    schema = schema || r.schema || DEFAULT
    const sc = schemaOf(schema), e = []
    if (!sc.contract) {
      if (!String(r.item || '').trim()) e.push('item')
      for (const f of ['quantity', 'unit_price']) { const n = numeric(r[f]); if (n === null || (n !== '' && Number(n) < 0)) e.push(f) }
      return e
    }
    for (const f of sc.fields) {
      const c = canonical(r, f, schema)
      if (!c.ok || (sc.required.includes(f) && c.value === '')) e.push(f)
    }
    return e
  }
  /** Why each field in errors() was flagged: {field: 'required' | 'number' | 'negative' | 'comma' | 'be' | 'dm' | 'year2' | 'date' | 'currency' | 'unreadable'}. */
  function hints(r, schema) {
    schema = schema || r.schema || DEFAULT
    const sc = schemaOf(schema), out = {}
    for (const f of errors(r, schema)) {
      const c = canonical(r, f, schema)
      out[f] = c.hint || (sc.required.includes(f) && c.value === '' ? 'required' : 'invalid')
      if (c.ce) out[f + ':ce'] = c.ce
    }
    return out
  }
  const rowStatus = (r, schema) => errors(r, schema).length ? 'blocked' : r.reviewed ? 'reviewed' : 'needs_review'

  // ------------------------------------------------------------------ exports
  const safe = (s) => { s = String(s ?? ''); if (/^[\s﻿]*[=+@-]/.test(s) || /^[\t\r\n]/.test(s)) s = "'" + s; return s }
  /** 0.1's CSV, unchanged: approved rows (or all with reviewedOnly=false), every cell quoted and spreadsheet-safe. */
  function csv(rows, reviewedOnly = true) { let cols = [...fields, 'source', 'source_row', 'raw']; let enc = (v) => '"' + safe(v).replace(/"/g, '""') + '"'; return '﻿' + [cols.join(','), ...rows.filter((r) => !reviewedOnly || (r.reviewed && !errors(r, DEFAULT).length)).map((r) => cols.map((f) => enc(['quantity', 'unit_price'].includes(f) ? numeric(r[f]) ?? r[f] : r[f])).join(','))].join('\r\n') + '\r\n' }
  const rfc = (v) => { v = String(v ?? ''); return /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v }
  /** Columns of an export for a record type and mode. */
  function columns(schema, mode) {
    const sc = schemaOf(schema)
    if (sc.contract) return ['document_id', 'row_id', ...sc.fields, 'row_status']
    return [...sc.fields, 'source', 'source_row', 'raw', ...(mode === 'draft' ? ['row_status'] : [])]
  }
  /** mode: 'reviewed' (approved rows that pass every check) or 'draft' (every row, with row_status).
      style: 'safe' (every cell quoted, formula characters escaped, BOM for Excel) or 'canonical' (the contract's
      machine form: plain values, RFC 4180 quoting only where needed, no BOM). Problem values export empty in
      canonical form; the evidence file carries what was written. */
  function exportCSV(rows, { schema = DEFAULT, mode = 'reviewed', style = 'safe' } = {}) {
    const sc = schemaOf(schema), cols = columns(schema, mode)
    if (!sc.contract && mode === 'reviewed' && style === 'safe') return csv(rows)
    const keep = rows.filter((r) => mode === 'draft' || (r.reviewed && !errors(r, schema).length))
    const val = (r, f) => {
      if (f === 'document_id') return r.doc_id || ''
      if (f === 'row_id') return r.row_id || 'r' + r.source_row
      if (f === 'row_status') return rowStatus(r, schema)
      if (['source', 'source_row', 'raw'].includes(f)) return r[f]
      const c = canonical(r, f, schema)
      if (style === 'canonical') return c.ok ? c.value : ''
      return c.ok ? c.value : r[f]
    }
    if (style === 'canonical') return [cols.join(','), ...keep.map((r) => cols.map((f) => rfc(val(r, f))).join(','))].join('\r\n') + '\r\n'
    const enc = (v) => '"' + safe(v).replace(/"/g, '""') + '"'
    return '﻿' + [cols.join(','), ...keep.map((r) => cols.map((f) => enc(val(r, f))).join(','))].join('\r\n') + '\r\n'
  }
  /** The rows of an export as a grid (header first), for Excel or the clipboard. Spreadsheet-safe. */
  function exportGrid(rows, { schema = DEFAULT, mode = 'reviewed' } = {}) {
    const cols = columns(schema, mode), sc = schemaOf(schema)
    const keep = rows.filter((r) => mode === 'draft' || (r.reviewed && !errors(r, schema).length))
    return [cols, ...keep.map((r) => cols.map((f) => {
      if (f === 'document_id') return r.doc_id || ''
      if (f === 'row_id') return r.row_id || ''
      if (f === 'row_status') return rowStatus(r, schema)
      if (['source', 'source_row', 'raw'].includes(f)) return safe(r[f])
      const c = canonical(r, f, schema); return safe(c.ok ? c.value : r[f])
    }))]
  }
  /** One JSON line per field (contracts/field_evidence.schema.json). */
  function evidenceLines(rows, { schema = DEFAULT, runId = '', mode = 'draft' } = {}) {
    const sc = schemaOf(schema), out = []
    const keep = rows.filter((r) => mode === 'draft' || (r.reviewed && !errors(r, schema).length))
    for (const r of keep) {
      const bad = errors(r, schema)
      for (const f of sc.fields) {
        const c = canonical(r, f, schema), now = String(r[f] ?? ''), was = r.orig && f in r.orig ? String(r.orig[f]) : null, ev = r.evidence && r.evidence[f]
        let status
        if (now.trim() === UNREADABLE) status = 'unresolved'
        else if (now.trim() === '' && (was == null || was.trim() === '')) status = 'not_present'
        else if (r.reviewed && !bad.length) status = was != null && was !== now ? 'corrected' : 'confirmed'
        else if (bad.includes(f) || (r.uncertain || []).includes(f)) status = 'needs_review'
        else status = was != null && was !== now ? 'corrected' : 'extracted'
        const b = ev && ev.box
        out.push(JSON.stringify({
          document_id: r.doc_id || '', table_id: 't1', row_id: r.row_id || 'r' + r.source_row, field: f,
          raw_text: was, normalized_value: c.ok && c.value !== '' ? c.value : null, status,
          sources: b ? [{ page: ev.page || 1, polygon: [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]] }] : [],
          run_id: runId || r.run_id || '', transforms: [...(r.transforms && r.transforms[f] || []), ...c.transforms, ...(was != null && was !== now ? ['human-edit'] : [])],
          reviewer_id: r.reviewed ? r.reviewed_by || null : null, review_reason: null,
          confidence: ev && typeof ev.conf === 'number' ? Math.max(0, Math.min(1, ev.conf)) : null, alternatives: []
        }))
      }
    }
    return out.join('\n') + (out.length ? '\n' : '')
  }
  /** What an export left out and why: [{document_id, row_id, reason}]. */
  function excluded(rows, schema = DEFAULT) {
    return rows.filter((r) => !(r.reviewed && !errors(r, schema).length)).map((r) => ({ document_id: r.doc_id || '', row_id: r.row_id || 'r' + r.source_row, reason: errors(r, schema).length ? 'blocked: ' + errors(r, schema).join(' ') : 'not reviewed' }))
  }

  // ------------------------------------------------------------------ OCR words → table
  const median = (a) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[s.length >> 1] }
  const joinsTight = (a, b) => /[฀-๿က-႟\u3400-\u9fff\uf900-\ufaff]$/.test(a) && /^[฀-๿က-႟\u3400-\u9fff\uf900-\ufaff]/.test(b)
  /** words: [{text, left, top, width, height, conf (0–100 or -1)}] in pixels of a page W×H.
      → {rows: [[text]], cells: [[{page, box: [x0,y0,x1,y1] as 0–1 of the page, conf: 0–1 | null, text}]]}.
      Lines from the words' heights, columns from the gutters that run down the table, so a column lines up even
      where a row leaves it blank and a title across the top does not join two columns. Words are never dropped: one
      that lands between columns joins the nearer one. */
  function ocrGrid(words, { page = 1, width = 1, height = 1 } = {}) {
    const ws = (words || []).map((w) => ({ str: String(w.text ?? '').trim(), left: +w.left, top: +w.top, right: +w.left + +w.width, bottom: +w.top + +w.height, conf: w.conf == null || +w.conf < 0 ? null : +w.conf }))
      .filter((w) => w.str && Number.isFinite(w.left) && Number.isFinite(w.top))
    if (!ws.length) return { rows: [], cells: [] }
    ws.forEach((w) => { w.h = Math.max(1, w.bottom - w.top); w.cy = (w.top + w.bottom) / 2 })
    const mh = median(ws.map((w) => w.h)) || 10
    ws.sort((a, b) => a.cy - b.cy || a.left - b.left)
    const rowTol = Math.max(2, mh * 0.6), lines = []
    for (const w of ws) {
      const row = lines.length && lines[lines.length - 1]
      if (row && Math.abs(row.cy - w.cy) <= rowTol) { row.items.push(w); row.cy = row.items.reduce((s, x) => s + x.cy, 0) / row.items.length }
      else lines.push({ cy: w.cy, items: [w] })
    }
    // runs: words close enough to be one phrase. Measured on whole lines, since Thai and Burmese read one letter at
    // a time make single words look short.
    const lineH = median(lines.map((l) => Math.max(...l.items.map((w) => w.bottom)) - Math.min(...l.items.map((w) => w.top))))
    const runGap = Math.max(mh * 0.5, lineH * 0.5)
    // cuts: x ranges where a word gap may not join two words into one phrase
    const buildRuns = (cuts) => lines.map((line) => {
      const cells = []
      let c = null
      for (const it of line.items.sort((a, b) => a.left - b.left)) {
        const gap = c ? it.left - c.right : 0
        const cut = c && gap >= mh * 0.25 && cuts.some(([l, r]) => Math.min(it.left, r) - Math.max(c.right, l) >= gap * 0.5)
        if (c && !cut && it.left - c.right <= runGap) {
          const lone = (t) => [...t].filter((ch) => !/\p{M}/u.test(ch)).length <= 1   // one letter with its marks
          const tail = c.text.split(' ').pop()
          c.text += (joinsTight(c.text, it.str) && (it.left - c.right < mh * 0.5 || lone(tail) || lone(it.str)) ? '' : ' ') + it.str
          c.right = Math.max(c.right, it.right); c.top = Math.min(c.top, it.top); c.bottom = Math.max(c.bottom, it.bottom)
          if (it.conf != null) c.conf = c.conf == null ? it.conf : Math.min(c.conf, it.conf)
        } else { c = { left: it.left, right: it.right, top: it.top, bottom: it.bottom, text: it.str, conf: it.conf }; cells.push(c) }
      }
      return cells
    })
    const minGutter = Math.max(4, mh * 0.4)
    const bandsOf = (rc) => {
      const n = rc.length, k = n >= 4 ? Math.max(1, Math.floor(n * 0.15)) : 0
      const edges = [...new Set(rc.flat().flatMap((c) => [c.left, c.right]))].sort((a, b) => a - b)
      const bands = []
      let cur = null, gapStart = null
      for (let i = 0; i < edges.length - 1; i++) {
        const mid = (edges[i] + edges[i + 1]) / 2
        let cov = 0
        for (const cells of rc) if (cells.some((c) => c.left <= mid && c.right >= mid)) cov++
        if (cov > k) {
          if (cur && gapStart != null && edges[i] - gapStart < minGutter) cur.r = edges[i + 1]   // too narrow to be a gutter
          else if (cur && gapStart == null) cur.r = edges[i + 1]
          else { cur = { l: edges[i], r: edges[i + 1] }; bands.push(cur) }
          gapStart = null
        } else if (cur && gapStart == null) gapStart = edges[i]
      }
      return bands
    }
    // a title and a header sit in the top rows and often run two columns together (a low-resolution scan closes the
    // space between "Location" and "จำนวน"). Gutters the rows below agree on split them.
    let rowsCells = buildRuns([])
    if (rowsCells.length >= 5) {
      const body = bandsOf(rowsCells.slice(2))
      const cuts = body.slice(1).map((b, i) => [body[i].r, b.l])
      if (cuts.length) rowsCells = buildRuns(cuts)
    }
    // columns: split the table at gutters, strips of x that no more than k rows cross (a title or a long note may
    // cross one) and wide enough not to be the space between two words
    const n = rowsCells.length, bands = bandsOf(rowsCells)
    // a column has the middle of a phrase from at least two rows; a band made by one row alone (a title, one long
    // phrase) is not a column, and its words join the nearest column that is
    const need = n >= 4 ? 2 : 1
    const centres = bands.filter((b) => rowsCells.filter((cells) => cells.some((c) => { const m = (c.left + c.right) / 2; return m >= b.l && m <= b.r })).length >= need).map((b) => (b.l + b.r) / 2)
    const box = (c) => [c.left / width, c.top / height, c.right / width, c.bottom / height].map((n) => Math.max(0, Math.min(1, n)))
    const meta = (c) => ({ page, box: box(c), conf: c.conf == null ? null : Math.round(c.conf * 100) / 1e4, text: c.text })
    const merge = (a, b) => ({ left: Math.min(a.left, b.left), right: Math.max(a.right, b.right), top: Math.min(a.top, b.top), bottom: Math.max(a.bottom, b.bottom), text: a.text + ' ' + b.text, conf: a.conf == null ? b.conf : b.conf == null ? a.conf : Math.min(a.conf, b.conf) })
    let grid
    if (centres.length < 2) grid = rowsCells.map((cells) => [cells.reduce((a, b) => merge(a, b))])
    else grid = rowsCells.map((cells) => {
      const arr = centres.map(() => null)
      for (const c of cells) {
        const mid = (c.left + c.right) / 2
        let j = 0, bd = Infinity
        centres.forEach((x, k) => { const d = Math.abs(mid - x); if (d < bd) { bd = d; j = k } })
        arr[j] = arr[j] ? merge(arr[j], c) : c
      }
      return arr
    })
    const nC = Math.max(...grid.map((r) => r.length))
    const keepCols = [...Array(nC).keys()].filter((j) => grid.some((r) => r[j]))
    grid = grid.map((r) => keepCols.map((j) => r[j] || null)).filter((r) => r.some(Boolean))
    return { rows: grid.map((r) => r.map((c) => (c ? c.text : ''))), cells: grid.map((r) => r.map((c) => (c ? meta(c) : null))) }
  }
  const rowKey = (r) => (r || []).map((v) => String(v || '').normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')).join('')
  const pairs = (t) => { const m = new Map(); for (let i = 0; i < t.length - 1; i++) { const p = t.slice(i, i + 2); m.set(p, (m.get(p) || 0) + 1) } return m }
  /** Same row text, or nearly: OCR reads a header a little differently on each page. */
  const sameRow = (a, b) => {
    const x = rowKey(a), y = rowKey(b)
    if (!x || !y) return false
    if (x === y) return true
    if (Math.min(x.length, y.length) < 6) return false
    const px = pairs(x), py = pairs(y)
    let both = 0
    for (const [p, c] of px) both += Math.min(c, py.get(p) || 0)
    return (2 * both) / (x.length - 1 + y.length - 1) >= 0.8
  }
  /** Pages of one table → one table: widths padded; a title or header that a later page repeats in its first rows
   *  is dropped. Rows keep their page. */
  function combineGrids(grids) {
    const width = Math.max(0, ...grids.flatMap((g) => g.rows.map((r) => r.length)))
    const out = { rows: [], cells: [] }
    // the rows above the first one with a bare number: a title, a header
    const lead = (rows) => { const i = rows.slice(0, 3).findIndex((r) => r.some((v) => /^\s*[\d.,]+\s*$/.test(String(v || '')))); return i < 0 ? Math.min(3, rows.length) : i }
    const top = grids.length ? grids[0].rows.slice(0, lead(grids[0].rows)) : []
    grids.forEach((g, gi) => {
      const n = gi > 0 ? lead(g.rows) : 0
      g.rows.forEach((r, i) => {
        if (i < n && top.some((t) => sameRow(r, t))) return
        const pad = (a, fill) => [...a, ...Array(width - a.length).fill(fill)]
        out.rows.push(pad(r, '')); out.cells.push(pad(g.cells ? g.cells[i] || [] : [], null))
      })
    })
    return out
  }
  /** Tesseract TSV → words (level 5 rows) and the page size (level 1). */
  function parseTesseractTSV(tsv) {
    const lines = String(tsv || '').split(/\r?\n/).filter(Boolean)
    const head = (lines.shift() || '').split('\t'), ix = (k) => head.indexOf(k)
    const words = []
    let width = 0, height = 0
    for (const l of lines) {
      const c = l.split('\t'), level = +c[ix('level')]
      if (level === 1) { width = +c[ix('width')]; height = +c[ix('height')] }
      if (level !== 5) continue
      const text = c.slice(ix('text')).join('\t')
      if (!text.trim()) continue
      words.push({ text, left: +c[ix('left')], top: +c[ix('top')], width: +c[ix('width')], height: +c[ix('height')], conf: +c[ix('conf')], block: +c[ix('block_num')], par: +c[ix('par_num')], line: +c[ix('line_num')] })
    }
    return { words, width, height }
  }

  return { fields, SCHEMAS, DEFAULT, schemaOf, aliases, fieldFor, table, headerMap, detectHeader, findHeader, records, numeric, parseNumber, parseDate, currencyIn, canonical, errors, hints, rowStatus, csv, exportCSV, exportGrid, columns, evidenceLines, excluded, ocrGrid, combineGrids, parseTesseractTSV, gridToTSV, thaiMyDigits, UNREADABLE }
})
