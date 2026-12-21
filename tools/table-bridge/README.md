# Table bridge

The learned model (`ml/README.md`) playing at a table this repo does not
run: another simulator's game, with that simulator's rules engine. Each
table gets an adapter that turns what it shows into a `TableSnapshot` and a
`SimMove` back into whatever it takes as a move; everything between the two
is here and shared.

```
a table's own client         its adapter                    table-bridge
OPTCGSim (BepInEx plugin) ─► tools/optcgsim/  ─┐
OPlayTCG (web client)     ─► tools/oplaytcg/  ─┼─ TableSnapshot ─► decide.ts ─► SimMove
                                               ┘                  (engine + model)
```

| file              | what it is                                                                                                  |
| ----------------- | ----------------------------------------------------------------------------------------------------------- |
| `snapshot.ts`     | the contract: a table as any client can report it, and a move named in the table's own card ids             |
| `position.ts`     | a snapshot as an engine position: a seeded game played to the turn, each zone replaced by the table's       |
| `decide.ts`       | one decision: import, `observe()`, the model's pick among the legal actions, translated back to a `SimMove` |
| `shadow.ts`       | a recorded game: the engine's copy of the table's whole game, kept in step and checked at every snapshot    |
| `recorder.ts`     | the shadow game as files the engine's tools load                                                            |
| `model-source.ts` | the newest `model-*` release with its deck adapters, cached by tag                                          |

What an adapter owns: reading its table into `TableSnapshot`, performing a
`SimMove` there, and noticing a move the table refused (`refused` on the next
snapshot, so the same decision is asked again without it). A table that names
cards by stable ids passes them through as `SimCard.id` unchanged.

Hidden information is the table's to withhold and the engine's to respect:
the snapshot carries the other seat's hand as a count, and the model's
observation is `observe()`'s.
