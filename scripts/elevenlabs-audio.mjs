// Generate the Chapter I score cues and sound effects with ElevenLabs.
//
//   node --env-file=.env scripts/elevenlabs-audio.mjs            # missing files only
//   node --env-file=.env scripts/elevenlabs-audio.mjs fx-thunder-near --force
//
// Needs ELEVENLABS_API_KEY in .env (never commit it). Files land in
// public/assets; a receipt with the prompt and settings (no key) is written
// next to the source assets. The game synthesizes every cue itself when a
// file is missing, so nothing here is required to play.
import fs from 'node:fs/promises';

const key = process.env.ELEVENLABS_API_KEY;
if (!key) throw new Error('Set ELEVENLABS_API_KEY in .env first.');

const SOUNDS = [
  ['fx-gate-slam', 3, false, 'A heavy wrought-iron church gate swinging shut on rusted hinges and slamming hard against its iron frame: a short metallic squeal first, then a violent ringing clang, a heavy latch dropping into place, and a long metallic shudder fading out. Outdoors at night in light rain, close and physical. No music, no voices.'],
  ['fx-thunder-near', 7, false, 'A close lightning strike heard from inside a large stone church: a sharp tearing crack of thunder directly overhead, then a deep, heavy rolling rumble that slowly travels away, with rain on the roof. Powerful low end. No music, no voices.'],
  ['fx-lamp-gutter', 3.2, false, 'Close, intimate sound of a small oil lamp flame starving and guttering out: irregular soft crackles and sputters of a dying wick, weaker and further apart, ending with one tiny final puff, then silence. Very quiet room. No music, no voices.'],
  ['music-tenebrae', 7.6, false, 'Cinematic horror riser for candles going out one by one in a dark cathedral: starts almost silent, a slow swelling cluster of dissonant low strings and a distant wordless choir rising in tension over soft rhythmic ticking, building to one enormous deep sub-bass stone boom at the very end, then instant silence. No melody, no drum kit, no words.'],
  ['music-reveal', 3, false, 'A cold horror stinger: a sudden low swell of dissonant cellos and basses with a thin glassy high violin harmonic scraping above, cut off abruptly, with a long cathedral reverb tail. No percussion, no voices.'],
  ['music-compline', 22, true, 'Seamless loop. A distant wordless choir softly sings a slow, mournful plainchant in a minor church mode, heard faintly through the thick stone walls of an old chapel at night, over a low pipe organ drone, in long cathedral reverb. Haunting, sacred and uneasy. Very quiet and sparse. No drums, no lyrics, no modern sounds.'],
  ['fx-power-on', 4.5, false, 'A heavy Victorian knife switch thrown in a stone room: a hard mechanical clunk, a relay snapping shut, an old dynamo whining up to speed, then the low electric hum and faint buzzing of old filament lamps flickering on. Close, physical. No music, no voices.'],
  ['fx-clock-start', 2.5, false, 'An old electric wall clock jolting back into motion after decades stopped: a stiff mechanical shudder, small gears grinding loose, a spring releasing, then one heavy brass tick. Close, dry, in a quiet stone room. No music, no voices.'],
  ['fx-clock-tick', 0.6, false, 'One single heavy tick of an old wall clock escapement: a crisp brass click with a short wooden resonance from the clock case. Dry, close, isolated. No music.'],
  ['fx-clock-chime', 5, false, 'One deep, slow strike of an old church clock bell inside a stone chapel: a heavy bronze bong with a long shimmering decay and cathedral reverb. A single strike only. No music, no voices.'],
  ['fx-oil-pickup', 1.5, false, 'Picking up a small tin oil can from a wooden shelf: a light metallic clink, a soft scrape of tin on wood, and lamp oil sloshing inside. Close, dry, quiet. No music, no voices.'],
  ['music-matins', 22, true, 'Seamless loop. Tense, sparse dark ambient for a horror game: a slow low cello drone, a faint steady clock-like pulse, distant stone creaks and cold air in a large church at night. Anxious, restrained, almost silent. No melody, no drums, no voices.'],
  ['fx-phonograph-start', 2.5, false, 'An antique wax-cylinder phonograph starting up: a clockwork motor whirring into speed, a needle dropping onto a spinning wax cylinder, then soft crackle and hiss. Close, dry. No music, no voices.'],
  ['fx-page-turn', 1.2, false, 'A heavy old vellum page of a large antique book turning slowly: a dry, crisp rustle and a soft settling. Close, in a quiet room. No music.'],
  ['fx-keys', 1.2, false, 'Lifting an iron ring holding two heavy old iron keys from a wooden desk: metallic clinks and a short jingle. Close, dry. No music.'],
  ['music-dark', 20, true, 'Seamless loop. Total darkness inside a vast stone church: a very low breathing sub-bass drone, faint distant rain on old leaded windows, an occasional far-off detuned organ tone, and almost-silent unsettling air. Sparse, cold and oppressive. No melody, no rhythm, no voices.'],
  // Chapter IV: Strepitus.
  ['fx-strepitus', 6, false, 'One single colossal impact inside a vast, empty stone cathedral at night, as if a great stone slab crashed down onto the flagstones: a deep, shattering boom felt in the chest, stone grinding and a brief rain of grit and pebbles, then an enormous ringing reverberation that decays slowly into near silence. Extremely powerful and sub-heavy. No music, no voices.'],
  ['fx-windlass', 3.5, true, 'Seamless loop. An old iron windlass winch cranked slowly by hand in a stone church: a ratchet pawl clicking over a cast-iron gear wheel, heavy chain links running over a pulley, iron creaking under load. Close, dry, steady rhythm. No music, no voices.'],
  ['fx-lamp-light', 3, false, 'Lamp oil poured from a small tin into a hanging brass oil lamp, a short glugging pour, then a candle flame touched to the wick and a small soft whoomp as the oil catches and settles into a gentle flutter. Close and intimate in a quiet stone room. No music, no voices.'],
  ['music-light', 12, false, 'A slow warm swell of a distant wordless choir and a soft pipe organ in a vast dark cathedral, like light returning: it begins almost silent, blooms into a sustained radiant major chord with one faint unresolved note inside it, then gently fades away with a long cathedral reverb. Beautiful and slightly uncanny. No percussion.'],
  // Chapter V: Lauds.
  ['music-vigil', 22, true, 'Seamless loop. A held, breathless vigil in a candlelit stone church before dawn: a very low sustained string drone, a faint wordless choir humming one unresolved note, an almost inaudible slow heartbeat pulse, and thin high glassy harmonics. Restrained, tense and sacred. No melody, no percussion hits.'],
  ['music-lauds', 14, false, 'First light through a rose window after a night of terror: a distant wordless choir and a soft pipe organ begin in a hush and slowly bloom into a radiant, luminous major chord, warm and sacred, with a long cathedral reverb, ending peaceful and still. No percussion.'],
  ['fx-dawn-birds', 10, true, 'Seamless loop. Early morning outside an old stone church in the English countryside: a few blackbirds and robins singing at dawn, a light cold wind, distant rooks, wet leaves. Calm and open. No music, no voices.'],
  ['fx-pen', 3, false, 'An old steel-nibbed pen writing a short line and a signature on thick old paper: crisp scratching strokes with small pauses, then the pen set down on a wooden rail. Close and quiet. No music, no voices.'],
  // The rest of the chapel: the crypt, the passing bell, the village coming up the hill (ending D).
  ['fx-passing-bell', 6, false, 'One single slow toll of a large old bronze church bell rung by hand from a rope in a stone tower at night: a deep heavy strike with a rich hum and a long shimmering decay. A single toll only. No music, no voices.'],
  ['fx-crypt', 12, true, 'Seamless loop. A low medieval stone crypt under a church at night: slow water drips into shallow puddles, a faint deep earth rumble, still cold air, tiny settling grit. Very quiet and close. No music, no voices.'],
  ['fx-crowd', 12, true, 'Seamless loop. Distant villagers walking slowly up a gravel path to a hilltop church before dawn: many footsteps on gravel, low murmured voices that never form words, lantern handles creaking, a light cold wind. Hushed and reverent. No music.'],
  ['fx-wax-seal', 2, false, 'An old wax seal cracked and broken off folded parchment, then the stiff vellum unfolded. Close, quiet, dry. No music, no voices.'],
];

// Voices: [name, voice id, text]. Processed afterwards into a wax-cylinder recording.
const VOICES = [
  ['vo-ashcombe-2', 'JBFqnCBsd6RMkjVDRZzb', 'I stopped the clocks. It is what one does. It is the only thing in this building I have done rightly. They say she was kneeling... as if she were keeping watch for me. I had her photographed. I had the man paint her eyes open on the plate, so that she could go on watching. God forgive me. I wanted something in this house to keep watching.'],
  ['vo-ashcombe-1', 'JBFqnCBsd6RMkjVDRZzb', 'Is it... yes. Edmund Ashcombe, the fourteenth of April, eighteen eighty-nine. They tell me a voice may be kept in wax, as a fly is kept in amber. If that is so, then I can keep the prayers. A watchman must sleep. A cylinder need not. Hale says the machine has no eyes. Hale is a quarryman... and I am going to prove him wrong. On Wednesday we sing Tenebrae. The candles will go out one by one, as they should, and the last light will be hidden behind the altar, as it should be. And then I shall turn a switch, and give them a light that never needs a hand to trim it. Constance wants to see the lights come on. I have said she may.'],
];

const force = process.argv.includes('--force');
const names = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const selected = names.length ? SOUNDS.filter(([name]) => names.includes(name)) : SOUNDS;
const voices = names.length ? VOICES.filter(([name]) => names.includes(name)) : VOICES;
if (names.length && selected.length + voices.length !== names.length) throw new Error(`Unknown sound. Choose from: ${[...SOUNDS, ...VOICES].map(([n]) => n).join(', ')}`);

async function credits() {
  const r = await fetch('https://api.elevenlabs.io/v1/user/subscription', { headers: { 'xi-api-key': key } });
  if (!r.ok) throw new Error(`Subscription check failed: ${r.status}`);
  const d = await r.json();
  return { used: d.character_count, limit: d.character_limit };
}

const before = await credits();
console.log(`Credits used ${before.used} of ${before.limit}`);
for (const [name, duration_seconds, loop, text] of selected) {
  const file = `public/assets/${name}.mp3`;
  if (!force && await fs.stat(file).then(() => true, () => false)) { console.log('Exists, skipped', name); continue; }
  const body = { text, duration_seconds, prompt_influence: 0.6, loop, model_id: 'eleven_text_to_sound_v2' };
  const r = await fetch('https://api.elevenlabs.io/v1/sound-generation?output_format=mp3_44100_128', {
    method: 'POST', headers: { 'xi-api-key': key, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  if (!r.ok) { console.error(`${name}: ${r.status} ${(await r.text()).slice(0, 300)}`); break; }
  await fs.writeFile(file, Buffer.from(await r.arrayBuffer()));
  await fs.writeFile(`assets/source/${name}.eleven.json`, JSON.stringify({ endpoint: 'v1/sound-generation', ...body }, null, 2) + '\n');
  const now = await credits();
  console.log(`Saved ${name} (${duration_seconds}s). Credits used ${now.used} of ${now.limit}`);
}
for (const [name, voice, text] of voices) {
  const file = `assets/source/${name}-raw.mp3`;
  if (!force && await fs.stat(`public/assets/${name}.mp3`).then(() => true, () => false)) { console.log('Exists, skipped', name); continue; }
  const body = { text, model_id: 'eleven_multilingual_v2', voice_settings: { stability: 0.42, similarity_boost: 0.78, style: 0.35, use_speaker_boost: true } };
  const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voice}?output_format=mp3_44100_128`, {
    method: 'POST', headers: { 'xi-api-key': key, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  if (!r.ok) { console.error(`${name}: ${r.status} ${(await r.text()).slice(0, 300)}`); break; }
  await fs.writeFile(file, Buffer.from(await r.arrayBuffer()));
  await fs.writeFile(`assets/source/${name}.eleven.json`, JSON.stringify({ endpoint: `v1/text-to-speech/${voice}`, ...body }, null, 2) + '\n');
  const now = await credits();
  console.log(`Saved ${file} (raw voice; age it with scripts/wax-cylinder.mjs). Credits used ${now.used} of ${now.limit}`);
}
