---
name: rules-review
description: "Independently check that cards behave exactly as printed and as Bandai's FAQ rules. Use after adding or changing card programs, before committing a new set, or when a game log looks wrong. Produces a discrepancy list and turns each finding into a failing test or a named todo."
argument-hint: "Set code or card numbers, e.g. ST02 or OP01-024 OP01-025"
---

# Rules Review

The author of a card program is the worst person to check it. Run this as a
reviewer: start from the printed text and the rulings, never from the program,
and only open the program once you know what it must do.

## Sources, in order of authority

1. Errata (`news/notice_*.html` on en.onepiece-cardgame.com) override printed text.
2. Printed text: the local text pack `packages/cards/printed-text.json`
   (git-ignored, produced by `pnpm reference:audit`) or the reference fixtures
   under `fixtures/reference/<date>/`. Never commit printed text.
3. Bandai card FAQ PDFs (`qa_<set>.pdf`) and the rules FAQ. In the PDF text
   dump the card header usually sits _below_ its question, so check the
   question's wording against the card before assigning it.
4. Comprehensive rules. Diff the version the engine fetched against the
   newest one on the rules page; a newer version can change any card.

## For each card

1. Write down, from the sources only, every clause: timing, condition
   (`[DON!! xN]`, `[Your Turn]`, `[Once Per Turn]`), cost, choices ("up to",
   "may"), targets (Leader vs Character, own vs opponent, current vs base
   power or cost), and duration ("during this battle" vs "this turn").
2. List each FAQ ruling for the card with its ledger id `CARD#n`.
3. Now read the program (`packages/engine-core/src/mechanics/<set>*.ts`) and
   the static rows (`<set>-static.ts`). For every clause and ruling, answer:
   does the program do exactly this? Typical misses:
   - "up to" turned into a forced or a maximum choice;
   - "Character card" vs "card" (Stages are cards; Events cannot be played);
   - whose "opponent" a [Trigger] means (the Life owner's opponent is the attacker);
   - base vs current power or cost;
   - power from attached DON!! counting only on the owner's turn;
   - a condition checked at declaration instead of when power is compared;
   - an effect that should still resolve when its only targets are already
     in the end state (e.g. resting a rested Character).
4. Read the tests: each clause needs `covers()`, each ruling a test titled
   `CARD#n: ...` in `test/faq-*.test.ts`.

## Turning findings into work

- A wrong program: write the failing test first, then fix.
- A ruling the engine cannot express yet: `it.todo("CARD#n: ...")` with a
  one-line comment naming the gap. Never mark it passing.
- A ruling that needs a card not yet imported: `it.todo` naming that card.
- Report the list: card, clause or ruling, expected, actual, status.

## Gates to run before committing a set

- `pnpm exec vitest run test/card-support.test.ts`
- `pnpm coverage:clauses --check` (must stay at 0 accepted gaps)
- the set's scenario and FAQ tests
- `pnpm exec vitest run test/fuzz-block1.test.ts` with the set added to
  `SETS_UNDER_SOAK` (random legal play; invariants run on every action)
- `pnpm typecheck` and `pnpm lint:changed`
