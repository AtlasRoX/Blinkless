// Generate the voice-over for every readable page with ElevenLabs (Eleven v3).
//
//   node --import tsx --env-file=.env scripts/note-voice.mjs            # missing files only
//   node --import tsx --env-file=.env scripts/note-voice.mjs --force    # regenerate all
//   node --import tsx --env-file=.env scripts/note-voice.mjs vo-note vo-book-3-letter   # only these
//
// Needs ELEVENLABS_API_KEY and ELEVENLABS_VOICE_AMBROSE / _WAKELIN / _HALE in .env
// (never commit them). The clips and their text come from src/voiceover.ts. Files land
// in public/assets as <id>.mp3; Ashcombe's last cylinder is saved raw to assets/source
// and aged by scripts/wax-cylinder.mjs (needs ffmpeg). The prompt and settings (no key)
// are written next to the source assets. The game plays without them, so nothing here
// is required. Afterwards: node scripts/asset-manifest.mjs
import fs from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { CLIPS } from '../src/voiceover.ts';

const key = process.env.ELEVENLABS_API_KEY;
if (!key) throw new Error('Set ELEVENLABS_API_KEY in .env first.');
// Ashcombe keeps the voice of his first cylinder (vo-ashcombe-1).
const VOICES = {
  ashcombe: 'JBFqnCBsd6RMkjVDRZzb',
  ambrose: process.env.ELEVENLABS_VOICE_AMBROSE,
  wakelin: process.env.ELEVENLABS_VOICE_WAKELIN,
  hale: process.env.ELEVENLABS_VOICE_HALE,
};
const SETTINGS = { stability: 0.35, similarity_boost: 0.8, style: 0.45, use_speaker_boost: true };
// Clips aged into a wax-cylinder recording rather than saved as they come.
const WAX = new Set(['vo-ashcombe-2']);

const force = process.argv.includes('--force');
const exists = (file) => fs.stat(file).then(() => true, () => false);
const todo = [];
// Optional clip ids on the command line generate only those (credits are limited).
const only = process.argv.slice(2).filter((a) => !a.startsWith('--'));
for (const id of only) if (!CLIPS.some((clip) => clip.id === id)) throw new Error(`Unknown clip ${id}`);
for (const clip of CLIPS) if ((!only.length || only.includes(clip.id)) && (force || !(await exists(`public/assets/${clip.id}.mp3`)))) todo.push(clip);
if (!todo.length) { console.log('Nothing to generate.'); process.exit(0); }
for (const clip of todo) {
  if (!VOICES[clip.speaker]) throw new Error(`Set ELEVENLABS_VOICE_${clip.speaker.toUpperCase()} in .env (needed for ${clip.id}).`);
}

const sub = await (await fetch('https://api.elevenlabs.io/v1/user/subscription', { headers: { 'xi-api-key': key } })).json();
// What the voice should say where the page differs: v3 reads capitals as shouting,
// "3.17" as a decimal and "1539" as a plain number.
const SAY = [
  ['MR ASHCOMBES DAUGHTER FOUND AT THE RAIL AT DAWN. THE CLOCKS STOPPED AT 3.17. THEY ARE NOT TO BE STARTED.',
    'Mr Ashcombe’s daughter found at the rail at dawn. The clocks stopped at three seventeen. They are not to be started.'],
  ['The year of our Lord 1539.', 'The year of our Lord, fifteen hundred and thirty-nine.'],
];
for (const [page] of SAY) if (!CLIPS.some((clip) => clip.text.includes(page))) throw new Error(`SAY is out of date: “${page}”`);
const spoken = (text) => SAY.reduce((t, [page, say]) => t.replace(page, say), text);
const prompt = (clip) => `${clip.tags} ${spoken(clip.text)}`;
const need = todo.reduce((n, clip) => n + prompt(clip).length, 0);
const left = sub.character_limit - sub.character_count;
console.log(`Credits used ${sub.character_count} of ${sub.character_limit}; this run needs about ${need}.`);
if (left < need) {
  const reset = new Date(sub.next_character_count_reset_unix * 1000).toDateString();
  throw new Error(`Only ${left} characters left (resets ${reset}). Use a key with credits, or wait.`);
}
for (const clip of todo) {
  const voice = VOICES[clip.speaker];
  const body = { text: prompt(clip), model_id: 'eleven_v3', voice_settings: SETTINGS };
  const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voice}?output_format=mp3_44100_128`, {
    method: 'POST', headers: { 'xi-api-key': key, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  if (!r.ok) { console.error(`${clip.id}: ${r.status} ${(await r.text()).slice(0, 300)}`); process.exitCode = 1; break; }
  const audio = Buffer.from(await r.arrayBuffer());
  if (WAX.has(clip.id)) {
    await fs.writeFile(`assets/source/${clip.id}-raw.mp3`, audio);
    execFileSync(process.execPath, ['scripts/wax-cylinder.mjs', clip.id], { stdio: 'inherit' });
  } else {
    await fs.writeFile(`public/assets/${clip.id}.mp3`, audio);
  }
  await fs.writeFile(`assets/source/${clip.id}.eleven.json`, JSON.stringify({ endpoint: `v1/text-to-speech/${voice}`, ...body }, null, 2) + '\n');
  console.log('Saved', clip.id);
}
