/* POP Capture 0.2: the page. 0.1's flow (capture → map → review → export) with the Scanner's page finding and
   straightening (lib/imaging.js), Tesseract word boxes turned into rows and columns (core.js ocrGrid), PDF tables
   (lib/tables.js, pdf.js) and Excel files (lib/xlsx.js from Wholesale Studio) as sources. */
'use strict'
const $ = (id) => document.getElementById(id), C = Capture
let rows = [], parsed = null, map = [], lang = 'en', schema = C.DEFAULT
let pages = [], cur = -1, viewFlat = false, pending = null, serverInfo = null, focusAt = null, saveTimer = 0
const AUTOSAVE = 'pop-capture-rows-v2', AUTOSAVE_OFF = 'pop-capture-autosave-off', THRESHOLD = 0.7
const samples = {
  en: 'Item\tQuantity\tUnit\tUnit price\tCurrency\tReference\nCeramic cup\t12\tpcs\t45.50\tTHB\tC-01\nCotton towel\t24\tpcs\t120\tTHB\tT-02\nPaper bag\t?\tpack\t15\tTHB\tB-03',
  th: 'สินค้า\tจำนวน\tหน่วย\tราคาต่อหน่วย\tสกุลเงิน\tรหัส\nแก้วเซรามิก\t๑๒\tใบ\t๔๕.๕๐\tTHB\tC-01\nผ้าขนหนู\t๒๔\tผืน\t๑๒๐\tTHB\tT-02',
  my: 'ပစ္စည်း\tအရေအတွက်\tယူနစ်\tတစ်ယူနစ်ဈေး\tငွေကြေး\tကုဒ်\nခွက်\t၁၂\tခု\t၄၅.၅၀\tTHB\tC-01\nပဝါ\t၂၄\tခု\t၁၂၀\tTHB\tT-02',
  mixed: 'รหัส / Item\tรายการ / Description\tLocation\tจำนวน / Qty\tUnit\tDate\n0012\tกล่องเปล่า\tA-01\t๑๒\tea\t2026-12-09\n0013\tစာရွက်\tA-02\t?\tea\t2026-12-09\n0014\tLabels, blue\tA-03\t7\tea\t09/12/2026'
}

// ------------------------------------------------------------------ words, small helpers
const tr = (k, vars) => { let s = (I18N[lang] || I18N.en)[k] ?? I18N.en[k] ?? k; if (vars) s = s.replace(/\{(\w+)\}/g, (m, v) => (vars[v] ?? m)); return s }
const scKey = (id) => id.split('.')[0]
const F = () => C.schemaOf(schema).fields
function status(k, vars) { $('status').textContent = I18N.en[k] ? tr(k, vars) : String(k) }
function step(n) { for (let i = 1; i <= 4; i++) $('s' + i).classList.toggle('active', i === n) }
function el(tag, text) { const e = document.createElement(tag); if (text != null) e.textContent = text; return e }
function download(name, data, type) { const a = el('a'); a.href = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type })); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); status('m_exported', { f: name }) }
async function sha256(buf) { try { const d = await crypto.subtle.digest('SHA-256', buf); return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('') } catch { return '' } }
const hintText = (r) => { const h = C.hints(r, schema); return Object.fromEntries(Object.entries(h).filter(([k]) => !k.includes(':')).map(([f, k]) => [f, k === 'be' && h[f + ':ce'] ? tr('h_be_ce', { ce: h[f + ':ce'] }) : tr('h_' + k)])) }
const toBlob = (c, type = 'image/png', q) => (c.convertToBlob ? c.convertToBlob({ type, quality: q }) : new Promise((res) => c.toBlob(res, type, q)))
const blobURL = async (c) => URL.createObjectURL(await toBlob(c, 'image/jpeg', 0.9))

function refreshLabels() {
  document.documentElement.lang = lang
  document.querySelectorAll('[data-i]').forEach((e) => (e.textContent = tr(e.dataset.i)))
  $('view').textContent = tr(viewFlat ? 'viewCorners' : 'viewFlat')
  const s = $('schema'); s.replaceChildren(...Object.keys(C.SCHEMAS).map((id) => { const o = el('option', tr('sc_' + scKey(id))); o.value = id; return o })); s.value = schema
  $('schemaNote').textContent = C.schemaOf(schema).contract ? tr('scn_contract', { id: schema }) : tr('scn_pop_items')
  markLanguages(); render(); if (parsed) renderMapping(); renderPages()
}
$('lang').onchange = (e) => { lang = e.target.value; try { localStorage.setItem('pop-capture-lang', lang) } catch {} refreshLabels() }

// ------------------------------------------------------------------ record type
function setSchema(id, quiet) {
  if (id === schema) return true
  if (rows.length && !quiet && !confirm(tr('m_schemaSwitch'))) { $('schema').value = schema; return false }
  const next = C.schemaOf(id).fields
  for (const r of rows) { const o = {}; for (const f of next) { o[f] = String(r[f] ?? ''); r.orig = r.orig || {} } for (const f of C.schemaOf(schema).fields) if (!next.includes(f)) delete r[f]; Object.assign(r, o); r.schema = id; r.reviewed = false; r.uncertain = (r.uncertain || []).filter((f) => next.includes(f)) }
  schema = id
  if (parsed) map = autoMap()
  refreshLabels(); autosave(); return true
}
$('schema').onchange = (e) => setSchema(e.target.value)

// ------------------------------------------------------------------ OCR server
async function checkServer() {
  if (location.protocol === 'file:') { $('ocrInfo').textContent = tr('m_noServer'); return }
  try { const r = await fetch('/ocr/languages'); if (!r.ok) throw Error(); serverInfo = await r.json() } catch { serverInfo = null }
  markLanguages()
}
function markLanguages() {
  for (const o of $('ocrLang').options) {
    o.dataset.label = o.dataset.label || o.textContent
    const missing = serverInfo ? o.value.split('+').filter((l) => !serverInfo.installed.includes(l)) : []
    o.disabled = missing.length > 0
    o.textContent = o.dataset.label + (missing.length ? ` (${missing.join('+')}: ${tr('m_notInstalled')})` : '')
  }
  if ($('ocrLang').selectedOptions[0]?.disabled) { const ok = [...$('ocrLang').options].find((o) => !o.disabled); if (ok) $('ocrLang').value = ok.value }
  $('ocrInfo').textContent = serverInfo ? tr('m_serverLangs', { e: serverInfo.engine || 'Tesseract', l: serverInfo.installed.join(', ') }) : tr('m_noServer')
}

// ------------------------------------------------------------------ pages: photos, camera, paste, scanned PDFs
const fullQuad = (p) => [[0, 0], [p.w, 0], [p.w, p.h], [0, p.h]]
function invalidate(p) { p.canvas = null; if (p.flatURL) URL.revokeObjectURL(p.flatURL); p.flatURL = null; p.ocr = null }
function processed(p) {
  if (!p.canvas) { const out = IMG.processPage(p.bitmap, { quad: p.quad, filter: p.filter, rotate: p.rotate, maxEdge: 2400 }); p.canvas = out ? out.canvas : p.bitmap }
  return p.canvas
}
async function addImageFiles(files) {
  let n = 0
  for (const f of files) {
    if (!/^image\//.test(f.type)) { status('m_unsupported'); continue }
    if (f.size > 12 * 1024 * 1024) { status('m_imageBig'); continue }
    const buf = await f.arrayBuffer(), hash = await sha256(buf)
    let bitmap
    try { bitmap = await createImageBitmap(f, { imageOrientation: 'from-image' }) } catch (e) { status(e.message); continue }
    const p = { id: 'p' + Math.random().toString(36).slice(2, 9), name: f.name || 'pasted-' + new Date().toISOString().slice(0, 19).replace(/:/g, '') + '.png', sha256: hash, bitmap, url: URL.createObjectURL(f), w: bitmap.width, h: bitmap.height, filter: $('filter').value, rotate: 0 }
    const q = IMG.detectQuad(bitmap, p.w, p.h)
    p.quad = q || fullQuad(p); p.found = !!q
    pages.push(p); n++
    const dup = rows.filter((r) => r.sha256 && r.sha256 === hash).length
    if (dup) status('m_dup', { n: dup })
  }
  if (!n) return
  cur = pages.length - 1; viewFlat = false
  if (!$('sourceName').value || pages.length === n) $('sourceName').value = pages[pages.length - n].name
  $('pageTools').hidden = false; $('ocr').disabled = $('ocrAll').disabled = false
  renderPages(); showPage()
  if (!rows.some((r) => r.sha256 === pages[cur].sha256)) status(pages[cur].found ? 'm_found' : 'm_imageLoaded', { n })
}
function renderPages() {
  const holder = $('pages')
  holder.replaceChildren(...pages.map((p, i) => {
    const b = el('button'); b.className = 'thumb' + (i === cur ? ' on' : ''); b.type = 'button'
    b.setAttribute('aria-label', `${tr('page')} ${i + 1}: ${p.name}`)
    const img = el('img'); img.src = p.url; img.alt = ''
    const cap = el('span', `${i + 1}${p.ocr ? ' ✓' : ''}`); if (p.ocr) cap.className = 'done'
    const x = el('button', '×'); x.className = 'x'; x.type = 'button'; x.title = x.ariaLabel = tr('remove')
    x.onclick = (e) => { e.stopPropagation(); const [gone] = pages.splice(i, 1); invalidate(gone); if (gone.url.startsWith('blob:')) URL.revokeObjectURL(gone.url); cur = Math.min(cur, pages.length - 1); $('pageTools').hidden = !pages.length; $('ocr').disabled = $('ocrAll').disabled = !pages.length; renderPages(); showPage() }
    b.onclick = () => { cur = i; renderPages(); showPage() }
    b.append(img, cap, x); return b
  }))
  if (pages[cur]) $('filter').value = pages[cur].filter
}
async function showPage() {
  const box = $('preview'), p = pages[cur]
  $('view').textContent = tr(viewFlat ? 'viewCorners' : 'viewFlat')
  if (!p) { box.replaceChildren(el('span', tr('imageHint'))); box.firstChild.className = 'muted'; return }
  if (viewFlat) {
    if (!p.flatURL) p.flatURL = await blobURL(processed(p))
    const img = el('img'); img.src = p.flatURL; img.alt = tr('viewFlat'); box.replaceChildren(img); return
  }
  const stage = el('div'); stage.className = 'stage'
  const img = el('img'); img.src = p.url; img.alt = 'Source document'
  const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg')
  svg.setAttribute('viewBox', `0 0 ${p.w} ${p.h}`); svg.setAttribute('preserveAspectRatio', 'none')
  const poly = document.createElementNS(NS, 'polygon'); svg.append(poly)
  const r = Math.max(p.w, p.h) * 0.016
  const draw = () => poly.setAttribute('points', p.quad.map((q) => q.join(',')).join(' '))
  p.quad.forEach((q, i) => {
    const c = document.createElementNS(NS, 'circle'); c.setAttribute('r', r); c.setAttribute('cx', q[0]); c.setAttribute('cy', q[1])
    c.onpointerdown = (e) => { e.preventDefault(); c.setPointerCapture(e.pointerId) }
    c.onpointermove = (e) => {
      if (!c.hasPointerCapture(e.pointerId)) return
      const b = svg.getBoundingClientRect()
      const x = Math.max(0, Math.min(p.w, (e.clientX - b.left) / b.width * p.w)), y = Math.max(0, Math.min(p.h, (e.clientY - b.top) / b.height * p.h))
      p.quad[i] = [x, y]; c.setAttribute('cx', x); c.setAttribute('cy', y); draw()
    }
    c.onpointerup = (e) => { c.releasePointerCapture(e.pointerId); invalidate(p); renderPages() }
    svg.append(c)
  })
  draw(); stage.append(img, svg); box.replaceChildren(stage)
}
$('openImage').onclick = () => $('imageFile').click()
$('openCamera').onclick = () => $('cameraFile').click()
$('imageFile').onchange = (e) => { addImageFiles([...e.target.files]); e.target.value = '' }
$('cameraFile').onchange = (e) => { addImageFiles([...e.target.files]); e.target.value = '' }
$('findPage').onclick = () => { const p = pages[cur]; if (!p) return; const q = IMG.detectQuad(p.bitmap, p.w, p.h); p.quad = q || fullQuad(p); p.found = !!q; invalidate(p); viewFlat = false; showPage(); status(q ? 'm_found' : 'm_noFind') }
$('wholePhoto').onclick = () => { const p = pages[cur]; if (!p) return; p.quad = fullQuad(p); invalidate(p); showPage() }
$('turn').onclick = () => { const p = pages[cur]; if (!p) return; p.rotate = (p.rotate + 90) % 360; invalidate(p); viewFlat = true; showPage() }
$('filter').onchange = (e) => { const p = pages[cur]; if (!p) return; p.filter = e.target.value; invalidate(p); viewFlat = true; showPage() }
$('view').onclick = () => { viewFlat = !viewFlat; showPage() }

// ------------------------------------------------------------------ OCR → table
async function readPages(list) {
  if (location.protocol === 'file:') return status('m_startServer')
  $('ocr').disabled = $('ocrAll').disabled = true
  const grids = [], texts = [], runId = 'ocr-' + new Date().toISOString().replace(/[:.]/g, '')
  try {
    for (let k = 0; k < list.length; k++) {
      const i = list[k], p = pages[i]
      status('m_reading', { n: k + 1, t: list.length })
      const c = processed(p), body = await toBlob(c, 'image/png')
      const res = await fetch('/ocr', { method: 'POST', headers: { 'Content-Type': 'image/png', 'X-OCR-Languages': $('ocrLang').value, 'X-OCR-Layout': $('ocrLayout').value }, body })
      const j = await res.json()
      if (!res.ok) throw Error(j.error || res.statusText)
      const g = C.ocrGrid(j.words, { page: i + 1, width: j.width || c.width, height: j.height || c.height })
      g.cells.forEach((row) => row.forEach((cell) => cell && (cell.pid = p.id)))
      p.ocr = { text: j.text, engine: j.engine, languages: j.languages, layout: j.layout, seconds: j.seconds, runId }
      grids.push(g); texts.push((list.length > 1 ? `— ${tr('page')} ${i + 1} —\n` : '') + j.text)
    }
    const all = C.combineGrids(grids)
    renderPages()
    $('ocrText').textContent = texts.join('\n\n'); $('ocrTextBox').hidden = false
    if (!all.rows.length) return status('m_ocrEmpty')
    const text = C.gridToTSV(all.rows), first = pages[list[0]]
    $('raw').value = text; $('mode').value = 'tab'
    if (!$('sourceName').value) $('sourceName').value = first.name
    pending = { text, rows: all.rows, cells: all.cells, mode: 'ocr', sha256: first.sha256, runId, pageId: first.id, run: first.ocr }
    $('parse').click()
    const unsure = all.cells.flat().filter((c) => c && c.conf != null && c.conf < THRESHOLD).length
    status('m_ocrReady', { r: all.rows.length, c: Math.max(...all.rows.map((r) => r.length)), u: unsure })
  } catch (e) { status(e.message) } finally { $('ocr').disabled = $('ocrAll').disabled = !pages.length }
}
$('ocr').onclick = () => pages[cur] && readPages([cur])
$('ocrAll').onclick = () => pages.length && readPages(pages.map((_, i) => i))

// ------------------------------------------------------------------ files: CSV/text, Excel, PDF
async function handleFile(f) {
  const name = f.name || '', low = name.toLowerCase()
  if (/^image\//.test(f.type)) return addImageFiles([f])
  if (f.size > 20 * 1024 * 1024) return status('m_textBig')
  $('sourceName').value = name
  if (low.endsWith('.pdf') || f.type === 'application/pdf') return loadPDF(f)
  if (low.endsWith('.xlsx')) return loadXLSX(f)
  $('raw').value = await f.text(); pending = null; status('m_textLoaded')
}
async function loadXLSX(f) {
  try {
    const buf = new Uint8Array(await f.arrayBuffer()), hash = await sha256(buf)
    const sheets = await StudioXLSX.read(buf), s = sheets.find((x) => x.rows.length)
    if (!s) throw Error(tr('m_noRows'))
    const text = C.gridToTSV(s.rows)
    $('raw').value = text; $('mode').value = 'tab'
    pending = { text, rows: s.rows.map((r) => r.map(String)), cells: null, mode: 'xlsx', sha256: hash }
    $('parse').click(); status('m_xlsx', { n: s.rows.length, s: s.name })
  } catch (e) { status(e.message) }
}
async function loadPDF(f) {
  status('m_pdfReading')
  try {
    const buf = await f.arrayBuffer(), hash = await sha256(buf)
    // Wholesale Studio's reader first (columns from gaps down the table, header found, footers left out), then the
    // Scanner's (ruled tables read off their own lines, merged cells filled)
    const lib = await TABLES.ensureLib()
    let grid = [], nPages = 0
    const words = await StudioPDF.words(buf.slice(0)), st = StudioPDF.table(words)
    const allText = words.map((w) => w.str).join(' ').replace(/\s+/g, ' ').trim()
    if (st.headers && st.headers.length) { grid = [st.headers, ...st.rows]; nPages = st.pages }
    else { const res = await TABLES.fromPdf(buf.slice(0)), sheets = TABLES.combine(res.pages, f.name); grid = sheets.length ? sheets[0].grid : []; nPages = res.numPages }
    if (grid.length) {
      const text = C.gridToTSV(grid)
      $('raw').value = text; $('mode').value = 'tab'
      pending = { text, rows: grid.map((r) => r.map((v) => String(v ?? ''))), cells: null, mode: 'pdf', sha256: hash, title: C.currencyIn(allText) ? allText.slice(0, 300) : '' }
      $('parse').click(); return status('m_pdfTables', { n: grid.length, p: nPages })
    }
    const pdf = await lib.getDocument({ data: buf.slice(0), isEvalSupported: false }).promise
    const n = Math.min(pdf.numPages, 30)
    for (let i = 1; i <= n; i++) {
      const pg = await pdf.getPage(i), v1 = pg.getViewport({ scale: 1 }), scale = Math.min(3, 2400 / Math.max(v1.width, v1.height)), vp = pg.getViewport({ scale })
      const c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height)
      await pg.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise
      const p = { id: 'p' + Math.random().toString(36).slice(2, 9), name: `${f.name} · ${i}`, sha256: hash, bitmap: c, url: await blobURL(c), w: c.width, h: c.height, filter: 'photo', rotate: 0, found: false }
      p.quad = fullQuad(p); pages.push(p)
    }
    cur = pages.length - n; viewFlat = true
    $('pageTools').hidden = false; $('ocr').disabled = $('ocrAll').disabled = false
    renderPages(); showPage(); status('m_pdfScanned', { p: n })
  } catch (e) { status(e.message) }
}
$('openText').onclick = () => $('textFile').click()
$('textFile').onchange = (e) => { const f = e.target.files[0]; if (f) handleFile(f); e.target.value = '' }
document.addEventListener('dragover', (e) => { if ([...(e.dataTransfer?.types || [])].includes('Files')) { e.preventDefault(); $('sourceSection').classList.add('drop') } })
document.addEventListener('dragleave', (e) => { if (!e.relatedTarget) $('sourceSection').classList.remove('drop') })
document.addEventListener('drop', (e) => {
  $('sourceSection').classList.remove('drop')
  const files = [...(e.dataTransfer?.files || [])]; if (!files.length) return
  e.preventDefault()
  const imgs = files.filter((f) => /^image\//.test(f.type)); if (imgs.length) addImageFiles(imgs)
  files.filter((f) => !/^image\//.test(f.type)).slice(0, 1).forEach(handleFile)
})
document.addEventListener('paste', (e) => {
  const imgs = [...(e.clipboardData?.files || [])].filter((f) => /^image\//.test(f.type))
  if (imgs.length) { e.preventDefault(); addImageFiles(imgs) }
})
$('raw').oninput = () => { if (pending && $('raw').value !== pending.text) pending = null }

document.querySelectorAll('.sample').forEach((b) => (b.onclick = () => {
  if (b.dataset.sample === 'mixed' && !setSchema('stock_count.v1')) return
  $('raw').value = samples[b.dataset.sample]; $('sourceName').value = 'sample-' + b.dataset.sample + '.tsv'; $('mode').value = 'auto'; pending = null; status('m_sampleLoaded'); $('parse').click()
}))

// ------------------------------------------------------------------ map
function autoMap() {
  const width = Math.max(...parsed.rows.map((r) => r.length)), hm = C.headerMap(parsed.rows[0], schema)
  return Array.from({ length: width }, (_, i) => ($('header').checked ? hm[i] || '' : width === 1 ? F()[0] : ''))
}
$('parse').onclick = () => {
  try {
    const useGrid = pending && $('raw').value === pending.text
    parsed = useGrid ? { rows: pending.rows, cells: pending.cells, mode: pending.mode, title: pending.title || '' } : C.table($('raw').value, $('mode').value)
    if (!parsed.rows.length) throw Error(tr('m_noText'))
    if (parsed.rows.length > 2000) throw Error(tr('m_tooManyRows'))
    const width = Math.max(...parsed.rows.map((r) => r.length)); if (width > 50) throw Error(tr('m_tooManyCols'))
    // a title above the header (common on paper): the header row starts the table; the title stays in the source text
    const at = C.findHeader(parsed.rows, schema)
    if (at > 0) { parsed.title = (parsed.title ? parsed.title + ' / ' : '') + parsed.rows.slice(0, at).map((r) => r.filter(Boolean).join(' ')).join(' / '); parsed.rows = parsed.rows.slice(at); if (parsed.cells) parsed.cells = parsed.cells.slice(at) }
    $('header').checked = at >= 0; map = autoMap()
    $('mappingSection').hidden = false; renderMapping(); step(2); status('m_checkMap')
    if (parsed.title) $('detected').textContent += ' · ' + tr('m_title', { t: parsed.title.slice(0, 80) })
  } catch (e) { status(e.message) }
}
$('header').onchange = () => { map = autoMap(); renderMapping() }
function renderMapping() {
  const holder = $('mapping'), head = $('header').checked
  holder.replaceChildren()
  $('detected').textContent = `${parsed.mode} · ${parsed.rows.length - (head ? 1 : 0)} rows`
  map.forEach((f, i) => {
    const l = el('label'), title = head ? parsed.rows[0][i] || `Column ${i + 1}` : `Column ${i + 1}`, ex = parsed.rows[head ? 1 : 0]?.[i] || ''
    l.append(el('span', String(title).slice(0, 45)))
    const s = el('select'); s.setAttribute('aria-label', `Column ${i + 1}`)
    ;['', ...F()].forEach((k) => { const o = el('option', tr(k || 'ignore')); o.value = k; s.append(o) })
    s.value = f; s.onchange = () => (map[i] = s.value)
    const e = el('span', ex ? '→ ' + ex : ''); e.className = 'ex'
    l.append(s, e); holder.append(l)
  })
  // a value written once on the page (the count date, the currency) for every row
  const box = el('div'); box.className = 'bar'; box.id = 'constants'
  F().forEach((f) => {
    const l = el('label'); l.style.cssText = 'display:grid;gap:3px;font-size:12px'
    const inp = el('input'); inp.dataset.f = f; inp.placeholder = '= ' + tr(f); inp.style.maxWidth = '160px'; inp.setAttribute('aria-label', tr(f) + ' (every row)')
    // a date or currency written in the title above the table is offered for every row
    if (parsed.title && C.schemaOf(schema).date.includes(f)) { const d = (parsed.title.match(/[0-9๐-๙၀-၉]{1,4}[-\/.][0-9๐-๙၀-၉]{1,2}[-\/.][0-9๐-๙၀-၉]{2,4}/) || [])[0]; if (d) inp.value = d }
    if (parsed.title && f === 'currency') inp.value = C.currencyIn(parsed.title)
    l.append(el('span', '＝ ' + tr(f)), inp); box.append(l)
  })
  document.querySelectorAll('#constants').forEach((x) => x.remove()); holder.after(box)
}
$('add').onclick = async () => {
  const chosen = map.filter(Boolean), sc = C.schemaOf(schema)
  if (new Set(chosen).size !== chosen.length) return status('m_mapOnce')
  const consts = {}; document.querySelectorAll('#constants input').forEach((i) => { if (i.value.trim() && !chosen.includes(i.dataset.f)) consts[i.dataset.f] = i.value.trim() })
  if (!sc.contract && !chosen.includes('item')) return status('m_mapRequired', { f: tr('item') })
  if (!chosen.length && !Object.keys(consts).length) return status('m_mapRequired', { f: tr(sc.fields[0]) })
  const skip = $('header').checked ? 1 : 0, src = $('sourceName').value.trim() || 'untitled'
  const hash = pending && $('raw').value === pending.text ? pending.sha256 : await sha256(new TextEncoder().encode($('raw').value))
  const docId = 'doc-' + (hash ? hash.slice(0, 12) : Math.random().toString(36).slice(2, 10))
  const batch = C.records(parsed.rows.slice(skip), map, src, skip, { schema, cells: parsed.cells ? parsed.cells.slice(skip) : null, docId, sha256: hash, headerRow: skip ? parsed.rows[0] : null, threshold: THRESHOLD, rowOffset: rows.filter((r) => r.doc_id === docId).length })
  if (!batch.length) return status('m_noRows')
  const run = pending && pending.run
  for (const r of batch) {
    for (const [f, v] of Object.entries(consts)) { r[f] = v; r.orig[f] = v; r.transforms[f] = ['document-level-value'] }
    if (run) {
      r.run_id = pending.runId
      const pg = pages.find((p) => p.id === (Object.values(r.evidence)[0] || {}).pid)
      for (const f of Object.keys(r.evidence)) r.transforms[f] = [...(r.transforms[f] || []), `ocr:${run.engine || 'tesseract'} lang=${run.languages} psm=${run.layout}`, ...(pg ? [`page:perspective filter=${pg.filter} rotate=${pg.rotate}`] : [])]
    }
  }
  rows.push(...batch)
  $('mappingSection').hidden = true; document.querySelectorAll('#constants').forEach((x) => x.remove()); parsed = null
  step(3); render(); status('m_added', { n: batch.length }); $('tbody').scrollIntoView({ block: 'nearest' })
}

// ------------------------------------------------------------------ review
$('newRow').onclick = () => { rows.push(...C.records([['']], [F()[0]], 'manual', 0, { schema, docId: 'manual-' + Math.random().toString(36).slice(2, 8) })); render(); step(3) }
$('onlyPending').onchange = render
$('reviewer').oninput = () => { try { localStorage.setItem('pop-capture-reviewer', $('reviewer').value) } catch {} }
function counts() {
  const ready = rows.filter((r) => r.reviewed && !C.errors(r, schema).length).length
  $('total').textContent = rows.length; $('ready').textContent = ready; $('pending').textContent = rows.length - ready
  $('unsure').textContent = rows.filter((r) => !r.reviewed).reduce((n, r) => n + (r.uncertain || []).length, 0)
  $('export').disabled = $('exportXLSX').disabled = $('copyTSV').disabled = !ready
}
function render() {
  const head = $('thead'); head.replaceChildren(...[...F(), 'actions'].map((f) => el('th', tr(f))))
  const tbody = $('tbody'); tbody.replaceChildren()
  for (const r of rows) {
    if ($('onlyPending').checked && r.reviewed) continue
    const row = el('tr'), hints = hintText(r)
    let approve
    for (const f of F()) {
      const td = el('td'); td.dataset.label = tr(f)
      const inp = el('input'); inp.value = r[f] ?? ''; inp.setAttribute('aria-label', tr(f)); inp.dataset.rid = r.id; inp.dataset.f = f
      const note = el('span'); note.className = 'hint'
      const paint = () => {
        const h = hintText(r)[f], unsure = (r.uncertain || []).includes(f) && !r.reviewed
        inp.classList.toggle('invalid', !!h); inp.classList.toggle('maybe', !h && unsure)
        inp.title = h || (unsure ? tr('unsure') : ''); note.textContent = h || ''
      }
      inp.oninput = () => {
        r[f] = inp.value; r.reviewed = false; r.uncertain = (r.uncertain || []).filter((x) => x !== f)
        paint(); approve.textContent = '✓ ' + tr('approve'); approve.classList.remove('approved'); counts(); autosave()
      }
      inp.onfocus = () => { focusAt = { id: r.id, f }; showEvidence(r, f) }
      paint(); td.append(inp, note); row.append(td)
    }
    const td = el('td'); td.dataset.label = tr('actions')
    const btns = el('div'); btns.className = 'rowbuttons'
    approve = el('button', '✓ ' + tr(r.reviewed ? 'approved' : 'approve')); approve.classList.toggle('approved', r.reviewed)
    approve.onclick = () => {
      const h = hintText(r)
      if (Object.keys(h).length) return status('m_approveHints', { list: Object.entries(h).map(([f, m]) => `${tr(f)}: ${m}`).join(' · ') })
      r.reviewed = !r.reviewed
      if (r.reviewed) { r.reviewed_by = $('reviewer').value.trim(); r.reviewed_at = new Date().toISOString() } else { r.reviewed_by = r.reviewed_at = '' }
      render(); counts()
    }
    const del = el('button', '×'); del.title = tr('remove'); del.setAttribute('aria-label', tr('remove'))
    del.onclick = () => { if (confirm(tr('remove') + '?')) { rows = rows.filter((x) => x !== r); render() } }
    btns.append(approve, del)
    const detail = el('details'), summary = el('summary', tr('original'))
    const pg = r.evidence && Object.values(r.evidence)[0]
    detail.append(summary, el('div', `${r.source} · #${r.source_row}${pg ? ` · ${tr('page')} ${pg.page}` : ''} · ${tr('status_' + C.rowStatus(r, schema))}`), el('div', r.raw))
    if (r.reviewed && r.reviewed_by) detail.append(el('div', `✓ ${r.reviewed_by} · ${r.reviewed_at.slice(0, 16).replace('T', ' ')}`))
    detail.ontoggle = () => { if (detail.open && pg) { const c = cropCanvas(r, null); if (c) { c.style.maxWidth = '100%'; detail.append(c) } } }
    td.append(btns, detail); row.append(td); tbody.append(row)
  }
  counts(); autosave()
}

// the source pixels of a field (or of the whole row, f = null)
function cropCanvas(r, f) {
  const evs = f ? [r.evidence?.[f]].filter(Boolean) : Object.values(r.evidence || {})
  if (!evs.length) return null
  const p = pages.find((x) => x.id === evs[0].pid); if (!p) return null
  const src = processed(p), W = src.width, H = src.height
  const b = evs.reduce((a, e) => [Math.min(a[0], e.box[0]), Math.min(a[1], e.box[1]), Math.max(a[2], e.box[2]), Math.max(a[3], e.box[3])], [1, 1, 0, 0])
  const bh = (b[3] - b[1]) * H, pad = Math.max(8, bh * 0.8)
  const x0 = Math.max(0, b[0] * W - pad * (f ? 3 : 1)), x1 = Math.min(W, b[2] * W + pad * (f ? 3 : 1)), y0 = Math.max(0, b[1] * H - pad), y1 = Math.min(H, b[3] * H + pad)
  const s = Math.min(3, 110 / Math.max(1, y1 - y0)), c = document.createElement('canvas')
  c.width = Math.max(1, Math.round((x1 - x0) * s)); c.height = Math.max(1, Math.round((y1 - y0) * s))
  const g = c.getContext('2d'); g.drawImage(src, x0, y0, x1 - x0, y1 - y0, 0, 0, c.width, c.height)
  if (f) { g.strokeStyle = '#a54c21'; g.lineWidth = 2; g.strokeRect((b[0] * W - x0) * s, (b[1] * H - y0) * s, (b[2] - b[0]) * W * s, (b[3] - b[1]) * H * s) }
  return c
}
function showEvidence(r, f) {
  const box = $('evidence'), ev = r.evidence && r.evidence[f], c = ev && cropCanvas(r, f)
  if (!c) { box.classList.remove('on'); return }
  const target = $('evCanvas'); target.width = c.width; target.height = c.height; target.getContext('2d').drawImage(c, 0, 0)
  target.setAttribute('aria-label', `${tr(f)}: ${r[f]}`)
  const h = hintText(r)[f]
  $('evMeta').textContent = `${tr(f)} · ${tr('page')} ${ev.page}${ev.conf != null ? ` · ${tr('conf')} ${Math.round(ev.conf * 100)}%` : ''}${h ? ' · ' + h : ''}${r.orig && r.orig[f] !== r[f] ? ` · OCR: ${r.orig[f]}` : ''}`
  box.classList.add('on')
}
$('nextUnsure').onclick = () => {
  const list = []
  for (const r of rows) { if ($('onlyPending').checked && r.reviewed) continue; const bad = C.errors(r, schema); for (const f of F()) if (bad.includes(f) || (!r.reviewed && (r.uncertain || []).includes(f))) list.push({ id: r.id, f }) }
  if (!list.length) return status('m_noUnsure')
  let k = focusAt ? list.findIndex((x) => x.id === focusAt.id && x.f === focusAt.f) + 1 : 0
  const at = list[k % list.length], inp = document.querySelector(`input[data-rid="${CSS.escape(at.id)}"][data-f="${CSS.escape(at.f)}"]`)
  if (inp) { inp.scrollIntoView({ block: 'center' }); inp.focus() }
}

// ------------------------------------------------------------------ export
const short = () => scKey(schema).replace(/_/g, '-')
const csvName = (kind) => (schema === C.DEFAULT && kind === 'approved' && $('csvStyle').value === 'safe' ? 'pop-capture-approved.csv' : `pop-capture-${short()}-${kind}${$('csvStyle').value === 'canonical' ? '-canonical' : ''}.csv`)
const numericCols = (mode) => new Set(C.columns(schema, mode).map((c, i) => (C.schemaOf(schema).number.includes(c) ? i : -1)).filter((i) => i >= 0))
function xlsxBytes() {
  return StudioXLSX.write([
    { name: tr('ready'), rows: C.exportGrid(rows, { schema, mode: 'reviewed' }), numeric: numericCols('reviewed') },
    { name: tr('status_needs_review') + ' + ' + tr('ready'), rows: C.exportGrid(rows, { schema, mode: 'draft' }), numeric: numericCols('draft') }
  ])
}
$('export').onclick = () => { download(csvName('approved'), C.exportCSV(rows, { schema, mode: 'reviewed', style: $('csvStyle').value }), 'text/csv;charset=utf-8'); step(4) }
$('exportDraft').onclick = () => { if (!rows.length) return status('m_needRows'); download(csvName('draft'), C.exportCSV(rows, { schema, mode: 'draft', style: $('csvStyle').value }), 'text/csv;charset=utf-8'); step(4) }
$('exportXLSX').onclick = () => { download(`pop-capture-${short()}.xlsx`, new Blob([xlsxBytes()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })); step(4) }
$('exportEvidence').onclick = () => { if (!rows.length) return status('m_needRows'); download(`pop-capture-${short()}-evidence.jsonl`, C.evidenceLines(rows, { schema, mode: 'draft' }), 'application/x-ndjson'); step(4) }
$('exportZip').onclick = async () => {
  if (!rows.length) return status('m_needRows')
  const enc = new TextEncoder(), style = $('csvStyle').value, files = []
  const add = (name, text) => files.push({ name, data: typeof text === 'string' ? enc.encode(text) : text })
  add(`${short()}-approved.csv`, C.exportCSV(rows, { schema, mode: 'reviewed', style }))
  add(`${short()}-draft.csv`, C.exportCSV(rows, { schema, mode: 'draft', style }))
  add(`${short()}-evidence.jsonl`, C.evidenceLines(rows, { schema, mode: 'draft' }))
  add(`${short()}.xlsx`, xlsxBytes())
  const hashes = {}; for (const f of files) hashes[f.name] = await sha256(f.data)
  add('manifest.json', JSON.stringify({ app: 'POP Capture 0.2', schema, csv_style: style, created: new Date().toISOString(), reviewer: $('reviewer').value.trim() || null, rows_total: rows.length, rows_approved: rows.filter((r) => r.reviewed && !C.errors(r, schema).length).length, excluded_from_approved: C.excluded(rows, schema), sources: [...new Set(rows.map((r) => r.sha256 && `${r.source} sha256:${r.sha256}`).filter(Boolean))], files: hashes }, null, 2))
  download(`pop-capture-${short()}-${new Date().toISOString().slice(0, 10)}.zip`, new Blob([StudioXLSX.zip(files)], { type: 'application/zip' })); step(4)
}
$('copyTSV').onclick = async () => {
  const grid = C.exportGrid(rows, { schema, mode: 'reviewed' }), text = C.gridToTSV(grid)
  try { await navigator.clipboard.writeText(text) } catch { const t = el('textarea'); t.value = text; document.body.append(t); t.select(); document.execCommand('copy'); t.remove() }
  status('m_copied', { n: grid.length - 1 })
}

// ------------------------------------------------------------------ session: file and this browser
function cleanRows(list, sid) {
  const fs = C.schemaOf(sid).fields
  return list.map((r, i) => {
    if (!r || typeof r !== 'object') throw Error('Invalid row')
    const o = { id: String(r.id || i), source: String(r.source || ''), source_row: Number(r.source_row) || 0, raw: String(r.raw || ''), reviewed: r.reviewed === true, schema: sid, doc_id: String(r.doc_id || ''), row_id: String(r.row_id || 'r' + (Number(r.source_row) || i + 1)), sha256: /^[0-9a-f]{64}$/.test(r.sha256 || '') ? r.sha256 : '', page: Number(r.page) || 0, run_id: String(r.run_id || ''), reviewed_by: String(r.reviewed_by || ''), reviewed_at: String(r.reviewed_at || ''), evidence: {}, orig: {}, uncertain: [], transforms: {} }
    for (const f of fs) {
      o[f] = String(r[f] ?? '')
      if (r.orig && typeof r.orig === 'object' && f in r.orig) o.orig[f] = String(r.orig[f])
      const ev = r.evidence && r.evidence[f]
      if (ev && Array.isArray(ev.box) && ev.box.length === 4 && ev.box.every((n) => typeof n === 'number' && n >= 0 && n <= 1)) o.evidence[f] = { page: Math.max(1, Math.floor(ev.page) || 1), box: ev.box.slice(), conf: typeof ev.conf === 'number' ? ev.conf : null, ...(typeof ev.pid === 'string' ? { pid: ev.pid } : {}) }
      if (r.transforms && Array.isArray(r.transforms[f])) o.transforms[f] = r.transforms[f].slice(0, 12).map(String)
    }
    o.uncertain = Array.isArray(r.uncertain) ? r.uncertain.filter((f) => fs.includes(f)) : []
    if (C.errors(o, sid).length) o.reviewed = false
    return o
  })
}
$('save').onclick = async () => {
  const withImages = $('withImages').checked, pageData = []
  for (const p of pages) {
    const meta = { id: p.id, name: p.name, sha256: p.sha256, width: p.w, height: p.h, quad: p.quad, filter: p.filter, rotate: p.rotate, ocr: p.ocr || null }
    if (withImages) { const b = await toBlob(processed(p), 'image/jpeg', 0.85); meta.image = await new Promise((res) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(b) }) }
    pageData.push(meta)
  }
  download('pop-capture-session.json', JSON.stringify({ version: 2, schema, rows, sourceName: $('sourceName').value, sourceText: $('raw').value, reviewer: $('reviewer').value, pages: pageData }, null, 2), 'application/json')
}
$('load').onclick = () => $('sessionFile').click()
$('sessionFile').onchange = async (e) => {
  try {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return
    if (f.size > 200 * 1024 * 1024) throw Error('Session too large')
    const j = JSON.parse(await f.text())
    if (![1, 2].includes(j.version) || !Array.isArray(j.rows) || j.rows.length > 10000) throw Error('Invalid session')
    const sid = j.version === 2 && C.SCHEMAS[j.schema] ? j.schema : C.DEFAULT
    const next = cleanRows(j.rows, sid)
    if (rows.length && !confirm(tr('m_replace'))) return
    const nextPages = []
    for (const m of Array.isArray(j.pages) ? j.pages.slice(0, 200) : []) {
      if (!m || typeof m.image !== 'string' || !/^data:image\/(jpeg|png|webp);base64,/.test(m.image)) continue
      const img = new Image(); img.src = m.image; await img.decode()
      const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight; c.getContext('2d').drawImage(img, 0, 0)
      nextPages.push({ id: String(m.id || 'p' + nextPages.length), name: String(m.name || ''), sha256: String(m.sha256 || ''), bitmap: c, canvas: c, url: m.image, w: c.width, h: c.height, quad: [[0, 0], [c.width, 0], [c.width, c.height], [0, c.height]], filter: 'photo', rotate: 0, ocr: m.ocr && typeof m.ocr === 'object' ? { text: String(m.ocr.text || '') } : null, fromSession: true })
    }
    schema = sid; rows = next; pages = nextPages; cur = pages.length ? 0 : -1
    $('sourceName').value = String(j.sourceName || ''); $('raw').value = String(j.sourceText || ''); if (j.reviewer) $('reviewer').value = String(j.reviewer)
    parsed = null; pending = null; $('mappingSection').hidden = true
    $('pageTools').hidden = !pages.length; $('ocr').disabled = $('ocrAll').disabled = !pages.length
    refreshLabels(); showPage(); step(3); status('m_loaded')
  } catch (err) { status(err.message) }
}
function autosave() {
  if (!$('autosave').checked) return
  clearTimeout(saveTimer)
  saveTimer = setTimeout(() => { try { localStorage.setItem(AUTOSAVE, JSON.stringify({ version: 2, schema, rows, sourceName: $('sourceName').value, sourceText: $('raw').value.slice(0, 500000) })) } catch {} }, 400)
}
$('autosave').onchange = (e) => { try { e.target.checked ? localStorage.removeItem(AUTOSAVE_OFF) : localStorage.setItem(AUTOSAVE_OFF, '1') } catch {} autosave() }
$('forget').onclick = () => { try { localStorage.removeItem(AUTOSAVE) } catch {} status('m_forgot') }
function restore() {
  try {
    if (localStorage.getItem(AUTOSAVE_OFF)) { $('autosave').checked = false; return }
    const j = JSON.parse(localStorage.getItem(AUTOSAVE) || 'null')
    if (!j || !Array.isArray(j.rows) || !j.rows.length) return
    schema = C.SCHEMAS[j.schema] ? j.schema : C.DEFAULT; rows = cleanRows(j.rows, schema)
    $('sourceName').value = String(j.sourceName || ''); $('raw').value = String(j.sourceText || '')
    step(3); status('m_restored', { n: rows.length })
  } catch {}
}

// ------------------------------------------------------------------ start
try { lang = localStorage.getItem('pop-capture-lang') || (/^th/.test(navigator.language) ? 'th' : /^my/.test(navigator.language) ? 'my' : 'en'); $('reviewer').value = localStorage.getItem('pop-capture-reviewer') || '' } catch {}
$('lang').value = lang
restore(); refreshLabels(); checkServer()
