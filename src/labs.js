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
  function page() { var p = location.pathname + '?lang=' + H.dataset.l, v = ls('lab-via'); return v ? p + '&via=' + v : p }
  function send(item, o) { o.item = item; o.page = page(); o.lang = H.dataset.l === 'th' ? 'th' : 'en'; o.who = who(); return fetch(API, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(o) }).then(function (r) { return r.json() }).then(function (j) { if (!j.ok) throw j; return j }) }
  function phone() { var m = (navigator.userAgent.match(/Android [\d.]+(; [^;)]+)?|iPhone OS [\d_]+/) || navigator.userAgent.match(/Mac OS X [\d_]+|Windows NT [\d.]+|Linux/)), c = navigator.userAgent.match(/(Chrome|Firefox|Version)\/[\d]+/); return [m && m[0].replace('; ', ' '), c && c[0].replace('/', ' '), innerWidth + '×' + innerHeight].filter(Boolean).join(', ') }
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
  $$('[data-share]').forEach(function (b) { b.onclick = function () { var u = location.href.split('?')[0].split('#')[0]; if (navigator.share) navigator.share({ title: D.title, url: u }).catch(function () {}); else if (navigator.clipboard) navigator.clipboard.writeText(u).then(function () { b.classList.add('did'); b.style.background = '#8fd6a8'; setTimeout(function () { b.style.background = '' }, 1200) }) } })

  // the ant goes back to the index already in memory, shelf and scroll as they were
  var home = $('.ib.home')
  if (home) home.onclick = function (e) { if (history.length > 1 && document.referrer.split(/[?#]/)[0] === location.origin + '/labs/') { e.preventDefault(); history.back() } }

  // invention frame
  var fr = $('.stage iframe')
  if (fr) { var show = function () { fr.classList.add('in') }; fr.addEventListener('load', show); setTimeout(show, 6000) }
  $$('[data-open]').forEach(function (b) { b.onclick = function () { $('#' + b.dataset.open).showModal() } })
  $$('dialog').forEach(function (d) { d.onclick = function (e) { if (e.target === d || e.target.closest('.x')) d.close() } })

  // the key
  function have() { return ls('lab-key') === '1' }
  function keyed() { $$('[data-key]').forEach(function (e) { e.toggleAttribute('data-have', have()); if (e.matches('li')) e.classList.toggle('done', have()) }); var n = $('#badgeno'); if (n) { var s = 0, w = who(); for (var i = 0; i < w.length; i++) s = (s * 31 + w.charCodeAt(i)) % 9000; n.textContent = '№ ' + (1000 + s) } }
  $$('[data-takekey]').forEach(function (a) { a.addEventListener('click', function () { ls('lab-key', '1'); setTimeout(keyed, 400) }) })
  keyed()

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
