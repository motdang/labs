# Put this in Labs

`motdang.net/labs/` is built from this repository. One invention = one file, `registry/<id>.json`. A merge to `main` goes live within about five minutes.

## The one instruction

NaN says "Put this in Labs" about a page, an app or a folder. Then:

1. Address or APK in, entry out:

   ```
   python3 tools/labs.py add https://example.org/thing/ \
     --name "Thing" --th "ชื่อไทย" --my "မြန်မာအမည်" \
     --line "What it does, in one breath." --line-th "…" --line-my "…" \
     --group toy
   ```

   `add` numbers it, takes its picture at phone size, draws its share card, finds out if it can play inside a frame, and for an `.apk` file reads the package name, version and oldest Android.
2. Look at `posters/<id>.webp`. A dull picture: set `"shot"` in the entry (see the top of `tools/shots.mjs`) and run `node tools/shots.mjs <id>`, or draw `art/<id>.svg` (480×360) and run `node tools/art.mjs <id>`. Then `node tools/cards.mjs <id>`.
3. `python3 tools/labs.py check && python3 tools/labs.py build`
4. Commit, push, merge by pull request. On NaN's Mac: `~/.claude/bin/pr-push . "Labs: Thing"`.
5. Open `https://motdang.net/labs/<id>/` at phone size and play with it.

A page that has no address yet goes in `play/<id>/index.html` with `"url": "play/<id>/"`.

## An entry

| field | |
|---|---|
| `id`, `no` | file name and specimen number |
| `group` | `toy` `sci` `north` `tool` |
| `name`, `line` | `en`, `th`, `my`. The line is short, dry and about the thing |
| `url` | where it plays |
| `stage` | `play`, or `soon` for one still on the bench (gets an "I want this" button) |
| `added` | date; the New label lasts 14 days |
| `pin` | 1, 2, 3… puts it first |
| `toy` | a working thumbnail from `src/toys.js` |
| `embed` | `false` when the page opens on its own |
| `note` | one fact a player needs, `en` `th` `my` |
| `android` | `package`, `version`, `minsdk`, `apk` (a path here or an address), `play`: `none` `soon` `closed` `public`, `since` (date of this version), `try` (one thing for a tester to do, `en` `th` `my`). Two entries cannot share a `package` |
| `trade` | puts it in `/labs/shop/`: `rank`, `for` (who it is for), `offers` |
| `by`, `with` | who invented it, when it is not Nan Peacock, and who built it alongside |
| `licence`, `doi`, `repo` | shown on its page and in the record |
| `early` | a date; until then only key holders see it, in the back room |

An offer has `n` (`en` `th` `my`) and one of: `card` + `opt`, a Hongdam buy card and option, whose price is read from hongdam.net at every build; `url`; or `ask` (`buy` `licence` `commission` `resell`) with an optional `price`. Asking opens a form that goes to Hongdam's `/api/contact`, which makes a Team Wheel ticket and a mail.

## Android tests

Every tester is in one Google Group: `motdang-labs@googlegroups.com`. A new app on closed testing:

1. Play Console → the app → Closed testing → Testers → Google Groups → add the address → Save.
2. Publishing overview → Submit for review.
3. In the entry: `"play": "closed"`, and `"open": true` once Google has approved it.

| shown | entry |
|---|---|
| Download | has an `apk` |
| Test opening | `"play": "soon"`, or `closed` without `"open": true` |
| Testing now | `"play": "closed", "open": true`. The page gives the three steps: key, join, install |
| On Google Play | found by the daily check, or `"play": "public"` |

`/labs/key/` lists what wants a tester now, what opens next, and what that phone has tried. A new `version` brings an app back to the top for people who tried the old one. `labs.json` → `group.live` switches the key on.

## What people said

`python3 tools/labs.py feedback` prints notes and a tally of Love it / Boring / Confusing / Broken per invention. Items are `lab:<id>` for notes and `lab:<id>:love` and so on for taps. A link ending `?via=word` writes `via=word` beside each reaction that visitor leaves, and follows them to Hongdam's orders and requests as `labs.word`. A key holder's Share button adds their own number, `?via=ant-4821`. `:buy` and `:ask` are taps on a price and requests sent.

`python3 tools/labs.py report` counts people and machines apart: people from Cloudflare's page counter, which needs a browser that runs the page, and machines from the server's own log.

## What runs by itself

On `motdang-server`: every five minutes a new commit on `main` is published, and once a day every address is asked if it answers. Two misses in a row and the invention leaves the index; it returns when its address answers. `https://motdang.net/labs/health.json` has the last check, `https://motdang.net/labs/registry.json` has the list.

After a publish the server also runs `tools/pulse.py`: a new invention goes to #announcements once, an app that wants a tester goes to #app-and-site once for each version or state, yesterday's visits are counted, and up to three inventions a day get a copy at the Internet Archive. The week's report goes to #app-and-site on Monday.

`test/look.mjs` photographs the built pages before publishing. `test/live.mjs` plays the published site; it names itself in its browser string and blocks the visit counter.

Everything is a static file behind motdang.net's own bot gate. Shelves are buttons in the page, so there are no filter addresses to crawl.

## A working thumbnail

`T.<name> = function (g, W, H)` in `src/toys.js`, 240×180, gives back `f(t, dt)` to draw and `d`, `m`, `u` for press, drag and let go. Put the name in the entry's `toy`. Thumbnails off screen are asleep.
