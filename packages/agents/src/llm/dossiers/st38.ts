import type { DeckStrategyDossier } from "./types.js";

export const st38Dossier: DeckStrategyDossier = {
  version: 1,
  deckId: "(Blue/Black) Mr.0(Crocodile) - Starter Deck 38",
  archetype:
    "Base ST38 Blue/Black Baroque Works: every body is worth more in the trash than on the board, and the Leader trades its own for cards, so the deck wins by making the opponent answer things that pay when answered.",
  gamePlan: [
    "Trade bodies for cards on purpose. ST38-001's [Activate: Main] K.O.s one of your own {Baroque Works} Characters with a base cost of 3 or more to draw 1, and the K.O. fires that Character's [On K.O.] clause on the way out -- so the trade is two cards and an effect for one body, once per turn.",
    "Play the [On K.O.] clauses as the deck's real spells. ST38-003 plays a cost-5-or-less {Baroque Works} Character from hand, ST38-008 plays one from the trash or K.O.s an opposing cost-5-or-less body, ST38-010 plays a cost-5-or-less body from hand, ST38-006 draws 2 under a Baroque Works Leader, and ST38-005 scries 3 then draws 1 and trashes 1.",
    "Fill the trash, then read it. ST38-009 Mr.1 gains [Rush] while you have 10 or more cards in the trash and ST38-016 is a +4000 Counter at the same count, so the deck's discard costs are also the switch for its two best numbers. ST38-016's [Main] recovers a {Baroque Works} card from the trash for 1 DON!! and a rested DON!!.",
    "Attack to keep the hand up. ST38-001's [When Attacking] optionally trashes 1 from hand to draw 1, which is a free filter whenever the hand holds a card worth having in the trash -- and this deck's cards mostly are.",
  ],
  mulligan: [
    "Prefer an opening with a {Baroque Works} body the Leader can trade: the [Activate: Main] needs a base cost of 3 or more, so ST38-007, ST38-011 and the 4-costs turn it on from turn three.",
    "Keep ST38-011 Mr.3 (cost 3, 2000, 2000) and ST38-010 Mr.2 (cost 4, 2000, 2000): both are bodies that also defend, and both pay again when they are traded away.",
    "Avoid an opening of only the 6-and-7-cost top end and Events, which leaves the Leader with nothing to trade for several turns.",
  ],
  priorities: [
    "Choose the trade target by what its [On K.O.] clause does for the turn, not by its stats. ST38-006 draws 2, ST38-005 scries and cycles, ST38-003 and ST38-010 put another body onto the board, and ST38-011 K.O.s an opposing Character with a cost of 2 or less.",
    "ST38-001's [Activate: Main] is once per turn, so take it every turn it has a legal target; the body it K.O.s is not lost, it is spent, and its clause fires first.",
    "ST38-004 Miss.Goldenweek and ST38-005 Miss Doublefinger read the same on [On Play] and on [On K.O.], so they are worth playing and worth trading -- ST38-004 bounces any cost-2-or-less Character on either side, ST38-005 scries 3.",
    "ST38-008 Mr.0(Crocodile) is modal: play a cost-5-or-less {Baroque Works} Character from the trash, or K.O. an opposing Character with a cost of 5 or less. Read the board before choosing; the recursion half is what refills a board that has been trading.",
    "ST38-013 Mr.5 discards 2 from an opponent holding 6 or more cards on play, and its [On K.O.] K.O.s an opposing cost-5-or-less body while the opponent has at least two base-cost-4-or-more Characters. Both halves want the opponent to have things, so play it at them rather than into an empty board.",
    "ST38-015 for 1 DON!! bounces or bottom-decks any cost-2-or-less Character on either side under a Baroque Works Leader -- it is removal and it is also a way to pick up one of your own [On Play] bodies to play again.",
    "ST38-017 for 5 DON!! K.O.s an opposing Character with a cost of 5 or less and then K.O.s one of your own {Baroque Works} Characters. The second half is the price and the first half is the effect; its [Trigger] does the same thing for free.",
    "Do not run the trash past the point where the count matters. ST38-009's [Rush] and ST38-016's +4000 both read 10 or more, and ST38-012 bottoms 2 {Baroque Works} cards out of the trash for +2000 through the opponent's next End Phase -- so trading cards out of the trash is spending the same resource twice.",
  ],
  commonVariants: [],
  commonCombos: [
    "ST38-001's [Activate: Main] on ST38-003 Ms. All Sunday: the K.O. draws 1 for the Leader, and Ms. All Sunday then plays a cost-5-or-less {Baroque Works} Character from hand and gives an opposing Character -2000 -- a body replaced and an opposing body shrunk from one activation.",
    "ST38-001's [Activate: Main] on ST38-008 Mr.0(Crocodile): the K.O. draws 1, and Crocodile's own [On K.O.] puts a cost-5-or-less {Baroque Works} Character back from the trash or removes one of the opponent's.",
    "ST38-010 Mr.2 played and then traded the following turn: its [On K.O.] plays a cost-5-or-less {Baroque Works} body from hand, so one card in hand becomes two bodies across two turns.",
    "ST38-016's [Counter] reaches +4000 at 10 or more cards in the trash, which is the same count that gives ST38-009 Mr.1 [Rush]. A deck that has been trading bodies has both.",
    "ST38-015's bounce picks up one of your own [On Play] bodies, or clears a cost-2-or-less blocker so that an attack lands.",
    "ST38-017's [Trigger] is the same effect as its [Main], so a Life hit off this deck can K.O. one of your Characters and one of the opponent's in the same step.",
  ],
  keyCardNumbers: [
    "ST38-003",
    "ST38-005",
    "ST38-006",
    "ST38-008",
    "ST38-011",
    "ST38-013",
    "ST38-016",
  ],
  counterplay: [
    "Deny the trade target. The Leader's [Activate: Main] needs a {Baroque Works} Character with a base cost of 3 or more on its board; removing those leaves the Leader with no way to convert a body into cards.",
    "Answer the [On K.O.] bodies by not answering them. A body this deck plays is worth more when it is K.O.'d than when it is left alone, so bouncing or resting it is cheaper than removing it, and a K.O. gives the deck the clause it wanted.",
    "Stay under the gates. ST38-008, ST38-013's [On K.O.] and ST38-017 all K.O. a Character with a cost of 5 or less, and ST38-011 K.O.s a cost of 2 or less, so a body costing 6 or more is outside almost all of this deck's removal.",
    "Do not hand it cards. ST38-013 discards 2 when you hold 6 or more, and ST38-003 makes you discard 1 on play, so a hand it can attack is a hand that costs you cards.",
    "Count the trash before committing an attack. At 10 or more cards ST38-016 is a +4000 Counter and ST38-009 Mr.1 has [Rush]; below it, neither is true, and the deck has been paying cards to get there.",
  ],
  sources: [],
};
