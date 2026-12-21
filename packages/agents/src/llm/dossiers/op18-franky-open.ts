import type { DeckStrategyDossier } from "./types.js";

export const op18FrankyOpenDossier: DeckStrategyDossier = {
  version: 1,
  deckId: "(Green/Purple) Franky - Open OPTCG",
  archetype:
    "Green/Purple OP18-021 Franky as a Japanese Flagship winner builds it: fourteen 5-cost {Straw Hat Crew} Stages that each draw a card and add a rested DON!! when played, put out by the Leader for one returned DON!! and spent in hand as +3000 Counters; 5- and 6-cost Straw Hat bodies -- EB02-035 Sanji & Pudding, OP18-027 Zoro & Sogeking, OP18-034 Franky -- that refund, ready or play more of the board, OP18-072 The Franky Family as the [Blocker], and OP09-078 Gum-Gum Giant and OP15-078 Mamaragan as the Events.",
  gamePlan: [
    "The Leader gives every Stage in your hand a +3000 Counter, and once per turn its [Activate: Main] returns 1 DON!! to the DON!! deck to play a Stage costing 5 or less from hand without paying its cost. All four Stages cost 5, and each one's [On Play] draws 1 and adds a rested DON!! from the DON!! deck: the activation is a free card every turn and gives back the DON!! it took.",
    "Only one Stage stands at a time: playing the next one trashes the one in play. Choose which Stage to replace by the ability you want this turn.",
    "EB02-035 Sanji & Pudding, once per your turn, adds 1 active DON!! from your DON!! deck when 2 or more of your DON!! are returned at once -- by Thousand Sunny's DON!! −2, Mamaragan's [Main] or EB02-061 Luffy. The Leader's activation returns only 1, so it does not count. Sanji & Pudding's [On Play] draws 1 while your DON!! count is at most your opponent's.",
    "OP18-034 Franky's [On Play] plays a {Straw Hat Crew} or {The Franky Family} Character or Stage costing 5 or less from your hand, then, with a 5-cost Stage on your field, rests an opposing Character costing 6 or less. A Stage played by its first half switches on its second, and a Sanji & Pudding, Zoro & Sogeking or Franky Family played by it is a second body for one card's price.",
    "OP18-027 Zoro & Sogeking sets up to 2 of your DON!! active when played: play it early in the turn and spend the readied DON!! on the next play.",
    "OP18-078 Mini-Merry: rest it to give up to 4 of your Leader and Characters 1 rested DON!! each -- the DON!! you spent this turn come back as attack power. OP18-077 White Hobby Horse 1: rest it to give one {Straw Hat Crew} Character [Rush: Character] this turn, so a body played this turn can attack a rested Character at once.",
    "OP18-075 Thousand Sunny: DON!! −2 and rest it to set active a rested {Straw Hat Crew} Character of 7000 power or less. It reads current power, so DON!! given to the Character push it out of reach: give DON!! to the Leader and keep the 7000 body you mean to ready at its printed power. With Sanji & Pudding out, the DON!! −2 refunds an active DON!!.",
    "OP18-076 Shark Submerge 3 works on their turn: when they attack, rest it to give your Leader (only while it is at 5000 power or less) and up to 2 Characters +1000 this turn. It is the Stage to leave on the field when you pass with little in hand.",
  ],
  mulligan: [
    "Keep any of the four Stages: on your second turn the Leader plays it for a DON!! it gives back, and draws.",
    "Keep EB02-017 Nami or OP18-061 Iceburg: Nami looks at 5 for a {Straw Hat Crew} card other than Nami, which finds a Stage or a body, and Iceburg looks at 5 for up to 2 Stages or {Water Seven} cards.",
    "OP09-078 Gum-Gum Giant and Mamaragan are Counters first, not openers. A hand of only 5- and 6-costs and Events with no Stage, Nami or Iceburg takes a new hand.",
  ],
  priorities: [
    "Use the Leader's activation every turn you have a Stage in hand. Hold a second Stage back as a +3000 Counter rather than playing two in one turn: the second trashes the first.",
    "Play Sanji & Pudding before the turn's DON!! −2: Thousand Sunny or Mamaragan then costs one DON!! off your field rather than two.",
    "Play OP18-034 Franky with a cheaper Straw Hat or a Stage in hand for its first half: if the Leader has already played this turn's Stage, Franky's [On Play] plays another.",
    "OP18-072 The Franky Family is a 6000 [Blocker] with a 1000 Counter. On the turn it is played, while you have a Stage costing 5 or less, it can K.O. that Stage once to give an opposing Character −3000 this turn: worth it when the −3000 lets an attack take a Character or wins a battle you need, and only after the Stage has been used this turn.",
    "Activate Mini-Merry after the turn's plays have been paid for; the rested DON!! it gives are the ones you just spent.",
    "OP15-078 Mamaragan's [Main] returns 2 DON!! to draw 1 and rest an opposing active Character of 5000 power or less. Cast it before attacks, ideally with Sanji & Pudding out. Held, it is a +1000 Counter that draws while you have 6 or fewer DON!! on your field.",
    "Hold OP09-078 Gum-Gum Giant for the opponent's turn: under this Straw Hat Leader it returns 2 DON!! and trashes a card for +4000 and draws 2. Leave 2 DON!! on the field at the end of your turn when you hold it.",
    "EB02-061 Luffy has [Rush] once they have 5 or more DON!! on their field. When it attacks, once per turn, return 2 active DON!! to set it active again and take the top card of your Life into your hand: a second attack for a Life card, and Sanji & Pudding refunds 1 of the 2 DON!!.",
    "PRB02-005 Luffy's [On Play], on your turn behind this multicolored Leader, makes the opponent rest 1 active DON!! at the start of their next Main Phase while they have 7 or fewer DON!! on their field: play it on the turns that DON!! slows their next play.",
    "OP18-038 Shoot Down That Flag. looks at 5 for a {Straw Hat Crew} card: a 1-cost dig when you lack a Stage or a body.",
  ],
  commonVariants: [
    "The maintainer's 22 Nov 2026 build plays OP08-067 Charlotte Pudding to refund each single DON!! returned, the ST-18 purple Straw Hats with ST18-004 Zoro-Juurou to search them, OP17-022 Shanks to rest the whole board, OP18-118 Luffy, OP05-074 Eustass Kid and OP05-077 Gamma Knife. Expect more removal at 10 DON!! and fewer Straw Hat bodies.",
    "Sunny_OPTCG's Straw Hat build of 16 Sep 2026, made before most of OP-18 was revealed, plays the ST-18 purple Straw Hats, EB02-041 Merry Go, OP05-040 Birdcage, OP07-064 Sanji and OP09-078 Gum-Gum Giant with only four OP-18 Stages. Expect fewer Stages, Characters that wake at 8 DON!!, and a Birdcage board wipe at 10.",
    "Other builds lean on OP18-070 Tom and OP18-074 to recover Stages from the trash, and on OP13-118 Luffy and OP15-032 Brook for a second [Double Attack].",
  ],
  commonCombos: [
    "The Leader's DON!! −1 into a Stage: draw 1, and a rested DON!! comes back for the one returned.",
    "Sanji & Pudding on the field, then Thousand Sunny's DON!! −2 to ready a 7000 Straw Hat that already attacked: an active DON!! comes back and the body attacks again.",
    "OP18-034 Franky plays a Stage from hand, then rests their Character costing 6 or less for the attacks that follow.",
    "White Hobby Horse 1 gives the body you played this turn [Rush: Character], and Mini-Merry loads the attackers with the DON!! you spent.",
  ],
  keyCardNumbers: [
    "OP18-021",
    "OP18-078",
    "OP18-075",
    "EB02-035",
    "OP18-034",
    "OP18-061",
  ],
  counterplay: [
    "Fourteen Stages are hidden +3000 Counters, and Gum-Gum Giant is +4000 that draws 2: count their hand as Counter-rich even when it holds few Characters.",
    "Removing Sanji & Pudding early makes every DON!! −2 a real loss.",
    "Thousand Sunny readies only a Straw Hat of 7000 power or less, and only one Stage stands at a time: the one on their field tells you which trick is live.",
    "OP18-034 Franky rests a Character costing 6 or less once a 5-cost Stage is out: keep the Character that must block above that cost, or expect it rested.",
  ],
  sources: [
    {
      url: "https://gumgum.gg/one-piece/decklists/deck/east/op18/84b16eeb-b307-404c-a69f-6cc9cc8a746b",
      retrievedAt: "2026-12-06",
      note: "The deck's own 50: the list that took 1st (5-0) at a Japanese Flagship Battle EX on 6 Dec 2026.",
    },
    {
      url: "https://en.onepiece-cardgame.com/products/op18.html",
      retrievedAt: "2026-11-16",
      note: "Bandai's OP-18 product page, the set the deck's Leader, Stages, Iceburg and Straw Hat bodies come from. The source of the maintainer's-build variants line is the build itself, supplied on 22 Nov 2026.",
    },
    {
      url: "https://www.youtube.com/watch?v=VBPnhuFmRE8",
      retrievedAt: "2026-11-15",
      note: "Sunny_OPTCG's Straw Hat package list for this Leader, of 16 Sep 2026, the source of the second variants line.",
    },
  ],
};
