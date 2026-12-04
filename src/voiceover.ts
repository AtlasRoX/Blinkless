import { decode, download } from './recordings';

/**
 * Voice-over for every page the player reads: the note, the Book of the Watch,
 * Wakelin's letter and Ashcombe's last cylinder. Each clip's text is copied verbatim
 * from the page it reads (tests/voiceover.test.ts keeps them in step); `tags` are
 * Eleven v3 acting directions, prefixed only when the clip is generated
 * (scripts/note-voice.mjs). Separate passages of one page are separate lines.
 */
export type Speaker = 'ambrose' | 'wakelin' | 'ashcombe' | 'hale';
export type Clip = { id: string; speaker: Speaker; tags: string; text: string };

const lines = (...parts: string[]) => parts.join('\n');

export const CLIPS: Clip[] = [
  {
    id: 'vo-note', speaker: 'ambrose', tags: '[old Englishman, tired, quiet, unhurried]',
    text: lines(
      'Ellis.',
      'They don’t move while they’re watched, so watch them. Watching’s no good in the dark. Keep a light on them.',
      'Never let one get within reach. Watching won’t save you then.',
      'Power is in the sacristy. The key is in the archive.',
      'Don’t leave me in the dark.',
    ),
  },
  {
    id: 'vo-wakelin-letter', speaker: 'wakelin', tags: '[elderly monk, grave, low, by candlelight]',
    text: lines(
      'To whoso keepeth the watch after us.',
      'We give them back to the hill tonight, and leave this with them, that you may know what we knew and durst not write in the Book.',
      'One watcher may hold them while the lamp holdeth. When one cannot hold them, let every eye in the parish come.',
      'Ring the passing bell, as for one that dieth. The parish will come for the bell. They have always come for the bell.',
      'Let them stand about the door with their lights and look upon the stone, every one, until it be day. The eldest heed nothing but the eye.',
      '— R. Wakelin, last prior of this house. The year of our Lord 1539.',
    ),
  },
  {
    id: 'vo-ashcombe-2', speaker: 'ashcombe', tags: '[broken, hushed, guilty]',
    text: lines(
      'I stopped the clocks. It is what one does. It is the only thing in this building I have done rightly.',
      'They say she was kneeling. As if she were keeping watch for me.',
      'I had her photographed. I had the man paint her eyes open on the plate, so that she could go on watching.',
      'God forgive me. I wanted something in this house to keep watching.',
    ),
  },
  {
    id: 'vo-book-0-frontis', speaker: 'wakelin', tags: '[reverent, slow]',
    text: lines(
      'Liber Vigiliarum',
      'Ante collem erant.',
      'They were before the hill.',
      'Some say these be the Watchers that fell, who sleep not; and that their punishment is to be watched.',
    ),
  },
  {
    id: 'vo-book-0-rules', speaker: 'ashcombe', tags: '[precise, formal, Victorian]',
    text: lines(
      'Rules of the Watch of Saint Orison',
      'They stir only when no living eye holds them in the light.',
      'An eye in the dark sees nothing. A light with no eye holds nothing.',
      'Still water will serve the watcher as an eye.',
      'Let none come within an arm’s length. At that distance the watch avails nothing.',
      'They wake at Compline and sleep at Lauds.',
      'The red lamp shall never go out. While it burns before a watcher kneeling at the rail, they keep their places.',
      'The gate is not to be opened between Compline and Lauds. They follow whoever goes out.',
      'Count the little mourners once. Never twice.',
    ),
  },
  {
    id: 'vo-book-1-monks', speaker: 'wakelin', tags: '[solemn, chronicle]',
    text: lines(
      'Orison watched forty winters and did not sleep. While she watched, they did not stir. When she died, her lamp was not let go out.',
      'On the night of the flood the lamp drowned and the brothers fled the water. Anselm stayed. He kept the watch till Lauds by one candle in his two hands, and he did not stand, and in the morning he was found upon his knees, alive.',
      'Let him who keeps the watch kneel, and not rise.',
    ),
  },
  {
    id: 'vo-book-1-1539', speaker: 'wakelin', tags: '[weary, resolute]',
    text: 'The King’s men will have the lamp and the plate and the lead off the roof, and we cannot keep the watch without a house. Tonight we give them back to the hill, where no eye is needed. The eldest heed nothing but the eye; God send none ever need to watch them. Forgive us that we could not finish it.',
  },
  {
    id: 'vo-book-1-1887', speaker: 'ashcombe', tags: '[shaken, quiet]',
    text: 'The charge at the north face opened a chamber. Four figures. This book. Seventeen of my men did not come home. God help me, I have read it.',
  },
  {
    id: 'vo-book-2-1889', speaker: 'ashcombe', tags: '[confident, then stops mid-sentence]',
    text: 'I have kept them with the light. I sent the watchmen home at midnight; a dynamo does not',
  },
  {
    id: 'vo-book-2-hale', speaker: 'hale', tags: '[plain, working man, West Country]',
    text: lines(
      'MR ASHCOMBES DAUGHTER FOUND AT THE RAIL AT DAWN. THE CLOCKS STOPPED AT 3.17. THEY ARE NOT TO BE STARTED.',
      'Warden says the lamp shows through the rose window and the bombers will see it. Told him the bombers are the lesser thing. He’s given me till Friday.',
      'Warden came with the police. Put a bucket over the lamp and knelt with a candle in a jam jar like Brother Anselm. All night. They came no nearer than the rail.',
    ),
  },
  {
    id: 'vo-book-2-ambrose', speaker: 'ambrose', tags: '[old Englishman, dry, tired, flat]',
    text: lines(
      'Dad died at the rail tonight. Didn’t move him till Lauds. The dead keep the watch too, a little while.',
      'Power off across half the county. Didn’t need it. Twelve years’ practice.',
      'Wrote to Ellis again. No answer. Can’t blame anyone for that.',
      'Hands bad. Wrote to Ellis. Told the truth this time, nearly.',
    ),
  },
  {
    id: 'vo-book-3-plea', speaker: 'ambrose', tags: '[old Englishman, very weak, breathless, urgent at "The lamp."]',
    text: lines(
      'Oil low. Can’t get up off the rail.',
      'If Ellis comes: the lamp.',
      'Not the gate.',
      'The lamp.',
    ),
  },
  {
    id: 'vo-book-3-letter', speaker: 'ambrose', tags: '[old Englishman, ashamed, gentle, near tears]',
    text: lines(
      'Ellis,',
      'My father kept this from me until he couldn’t, and I swore I’d do better, and I didn’t.',
      'Fifty-one years I’ve knelt at that rail. I missed every birthday you ever had. I’m not asking you to forgive that.',
      'I’m asking for one night. Keep the lamp lit till it’s light. After that it’s your choice. It was always going to be your choice. Mine was made for me, and I won’t do that to you.',
      'If you go, go at dawn, lock the gate behind you, and don’t come back. If you stay: the oil’s in the sacristy, the matches don’t work, and the light’s behind the altar. Kneel when your knees go. They always go.',
      '— Grandad',
    ),
  },
];

/** The clips read aloud for each spread of the Book of the Watch, in order. */
export const SPREAD_CLIPS: string[][] = [
  ['vo-book-0-frontis', 'vo-book-0-rules'], ['vo-book-1-monks', 'vo-book-1-1539', 'vo-book-1-1887'],
  ['vo-book-2-1889', 'vo-book-2-hale', 'vo-book-2-ambrose'], ['vo-book-3-plea', 'vo-book-3-letter'],
];

const LEVEL = 0.9, DUCK = 0.45, GAP = 0.5, FADE = 0.3;

/** The inner reading voice: not positional, one clip at a time, music ducked under it. */
export class VoiceOver {
  private token = 0;
  private running = false;
  private source: AudioBufferSourceNode | null = null;
  private gain: GainNode | null = null;
  private now: { id: string; started: number; duration: number } | null = null;
  private buffers = new Map<string, Promise<AudioBuffer | null>>();
  private ducked = false;
  private readonly base: number;

  constructor(private ctx: AudioContext, private out: AudioNode, private music: GainNode) {
    this.base = music.gain.value;
  }

  /** A clip is playing, or a queue is still being worked through. */
  get speaking() { return this.running; }

  get current(): { id: string; elapsed: number; duration: number } | null {
    if (!this.now) return null;
    return { id: this.now.id, elapsed: this.ctx.currentTime - this.now.started, duration: this.now.duration };
  }

  /** Start downloading clips without decoding them. */
  prefetch(ids: string[]) { for (const id of ids) void download(id); }

  /** Stop whatever is playing, then read these clips in order. */
  play(ids: string[], delay = 0) {
    this.stop();
    void this.run(ids, this.token, delay);
  }

  /** Fade out and clear the queue. */
  stop() {
    this.token++;
    this.running = false;
    this.now = null;
    if (this.gain && this.source) {
      const t = this.ctx.currentTime, gain = this.gain;
      gain.gain.cancelScheduledValues(t);
      gain.gain.setValueAtTime(gain.gain.value, t);
      gain.gain.linearRampToValueAtTime(0, t + FADE);
      try { this.source.stop(t + FADE); } catch { /* already stopped */ }
    }
    this.source = null; this.gain = null;
    this.duck(false);
  }

  private load(id: string) {
    let pending = this.buffers.get(id);
    if (!pending) { pending = decode(this.ctx, id); this.buffers.set(id, pending); }
    return pending;
  }

  private async run(ids: string[], token: number, delay = 0) {
    this.running = true;
    if (delay > 0) {
      await new Promise((resolve) => setTimeout(resolve, delay * 1000));
      if (token !== this.token) return;
    }
    let played = false;
    for (const id of ids) {
      const buffer = await this.load(id);
      if (token !== this.token) return;
      // A clip that has not been generated yet is skipped.
      if (!buffer) continue;
      if (played) {
        await new Promise((resolve) => setTimeout(resolve, GAP * 1000));
        if (token !== this.token) return;
      }
      played = true;
      this.duck(true);
      const source = this.ctx.createBufferSource(), gain = this.ctx.createGain();
      source.buffer = buffer;
      gain.gain.value = LEVEL;
      source.connect(gain); gain.connect(this.out);
      this.source = source; this.gain = gain;
      this.now = { id, started: this.ctx.currentTime, duration: buffer.duration };
      const ended = new Promise<void>((resolve) => { source.onended = () => resolve(); });
      source.start();
      await ended;
      source.disconnect(); gain.disconnect();
      if (token !== this.token) return;
      this.source = null; this.gain = null; this.now = null;
    }
    this.running = false;
    this.duck(false);
  }

  private duck(on: boolean) {
    if (on === this.ducked) return;
    this.ducked = on;
    const g = this.music.gain, t = this.ctx.currentTime;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(on ? this.base * DUCK : this.base, t + (on ? 0.4 : 1));
  }
}
