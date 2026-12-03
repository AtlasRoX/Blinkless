/**
 * The Book of the Watch of Saint Orison (STORY.md, section 7).
 *
 * Each spread is two pages of HTML. Hands are CSS classes:
 *   uncial   the first leaf, c. 704 (Latin)        printed   Ashcombe's rules card, 1889
 *   monk     a fifteenth-century book hand          copper    Victorian copperplate
 *   tudor    Tudor secretary hand                   quarry    a quarryman's capitals
 *   pencil   a soldier-era pencil                   biro      Ambrose's ballpoint
 * The midpoint reversal is on the spread marked `reversal`.
 */
export type Spread = { left: string; right: string; reversal?: boolean };

const entry = (date: string, hand: string, body: string, signed?: string) =>
  `<div class="entry ${hand}"><span class="date">${date}</span>${body}${signed ? `<span class="signed">${signed}</span>` : ''}</div>`;

export const BOOK: Spread[] = [
  {
    left: `<div class="frontis">
      <span class="ornament">✠</span>
      <h3>Liber Vigiliarum</h3>
      <p class="subtitle">The Book of the Watch of Saint Orison</p>
      <p class="uncial">Ante collem erant.</p>
      <p class="gloss">They were before the hill.</p>
      <p class="marginal">Some say these be the Watchers that fell, who sleep not; and that their punishment is to be watched.</p>
    </div>`,
    right: `<div class="card printed">
      <h4>Rules of the Watch of Saint Orison</h4>
      <ol>
        <li>They stir only when no living eye holds them in the light.</li>
        <li>An eye in the dark sees nothing. A light with no eye holds nothing.</li>
        <li>Still water will serve the watcher as an eye.</li>
        <li>Let none come within an arm’s length. At that distance the watch avails nothing.</li>
        <li>They wake at Compline and sleep at Lauds.</li>
        <li>The red lamp shall never go out. While it burns before a watcher kneeling at the rail, they keep their places.</li>
        <li>The gate is not to be opened between Compline and Lauds. They follow whoever goes out.</li>
        <li>Count the little mourners once. Never twice.</li>
      </ol>
      <span class="imprint">E. A. · MDCCCLXXXIX</span>
    </div>`,
  },
  {
    left:
      entry('c. 704', 'monk', '<p>Orison watched forty winters and did not sleep. While she watched, they did not stir. When she died, her lamp was not let go out.</p>') +
      entry('c. 1420', 'monk', '<p>On the night of the flood the lamp drowned and the brothers fled the water. Anselm stayed. He kept the watch till Lauds by one candle in his two hands, and he did not stand, and in the morning he was found upon his knees, alive.</p><p class="rubric">Let him who keeps the watch kneel, and not rise.</p>'),
    right:
      entry('1539', 'tudor', '<p>The King’s men will have the lamp and the plate and the lead off the roof, and we cannot keep the watch without a house. Tonight we give them back to the hill, where no eye is needed. The eldest heed nothing but the eye; God send none ever need to watch them. Forgive us that we could not finish it.</p>', 'R. Wakelin, last prior') +
      entry('18 October 1887', 'copper', '<p>The charge at the north face opened a chamber. Four figures. This book. Seventeen of my men did not come home. God help me, I have read it.</p>', 'E. Ashcombe'),
  },
  {
    left:
      entry('18 April 1889', 'copper', '<p>I have kept them with the light. I sent the watchmen home at midnight; a dynamo does not</p>') +
      entry('', 'quarry', '<p>MR ASHCOMBES DAUGHTER FOUND AT THE RAIL AT DAWN. THE CLOCKS STOPPED AT 3.17. THEY ARE NOT TO BE STARTED.</p>', 'T. HALE, WATCHMAN') +
      entry('14 November 1941', 'pencil', '<p>Warden says the lamp shows through the rose window and the bombers will see it. Told him the bombers are the lesser thing. He’s given me till Friday.</p>') +
      entry('21 November 1941', 'pencil', '<p>Warden came with the police. Put a bucket over the lamp and knelt with a candle in a jam jar like Brother Anselm. All night. They came no nearer than the rail.</p>', 'W. Hale'),
    right:
      entry('3 March 1975', 'biro', '<p>Dad died at the rail tonight. Didn’t move him till Lauds. The dead keep the watch too, a little while.</p>', 'A. H.') +
      entry('16 October 1987', 'biro', '<p>Power off across half the county. Didn’t need it. Twelve years’ practice.</p>') +
      entry('2 April 2014', 'biro', '<p>Wrote to Ellis again. No answer. Can’t blame anyone for that.</p>') +
      entry('10 April 2026', 'biro', '<p>Hands bad. Wrote to Ellis. Told the truth this time, nearly.</p>'),
  },
  {
    reversal: true,
    left: entry('17 April 2026. 3.09.', 'biro last', '<p>Oil low. Can’t get up off the rail.</p><p class="plea">If Ellis comes: the lamp.<br>Not the gate.<br><u>The lamp.</u></p>'),
    right: `<div class="loose"><span class="loose-label">Loose in the back of the book, a letter addressed ELLIS.</span>
      <div class="letter biro">
        <p>Ellis,</p>
        <p>My father kept this from me until he couldn’t, and I swore I’d do better, and I didn’t.</p>
        <p>Fifty-one years I’ve knelt at that rail. I missed every birthday you ever had. I’m not asking you to forgive that.</p>
        <p>I’m asking for one night. Keep the lamp lit till it’s light. After that it’s your choice. It was always going to be your choice. Mine was made for me, and I won’t do that to you.</p>
        <p>If you go, go at dawn, lock the gate behind you, and don’t come back. If you stay: the oil’s in the sacristy, the matches don’t work, and the light’s behind the altar. Kneel when your knees go. They always go.</p>
        <p class="sign">— Grandad</p>
      </div></div>`,
  },
];

/** Ashcombe's cylinder, as captions: [seconds after the first word, line]. */
export const CYLINDER_LINES = [
  'Is it… yes. Edmund Ashcombe, the fourteenth of April, eighteen eighty-nine.',
  'They tell me a voice may be kept in wax, as a fly is kept in amber.',
  'If that is so, then I can keep the prayers. A watchman must sleep. A cylinder need not.',
  'Hale says the machine has no eyes. Hale is a quarryman… and I am going to prove him wrong.',
  'On Wednesday we sing Tenebrae. The candles will go out one by one, as they should,',
  'and the last light will be hidden behind the altar, as it should be.',
  'And then I shall turn a switch, and give them a light that never needs a hand to trim it.',
  'Constance wants to see the lights come on. I have said she may.',
];

/** Ending A: Ambrose's last line, and the one written beneath it (STORY.md, section 6). */
export const SIGNED: Spread = {
  left: entry('17 April 2026. 3.09.', 'biro last', '<p>Oil low. Can’t get up off the rail.</p><p class="plea">If Ellis comes: the lamp.<br>Not the gate.<br><u>The lamp.</u></p>'),
  right: `<div class="entry ellis"><span class="date">17 April 2026.</span><p class="signing">Ellis Hale.<br>3.17 to Lauds.<br>Kept.</p></div>`,
};
