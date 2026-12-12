/* toys.js: the thumbnails that work. Each toy is T.<name>(g, W, H) and gives back
   {f(t, dt)} to draw, and any of d(x,y) press, m(x,y) drag, u(x,y) let go.
   W is 240 and H is 180 for every toy; the harness scales. */
(function () {
  var T = {}, PI = Math.PI, R = Math.random, cos = Math.cos, sin = Math.sin, hyp = Math.hypot
  function disc(g, x, y, r, c) { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill() }
  function bg(g, c) { g.fillStyle = c; g.fillRect(0, 0, 240, 180) }
  function txt(g, s, x, y, z, c, al) { g.font = '600 ' + z + 'px Prompt,sans-serif'; g.fillStyle = c; g.textAlign = al || 'center'; g.fillText(s, x, y) }

  T.magnets = function (g) {
    var M = [{ x: 78, y: 92, a: 0 }, { x: 176, y: 70, a: 2.6 }], h = -1, ox, oy
    function bar(m) {
      g.save(); g.translate(m.x, m.y); g.rotate(m.a); g.lineWidth = 3; g.strokeStyle = '#1b1430'
      g.fillStyle = '#e8403a'; g.fillRect(0, -11, 30, 22); g.fillStyle = '#dfe6ee'; g.fillRect(-30, -11, 30, 22); g.strokeRect(-30, -11, 60, 22)
      txt(g, 'N', 15, 6, 15, '#fff'); txt(g, 'S', -15, 6, 15, '#1b1430'); g.restore()
    }
    return {
      f: function () {
        bg(g, '#1b1430'); var P = []
        M.forEach(function (m) { P.push([m.x + 24 * cos(m.a), m.y + 24 * sin(m.a), 1], [m.x - 24 * cos(m.a), m.y - 24 * sin(m.a), -1]) })
        if (h < 0) { // free magnets turn to face each other
          var a = M[0], b = M[1], dx = b.x - a.x, dy = b.y - a.y, th = Math.atan2(dy, dx)
          ;[[a, th], [b, th]].forEach(function (q) { q[0].a += sin(q[1] - q[0].a) * .05 })
          var r = hyp(dx, dy); if (r > 62 && cos(a.a - b.a) > .9) { var s = Math.min(6, 9000 / (r * r)); a.x += dx / r * s / 2; a.y += dy / r * s / 2; b.x -= dx / r * s / 2; b.y -= dy / r * s / 2 }
        }
        g.lineWidth = 2; g.lineCap = 'round'
        for (var y = 8; y < 180; y += 14) for (var x = 8; x < 240; x += 14) {
          var fx = 0, fy = 0; P.forEach(function (p) { var dx = x - p[0], dy = y - p[1], r2 = dx * dx + dy * dy + 60, k = p[2] / (r2 * Math.sqrt(r2)); fx += dx * k; fy += dy * k })
          var m = hyp(fx, fy) || 1e-9, l = 5, s = Math.min(1, .25 + m * 1800); g.strokeStyle = 'rgba(' + (120 + 135 * s | 0) + ',' + (130 + 80 * s | 0) + ',' + (200 - 90 * s | 0) + ',' + s + ')'
          g.beginPath(); g.moveTo(x - fx / m * l, y - fy / m * l); g.lineTo(x + fx / m * l, y + fy / m * l); g.stroke()
        }
        M.forEach(bar)
      },
      d: function (x, y) { h = hyp(x - M[0].x, y - M[0].y) < hyp(x - M[1].x, y - M[1].y) ? 0 : 1; var m = M[h]; if (hyp(x - m.x, y - m.y) > 44) { h = -1; M[0].a += 2.4; M[1].a -= 1.5; return } ox = m.x - x; oy = m.y - y; m.a += .9 },
      m: function (x, y) { if (h < 0) return; M[h].x = Math.max(20, Math.min(220, x + ox)); M[h].y = Math.max(18, Math.min(162, y + oy)) },
      u: function () { h = -1 }
    }
  }

  T.samching = function (g) {
    var B, aim, hit = [], n = 0
    function rack() { B = [{ x: 60, y: 120, c: '#fff' }, { x: 170, y: 56, c: '#f3c34b' }, { x: 176, y: 122, c: '#d8352a' }]; B.forEach(function (b) { b.u = b.v = 0 }) }
    rack()
    return {
      f: function () {
        bg(g, '#6b3a1f'); g.fillStyle = '#17794f'; g.fillRect(12, 12, 216, 156)
        for (var s = 0; s < 4; s++) {
          B.forEach(function (b) { b.x += b.u / 4; b.y += b.v / 4; if (b.x < 21 || b.x > 219) { b.u *= -.92; b.x = b.x < 21 ? 21 : 219 } if (b.y < 21 || b.y > 159) { b.v *= -.92; b.y = b.y < 21 ? 21 : 159 } })
          for (var i = 0; i < 3; i++) for (var j = i + 1; j < 3; j++) { var a = B[i], c = B[j], dx = c.x - a.x, dy = c.y - a.y, r = hyp(dx, dy); if (r < 18 && r) { dx /= r; dy /= r; var p = (a.u - c.u) * dx + (a.v - c.v) * dy; if (p > 0) { a.u -= p * dx; a.v -= p * dy; c.u += p * dx; c.v += p * dy; if (!i && hit.indexOf(j) < 0) { hit.push(j); if (hit.length === 2) n++ } } var o = (18 - r) / 2; a.x -= dx * o; a.y -= dy * o; c.x += dx * o; c.y += dy * o } }
        }
        B.forEach(function (b) { b.u *= .985; b.v *= .985; if (hyp(b.u, b.v) < .05) b.u = b.v = 0; disc(g, b.x + 2, b.y + 3, 9, 'rgba(0,0,0,.3)'); disc(g, b.x, b.y, 9, b.c); disc(g, b.x - 3, b.y - 3, 2.4, 'rgba(255,255,255,.75)') })
        if (aim) { var w = B[0], ax = aim[0] - aim[2], ay = aim[1] - aim[3], l = hyp(ax, ay); if (l > 4) { g.lineCap = 'round'; g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 2; g.setLineDash([4, 6]); g.beginPath(); g.moveTo(w.x, w.y); g.lineTo(w.x + ax / l * 90, w.y + ay / l * 90); g.stroke(); g.setLineDash([]); g.strokeStyle = '#e0b06a'; g.lineWidth = 5; var k = 14 + l * .4; g.beginPath(); g.moveTo(w.x - ax / l * k, w.y - ay / l * k); g.lineTo(w.x - ax / l * (k + 90), w.y - ay / l * (k + 90)); g.stroke() } }
        if (n) txt(g, n, 218, 34, 16, '#fff', 'right')
      },
      d: function (x, y) { aim = [x, y, x, y] }, m: function (x, y) { aim[2] = x; aim[3] = y },
      u: function () { var x = aim[0] - aim[2], y = aim[1] - aim[3], l = hyp(x, y); if (l < 6) { x = B[1].x - B[0].x; y = B[1].y - B[0].y; l = hyp(x, y); var k = 8 / l; x *= k; y *= k } else { var z = Math.min(11, l * .13) / l; x *= z; y *= z } B[0].u = x; B[0].v = y; hit = []; aim = 0 }
    }
  }

  T.fractals = function (g) {
    var x, y, n, b, c
    function go() { x = y = n = 0; b = (R() - .5) * .16; c = ['#7be08a', '#ffd166', '#8ad7ff', '#ff9ec4'][R() * 4 | 0]; bg(g, '#10201a') }
    go(); c = '#7be08a'; b = .04
    return {
      f: function () { if (n > 26000) { if (n++ > 26200) go(); return } g.fillStyle = c; g.globalAlpha = .8
        for (var i = 0; i < 420; i++) { var r = R(), p = x; if (r < .01) { x = 0; y *= .16 } else if (r < .86) { x = .85 * p + b * y; y = -b * p + .85 * y + 1.6 } else if (r < .93) { x = .2 * p - .26 * y; y = .23 * p + .22 * y + 1.6 } else { x = -.15 * p + .28 * y; y = .26 * p + .24 * y + .44 } g.fillRect(112 + x * 19, 174 - y * 16.6, 1, 1) }
        n += 420; g.globalAlpha = 1 }, d: go
    }
  }

  T.blinky1200 = function (g) {
    var S = ['abcdef', 'bc', 'abged', 'abgcd', 'fgbc', 'afgcd', 'afgedc', 'abc', 'abcdefg', 'abcdfg'], Q = { a: [3, 0, 17, 0], b: [20, 3, 20, 17], c: [20, 23, 20, 37], d: [3, 40, 17, 40], e: [0, 23, 0, 37], f: [0, 3, 0, 17], g: [3, 20, 17, 20] }, hh = 12, mm = 0, set = -9, b = -1, bt = 0
    function dig(n, x, on) { g.lineWidth = 5; g.lineCap = 'round'; for (var k in Q) { var l = on && S[n].indexOf(k) >= 0; g.strokeStyle = l ? '#5dffb0' : '#12281d'; g.beginPath(); g.moveTo(x + Q[k][0], 46 + Q[k][1]); g.lineTo(x + Q[k][2], 46 + Q[k][3]); g.stroke() } }
    return {
      f: function (t) {
        bg(g, '#e8746a'); g.fillStyle = '#8c5a30'; g.fillRect(12, 18, 216, 144); g.fillStyle = '#2e2b29'; g.fillRect(22, 18, 196, 144); g.fillStyle = '#0a1410'; g.fillRect(46, 32, 148, 68)
        if (set > 0 && t - set > 7) { hh = 12; mm = 0; set = -9 } // the power went out
        var fl = set < 0 ? t % 1 < .55 : true, dark = set > 0 && t - set > 6.4
        if (dark) fl = false
        dig(hh / 10 | 0, 58, fl && hh > 9); dig(hh % 10, 88, fl); dig(mm / 10 | 0, 132, fl); dig(mm % 10, 162, fl)
        disc(g, 120, 58, 3, fl ? '#5dffb0' : '#12281d'); disc(g, 120, 76, 3, fl ? '#5dffb0' : '#12281d')
        ;['H', 'M', 'SET'].forEach(function (s, i) { var p = b === i && t - bt < .15 ? 3 : 0; g.fillStyle = '#171514'; g.fillRect(38 + i * 58, 118, 48, 32); g.fillStyle = i === 2 ? '#c13a2e' : '#6a645d'; g.fillRect(38 + i * 58, 114 + p, 48, 30); txt(g, s, 62 + i * 58, 135 + p, 14, '#fff') })
        this.t = t
      },
      d: function (x) { b = x < 90 ? 0 : x < 148 ? 1 : 2; bt = this.t; if (b === 0) hh = hh % 12 + 1; else if (b === 1) mm = (mm + 7) % 60; else { set = this.t; return } set = -9 }
    }
  }

  T.lanterns = function (g) {
    var L = [], S = []; for (var i = 0; i < 40; i++) S.push([R() * 240, R() * 110, R()])
    function add(x, y) { L.push({ x: x, y: y, z: .6 + R() * .7, p: R() * 7 }); if (L.length > 26) L.shift() }
    for (i = 0; i < 7; i++) add(R() * 240, 40 + R() * 120)
    return {
      f: function (t, dt) {
        var s = g.createLinearGradient(0, 0, 0, 180); s.addColorStop(0, '#1c1445'); s.addColorStop(1, '#7a3560'); g.fillStyle = s; g.fillRect(0, 0, 240, 180)
        S.forEach(function (p) { g.globalAlpha = .4 + .6 * Math.abs(sin(t * p[2] + p[0])); g.fillStyle = '#fff'; g.fillRect(p[0], p[1], 1.4, 1.4) }); g.globalAlpha = 1
        g.fillStyle = '#160f2e'; g.beginPath(); g.moveTo(0, 180); [[0, 150], [50, 128], [95, 146], [140, 120], [190, 142], [240, 130], [240, 180]].forEach(function (p) { g.lineTo(p[0], p[1]) }); g.fill()
        if (R() < dt * .35) add(20 + R() * 200, 176)
        L = L.filter(function (l) { l.y -= dt * 13 * l.z; l.x += sin(t * .7 + l.p) * dt * 7; var r = 9 * l.z, q = g.createRadialGradient(l.x, l.y, 1, l.x, l.y, r * 3); q.addColorStop(0, 'rgba(255,190,90,.6)'); q.addColorStop(1, 'rgba(255,150,60,0)'); g.fillStyle = q; g.fillRect(l.x - r * 3, l.y - r * 3, r * 6, r * 6); g.fillStyle = '#ffce7a'; g.beginPath(); g.moveTo(l.x - r * .6, l.y + r); g.lineTo(l.x - r * .85, l.y - r * .5); g.quadraticCurveTo(l.x, l.y - r * 1.5, l.x + r * .85, l.y - r * .5); g.lineTo(l.x + r * .6, l.y + r); g.fill(); g.fillStyle = '#fff3c4'; g.fillRect(l.x - r * .3, l.y + r * .4, r * .6, r * .6); return l.y > -20 })
      }, d: function (x, y) { add(x, y); L[L.length - 1].z = 1.25 }
    }
  }

  T.chaos = function (g) {
    var a = 2.4, b = 2.9, p = 0, q = 0, tr = [], h, l = 40
    return {
      f: function () {
        bg(g, '#14121f')
        for (var i = 0; i < 6 && !h; i++) { var d = a - b, e = 3 - cos(2 * d), A = (-3 * .5 * sin(a) - .5 * sin(a - 2 * b) - 2 * sin(d) * (q * q + p * p * cos(d))) / e, C = 2 * sin(d) * (2 * p * p + 1 * cos(a) + q * q * cos(d)) / e; p += A * .05; q += C * .05; a += p * .05; b += q * .05 }
        var x = 120 + l * sin(a), y = 78 + l * cos(a), X = x + l * sin(b), Y = y + l * cos(b); if (!h) tr.push([X, Y]); if (tr.length > 220) tr.shift()
        g.lineWidth = 2; for (i = 1; i < tr.length; i++) { g.strokeStyle = 'hsla(' + (i * 1.4 + 10) + ',90%,65%,' + i / tr.length + ')'; g.beginPath(); g.moveTo(tr[i - 1][0], tr[i - 1][1]); g.lineTo(tr[i][0], tr[i][1]); g.stroke() }
        g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.moveTo(120, 78); g.lineTo(x, y); g.lineTo(X, Y); g.stroke(); disc(g, 120, 78, 4, '#fff'); disc(g, x, y, 8, '#f3c34b'); disc(g, X, Y, 10, '#e8403a')
      },
      d: function (x, y) { h = 1; tr = []; this.m(x, y) },
      m: function (x, y) { b = Math.atan2(x - 120, y - 78); a = b - .5; b += .25; p = q = 0 },
      u: function () { h = 0; p = (R() - .5) * .4; q = (R() - .5) * .4 }
    }
  }

  T.rain = function (g) {
    var D = [], i, wet = 0, sun = 0, C = [{ x: 60, c: '#e8403a' }, { x: 120, c: '#f3c34b' }, { x: 180, c: '#2f8a8a' }]
    for (i = 0; i < 70; i++) D.push([R() * 260, R() * 180, 5 + R() * 5])
    C.forEach(function (c) { c.in = 0 })
    return {
      f: function (t, dt) {
        var rain = t % 14 < 9; bg(g, rain ? '#8fb3c4' : '#a9dcf2'); if (!rain) disc(g, 200, 34, 17, '#ffd95e')
        g.fillStyle = rain ? '#5d7888' : '#fff'; [[50, 24, 20], [74, 18, 24], [100, 26, 18], [150, 22, 18], [172, 20, 14]].forEach(function (c) { disc(g, c[0] + sin(t * .3) * 8, c[1], c[2], g.fillStyle) })
        g.strokeStyle = '#4a372a'; g.lineWidth = 3; g.beginPath(); g.moveTo(14, 180); g.lineTo(14, 72); g.quadraticCurveTo(120, 92, 226, 72); g.lineTo(226, 180); g.stroke()
        C.forEach(function (c, i) {
          if (c.in && t > c.in) c.in = 0; var y = 84, w = sin(t * 2 + i) * 3; if (c.in) { g.fillStyle = '#fff'; disc(g, c.x - 10, y, 3, '#fff'); disc(g, c.x + 10, y, 3, '#fff'); return }
          g.fillStyle = c.c; g.strokeStyle = '#2a1e16'; g.lineWidth = 2.5; g.beginPath()
          if (i === 2) { g.moveTo(c.x - 16, y); g.lineTo(c.x + 16, y); g.lineTo(c.x + 18 + w, y + 54); g.lineTo(c.x + 4 + w, y + 54); g.lineTo(c.x, y + 20); g.lineTo(c.x - 4 + w, y + 54); g.lineTo(c.x - 18 + w, y + 54) }
          else { g.moveTo(c.x - 14, y); g.lineTo(c.x + 14, y); g.lineTo(c.x + 28, y + 16); g.lineTo(c.x + 18, y + 24); g.lineTo(c.x + 16 + w, y + 48); g.lineTo(c.x - 16 + w, y + 48); g.lineTo(c.x - 18, y + 24); g.lineTo(c.x - 28, y + 16) }
          g.closePath(); g.fill(); g.stroke(); if (rain) { var k = (t * 2 + i * .3) % 1; disc(g, c.x + w, y + 52 + k * 34, 2.4, '#dff3ff') }
        })
        if (rain) { g.strokeStyle = 'rgba(235,248,255,.8)'; g.lineWidth = 1.6; g.beginPath(); D.forEach(function (d) { d[1] += d[2] * 30 * dt; d[0] -= 22 * dt; if (d[1] > 180) { d[1] = 30; d[0] = R() * 260 } g.moveTo(d[0], d[1]); g.lineTo(d[0] - 1.5, d[1] + d[2]) }); g.stroke() }
        this.t = t
      }, d: function (x) { var c = C[Math.max(0, Math.min(2, Math.round((x - 60) / 60)))]; c.in = c.in ? 0 : this.t + 5 }
    }
  }

  T.thaitime = function (g) {
    var N = ['เที่ยงคืน', 'ตีหนึ่ง', 'ตีสอง', 'ตีสาม', 'ตีสี่', 'ตีห้า', 'หกโมงเช้า', 'เจ็ดโมงเช้า', 'แปดโมงเช้า', 'เก้าโมงเช้า', 'สิบโมงเช้า', 'สิบเอ็ดโมง', 'เที่ยงวัน', 'บ่ายโมง', 'บ่ายสองโมง', 'บ่ายสามโมง', 'สี่โมงเย็น', 'ห้าโมงเย็น', 'หกโมงเย็น', 'หนึ่งทุ่ม', 'สองทุ่ม', 'สามทุ่ม', 'สี่ทุ่ม', 'ห้าทุ่ม']
    var h = (new Date(Date.now() + 252e5)).getUTCHours(), v = h, hold = 0
    function at(x, y) { h = (Math.round(Math.atan2(x - 120, 76 - y) / PI * 12) + 24) % 24 }
    return {
      f: function (t) {
        if (!hold && t - (this.l || 0) > 1.6) { this.l = t; h = (h + 1) % 24 } var day = h > 5 && h < 18; bg(g, day ? '#57a8de' : '#26306b')
        disc(g, 120, 76, 66, '#fffaf0'); for (var i = 0; i < 24; i++) { var a = i / 12 * PI; disc(g, 120 + 56 * sin(a), 76 - 56 * cos(a), i === h ? 7 : i % 6 ? 2 : 3.6, i === h ? '#e8403a' : i > 5 && i < 18 ? '#e89a2c' : '#3c4a94') }
        var d = h - v; if (d > 12) d -= 24; if (d < -12) d += 24; v += d * .25; a = v / 12 * PI; g.strokeStyle = '#2a1e16'; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.moveTo(120, 76); g.lineTo(120 + 40 * sin(a), 76 - 40 * cos(a)); g.stroke(); disc(g, 120, 76, 6, '#2a1e16')
        txt(g, N[h], 120, 170, 22, '#fff'); this.t = t
      }, d: function (x, y) { hold = 1; at(x, y) }, m: at, u: function () { hold = 0; this.l = this.t + 2.5 }
    }
  }

  T.aquarium = function (g) {
    var F = [], P = [], i, C = ['#ff7a59', '#ffd166', '#8ee6c8', '#f49ac1', '#9fb8ff']; for (i = 0; i < 13; i++) F.push({ x: R() * 240, y: 20 + R() * 130, v: 14 + R() * 26, d: R() < .5 ? -1 : 1, s: 5 + R() * 8, c: C[i % 5], p: R() * 7, u: 0 })
    return {
      f: function (t, dt) {
        var s = g.createLinearGradient(0, 0, 0, 180); s.addColorStop(0, '#17718a'); s.addColorStop(1, '#07263f'); g.fillStyle = s; g.fillRect(0, 0, 240, 180); g.fillStyle = '#c9a56b'; g.fillRect(0, 168, 240, 12)
        g.strokeStyle = '#2d9a6a'; g.lineWidth = 4; g.lineCap = 'round';[24, 40, 204].forEach(function (x, i) { g.beginPath(); g.moveTo(x, 170); g.quadraticCurveTo(x + sin(t + i) * 12, 140, x + sin(t * 1.2 + i) * 8, 112); g.stroke() })
        P = P.filter(function (p) { p.y += 16 * dt; disc(g, p.x, p.y, 2.6, '#ffe9b0'); return p.y < 168 && !p.e })
        F.forEach(function (f) {
          var n, b = 1e9; P.forEach(function (p) { var r = hyp(p.x - f.x, p.y - f.y); if (r < b) { b = r; n = p } })
          if (n) { f.d = n.x > f.x ? 1 : -1; f.y += Math.sign(n.y - f.y) * 34 * dt; f.x += f.d * 46 * dt; if (b < f.s + 3) { n.e = 1; f.s = Math.min(17, f.s + .7) } } else { f.x += f.d * f.v * dt; f.y += sin(t * 2 + f.p) * 5 * dt }
          if (f.x > 252) f.d = -1; if (f.x < -12) f.d = 1
          g.save(); g.translate(f.x, f.y); g.scale(f.d, 1); g.fillStyle = f.c; g.beginPath(); g.ellipse(0, 0, f.s * 1.5, f.s * .85, 0, 0, 7); g.fill(); var w = sin(t * 9 + f.p) * f.s * .3; g.beginPath(); g.moveTo(-f.s * 1.2, 0); g.lineTo(-f.s * 2.2, -f.s * .8 + w); g.lineTo(-f.s * 2.2, f.s * .8 + w); g.fill(); disc(g, f.s * .8, -f.s * .2, f.s * .26, '#fff'); disc(g, f.s * .87, -f.s * .2, f.s * .13, '#111'); g.restore()
        })
      }, d: function (x, y) { for (var i = 0; i < 5; i++) P.push({ x: x + R() * 24 - 12, y: y + R() * 12 - 6 }) }
    }
  }

  T.threebody = function (g) {
    var B, n, C = ['#f3c34b', '#5dd3c4', '#ff7a6b']
    function go(x, y) { n = 0; B = [0, 1, 2].map(function (i) { var a = i * 2.094 + R() * .5, r = 34 + R() * 20; return { x: 120 + r * cos(a), y: 90 + r * sin(a), u: -sin(a) * (.62 + R() * .2), v: cos(a) * (.62 + R() * .2), t: [] } }); if (x) { B[0].x = x; B[0].y = y } }
    go()
    return {
      f: function () {
        bg(g, '#0d1020'); for (var s = 0; s < 3; s++) { B.forEach(function (a) { B.forEach(function (b) { if (a === b) return; var dx = b.x - a.x, dy = b.y - a.y, r2 = dx * dx + dy * dy + 60, k = 10 / (r2 * Math.sqrt(r2)) * 3.4; a.u += dx * k * 1; a.v += dy * k * 1 }) }); B.forEach(function (a) { a.x += a.u * .5; a.y += a.v * .5 }) }
        var cx = 0, cy = 0; B.forEach(function (a) { cx += a.x / 3; cy += a.y / 3 }); B.forEach(function (a) { a.t.push([a.x, a.y]); if (a.t.length > 140) a.t.shift() })
        B.forEach(function (a, i) { g.strokeStyle = C[i]; g.lineWidth = 2; for (var k = 4; k < a.t.length; k += 4) { g.globalAlpha = k / a.t.length * .8; g.beginPath(); g.moveTo(a.t[k - 4][0], a.t[k - 4][1]); g.lineTo(a.t[k][0], a.t[k][1]); g.stroke() } g.globalAlpha = 1; disc(g, a.x, a.y, 7, C[i]) })
        if (B.some(function (a) { return a.x < -40 || a.x > 280 || a.y < -40 || a.y > 220 }) && n++ > 40) go()
      }, d: go
    }
  }

  T.rhine = function (g) {
    var c = R() * 5 | 0, pick = -1, at = 0, ok = 0, n = 0
    function sym(k, x, y, s, col) { g.strokeStyle = col; g.lineWidth = s / 5; g.lineCap = g.lineJoin = 'round'; g.beginPath(); if (k === 0) g.arc(x, y, s, 0, 7); if (k === 1) { g.moveTo(x - s, y); g.lineTo(x + s, y); g.moveTo(x, y - s); g.lineTo(x, y + s) } if (k === 2) for (var j = -1; j < 2; j++) { g.moveTo(x - s, y + j * s * .6); g.bezierCurveTo(x - s * .3, y + j * s * .6 - s * .7, x + s * .3, y + j * s * .6 + s * .7, x + s, y + j * s * .6) } if (k === 3) g.rect(x - s * .85, y - s * .85, s * 1.7, s * 1.7); if (k === 4) for (j = 0; j < 11; j++) { var a = j * .4 * PI * 2 - PI / 2; g[j ? 'lineTo' : 'moveTo'](x + s * cos(a), y + s * sin(a)) } g.stroke() }
    return {
      f: function (t) {
        bg(g, '#f4ead2'); var fl = pick < 0 ? 0 : Math.min(1, (t - at) * 3), w = Math.abs(cos(fl * PI)) * 42 + .5, op = fl > .5
        if (pick >= 0 && t - at > 2) { pick = -1; c = R() * 5 | 0 }
        g.fillStyle = op ? '#fff' : '#1f3f96'; g.strokeStyle = '#2a1e16'; g.lineWidth = 3; g.fillRect(120 - w, 14, w * 2, 104); g.strokeRect(120 - w, 14, w * 2, 104); if (op) { if (w > 24) sym(c, 120, 66, 26, c === pick ? '#1d8f58' : '#c13a2e') } else if (w > 24) txt(g, '?', 120, 86, 54, '#fff')
        for (var i = 0; i < 5; i++) { g.fillStyle = i === pick ? '#f3c34b' : '#fff'; g.strokeStyle = '#2a1e16'; g.lineWidth = 2.5; g.fillRect(6 + i * 46.5, 130, 42, 42); g.strokeRect(6 + i * 46.5, 130, 42, 42); sym(i, 27 + i * 46.5, 151, 11, '#1f3f96') }
        if (n) txt(g, ok + '/' + n, 232, 32, 17, '#2a1e16', 'right'); this.t = t
      }, d: function (x, y) { if (pick >= 0 || y < 120) return; pick = Math.max(0, Math.min(4, (x - 6) / 46.5 | 0)); at = this.t; n++; if (pick === c) ok++ }
    }
  }

  T.qubit = function (g) {
    var st = -1, at = 0, z = [0, 0]
    return {
      f: function (t) {
        bg(g, '#0e2430'); var w = st < 0 ? Math.abs(cos(t * 5)) : 1; if (st >= 0 && t - at > 2.2) st = -1
        for (var i = 0; i < 4; i++) { g.strokeStyle = 'rgba(93,211,196,' + (.5 - i * .11) + ')'; g.lineWidth = 2; g.beginPath(); var r = 56 + ((t * 14 + i * 16) % 64); if (st < 0) { g.ellipse(120, 84, r, r * .8, 0, 0, 7); g.stroke() } }
        g.fillStyle = st === 1 ? '#f3c34b' : st === 0 ? '#5dd3c4' : '#e8dcc0'; g.strokeStyle = '#fff'; g.lineWidth = 4; g.beginPath(); g.ellipse(120, 84, 50 * w + 3, 50, 0, 0, 7); g.fill(); g.stroke(); if (st >= 0) txt(g, st, 120, 106, 60, '#0e2430'); else if (w > .5) txt(g, '?', 120, 102, 50, '#0e2430')
        txt(g, '0 · ' + z[0], 14, 168, 17, '#5dd3c4', 'left'); txt(g, '1 · ' + z[1], 226, 168, 17, '#f3c34b', 'right'); this.t = t
      }, d: function () { if (st >= 0) { st = -1; return } st = R() < .5 ? 0 : 1; z[st]++; at = this.t }
    }
  }

  T.loom = function (g) {
    var m = 7, y = 0, x = 0, C = [['#4a1c2a', '#e0a83a', '#d94f6b', '#3aa39a'], ['#16324a', '#f3e3b0', '#e8743b', '#7fc5d8'], ['#2a1a40', '#f3c34b', '#b565d8', '#58c48a']], k = 0
    function clr() { bg(g, '#24130f'); g.fillStyle = '#8a6a48'; for (var i = 0; i < 48; i++) g.fillRect(i * 5 + 2, 0, 1.4, 180) }
    clr()
    return {
      f: function () { for (var s = 0; s < 8; s++) { var i = Math.abs(x - 23.5) | 0, v = (i * (y % 24 < 12 ? y % 12 : 12 - y % 12)) % m; g.fillStyle = C[k][v % 4]; g.fillRect(x * 5 + .4, 176 - y * 4, 4.4, 3.5); if (++x > 47) { x = 0; if (++y > 44) { y = 0; m = 5 + R() * 9 | 0; k = (k + 1) % 3; clr() } } } },
      d: function () { k = (k + 1) % 3; m = 5 + (m + 1) % 9 }
    }
  }

  window.LabToys = function (cs) {
    var still = matchMedia('(prefers-reduced-motion:reduce)').matches, A = cs.map(function (c) {
      var d = Math.min(window.devicePixelRatio || 1, 1.75), w = Math.max(160, c.clientWidth), s = w * d / 240; c.width = 240 * s; c.height = 180 * s
      var g = c.getContext('2d'); g.scale(s, s); var o = { c: c, toy: T[c.dataset.toy](g) }, dn = 0
      function xy(e) { var r = c.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * 240, (e.clientY - r.top) / r.height * 180] }
      c.addEventListener('pointerdown', function (e) { dn = 1; try { c.setPointerCapture(e.pointerId) } catch (x) {} var p = xy(e); o.toy.d && o.toy.d(p[0], p[1]); o.kick = 90 })
      c.addEventListener('pointermove', function (e) { if (dn && o.toy.m) { var p = xy(e); o.toy.m(p[0], p[1]); o.kick = 90 } })
      function up() { if (dn) { dn = 0; o.toy.u && o.toy.u(); o.kick = 90 } }
      c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up); return o
    }), last = 0
    function loop(n) {
      requestAnimationFrame(loop); if (n - last < 30) return; var dt = Math.min(.06, (n - last) / 1000); last = n
      A.forEach(function (o) { if (o.c._on && (!still || !o.ran || o.kick > 0)) { o.kick--; o.toy.f(n / 1000, dt); o.ran = 1 } })
    }
    requestAnimationFrame(loop)
  }
})()
