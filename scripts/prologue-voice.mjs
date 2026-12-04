// Generate the prologue's whispered voice-over with ElevenLabs (Eleven v3).
//
//   node --env-file=.env scripts/prologue-voice.mjs            # missing files only
//   node --env-file=.env scripts/prologue-voice.mjs --force    # regenerate all
//
// Needs ELEVENLABS_API_KEY in .env (never commit it). Files land in
// public/assets as vo-prologue-N.mp3; the prompt and settings (no key) are
// written next to the source assets. The prologue plays without them, so
// nothing here is required. Afterwards: node scripts/asset-manifest.mjs
import fs from 'node:fs/promises';

const key = process.env.ELEVENLABS_API_KEY;
if (!key) throw new Error('Set ELEVENLABS_API_KEY in .env first.');
// Lily: a velvety, low British voice. v3 reads the [whispers] / [softly] / [pause] tags as direction.
const VOICE_ID = 'pFZP5JQG7iQjIQuC4Bku';
// Low stability lets v3 act: more breath, more feeling, less evenness.
const SETTINGS = { stability: 0.25, similarity_boost: 0.8, style: 0.6, use_speaker_boost: true };
// Eleven v3 reads the bracketed tags as acting direction, so each card carries its own feeling:
// a child's wonder, the first chill, dread, a sleepless fear, a haunted calm, then the invitation.
const LINES = [
  ['vo-prologue-1', '[softly] [nostalgic] I was four years old... [pause] [whispers] the first time I saw them.'],
  ['vo-prologue-2', '[hushed] A stone angel. Its face in its hands. [pause] [dread, slowly] Every time she looked away... [whispers] it was closer.'],
  ['vo-prologue-3', '[ominous] A man on a television warned her. [pause] [urgent whisper] Don’t blink.'],
  ['vo-prologue-4', '[trembling, whispers] That night, I didn’t sleep. [fearful] I kept my eyes on the dark corner of my room. [sighs, shaky] Waiting.'],
  ['vo-prologue-5', '[hollow, quiet] Years later, I saw one again. [pause] [forcing calm] I told myself it was only stone. [pause] [whispers, unsettled] I still didn’t look away.'],
  ['vo-prologue-6', '[low, reverent] So we built a chapel... and filled it with them.'],
  ['vo-prologue-7', '[sad, whispers] This is the fear that kept a four-year-old awake. [pause] [chilling, intimate] Now... it is yours.'],
  ['vo-prologue-8', '[barely audible whisper, cold] Don’t blink.'],
];
const force = process.argv.includes('--force');
const exists = (file) => fs.stat(file).then(() => true, () => false);
const todo = [];
for (const line of LINES) if (force || !(await exists(`public/assets/${line[0]}.mp3`))) todo.push(line);
if (!todo.length) { console.log('Nothing to generate.'); process.exit(0); }

const sub = await (await fetch('https://api.elevenlabs.io/v1/user/subscription', { headers: { 'xi-api-key': key } })).json();
const need = todo.reduce((n, [, text]) => n + text.length, 0);
const left = sub.character_limit - sub.character_count;
console.log(`Credits used ${sub.character_count} of ${sub.character_limit}; this run needs about ${need}.`);
if (left < need) {
  const reset = new Date(sub.next_character_count_reset_unix * 1000).toDateString();
  throw new Error(`Only ${left} characters left (resets ${reset}). Use a key with credits, or wait.`);
}
for (const [name, text] of todo) {
  const body = { text, model_id: 'eleven_v3', voice_settings: SETTINGS };
  const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${VOICE_ID}?output_format=mp3_44100_128`, {
    method: 'POST', headers: { 'xi-api-key': key, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  if (!r.ok) { console.error(`${name}: ${r.status} ${(await r.text()).slice(0, 300)}`); process.exitCode = 1; break; }
  await fs.writeFile(`public/assets/${name}.mp3`, Buffer.from(await r.arrayBuffer()));
  await fs.writeFile(`assets/source/${name}.eleven.json`, JSON.stringify({ endpoint: `v1/text-to-speech/${VOICE_ID}`, ...body }, null, 2) + '\n');
  console.log('Saved', name);
}
