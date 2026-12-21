# Learned Opponent (`CompactScorer`)

The learned opponent is a small neural network that looks at a game position and
scores every legal move in one pass. It only ever chooses from the engine's
`legalActions`, so it can never make an illegal move, and it only reads what
`observe()` exposes, so it never sees hidden information.

Training runs locally on Apple silicon with
[MLX](https://github.com/ml-explore/mlx). In play, the exported model runs
directly in the browser, in Node (`open-optcg-model`), or behind a local
simulator bridge (`tools/table-bridge/`).

## Architecture

```
engine (Node or browser)                      CompactScorer (~4.6M params)
  observe() ──► scorer/compact.ts             1 global token + visible card tokens
  legalActions    numeric tokens (v9)  ──►    4-layer transformer (d=256, 8 heads)
  − dominated     + option pointers           ──► 1 logit per move + win estimate
    (dominance.ts)
```

- **Numeric encoding (`packages/agents/src/scorer/compact.ts`, `COMPACT_VERSION = 9`)**:
  Every decision is turned directly into fixed-width numeric vectors:
  - 1 global token (turn, phase, life, DON!!, leader info, battle state).
  - 1 token per visible card (zone, power, cost, rested/active, attached DON!!,
    keywords), plus 2 summary tokens for unseen cards in each deck/hand.
  - 1 token per legal action, pointing at the card token(s) it acts on.
  - No positional encodings: reordering cards or legal actions does not change
    the output.
  - Checkpoints and exported packs record `COMPACT_VERSION` and refuse to load
    if the encoding version does not match.
- **Card representations (`sys1/card_vectors.py`, `sys1/compact.py`)**:
  Each card starts as a frozen 512-d vector from `jhu-clsp/ettin-encoder-68m`
  encoded from its card facts (plus local printed text when available) and stored
  in `card_vectors.npy` beside the checkpoint. The model trains a linear
  projection (`512 → 256`) on top. At export (`sys1/export_compact.py`), the
  projected vectors are baked into a plain lookup table so the exported model
  needs no text encoder and ships zero printed card text (~12 MB float16 pack).
- **Dominated moves (`packages/agents/src/scorer/dominance.ts`)**:
  Provably worse-than-pass moves (doomed attacks that trigger nothing, and
  Character Counters that cannot save the battle even combined) are removed
  before the model sees the list, in both training and play.
- **Runtime (`packages/agents/src/scorer/compact-model.ts`)**:
  Runs the same forward pass in TypeScript/WebGPU. `ml/bridge/parity-compact.ts`
  verifies exact move agreement against MLX before shipping.

## Setup

```sh
cd ml
uv venv --python 3.12 .venv && uv sync --all-groups
cd .. && pnpm exec tsx ml/bridge/cards.ts   # exports card facts to ml/data/cards.json
```

`ml/data/`, `ml/checkpoints/`, and `ml/.venv` are gitignored. Run one GPU
training job at a time so MLX does not contend for unified memory.

## Training Cycle (Adapters → Generalist)

The model improves in a two-stage cycle: specialize on target Leaders with small
LoRA adapters, then distill those adapters into the next generalist base model.

### 1. Adding new cards (when sets are added)

Rebuild card facts and vectors, then extend the base checkpoint's card table so
new cards get initialized rows while existing weights stay intact:

```sh
pnpm exec tsx ml/bridge/cards.ts
cd ml
.venv/bin/python -m sys1.card_vectors data/card_vectors.npy
# Note: grow_cards only applies to legacy card.weight checkpoints; card_vectors
# checkpoints rebuild embeddings directly from data/card_vectors.npy.
```

### 2. Deck adapters (LoRA)

Freeze the base model and train small LoRA adapters (~303k params each) on
specific Leaders (`--lora 16 --lora-alpha 32`). Adapters can train solo
(`--pilot-decks <deck>`) or co-train as a group (`--rivals`):

```sh
.venv/bin/python -m sys1.compact_ppo \
  --init checkpoints/<base> --out checkpoints/<adapters> \
  --lora 16 --lora-alpha 32 --rivals <deck1> <deck2> ... \
  --iterations 40 --lr 4e-4 --lr-final 4e-5 \
  --rules 0.1 --league 0.7 --variant-share 0.5
```

Export an adapter for the app (~812 KB each):

```sh
.venv/bin/python -m sys1.export_adapter checkpoints/<adapter>/final \
  checkpoints/scorer-adapter-<deck>.json \
  --deck "<deck id>" --base checkpoints/<base>
```

### 3. Generalist PPO (kickstarted by adapters)

Train the full model across all decks while kickstarting from the adapters
(`--teacher ... --kick 1.0 --kick-final 0.0`). Teacher logits are scored in
batches once per iteration with LoRA weights merged, and skipped once `--kick`
reaches zero:

```sh
.venv/bin/python -m sys1.compact_ppo \
  --init checkpoints/<init> --out checkpoints/<run> \
  --teacher <deck1>=checkpoints/<adapter1>/final ... \
  --kick 1.0 --kick-final 0.0 \
  --iterations 40 --lr 3e-5 --lr-final 5e-6 \
  --aux-hidden 0.1 --mirror 0.15 --deck-norm \
  --variant-share 0.5 --schedule 2
```

- `--schedule N` cycles through every ordered deck pairing at least `N` times in
  shuffled order instead of random draws.
- `--aux-hidden` adds an auxiliary prediction head for hidden cards to improve
  internal representations.
- The next iteration's games play on a collector thread while the update
  trains, under a snapshot of the weights from before it, so a decision is
  one version older when trained on; decisions up to `MAX_STALENESS` (2)
  versions behind are trained on.

### Stopping and resuming

Send `SIGTERM` (`kill <pid>`) or press `Ctrl-C`. `compact_ppo` finishes the
current iteration, saves `<out>/resume` (weights, optimizer state, RNG, league,
and schedule position), and exits cleanly. Run the exact same command again
(append logs with `>>`) to continue. Changing run-defining flags (`RESUME_ARGS`)
is refused so schedules cannot drift mid-run.

## Evaluating and Shipping

Before shipping a new generalist checkpoint:

1. **Pick and verify the checkpoint**:
   - Head-to-head vs previous release (`sys1.evaluate --against`, 4k–8k paired
     games) and vs an older anchor checkpoint to verify real progress without
     drift.
   - Paired piloting (`sys1.piloting`) on the meta field and on untaught
     selectable decks to confirm generalization.
2. **Export and check browser parity**:
   ```sh
   .venv/bin/python -m sys1.export_compact checkpoints/<run>/best \
     checkpoints/<run>-scorer-model.json
   pnpm exec tsx ml/bridge/parity-compact.ts checkpoints/<run>-scorer-model.json \
     checkpoints/<run>-parity.json [scorer-adapter-<deck>.json]
   ```
   `export_compact` writes both `<run>-scorer-model.json` and
   `<run>-deck-standings.json` (pass `--standings-games 0` to skip standings).
   Parity should report exact move agreement across all sampled positions.
3. **Measure deck standings and best builds**:
   - `sys1.deck_standings`: win rate of every selectable deck piloting both
     seats. The web app uses `deck-standings.json` to sort its Community shelf.
   - `sys1.best_variants`: compares each Leader's shipped list against its
     tournament variants on identical seeds to flag stronger lists to promote.
4. **Test locally**:
   ```sh
   cp checkpoints/<run>-scorer-model.json packages/web/src/scorer-model.json
   cp checkpoints/<run>-deck-standings.json packages/web/src/deck-standings.json
   pnpm web:build
   ```
   Or run `pnpm model:fetch` to pull the latest published release instead.
5. **Publish a GitHub release**:
   Releases tagged `model-*` carry `scorer-model.json`, `deck-standings.json`,
   and any `scorer-adapter-<deck>.json` files. Publishing a new release
   automatically triggers `.github/workflows/pages.yml` to redeploy the hosted
   app with `--external-model` (cached in browser Cache Storage by hash).
   ```sh
   mkdir -p /tmp/model
   cp checkpoints/<run>-scorer-model.json /tmp/model/scorer-model.json
   cp checkpoints/<run>-deck-standings.json /tmp/model/deck-standings.json
   gh release create model-<run> /tmp/model/scorer-model.json /tmp/model/deck-standings.json \
     --title "Learned model: <run>" --notes "..."
   ```
   If you add or replace assets on an existing release with `gh release upload`,
   trigger the deploy manually: `gh workflow run pages.yml`.

## Key Tools

| Command                    | Purpose                                                           |
| -------------------------- | ----------------------------------------------------------------- |
| `sys1.compact_ppo`         | Train generalist models and LoRA deck adapters                    |
| `sys1.card_vectors`        | Compute frozen Ettin-68M card vectors (`card_vectors.npy`)        |
| `sys1.grow_cards`          | Extend a checkpoint's card table after adding new sets            |
| `sys1.evaluate`            | Paired win rate vs rules agents or `--against` another checkpoint |
| `sys1.piloting`            | Paired piloting comparison across meta or untaught decks          |
| `sys1.export_compact`      | Export float16 model pack (`scorer-model.json`) + standings       |
| `sys1.export_adapter`      | Export a LoRA deck adapter (`scorer-adapter-<deck>.json`)         |
| `sys1.deck_standings`      | Round-robin win rate per selectable deck for the app's picker     |
| `sys1.best_variants`       | Find the strongest build per Leader on identical seeds            |
| `sys1.ladder`              | Elo ratings and win-rate matrix across checkpoints                |
| `bridge/parity-compact.ts` | Verify TypeScript scorer matches MLX checkpoint                   |
| `bridge/server.ts`         | Node worker stepping engine games for Python over stdio           |
