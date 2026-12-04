import * as THREE from 'three';
import type { makeWorld } from './world';
import type { Angel } from './angels';
import type { Soundscape } from './audio';
import { STORY_TENEBRAE, type HorrorDirector } from './horror';
import type { Cherubs } from './cherubs';
import { BOOK, CYLINDER_LINES } from './watchbook';
import { LAMP_DROP } from './world';
import { BELL, LAST_CYLINDER } from './annex';
import { CLIPS, SPREAD_CLIPS } from './voiceover';

/**
 * The night at Saint Orison's, chapter by chapter (see STORY.md, section 5).
 *
 * Chapter I, Compline
 *   arrival   the gate stands open on the rain; it slams shut behind you
 *   approach  a man kneels at the rail under the red lamp
 *   reading   his note: the first time you choose to look away
 *   read      something at the altar has changed
 *   gutter    the red lamp starves and dies at seventeen minutes past three
 *   hush      total silence
 *   tenebrae  the candles go out from the altar toward the door
 * Chapter II, Tenebrae
 *   sacristy  one statue hunts; the power is in the sacristy
 *   restored  the service lights; Ashcombe's clock starts after 137 years
 *   return    the walk back: a second statue is awake
 * Chapter III, Matins
 *   matins    the archive: Ashcombe's cylinder, the keys, the Book of the Watch
 *   hidden    after the Book: "the lamp. Not the gate." Ambrose has gone to the gate
 * Chapter IV, Strepitus
 *   strepitus lifting the Sepulchre light: one crash, a flinch, the power trips,
 *             and everything has moved at once
 *   carry     the light in hand, walk only; the windlass on the pillar lowers the lamp
 *   lowered   the lamp is within reach: oil, and the flame that never went out
 *   relight   the lamp catches; the candles return from the altar toward the door
 *   kneel     Rule VI is not finished: before a watcher kneeling at the rail
 * Chapter V, Lauds
 *   vigil     kneeling at the rail until first light; the Veiled answer only to the eye
 *   dawn      first light through the rose window: they sleep in the stone
 *   choice    Ambrose kneels beside Ellis; the Book lies open on the rail; the gate is behind
 *   kept      the Book is signed (ending A)
 *   broken    Ellis stood during the vigil: Rule VI is broken and everything is free
 *
 * The story owns pacing and staging only. Observation, statues, candles and
 * sound keep their own rules; this file decides *when* things happen.
 */

type World = Awaited<ReturnType<typeof makeWorld>>;
export type Beat = 'arrival' | 'approach' | 'reading' | 'read' | 'gutter' | 'hush' | 'tenebrae' | 'sacristy' | 'restored' | 'return' | 'matins' | 'hidden' | 'strepitus' | 'carry' | 'lowered' | 'relight' | 'kneel' | 'vigil' | 'dawn' | 'choice' | 'kept' | 'broken';
const CHAPTER_ONE: Beat[] = ['arrival', 'approach', 'reading', 'read', 'gutter', 'hush', 'tenebrae'];
/** After the light returns, the Carved and the cherubs keep their places. */
const STILL: Beat[] = ['relight', 'kneel', 'vigil', 'dawn', 'choice', 'kept'];

/** What the story needs from the game around it. */
export type StoryHost = {
  /** The service lights trip (the Strepitus). */
  tripPower(): void;
  /** Hold every statue still for a moment. */
  grace(seconds: number): void;
  /** Kneel at the rail and set the Veiled on their lines (Chapter V). */
  beginVigil(): void;
  /** First light: the Veiled stop where they stand. */
  endVigil(): void;
};

/** Where things stand once the Strepitus is over (STORY.md, Chapter IV). */
const TABLEAU = {
  // Both angels at the rail, reaching toward the sanctuary.
  angels: [[-1.35, -11.2], [-3.25, -11.25]] as const,
  // The veiled figures out of their niches: one in the aisle facing the altar, one in the north aisle.
  veiled: [[0.15, -5.4, Math.PI / 2], [-5.95, 1.9, 0]] as const,
  // Every cherub turns toward the altar.
  cherubsFace: [0, -14.4] as const,
};
/** Where the player reaches into the Sepulchre recess. */
export const SEPULCHRE_STAND = new THREE.Vector3(1.95, 1.68, -14.55);
const WINDLASS = new THREE.Vector3(4.7, 1.35, -11.44);
/** Seconds of cranking to bring the lamp down. */
export const CRANK_SECONDS = 4.5;
/** The relight runs over this many seconds, altar to door. */
const RELIGHT_SECONDS = 9;
/** Seconds from kneeling to first light (kept in step with src/vigil.ts). */
export const LAUDS_AT = 75;
/** The stopped longcase clock in the archive strikes during the vigil, from behind. */
const ARCHIVE_CLOCK = new THREE.Vector3(-13.33, 1.85, 8.95);

export type StoryUi = {
  /** A chapter title card; it stays for `seconds` (default about five). */
  card(numeral: string, title: string, line: string, seconds?: number): void;
  objective(text: string): void;
  subtitle(text: string, seconds?: number): void;
  note(open: boolean): void;
  chapterMark(numeral: string, title: string): void;
  /** Show the Book of the Watch open at a spread, or close it. */
  book(open: boolean, spread: number): void;
  /** A found page held up to the eyes (Wakelin's letter); null puts it down. */
  page(lines: readonly string[] | null, hint?: string): void;
};

/** Prior Wakelin's letter, sealed in the anchorhold in 1539 (ending D's clue). */
export const WAKELIN_LETTER = [
  'To whoso keepeth the watch after us.',
  'We give them back to the hill tonight, and leave this with them, that you may know what we knew and durst not write in the Book.',
  'One watcher may hold them while the lamp holdeth. <b>When one cannot hold them, let every eye in the parish come.</b>',
  'Ring the passing bell, as for one that dieth. The parish will come for the bell. They have always come for the bell.',
  'Let them stand about the door with their lights and look upon the stone, every one, until it be day. The eldest heed nothing but the eye.',
  '— R. Wakelin, last prior of this house. The year of our Lord 1539.',
];

/** Ashcombe's last cylinder: worn wax, the words only just there (captions). */
export const LAST_CYLINDER_LINES = [
  'I stopped the clocks. It is what one does. It is the only thing in this building I have done rightly.',
  'They say she was kneeling. As if she were keeping watch for me.',
  'I had her photographed. I had the man paint her eyes open on the plate, so that she could go on watching.',
  'God forgive me. I wanted something in this house to keep watching.',
];

/** What Ellis makes of the things in the watch-house and the tower. */
const EXAMINE: Record<string, (powered: boolean) => [string, string]> = {
  photo: () => ['Ellis, aged eight, on the beach at Weston. Squinting into the sun.', 'The corners are worn soft where a thumb held it.'],
  cards: () => ['Eleven birthday cards, stamped and addressed to Ellis. None of them posted.', 'The top one: “Nineteen. I won’t ask you to come. — Grandad.”'],
  portrait: () => ['Constance Ashcombe, 1889. A little girl in white.', 'Her eyes are painted on the plate. Open.'],
  jar: () => ['A jam jar with a candle stub in it. Walter Hale knelt with it in 1941.', 'Someone still lights it.'],
  movement: (powered) => powered ? ['The tower clock’s movement. It turns with Ashcombe’s master clock below.', 'It has not missed a beat since the power came back.'] : ['The tower clock’s movement, stopped at 3.17 with the rest.', 'The wheels are clean. Someone has kept it oiled.'],
};

/** Beats in which the passing bell can still call the parish (Chapter IV, before the vigil). */
const BELL_BEATS: Beat[] = ['carry', 'lowered', 'relight', 'kneel'];

/** Ellis's own thoughts when the night stalls: vague first, then specific. Never about the statues. */
export const HINTS: Partial<Record<Beat, readonly [string, string]>> = {
  approach: ['Grandad is at the rail. Under the red lamp.', 'Walk up the nave to the altar rail.'],
  sacristy: ['The fuse box. It will be in the sacristy.', 'The sacristy is on the right, toward the altar.'],
  restored: ['The archive lock released with the power.', 'The archive is on the left, back toward the door.'],
  return: ['The archive lock released with the power.', 'The archive is on the left, back toward the door.'],
  matins: ['He kept the keys and the Book on the archive desk.', 'The desk, in the archive. Take the keys, then read the Book.'],
  hidden: ['“The lamp. Not the gate.”', 'Behind the altar, a candle is still burning.'],
  carry: ['The red lamp hangs from a windlass on a pillar.', 'The pillar just right of the rail. Hold E to turn it.'],
  lowered: ['The flame that never went out is in my hand.', 'Oil from the sacristy shelf, if I have none. Then the lantern.'],
  kneel: ['Rule VI. A watcher kneeling at the rail.', 'Kneel at the rail.'],
  choice: ['His pen is on the rail.', 'Sign the Book, or leave by the gate.'],
};
/** Seconds without progress before each reminder: two thoughts, then the objective again. */
export const HINT_AT = [60, 120, 180] as const;

export const NOTE_TEXT = [
  'Ellis.',
  'They don’t move while they’re watched, so <s>look at</s> watch them. Watching’s no good in the dark. Keep a light on them.',
  'Never let one get within reach. Watching won’t save you then.',
  'Power is in the sacristy. The key is in the archive.',
  'Don’t leave me in the dark.',
  '— Grandad',
];

/** The chapel's clocks stopped at 3:17 on 18 April 1889. */
export const STOPPED_AT = 3 * 60 + 17;
/** Chapel minutes after the clock restarts, given real seconds since. */
export const chapelMinutes = (secondsRunning: number) => STOPPED_AT + secondsRunning / 60;

const GATE_X = 0, GATE_Z = 15.5, SLAM_TIME = 0.5;
const LAMP = new THREE.Vector3(1.9, 3.36, -12.7);
const AMBROSE = new THREE.Vector3(1.7, 1.06, -11.33);
const CABINET = new THREE.Vector3(12.8, 1.4, -7);

export class Story {
  beat: Beat = 'arrival';
  /** True while the note covers the view: the eyes are on the page, not the room. */
  reading = false;
  private clock = 0;
  private beatClock = 0;
  private slamAt = 2.8;
  private slamClock = -1;
  private nextStorm = 0;
  private stormDelay: { at: number; power: number } | null = null;
  private calledOut = false;
  private nearHim = false;
  private sawChange = false;
  private poseShifted = false;
  private darkClock = -1;
  private clockRunning = -1;
  private nextTick = 0;
  /** The Book of the Watch is open in front of the player. */
  bookOpen = false;
  /** The player has read Ambrose's last line. */
  readTheBook = false;
  cherubs?: Cherubs;
  private spread = 0;
  private countBroken = false;
  private emptyRail = false;
  private sawHimAtGate = false;
  private timers: number[] = [];
  private rng = (() => { let s = 317; return () => ((s = (Math.imul(s, 1664525) + 1013904223) | 0) >>> 0) / 4294967296; })();
  // ---- Chapter IV ----
  host?: StoryHost;
  /** The camera: the Sepulchre light is carried in front of it. */
  hand?: THREE.Object3D;
  /** The Sepulchre light is in the player's hand (walk only; no flashlight). */
  carrying = false;
  /** The crash made Ellis flinch: eyes shut while everything moves. */
  flinch = false;
  /** Reverse Tenebrae progress, 0..1. */
  relight = 0;
  /** The lamp oil from the sacristy is in hand. */
  oil = false;
  private lampDrop = 0;
  private crankAngle = 0;
  private crankHold = 0;
  private unlocked = false;
  private tableauDone = false;
  private sawNiche = false;
  private sawVeiled = false;
  private nearLight = false;
  // ---- Chapter V ----
  private vigilClock = 0;
  /** Waiting for a moment nobody is looking: Ambrose beside Ellis, the Book on the rail. */
  wantsAmbrose = false;
  wantsBook = false;
  /** Ambrose kneels beside Ellis (after first light). */
  ambroseHere = false;
  private sawAmbrose = false;
  // ---- The rest of the chapel (ending D) ----
  /** Prior Wakelin's letter has been read. */
  letterRead = false;
  /** The passing bell was rung during the Strepitus: the village is coming. */
  bellRung = false;
  /** A found page is up in front of the eyes (the room goes unwatched). */
  page: 'letter' | null = null;
  private pageClock = 0;
  private bellClock = -1;
  private sawLanterns = false;
  // ---- Guidance ----
  private stall = 0;
  private hinted = 0;
  private beaconClock = 0;

  constructor(private world: World, private sound: Soundscape, private horror: HorrorDirector, private angels: Angel[], private ui: StoryUi, private player: THREE.Vector3) {}

  /** Chapter I is still playing (it scripts the opening blackout). */
  get inChapterOne() { return CHAPTER_ONE.includes(this.beat); }

  /** A fresh run of the chapel begins with Chapter I. */
  start() {
    this.beat = 'arrival'; this.clock = 0; this.beatClock = 0; this.slamClock = -1; this.darkClock = -1; this.clockRunning = -1;
    this.calledOut = this.nearHim = this.sawChange = this.poseShifted = this.reading = false;
    this.resetMatins();
    this.resetChapterFour();
    this.oil = false; this.letterRead = this.bellRung = false;
    this.stormDelay = null; this.nextStorm = 16;
    this.world.gateHinge.rotation.y = this.world.GATE_OPEN;
    this.world.placeAmbrose('rail');
    this.world.setLampLife(1);
    this.world.setClock(STOPPED_AT);
    this.horror.holdOpening();
    this.stopVoice();
    this.voice?.prefetch(['vo-note']);
    this.sound.score?.compline(true);
    this.ui.chapterMark('I', 'COMPLINE');
    this.setObjective('');
    this.later(0.7, () => this.ui.card('I', 'Compline', 'Lighten our darkness, we beseech thee, O Lord.'));
  }

  /**
   * Resume from a checkpoint: after the power came back, after the key, after
   * the Book (chapter 1) or just after the Strepitus with the light in hand (chapter 2).
   */
  resume(powered: boolean, hasKey: boolean, chapter = 0, oil = false) {
    this.reading = false;
    this.stopVoice();
    this.resetMatins();
    this.resetChapterFour();
    this.oil = oil;
    this.world.placeAmbrose(chapter ? 'gate' : 'rail');
    this.world.gateHinge.rotation.y = 0;
    this.world.setLampLife(0);
    this.slamClock = 1; this.nextStorm = 12; this.stormDelay = null;
    this.clockRunning = powered ? 30 : -1;
    this.world.setClock(powered || chapter ? chapelMinutes(30) : STOPPED_AT);
    if (chapter === 2) {
      // Behind the altar with the light in hand, just after the Strepitus.
      this.readTheBook = true;
      this.setBeat('carry');
      this.carrying = true;
      this.world.holdLantern(this.hand ?? null);
      this.tableau(); this.tableauDone = true; this.sawNiche = true;
      this.ui.chapterMark('IV', 'STREPITUS');
      this.setObjective('Carry the light to the red lamp. Its windlass is on the nearest pillar.');
      this.sound.score?.dark(true);
    } else if (chapter === 3) {
      // Kneeling at the rail as the vigil begins, the chapel relit and its statues still.
      this.readTheBook = true;
      this.carrying = true;
      this.world.holdLantern(this.hand ?? null);
      this.tableau(); this.tableauDone = this.sawNiche = this.sawVeiled = true;
      this.world.setLampLife(1); this.world.setLampLit(true); this.relight = 1;
      for (const angel of this.angels) angel.active = false;
      if (this.cherubs) this.cherubs.frozen = true;
      this.beat = 'kneel';
      this.beginVigil();
    } else if (chapter === 1) {
      this.readTheBook = true;
      this.setBeat('hidden');
      this.ui.chapterMark('III', 'MATINS');
      this.setObjective('Find the light that was hidden behind the altar.');
      this.sound.score?.matins(true);
    } else if (hasKey || powered) {
      this.setBeat(hasKey ? 'matins' : 'return');
      this.setObjective(hasKey ? 'Read the Book of the Watch in the archive.' : 'Find the keys in the archive.');
      this.ui.chapterMark(hasKey ? 'III' : 'II', hasKey ? 'MATINS' : 'TENEBRAE');
      this.sound.score?.matins(true);
    } else {
      this.setBeat('sacristy');
      this.setObjective('Restore the power in the sacristy.');
      this.ui.chapterMark('II', 'TENEBRAE');
      this.sound.score?.dark(true);
    }
  }

  /** Statues stay asleep until the story lets them wake. */
  allowWake(index: number) {
    if (STILL.includes(this.beat)) return false;
    if (this.inChapterOne) return index === 0 && this.beat === 'tenebrae';
    if (this.beat === 'sacristy' || this.beat === 'restored') return index === 0;
    return true;
  }

  /** Handles the story's own interactions. Returns true when consumed. */
  interact(id: string) {
    if (id !== 'note') return false;
    if (this.beat === 'reading') { this.closeNote(); return true; }
    if (this.beat !== 'approach' && this.beat !== 'arrival' && this.beat !== 'read') return true;
    this.setBeat('reading');
    this.ui.note(true);
    this.sound.score?.paper();
    this.voice?.play(['vo-note']);
    return true;
  }

  closeNote() {
    if (this.beat !== 'reading') return;
    this.reading = false;
    this.ui.note(false);
    this.setBeat('read');
    this.setObjective('');
    window.setTimeout(() => { if (this.beat === 'read') this.ui.subtitle('His eyes are open.', 4.5); }, 900);
  }

  /** The director saw the first changed statue. */
  onRealization() {
    this.sawChange = true;
    this.sound.score?.reveal();
  }

  /** The candle wave has reached the door. */
  onDark(lightOn: boolean) {
    if (this.beat !== 'tenebrae') return;
    this.darkClock = 0;
    this.sound.score?.dark(true);
    if (!lightOn) this.ui.subtitle('My flashlight.', 3);
  }

  /** The switch cabinet in the sacristy came back on. */
  onPower() {
    this.sound.score?.powerOn(CABINET.x, CABINET.z);
    if (this.beat === 'sacristy') { this.setBeat('restored'); this.setObjective('Find the keys in the archive.'); }
    this.sound.score?.matins(true);
    window.setTimeout(() => {
      if (this.clockRunning >= 0) return;
      // After 137 years, the clock above the door moves again.
      const at = this.world.CLOCK_POSITION;
      this.sound.score?.clockStart(at.x, at.y, at.z);
      this.clockRunning = 0; this.nextTick = 1.3;
      window.setTimeout(() => { this.sound.score?.clockChime(at.x, at.y, at.z); }, 1500);
      window.setTimeout(() => { this.ui.subtitle('Above the door, a clock has started ticking.', 5); }, 2300);
    }, 2600);
  }

  /** Read the open spread aloud, after Ashcombe's cylinder if it is still playing beside the desk. */
  private readSpread() { this.voice?.play(SPREAD_CLIPS[this.spread], Math.max(0, this.cylinderUntil - this.clock)); }

  private resetMatins() {
    this.cylinderUntil = 0;
    this.bookOpen = this.readTheBook = this.countBroken = this.emptyRail = this.sawHimAtGate = false;
    this.spread = 0;
    this.timers.forEach((t) => clearTimeout(t)); this.timers = [];
    this.ui.book(false, 0);
  }

  private later(seconds: number, fn: () => void) { this.timers.push(window.setTimeout(fn, seconds * 1000)); }

  /** The Book of the Watch: the room goes unwatched while the page fills the view. */
  openBook() {
    if (this.bookOpen || this.inChapterOne) return;
    this.bookOpen = true;
    this.ui.book(true, this.spread);
    this.sound.score?.pageTurn();
    this.readSpread();
    this.later(0.4, () => { if (this.bookOpen) this.reading = true; });
    if (BOOK[this.spread].reversal) this.reversal();
  }

  /** Turn forward (1) or back (-1). Turning past the last spread closes the book. */
  turn(delta: number) {
    if (!this.bookOpen) return;
    const next = this.spread + delta;
    if (next >= BOOK.length) { this.closeBook(); return; }
    if (next < 0) return;
    this.spread = next;
    this.ui.book(true, this.spread);
    this.sound.score?.pageTurn();
    this.readSpread();
    if (BOOK[this.spread].reversal) this.reversal();
  }

  closeBook() {
    if (!this.bookOpen) return;
    this.bookOpen = false; this.reading = false;
    this.ui.book(false, this.spread);
    if (this.readTheBook && this.beat === 'matins') {
      this.setBeat('hidden');
      this.setObjective('Find the light that was hidden behind the altar.');
      // Nobody can see the rail or the gate from in here.
      this.world.placeAmbrose('gate');
    }
  }

  private reversal() {
    if (this.readTheBook) return;
    this.readTheBook = true;
    this.sound.score?.reveal();
  }

  /** Called with the gate key in hand. Returns the ending it leads to. */
  openGate(): 'open-gate' | 'first-light' | 'all-eyes' {
    // After Lauds the gate is only a way home (ending B), or out to the village that
    // came (ending D); before it, the seal (ending C).
    if (this.beat === 'dawn' || this.beat === 'choice') return this.bellRung ? 'all-eyes' : 'first-light';
    return 'open-gate';
  }

  /** The keys came off the desk. */
  onKeys() {
    this.sound.score?.keys();
    this.stall = 0; this.hinted = 0;
    this.ui.subtitle('Two keys on one ring. The small one is stamped with a lamp.', 5);
    if (!this.readTheBook) this.setObjective('Read the Book of the Watch.');
  }

  private playCylinder() {
    const at = this.world.PHONOGRAPH_POSITION;
    const first = this.sound.score?.phonograph(at.x, at.y, at.z) ?? -1;
    if (first < 0) return;
    // About 41 seconds of speech: the Book waits for him rather than talking over him.
    this.cylinderUntil = this.clock + first + 41;
    // Captions, timed by each line's share of about 41 seconds of speech.
    const total = CYLINDER_LINES.reduce((n, line) => n + line.length, 0);
    let t = first;
    for (const line of CYLINDER_LINES) {
      const length = (line.length / total) * 41;
      // Captions only within earshot of the horn.
      this.later(t, () => { if (this.player.distanceTo(at) < 9) this.ui.subtitle(`“${line}”`, length + 0.4); });
      t += length;
    }
  }

  /** The lamp oil from the sacristy shelf. */
  onOil() {
    this.oil = true;
    this.stall = 0; this.hinted = 0;
    this.sound.score?.oilPickup();
    this.ui.subtitle('A tin of lamp oil. Half full.', 3.5);
    if (this.beat === 'lowered') this.setObjective('Light the lamp from the lantern.');
  }

  // ---- The watch-house, the crypt and the tower -----------------------------------------

  /** Looking closely at something: two lines, the second a moment later. */
  examine(id: string, powered: boolean) {
    const lines = EXAMINE[id]?.(powered);
    if (!lines) return;
    this.ui.subtitle(lines[0], 4.5);
    this.later(4.6, () => this.ui.subtitle(lines[1], 4.5));
  }

  /** Breaking the seal: the letter fills the view, and the room is unwatched while it does. */
  openLetter() {
    if (this.page) return;
    this.page = 'letter'; this.pageClock = 0;
    this.sound.score?.paper();
    this.ui.page(WAKELIN_LETTER, 'PUT THE LETTER DOWN');
    this.voice?.play(['vo-wakelin-letter']);
  }

  closePage() {
    if (!this.page) return;
    this.page = null; this.reading = false;
    this.ui.page(null);
    if (!this.letterRead) {
      this.letterRead = true;
      this.later(.8, () => this.ui.subtitle('“When one cannot hold them, let every eye in the parish come.”', 6));
      if (BELL_BEATS.includes(this.beat)) this.later(7, () => this.ui.subtitle('The passing bell. It hangs in the tower, over the gate.', 5));
    }
  }

  /** Ashcombe's last cylinder, on its machine in the chamber. */
  playLastCylinder() {
    const at = LAST_CYLINDER;
    let t = this.sound.score?.lastCylinder(at.x, at.y, at.z) ?? 2.4;
    this.later(.4, () => this.ui.subtitle('The wax is worn almost smooth. A voice, under the hiss.', 3.5));
    for (const line of LAST_CYLINDER_LINES) {
      const length = 2.2 + line.length * .055;
      this.later(t + 2, () => { if (this.player.distanceTo(at) < 7) this.ui.subtitle(`“${line}”`, length + .3); });
      t += length;
    }
  }

  /** The bell can call the parish now (the letter read, Chapter IV, not yet rung). */
  get canRing() { return !this.bellRung && BELL_BEATS.includes(this.beat); }

  /** Pulling the bell rope. Returns true when the parish has been called. */
  ringBell() {
    if (this.bellRung) { this.ui.subtitle('Its last toll is still in the stone.', 3.5); return false; }
    if (!this.letterRead) { this.ui.subtitle('The passing bell. It is rung when someone in the parish is dying.', 5); return false; }
    if (!BELL_BEATS.includes(this.beat)) { this.ui.subtitle('“When one cannot hold them.” Not yet.', 4); return false; }
    this.bellRung = true; this.bellClock = 0;
    return true;
  }

  // ---- Chapter IV: Strepitus ------------------------------------------------------------

  /** Put the lantern, the lamp, the windlass and the veiled figures back as the night began. */
  resetChapterFour() {
    this.carrying = this.flinch = this.unlocked = this.tableauDone = this.sawNiche = this.sawVeiled = this.nearLight = false;
    this.relight = 0; this.lampDrop = 0; this.crankAngle = 0; this.crankHold = 0;
    this.world.holdLantern(null); this.world.setLampDrop(0); this.world.setLampLit(false); this.world.setWindlassLocked(true); this.world.setCrank(0);
    this.world.restoreVeiled();
    this.sound.score?.windlass(false, WINDLASS.x, WINDLASS.y, WINDLASS.z);
    this.vigilClock = 0; this.wantsAmbrose = this.wantsBook = this.sawAmbrose = this.ambroseHere = false;
    this.world.setDawn(0); this.world.showRailBook(false); this.world.hideAmbrose(false); this.world.clearWeather(false);
    this.sound.score?.vigil(false);
    this.closePage(); this.bellClock = -1; this.sawLanterns = false;
    this.world.annex.procession(-1); this.world.annex.villageLights(this.bellRung ? 1 : 0); this.sound.score?.crowd(false);
  }

  /** Lifting the Sepulchre light sets off the Strepitus. */
  takeLight() {
    if (this.beat !== 'hidden') return;
    this.setBeat('strepitus');
    this.carrying = true; this.flinch = true; this.tableauDone = false;
    this.world.holdLantern(this.hand ?? null);
    this.stopVoice();
    this.sound.score?.strepitus();
    this.sound.hush(6);
    // The supply trips, and Ashcombe's clock stops again where it stands.
    this.host?.tripPower();
    this.clockRunning = -1;
    this.host?.grace(4.5);
  }

  /** Everything moves at once, while the crash has Ellis's eyes shut. */
  private tableau() {
    TABLEAU.angels.forEach(([x, z], i) => {
      const angel = this.angels[i];
      if (!angel) return;
      angel.group.position.set(x, 0, z);
      angel.group.rotation.y = Math.atan2(SEPULCHRE_STAND.x - x, SEPULCHRE_STAND.z - z);
      angel.setPose(2); angel.path = []; angel.pathTimer = 0; angel.active = true;
    });
    this.world.releaseVeiled(TABLEAU.veiled);
    this.cherubs?.faceAll(TABLEAU.cherubsFace[0], TABLEAU.cherubsFace[1]);
    this.world.moon.shadow.needsUpdate = true;
  }

  /** One frame of turning the windlass (while the player holds it). */
  crank(dt: number) {
    if (this.beat !== 'carry') return;
    if (!this.unlocked) {
      this.unlocked = true;
      this.world.setWindlassLocked(false);
      this.sound.score?.keys();
      this.ui.subtitle('The small key turns in the padlock.', 3.5);
    }
    if (this.crankHold <= 0) this.sound.score?.windlass(true, WINDLASS.x, WINDLASS.y, WINDLASS.z);
    this.crankHold = 0.12;
    this.lampDrop = Math.min(1, this.lampDrop + dt / CRANK_SECONDS);
    this.crankAngle -= dt * 5;
    this.world.setLampDrop(this.lampDrop); this.world.setCrank(this.crankAngle);
    if (this.lampDrop >= 1) {
      this.crankHold = 0;
      this.sound.score?.windlass(false, WINDLASS.x, WINDLASS.y, WINDLASS.z);
      this.setBeat('lowered');
      this.ui.subtitle('The lamp is down. Its glass is cold.', 4);
      this.setObjective(this.oil ? 'Light the lamp from the lantern.' : 'The lamp is dry. Bring the oil from the sacristy.');
    }
  }

  /** How far down the lamp is, 0..1 (for the hold bar). */
  get lowering() { return this.lampDrop; }

  /** Pour the oil and light the lamp from the flame that never went out. */
  lightLamp() {
    if (this.beat !== 'lowered' || !this.oil) return;
    this.setBeat('relight');
    this.sound.score?.lampLight(LAMP.x, LAMP.y - LAMP_DROP, LAMP.z);
    this.world.setLampLife(1); this.world.setLampLit(true);
    this.relight = 0;
    this.setObjective('');
    // Rule VI, half kept: the Carved and the cherubs stop where they stand.
    for (const angel of this.angels) { angel.active = false; angel.path = []; }
    if (this.cherubs) this.cherubs.frozen = true;
  }

  /** Development: move the vigil clock on (the Veiled keep their places). */
  advanceVigil(seconds: number) { if (this.beat === 'vigil') this.vigilClock += seconds; }

  /** Kneeling at the rail begins the vigil (Chapter V). Returns true when it does. */
  kneel() {
    if (this.beat !== 'kneel') return false;
    this.beginVigil();
    return true;
  }

  // ---- Chapter V: Lauds ------------------------------------------------------------------

  private beginVigil() {
    this.setBeat('vigil'); this.vigilClock = 0;
    this.stopVoice();
    this.world.setDawn(0);
    this.ui.card('V', 'Lauds', 'Keep watch until first light.');
    this.ui.chapterMark('V', 'LAUDS');
    this.setObjective('Keep watch until first light.');
    this.sound.score?.vigil(true);
    this.host?.beginVigil();
    this.later(3, () => { if (this.beat === 'vigil') this.ui.subtitle('“Let him who keeps the watch kneel, and not rise.”', 5); });
    this.later(11, () => { if (this.beat === 'vigil') this.ui.subtitle('The lamp holds the angels. “The eldest heed nothing but the eye.”', 6); });
  }

  /** Lauds: first light through the rose window, and they sleep in the stone. */
  private firstLight() {
    this.setBeat('dawn');
    this.world.setDawn(1); this.world.setLampLife(1);
    this.host?.endVigil();
    for (const angel of this.angels) { angel.active = false; angel.path = []; }
    if (this.cherubs) this.cherubs.frozen = true;
    this.sound.score?.lauds();
    this.setObjective('');
    this.ui.subtitle('“They wake at Compline and sleep at Lauds.”', 5);
    if (this.bellRung) {
      this.world.annex.standAtGate(true);
      this.later(12, () => this.ui.subtitle('The gate is ringed with people from the village. Every one of them is watching.', 6));
    }
    this.later(3.5, () => { this.wantsAmbrose = true; });
    this.later(7, () => { this.wantsBook = true; });
  }

  /** Ambrose is kneeling beside Ellis now (placed while nobody looked). */
  onAmbrosePlaced() { this.wantsAmbrose = false; this.ambroseHere = true; }

  /** Ellis has seen him there. */
  onSawAmbrose() {
    if (this.sawAmbrose) return;
    this.sawAmbrose = true;
    this.ui.subtitle('His eyes are closed now.', 5);
  }

  /** The Book of the Watch and Ambrose's pen lie on the rail. */
  onRailBook() {
    this.wantsBook = false;
    if (this.beat !== 'dawn') return;
    this.setBeat('choice');
    this.setObjective('Sign the Book of the Watch, or leave by the gate.');
  }

  /** Signing the Book (ending A). Returns true when it ends the night. */
  sign() {
    if (this.beat !== 'choice') return false;
    this.setBeat('kept');
    this.setObjective('');
    this.sound.score?.pen();
    return true;
  }

  /** Standing during the vigil breaks Rule VI: nothing keeps its place. */
  breakWatch() {
    if (this.beat !== 'vigil') return;
    this.setBeat('broken');
    for (const angel of this.angels) angel.active = true;
    if (this.cherubs) this.cherubs.frozen = false;
    this.sound.score?.reveal();
    this.ui.subtitle('You stood. Nothing keeps its place now.', 5);
    this.setObjective('Stay alive until first light.');
  }

  update(dt: number) {
    this.clock += dt; this.beatClock += dt;
    this.storms(dt);
    this.gate(dt);
    this.tickClock(dt);
    const toHim = Math.hypot(this.player.x - AMBROSE.x, this.player.z - AMBROSE.z);

    if (this.beat === 'arrival' || this.beat === 'approach') {
      if (this.slamClock < 0 && (this.clock >= this.slamAt || this.player.z < 12.2)) this.slam();
      if (!this.calledOut && toHim < 10) { this.calledOut = true; this.ui.subtitle('Grandad?', 3); this.setBeat('approach'); }
      if (!this.nearHim && toHim < 2.9) { this.nearHim = true; this.setObjective('Read the note in his hand.'); }
    }
    if (this.beat === 'reading' && !this.reading && this.beatClock > 0.38) {
      // The page now fills the view: the room is unobserved.
      this.reading = true;
      if (!this.poseShifted) {
        this.poseShifted = true;
        const angel = this.angels[0];
        angel.setPose(1);
        angel.group.rotation.y = Math.atan2(this.player.x - angel.group.position.x, this.player.z - angel.group.position.z);
        this.world.moon.shadow.needsUpdate = true;
      }
    }
    // The lamp waits for Grandad's voice to finish the note (at most 30 s after it is put down).
    if (this.beat === 'read' && this.beatClock > (this.sawChange ? 3.2 : 9) && (!this.voice?.speaking || this.beatClock > 30)) {
      this.setBeat('gutter');
      this.sound.score?.lampGutter(LAMP.x, LAMP.y, LAMP.z, 2.9);
    }
    if (this.beat === 'gutter') {
      const t = this.beatClock / 2.9;
      // A starving flame: stutters that get longer, then nothing.
      const stutter = Math.sin(this.clock * 31) * Math.sin(this.clock * 17.3) > 0.35 - t * 0.9 ? 0.25 : 1;
      this.world.setLampLife(Math.max(0, (1 - t * t) * stutter));
      if (t >= 1) {
        this.world.setLampLife(0);
        this.sound.score?.compline(false, true);
        this.sound.hush(2.4);
        this.setBeat('hush');
      }
    }
    if (this.beat === 'hush' && this.beatClock > 1.9) {
      this.setBeat('tenebrae');
      this.horror.beginTenebrae(STORY_TENEBRAE);
      this.sound.score?.tenebrae(STORY_TENEBRAE.darkAt);
    }
    if (this.beat === 'tenebrae' && this.darkClock >= 0) {
      this.darkClock += dt;
      // A strike shows what moved while the candles were dying.
      if (this.darkClock > 2.4 && this.darkClock - dt <= 2.4) this.strike(0.7, 0.9);
      if (this.darkClock > 4.2) {
        this.setBeat('sacristy');
        this.ui.card('II', 'Tenebrae', 'The candles go out from the altar to the door.');
        this.ui.chapterMark('II', 'TENEBRAE');
        this.setObjective('Restore the power in the sacristy.');
      }
    }
    // Chapter II: leaving the sacristy with the lights back on.
    if (this.beat === 'restored' && this.beatClock > 4 && this.player.x < 7.3) {
      this.setBeat('return');
      const second = this.angels[1];
      this.sound.scrape(second.group.position.x, second.group.position.z, 99);
      this.ui.subtitle('A second set of footsteps. You are not alone on the way back.', 6);
    }
    // Chapter III begins at the archive door, with a voice from 1889.
    if (this.beat === 'return' && this.player.x < -7.35) {
      this.setBeat('matins');
      this.ui.card('III', 'Matins', 'Watch and pray.');
      this.ui.chapterMark('III', 'MATINS');
      this.later(1.4, () => this.playCylinder());
    }
    // While the Book holds the eye, a cherub that was not here comes in.
    if (this.bookOpen && this.reading && !this.countBroken && this.cherubs) {
      this.countBroken = this.cherubs.relocate({ x: -8.75, y: 0, z: 5.05, look: [-11, 7], pose: 'mourning' }, this.player);
    }
    // After the Book: the rail is empty, and he is kneeling at the gate.
    if (this.beat === 'hidden') {
      if (!this.emptyRail && this.player.x > -7.1) { this.emptyRail = true; this.later(1.2, () => this.ui.subtitle('The rail is empty.', 4)); }
      if (!this.sawHimAtGate && Math.hypot(this.player.x - 0.62, this.player.z - 14.8) < 9) { this.sawHimAtGate = true; this.ui.subtitle('He is kneeling at the gate. Facing out.', 5); }
      if (!this.nearLight && Math.hypot(this.player.x - SEPULCHRE_STAND.x, this.player.z - SEPULCHRE_STAND.z) < 2.6) { this.nearLight = true; this.ui.subtitle('Behind the altar, a candle is still burning.', 4.5); }
    }
    // Ellis's own thoughts when the night stalls (never while a page holds the eye).
    const hints = HINTS[this.beat];
    if (hints && !this.bookOpen && !this.page) {
      this.stall += dt;
      if (this.hinted < HINT_AT.length && this.stall > HINT_AT[this.hinted]) {
        if (this.hinted < 2) this.ui.subtitle(hints[this.hinted], 6);
        else if (this.objectiveText) this.ui.objective(this.objectiveText);
        this.hinted++;
      }
    }
    // Now and then a small sound at the goal, while the player is far from it.
    const beacon = this.beat === 'sacristy' ? CABINET : this.beat === 'hidden' ? SEPULCHRE_STAND : null;
    if (beacon) {
      this.beaconClock -= dt;
      if (this.beaconClock <= 0 && Math.hypot(this.player.x - beacon.x, this.player.z - beacon.z) > 4) {
        this.beaconClock = 7;
        if (this.beat === 'sacristy') this.sound.noiseHit(.07, 3400, .1, beacon.x, beacon.z);
        else this.sound.noiseHit(.14, 900, .08, beacon.x, beacon.z);
      }
    }
    // At first light the Book appears on the rail only while unwatched: nudge a player who stares.
    if (this.beat === 'dawn' && this.beatClock > 12 && this.beatClock - dt <= 12) this.ui.subtitle('Close your eyes. Just for a moment.', 4);
    this.voiceCaption();
    // A found page covers the view once it is up: the room goes unwatched.
    if (this.page) { this.pageClock += dt; if (this.pageClock > .38) this.reading = true; }
    // The passing bell: nine tolls, three by three, then the village wakes below the hill.
    if (this.bellClock >= 0) {
      const before = this.bellClock; this.bellClock += dt;
      for (let i = 0; i < 9; i++) {
        const at = i * 2.7 + Math.floor(i / 3) * 1.6;
        if (this.bellClock > at && before <= at) { this.sound.score?.passingBell(BELL.x, BELL.y, BELL.z); this.world.annex.toll(); }
      }
      if (before <= 1.5 && this.bellClock > 1.5) this.ui.subtitle('Nine tolls, three by three. The passing bell for a man.', 5);
      if (before <= 30 && this.bellClock > 30) this.ui.subtitle('Down the hill, a window lights. Then another.', 5);
      this.world.annex.villageLights((this.bellClock - 28) / 40);
      if (this.bellClock > 70) this.bellClock = -1;
    }
    // Chapter IV. The crash, then everything has moved.
    if (this.beat === 'strepitus') {
      if (!this.tableauDone && this.beatClock > 0.3) { this.tableauDone = true; this.tableau(); }
      if (this.flinch && this.beatClock > 1.15) this.flinch = false;
      // The title comes up over the shut eyes and is gone before the turn.
      if (this.beatClock > 0.35 && this.beatClock - dt <= 0.35) {
        this.ui.card('IV', 'Strepitus', 'The veil of the temple was rent in twain.', 3.4);
        this.ui.chapterMark('IV', 'STREPITUS');
      }
      if (this.beatClock > 4.2) {
        this.setBeat('carry');
        this.setObjective('Carry the light to the red lamp. Its windlass is on the nearest pillar.');
        this.sound.score?.dark(true);
      }
    }
    if (this.beat === 'carry' || this.beat === 'lowered') {
      if (!this.sawNiche && Math.hypot(this.player.x - SEPULCHRE_STAND.x, this.player.z - SEPULCHRE_STAND.z) > 1.3) { this.sawNiche = true; this.later(0.5, () => this.ui.subtitle('Above the recess, the niche is empty.', 4.5)); }
      if (!this.sawVeiled && this.world.veiledFigures.some((f) => Math.hypot(f.position.x - this.player.x, f.position.z - this.player.z) < 5.5)) {
        this.sawVeiled = true; this.ui.subtitle('The figure from the niche. It does not answer to the light.', 5);
      }
      // The ratchet falls silent a moment after the hands leave the crank.
      if (this.crankHold > 0) { this.crankHold -= dt; if (this.crankHold <= 0) this.sound.score?.windlass(false, WINDLASS.x, WINDLASS.y, WINDLASS.z); }
    }
    // Chapter V: the vigil, until first light floods the rose window.
    if (this.beat === 'vigil' || this.beat === 'broken') {
      this.vigilClock += dt;
      const t = this.vigilClock;
      this.world.setDawn(Math.min(1, t / LAUDS_AT));
      // The stopped clock in the archive strikes behind you, twice.
      for (const at of [24, 51]) if (t > at && t - dt <= at) this.sound.score?.clockChime(ARCHIVE_CLOCK.x, ARCHIVE_CLOCK.y, ARCHIVE_CLOCK.z);
      // The new oil catches badly once: the lamp gutters, and holds.
      if (t > 37 && t - dt <= 37) this.sound.score?.lampGutter(LAMP.x, LAMP.y, LAMP.z, 3.5);
      this.world.setLampLife(t > 37 && t < 40.5 ? 1 - .6 * Math.sin((t - 37) / 3.5 * Math.PI) * (.6 + .4 * Math.sin(t * 29)) : 1);
      // The parish answers the bell: lanterns come up the hill all through the vigil.
      if (this.bellRung) {
        this.world.annex.procession(t / LAUDS_AT);
        if (t > 6 && t - dt <= 6) this.sound.score?.crowd(true);
        if (!this.sawLanterns && t > 34) { this.sawLanterns = true; this.ui.subtitle('Behind you, beyond the gate: footsteps on the path. Lanterns, coming up the hill.', 6); }
      }
      if (t >= LAUDS_AT) this.firstLight();
    }
    // The light flows back: the lamp catches and rises, and the candles return altar to door.
    if (this.beat === 'relight') {
      const t = this.beatClock;
      if (t > 1.5 && t - dt <= 1.5) this.sound.score?.light();
      this.relight = THREE.MathUtils.clamp((t - 1.8) / RELIGHT_SECONDS, 0, 1);
      const up = THREE.MathUtils.smoothstep(t, 2.5, 9);
      this.world.setLampDrop(1 - up); this.world.setCrank(this.crankAngle + up * 22);
      if (t > 3 && t - dt <= 3) this.ui.subtitle('The red lamp is burning.', 4);
      if (t > 8.5 && t - dt <= 8.5) this.ui.subtitle('They have stopped where they stand.', 5);
      if (t > RELIGHT_SECONDS + 3) {
        this.setBeat('kneel');
        this.setObjective('Kneel at the rail.');
        this.ui.subtitle('Rule VI: “While it burns before a watcher kneeling at the rail, they keep their places.”', 7);
      }
    }
  }

  private setBeat(beat: Beat) { this.beat = beat; this.beatClock = 0; this.stall = 0; this.hinted = 0; }

  /** The current objective, kept so a stalled player can be reminded of it. */
  objectiveText = '';
  private setObjective(text: string) { this.objectiveText = text; this.ui.objective(text); }

  /** The reading voice, when the score exists. */
  private get voice() { return this.sound.score?.voice; }
  private captioned = '';
  /** When Ashcombe's archive cylinder stops speaking (story clock). */
  private cylinderUntil = 0;
  /** Silence the reading voice (the run ended, or something louder happened). */
  stopVoice() { this.voice?.stop(); this.captioned = ''; }

  /** Caption a clip once no page, book or note is in front of the eyes. */
  private voiceCaption() {
    const current = this.voice?.current;
    if (!current || current.id === this.captioned || this.page || this.bookOpen || this.beat === 'reading') return;
    const clip = CLIPS.find((c) => c.id === current.id);
    if (!clip) return;
    this.captioned = current.id;
    const remaining = current.duration - current.elapsed;
    if (remaining < 0.5) return;
    const text = clip.text.replace(/\s+/g, ' ');
    const first = text.match(/^.*?[.!?…](?=\s|$)/)?.[0] ?? text;
    this.ui.subtitle(text.length > 140 ? `${first}…` : text, remaining);
  }

  private tickClock(dt: number) {
    if (this.clockRunning < 0) return;
    this.clockRunning += dt;
    this.world.setClock(chapelMinutes(this.clockRunning));
    this.nextTick -= dt;
    if (this.nextTick <= 0) {
      const at = this.world.CLOCK_POSITION;
      this.sound.score?.clockTick(at.x, at.y, at.z);
      this.nextTick += 1;
    }
  }

  private slam() {
    this.slamClock = 0;
    this.sound.score?.gateSlam(GATE_X, GATE_Z);
    window.setTimeout(() => { this.strike(1, 0.25); this.sound.score?.windGust(); }, SLAM_TIME * 1000 + 60);
    window.setTimeout(() => this.ui.subtitle('The gate has locked behind me.', 4), 1300);
  }

  private gate(dt: number) {
    if (this.slamClock < 0 || this.slamClock > SLAM_TIME + 1) return;
    this.slamClock += dt;
    const t = Math.min(1, this.slamClock / SLAM_TIME);
    // Accelerates shut, hits its stop, and shudders once.
    const swing = this.world.GATE_OPEN * (1 - t * t * t);
    const shudder = t >= 1 ? Math.sin((this.slamClock - SLAM_TIME) * 46) * Math.exp(-(this.slamClock - SLAM_TIME) * 9) * 0.035 : 0;
    this.world.gateHinge.rotation.y = swing + shudder;
  }

  /** Lightning now; thunder after a delay that tells you how close it was. */
  private strike(power: number, thunderDelay: number) {
    this.world.lightning(power);
    this.stormDelay = { at: thunderDelay, power };
  }

  private storms(dt: number) {
    if (this.stormDelay) {
      this.stormDelay.at -= dt;
      if (this.stormDelay.at <= 0) { this.sound.score?.thunder(this.stormDelay.power); this.stormDelay = null; }
    }
    if (this.slamClock < 0) return;
    this.nextStorm -= dt;
    if (this.nextStorm <= 0) {
      const power = 0.3 + this.rng() * 0.5;
      this.strike(power, 0.6 + (1 - power) * 2.4);
      this.nextStorm = 20 + this.rng() * 26;
    }
  }
}
