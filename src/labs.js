/* labs.js: language, the bench, the drawers, reactions and the lab key. */
(function () {
  var D = document, H = D.documentElement, API = 'https://mot-dang-claims.nanobotco.workers.dev/feedback'
  function $(s, r) { return (r || D).querySelector(s) }
  function $$(s, r) { return [].slice.call((r || D).querySelectorAll(s)) }
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v) } catch (e) {} return null }
  var q = new URLSearchParams(location.search)
  if (/^[\w.-]{1,40}$/.test(q.get('via') || '')) ls('lab-via', q.get('via'))

  // language
  function setLang(l) { H.dataset.l = l; H.lang = l; $$('.langs button').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.set === l) }); $$('[data-ph-en]').forEach(function (t) { t.placeholder = t.getAttribute('data-ph-' + l) }); $$('[data-al-en]').forEach(function (t) { t.setAttribute('aria-label', t.getAttribute('data-al-' + l)) }) }
  setLang(H.dataset.l || 'en')
  $$('.langs button').forEach(function (b) { b.onclick = function () { ls('lab-lang', b.dataset.set); setLang(b.dataset.set) } })

  // reactions
  function who() { var w = ls('md-fb-who') || ''; if (!/^[A-Za-z0-9_-]{8,64}$/.test(w)) { w = ''; var a = new Uint8Array(16); crypto.getRandomValues(a); a.forEach(function (n) { w += ('0' + n.toString(16)).slice(-2) }); ls('md-fb-who', w) } return w }
  var ANT = ls('lab-ant'); if (/^#[0-9a-f]{6}$/.test(ANT || '')) H.style.setProperty('--ant', ANT)
  function no() { var s = 0, w = who(); for (var i = 0; i < w.length; i++) s = (s * 31 + w.charCodeAt(i)) % 9000; return 1000 + s }
  function page() { var p = location.pathname + '?lang=' + H.dataset.l, v = ls('lab-via'); return v ? p + '&via=' + v : p }
  function send(item, o) { o.item = item; o.page = page(); o.lang = H.dataset.l === 'th' ? 'th' : 'en'; o.who = who(); return fetch(API, { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json' }, body: JSON.stringify(o) }).then(function (r) { return r.json() }).then(function (j) { if (!j.ok) throw j; return j }) }
  function phone() { var m = (navigator.userAgent.match(/Android [\d.]+(; [^;)]+)?|iPhone OS [\d_]+/) || navigator.userAgent.match(/Mac OS X [\d_]+|Windows NT [\d.]+|Linux/)), c = navigator.userAgent.match(/(Chrome|Firefox|Version)\/[\d]+/); return [m && m[0].replace('; ', ' '), c && c[0].replace('/', ' '), innerWidth + '×' + innerHeight].filter(Boolean).join(', ') }
  if (q.get('via') && ls('lab-via') === q.get('via') && ls('lab-in') !== q.get('via')) { ls('lab-in', q.get('via')); send('lab:in', { x: 1 }).catch(function () {}) }
  function tried(id, v) { if (v !== undefined) ls('lab-t:' + id, v); return ls('lab-t:' + id) }
  var R = $('[data-react]')
  if (R) {
    var id = R.dataset.react, f = $('.note', R), w = $('.with', R), ok = $('.ok', R), cur = ls('lab-r:' + id) || ''
    var paint = function () { $$('.rs button', R).forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.r === cur) }) }
    paint()
    $$('.rs button', R).forEach(function (b) {
      b.onclick = function () {
        var old = cur, now = b.dataset.r === cur ? '' : b.dataset.r
        cur = now; ls('lab-r:' + id, cur); paint(); ok.hidden = true
        if (old) send('lab:' + id + ':' + old, { x: 0 }).catch(function () {})
        if (now) send('lab:' + id + ':' + now, { x: 1 }).catch(function () {})
        if (now && $('[data-ver]')) tried(id, $('[data-ver]').dataset.ver)
        f.hidden = w.hidden = !now
        if (now) $('i', w).textContent = phone()
      }
    })
    f.onsubmit = function (e) {
      e.preventDefault(); var t = $('textarea', f), v = t.value.trim(); if (!v) { f.hidden = w.hidden = true; return }
      var b = $('button', f); b.disabled = true
      send('lab:' + id, { note: ((cur ? '[' + cur + '] ' : '') + v).slice(0, 1850) + '\n(' + phone() + ')' }).then(function () { t.value = ''; f.hidden = w.hidden = true; ok.hidden = false; setTimeout(function () { ok.hidden = true }, 4000) }, function () { f.classList.add('no') }).then(function () { b.disabled = false })
    }
  }

  // share
  $$('[data-share]').forEach(function (b) { b.onclick = function () { var u = location.href.split('?')[0].split('#')[0] + (have() ? '?via=ant-' + no() : ''); if (navigator.share) navigator.share({ title: D.title, url: u }).catch(function () {}); else if (navigator.clipboard) navigator.clipboard.writeText(u).then(function () { b.classList.add('did'); b.style.background = '#8fd6a8'; setTimeout(function () { b.style.background = '' }, 1200) }) } })

  // the ant goes back to the index already in memory, shelf and scroll as they were
  var home = $('.ib.home')
  if (home) home.onclick = function (e) { if (history.length > 1 && document.referrer.split(/[?#]/)[0] === location.origin + '/labs/') { e.preventDefault(); history.back() } }

  // invention frame
  var fr = $('.stage iframe')
  if (fr && location.hash !== '#app' && /^#[\w.~-]{3,80}$/.test(location.hash)) fr.src = fr.getAttribute('src') + location.hash
  if (fr) { var show = function () { fr.classList.add('in') }; fr.addEventListener('load', show); setTimeout(show, 6000) }
  $$('[data-open]').forEach(function (b) { b.onclick = function () { $('#' + b.dataset.open).showModal() } })
  $$('dialog').forEach(function (d) { d.onclick = function (e) { if (e.target === d || e.target.closest('.x')) d.close() } })

  // the key
  function have() { return ls('lab-key') === '1' }
  function keyed() { $$('[data-key]').forEach(function (e) { e.toggleAttribute('data-have', have()); if (e.matches('li')) e.classList.toggle('done', have()) }); $$('[data-haskey]').forEach(function (e) { e.hidden = !have() }); $$('[data-nokey]').forEach(function (e) { e.hidden = have() }); var n = $('#badgeno'); if (n) n.textContent = '№ ' + no(); if (have()) toybox() }
  $$('[data-takekey]').forEach(function (a) { a.addEventListener('click', function () { if (!have()) send('lab:key:take', { x: 1 }).catch(function () {}); ls('lab-key', '1'); setTimeout(keyed, 400) }) })

  // key holders: paint, pass, back room
  var paints = $$('[data-ant]')
  function painted() { paints.forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.ant === (ls('lab-ant') || '#c13a2e')) }) }
  paints.forEach(function (b) { b.onclick = function () { ls('lab-ant', b.dataset.ant); H.style.setProperty('--ant', b.dataset.ant); painted() } }); painted()
  var pass = $('[data-pass]')
  if (pass) pass.onclick = function () {
    var v = $('.badge'), c = D.createElement('canvas'), g = c.getContext('2d'), im = new Image(), k = v.cloneNode(true); c.width = 1260; c.height = 630
    $$('text', k).forEach(function (t) { t.remove() }); k.setAttribute('width', 1260); k.setAttribute('height', 630); k.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
    var x = new XMLSerializer().serializeToString(k).replace(/var\(--ant,\s*#c13a2e\)/g, ls('lab-ant') || '#c13a2e')
    im.onload = function () {
      g.drawImage(im, 0, 0); var f = 'Chonburi,"Noto Sans Myanmar",Padauk,serif'; g.fillStyle = '#fff'; g.font = '72px ' + f; g.fillText('Mot Dang Labs', 78, 150)
      g.fillStyle = '#2a1e16'; g.font = '75px ' + f; g.fillText({ en: 'Lab ant', th: 'มดแล็บ', my: 'ပုရွက်ဆိတ်' }[H.dataset.l], 642, 336); g.font = '114px ' + f; g.fillText('№ ' + no(), 642, 474)
      c.toBlob(function (b) { var n = 'lab-ant-' + no() + '.png', fl = window.File && new File([b], n, { type: 'image/png' }); if (fl && navigator.canShare && navigator.canShare({ files: [fl] }) && /Android|iPhone/.test(navigator.userAgent)) return navigator.share({ files: [fl] }).catch(function () {}); var a = D.createElement('a'); a.href = URL.createObjectURL(b); a.download = n; D.body.appendChild(a); a.click(); a.remove() })
    }
    im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(x)
  }
  var box = $('.toybox'), boxed = 0
  function toybox() {
    if (!box || boxed) return; boxed = 1
    var fs = $$('figure', box), at = 0, s = D.createElement('script'); s.src = box.dataset.src
    function go(d) { fs[at].hidden = true; $('canvas', fs[at])._on = false; at = (at + d + fs.length) % fs.length; fs[at].hidden = false; var c = $('canvas', fs[at]); c._on = true; if (!c._made) { c._made = 1; LabToys([c]) } }
    s.onload = function () { $$('[data-step]', box).forEach(function (b) { b.onclick = function () { go(+b.dataset.step) } }); go(0) }; D.body.appendChild(s)
  }
  keyed()

  // the key page: an app already tried at this version moves down, a newer one comes back up
  var done = $('#done')
  if (done) {
    $$('#now .app').forEach(function (a) { var t = tried(a.dataset.app); if (t === a.dataset.v) $('.apps', done).appendChild(a); else if (t) a.classList.add('again') })
    done.hidden = !$('.app', done); var nw = $('#now'); if (nw) nw.hidden = !$('.app', nw)
  }
  if (location.hash === '#app' && $('#apk')) $('#apk').showModal()

  // buying: Hongdam's shop takes the order, and is told which link brought the buyer
  function src() { var v = ls('lab-via'); return 'labs' + (v ? '.' + v : '') }
  $$('[data-buy]').forEach(function (a) {
    a.addEventListener('click', function () {
      send('lab:' + a.dataset.buy + ':buy', { x: 1 }).catch(function () {})
      try { var u = new URL(a.href); if (u.host === 'hongdam.net') { if (H.dataset.l !== 'en' && !/^\/(th|my)\//.test(u.pathname)) u.pathname = '/' + H.dataset.l + u.pathname; u.searchParams.set('utm_source', src()); a.href = u.href } } catch (e) {}
    })
  })
  var dlg = $('#ask')
  if (dlg) {
    var form = $('form', dlg), yes = $('.yes', dlg), cur2 = {}, key = ''
    $$('[data-ask]').forEach(function (b) {
      b.onclick = function () {
        cur2 = { id: b.dataset.id, name: b.dataset.name, kind: b.dataset.ask, what: b.dataset.what }; key = ''
        var t = $('[lang=' + H.dataset.l + ']', b); $('.aw', dlg).textContent = t ? t.textContent : b.textContent
        var c = b.closest('article,dialog,.slab,body'), nm = c && $('h2 [lang=' + H.dataset.l + '],h1 [lang=' + H.dataset.l + ']', c); $('.an', dlg).textContent = cur2.id === 'labs' ? '' : (nm ? nm.textContent : cur2.name)
        form.hidden = false; yes.hidden = true; $('.no', form).hidden = true; $$('dialog[open]').forEach(function (d) { d.close() }); dlg.showModal()
      }
    })
    form.onsubmit = function (e) {
      e.preventDefault(); var b = $('button', form), c = form.c.value.trim(), how = /@.+\./.test(c) ? 'email' : /^[+\d][\d\s()-]{6,}$/.test(c) ? 'phone' : 'line'
      if (!key) { key = who().toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12) + Date.now().toString(36).slice(-8) }
      var o = { service: 'Labs: ' + cur2.name + ' · ' + { buy: 'Buy', licence: 'Licence, own brand', commission: 'Commission', resell: 'Reseller' }[cur2.kind], message: (cur2.what ? cur2.what + '\n' : '') + form.m.value.trim(), reply: how, page: location.pathname, lang: H.dataset.l, via: src(), k: key }; o[how] = c
      b.disabled = true; $('.no', form).hidden = true
      fetch('https://hongdam.net/api/contact', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(o) }).then(function (r) { return r.json() }).then(function (j) {
        if (!j.ok) throw j; $('.to', yes).textContent = c; $('.rf', yes).textContent = j.ref || ''; form.hidden = true; yes.hidden = false; form.m.value = ''; key = ''
        send('lab:' + cur2.id + ':ask', { x: 1 }).catch(function () {})
      }).catch(function () { $('.no', form).hidden = false }).then(function () { b.disabled = false })
    }
  }
  $$('[data-copy]').forEach(function (b) { b.onclick = function () { navigator.clipboard && navigator.clipboard.writeText($('span', b.parentNode).textContent).then(function () { b.style.background = '#8fd6a8'; setTimeout(function () { b.style.background = '' }, 1200) }) } })

  // index: drawers
  var cards = $$('.card')
  $$('.chips button').forEach(function (b) {
    b.onclick = function () {
      var g = b.dataset.g; $$('.chips button').forEach(function (c) { c.setAttribute('aria-pressed', c === b) })
      cards.forEach(function (c) { c.hidden = !(g === 'all' || (' ' + c.dataset.g + ' ').indexOf(' ' + g + ' ') >= 0) })
      try { history.replaceState(null, '', g === 'all' ? location.pathname : '#' + g) } catch (e) {}
      var y = $('.chips').offsetTop; if (scrollY > y) scrollTo(0, y); b.scrollIntoView({ block: 'nearest', inline: 'center' })
    }
  })
  var h = location.hash.slice(1), hb = h && $('.chips button[data-g="' + h.replace(/\W/g, '') + '"]'); if (hb) hb.click()

  // index: the bench
  var bench = $('.bench')
  if (bench) {
    var AN = { en: ['Ow.', 'Busy.', 'Boop.', 'Goggles on!', 'It works!', 'Oops.'], th: ['โอ๊ย', 'ยุ่งอยู่', 'จึ๊ก', 'ใส่แว่นก่อน!', 'ได้ผล!', 'อุ๊ย'], my: ['အား', 'အလုပ်များတယ်', 'ပလုပ်', 'မျက်မှန်တပ်!', 'အလုပ်ဖြစ်ပြီ!', 'အမလေး'] }, ai = 0
    $$('.ant', bench).forEach(function (a) { a.addEventListener('click', function () { $('.say text', a).textContent = AN[H.dataset.l][ai++ % 6]; a.classList.remove('j'); void a.getBoundingClientRect(); a.classList.add('j'); clearTimeout(a._t); a._t = setTimeout(function () { a.classList.remove('j') }, 1300) }) })
    $$('.fl', bench).forEach(function (a) { a.addEventListener('click', function () { a.classList.remove('on'); void a.getBoundingClientRect(); a.classList.add('on') }) })
    var turn = 0, busy = 0, knob = $('.knob', bench), cap = $('.cap', bench), prize = $('.prize', bench), bag = []
    var pull = function () {
      if (busy) return; busy = 1; turn += 180; knob.style.transform = 'rotate(' + turn + 'deg)'; cap.classList.remove('out')
      if (!bag.length) bag = cards.filter(function (c) { return !c.classList.contains('soon') }).sort(function () { return Math.random() - .5 })
      var c = bag.pop(), a = $('a.tx', c), im = $('a img', prize); im.src = '/labs/p/' + c.dataset.id + '.webp'
      setTimeout(function () { cap.classList.add('out') }, 350)
      setTimeout(function () { $('a', prize).href = a.getAttribute('href'); $('.pn', prize).innerHTML = $('b', a).innerHTML; prize.hidden = false; busy = 0 }, 1050)
    }
    $$('[data-pull]', bench).forEach(function (b) { b.addEventListener('click', pull); b.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pull() } }) })
    $('.prize .x').onclick = function () { prize.hidden = true; cap.classList.remove('out') }
  }

  // index: working thumbnails, fetched when the first one comes near
  var ts = $$('canvas[data-toy]')
  if (ts.length && 'IntersectionObserver' in window) {
    var got = 0, io = new IntersectionObserver(function (es) { es.forEach(function (e) { e.target._on = e.isIntersecting; if (e.isIntersecting && !got) { got = 1; var s = D.createElement('script'); s.src = ts[0].dataset.src; s.onload = function () { LabToys(ts) }; D.body.appendChild(s) } }) }, { rootMargin: '60px' })
    ts.forEach(function (t) { io.observe(t) })
  }
})()
