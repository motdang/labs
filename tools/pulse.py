#!/usr/bin/env python3
"""pulse.py: what the server does after a publish, with nobody asking.

    announce   a new invention, or an app that wants a tester, goes to Discord once
    count      yesterday's people (pages opened in a browser that ran the page) and yesterday's machines, kept apart
    archive    a dated copy at the Internet Archive for inventions that lack one, three a day
    report     Mondays to Discord; any time with  python3 tools/labs.py report --days 7

Memory is state/pulse.json, state/announced.json and state/archive.json. Only the server posts.
"""
import datetime as dt, json, pathlib, re, time, urllib.error, urllib.parse, urllib.request
import labs

TOK = pathlib.Path.home() / ".tokens"
# programs that say what they are; anything else that asks for a page without running it is counted as "other programs"
NAMED = r"bot\b|bot/|crawl|spider|externalagent|externalhit|ChatGPT|Claude|Perplexity|curl|wget|python|Go-http|okhttp|axios|java/|node|preview|monitor|headless"
TESTS = r"MotDangLabs"


def token(n):
    try:
        return (TOK / n).read_text().strip()
    except OSError:
        return ""


def call(u, body=None, head=None, wait=60):
    q = urllib.request.Request(u, data=json.dumps(body).encode() if body is not None else None, headers={"content-type": "application/json", "User-Agent": "MotDangLabs/1 (+https://motdang.net/labs/)", **(head or {})})
    with urllib.request.urlopen(q, timeout=wait) as s:
        t = s.read()
    return json.loads(t) if t.strip() else {}


def gql(query, v):
    r = call("https://api.cloudflare.com/client/v4/graphql", {"query": query, "variables": v}, {"Authorization": "Bearer " + token("CLOUDFLARE_API_TOKEN")})
    if r.get("errors"):
        raise ValueError(str(r["errors"])[:200])
    return r["data"]["viewer"]


def page_of(path):
    m = re.fullmatch(r"/labs/(?:([a-z0-9-]+)/(?:index\.html)?)?", path or "")
    return None if not m else m[1] or "front"


def count(day):
    """{people: {page: n}, named: {program: n}, other: n} for one UTC day."""
    d = day.isoformat()
    a = gql('query($a:String!,$d:Date!){viewer{accounts(filter:{accountTag:$a}){r:rumPageloadEventsAdaptiveGroups(limit:2000,filter:{date:$d,requestHost:"motdang.net",requestPath_like:"/labs/%",bot:0}){count dimensions{requestPath}}}}}', {"a": token("CLOUDFLARE_ACCOUNT_ID"), "d": d})
    people = {}
    for x in a["accounts"][0]["r"]:
        p = page_of(x["dimensions"]["requestPath"])
        if p:
            people[p] = people.get(p, 0) + x["count"]
    z = call("https://api.cloudflare.com/client/v4/zones?name=motdang.net", head={"Authorization": "Bearer " + token("CLOUDFLARE_API_TOKEN")})["result"][0]["id"]
    g = gql('query($z:String!,$s:Time!,$u:Time!){viewer{zones(filter:{zoneTag:$z}){h:httpRequestsAdaptiveGroups(limit:5000,orderBy:[count_DESC],filter:{datetime_geq:$s,datetime_lt:$u,clientRequestPath_like:"/labs/%"}){count dimensions{userAgent clientRequestPath}}}}}',
            {"z": z, "s": f"{d}T00:00:00Z", "u": f"{day + dt.timedelta(days=1)}T00:00:00Z"})
    named, rest = {}, 0
    for x in g["zones"][0]["h"]:
        ua, p = x["dimensions"]["userAgent"], page_of(x["dimensions"]["clientRequestPath"])
        if not p or re.search(TESTS, ua):
            continue
        if re.search(NAMED, ua, re.I) or not ua:
            m = re.search(r"([\w.-]*(?:bot|crawler|spider|externalagent|externalhit|ChatGPT-User|Claude-User|Perplexity-User)[\w-]*)", ua, re.I) or re.match(r"([\w.-]+)", ua)
            k = m[1] if m else "no name"
            named[k] = named.get(k, 0) + x["count"]
        else:
            rest += x["count"]
    return {"people": people, "named": named, "other": max(0, rest - sum(people.values()))}


def collect(back=6):
    f = labs.STATE / "pulse.json"
    days = labs.jload(f, {})
    t = dt.datetime.now(dt.timezone.utc).date()
    for k in range(back, 0, -1):
        d = t - dt.timedelta(days=k)
        if d.isoformat() in days or d < dt.date(2026, 12, 13):   # the first days were mostly our own testing
            continue
        try:
            days[d.isoformat()] = count(d)
        except (OSError, ValueError, KeyError, IndexError, TypeError) as e:
            print(f"labs: no count for {d}: {str(e)[:160]}")
    f.write_text(json.dumps(days, indent=1))
    return days


def top(d, n=5):
    return ", ".join(f"{k} {v}" for k, v in sorted(d.items(), key=lambda x: -x[1])[:n])


def report(days=7):
    """People first. A machine's visit is never added to a person's."""
    names = {r["id"]: r["name"]["en"] for r in labs.registry()}
    names.update(front="the front page", key="the key", shop="Take one home", record="the record", back="the back room")
    kept = labs.jload(labs.STATE / "pulse.json", {})
    use = [kept[d] for d in sorted(kept)[-days:]]
    people, named, other = {}, {}, 0
    for d in use:
        for k, v in d["people"].items():
            people[names.get(k, k)] = people.get(names.get(k, k), 0) + v
        for k, v in d["named"].items():
            named[k] = named.get(k, 0) + v
        other += d["other"]
    ev = labs.events(days)
    n = labs.tally(ev)
    by = {}
    for k, v in n.items():
        i, _, tap = k.partition(":")
        by.setdefault(tap, {})
        by[tap][names.get(i, i)] = by[tap].get(names.get(i, i), 0) + v
    came = {}
    for e in ev:
        m = re.search(r"via=([\w.-]+)", e.get("page") or "")
        if m and e["item"] in ("lab:in", "lab:key:take") or m and e["item"].endswith((":ask", ":buy")):
            came.setdefault(m[1], set()).add(e.get("who"))
    notes = [e for e in ev if e.get("note")]
    out = [f"**Mot Dang Labs, {len(use)} days**", f"People opened {sum(people.values())} pages" + (f": {top(people, 6)}" if people else "")]
    for tap, w in (("love", "Love it"), ("want", "I want this"), ("confusing", "Confusing"), ("broken", "Broken"), ("boring", "Boring"), ("buy", "Went to buy"), ("ask", "Asked us")):
        if by.get(tap):
            out.append(f"{w}: {top(by[tap], 6)}")
    if came:
        out.append("Came by a link: " + top({k: len(v) for k, v in came.items()}, 8))
    for e in notes[:8]:
        out.append(f'“{" ".join(e["note"].split())[:220]}” {names.get(e["item"][4:], e["item"][4:])}')
    out.append(f"Machines, counted apart: {sum(named.values())} by name" + (f" ({top(named, 6)})" if named else "") + f", {other} more without one")
    return "\n".join(out)


def say(hook, text):
    u = token(hook)
    if u:
        call(u, {"content": text[:1950], "username": "Mot Dang Labs", "allowed_mentions": {"parse": []}, "flags": 4})


def announce():
    f = labs.STATE / "announced.json"
    rs = [r for r in labs.registry() if not labs.early(r)]
    seen = labs.jload(f, None)
    if seen is None:   # everything on the shelf when this began
        seen = {"inventions": [r["id"] for r in rs if r["no"] <= 89], "apps": {r["id"]: [labs.android_states(r)[0], r["android"].get("version")] for r in rs if r.get("android") and r["id"] != "hongnam" and labs.android_states(r)}}
    new = [r for r in sorted(rs, key=lambda r: r["no"]) if r["id"] not in seen["inventions"]]
    if new:
        say("DISCORD_WH_ANNOUNCEMENTS", "**New in the lab**\n" + "\n".join(f'№{r["no"]} {r["name"]["en"]} · {r["name"]["th"]}\n{r["line"]["th"]}\n<{labs.SITE}{r["id"]}/?via=discord>' for r in new[:8]) + (f"\n+{len(new) - 8}" if len(new) > 8 else ""))
        seen["inventions"] += [r["id"] for r in new]
        f.write_text(json.dumps(seen, indent=1))
    health = labs.jload(labs.STATE / "health.json", {}).get("items", {})
    for r in rs:
        if not r.get("android"):
            continue
        if health.get(r["id"], {}).get("public"):
            r["android"]["play"] = "public"
        st = labs.android_states(r)
        now = [st[0], r["android"].get("version")] if st else None
        if not now or seen["apps"].get(r["id"]) == now:
            continue
        w, t = labs.STATE_WORDS[st[0]], r["android"].get("try") or r["line"]
        say("DISCORD_WH_APP_AND_SITE", f'**{r["name"]["en"]} {now[1] or ""}** · {w[0]} · {w[1]}\n{t["th"]}\n{t["en"]}\n<{labs.SITE}{r["id"]}/?via=discord#app>')
        seen["apps"][r["id"]] = now
        f.write_text(json.dumps(seen, indent=1))
    f.write_text(json.dumps(seen, indent=1))


def archive(most=3, seconds=75):
    """A copy with somebody else's date on it. Other sites wait for this publish to end, so it has a clock."""
    f = labs.STATE / "archive.json"
    have, asked, end = labs.jload(f, {}), 0, time.time() + seconds
    for r in sorted(labs.registry(), key=lambda r: r["no"], reverse=True):
        u = r.get("url") or ""
        if r["id"] in have or not u.startswith("https://") or labs.early(r) or asked >= most:
            continue
        if time.time() > end:
            break
        try:
            c = (call("https://archive.org/wayback/available?url=" + urllib.parse.quote(u, safe=""), wait=12).get("archived_snapshots") or {}).get("closest")
            if c and c.get("available"):
                have[r["id"]] = c["url"].replace("http://", "https://", 1)
            elif "motdang.net" not in u:   # our own gate keeps the archive's reader out
                asked += 1
                urllib.request.urlopen(urllib.request.Request("https://web.archive.org/save/" + u, headers={"User-Agent": labs.UA}), timeout=25).close()
            time.sleep(1.5)
        except (OSError, ValueError):
            continue
        f.write_text(json.dumps(have, indent=1))
    f.write_text(json.dumps(have, indent=1))


def run():
    """After each publish; the once-a-day part looks at the date it last ran."""
    def safe(fn, *a):
        try:
            return fn(*a)
        except Exception as e:   # a quiet Discord or a slow archive never stops a publish
            print(f"labs: {fn.__name__}: {type(e).__name__} {str(e)[:160]}")
    labs.STATE.mkdir(exist_ok=True)
    safe(announce)
    f, now = labs.STATE / "daily.json", dt.datetime.now(dt.timezone.utc)
    last, day = labs.jload(f, {}), now.date().isoformat()
    if last.get("day") != day:
        safe(collect)
        safe(archive)
        last["day"] = day
    local = now + dt.timedelta(hours=7)
    week = "{}-{}".format(*local.isocalendar()[:2])
    if last.get("week", week if local.weekday() else "") != week:   # the first run in Chiang Mai's Monday, or after it
        r = safe(report, 7)
        if r:
            safe(say, "DISCORD_WH_APP_AND_SITE", r)
        last["week"] = week
    last.setdefault("week", week)
    f.write_text(json.dumps(last))
