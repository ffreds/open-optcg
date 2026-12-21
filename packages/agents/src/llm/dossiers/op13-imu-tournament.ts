import type { DeckStrategyDossier } from "./types.js";

export const op13ImuTournamentDossier: DeckStrategyDossier = {
  version: 1,
  deckId: "(Black) Imu - 1st Place 3on3 2026-11-23",
  archetype:
    "Mono-Black {Five Elders} behind OP13-079 Imu, as a Japanese 3on3 winner builds it with OP-18's {Holy Knights of God}: the game starts with OP13-099 The Empty Throne in play, OP18-084 Saint Gunko and OP13-096 dig and fill the trash, OP18-088 Saint Sommers is K.O. removal that comes back out of the trash, and the late game plays 5000-power {Five Elders} Characters out of the trash all at once through OP13-082 Five Elders.",
  gamePlan: [
    "OP13-099 The Empty Throne is in play from the start of the game; the deck runs one copy and the Leader plays it before your opening hand is drawn. Its [Activate: Main] rests it and 3 DON!! to play a black {Five Elders} Character from your hand whose cost is at most the number of DON!! on your field. That is how the Elders, and at ten DON!! the 10-cost OP13-082, come down for three.",
    "Early turns: play OP18-084 Saint Gunko, whose [On Play] looks at 4, adds a {Holy Knights of God} card and trashes the rest, and cast OP13-096 The Five Elders Are at Your Service!!! to find {Celestial Dragons} cards and trash the rest. OP13-086 Saint Shalria digs the same way. Each fills the trash the Elders and the Knights read.",
    "The five 5000-power Elders -- OP13-080 Nusjuro, OP13-083 Saturn, OP13-084 Ju Peter, OP13-089 Warcury, OP13-091 Mars -- cannot be removed by the opponent's effects once your trash holds 7 cards, and Nusjuro gains [Rush], Warcury and Mars [Blocker]. Ju Peter sets every one of your {Five Elders} to 7000 base power on your turn at 10 cards in the trash.",
    "Mid game: OP18-088 Saint Sommers's [On Play], on your turn with 6 or more DON!! on your field, K.O.s an opposing Character of base cost 4 or less. Once it is in the trash, OP18-084 Gunko's [Activate: Main] (rest 4 DON!!) or OP18-096 I'll Make the Call's [Main] (rest 3 DON!!) plays a {Holy Knights of God} Character costing 6 or less from your trash, and Sommers played that way K.O.s again.",
    "End game: at ten DON!!, play OP13-082 Five Elders with the Stage. Its [Activate: Main] rests 1 DON!! and trashes a card from hand to trash all of your Characters and play up to five {Five Elders} Characters with 5000 power and different names from the trash. Have one of each of the five in the trash first, and use the Leader's [Activate: Main] on a spent body before it, because the Five Elders trash your whole board anyway.",
  ],
  mulligan: [
    "Keep a hand with an early digger -- OP18-084 Saint Gunko, OP13-096 or OP13-086 Saint Shalria -- or a 4-cost Elder (OP13-083 Saturn, OP13-089 Warcury). The Stage is already in play, so no hand is missing it.",
    "A hand of only Events and 6- and 10-costs starts nothing. Take a new hand.",
  ],
  priorities: [
    "Use the Stage every turn you have 3 DON!! to spare and a {Five Elders} Character in hand you could not otherwise afford. It rests the Stage, so it is once a turn in practice.",
    "Use the Leader's [Activate: Main] once a turn on a {Celestial Dragons} body that has done its job -- Gunko or Shalria after their [On Play] -- or on a spare card in hand. Do not trash an Elder you paid for to draw one card.",
    "Count your trash: 7 cards makes the Elders immune to the opponent's effects, 10 turns on Ju Peter's 7000, the +4000 [Counter] of I'll Make the Call and OP14-096 Ground Death, and Nusjuro's −2000.",
    "Sommers's K.O. needs 6 DON!! on your field and your own turn. Played from the trash by Gunko or I'll Make the Call it K.O.s again, so a Sommers in the trash is removal in reserve.",
    "When Sommers is K.O.'d, its [On K.O.] lets you trash 2 cards from hand to play it again from the trash. Pay it when the hand holds spare Events or a Cerberus; keep the Elders you still need.",
    "OP18-085 Cerberus is a 1-cost with a 2000 Counter and no use on the board in this list: hold it as a Counter, or trash it to the Leader's [Activate: Main] or Sommers's [On K.O.].",
    "Before activating OP13-082 Five Elders, the Characters it plays must already be in the trash: 5000 power, {Five Elders}, different names. Saturn's [On Play] and Warcury's [On K.O.] find another OP13-082.",
    "On the turn OP13-082 will reset the board, do not pay for any other Character first -- including a second OP13-082 -- because the reset trashes every Character you have. Count the Elders on the board as well as in the trash: they are trashed first, so they come back too.",
    "OP14-096 Ground Death's [Main] rests 2 DON!! to negate a Character of cost 5 or less's effect for the turn; OP13-098's [Counter] gives +4000. The Leader bars Events costing 2 or more, so every Event here costs 1.",
  ],
  commonVariants: [
    "Bandai's feature deck for this Leader plays OP13-087 Saint Charlos, OP13-095 Saint Rosward, OP13-097 and PRB02-014 Sabo where this list plays the {Holy Knights of God}: expect removal that works only while every Character they have is {Celestial Dragons}, and a [Blocker] Sabo late.",
  ],
  commonCombos: [
    "OP18-084 Gunko digs and trashes three, then the Leader trashes Gunko itself to draw.",
    "Sommers K.O.s a base cost 4 or less, is K.O.'d in battle, and I'll Make the Call plays it from the trash for another K.O.",
    "At ten DON!!: The Empty Throne plays OP13-082 Five Elders for three, then its [Activate: Main] trashes the board and plays five different 5000-power Elders from the trash.",
    "OP13-084 Ju Peter on a board of Elders at ten cards in the trash: every one of them attacks as 7000.",
  ],
  keyCardNumbers: [
    "OP13-079",
    "OP13-099",
    "OP13-082",
    "OP18-084",
    "OP18-088",
    "OP18-096",
    "OP13-091",
    "OP13-083",
  ],
  counterplay: [
    "The Elders are immune to your effects only while their owner's trash holds 7 cards; remove them before that.",
    "OP13-099 is the deck's engine and costs 7: a K.O. on a Stage stops the discounted Elders.",
    "Sommers K.O.s only base cost 4 or less and only with 6 DON!! on their field: the Characters that matter should cost 5 or more by then.",
    "OP13-082 needs five different 5000-power Elders in the trash to be worth its turn; the fewer that reach it, the less it plays.",
  ],
  sources: [
    {
      url: "https://gumgum.gg/one-piece/decklists/deck/east/op18/b926147b-c4a1-42b3-8c47-5b73e1619075",
      retrievedAt: "2026-12-06",
      note: "The deck's own 50: the list of the team that took 1st of 14 at a Japanese 3on3 team event on 23 Nov 2026.",
    },
    {
      url: "https://en.onepiece-cardgame.com/feature/deck/deck_085.php",
      retrievedAt: "2026-09-27",
      note: "Bandai's feature deck for OP13-079: starting with OP13-099 in play, diggers to gather Elders and fill the trash, trashing a spent body to the Leader, and OP13-082 at ten DON!! after using the Leader first; the source of the variants line.",
    },
  ],
};
