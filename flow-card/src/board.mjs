// board.mjs — the leaderboard. One list for each corridor and test, the model's own counts only.
// A timing is scored here, never taken from the sender: mean hours saved over three fixed sets of arrivals,
// and it goes on the list only if no group's face frowns on any of them. No names: a player is a picture and a number.
import { solve } from './flow.mjs'

export const SEEDS = [42, 7, 2026], KEEP = 20, FACES = 10
const pad = (n) => String(n).padStart(2, '0')
const memo = new Map()

/** [gA,gB,gC,offB,offC] → 'gA.gB.gC.offB.offC' or null */
export function plan(p) {
  if (!Array.isArray(p) || p.length !== 5 || !p.every(Number.isInteger)) return null
  if (!p.slice(0, 3).every((g) => g >= 36 && g <= 72 && g % 2 === 0) || !p.slice(3).every((o) => o >= 0 && o <= 109)) return null
  return p.slice(0, 3).map(pad).concat(p.slice(3)).join('.')
}

/** mean hours saved and whether any group frowned, for goal 4 with a plan or goals 5 to 9 */
export function score(site, ev, goal, pl) {
  const k = [site, ev, goal, pl].join('|')
  if (memo.has(k)) return memo.get(k)
  let sum = 0, clean = true
  for (const seed of SEEDS) {
    const r = solve([site, ev, goal, seed, 0].join('-') + (pl ? '-' + pl : ''))
    if (!r) return null
    sum += r.gain
    if (r.v === 1 || r.v === 2) clean = false
  }
  const out = { score: Math.round(sum / SEEDS.length * 100) / 100, clean }
  if (memo.size < 2000) memo.set(k, out)
  return out
}

const ok = (site, ev) => Number.isInteger(site) && site >= 0 && site <= 3 && Number.isInteger(ev) && ev >= 0 && ev <= 5

export async function read(kv, site, ev) {
  if (!ok(site, ev)) return null
  const top = JSON.parse((await kv.get(`b:${site}-${ev}`)) || '[]')
  const house = [5, 6, 7, 8, 9].map((g) => ({ idea: g - 5, ...score(site, ev, g, '') }))
  return { site, test: ev, seeds: SEEDS, top, house }
}

export async function post(kv, b, now = Date.now()) {
  const site = Number(b?.site), ev = Number(b?.test), pl = plan(b?.plan), a = Number(b?.face), n = Number(b?.number)
  if (!ok(site, ev) || !pl || !Number.isInteger(a) || a < 0 || a >= FACES || !Number.isInteger(n) || n < 0 || n > 99) return { ok: false, why: 'input' }
  const s = score(site, ev, 4, pl)
  if (!s) return { ok: false, why: 'input' }
  if (!s.clean) return { ok: false, why: 'frown', score: s.score }
  if (s.score <= 0) return { ok: false, why: 'low', score: s.score }
  const key = `b:${site}-${ev}`, top = JSON.parse((await kv.get(key)) || '[]')
  const had = top.findIndex((x) => x.p === pl)
  if (had >= 0) return { ok: true, rank: had + 1, score: s.score, first: false, top }
  top.push({ p: pl, s: s.score, a, n, t: now })
  top.sort((x, y) => y.s - x.s || x.t - y.t)
  const rank = top.findIndex((x) => x.p === pl) + 1
  if (rank > KEEP) return { ok: true, rank: 0, score: s.score, first: true, top: top.slice(0, KEEP) }
  await kv.put(key, JSON.stringify(top.slice(0, KEEP)))
  return { ok: true, rank, score: s.score, first: true, top: top.slice(0, KEEP) }
}
