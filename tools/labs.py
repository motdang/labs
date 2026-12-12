#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""labs.py: the whole of motdang.net/labs/ from one command.

    labs.py add <url-or-apk> [--id x --name "..." --th "..." --my "..." --line "..." --line-th "..." --line-my "..."
                              --group toy|sci|north|tool --stage play|soon --android pkg --play none|closed|soon|public
                              --apk path --version 1.0 --added 2026-12-31 --no-embed]
                        write registry/<id>.json, make the picture, check it
    labs.py check       read every registry entry and report what is missing or wrong
    labs.py links       ask every address if it answers; writes state/health.json
    labs.py build       write the site to out/labs/
    labs.py publish     links + build + send what changed to the server
    labs.py feedback    reactions and notes so far, newest first
    labs.py report      people and machines, counted apart, with taps, asks and the links people came by
    labs.py list        one line per invention

An entry needs: id, no, group, name{en,th,my}, line{en,th,my}, stage, added, and a url or an android block.
"""
import argparse, concurrent.futures as cf, datetime as dt, hashlib, html, json, os, pathlib, re, shutil, subprocess, sys, time, urllib.error, urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
REG, OUT, STATE = ROOT / "registry", ROOT / "out" / "labs", ROOT / "state"
CFG = json.loads((ROOT / "labs.json").read_text())
SITE = CFG["site"]
L3 = ("en", "th", "my")
GROUPS = [("all", "All", "ทั้งหมด", "အားလုံး"), ("new", "New", "มาใหม่", "အသစ်"), ("android", "Android", "แอนดรอยด์", "Android"),
          ("toy", "Toys", "ของเล่น", "ကစားစရာ"), ("sci", "Science", "วิทย์", "သိပ္ပံ"), ("north", "The North", "เมืองเหนือ", "မြောက်ပိုင်း"),
          ("tool", "Tools", "เครื่องมือ", "ကိရိယာ"), ("shop", "For work", "ใช้ทำงาน", "အလုပ်သုံး"), ("soon", "On the bench", "กำลังทำ", "လုပ်နေဆဲ")]
OS_FOR = {21: "5", 23: "6", 24: "7", 25: "7.1", 26: "8", 27: "8.1", 28: "9", 29: "10", 30: "11", 31: "12", 33: "13"}
UA = "Mozilla/5.0 (Linux; Android 13; Pixel 6a) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36 MotDangLabs/1"
esc = html.escape
NAN = {"@type": "Person", "@id": "https://orcid.org/0009-0005-2568-4431", "name": "Nan Peacock", "url": "https://nanobotco.github.io/", "sameAs": ["https://orcid.org/0009-0005-2568-4431", "https://github.com/NaNoBotCo"]}
SHOP = "https://hongdam.net"   # orders, requests and prices live there


def t3(en, th, my, tag="span"):
    return f'<{tag} lang="en">{en}</{tag}><{tag} lang="th">{th}</{tag}><{tag} lang="my">{my}</{tag}>'


def tr(d):
    return t3(*(esc(d[k]) for k in L3))


def al(en, th, my):
    return f'aria-label="{en}" data-al-en="{en}" data-al-th="{th}" data-al-my="{my}"'


def registry():
    return [json.loads(p.read_text()) for p in sorted(REG.glob("*.json"))]


def today():
    return (dt.datetime.now(dt.timezone.utc) + dt.timedelta(hours=7)).date()


def jload(p, d):
    try:
        return json.loads(p.read_text())
    except (OSError, ValueError):
        return d


# ---------------------------------------------------------------- pictures used in the page

ANT = ('<g class="hop"><g fill="none" stroke-width="5"><path d="M-30 18L-58 34L-64 58M-4 22L-10 48L-22 62M18 18L34 44L30 62"/><path class="feel" d="M52-40Q60-74 86-76M40-42Q38-78 58-92"/></g>'
       '<ellipse cx="-44" rx="36" ry="25" style="fill:var(--ant,#c13a2e)"/><ellipse cx="4" cy="2" rx="20" ry="16" style="fill:var(--ant,#c13a2e)"/><circle cx="46" cy="-18" r="27" style="fill:var(--ant,#c13a2e)"/>'
       '<circle cx="42" cy="-22" r="13" fill="#bfe9e4"/><circle cx="66" cy="-22" r="10" fill="#bfe9e4"/><circle cx="45" cy="-21" r="4" fill="#2a1e16" stroke="none"/><circle cx="68" cy="-21" r="3.5" fill="#2a1e16" stroke="none"/></g>')
SK = 'stroke="#2a1e16" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"'
MINI = f'<svg viewBox="-90 -100 190 170" aria-hidden="true"><g {SK}>{ANT}</g></svg>'
I_SHARE = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="6" cy="12" r="2.6"/><circle cx="18" cy="5.5" r="2.6"/><circle cx="18" cy="18.5" r="2.6"/><path d="M8.4 10.8l7.2-4M8.4 13.2l7.2 4"/></svg>'
I_OUT = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4H4v16h16v-5M13 4h7v7M20 4l-9 9"/></svg>'
KEY = ('<svg viewBox="0 0 60 60" aria-hidden="true"><g fill="#fff6dd" stroke="#2a1e16" stroke-width="3.4" stroke-linejoin="round"><path d="M27 27h6v26h10v-7h-5v-5h5v-5h-10" /><circle cx="30" cy="17" r="13"/><circle cx="30" cy="17" r="5" fill="#c13a2e"/></g></svg>')


def face(kind):
    eye = {"love": '<path d="M11 14c-5-5-1-9 2-5 3-4 7 0 2 5l-2 2zM27 14c-5-5-1-9 2-5 3-4 7 0 2 5l-2 2z" fill="#fff" stroke-width="1.6"/>',
           "boring": '<path d="M9 13h9M24 13h9" stroke-width="3"/>',
           "confusing": '<circle cx="13" cy="13" r="5" fill="#fff"/><circle cx="29" cy="12" r="6.5" fill="#fff"/><circle cx="15" cy="13" r="1.6" fill="#2a1e16" stroke="none"/><circle cx="27" cy="10" r="1.6" fill="#2a1e16" stroke="none"/>',
           "broken": '<path d="M9 9l8 8M17 9l-8 8M25 9l8 8M33 9l-8 8" stroke-width="2.6"/>',
           "want": '<circle cx="13" cy="13" r="5.5" fill="#fff"/><circle cx="29" cy="13" r="5.5" fill="#fff"/><circle cx="13" cy="11" r="2.2" fill="#2a1e16" stroke="none"/><circle cx="29" cy="11" r="2.2" fill="#2a1e16" stroke="none"/>'}[kind]
    mouth = {"love": "M14 22q7 7 14 0", "boring": "M15 24h12", "confusing": "M14 25q4-5 7-1t7-1", "broken": "M14 26q7-6 14 0", "want": "M17 23q4 4 8 0"}[kind]
    return f'<svg viewBox="0 0 42 37" aria-hidden="true"><g fill="none" stroke="#2a1e16" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 6Q12 1 6 1M28 6Q30 1 36 1"/><path d="M21 4C35 4 39 11 37 19S29 33 21 33 7 27 5 19 7 4 21 4Z" fill="{"#e4574a" if kind in ("love", "want") else "#c9a08f" if kind == "boring" else "#e08a5a" if kind == "confusing" else "#8f8a86"}"/>{eye}<path d="{mouth}"/></g></svg>'


def flask(x, y, s, col):
    return (f'<g class="fl flask" transform="translate({x} {y}) scale({s})"><path d="M-9-62v26L-32 4q-5 10 6 10h52q11 0 6-10L9-36v-26" fill="#fff" fill-opacity=".85"/><path d="M-21-14L-30 4q-4 8 5 8h50q9 0 5-8l-9-18q-10 6-21 0t-21 0z" fill="{col}" stroke="none"/><path d="M-9-62v26L-32 4q-5 10 6 10h52q11 0 6-10L9-36v-26M-13-62h26" fill="none"/>'
            f'<circle class="bub" cx="-4" cy="-60" r="5" fill="{col}"/><circle class="bub" cx="7" cy="-66" r="7" fill="{col}"/><circle class="bub" cx="-9" cy="-76" r="4" fill="{col}"/></g>')


def bench():
    def ant(x, y, s, flip=False):
        sx = -s if flip else s
        tf = 'transform="scale(-1 1)"' if flip else ""
        return (f'<g class="ant" transform="translate({x} {y}) scale({sx} {s})">{ANT}<rect x="-90" y="-100" width="190" height="170" fill="#fff" fill-opacity="0" stroke="none"/>'
                f'<g class="say" {tf}><rect x="-70" y="-168" width="170" height="52" rx="22" fill="#fff"/><text x="15" y="-132" font-size="30" font-weight="600" text-anchor="middle" fill="#2a1e16" stroke="none">!</text></g></g>')
    balls = "".join(f'<circle cx="{x}" cy="{y}" r="10" fill="{c}"/>' for x, y, c in ((286, 70, "#c13a2e"), (306, 74, "#f3c34b"), (326, 69, "#2f8a8a"), (296, 53, "#e58fa6"), (317, 53, "#6aa84f"), (306, 37, "#5b7fd0")))
    return f'''<div class="bench"><svg viewBox="0 0 360 206" {al("The laboratory bench", "โต๊ะแล็บ", "ဓာတ်ခွဲခန်းစားပွဲ")} role="group"><g {SK.replace('"5"', '"3"')}>
<path d="M-5 60H250" stroke="#a7703f" stroke-width="7"/><path d="M28 62v14M220 62v14" stroke="#7a4a26"/>
<g transform="translate(26 30)"><rect x="-12" y="-6" width="26" height="33" rx="4" fill="#8fd0e8"/><path d="M-12 6h26" /></g><g transform="translate(58 30)"><path d="M-10 27V4q10-12 20 0v23z" fill="#e58fa6"/><path d="M-6-4h12"/></g>
{flask(102, 49, .56, "#8fc94a")}<g transform="translate(150 38)"><path d="M-20 19h40M0 19V-6" /><circle cy="-10" r="13" fill="#f3c34b"/><path d="M-20-10a20 9 0 1 0 40 0" fill="none"/></g><g transform="translate(204 38)"><rect x="-14" y="-14" width="28" height="33" rx="3" fill="#fff"/><path d="M-7-5H7M-7 3H7M-7 11H2" stroke-width="2"/></g>
<rect x="-5" y="174" width="370" height="40" fill="#c98a4b"/><path d="M-5 188h370" stroke="#a7703f" stroke-width="2"/>
{flask(124, 166, .92, "#e8746a")}{flask(162, 168, .66, "#57a8de")}
{ant(60, 146, .62)}{ant(218, 152, .48, True)}
<g><rect x="266" y="92" width="80" height="84" rx="8" fill="#c13a2e"/><path d="M262 90a44 44 0 1 1 88 0z" fill="#d9f3f7"/>{balls}<path d="M262 90a44 44 0 1 1 88 0z" fill="#fff" fill-opacity=".18"/><rect x="260" y="86" width="92" height="12" rx="5" fill="#f3c34b"/><rect x="284" y="144" width="44" height="26" rx="6" fill="#3a1410"/>
<g class="cap"><circle cx="306" cy="158" r="12" fill="#f3c34b"/><path d="M294 158h24"/></g>
<g class="knob" data-pull tabindex="0" role="button" {al("Surprise me", "สุ่มให้ที", "ကံစမ်းမယ်")}><circle cx="306" cy="120" r="17" fill="#fff6dd"/><rect x="301" y="104" width="10" height="32" rx="5" fill="#f3c34b"/></g></g>
<rect data-pull x="255" y="22" width="100" height="156" fill="#fff" fill-opacity="0" stroke="none" style="cursor:pointer"/></g></svg>
<div class="prize" hidden><a href="."><img alt="" width="240" height="180"><span><b class="pn"></b><span class="go">{t3("Open", "เปิด", "ဖွင့်")}</span></span></a><button class="x" type="button" {al("Close", "ปิด", "ပိတ်")}>×</button></div></div>'''


# ---------------------------------------------------------------- pages

def head(title, desc, path, card, ver, extra=""):
    url = SITE + path
    return f'''<!doctype html><html lang="en" data-l="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>{esc(title)}</title>
<script>(function(){{var h=document.documentElement,q=/[?&]lang=(en|th|my)/.exec(location.search),s;try{{s=localStorage.getItem('lab-lang')}}catch(e){{}}var n=(navigator.languages||[navigator.language||'']).join(' ').toLowerCase().match(/\\b(th|my|en)\\b/);h.dataset.l=h.lang=q?q[1]:/^(en|th|my)$/.test(s||'')?s:n?n[1]:'en'}})()</script>
<meta name="description" content="{esc(desc)}"><link rel="canonical" href="{url}"><meta property="og:type" content="website"><meta property="og:site_name" content="Mot Dang Labs"><meta property="og:title" content="{esc(title)}"><meta property="og:description" content="{esc(desc)}"><meta property="og:url" content="{url}"><meta property="og:image" content="{SITE}{card}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="{esc(title)}"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:image" content="{SITE}{card}">
<meta name="theme-color" content="#d9f0ea"><link rel="icon" href="/labs/a/ant.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/labs/a/ant-192.png"><link rel="stylesheet" href="/labs/a/labs.css?{ver}"><link rel="alternate" type="application/atom+xml" title="Mot Dang Labs" href="/labs/feed.xml">{extra}</head>'''


def langs():
    return '<div class="langs"><button type="button" data-set="th" lang="" aria-label="ไทย">ไทย</button><button type="button" data-set="en" aria-label="English">EN</button><button type="button" data-set="my" aria-label="မြန်မာ">မြန်</button></div>'


def is_new(r):
    return (today() - dt.date.fromisoformat(r["added"])).days <= 14


def reachable(r, health):
    return health.get(r["id"], {}).get("down", 0) < 2


def apk_href(r):
    a = r["android"].get("apk")
    return None if not a else a if a.startswith("http") else "/labs/" + a


STATE_WORDS = {"public": ("On Google Play", "อยู่ใน Google Play", "Google Play မှာ ရှိပြီ"), "testing": ("Testing now", "กำลังทดสอบ", "အခု စမ်းနေ"),
               "opening": ("Test opening", "เตรียมเปิดทดสอบ", "စမ်းသပ်မှု ဖွင့်တော့မယ်"), "apk": ("Download", "ดาวน์โหลด", "ဒေါင်းလုဒ်")}


def android_states(r):
    """Where an app can be had today: public, testing, opening, apk. More than one can hold at once."""
    a = r.get("android") or {}
    play = a.get("play")
    return (["public"] if play == "public" else ["testing"] if play == "closed" and a.get("open") else ["opening"] if play in ("closed", "soon") else []) + (["apk"] if a.get("apk") else [])


def android_label(r):
    st = android_states(r)
    return "" if not r.get("android") else {"public": "Google Play", "testing": t3("Testing", "ทดสอบ", "စမ်းနေ"), "opening": "Android", "apk": "Android"}[(st or ["apk"])[0]]


def card(r, group_live):
    i, toy = r["id"], r.get("toy")
    g = card_groups(r)
    href = f"/labs/{i}/"
    img = f'<img src="/labs/p/{i}.webp" alt="" width="480" height="360" loading="lazy" decoding="async">'
    pic = f'<div class="pic">{img}<canvas data-toy="{toy}" data-src="/labs/a/toys.js?{VER["toys"]}" role="img" aria-label="{esc(r["name"]["en"])}"></canvas>' if toy else f'<a class="pic" href="{href}" tabindex="-1" aria-hidden="true">{img}'
    tag = f'<span class="lab">{t3("New", "ใหม่", "အသစ်")}</span>' if "new" in g else f'<span class="lab">{t3("Soon", "เร็ว ๆ นี้", "မကြာမီ")}</span>' if r["stage"] == "soon" else ""
    if android_label(r):
        tag += f'<span class="lab k">{android_label(r)}</span>'
    return f'<article class="card{" pin" if r.get("pin") else ""}{" soon" if r["stage"] == "soon" else ""}" data-id="{i}" data-g="{" ".join(g)}">{pic}{tag}{"</div>" if toy else "</a>"}<a class="tx" href="{href}"><b>{tr(r["name"])}</b><span class="l">{tr(r["line"])}</span></a></article>'


def keybar(group_live):
    return f'''<a class="keybar" href="/labs/key/" data-key>{KEY}<span><b>{t3("Get the lab key", "รับกุญแจแล็บ", "ဓာတ်ခွဲခန်းသော့ ယူမယ်")}</b><small style="color:inherit">{t3("Android apps, before they reach the shop.", "แอปแอนดรอยด์ ได้ลองก่อนขึ้นร้าน", "Android အက်ပ်တွေကို ဆိုင်မတင်ခင် စမ်းပါ။")}</small></span></a>'''


def shopbar(rs):
    top = sorted((r for r in rs if r.get("trade")), key=lambda r: r["trade"]["rank"])[:3]
    pics = "".join(f'<img src="/labs/p/{r["id"]}.webp" alt="" width="60" height="45" loading="lazy">' for r in top)
    return f'''<a class="keybar shopbar" href="/labs/shop/"><i>{pics}</i><span><b>{t3("Take one home", "เอากลับบ้าน", "အိမ်ယူသွားပါ")}</b><small style="color:inherit">{t3("Buy one, put your name on it, or sell it.", "ซื้อ ใส่ชื่อแบรนด์คุณ หรือเอาไปขายต่อ", "ဝယ်၊ ကိုယ့်နာမည်ထည့်၊ ဒါမှမဟုတ် ပြန်ရောင်း။")}</small></span></a>'''


def foot():
    return f'''<footer class="foot"><div class="wrap"><nav><a href="https://motdang.net/">{t3("Mot Dang", "มดแดง", "မိုးဒန်")}</a><a href="/labs/shop/">{t3("Take one home", "เอากลับบ้าน", "အိမ်ယူသွားပါ")}</a><a href="/labs/key/">{t3("Lab key", "กุญแจแล็บ", "ဓာတ်ခွဲခန်းသော့")}</a><a href="/labs/record/">{t3("Record of invention", "ทะเบียนสิ่งประดิษฐ์", "တီထွင်မှု မှတ်တမ်း")}</a><a href="{CFG["source"]}">GitHub</a><a href="/labs/feed.xml">RSS</a></nav><p>{t3("Invented by", "ประดิษฐ์โดย", "တီထွင်သူ")} <a href="https://nanobotco.github.io/" rel="author">Nan Peacock</a> · Mot Dang, Chiang Mai · CC BY 4.0</p></div></footer>'''


def index(rs, live):
    pins = sorted((r for r in rs if r.get("pin")), key=lambda r: r["pin"])
    soon = [r for r in rs if r["stage"] == "soon"]
    rest = sorted((r for r in rs if not r.get("pin") and r not in soon), key=lambda r: (r["added"], r["no"]), reverse=True)
    # working thumbnails that are not pinned are spread through the first screens of the rest
    toys = [r for r in rest if r.get("toy")]
    rest = [r for r in rest if r not in toys]
    for k, r in enumerate(toys):
        rest.insert(min(len(rest), 3 + k * 7), r)
    every = pins + rest[:8] + soon + rest[8:]
    n = len(rs)
    have = {g for r in every for g in card_groups(r)}
    chips = "".join(f'<button type="button" data-g="{g}" aria-pressed="{"true" if g == "all" else "false"}">{t3(en, th, my)}</button>' for g, en, th, my in GROUPS if g == "all" or g in have)
    ld = {"@context": "https://schema.org", "@type": "CollectionPage", "name": "Mot Dang Labs", "url": SITE, "inLanguage": ["en", "th", "my"], "creator": NAN,
          "mainEntity": {"@type": "ItemList", "numberOfItems": n, "itemListElement": [{"@type": "ListItem", "position": k + 1, "url": f'{SITE}{r["id"]}/', "name": r["name"]["en"]} for k, r in enumerate(every)]}}
    return head("Mot Dang Labs · แล็บมดแดง", f"{n} inventions from Chiang Mai. Play with them here.", "", "c/index.jpg", VER["css"],
                '<link rel="preload" href="/labs/a/chonburi-400-latin.woff2" as="font" type="font/woff2" crossorigin>') + f'''<body><div class="wrap"><header class="top"><h1>{t3("Mot Dang Labs", "แล็บมดแดง", "မိုးဒန် ဓာတ်ခွဲခန်း")}</h1>{langs()}</header>
<p class="sub">{t3(f"{n} inventions. Please touch.", f"สิ่งประดิษฐ์ {n} ชิ้น แตะได้เลย", f"တီထွင်မှု {n} ခု။ ထိကြည့်ပါ။")}</p>
{bench()}<div class="two">{keybar(live)}{shopbar(rs)}</div>
<div class="chips" role="group" {al("Shelves", "ชั้นวาง", "စင်များ")}>{chips}</div><main class="grid">{"".join(card(r, live) for r in every)}</main></div>{foot()}
<script src="/labs/a/labs.js?{VER["js"]}" defer></script><script type="application/ld+json">{json.dumps(ld, ensure_ascii=False)}</script></body></html>'''


def card_groups(r):
    return [r["group"]] + (["new"] if is_new(r) and r["stage"] != "soon" else []) + (["android"] if r.get("android") else []) + (["shop"] if r.get("trade") else []) + (["soon"] if r["stage"] == "soon" else [])


def react(r):
    soon = r["stage"] == "soon"
    if soon:
        b = f'<button type="button" data-r="want" style="grid-column:1/-1">{face("want")}{t3("I want this", "อยากได้", "လိုချင်တယ်")}</button>'
    else:
        b = "".join(f'<button type="button" data-r="{k}">{face(k)}{t3(*w)}</button>' for k, w in (("love", ("Love it", "ชอบ", "ကြိုက်တယ်")), ("boring", ("Boring", "น่าเบื่อ", "ပျင်းစရာ")), ("confusing", ("Confusing", "งง", "ရှုပ်တယ်")), ("broken", ("Broken", "พัง", "ပျက်နေတယ်"))))
    ph = ("Tell the ants more", "เล่าให้มดฟังอีกนิด", "ပုရွက်ဆိတ်တွေကို ပြောပြပါ")
    return f'''<div class="react" data-react="{r["id"]}"><div class="rs">{b}</div><form class="note" hidden><textarea maxlength="1800" placeholder="{ph[0]}" data-ph-en="{ph[0]}" data-ph-th="{ph[1]}" data-ph-my="{ph[2]}" {al(*ph)}></textarea><button>{t3("Send", "ส่ง", "ပို့")}</button></form><p class="with" hidden>{t3("Sent with it", "ส่งไปด้วย", "တွဲပို့မယ်")}: <i></i></p><p class="ok" role="status" hidden>{t3("The ants have it.", "ถึงมือมดแล้ว", "ပုရွက်ဆိတ်တွေ ရပြီ။")}</p></div>'''


def key_steps(r, live):
    """Closed test on Google Play: the key, the test, the app."""
    a = r["android"]
    pkg = a["package"]
    first = f'''<ol class="steps"><li data-key><b>{t3("Take the lab key", "รับกุญแจแล็บ", "ဓာတ်ခွဲခန်းသော့ ယူပါ")}</b><br><span class="s">{t3("Press Join group, with the Google account your phone uses for the Play Store.", "กด Join group ด้วยบัญชี Google ที่ใช้กับ Play Store ในเครื่อง", "ဖုန်းရဲ့ Play Store မှာသုံးတဲ့ Google အကောင့်နဲ့ Join group ကိုနှိပ်ပါ။")}</span><br><a class="btn" data-takekey href="{CFG["group"]["url"]}" target="_blank" rel="noopener">{t3("Open the key box", "เปิดกล่องกุญแจ", "သော့သေတ္တာ ဖွင့်မယ်")}</a></li>'''
    if not a.get("open"):
        return first + f'''<li><b>{t3("The test opens next", "ขั้นต่อไป เปิดทดสอบ", "နောက်တစ်ဆင့် စမ်းသပ်မှု ဖွင့်မယ်")}</b><br><span class="s">{t3("Take the key now. Until then, this one plays in the browser.", "รับกุญแจไว้ก่อนได้ ระหว่างนี้เล่นในเบราว์เซอร์", "သော့ကို အခုယူထားပါ။ အဲဒီအထိ ဘရောက်ဇာမှာ သုံးလို့ရတယ်။")}</span></li></ol>'''
    return first + f'''<li><b>{t3("Join the test", "เข้าร่วมทดสอบ", "စမ်းသပ်မှုမှာ ပါဝင်ပါ")}</b><br><span class="s">{t3("Press Become a tester.", "กด Become a tester (เป็นผู้ทดสอบ)", "Become a tester ကိုနှိပ်ပါ။")}</span><br><a class="btn" href="https://play.google.com/apps/testing/{pkg}" target="_blank" rel="noopener">{t3("Join", "เข้าร่วม", "ပါဝင်မယ်")}</a></li>
<li><b>{t3("Install it", "ติดตั้ง", "ထည့်သွင်းပါ")}</b><br><a class="btn" href="https://play.google.com/store/apps/details?id={pkg}" target="_blank" rel="noopener">Google Play</a></li></ol>'''


def apk_steps(r):
    a = r["android"]
    size = a.get("bytes")
    sz = f" · {size / 1e6:.1f} MB" if size and size > 1e6 else f" · {size // 1000} KB" if size else ""
    osv = OS_FOR.get(a.get("minsdk"), "")
    osl = t3(f"Android {osv} and up", f"แอนดรอยด์ {osv} ขึ้นไป", f"Android {osv} နှင့်အထက်") if osv else ""
    return f'''<ol class="steps"><li><a class="btn f" href="{apk_href(r)}" download>{t3("Download", "ดาวน์โหลด", "ဒေါင်းလုဒ်")}{sz}</a><br><span class="s">{t3("Version", "รุ่น", "ဗားရှင်း")} {esc(a.get("version", ""))} · {osl}</span></li>
<li><b>{t3("Tap the file when it lands", "โหลดเสร็จแล้วแตะที่ไฟล์", "ပြီးရင် ဖိုင်ကို နှိပ်ပါ")}</b><br><span class="s">{t3("Your phone asks if the browser may install apps. Press Settings, switch on Allow, go back.", "เครื่องจะถามว่าให้เบราว์เซอร์ติดตั้งแอปได้ไหม กดการตั้งค่า เปิดอนุญาต แล้วกดกลับ", "ဘရောက်ဇာက အက်ပ်ထည့်ခွင့် ဖုန်းကမေးမယ်။ Settings ကိုနှိပ်၊ Allow ဖွင့်၊ ပြန်ထွက်ပါ။")}</span></li>
<li><b>{t3("Press Install", "กดติดตั้ง", "Install ကိုနှိပ်ပါ")}</b></li></ol>'''


def chips_for(r):
    return f'<p class="sts" data-ver="{esc(r["android"].get("version", ""))}">' + "".join(f'<span class="st {k}">{t3(*STATE_WORDS[k])}</span>' for k in android_states(r)) + "</p>"


def android_block(r, live):
    a, s = r["android"], chips_for(r)
    if a.get("play") == "public":
        s += f'<p><a class="btn f" href="https://play.google.com/store/apps/details?id={a["package"]}">Google Play</a></p>'
    if a.get("apk"):
        s += f'<h2>{t3("Put it on your phone", "ลงในมือถือ", "ဖုန်းထဲ ထည့်မယ်")}</h2>' + apk_steps(r)
    if a.get("play") == "soon":
        s += f'<p class="s">{t3("Google Play comes next. The download above is the newest one.", "ขั้นต่อไปคือ Google Play ไฟล์ข้างบนเป็นรุ่นล่าสุด", "နောက်တစ်ဆင့်က Google Play။ အပေါ်က ဖိုင်က နောက်ဆုံးထွက်ပါ။")}</p>'
    if a.get("play") == "closed":
        s += f'<h2>{t3("Get it from Google Play", "โหลดจาก Google Play", "Google Play ကနေ ယူမယ်")}</h2>'
        s += key_steps(r, live) if live else f'<p>{t3("The key for this one is being cut. The browser version is ready now.", "กำลังปั๊มกุญแจของแอปนี้ รุ่นเบราว์เซอร์เล่นได้เลย", "ဒီအက်ပ်အတွက် သော့ ထုတ်နေတုန်း။ ဘရောက်ဇာနဲ့ အခုသုံးလို့ရပြီ။")}</p><p><a class="btn" href="/labs/key/">{t3("The lab key", "กุญแจแล็บ", "ဓာတ်ခွဲခန်းသော့")}</a></p>'
    if r.get("note"):
        s += f'<p class="s">{tr(r["note"])}</p>'
    return s


def item(r, live):
    i, n = r["id"], r["name"]
    title = n["en"] + (f' · {n["th"]}' if n["th"] != n["en"] else "")
    h = head(title, r["line"]["en"], f"{i}/", f"c/{i}.jpg", VER["css"], f'<script type="application/ld+json">{json.dumps(item_ld(r), ensure_ascii=False)}</script>')
    home = f'<a class="ib home" href="/labs/" {al("Mot Dang Labs", "แล็บมดแดง", "မိုးဒန် ဓာတ်ခွဲခန်း")}>{MINI}</a>'
    share = f'<button class="ib" type="button" data-share {al("Share", "แชร์", "မျှဝေ")}>{I_SHARE}</button>'
    js = f'<script src="/labs/a/labs.js?{VER["js"]}" defer></script></body></html>'
    if r.get("url") and r.get("embed") is not False:
        u = r["url"] if r["url"].startswith("http") else "/labs/" + r["url"]
        and_btn = f'<button class="pill" type="button" data-open="apk">Android</button>' if r.get("android") else ""
        dlg = f'<dialog id="apk"><button class="x" type="button" {al("Close", "ปิด", "ပိတ်")}>×</button>{android_block(r, live)}</dialog>' if r.get("android") else ""
        about = f'<dialog id="about"><button class="x" type="button" {al("Close", "ปิด", "ပိတ်")}>×</button>{about_block(r)}</dialog>{ask_dialog()}'
        get = f'<button class="pill" type="button" data-open="about">{t3("Get it", "สนใจ", "ယူမယ်")}</button>' if r.get("trade") else ""
        note = f'<p class="with" style="text-align:center">{tr(r["note"])}</p>' if r.get("note") and not r.get("android") else ""
        return h + f'''<body class="play"><header class="bar">{home}<button class="ttl" type="button" data-open="about"><b>{tr(n)}</b><small>№{r["no"]} · {esc(makers(r)[0])}</small></button>{get}{and_btn}{share}<a class="ib" href="{esc(u)}" target="_blank" rel="noopener" {al("Open on its own", "เปิดเต็มจอ", "သီးသန့်ဖွင့်")}>{I_OUT}</a></header>
<div class="stage"><div class="wait" style="background-image:url(/labs/p/{i}.webp)"><i>{MINI}</i></div><iframe src="{esc(u)}" title="{esc(n["en"])}" allow="fullscreen; autoplay; camera; microphone; geolocation; accelerometer; gyroscope; magnetometer; clipboard-write; web-share; xr-spatial-tracking"></iframe></div>{note}{react(r)}{dlg}{about}{js}'''
    body = ""
    if r.get("url") and r["stage"] != "soon":
        body += f'<p><a class="btn f" href="{esc(r["url"])}">{t3("Open it", "เปิดเลย", "ဖွင့်မယ်")}</a></p>'
    if r.get("android"):
        body += android_block(r, live)
    if r["stage"] == "soon":
        body += f'<p>{t3("Still on the bench.", "ยังอยู่บนโต๊ะแล็บ", "စားပွဲပေါ်မှာ လုပ်နေတုန်း။")}</p>'
        if r.get("url"):
            body += f'<p><a class="btn w" href="{esc(r["url"])}">{t3("See the plans", "ดูแบบ", "ပုံစံကြည့်မယ်")}</a></p>'
    return h + f'''<body><header class="bar">{home}<b>{t3("Mot Dang Labs", "แล็บมดแดง", "မိုးဒန် ဓာတ်ခွဲခန်း")}</b>{share}{langs()}</header><div class="leaf"><div class="slab"><img class="big" src="/labs/p/{i}.webp" alt="" width="480" height="360"><h1 style="font-size:1.8rem;margin:14px 0 4px">{tr(n)}</h1><p style="margin:0 0 6px;font-size:1.08rem">{tr(r["line"])}</p>{body}</div><div class="slab" style="padding:8px">{react(r)}</div><div class="slab">{about_block(r, False)}</div></div>{ask_dialog()}{js}'''


# ---------------------------------------------------------------- who made it, and how to have one

def makers(r):
    return r.get("by") or [NAN["name"]]


def repo_of(r):
    m = re.match(r"https://nanobotco\.github\.io/([^/]+)/", r.get("url") or "")
    n = r.get("repo") or (m[1] if m else "")
    return f"https://github.com/NaNoBotCo/{n}" if n else (r.get("url") if (r.get("url") or "").startswith("https://github.com/") else "")


def history(r):
    return f'{CFG["source"]}/commits/main/registry/{r["id"]}.json'


def cite(r):
    names = ", ".join("Peacock, N." if n == NAN["name"] else n for n in makers(r))
    tail = f'https://doi.org/{r["doi"]}' if r.get("doi") else f'{SITE}{r["id"]}/'
    return f'{names} ({r["added"][:4]}). {r["name"]["en"]}. Mot Dang Labs, no. {r["no"]}. {tail}'


def item_ld(r):
    app = bool(r.get("android")) or r["group"] == "tool"
    d = {"@context": "https://schema.org", "@type": "SoftwareApplication" if app else "CreativeWork", "name": r["name"]["en"], "alternateName": r["name"]["th"], "description": r["line"]["en"],
         "url": f'{SITE}{r["id"]}/', "image": f'{SITE}c/{r["id"]}.jpg', "datePublished": r["added"], "identifier": [f'Mot Dang Labs no. {r["no"]}'] + ([f'https://doi.org/{r["doi"]}'] if r.get("doi") else []),
         "creator": [NAN if n == NAN["name"] else {"@type": "Person", "name": n} for n in makers(r)], **({"contributor": [{"@type": "Person", "name": n} for n in r["with"]]} if r.get("with") else {}), "isPartOf": {"@type": "CollectionPage", "name": "Mot Dang Labs", "url": SITE}}
    if app:
        d["applicationCategory"] = "UtilitiesApplication"
        d["operatingSystem"] = "Android, Web" if r.get("android") else "Web"
    if r.get("url", "").startswith("http"):
        d["sameAs"] = r["url"]
    if "CC BY" in r.get("licence", ""):
        d["license"] = "https://creativecommons.org/licenses/by/4.0/"
    of = [{"@type": "Offer", "name": o["n"]["en"], "price": re.sub(r"[^\d.]", "", p), "priceCurrency": "THB" if "฿" in p else "USD", "url": offer_url(o) or f'{SITE}{r["id"]}/'} for o in (r.get("trade") or {}).get("offers", []) for p in [price(o)] if p]
    if of:
        d["offers"] = of
    return d


PRICES = {}


def prices():
    """What each option costs today, read from Hongdam's own shop; the last good answer is kept."""
    f = STATE / "prices.json"
    try:
        def get(u):
            return json.load(urllib.request.urlopen(urllib.request.Request(SHOP + u, headers={"User-Agent": UA}), timeout=25))
        cards, live = get("/assets/shop-en.json"), {k["id"]: k for k in get("/api/services")["kinds"]}
        out = {}
        for c in cards if isinstance(cards, list) else cards["cards"]:
            for o in c.get("opts") or []:
                p, w = o["price"], live.get(o["id"])
                out[o["id"]] = f'US${p["usd"]:,}' if "usd" in p else f'฿{(w["price"] if w and w.get("cur", "THB") == "THB" else p.get("walk") or p.get("fixed")):,}'
        if len(out) < 50:
            raise ValueError("too few prices")
        STATE.mkdir(exist_ok=True)
        f.write_text(json.dumps(out, indent=1))
    except (OSError, ValueError, KeyError, TypeError) as e:
        print(f"labs: Hongdam's prices did not load ({e}); using the last ones")
        out = jload(f, {})
    PRICES.clear()
    PRICES.update(out)


def price(o):
    return o.get("price") or PRICES.get(o.get("opt"), "")


def offer_url(o):
    return f'{SHOP}/buy/?c={o["card"]}' if o.get("card") else o.get("url", "")


KINDS = {"buy": ("Buy", "ซื้อ", "ဝယ်မယ်"), "licence": ("Put my name on it", "ใส่ชื่อแบรนด์เรา", "ကိုယ့်နာမည်ထည့်"), "commission": ("Make me one", "สั่งทำ", "လုပ်ပေးပါ"), "resell": ("Sell it", "เอาไปขายต่อ", "ပြန်ရောင်းမယ်")}


def ask_btn(r, kind, cls="btn w", words=None, what=""):
    n = r["name"]["en"] if r else "Labs"
    return f'<button class="{cls}" type="button" data-ask="{kind}" data-id="{r["id"] if r else "labs"}" data-name="{esc(n)}" data-what="{esc(what)}">{words or t3(*KINDS[kind])}</button>'


def offers(r):
    """One row for each thing that can be bought; the row is the button."""
    s = ""
    for o in r["trade"]["offers"]:
        p, per = price(o), {"month": t3("a month", "ต่อเดือน", "တစ်လ"), "year": t3("a year", "ต่อปี", "တစ်နှစ်"), "100 forms": t3("for 100 forms", "ต่อ 100 ใบ", "ပုံစံ ၁၀၀")}.get(o.get("per"), "")
        tx = f'<span class="on">{tr(o["n"])}</span><span class="op">{p}{" <small>" + per + "</small>" if per and p else ""}<i aria-hidden="true">›</i></span>'
        u = offer_url(o)
        s += f'<a class="offer" data-buy="{r["id"]}" href="{esc(u)}">{tx}</a>' if u else ask_btn(r, o["ask"], "offer", tx, o["n"]["en"] + (f" · {p}" if p else ""))
    return f'<div class="offers">{s}</div>'


def ask_row(r):
    return f'<div class="asks">{"".join(ask_btn(r, k) for k in ("licence", "commission", "resell"))}</div>'


def ask_dialog():
    ph = ("What would you like?", "อยากได้อะไร", "ဘာလိုချင်ပါသလဲ")
    ct = ("LINE ID, email or phone", "ไอดีไลน์ อีเมล หรือเบอร์โทร", "LINE ID၊ အီးမေးလ် ဒါမှမဟုတ် ဖုန်း")
    return f'''<dialog id="ask"><button class="x" type="button" {al("Close", "ปิด", "ပိတ်")}>×</button><h2 class="aw"></h2><p class="s an"></p><form class="askf"><textarea name="m" required maxlength="3000" placeholder="{ph[0]}" data-ph-en="{ph[0]}" data-ph-th="{ph[1]}" data-ph-my="{ph[2]}" {al(*ph)}></textarea><input name="c" required minlength="3" maxlength="120" autocomplete="email" placeholder="{ct[0]}" data-ph-en="{ct[0]}" data-ph-th="{ct[1]}" data-ph-my="{ct[2]}" {al(*ct)}><button class="btn f">{t3("Send", "ส่ง", "ပို့")}</button><p class="ok no" role="alert" hidden>{t3('It did not go through. Try <a href="https://hongdam.net/commissions/">hongdam.net</a>.', 'ส่งไม่ไป ลองที่ <a href="https://hongdam.net/th/commissions/">hongdam.net</a>', 'မရောက်ဘူး။ <a href="https://hongdam.net/my/commissions/">hongdam.net</a> မှာ စမ်းပါ။')}</p></form><div class="yes" role="status" hidden>{MINI}<p class="ok">{t3("The ants have it. They answer you at", "ถึงมือมดแล้ว จะตอบกลับที่", "ပုရွက်ဆိတ်တွေ ရပြီ။ ပြန်ဖြေမယ့်နေရာ")} <b class="to"></b></p><p class="s rf"></p></div></dialog>'''


def about_block(r, title=True):
    src, by = repo_of(r), " · ".join(f'<a href="{NAN["url"]}" rel="author">{esc(n)}</a>' if n == NAN["name"] else esc(n) for n in makers(r))
    day = dt.date.fromisoformat(r["added"])
    rows = [(t3("Number", "หมายเลข", "အမှတ်"), f'№{r["no"]}'), (t3("Invented by", "ประดิษฐ์โดย", "တီထွင်သူ"), by), (t3("First public", "เผยแพร่ครั้งแรก", "ပထမဆုံး ထုတ်ပြ"), f'{day.day} {day:%b} {day.year}')]
    if r.get("with"):
        rows.insert(2, (t3("Built with", "ร่วมสร้างกับ", "အတူတည်ဆောက်သူ"), esc(" · ".join(r["with"]))))
    if r.get("licence"):
        rows.append((t3("Licence", "สัญญาอนุญาต", "လိုင်စင်"), esc(r["licence"])))
    links = f'<a href="{history(r)}">{t3("Its record", "ประวัติในทะเบียน", "မှတ်တမ်း")}</a>' + (f' · <a href="{src}">{t3("Source", "ซอร์สโค้ด", "ကုဒ်")}</a>' if src else "") + (f' · <a href="https://doi.org/{r["doi"]}">DOI</a>' if r.get("doi") else "")
    s = (f"<h2>{tr(r['name'])}</h2><p class=\"l\">{tr(r['line'])}</p>" if title else "")
    if r.get("trade"):
        s += f'<p class="for">{tr(r["trade"]["for"])}</p>{offers(r)}'
    s += ask_row(r)
    s += f'<dl class="facts">{"".join(f"<div><dt>{k}</dt><dd>{v}</dd></div>" for k, v in rows)}</dl><p class="cite"><span>{esc(cite(r))}</span><button type="button" class="btn w" data-copy>{t3("Copy", "คัดลอก", "ကူးယူ")}</button></p><p class="s">{links}</p>'
    return s


# ---------------------------------------------------------------- pages with words

def page(title, desc, path, pic, body, extra="", js=""):
    return head(title, desc, path, pic, VER["css"], extra) + f'''<body><header class="bar"><a class="ib home" href="/labs/" {al("Mot Dang Labs", "แล็บมดแดง", "မိုးဒန် ဓာတ်ခွဲခန်း")}>{MINI}</a><b>{t3("Mot Dang Labs", "แล็บมดแดง", "မိုးဒန် ဓာတ်ခွဲခန်း")}</b><button class="ib" type="button" data-share {al("Share", "แชร์", "မျှဝေ")}>{I_SHARE}</button>{langs()}</header>{body}{js}<script src="/labs/a/labs.js?{VER["js"]}" defer></script></body></html>'''


def shop_page(rs):
    it = sorted((r for r in rs if r.get("trade")), key=lambda r: r["trade"]["rank"])
    def one(r):
        return f'''<article class="slab good" id="{r["id"]}"><a class="gp" href="/labs/{r["id"]}/"><img src="/labs/p/{r["id"]}.webp" alt="" width="480" height="360" loading="lazy"></a><h2><a href="/labs/{r["id"]}/">{tr(r["name"])}</a></h2><p class="for">{tr(r["trade"]["for"])}</p>{offers(r)}{ask_row(r)}</article>'''
    ld = {"@context": "https://schema.org", "@type": "ItemList", "name": "Mot Dang Labs: take one home", "itemListElement": [{"@type": "ListItem", "position": k + 1, "item": {x: v for x, v in item_ld(r).items() if x != "@context"}} for k, r in enumerate(it)]}
    body = f'''<div class="wrap shop"><h1>{t3("Take one home", "เอากลับบ้าน", "အိမ်ယူသွားပါ")}</h1><p class="sub">{t3("Buy one. Put your name on it. Have one made. Sell it.", "ซื้อไปใช้ ใส่ชื่อแบรนด์คุณ สั่งทำ หรือเอาไปขายต่อ", "ဝယ်ပါ။ ကိုယ့်နာမည်ထည့်ပါ။ မှာလုပ်ပါ။ ပြန်ရောင်းပါ။")}</p><main class="goods">{"".join(one(r) for r in it)}
<article class="slab good all"><h2>{t3("Something else in the lab", "ชิ้นอื่นในแล็บ", "ဓာတ်ခွဲခန်းထဲက တခြားတစ်ခု")}</h2><p class="for">{t3(f"There are {len(rs)}. Say which one, and what it is for.", f"มีทั้งหมด {len(rs)} ชิ้น บอกได้เลยว่าชิ้นไหน เอาไปทำอะไร", f"စုစုပေါင်း {len(rs)} ခုရှိတယ်။ ဘယ်ဟာလဲ၊ ဘာအတွက်လဲ ပြောပါ။")}</p>{ask_row(None)}</article></main></div>{ask_dialog()}{foot()}'''
    return page("Take one home · Mot Dang Labs", "Inventions from Chiang Mai to buy, brand, commission or resell: " + ", ".join(r["name"]["en"] for r in it[:5]) + ".", "shop/", "c/shop.jpg", body, js=f'<script type="application/ld+json">{json.dumps(ld, ensure_ascii=False)}</script>')


def badge():
    return f'''<svg class="badge" viewBox="0 0 420 210" role="img" {al("Lab pass", "บัตรผ่านแล็บ", "ဓာတ်ခွဲခန်းဝင်ခွင့်")}><g {SK.replace('"5"', '"4"')}><rect x="6" y="6" width="408" height="198" rx="22" fill="#fff6dd"/><path d="M6 62V28Q6 6 28 6H392Q414 6 414 28V62Z" style="fill:var(--ant,#c13a2e)"/><rect x="330" y="28" width="54" height="12" rx="5" fill="#2a1e16"/><g transform="translate(106 140) scale(.82)">{ANT}</g></g><g font-family="Chonburi,Padauk,serif" fill="#2a1e16"><text x="26" y="50" font-size="24" fill="#fff">Mot Dang Labs</text><text x="214" y="112" font-size="25">{"".join(f'<tspan lang="{l}" class="bt">{w}</tspan>' for l, w in (("en", "Lab ant"), ("th", "มดแล็บ"), ("my", "ပုရွက်ဆိတ်")))}</text><text id="badgeno" x="214" y="158" font-size="38">№</text></g></svg>'''


def app_row(r, words):
    a = r["android"]
    v = a.get("version", "")
    day = dt.date.fromisoformat(a["since"]) if a.get("since") else None
    meta = f'{esc(v)}{f" · {day.day} {day:%b}" if day else ""}'
    return f'''<a class="app" href="/labs/{r["id"]}/#app" data-app="{r["id"]}" data-v="{esc(v)}"><img src="/labs/p/{r["id"]}.webp" alt="" width="112" height="84" loading="lazy"><span><b>{tr(r["name"])}</b><span class="sts"><span class="st {words}">{t3(*STATE_WORDS[words])}</span><small>{meta}</small><small class="nv">{t3("New since you tried it", "มีรุ่นใหม่หลังจากที่คุณลอง", "စမ်းပြီးနောက် အသစ်ထွက်ပြီ")}</small></span>{f'<span class="s">{tr(a["try"])}</span>' if a.get("try") else ""}</span></a>'''


def key_page(rs, live):
    apps = sorted((r for r in rs if r.get("android")), key=lambda r: r["android"].get("since", ""), reverse=True)
    now = [(r, "testing" if "testing" in android_states(r) else "apk") for r in apps if {"testing", "apk"} & set(android_states(r)) and "public" not in android_states(r)]
    now.sort(key=lambda x: x[1] != "testing")
    nxt = [(r, "opening") for r in apps if "opening" in android_states(r)]
    out = [(r, "public") for r in apps if "public" in android_states(r)]
    def sec(i, h, rows):
        return f'<section class="slab" id="{i}"><h2>{h}</h2><div class="apps">{"".join(app_row(r, w) for r, w in rows)}</div></section>' if rows else ""
    take = f'''<div data-nokey><p>{t3("Join one Google Group with the Google account your Play Store uses. Every test opens with it.", "เข้า Google Group กลุ่มเดียว ด้วยบัญชี Google ที่ใช้กับ Play Store แล้วเปิดได้ทุกการทดสอบ", "Play Store မှာသုံးတဲ့ Google အကောင့်နဲ့ Google Group တစ်ခုထဲ ဝင်ပါ။ စမ်းသပ်မှုအားလုံး ပွင့်မယ်။")}</p><a class="btn f" data-takekey href="{CFG["group"]["url"]}" target="_blank" rel="noopener">{t3("Open the key box", "เปิดกล่องกุญแจ", "သော့သေတ္တာ ဖွင့်မယ်")}</a></div>''' if live else ""
    cols = "".join(f'<button type="button" data-ant="{c}" style="background:{c}" {al(*n)}></button>' for c, n in (("#c13a2e", ("Red", "แดง", "အနီ")), ("#f39a2b", ("Orange", "ส้ม", "လိမ္မော်")), ("#2f8a5b", ("Green", "เขียว", "အစိမ်း")), ("#3f78c9", ("Blue", "ฟ้า", "အပြာ")), ("#8a55b8", ("Purple", "ม่วง", "ခရမ်း")), ("#e36c9b", ("Pink", "ชมพู", "ပန်းရောင်"))))
    perks = f'''<div data-haskey hidden><p class="s" style="margin:12px 0 4px">{t3("Paint your ant", "ทาสีมดของคุณ", "ပုရွက်ဆိတ် ဆေးခြယ်ပါ")}</p><div class="paint">{cols}</div><div class="asks"><a class="btn" href="/labs/back/">{t3("The back room", "ห้องหลังแล็บ", "နောက်ဖေးခန်း")}</a><button class="btn w" type="button" data-pass>{t3("Save the pass", "เก็บบัตร", "ကတ် သိမ်းမယ်")}</button></div></div>'''
    done = f'<section class="slab" id="done" hidden><h2>{t3("Tried", "ลองแล้ว", "စမ်းပြီး")}</h2><div class="apps"></div></section>'
    body = f'''<div class="leaf"><div class="slab">{badge()}<h1 style="font-size:1.8rem;margin:14px 0 6px">{t3("The lab key", "กุญแจแล็บ", "ဓာတ်ခွဲခန်းသော့")}</h1>{take}{perks}</div>{sec("now", t3("Wants a tester now", "ตอนนี้ขาดคนลอง", "အခု စမ်းမယ့်သူ လိုနေ"), now)}{sec("next", t3("Opening next", "เปิดเร็ว ๆ นี้", "နောက်ဖွင့်မယ်"), nxt)}{sec("out", t3("On Google Play", "อยู่ใน Google Play", "Google Play မှာ"), out)}{done}</div>{foot()}'''
    return page("Lab key · กุญแจแล็บ · Mot Dang Labs", "Android apps that want a tester today, and what to try on each.", "key/", "c/key.jpg", body, '<style>html[data-l=en] .bt:not([lang=en]),html[data-l=th] .bt:not([lang=th]),html[data-l=my] .bt:not([lang=my]){display:none}</style>')


def early(r):
    return bool(r.get("early")) and dt.date.fromisoformat(r["early"]) > today()


def back_page(rs):
    toys = sorted((r for r in rs if r.get("toy")), key=lambda r: r.get("pin", 99))
    rows = "".join(f'<a href="/labs/{r["id"]}/"><img src="/labs/p/{r["id"]}.webp" alt="" width="112" height="84" loading="lazy"><span><b>{tr(r["name"])}</b><span class="s">{tr(r["line"])}</span></span></a>' for r in rs if early(r) or r["stage"] == "soon")
    frames = "".join(f'<figure data-toyname{"" if k == 0 else " hidden"}><canvas data-toy="{r["toy"]}" role="img" aria-label="{esc(r["name"]["en"])}"></canvas><figcaption><a href="/labs/{r["id"]}/">{tr(r["name"])}</a></figcaption></figure>' for k, r in enumerate(toys))
    body = f'''<div class="leaf"><div class="slab" data-nokey><h1 style="font-size:1.8rem">{t3("The back room", "ห้องหลังแล็บ", "နောက်ဖေးခန်း")}</h1><svg viewBox="0 0 200 150" class="door" aria-hidden="true"><g {SK.replace('"5"', '"4"')}><path d="M52 146V20q0-8 8-8h80q8 0 8 8v126z" fill="#c98a4b"/><path d="M66 60V28h68v32zM66 134V78h68v56z" fill="#a7703f"/><circle cx="136" cy="80" r="6" fill="#f3c34b"/><path d="M10 146h180"/></g></svg><a class="btn f" href="/labs/key/">{t3("It opens with the lab key", "ไขด้วยกุญแจแล็บ", "ဓာတ်ခွဲခန်းသော့နဲ့ ဖွင့်ပါ")}</a></div>
<div data-haskey hidden><div class="slab toybox" data-src="/labs/a/toys.js?{VER["toys"]}"><h1 style="font-size:1.8rem">{t3("The back room", "ห้องหลังแล็บ", "နောက်ဖေးခန်း")}</h1>{frames}<div class="asks"><button class="btn" type="button" data-step="-1" {al("Back", "ก่อนหน้า", "နောက်သို့")}>‹</button><button class="btn" type="button" data-step="1" {al("Next", "ถัดไป", "ရှေ့သို့")}>›</button></div></div>{f'<div class="slab"><h2>{t3("On the workbench", "บนโต๊ะทำงาน", "အလုပ်စားပွဲပေါ်")}</h2><div class="apps">{rows}</div></div>' if rows else ""}</div></div>'''
    return page("The back room · Mot Dang Labs", "Behind the lab: the toys, big, and what is on the workbench.", "back/", "c/index.jpg", body, '<meta name="robots" content="noindex">')


def record_page(rs, arch):
    ro = sorted(rs, key=lambda r: r["no"], reverse=True)
    def row(r):
        day = dt.date.fromisoformat(r["added"])
        old = f' · <a href="{esc(arch[r["id"]])}">{t3("Archived copy", "สำเนาในคลัง", "သိမ်းထားသော မိတ္တူ")}</a>' if arch.get(r["id"]) else ""
        return f'<li id="no{r["no"]}"><b class="n">№{r["no"]}</b><span><a class="nm" href="/labs/{r["id"]}/">{tr(r["name"])}</a><span class="s"><time datetime="{r["added"]}">{day.day} {day:%b} {day.year}</time> · {esc(", ".join(makers(r) + r.get("with", [])))} · <a href="{history(r)}">{t3("Record", "ประวัติ", "မှတ်တမ်း")}</a>{old}</span></span></li>'
    body = f'''<div class="leaf"><div class="slab"><h1 style="font-size:1.8rem">{t3("Record of invention", "ทะเบียนสิ่งประดิษฐ์", "တီထွင်မှု မှတ်တမ်း")}</h1><p>{t3(f"{len(rs)} inventions by Nan Peacock and friends, each with the day it first went public.", f"สิ่งประดิษฐ์ {len(rs)} ชิ้น ของ Nan Peacock และเพื่อน ๆ พร้อมวันที่เผยแพร่ครั้งแรก", f"Nan Peacock နဲ့ သူငယ်ချင်းတွေရဲ့ တီထွင်မှု {len(rs)} ခု၊ ပထမဆုံး ထုတ်ပြတဲ့နေ့နဲ့တကွ။")}</p><p class="s"><a href="/labs/record.json">record.json</a> · <a href="{CFG["source"]}/blob/main/CITATION.cff">CITATION.cff</a> · <a href="{NAN["@id"]}">ORCID</a> · <a href="/labs/feed.xml">RSS</a></p></div><ol class="slab rec">{"".join(row(r) for r in ro)}</ol></div>{foot()}'''
    ld = {"@context": "https://schema.org", "@type": "Dataset", "name": "Mot Dang Labs: record of invention", "description": f"{len(rs)} inventions with number, maker and date first public.", "url": SITE + "record/", "creator": NAN, "license": "https://creativecommons.org/licenses/by/4.0/", "distribution": {"@type": "DataDownload", "encodingFormat": "application/json", "contentUrl": SITE + "record.json"}}
    return page("Record of invention · Mot Dang Labs", f"{len(rs)} inventions by Nan Peacock: number, maker, and the day each first went public.", "record/", "c/index.jpg", body, js=f'<script type="application/ld+json">{json.dumps(ld, ensure_ascii=False)}</script>')


def feed_xml(rs):
    ev = [(r["added"], f'{SITE}{r["id"]}/', f'New: {r["name"]["en"]}', r["line"]["en"], f'{SITE}{r["id"]}/') for r in rs]
    ev += [(r["android"]["since"], f'{SITE}{r["id"]}/#app-{r["android"].get("version", "")}', f'{r["name"]["en"]} {r["android"].get("version", "")} for Android: {STATE_WORDS[android_states(r)[0]][0].lower()}', (r["android"].get("try") or r["line"])["en"], f'{SITE}{r["id"]}/') for r in rs if r.get("android", {}).get("since") and android_states(r)]
    ev.sort(reverse=True)
    e = "".join(f'<entry><id>{esc(i)}</id><title>{esc(t)}</title><updated>{d}T00:00:00Z</updated><link href="{esc(u)}"/><summary>{esc(x)}</summary></entry>' for d, i, t, x, u in ev[:40])
    return f'<?xml version="1.0" encoding="UTF-8"?>\n<feed xmlns="http://www.w3.org/2005/Atom"><id>{SITE}</id><title>Mot Dang Labs</title><updated>{ev[0][0]}T00:00:00Z</updated><link href="{SITE}"/><link rel="self" href="{SITE}feed.xml"/><author><name>Nan Peacock</name></author>{e}</feed>\n'


VER = {}


def digest(*names):
    h = hashlib.sha1()
    for n in names:
        h.update((ROOT / "src" / n).read_bytes())
    return h.hexdigest()[:8]


def apk_size(r, health):
    a = r.get("android")
    if a and a.get("apk"):
        a["bytes"] = (ROOT / a["apk"]).stat().st_size if not a["apk"].startswith("http") else health.get(r["id"], {}).get("apk_bytes")


def group_live():
    """labs.json group.live: the tester group takes members and Play knows it."""
    return bool(CFG["group"].get("live"))


def build():
    VER.update(css=digest("labs.css"), js=digest("labs.js"), toys=digest("toys.js"))
    bad = check(quiet=True)
    if bad:
        sys.exit("labs: not built\n" + "\n".join(bad))
    health = jload(STATE / "health.json", {}).get("items", {})
    rs = registry()
    for r in rs:
        apk_size(r, health)
        if r.get("android") and health.get(r["id"], {}).get("public"):
            r["android"]["play"] = "public"
    live = group_live()
    prices()
    shown = [r for r in rs if reachable(r, health) and not early(r)]
    (OUT / "a").mkdir(parents=True, exist_ok=True)
    for f in ("labs.css", "labs.js", "toys.js", "ant.svg", "ant-192.png"):
        shutil.copy(ROOT / "src" / f, OUT / "a" / f)
    for f in (ROOT / "src/fonts").iterdir():
        if not f.name.startswith("sriracha"):
            shutil.copy(f, OUT / "a" / f.name)
    for a, b in (("posters", "p"), ("cards", "c"), ("play", "play"), ("apk", "apk")):
        shutil.copytree(ROOT / a, OUT / b, dirs_exist_ok=True)
    (OUT / "index.html").write_text(index(shown, live))
    for r in rs:
        (OUT / r["id"]).mkdir(exist_ok=True)
        (OUT / r["id"] / "index.html").write_text(item(r, live))
    arch = jload(STATE / "archive.json", {})
    for d, t in (("key", key_page(shown, live)), ("shop", shop_page(shown)), ("back", back_page(rs)), ("record", record_page(shown, arch))):
        (OUT / d).mkdir(exist_ok=True)
        (OUT / d / "index.html").write_text(t)
    (OUT / "feed.xml").write_text(feed_xml(shown))
    (OUT / "record.json").write_text(json.dumps({"name": "Mot Dang Labs: record of invention", "creator": NAN, "license": "CC BY 4.0", "page": SITE + "record/", "source": CFG["source"],
        "inventions": [{"no": r["no"], "id": r["id"], "name": r["name"], "by": makers(r), "first_public": r["added"], "page": f'{SITE}{r["id"]}/', "citation": cite(r), "history": history(r),
                        **{k: v for k, v in (("with", r.get("with")), ("licence", r.get("licence")), ("doi", r.get("doi")), ("source", repo_of(r)), ("archived", arch.get(r["id"]))) if v}} for r in sorted(shown, key=lambda r: r["no"])]}, ensure_ascii=False, indent=1))
    pub = [{**{k: v for k, v in r.items() if k not in ("shot",)}, "by": makers(r), **({"states": android_states(r)} if r.get("android") else {}), "page": f'{SITE}{r["id"]}/', "picture": f'{SITE}p/{r["id"]}.webp', "answers": reachable(r, health)} for r in sorted(rs, key=lambda r: r["no"]) if not early(r)]
    (OUT / "registry.json").write_text(json.dumps({"site": SITE, "source": CFG["source"], "testers": CFG["group"], "inventions": pub}, ensure_ascii=False, indent=1))
    urls = [SITE, SITE + "shop/", SITE + "key/", SITE + "record/"] + [f'{SITE}{r["id"]}/' for r in shown]
    (OUT / "sitemap.xml").write_text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + "".join(f"<url><loc>{u}</loc></url>" for u in urls) + "</urlset>\n")
    n = sum(f.stat().st_size for f in OUT.rglob("*") if f.is_file())
    print(f"labs: built {len(shown)} of {len(rs)} inventions, {n / 1e6:.1f} MB, index {(OUT / 'index.html').stat().st_size // 1024} KB")


def check(quiet=False):
    bad, nos, pkgs = [], {}, {}
    for p in sorted(REG.glob("*.json")):
        try:
            r = json.loads(p.read_text())
        except ValueError as e:
            bad.append(f"{p.name}: {e}")
            continue
        i = r.get("id")
        def no(m):
            bad.append(f"{p.name}: {m}")
        if i != p.stem or not re.fullmatch(r"[a-z0-9][a-z0-9-]{1,40}", i or "") or i in ("a", "p", "c", "play", "apk", "key", "shop", "record", "back", "all"):
            no("id must match the file name, lower case, and not be a folder the site uses")
        for f in ("name", "line"):
            for l in L3:
                if not (r.get(f) or {}).get(l):
                    no(f"{f}.{l} is empty")
        if r.get("group") not in ("toy", "sci", "north", "tool"):
            no("group is toy, sci, north or tool")
        if r.get("stage") not in ("play", "soon"):
            no("stage is play or soon")
        if r.get("stage") == "play" and not r.get("url") and not r.get("android"):
            no("needs a url or an android block")
        if r.get("no") in nos:
            no(f"no {r['no']} is also {nos[r['no']]}")
        nos[r.get("no")] = i
        try:
            dt.date.fromisoformat(r.get("added", ""))
        except ValueError:
            no("added is a date, YYYY-MM-DD")
        u = r.get("url") or ""
        if u and not u.startswith("https://") and not (ROOT / u / "index.html").exists():
            no(f"{u} has no index.html here")
        a = r.get("android")
        if a:
            if not re.fullmatch(r"[A-Za-z][\w]*(\.[A-Za-z][\w]*)+", a.get("package", "")):
                no("android.package is missing")
            if a.get("package") in pkgs:
                no(f"android.package {a['package']} is also {pkgs[a['package']]}: a phone holds one app for each name")
            pkgs[a.get("package")] = i
            if a.get("apk") and not a.get("version"):
                no("android.version is empty")
            for l in L3 if a.get("try") else ():
                if not a["try"].get(l):
                    no(f"android.try.{l} is empty")
            if a.get("play") not in ("none", "soon", "closed", "public"):
                no("android.play is none, soon, closed or public")
            if a.get("apk") and not a["apk"].startswith("https://") and not (ROOT / a["apk"]).exists():
                no(f"{a['apk']} is not here")
        for k, o in enumerate((r.get("trade") or {}).get("offers", [])):
            if not all((o.get("n") or {}).get(l) for l in L3) or not (o.get("card") or o.get("url") or o.get("ask") in ("buy", "licence", "commission", "resell")):
                no(f"trade.offers {k + 1} needs n in three languages and a card, a url or an ask")
        if r.get("trade") and not all(r["trade"].get("for", {}).get(l) for l in L3):
            no("trade.for is empty in a language")
        for d, x in (("posters", "webp"), ("cards", "jpg")):
            if not (ROOT / d / f"{i}.{x}").exists():
                no(f"no picture {d}/{i}.{x} (node tools/shots.mjs {i}; node tools/cards.mjs {i})")
        if r.get("toy") and f"T.{r['toy']} =" not in (ROOT / "src/toys.js").read_text():
            no(f"toy {r['toy']} is not in src/toys.js")
    if not quiet:
        print("\n".join(bad) if bad else f"labs: {len(nos)} entries, all good")
    return bad


def ask(u, head_only=False):
    for _ in range(2):
        try:
            q = urllib.request.Request(u, headers={"User-Agent": UA, "Range": "bytes=0-2047"} if not head_only else {"User-Agent": UA}, method="HEAD" if head_only else "GET")
            with urllib.request.urlopen(q, timeout=25) as s:
                if "patimokkha" in s.url:
                    return 429, {}
                return s.status, {**dict((k.lower(), v) for k, v in s.headers.items()), "x-landed": s.url}
        except urllib.error.HTTPError as e:
            code = e.code, {}
            if e.code < 500 and e.code != 429:
                return code
        except (OSError, ValueError):
            code = 0, {}
    return code


def links():
    """Two misses in a row and an invention rests; it returns when its address answers."""
    old = jload(STATE / "health.json", {}).get("items", {})
    jobs = {}
    for r in registry():
        u = r.get("url") or ""
        jobs[r["id"], "url"] = (SITE + u if u and not u.startswith("http") else u)
        a = (r.get("android") or {}).get("apk") or ""
        jobs[r["id"], "apk"] = a if a.startswith("http") else ""
    # motdang.net sends a client that opens more than 20 pages a minute to the monks' rules, so its pages are asked one by one
    ours = {k: u for k, u in jobs.items() if u.startswith("https://motdang.net/") and k[1] == "url" and not u.startswith(SITE)}
    others = {k: u for k, u in jobs.items() if k not in ours}
    with cf.ThreadPoolExecutor(8) as ex:
        res = dict(zip(others, ex.map(lambda kv: ask(kv[1], kv[0][1] == "apk") if kv[1] and not kv[1].startswith(SITE) else (200, {}), others.items())))
    for k, u in ours.items():
        res[k] = ask(u)
        time.sleep(3.5)
    items, down = {}, []
    for i in sorted({k[0] for k in jobs}):
        u, a = res[i, "url"], res[i, "apk"]
        ok = u[0] in (200, 206) and a[0] == 200
        d = 0 if ok else old.get(i, {}).get("down", 0) + 1
        items[i] = {"status": u[0], "down": d}
        if a[1].get("content-length"):
            items[i]["apk_bytes"] = int(a[1]["content-length"])
        xf, csp = u[1].get("x-frame-options", ""), u[1].get("content-security-policy", "")
        fa = re.search(r"frame-ancestors([^;]*)", csp)
        items[i]["http"] = u[1].get("x-landed", "https:").startswith("http:")
        items[i]["frame"] = not (items[i]["http"] or xf or (fa and "*" not in fa[1].split() and "motdang.net" not in fa[1]))
        if not ok:
            down.append(f"{i} {u[0]}/{a[0]} ({d})")
    for r in registry():
        if r.get("android"):
            items[r["id"]]["public"] = ask(f'https://play.google.com/store/apps/details?id={r["android"]["package"]}')[0] in (200, 206)
    STATE.mkdir(exist_ok=True)
    (STATE / "health.json").write_text(json.dumps({"checked": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"), "items": items}, indent=1))
    for r in registry():
        if r.get("url") and r.get("embed") is not False and not items[r["id"]]["frame"]:
            print(f"labs: {r['id']} " + ("ends at an http address; give its https one" if items[r["id"]]["http"] else "refuses to be framed; set \"embed\": false"))
    print(f"labs: {len(items) - len(down)} answer" + (f", {len(down)} do not: " + ", ".join(down) if down else ""))


def creds():
    f = jload(pathlib.Path.home() / ".mot-dang-r2.json", {})
    acc, kid, sec = (os.environ.get(e) or f.get(k) for e, k in (("R2_ACCOUNT_ID", "accountId"), ("R2_ACCESS_KEY_ID", "accessKeyId"), ("R2_SECRET_ACCESS_KEY", "secretAccessKey")))
    if not (acc and kid and sec):
        sys.exit("labs: no R2 key on this machine (~/.mot-dang-r2.json)")
    return {**os.environ, "RCLONE_CONFIG_R2_TYPE": "s3", "RCLONE_CONFIG_R2_PROVIDER": "Cloudflare", "RCLONE_CONFIG_R2_NO_CHECK_BUCKET": "true", "RCLONE_CONFIG_R2_ACCESS_KEY_ID": kid, "RCLONE_CONFIG_R2_SECRET_ACCESS_KEY": sec, "RCLONE_CONFIG_R2_ENDPOINT": f"https://{acc}.r2.cloudflarestorage.com"}


def publish(skip_links=False):
    if not skip_links:
        links()
    build()
    shutil.copy(STATE / "health.json", OUT / "health.json") if (STATE / "health.json").exists() else None
    c = ["rclone", "copy", str(OUT), "R2:mot-dang-site/labs", "--checksum", "--fast-list", "--transfers", "12", "--stats-one-line", "--stats", "0", "-v"]
    p = subprocess.run(c, env=creds(), capture_output=True, text=True)
    if p.returncode:
        sys.exit("labs: publish failed\n" + p.stderr[-2000:])
    print(f"labs: sent {p.stderr.count('Copied (')} files, {SITE}")
    if sys.platform.startswith("linux"):   # the server speaks; a build on a laptop stays quiet
        import pulse
        pulse.run()


def events(days):
    k = pathlib.Path.home() / ".tokens/MD_FEEDBACK_KEY"
    since = (dt.datetime.now(dt.timezone.utc) - dt.timedelta(days=days)).isoformat(timespec="seconds").replace("+00:00", "Z")
    q = urllib.request.Request(f"https://mot-dang-claims.nanobotco.workers.dev/feedback-events?since={since}", headers={"x-md-key": k.read_text().strip(), "User-Agent": UA})
    ev = [e for e in json.load(urllib.request.urlopen(q, timeout=60)).get("events", []) if str(e.get("item", "")).startswith("lab:") and "selftest" not in e["item"] and "Labs self-test" not in (e.get("note") or "")]
    return sorted(ev, key=lambda e: e.get("at", ""), reverse=True)


def tally(ev):
    """Each person counts once for each thing they tapped, at their last word."""
    n, seen = {}, set()
    for e in ev:
        key = (e["item"], e.get("who") or e.get("k"))
        if not e.get("note") and key not in seen:
            seen.add(key)
            if e.get("x") == 1:
                n[e["item"][4:]] = n.get(e["item"][4:], 0) + 1
    return n


def feedback(days):
    ev = events(days)
    for e in ev:
        if e.get("note"):
            print(f'{e.get("at", "")[:16]}  {e["item"][4:]}  {" ".join(e["note"].split())}')
    for i, n in sorted(tally(ev).items(), key=lambda x: -x[1]):
        print(f"{n:4}  {i}")
    if not ev:
        print(f"labs: no reactions in {days} days")


def add(a):
    """One address or one .apk in, one invention out."""
    src, r = a.src, {}
    page = {}
    if src.startswith("http") and not src.endswith(".apk"):
        req = urllib.request.Request(src, headers={"User-Agent": UA})
        with urllib.request.urlopen(req, timeout=30) as s:
            doc = s.read(600000).decode("utf-8", "replace")
            hd = {k.lower(): v for k, v in s.headers.items()}
        for k, pat in (("title", r"<title[^>]*>(.*?)</title>"), ("desc", r'<meta[^>]+(?:name|property)="(?:og:)?description"[^>]+content="([^"]*)"')):
            m = re.search(pat, doc, re.S | re.I)
            page[k] = html.unescape(m[1]).strip() if m else ""
        blocked = bool(hd.get("x-frame-options")) or bool(re.search(r"frame-ancestors (?!\*)", hd.get("content-security-policy", "")))
        if blocked:
            a.no_embed = True
    i = a.id or re.sub(r"[^a-z0-9]+", "-", (a.name or src.rstrip("/").split("/")[-1].removesuffix(".apk")).lower()).strip("-")
    f = REG / f"{i}.json"
    r = json.loads(f.read_text()) if f.exists() else {"id": i, "no": max([x["no"] for x in registry()] or [0]) + 1, "added": str(today())}
    r["added"] = a.added or r["added"]
    r["group"] = a.group or r.get("group", "toy")
    nm, ln = r.setdefault("name", {}), r.setdefault("line", {})
    for k, v, d in (("en", a.name, page.get("title", i)), ("th", a.th, ""), ("my", a.my, "")):
        nm[k] = v or nm.get(k) or d
    for k, v, d in (("en", a.line, page.get("desc", "")), ("th", a.line_th, ""), ("my", a.line_my, "")):
        ln[k] = v or ln.get(k) or d
    r["stage"] = a.stage or r.get("stage", "play")
    apk = a.apk or (src if src.endswith(".apk") else None)
    if src.startswith("http") and not src.endswith(".apk"):
        r["url"] = src
    if a.no_embed:
        r["embed"] = False
    if apk or a.android:
        n = r.setdefault("android", {"package": "", "play": "none"})
        was = n.get("version")
        if apk and not apk.startswith("http"):
            shutil.copy(os.path.expanduser(apk), ROOT / "apk" / f"{i}.apk")
            n["apk"] = f"apk/{i}.apk"
            tools = sorted(pathlib.Path.home().glob("Library/Android/sdk/build-tools/*/aapt2")) + sorted(pathlib.Path("/opt/homebrew/share/android-commandlinetools/build-tools").glob("*/aapt2"))
            if tools:
                o = subprocess.run([tools[-1], "dump", "badging", ROOT / n["apk"]], capture_output=True, text=True).stdout
                for k, pat in (("package", r"package: name='([^']+)'"), ("version", r"versionName='([^']+)'"), ("minsdk", r"(?:minSdk|sdk)Version:'(\d+)'")):
                    m = re.search(pat, o)
                    if m:
                        n[k] = int(m[1]) if k == "minsdk" else m[1]
        elif apk:
            n["apk"] = apk
        n["package"] = a.android or n["package"]
        n["play"] = a.play or n["play"]
        n["version"] = a.version or n.get("version", "")
        if n["version"] != was or not n.get("since"):
            n["since"] = str(today())
    f.write_text(json.dumps(r, ensure_ascii=False, indent=2) + "\n")
    pic = ROOT / "posters" / f"{i}.webp"
    if (ROOT / "art" / f"{i}.svg").exists():
        subprocess.run(["node", ROOT / "tools/art.mjs", i])
    elif r.get("url") and (a.shoot or not pic.exists()):
        subprocess.run(["node", ROOT / "tools/shots.mjs", i])
    subprocess.run(["node", ROOT / "tools/cards.mjs", i])
    print(f"labs: registry/{i}.json  №{r['no']}  picture: {pic if pic.exists() else 'none yet, draw art/' + i + '.svg'}")
    mine = [b for b in check(quiet=True) if b.startswith(i + ".json")]
    print("\n".join(mine) if mine else "labs: ready to publish")


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    s = p.add_subparsers(dest="do", required=True)
    for n in ("check", "links", "build", "list"):
        s.add_parser(n)
    s.add_parser("publish").add_argument("--skip-links", action="store_true")
    s.add_parser("feedback").add_argument("--days", type=int, default=90)
    s.add_parser("report").add_argument("--days", type=int, default=7)
    a = s.add_parser("add")
    a.add_argument("src")
    for o in ("id", "name", "th", "my", "line", "line-th", "line-my", "android", "apk", "version", "added"):
        a.add_argument("--" + o)
    a.add_argument("--group", choices=["toy", "sci", "north", "tool"])
    a.add_argument("--stage", choices=["play", "soon"])
    a.add_argument("--play", choices=["none", "soon", "closed", "public"])
    a.add_argument("--no-embed", action="store_true")
    a.add_argument("--shoot", action="store_true", help="take the picture again")
    o = p.parse_args()
    if o.do == "check":
        sys.exit(bool(check()))
    if o.do == "list":
        for r in sorted(registry(), key=lambda r: r["no"]):
            print(f'{r["no"]:3} {r["id"]:20} {r["group"]:6} {r["stage"]:5} {r["added"]}  {r["name"]["en"]}')
    if o.do == "links":
        links()
    if o.do == "build":
        build()
    if o.do == "publish":
        publish(o.skip_links)
    if o.do == "feedback":
        feedback(o.days)
    if o.do == "report":
        import pulse
        print(pulse.report(o.days))
    if o.do == "add":
        add(o)


if __name__ == "__main__":
    main()
