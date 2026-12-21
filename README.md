# Open OPTCG

A deterministic, rules-accurate engine for the One Piece Card Game and an efficient AI opponent built on top of it.

Free, open source, and designed so any simulator can plug into the engine or the AI.

## Play Against the AI

Choose where you want to play:

1. **OPTCGSim** — Run our local bridge against OPTCGSim's **Solo V Self** mode:
   - Grab the `bridge-v*` bundle for your OS from [Releases](https://github.com/daavoo/open-optcg/releases) (or run `pnpm bridge:play` from a checkout).
   - Launch it to install the BepInEx plugin, start the local bridge, and open OPTCGSim, then start a **Solo V Self** match.
   - Full guide: [tools/optcgsim/README.md](tools/optcgsim/README.md).
2. **Open OPTCG (open-source web app)** — **<https://daavoo.github.io/open-optcg/>**. Zero install, no account, no server — runs the rules engine and learned AI completely on your machine.

> [!TIP]
> In the open-source web app, you can download the HTML (`Save page as` in your browser) and play offline. The learned opponent is fetched by the hosted page after it loads and kept in your browser, so a saved copy falls back to the hand-written rules agent; `pnpm web:build` from a checkout makes one file that carries the learned model too.

## Engine & AI Architecture

- **Rules kernel (`packages/engine-core`)**: A deterministic state machine that owns legality, timing windows, triggers, and replay. Every game replays from its seed and action list. Any simulator or client is welcome to build on top of it or connect via [`tools/table-bridge/`](tools/table-bridge/).
- **Efficient AI (`packages/agents`)**: A compact learned scorer (`CompactScorerAgent`) trained over the engine, fast enough to run directly in the browser or behind a local simulator bridge.

## Found a bug?

1. Click **Export trace** inside the game's buttons bar. It captures the exact game.
2. [Open an issue](https://github.com/daavoo/open-optcg/issues/new/choose) and
   attach it, explaining what went wrong.
3. If you know how to code and/or how to use a coding an agent, go for the fix and send a Pull Request.

## Why this exists

> TLDR: Because I can build it and it's fun to build.

I love the in-person experience of playing the One Piece Card Game.
I do not want to replace it with an online alternative (there a lot of other games that are designed and distributed for online audiences).

However, sometimes it's hard to find a local tournament that matches your schedule and/or displacement options.
As someone who likes the game, there is an obvious need for having a way to test new decks and/or cards, practice your deck, and overall enjoy the game beyond the local tournaments.

_Any_ (happy to be proved wrong and be pointend to a project that I've missed) existing option I could find either:

- is _closed_ source.
- requires every new version to be downloaded and installed.
- is oriented towards human-vs-human online and/or doesn't support playing against AI.

> I totally understand why someone (actually lots of people) could be completely fine with the 3 items above and those are just issues for me.

So I build this open source alternative that:

- Focuses on practicing against AI.
  The intention is NOT to replace the human-vs-human experience of the original game
  with an online replica.
- Can be collectively improved and expanded.

## License and trademarks

The code here is MIT licensed. See [LICENSE](LICENSE).

Open OPTCG is an unofficial, non-commercial fan project, not affiliated with or
endorsed by Bandai Namco Entertainment or any rights holder.

One Piece Card Game trademarks, card text and artwork belong to their owners and are not covered by that license.

This repository, the hosted app and the releases contain no card
art and no printed card text.
