labs-flow-card

A Flow 03 share link's own preview picture, from a Cloudflare Worker on motdang.net/labs/f/*.

  motdang.net/labs/f/<code>       a page with the preview tags; a browser then opens Flow 03 at that plan
  motdang.net/labs/f/<code>.png   the 1200×630 card for that plan, cached at the edge for a week
  motdang.net/labs/f/<code>.json  the result for that code, for scripts and AI agents (add it to play/flow-03/llms.txt once this is deployed)

  src/flow.mjs     the model and the app's result code. Made by cm-flow-observatory/invention/flow3b/card.py; change the sources there.
  src/page.mjs     the share page and the address check
  src/worker.mjs   the Worker: resvg draws the card
  src/board.mjs    the leaderboard: scores a timing itself on three seeds; rows in KV (binding BOARD); a player is a picture and a number
  test.mjs         node test.mjs → codes, tags, and a card for each verdict in out/

  cfdeploy .       deploy

Fonts in fonts/ are Prompt, from Google Fonts under the SIL Open Font License 1.1 (fonts/OFL.txt). resvg-wasm is MPL-2.0.

Deployed with cfdeploy . --token to labs-flow-card.nanobotco.workers.dev while the motdang.net route in wrangler.toml is commented out. With a renewed wrangler login: restore the route, cfdeploy ., then point link() and API in the page at motdang.net/labs/f/.
