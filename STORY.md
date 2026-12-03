# Blinkless: The Last Watch

*Story bible and mission design for Saint Orison's Chapel.*

Status: first full draft, 15 November 2026. All five chapters are built (`src/story.ts`, the vigil in `src/vigil.ts`) with all four endings, and the chapel's four expansions (the watch-house, the crypt with the anchorhold and the 1887 chamber, the west tower, the churchyard) are built in `src/annex.ts`, with their floors in `src/levels.ts`. Ambrose is a generated figure (`public/assets/ambrose.glb`; see `ASSET_CREDITS.md`). The cherubs and the two Veiled are photogrammetry scans; Ellis's hands are shown in first person (`src/hands.ts`).

---

## 1. The pitch

**Logline.** For thirteen hundred years, someone has always been watching the statues of Saint Orison's. Tonight the last watcher died at his post. You came to bury him. Now you are the only pair of eyes left in the building, and it is seventeen minutes past three.

**The promise.** Seventeen minutes, one night, one chapel, one rule. You are locked in with the things your grandfather spent his life watching. They move only when nobody is looking. The obvious mission is to get out, but the real mission is to keep them in. The game ends where it began: someone kneeling at the altar rail with their eyes open. This time it is you.

**Tone.** Restraint, stillness, grief. Victorian dread rather than gore. Silence while a statue is in view. Every scare is the *result* of movement and never the movement itself.

**Theme.** Attention is a form of love, and it costs a life. Every grief is a vigil. The story asks one question and lets the player answer with their hands: *will you keep watch for people who will never know you did?*

> "Their faces withered, and the silence of their mouths perpetual."
> — 2 Enoch 18:2, on the Grigori (R. H. Charles's 1913 revision of Morfill's 1896 translation)

---

## 2. The rule of the world

The game teaches its rules through the fiction. The in-world version is a printed card that Edmund Ashcombe pasted inside the cover of the Book of the Watch in 1889. Players read it in Chapter III. By then they have already lived through most of it.

> **RULES OF THE WATCH OF SAINT ORISON**
>
> I. They stir only when no living eye holds them in the light.
> II. An eye in the dark sees nothing. A light with no eye holds nothing.
> III. Still water will serve the watcher as an eye.
> IV. Let none come within an arm's length. At that distance the watch avails nothing.
> V. They wake at Compline and sleep at Lauds.
> VI. The red lamp shall never go out. While it burns before a watcher kneeling at the rail, they keep their places.
> VII. The gate is not to be opened between Compline and Lauds. They follow whoever goes out.
> VIII. Count the little mourners once. Never twice.

How each rule maps to the game:

| Rule | Game meaning | Status |
| --- | --- | --- |
| I, II | A statue freezes while any readable part of it is in view **and lit**. In full darkness, looking is not enough; you need a light on it. | Built (`visibility.ts`, `illumination.ts`) |
| III | Reflections in the damp floor count as observation. | Built |
| IV | An active statue within 1.1 m catches you, watched or not. | Built |
| V | The night runs from arrival (Compline) to first light (Lauds). First light ends the threat. | New: dawn state |
| VI | Lighting the sanctuary lamp, then kneeling at the rail, holds every carved statue in place. It does not hold the two Veiled (see Chapter V). | New |
| VII | Opening the gate before the lamp is relit triggers the bad ending. | New: ending logic |
| VIII | The cherubs relocate between rooms when unseen, so a second count never matches the first. | Partly built (`cherubs.ts`) |

What happens when they reach you? Nobody is taken anywhere and nobody is turned to stone. **They make a watcher of you.** Every victim in four centuries of records was found at first light kneeling at the altar rail, eyes open, facing the altar, cold. No record says whether the Wakeful put them there, or whether the dying crawl to the rail to keep watch. Do not explain it.

---

## 3. The mythology

### What they are

The Book of the Watch calls them **the Wakeful**. They were found under a hill, and they are older than any record of it. The first leaf of the Book says only:

> *Ante collem erant.*
> "They were before the hill."

The Latin is deliberately ambiguous: *before* can mean "in front of" or "earlier than". A seventeenth-century hand in the margin offers the only theory anyone ever wrote down:

> Some say these be the Watchers that fell, who sleep not; and that their punishment is to be watched.

That theory is never confirmed. Overexplaining a monster ruins it, and this one stays unexplained. The player gets an idea, a few true details, and a dark room.

### Timeline

| Year | What happened |
| --- | --- |
| 664 | The year of the great pestilence in England (recorded by Bede). A widow named **Orison** comes to the hill above the emptied village with a lamp. She finds standing stones that are not stones. Whoever passes them at night is found at dawn, kneeling. She stays and watches, and does not sleep. While she watches, they do not stir. |
| 664–704 | Legend says Orison kept the watch for forty winters. Her anchorhold had a narrow *squint* (a slanted window through the wall) aimed at the stones. When she died, her lamp was kept burning and the village took turns at it. This is the **Watch of Saint Orison**. A priory grew up around her cell. |
| c. 1420 | A flood drowns the priory lamp, and the brothers flee the water. **Brother Anselm** stays. He keeps the watch until Lauds by the light of one candle held in both hands, kneeling the whole night. He is found at dawn on his knees, alive. The Book's most-copied story. |
| 1539 | The Dissolution. The King's commissioners will take the plate, the lamp and the lead from the roof. Without a house there can be no watch. On the last night, **Prior Richard Wakelin** and his canons put the figures back into a chamber in the hill, where no eye will be needed, seal it, and bury the Book with them. |
| 17 Oct 1887 | **Edmund Ashcombe**, quarry owner, blasts the north face of his limestone quarry above the village of Hollowcombe, Somerset. The charge opens a chamber holding four figures and a book. That night seventeen of his men and boys, aged 12 to 61, are found in the quarry cottages, kneeling. |
| 1888–1889 | Ashcombe reads the Book. Guilt drives him to build **Saint Orison's Chapel** over the chamber as a cage: walls, one gate, a lamp. He revives the Watch with paid watchmen and has two of the figures re-carved as angels with gentle faces, *so the men would work near them*. The chisels break on the other two, so he veils them and forbids the veils ever to be lifted. He is a modern man and believes he can replace the watch with machines. |
| 17–18 Apr 1889 | Wednesday of Holy Week. Tenebrae is sung. Ashcombe sends the watchmen home at midnight, trusting his dynamo-powered electric lamps: *a dynamo does not sleep*. At 3:17 a.m. the dynamo fails. His daughter **Constance**, aged nine, has crept into the chapel to watch the lights come on. She is found at dawn kneeling at the rail, eyes open. Ashcombe stops every clock in the chapel at 3:17, as was the custom at a death. They are never started again. |
| 1889–1891 | Ashcombe's failed replacements for the human watch:<br>• Eighteen memorial **cherubs**, one for each of the dead, carved from the hill-stone itself, with their eyes open. He reasons that cherubim in scripture are "full of eyes" and sleep not. Stone cannot watch stone, and the hill-stone remembers how to move.<br>• **Phonograph cylinders** of the night prayers. A voice in wax holds nothing. |
| 1889–1941 | **Thomas Hale**, one of Ashcombe's first paid watchmen, keeps the night watch for 52 years. |
| Nov 1941 | **Walter Hale** (Thomas's son) refuses an air-raid warden's order to put out the lamp under the wartime blackout. Ordered to darken the rose window, he hides the lamp under a bucket. Then he kneels all night with a candle in a jar, as Brother Anselm did. |
| 16 Oct 1987 | The Great Storm cuts power across the south of England. **Ambrose Hale** (Walter's son) notes in the Book: "Didn't need it. Twelve years' practice." |
| 2014–2026 | Ambrose writes to his grandchild **Ellis** every spring. Ellis never answers. |
| 17 Apr 2026, 3:09 a.m. | Ambrose's hands fail with the oil can. The lamp has eight minutes of oil. He writes his last line and does not get up. |
| 17 Apr 2026, 3:16 a.m. | Ellis arrives. |

The two dates line up on purpose. Tonight is 137 years to the night after Constance died, and inside the chapel it has been 3:17 ever since.

---

## 4. The cast

**Ellis Hale (the player).** About thirty. Estranged from their grandfather for twelve years. They came because last week's letter was the first one that said *please*. Ellis speaks rarely; most subtitles are close second-person narration, as the game does now. Pronouns are never used for Ellis in game text.

**Ambrose Hale (1942–2026).** The last watchman, 51 years at the rail. He kneels in the **watch-cloak**: a hooded cloak of heavy black wool made for Thomas Hale in 1889 and worn by every Hale since, patched and relined but never replaced. Under the hood his face stays in shadow; only his gloved hands and the note catch the light. Gruff, practical, ashamed. He speaks only through handwriting: the note in his hand, his entries in the Book, and one letter. He is the emotional centre of the game and is dead from the first minute.

**Edmund Ashcombe (1838–1902).** Quarry owner, antiquarian, amateur electrician, a ritualist High Churchman in an age of church scandal. He speaks through wax cylinders in a confident, then broken, Victorian voice. He is not a villain. He is a man who believed machines could do the work of love.

**Constance Ashcombe (1880–1889).** We never hear her. She is the cherub weeping on the altar step, and a photograph in the archive with her eyes painted open.

**Saint Orison (fl. 664).** The first watcher. Known from carvings and the Book. She has no lines: she is legend, and it stays that way.

**The Wakeful.** Four figures from the hill:
- **The two Carved.** These are the game's current angel statues. Their gentle 1888 faces are a mask over something older. Late in the night, cracks in the stone show the smooth, faceless surface underneath.
- **The two Veiled.** These stand in the reredos niches (the carved screen behind the altar), shrouded since 1889. A veiled thing is neither seen nor unseen, and it does not stir. They are dormant until the Strepitus throws their veils down. Underneath they have no faces at all. They do not answer to the lamp.

**The Little Mourners.** Eighteen memorial cherubs, one for each death of 1887–1889. Each plinth carries a name and an age (Section 7). They never touch anyone and never harm. They turn to watch you while you aren't looking, crawl a little closer, and gather where the Wakeful will go next. Their gathering is the game's fair warning. Ashcombe commissioned eighteen; never let the player be sure there are eighteen.

---

## 5. The night: mission walkthrough

The target length is 15 to 20 minutes in five chapters, named after the hours of the night office. There are seven objectives. Following the research benchmarks (Slender's eight pages, the Left 4 Dead director's quiet spells), the plan puts a clip-worthy peak every two to three minutes and a quiet beat after each one.

| Chapter | Clock | Objective (HUD) | Peak | Relief |
| --- | --- | --- | --- | --- |
| I. Compline | 0:00–1:30 | Read Grandad's note. | The first glance back; the lamp dies | None: straight into the dark |
| II. Tenebrae | 1:30–5:00 | Restore the power in the sacristy. | The dark walks down the nave; the walk back with two sets of footsteps | The service lights; the clock starts |
| III. Matins | 5:00–9:00 | Find the key in the archive. | The count; the empty rail | The phonograph; reading the Book |
| IV. Strepitus | 9:00–14:00 | Carry the hidden light to the red lamp. | The crash in the dark; the winch | The light flowing back |
| V. Lauds | 14:00–17:00 | Kneel. Keep watch until first light. | The final vigil | Dawn, and the choice |

### Chapter I: Compline

**Cold open.** Rain on the iron gate. It stands ajar, as Ambrose left it for Ellis. Inside, every candle in the chapel is lit. Ellis steps in, and the gate swings shut and latches on its spring.

> *The gate is locked. There must be another way out.* (existing line)

At the far end of the nave a man in a hooded black cloak kneels at the communion rail, under the red sanctuary lamp, facing the altar. On either side of the steps stand two stone angels with tender, downcast faces. Cherubs mourn on the tombs and window sills. Nothing moves.

**The kneeling man.** Ambrose is dead and cold, his eyes open. An oil can lies on its side, and oil has spread across the step and mirrors the lamp. A folded paper is in his hand.

**Teaching beat (the safe demonstration).** Reading the note brings the camera down to the page. That is the first forced look-away, and the player chose it. On looking up, one angel has turned its head toward the rail. Nothing else happens yet. Ellis can look away and back again and see it repeat. The rule is learned before anyone can die.

> **The note, in Ambrose's hand**
>
> Ellis.
> They don't move while they're watched, so watch them. Watching's no good in the dark. Keep a light on them.
> Never let one get within reach. Watching won't save you then.
> Power is in the sacristy. The key is in the archive.
> Don't leave me in the dark.
> — Grandad

**3:17.** The red lamp gutters and goes out. A beat of silence, then the first candle on the altar dies, then the next, then the hearses: Tenebrae. The darkness walks down the nave from the altar toward the door, one flame at a time. Ellis is standing where it starts. (Built: the existing blackout, extinguishing candles altar-to-door over about ten seconds.)

> *My flashlight.* (existing line)

In the beam, the angel is no longer beside the steps.

### Chapter II: Tenebrae

**Objective:** *Restore the power in the sacristy.*

The first real test. One statue is active, with distance, cover and an obvious route. The candles are dead and the flashlight is the only light: Rule II, lived before it is read.

**The sacristy.** Ashcombe's 1889 switch cabinet, built. Holding to restore the supply turns the player's back on the doorway. The damp floor by the door shows what is standing behind them (Rule III, discovered here). Beside the cabinet is a tin of lamp oil (new pickup).

When the supply comes back:

> *The service lights are on. The archive lock released.* (existing line)

Above the sacristy door, Ashcombe's electric master clock jerks and starts to tick. Its hands leave 3:17 for the first time in 137 years. The player doesn't know that yet. The Book will tell them, and the ticking will mean something different on the way back.

**The return.** The second statue wakes:

> *A second set of footsteps. You are not alone on the way back.* (existing line)

Two sightlines now. The cherubs on the route have all turned toward the sacristy door.

### Chapter III: Matins

**Objective:** *Find the key in the archive.*

**The archive.** Shelves, a reading desk, and the Book of the Watch lying open. On a hook hang two iron keys on one ring: a large one for the gate and a small one stamped with a lamp. The note said *the key*, and the player will assume the gate.

A phonograph on the desk has been running on the restored supply. Its needle drops, and Ashcombe speaks from 1889 while the player searches with their back to the door. It is a relief beat that is also a test.

> **Cylinder, 14 April 1889** (crackle, hiss)
>
> Is it... yes. Edmund Ashcombe, the fourteenth of April, eighteen eighty-nine. They tell me a voice may be kept in wax as a fly is kept in amber. If so, I can keep the prayers. A watchman must sleep. A cylinder need not.
> Hale says the machine has no eyes. Hale is a quarryman, and I am going to prove him wrong.
> On Wednesday we sing Tenebrae. The candles will go out one by one, as they should, and the last light will be hidden behind the altar, as it should be. Then I shall turn a switch and give them a light that never needs a hand to trim it.
> Constance wants to see the lights come on. I have said she may.

**The count.** Two cherubs share the archive. The plinth nearest the desk reads *CONSTANCE ASHCOMBE · AGED 9 · 1889* and is empty. Rule VIII sits on the open page. Most players will count; let them. Count once and the room is still. Count again and the number is different.

**Reading the Book** is the main forcing function of the chapter. Each page is an overlay that pulls the eyes off the room, and time passes while it's open. Players learn to read in short bursts. Pages:
1. The Rules card (Section 2).
2. Selected entries (Section 7), from Orison to Walter Hale's war.
3. Ambrose's last line, the midpoint reversal:

> **17 April 2026. 3.09.**
> Oil low. Can't get up off the rail.
> If Ellis comes: the lamp. Not the gate. The lamp.

The small key is for the windlass that lowers the lamp. The gate was never the way out. It is the seal.

**Objective update:** *Find the light that was hidden behind the altar.*

**The empty rail.** Stepping back into the nave, the player sees the communion rail is empty. Ambrose's body is gone. A few steps on, the beam finds him: kneeling at the iron gate, facing outward, eyes open, as if he has gone to keep watch on it. Nobody saw him moved. The Book has a line for it: *The dead keep the watch too, a little while.*

This is the turn. The gate is visible and the player has its key. Running for it is still possible, and that is ending C.

### Chapter IV: Strepitus

**Objective:** *Find the light that was hidden behind the altar.*

**The Sepulchre light.** In Tenebrae, the last candle is hidden behind the altar still burning. Here it has burned since Brother Anselm's night: a candle in a pierced iron lantern in a recess behind the altar. Ellis must climb into the sanctuary, the Wakeful's own ground, in the dark, and reach behind the altar for it.

**The Strepitus.** In the old rite, after the last light is hidden, a loud noise is made in the dark, standing for the earthquake at the Crucifixion. Here it is the Wakeful's answer. Lifting the lantern sets it off:
- one enormous crash of stone through the whole building;
- the service lights trip again (*The power just died.*, existing line);
- and then silence.

The player turns with a single candle in their hands to find that **everything has moved at once**:
- The niches are empty.
- Two veiled figures stand somewhere in the dark: one in the aisle facing the altar, one in the north aisle. The veil is carved; what it hides has no face.
- Both angels are at the rail, between the player and the lamp.
- Every cherub in the chapel is facing the sanctuary.

*As built:* the crash makes Ellis flinch. The eyes shut for about a second, the only moment everything is allowed to move, and the title card comes up over the dark.

This is the biggest single image in the game: the clip.

**Carrying the light.** The lantern replaces the flashlight; Ellis can't hold both. It throws a small warm circle. Running is impossible: the flame shrinks and shudders, and Ellis slows to a walk on their own. The light can never be lost, because the lantern protects it. Fair, but slow, so the player must manage both angels by the light of one candle.

*As built:* a statue within 7 m of the lantern can be seen. While the Sepulchre light is carried, the Carved move slowly (0.9 m/s), so the windlass can be won by checking over the shoulder. The windlass keeps its progress (4.5 s of cranking in all).

**The windlass.** The red lamp hangs on a chain from the vault. Its windlass is on the nearest column, locked with the small key. Lowering it is a hold, and it turns the player's back to the nave. Crank, stop, turn, check, crank again. Grandmother's Footsteps with your hands full.

**Lighting the lamp.** Pour the oil and light it from the lantern. Matches would not do. As Ambrose wrote, *the matches don't work*. Only the flame that has never gone out can light the lamp.

**The light comes back.** The red lamp catches. Then the candles relight in reverse Tenebrae order, from the altar toward the door, the darkness withdrawing up the nave the way it came. The Carved angels and the cherubs stop where they stand: one mid-reach on the sanctuary step, one at the end of a pew, cherubs strewn across the aisle. It is beautiful and wrong.

Rule VI is not finished, though. *Before a watcher kneeling at the rail.*

**Objective:** *Kneel at the rail.*

### Chapter V: Lauds

**Objective:** *Keep watch until first light.*

**The final vigil.** Ellis kneels where Ambrose knelt, the camera lowered to rail height. Kneeling locks movement, but the player can still look around. Standing up or leaving the rail breaks Rule VI and frees everything; the player is told this once, quietly, by the Book's Anselm entry, never by a tooltip.

The lamp holds the Carved and the cherubs. It does not hold the **Veiled**: *The eldest heed nothing but the eye* (Prior Wakelin, 1539). They are somewhere in the sanctuary and nave, one on each side of the rail.

The rules for this last minute and a quarter:
- Swing your gaze between them. Each time you look away from one, it is closer.
- The light from the rose window grows slowly over about 75 seconds.
- Forcing functions:
  - Automatic blinks.
  - The quarter-hour chime of the electric clock, from behind.
  - The lamp's flicker as the new oil catches. This is the only time the lamp threatens to fail, and it must not actually fail.
- Tune it so the two faceless figures reach arm's length just as first light arrives. A careful player always survives, and every player feels they barely did.

*As built:* the vigil lasts 75 seconds. Each Veiled covers 1/48 of its line for every second it goes unwatched, so a player who balances their gaze ends with both about three-quarters of the way in, and a player who favours one side is reached before dawn. The chimes come from the archive's longcase clock, stopped at 3:17 since 1889, which strikes twice on its own (24 s and 51 s). The lamp gutters at 37 s and holds. Ambrose, and the Book with the pen on the rail, appear only in a moment nobody is looking (a glance away, or a blink).

**First light.** Dawn floods the rose window. *They sleep in the stone* (Rule V). The final image is two faceless figures, so close you could touch them, glowing rose and gold, utterly still.

Ellis looks to the side. Ambrose is kneeling beside them at the rail. Nobody saw him come back from the gate.

> *His eyes are closed now.*

This draws on the old belief that the newest dead keep watch over a graveyard until the next one relieves them. Ellis has relieved him. That is the emotional peak of the game, and it needs no words.

On the rail lie the Book of the Watch and Ambrose's pen. Behind, the gate. The choice decides the ending (Section 6).

---

## 6. Endings

Endings follow what the player did, not a dialogue menu. The research models are Silent Hill 2's behaviour-scored endings and Iron Lung's closing text cards.

### A. The Watch Is Kept (canonical)

*Condition:* relight the lamp, survive until Lauds, sign the Book.

Ellis takes the watch-cloak from Ambrose's shoulders and writes on the line beneath his last entry:

> **Ellis Hale. 17 April 2026. 3.17 to Lauds. Kept.**

Title card: **IN SILENTIO VIGILAMUS.** *In silence, we keep watch.*

Epilogue card:

> The lamp at Saint Orison's has not gone out.

Post-credits: Compline of the next night. A candle is lit, a pair of knees meets stone, and a voice we have never heard says a prayer Ellis has never said before: *Lighten our darkness.*

### B. First Light (bittersweet)

*Condition:* relight the lamp, survive until Lauds, then leave by the gate without signing.

Ellis walks out into a cold blue morning and birdsong. The gate swings shut on its spring. Through the bars, the red lamp burns over an empty rail.

> No one kept the watch the following night.

Black. One candle goes out.

### C. The Open Gate (the bad ending)

*Condition:* open the gate before the lamp is relit, at any point after taking the key.

The latch gives. Ellis is out in the rain and running. Behind, the chapel is dark, and something heavy scrapes on the threshold. Ellis does not look back. That is the point: the Book quotes scripture against the player here. *Remember Lot's wife.* Here, the one who does not look back is lost.

> Saint Orison's Chapel was found open on the morning of the 18th of April. Its statues have not been recovered.

Final shot, from outside the gate looking in: on the threshold, where nothing stood before, a nineteenth cherub. Its plinth is freshly cut: **ELLIS HALE**.

### D. All Eyes (secret; needs the bell tower expansion)

*Condition:* find Prior Wakelin's sealed letter in the crypt, then ring the passing bell during the Strepitus.

Wakelin's letter: *When one cannot hold them, let every eye in the parish come.* The bell wakes Hollowcombe. During the final vigil, lanterns climb the hill. At first light the gate is ringed with villagers, every one of them watching.

> For the first time in thirteen hundred years, the watch was not kept alone.

*As built:* the letter must be read and the bell rung in Chapter IV, before the vigil. The bell gives nine tolls, three by three, and the village's windows light below the hill. Through the vigil, lanterns and voices come up the path. At first light the lanterns stand round the gate, and either choice, the Book or the gate, ends the night with **ALL EYES**.

---

## 7. Found texts

### The Book of the Watch (selected entries)

The handwriting changes with each era: uncial Latin, a monk's book hand, Tudor secretary hand, Victorian copperplate, a quarryman's capitals, a soldier's pencil, Ambrose's biro.

> **[c. 704, Latin; Victorian translation pencilled in the margin]**
> Orison watched forty winters and did not sleep. While she watched, they did not stir. When she died, her lamp was not let go out.

> **[c. 1420]**
> On the night of the flood the lamp drowned and the brothers fled the water. Anselm stayed. He kept the watch till Lauds by one candle in his two hands, and he did not stand, and in the morning he was found upon his knees, alive. Let him who keeps the watch kneel, and not rise.

> **[1539]**
> The King's men will have the lamp and the plate and the lead off the roof, and we cannot keep the watch without a house. Tonight we give them back to the hill, where no eye is needed. The eldest heed nothing but the eye; God send none ever need to watch them. Forgive us that we could not finish it.
> — R. Wakelin, last prior

> **[18 October 1887, Ashcombe]**
> The charge at the north face opened a chamber. Four figures. This book. Seventeen of my men did not come home. God help me, I have read it.

> **[18 April 1889, two hands]**
> *[Ashcombe, unfinished:]* I have kept them with the light. I sent the watchmen home at midnight; a dynamo does not
> *[Thomas Hale, below:]* Mr Ashcombe's daughter found at the rail at dawn. The clocks stopped at 3.17. They are not to be started.

> **[14 November 1941, Walter Hale]**
> Warden says the lamp shows through the rose window and the bombers will see it. Told him the bombers are the lesser thing. He's given me till Friday.

> **[21 November 1941, Walter Hale]**
> Warden came with the police. Put a bucket over the lamp and knelt with a candle in a jam jar like Brother Anselm. All night. They came no nearer than the rail.

> **[16 October 1987, Ambrose Hale]**
> Power off across half the county. Didn't need it. Twelve years' practice.

> **[2 April 2014]**
> Wrote to Ellis again. No answer. Can't blame anyone for that.

> **[10 April 2026]**
> Hands bad. Wrote to Ellis. Told the truth this time, nearly.

> **[17 April 2026. 3.09.]**
> Oil low. Can't get up off the rail.
> If Ellis comes: the lamp. Not the gate. The lamp.

Loose in the back of the Book is Ambrose's letter, sealed, addressed *ELLIS*. Opening it is optional, and so is crying.

> Ellis,
> My father kept this from me until he couldn't, and I swore I'd do better, and I didn't.
> Fifty-one years I've knelt at that rail. I missed every birthday you ever had. I'm not asking you to forgive that.
> I'm asking for one night. Keep the lamp lit till it's light. After that it's your choice. It was always going to be your choice. Mine was made for me, and I won't do that to you.
> If you go, go at dawn, lock the gate behind you, and don't come back. If you stay: the oil's in the sacristy, the matches don't work, and the light's behind the altar. Kneel when your knees go. They always go.
> — Grandad

### Ashcombe's last cylinder (secret; crypt expansion)

> I stopped the clocks. It is what one does. It is the only thing in this building I have done rightly.
> They say she was kneeling. As if she were keeping watch for me.
> I had her photographed. I had the man paint her eyes open on the plate, so that she could go on watching.
> God forgive me. I wanted something in this house to keep watching.

The photograph hangs in the archive: a little girl in white, eyes painted open. Retouching a dead sitter's eyes onto the plate was a real, occasional practice of the period photographers.

### Inscriptions

- **First step of the sanctuary** (built): *✠ IN SILENTIO VIGILAMUS ✠*. In silence we keep watch.
- **Lintel of the gate, inside:** *NEMO EXEAT ANTE LUCEM*. Let no one go out before the light.
- **Base of the reredos:** *ILLUMINA, QUAESUMUS, DOMINE, TENEBRAS NOSTRAS*. Lighten our darkness, we beseech thee, O Lord. This is the closing prayer of the medieval English office of Compline. The Book of Common Prayer's "perils and dangers of this night" translates its *insidias*, which literally means *ambushes*.
- **Watch-house door (expansion):** *THE WATCHER SHALL NEITHER SLUMBER NOR SLEEP* (after Psalm 121).

### The Little Mourners: the eighteen plinths

| # | Name | Age | Died |
| --- | --- | --- | --- |
| 1 | Constance Ashcombe | 9 | 1889 |
| 2 | Thomas Tucker | 41 | 1887 |
| 3 | William Tucker | 14 | 1887 |
| 4 | Samuel Heal | 38 | 1887 |
| 5 | James Heal | 12 | 1887 |
| 6 | John Coombes | 52 | 1887 |
| 7 | George Vowles | 27 | 1887 |
| 8 | Henry Vowles | 23 | 1887 |
| 9 | Albert Hext | 16 | 1887 |
| 10 | Frederick Pope | 33 | 1887 |
| 11 | Walter Gane | 45 | 1887 |
| 12 | Charles Gane | 13 | 1887 |
| 13 | Edwin Lovell | 29 | 1887 |
| 14 | Joseph Moxey | 61 | 1887 |
| 15 | Alfred Tapp | 19 | 1887 |
| 16 | Isaac Bryant | 35 | 1887 |
| 17 | Arthur Bryant | 12 | 1887 |
| 18 | Richard Plenty | 47 | 1887 |

All names are invented. Fathers and sons died together; the plinths stand side by side. The game currently places exactly eighteen cherubs, and each one should carry its plinth.

### Death screens

The heading stays: **THE VIGIL IS OVER.** Rotate the body text:
- *You looked away. Something cold touched your shoulder. The chapel fell silent.* (existing)
- *They found you at first light, kneeling at the rail. Your eyes were open.*
- *It was already within reach. Watching could not save you then.*

Under each, one line from the Rules as a hint, in the manner of DOORS: *An eye in the dark sees nothing.* / *Still water will serve the watcher as an eye.* / *Let none come within an arm's length.*

---

## 8. Sound and light script

**Silence is the score.** While a statue is in view, cut every sting. Only room tone, rain, breathing.

**Motifs:**
- **Stone shift.** Positional scrapes for the Wakeful. The cherubs get a lighter, higher scrape (built).
- **The clock.** Silent until power returns, then a tick that never stops. The quarter chime is a gaze magnet: it comes from behind the player at the worst moments.
- **The crackle.** Ashcombe's wax cylinders, hiss and wow. The only human voice in the game.
- **The Strepitus.** One enormous, room-shaking impact, then ringing silence. Nothing else in the game should be that loud.
- **Breath and heart.** As built: the heartbeat starts once the player has seen a statue change.

**Light as story:**
- The red lamp is the only warm accent.
- Tenebrae removes light from the altar outward. Its reverse returns it.
- Dawn arrives through the rose window as the only daylight in the game.
- Every light source has a story owner:
  - candles: the watch;
  - electric light: Ashcombe's hubris;
  - the flashlight: Ellis;
  - the lamp: Orison.

---

## 9. The bigger chapel

The current map has a nave, sanctuary, entrance, sacristy and archive. The story points to four expansions, in priority order.

1. **The watch-house** (north side, off the nave). Where the watchmen slept between shifts since 1889. Ambrose's cot and kettle, a photo of Ellis aged eight, eleven unsent birthday cards, the jam jar from 1941. Emotional storytelling, almost no threat. It sits between the sacristy and the archive, giving the walk back a breather.
2. **The crypt and the chamber** (under the sanctuary). The 1887 blast chamber with four empty plinths; Orison's anchorhold with its squint aimed at them; Ashcombe's last cylinder; Prior Wakelin's sealed letter. Ending D clue. Descending stairs is a natural forced look-away.
3. **The bell tower** (west end, above the gate). The electric clock's movement and the passing bell. A gallery looking down the whole nave doubles as a high watch post. Ending D.
4. **The churchyard** (outside the gate). Ending C's run and the epilogue. The eighteen real graves, and a nineteenth that is dug but empty.

*As built:*
- **Watch-house:** opposite the sacristy, with Ambrose's cot, kettle, the 1941 jam jar (its candle still lit), the photograph of Ellis aged eight and eleven unposted birthday cards. The psalm is cut over its door.
- **Crypt:** down sixteen steps from the sanctuary's north corner. The undercroft has two tomb chests. Orison's anchorhold has forty winters of tally marks and a squint aimed at four empty plinths in the 1887 chamber, where a fissure lets in a thread of moonlight. Wakelin's sealed letter lies under the squint, and reading it leaves the room unwatched. Ashcombe's last cylinder plays on its machine in the chamber; the wax is worn, so it is captioned under the hiss and has no recorded voice.
- **Tower:** a stair north of the gate climbs to a ringing gallery that looks down the nave through an opening above the gate. It holds the clock's movement and the passing bell, and a lancet looks out over the hill to Hollowcombe. Statues do not climb.
- **Churchyard:** the eighteen graves bear the plinth names, beside the dug nineteenth. A path runs down to a lychgate.
- **Constance's photograph:** it hangs in the archive.
---

## 10. Build list

| Story beat | Uses existing | New work | Size |
| --- | --- | --- | --- |
| Ambrose kneeling at the rail, later at the gate, later beside you | — | Kneeling figure asset (Kiln), three scripted positions, each changed only while unseen | M |
| Read the note: first forced look-away | Note station | Read-overlay that lowers the camera; first reveal | S |
| Lamp dies at 3:17, Tenebrae | Blackout, candle order, lamp light | Lamp-first timing; clock in the menu and diegetic | S |
| Sacristy power plus oil pickup | Power cabinet hold | Oil tin pickup | S |
| Electric clock starts | — | Clock face model, tick, quarter chimes as audio cues | S |
| Archive phonograph | — | Phonograph prop, cylinder audio (voice actor or recorded read), positional playback | M |
| Book of the Watch | Key station | Multi-page reading overlay, time passes while open | M |
| Two keys on one ring | Key station | Gate key and lamp key; HUD wording | S |
| The count | `cherubs.ts` | Relocate cherubs between rooms when unseen; plinth nameplates (texture per cherub) | M |
| Hidden light behind the altar | Sanctuary | Recess, lantern prop, pickup | S · built |
| The Strepitus | Statues, power trip | One-shot event: all statues reposition while unseen; Veiled leave their niches; crash audio | M · built |
| Lantern carry | Flashlight | Lantern light mode, walk-only | S · built |
| Windlass and lighting the lamp | Lamp | Winch hold, lamp descends, oil and light holds | M · built |
| Reverse Tenebrae | `candleStrength` | Run the extinguish order backwards | S · built (`relightStrength`) |
| Kneel and the final vigil | Observation rules | Kneel state, Rule VI hold, Veiled-only pursuit, dawn timer, rose-window dawn light | L · built |
| Endings A–C | Death screen UI | Ending cards, gate logic, the nineteenth cherub | M · built |
| Ending D and expansions | — | New rooms | L · built (`src/annex.ts`; the village is shown by its lanterns and voices, not figures) |

The suggested build order is the same as the playthrough. Chapters I–III reuse most of what exists, Chapter IV is the showpiece, and Chapter V is the hardest to tune. Prototype the final vigil early: if it can't be made fair and readable, the fallback is the existing gate escape with ending B text.

---

## 11. Originality guardrails

The idea of a statue that moves when nobody looks is old and free. Children's Statues and Grandmother's Footsteps, M. R. James's "The Mezzotint" (1904), Super Mario's Boos (1988) and SCP-173 (2007) all use it. The *Doctor Who* Weeping Angels are a specific expression of that idea, owned by the BBC. Blinkless must never borrow that expression.

**Never use:**
- **Names and terms:**
  - "Weeping Angels" for our creatures; "the lonely assassins"
  - "quantum lock" or any quantum explanation
  - "Don't blink" and the rest of that speech
- **Their specific rules:**
  - a touch that sends the victim back in time
  - feeding on unlived days or "potential energy"
  - an image of the creature becoming the creature
  - eyes as doors
  - covering their eyes so they cannot see each other
  - locking them by making them look at each other
  - mirror traps
  - neck-snapping
- **Their characters, places and set pieces.** Especially the laughing cherubs in a dark cellar who blow out a match. Our cherubs never laugh, never touch a flame, and never kill.

**How we differ:**
- Our creatures are **the Wakeful**, from the Watchers who "sleep not".
- They are held by eyes *and* light together.
- Their harm is the kneeling vigil, not time travel.
- Their story is about the people who keep watch, not the creatures themselves.
- Our finale is a lamp and a kneeling watcher, not a mutual-gaze trap.

**Changes to make in the repo:**
- **Note text.** The in-game note's last line, "Do not blink.", should become the Section 5 note.
- **DESIGN.md.** Done: the old proposal, with its "Weeping Angels" framing, reference link and shutters finale, has been removed. This document replaces it.
- **Pose names.** Rename the poses called `weeping` in code and assets to `mourning`.
- **Marketing.** No "don't blink" copy, and no angel-and-blink pairing in thumbnails.
- **The title.** "Blinkless" is our own word, but it sits close to the famous line. Keep marketing about watching, not blinking, and have an IP lawyer review before release.

---

## 12. Research basis

These are the main sources this story rests on. The full citations are in the report and notes.

- **Tenebrae.** The candles put out one by one, the last one hidden behind the altar still lit, the strepitus, and the light's return. Passiontide veiling of statues. Tenebrae fell on 17–19 April 1889. The red sanctuary lamp. The Church of England's ritualism disputes of 1888–1890.
- **The Watchers.** 1 Enoch 71:7: "And these are they who sleep not, / And guard the throne of His glory" (R. H. Charles, 1917). 2 Enoch 18 on the Grigori. Psalm 121:4.
- **Folklore of watching the dead.** St Mark's Eve porch vigils. The church grim. The Scottish *faire chlaidh*, the belief that the newest dead watches the graveyard until relieved. The Rollright Stones counting rule.
- **Victorian death customs.** Stopping clocks and covering mirrors at a death, and post-mortem photography. The period's fear of premature burial.
- **Horror design.**
  - Left 4 Dead director pacing and Alien: Isolation's menace and fairness rules.
  - Frictional Games' "plant it first, never show it".
  - Smith and Worch, "What Happened Here?" (GDC 2010).
  - Teaching rules in-world, as Dead Space, The Exit 8 and Resident Evil 7 do.
  - Behaviour-based endings, as in Silent Hill 2.
  - Lessons from SCP – Containment Breach, Lethal Company's Coil-Head, Little Nightmares II and Outer Wilds.
- **The angels' craft and reception.** Moffat's account of a graveyard statue and the children's game Statues. The stage direction that the Angels are never seen moving. Critics' view that later stories weakened them by over-explaining and bending the rules. We keep our rules few and fixed and our explanation thin.
