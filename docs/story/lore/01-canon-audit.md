# 1. Canon audit: what the game really says

> **This describes the game as it is today,** with six possible culprits. It is kept as a record, and as a list of what has to change. The new story is in [document 8](08-main-story.md).

**Contains every spoiler.**

Read from the game's story code, its design document and the current trailer script. "Canon" here means: a player can see or hear it, or the design document states it as fact.

How to read the references: `plates.ts:19` means line 19 of `src/story/plates.ts` in the game repository. `design` is `docs/functional-design.md`. `trailer` is `promo/trailer/script.md` on the trailer branch.

---

## The short version

- The game has **one night, six explanations, and one explanation per playthrough**. A player only sees "their" truth, and none comes back until all six have been seen.
- Under the six there is a solid shared layer. Everything we film should stand on that layer.
- The story is strong and unusually disciplined. The weak spots are the **trailer** (it quietly clears one suspect), and the **human side of the story** (the fourth leader is missing altogether).

### Three decisions that matter most

| | Question | Why it matters | My recommendation |
|---|---|---|---|
| **A** | **Whose voice is on the engine desk?** | In one truth the desk *is* Marlow. The trailer uses a different actor, so anyone comparing the two voices is told "not Marlow". Giving the desk Marlow's own voice would be just as bad. | Make the desk voice impossible to place: bury it under the telephone line, the alarm and the engines. No line needs to change. |
| **B** | **What are "Greed. Power."?** | Those words fit only two of the six truths as an answer to *who broke it*. | Let them answer another question: *why was a planet given engines at all?* That is true in all six, points at all four leaders, and is not Helion alone. |
| **C** | **Who were the four leaders, and above all the human one?** | Somebody human said "And so do we. That makes four." No name, no face, never accused. The game names no leader outright. It ties the Elder to the Grund yes, and only *hints* at Vex and Odo. | Leave it open, and use it sparingly. If every story points at an empty human place, people will read it as "the humans did it". |

Work goes on with these recommendations, and each place that depends on one is marked **[OPEN A]**, **[OPEN B]** or **[OPEN C]**.

---

## 1. Certain: true in every playthrough

### The world

| Fact | Where |
|---|---|
| Thirty-one years ago four peoples shared the planet **Concord**: the Chelk, the Hollum, the Grund and us. It was the capital of their Alliance. | design:13 |
| It broke in one night. Its pieces are the belt we mine; its frozen sea is the water we drink. | design:13 |
| Everyone was there, and everyone kept quiet. Each people blames another. Nobody is simply the villain. | design, "The story" |
| "The Alliance did not so much end as stop answering calls." | design:15 |
| **Helion** is the last big company working the belt. It built the engines. | `plates.ts:22`, design |
| The engines were to carry Concord **to a richer orbit**. | `plates.ts:22` |
| Four leaders said their peoples had agreed. | `plates.ts:22` |
| An observatory still points at the spot where Concord was going. The spot is empty. | `finds.ts:245-259` |
| Engine four stood on Grund land. | `contracts.ts:231` |
| The Elder *says* that the Hollum ran the only way out that night, at a price few Grund could pay. Odo answers that ferries cost money. We hear this in every truth, as a grievance and not as a fact. | `contracts.ts:230-231` |
| Vex shouted at the Grund for eleven years, "then one day, nothing". The game does not say when. | `contracts.ts:162` |
| The full record lies under Vex's courthouse on **Tribunal**, the largest piece. Vex has kept it the whole time: "A magistrate does not burn evidence." | `endings.ts:23` |
| Half of your own crew come from Concord, and never said so. | `contracts.ts:292` |

### The night, as fixed by plates one to four (`plates.ts:19-24`)

1. A countdown. "Is everybody holding on to something?"
2. The engines start. "Oh, that is lovely. Look at that. The whole sky is moving."
3. The vote is announced. Four yeses. Somebody drops a sandwich.
4. "This is the engine desk. Engine four is pulling wide. I would like to stop, please." **Nobody answers.**

The code comment above them states the rule: *in every truth, whoever is on the engine desk rings, and nobody ever answers* (`plates.ts:18`).

### The player

- The newest charter captain of Helion, on a rock called **Anvil**, with a scout ship called **Late Fee**.
- One of six captains, each with another past (`captains.ts`). Films must not settle which.
- Helion picks the sites because pieces of the recorder fell there, and wants them found and burned (design).
- **Late Fee was a lifeboat.** (True in every playthrough, but the player has to find it. Outside the game it is a level 2 spoiler.) Eleven trips that night. It called for help on the twelfth. Helion bought it at auction, and the name is what was owed on the dock (`finds.ts:179-184`).
- An earlier captain found "one with writing on it", and left. They now fish where there are no fish (`finds.ts:292`).

### The four voices

| Who | People | Wants, on the surface | Voice |
|---|---|---|---|
| **Magistrate Vex** | Chelk | Order, forms, fines | A crab in a judge's collar. Speaks as "this court". Overdue romance novel. Keeps a chair out for you. |
| **Uncle Odo** | Hollum | A favour, a price | A walrus with a monocle. "My friend." The only one who looks **away** when he lies. |
| **The Elder** | Grund | To be left in peace | Living stone. Says "we". Short sentences. Remembers street names. |
| **Marlow** | Us (Helion) | A quiet life | A voice, **never a face**. Cheerful, evasive, fond of crates. |

Vex, the Elder and Marlow are "they" in all our documents. Odo is "he".

### The endings (`endings.ts`)

| Ending | What happens | Last words |
|---|---|---|
| **Ram it** | The record and Anvil are dust. The court was empty; Vex brought the plant. | "The kettle was still on." |
| **Tell everyone** | Twenty days of reading aloud. The children do the voices. The Alliance meets for nine minutes. | "Thirty-one years late, somebody answered." |
| **Sell it** | Helion burns it at nine hundred degrees. You are rich. | "It is ringing again. Nobody answers." |

The next charter remembers which one you chose.

---

## 2. Depends on the truth chosen

The six are equal. Nothing outside the game may favour, name **or clear** any of them.

| Truth | What happened on this telling | The human reason underneath |
|---|---|---|
| **The engineer** (Marlow) | Marlow *was* the desk. Rang to ask to stop. Nobody answered. The red handle was by their elbow, and they left it alone. Took money to forget. | Deference: waiting for permission. |
| **The clerk** (Vex) | Stamped the order at the end of a long night. The warning was on the second sheet. | Tiredness, and trust in paper. |
| **The seller** (Odo) | Knew at noon about the crack. Said nothing until his last seats were sold. | Greed, and then shame. |
| **The vote** (the Elder) | The Grund voted no. The Elder announced yes. | Fear of being left behind. |
| **The prospectus** (Helion) | Had priced the core a year earlier. Kept the engines burning. | Greed, organised. |
| **The family** (your parent) | Was the pilot. Would not stop hard, because people were asleep below. | Love. |

Source: `truths.ts`, `plates.ts:32-235`.

### Facts that change with the truth, so **we may never state them**

- **Who sat at the engine desk.** Marlow in one truth. In others an engineer whose name the game gives late. Never print that name.
- **Whether there was a way to stop the engines from the desk**, and what became of it.
- **Whether the pilot tried to turn back.**
- **Whether the Grund vote was honest.**
- **Whether Vex read the order.**
- **What Odo knew, and whether he had a seat of his own.** This also covers whether he *sold* seats that night at all.
- **Whether Helion knew the core was worth more than the planet.**
- **Whether an official alarm worked.** One truth mentions an alarm marked "Out of order" (`truths.ts:210`). The trailer has one that works. That is a small tension: a different room would explain it.
- **At what hour it happened.** The caretakers say midnight. One truth reads as evening, and another as after midnight.

### Phrases that are evidence

The player learns to catch a suspect by a phrase. The game's own tests forbid these phrases anywhere else (`story.test.ts`), and films and comics must obey the same rule:

> page two · near the door · I counted · page forty · steady as soup · one more hour · missed it · we said yes · that name · that sound · the last captain

"**Lovely**" is Marlow's tell. It is also in plate two, because **the voice that counts down is Marlow in all six truths** (`plates.ts:161, 173, 189, 216, 228`, and `:96`). The player learns that only at the end. So never let people hear the countdown and the engine desk as two voices they can compare. The studio has a countdown in a third voice, not used in the trailer. **Do not release it.**

### Behaviour and objects that are evidence

The phrases are not the only clues. These are clues as well, and must stay out of films and comics:

| Clue | Why |
|---|---|
| **A kettle taken off the heat**, near a ringing telephone | It is how the game shows who heard the call and did not answer, in every truth (`plates.ts:155-230`) |
| **A suspect letting a telephone ring** | The same |
| **A Grund changing from "we" to "I"** | It is how one suspect is caught (design:42) |
| **Reading everything twice**, or leaving something unread | The clerk |
| **Going quiet at a name** | The family |
| **A pilot's coat on its hook** | A hint in one truth (`truths.ts:173`) |
| **A clipboard** | Marlow's innocent version |
| **Counting the people who could not pay** | The seller |

---

## 3. Contradictions

Ordered by how much they matter.

| # | Problem | Where | Effect | Suggestion |
|---|---|---|---|---|
| 1 | **The desk has the wrong voice for one truth.** The trailer's desk and Marlow are different actors. | trailer shots 3, 4 against 7, 8, 15, 22 | Quietly clears Marlow before the game starts. | **[OPEN A]** Mask or recast the desk. |
| 2 | **Two different calls.** The game's is painfully polite: "I would like to stop, please." The trailer's is a scream: "Shut them all down!" | `plates.ts:23` against trailer 3, 4 | Not fatal, but a sharp viewer will ask. | Treat them as two calls on one night. Do not say which came first, or that the same person made them. |
| 3 | **"Shut it down!" implies the desk could not do it.** In the engineer truth it could. | trailer 3 | Weakly clears Marlow a second time. | Fine if read as *asking permission*. "Somebody answer me!" already carries that. |
| 4 | **"Greed. Power."** read as the cause of the break. | trailer 2 | Fits Odo and Helion only. | **[OPEN B]** The cause of the *move*. |
| 5 | **The Elder narrates the trailer, but is a suspect.** | trailer 1, 2, 5, 16 | In one truth our narrator is the liar. | Keep it. It is the best accident in the trailer. Never let another film confirm that the Elder's account is complete. |
| 6 | **"No one will say why"** against **the Elder, who may know**. | trailer 16 | Same accident, and it plays fair. | Keep. |
| 7 | **What does the belt go round?** A crisis says things roll "towards the sun side"; the art and the readme show a planet. | `crises.ts:58-59`, `src/render/Tide.ts`, README | Only matters when a film shows the sky. | Pick one before any wide shot: I suggest a sun, with the "richer orbit" further in. |
| 8 | **Three pieces or thousands?** The trailer breaks Concord in three. The caretakers are at piece 4,071. | trailer 5, `crises.ts:24` | Easily joined. | Three first, thousands by morning. |
| 9 | **Seven engines** exist only in the trailer. | trailer 2 | Harmless. | Accept seven as canon. |
| 10 | **The captain's age.** One truth has you asleep below as a small child, so you are in your thirties. The six captains have pasts that neither confirm nor forbid it. | `truths.ts`, `captains.ts` | Films that show "the captain" would settle it. | Never show the captain's face or give an age. (The trailer's last "Hello?" does already give the captain one voice.) |

---

## 4. Missing

What the story never says. Some of these are gaps to fill and some should stay open on purpose.

| Missing | Fill it? |
|---|---|
| **The four leaders.** The Elder says the Grund yes in at least two truths (`plates.ts:76, 203`). Vex, Odo and the Elder hold the keys to a table "laid for four" (`finds.ts:130-154`), and one ending has "all four of us in one room" (`endings.ts:76`). That is a strong hint, and never a statement. The human one is the oddest gap. | **[OPEN C]** Leave it open. Never call Vex or Odo a leader outright. |
| **Who proposed the move**, and what people were promised. | Yes. It is the missing first act, and it is truth-neutral. |
| **How many died.** The Grund speak of names and graves, so the dead are real. The game never gives a number. | Do not give a number. People in the story can disagree about it. That says more. |
| **What the Alliance did**, day to day, before the move. | Yes, small and concrete: ferries, a shared school, a court. |
| **What daily life on Concord was like.** | Yes. The finds are full of hints and nobody has joined them up. |
| **What happened in the first weeks after.** | Yes. This is the richest empty ground for stories. |
| **What "us" means.** Helion is human, but not all humans are Helion. | Yes. Say it plainly. |
| **How the recorder came to be in pieces, and whole under the court.** | Partly. A copy and an original would do. See the bible. |
| **Why Vex never spoke.** | Leave it open. Each truth gives another answer. |
| **Who is ringing now**: the last shot of the trailer, and the Sell ending. | Leave open. It is the best question we have. |
| **What became of the engineer and the pilot.** | Never. It would settle a truth. |

---

## 5. The older game is not a source

The earlier desktop version has seven other factions, a Federation and a black market, and no Concord. One of its agents happens to be called Vex. Its design notes also describe a commercial game from 1996 and warn against borrowing its names. **Nothing from it is used here.**

One idea is worth remembering on its own merits: a charter that can be taken away.

---

## 6. What the studio can already do

Taken from `catalog.json` and the rig folder. It decides what a film costs.

| We have | We do not have |
|---|---|
| Clay heads and shoulders of **Vex, Odo and the Elder**, with mouths that follow a recording | Full bodies, hands or walking |
| Rooms and places: control room, ferry, playground, half stairway and door, courthouse doors, Anvil, engine bells, Odo's window | Any clay human |
| Ships: Late Fee, the raider, the gunship, the ram shot, the bastion | Crowds |
| The telephone, in two versions, and its handset | A caretaker robot (the game has only its flag and its glue) |
| 31 voice lines, 15 effects, two pieces of music in the same key and speed | New lines. Every new one costs credits, so each script counts them. |
| Six captain heads and many finds as **game models**, which the clay tool may be able to dress | Proof of that; it needs a test for each one |

**The honest conclusion:** our cheapest and strongest films are about *places, objects and voices*, with almost no walking. Stories that need bodies, hands and crowds belong in the comics.
