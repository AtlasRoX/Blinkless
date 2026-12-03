// Ages a clean voice recording into an 1889 wax-cylinder phonograph recording.
//
//   node scripts/wax-cylinder.mjs vo-ashcombe-1
//
// Reads assets/source/<name>-raw.mp3, writes public/assets/<name>.mp3.
// Needs ffmpeg on PATH. Narrow band, heavy compression, slow wow and fast
// flutter, a horn-like resonance, surface hiss and random crackle, with
// a second of needle drop before the voice.
import { execFileSync } from 'node:child_process';

const name = process.argv[2];
if (!name) throw new Error('Usage: node scripts/wax-cylinder.mjs <name>');
const input = `assets/source/${name}-raw.mp3`, output = `public/assets/${name}.mp3`;
const graph = [
  '[0:a]aformat=channel_layouts=mono,highpass=f=300,lowpass=f=3300,equalizer=f=1250:t=q:w=1.4:g=5,',
  'acompressor=threshold=-24dB:ratio=6:attack=4:release=90,vibrato=f=0.55:d=0.035,vibrato=f=7.5:d=0.008,',
  'aecho=0.7:0.35:14:0.22,volume=1.5,adelay=1300:all=1[voice];',
  '[1:a]highpass=f=1600,lowpass=f=7000,volume=0.55[hiss];',
  '[2:a]highpass=f=800,lowpass=f=5200,volume=0.9[crackle];',
  '[voice][hiss][crackle]amix=inputs=3:duration=first:normalize=0,afade=t=in:d=0.25,apad=pad_dur=1.4,afade=t=out:st=0:d=0.01[mix]',
].join('');
execFileSync('ffmpeg', [
  '-hide_banner', '-loglevel', 'error', '-y',
  '-i', input,
  '-f', 'lavfi', '-i', 'anoisesrc=color=pink:amplitude=0.03:duration=120',
  '-f', 'lavfi', '-i', "aevalsrc='if(lt(random(0),0.0007),(random(1)-0.5)*1.4,0)':s=44100:d=120",
  '-filter_complex', graph.replace(',afade=t=out:st=0:d=0.01[mix]', '[mix]'),
  '-map', '[mix]', '-ar', '44100', '-ac', '1', '-b:a', '96k', output,
], { stdio: 'inherit' });
console.log('Wrote', output);
