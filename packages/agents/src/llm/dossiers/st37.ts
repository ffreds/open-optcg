import type { DeckStrategyDossier } from "./types.js";

export const st37Dossier: DeckStrategyDossier = {
  version: 1,
  deckId: "(Red/Blue) Monkey.D.Luffy - Starter Deck 37",
  archetype:
    "Base ST37 Red/Blue Alabasta: the Leader's attack is the deck's draw engine, over a cheap {Alabasta} curve that clears its own path with -power and low-power K.O.",
  gamePlan: [
    "Attack with the Leader to refill. ST37-001 draws 2 whenever it attacks and then trashes down to 7 cards at the end of the turn, so a turn the Leader does not attack is a turn this deck does not draw. Play the hand out first and attack with it after, not the other way round.",
    "Stay inside the type. ST37-001 restricts the whole deck to {Alabasta} cards, and several clauses read that condition rather than a Leader: ST37-003 Sanji K.O.s on play under an Alabasta Leader, ST37-015 is a +4000 Counter only while every own Character is {Alabasta}, and ST37-017 trashes nothing unless the board is all {Alabasta}.",
    "Clear the way with what is already in the list instead of trading: ST37-003 K.O.s a Character with 4000 base power or less, ST37-016 K.O.s 3000 or less for 1 DON!!, ST37-017 trashes any Character up to 10000 base power for 6 DON!!, and ST37-005 and ST37-006 give -2000 and -3000 for the turn so a swing that was short becomes a hit.",
    "Close with the [Rush] bodies. ST37-007 Monkey.D.Luffy (cost 7, 9000) and ST37-012 Chaka & Pell (cost 5, 6000) attack the turn they land, which is how the deck keeps pressure on a turn whose DON!! went into a Character rather than into an attachment.",
  ],
  mulligan: [
    "Prefer a hand that can attack early: the deck's card flow starts at the Leader's first attack, so a hand holding nothing that can attack by turn two is a hand that does not start.",
    "Keep the cheap {Alabasta} bodies -- ST37-005 Nami, ST37-009 Igaram, ST37-014 Eyelashes -- and ST37-008 Zoro, which is a 2-cost 4000 that becomes 5000 with a DON!! on it. Avoid an opening of only 6-to-8-cost cards and Events.",
  ],
  priorities: [
    "The end-of-turn clause trashes down to 7, not to 5, and it is a ceiling on hand size rather than a cost the attack pays: at 7 or fewer cards in hand after the draw, both cards stay. Do not spend a Counter or a removal Event purely to get under it.",
    "Check the {Alabasta} condition before a play that would change it, because three separate clauses read it. ST37-014 Eyelashes has [Blocker] only while every own Character is {Alabasta}, ST37-015's +4000 Counter reads the same, and ST37-017 will not trash otherwise. The shipped list satisfies it everywhere; it is the thing to keep true, not a bonus to go looking for.",
    "ST37-009 Igaram's replacement is a save rather than a body: it places itself at the bottom of the deck to keep an {Alabasta} Character on the board. Spend it on the Character the opponent aimed removal at, not on whatever dies first.",
    "ST37-013 Nefeltari Vivi & Karoo is two different cards. Its [On K.O.] plays a cost-5-or-less Character from hand for free, which is worth attacking it into something to collect; its [Activate: Main] trashes 1 from hand for a rested DON!! and a card off the opponent's hand when they hold 5 or more.",
    "ST37-007's [Activate: Main] trashes 1 from hand to negate one opposing Character of 10000 power or less for the turn. It answers an attacker, not a board: spend it on the swing that would otherwise land.",
    "ST37-012 redirects an attack to itself for 1 card from hand, once per turn, under an Alabasta Leader. In a turn it is not attacking it is a Blocker, and the card it costs comes out of the hand the Leader just refilled.",
    "ST37-004 Chopper (4, 6000) and ST37-011 Smoker (6, 8000) carry no text. They are the curve, and the DON!! that goes on them is usually better spent making ST37-008 Zoro a 5000 or turning on ST37-007's [Rush].",
  ],
  commonVariants: [],
  commonCombos: [
    "Leader attack, then ST37-013's [Activate: Main] out of the refilled hand: the Leader draws 2, and the Activation converts one card into a rested DON!! plus a card off an opponent holding 5 or more.",
    "ST37-005 Nami trashes itself for -2000 on an opposing Character, which is the cheapest way to bring a 6000 down to where ST37-003's 4000-or-less K.O. or a 5000 attack reaches it.",
    "ST37-006 Portgas.D.Ace's -3000 on play turns the same attack into a hit on a body the deck otherwise could not reach, and it leaves an 8000 [Blocker] behind.",
    "ST37-002 Usopp blocks and then K.O.s a 2000-or-less Character on the way out, so a blocked attack still trades up.",
    "ST37-017 for 6 DON!! trashes a Character up to 10000 base power -- the only unconditional answer in the list to a large body -- and the all-{Alabasta} condition is satisfied by the shipped list by construction.",
  ],
  keyCardNumbers: [
    "ST37-003",
    "ST37-005",
    "ST37-006",
    "ST37-007",
    "ST37-008",
    "ST37-012",
    "ST37-013",
  ],
  counterplay: [
    "Starve the draw rather than racing it. The Leader only draws when it attacks, so resting or removing its attackers leaves the hand it is holding as the hand it keeps.",
    "Aim above the removal gates. ST37-003 K.O.s 4000 base power or less on play and ST37-016 K.O.s 3000 or less for 1 DON!!, so one large Character is far harder for this deck to answer than several small ones; ST37-017 is its only answer to a big body and costs 6 DON!!.",
    "Count the Counter numbers before committing an attack. ST37-015 is +4000 only while every own Character is {Alabasta} and ST37-016's +3000 is Leader-only, so an attack on a Character is cheaper than the same attack on the Leader.",
    "Expect one save and one redirect: ST37-009 Igaram places itself at the bottom of the deck to keep a Character alive, and ST37-012 can pull an attack onto itself for a card from hand once per turn.",
    "The end-of-turn trash is down to 7 cards, so the hand this deck has just drawn into is not the hand it gets to keep. Pressure that arrives after that point meets the Counters it drew; pressure before it does not.",
  ],
  sources: [],
};
