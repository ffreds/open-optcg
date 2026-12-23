---
name: judge
description: "Act as the table judge for a One Piece Card Game match: check that every move and sequence was legal, answer a rules or card question with its citation, and rule on a disputed play. Use when someone asks 'is this legal', 'how do these cards interact', 'was that move allowed', when a problem report or match file needs officiating, or when a nightly robot run lists an illegal play. Rules on what is legal, never on what is good."
argument-hint: "A match file, a card number, or the question"
---

# Judge

A judge answers from the official sources, never from the engine. The engine is
one of the players' claims: it only offers moves it believes are legal, so
"the game allowed it" proves nothing, and "the test expects it" proves
nothing either.

## Sources, highest first

1. The card's own FAQ (`qa_<set>.pdf`) and errata on en.onepiece-cardgame.com.
   A FAQ ruling beats your reading of the general rule: OP16-048's says a
   Character may use a [Blocker] it has just been given against an attack on
   itself, which the wording of 10-1-4-1 seems to rule out.
2. The printed text. Where a card contradicts the rules, the card wins (1-3-1).
3. The Comprehensive Rules (`rule_comprehensive.pdf` on the rules page). Check
   the version on its first page against the newest one there.
4. Tournament rules, for penalties, time and procedure.

`pnpm judge --card OP14-001` prints a card's official record. It needs a text
file: `pnpm assets:download --text-only` fetches Bandai's. Never commit card text.

## Officiating a game

1. `pnpm judge <file>` for an exported match, a "Report a problem" file or a
   robot-run file. `pnpm judge --games 100 --seed x` plays fresh ones. `--force`
   judges a file made by another version of the engine; the replay can then
   drift, so say so.
2. The code judge covers timing, costs, targets, battle steps and arithmetic,
   DON!!, draws, zones, keywords, defeat, once-per-turn and the limits a card's
   text puts on what it touches. It does not follow the full meaning of every
   sentence. For that, read the game: `pnpm judge <file> --transcript --from 40
--to 60` prints the table, the choice, the events and the official card
   records. Start from the turn the person asked about, or the ruling's decision.
3. For each effect in the stretch, from its text alone: was the timing
   right, the condition true at that moment, the cost paid in full first, the
   targets allowed, everything before "Then" done first, and nothing it says to
   do left out? A missing effect is as much a fault as an illegal one.
4. Check who had the decision. The turn player resolves first when both sides
   have effects at the same timing (8-6-1), and play returns to the turn player
   once the opponent has answered.

## Ruling

State the ruling first, in plain words, then why. Give the source of each
claim: a rule number, the card's text, or the FAQ entry. If the sources do not
settle it, say what is unsettled and how you would rule at the table; never
invent a rule number.

- **Illegal**: name the move, the turn, the rule it breaks and what should have
  happened instead.
- **Legal**: say so plainly, even where it looks wrong or is a poor play. Play
  quality belongs to `audit-deck-policy` and the misplay review.
- **Judge's error**: `tools/judge` can misread a card. Before calling the
  engine wrong, read the card's FAQ and search the tests for its number. If the
  judge is wrong, fix `tools/judge` and add the case to `test/judge.test.ts`.

## When the engine is wrong

Reproduce it as a failing scenario test first (`test/support`), then fix the
engine, then run the judge again on the same file or seed. For a whole card,
hand over to `rules-review`.
