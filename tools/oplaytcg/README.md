# OPlayTCG adapter

Lets the learned model play [OPlayTCG](https://oplaytcg.com/play)'s AI, or
suggest moves to a person playing there, through the shared table bridge
(`tools/table-bridge/`). Built with the OPlayTCG operators' permission.

```
oplaytcg.com (signed-in page, Playwright)        this adapter                 table-bridge
  match socket ── state frames ──────────────►  table.ts: state → TableSnapshot ─► decide.ts
  match socket ◄─ intent frames ─────────────   table.ts: SimMove → intent      ◄─ SimMove
```

OPlayTCG runs its rules on its own server. The page is kept because the
match ticket is issued to the signed-in page; its socket is tapped before
the client loads (`page.ts`) so every frame reaches `OplaySession`
(`session.ts`), which answers the decisions that are this seat's.

```sh
pnpm oplaytcg:login                     # sign in once; the browser profile keeps it
pnpm oplaytcg:login --har export.har    # or take the session from a HAR export
pnpm oplaytcg:play --levels normal,hard,expert --games 2
pnpm oplaytcg:play --assist             # you play; the model's pick shows in a banner
```

`play` uses the newest `model-*` release and, by default, one deck per deck
adapter in it, saving each list to the account through the deck builder the
first time (`decks.json` in the profile remembers it). OPlayTCG's AI decks are
read off its CPU setup page; one with a card this engine lacks is played once,
conceded, and skipped from then on. Each game is written to
`analysis/oplaytcg/<run>/` with a `results.jsonl` row and a `summary.json`.

The window is always shown: Cloudflare, in front of the site, refuses a
headless browser. The preset AI speed is `instant` with the shortest
animations, set through the client's own settings.

## The protocol, as read off the client

- `wss://coliseum.oplaytcg.com/cpu/`. The client sends `{t:"cpu", ticket, sig}`,
  the server answers `welcome` (match id, seat, card stats) and then one
  `state` per change: the whole engine state as the seat may see it (hidden
  cards are `"code":"hidden"`) with typed `events`, and `offers.facts`, each
  card's current power and cost. The client acknowledges each with `cpuReady`.
- A move is `{t:"intent", intent:{type, player, ...}, reqId}`; the server
  answers with the next `state` or `{t:"reject", reqId, reason, code}`.
- Whose decision a state waits on is the client's own `pendingDecision`:
  setup first, then the first set field of `PENDING_KINDS` (`protocol.ts`), then
  the battle's block and Counter steps, then the main phase.

## Where it is fragile

Nothing here is published by OPlayTCG. A renamed field breaks it, and the
game logs name the frame. A pending the adapter reads wrong is refused by the
server, asked again with the refused move withheld, and after three refusals
declined (`fallbackIntent`); the counts are in each game's result.

Assist mode follows games against the AI only (the `/cpu/` socket).
