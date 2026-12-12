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
| `android` | `package`, `version`, `minsdk`, `apk` (a path here or an address), `play`: `none` `soon` `closed` `public` |

## Android tests

Every tester is in one Google Group: `motdang-labs@googlegroups.com`. A new app on closed testing:

1. Play Console → the app → Closed testing → Testers → Google Groups → add the address → Save.
2. Publishing overview → Submit for review.
3. In the entry: `"play": "closed"`, with `"open": false` until Google has approved it.

Its page then shows the three steps (key, join, install), and it appears on `/labs/key/`. `"play": "public"` turns that into a plain Google Play button. `labs.json` → `group.live` switches the key on.

## What people said

`python3 tools/labs.py feedback` prints notes and a tally of Love it / Boring / Confusing / Broken per invention. Items are `lab:<id>` for notes and `lab:<id>:love` and so on for taps. A link ending `?via=word` writes `via=word` beside each reaction that visitor leaves, for a campaign or a referral.

## What runs by itself

On `motdang-server`: every five minutes a new commit on `main` is published, and once a day every address is asked if it answers. Two misses in a row and the invention leaves the index; it returns when its address answers. `https://motdang.net/labs/health.json` has the last check, `https://motdang.net/labs/registry.json` has the list.

Everything is a static file behind motdang.net's own bot gate. Shelves are buttons in the page, so there are no filter addresses to crawl.

## A working thumbnail

`T.<name> = function (g, W, H)` in `src/toys.js`, 240×180, gives back `f(t, dt)` to draw and `d`, `m`, `u` for press, drag and let go. Put the name in the entry's `toy`. Thumbnails off screen are asleep.
