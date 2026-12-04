// Builds public/social-preview.jpg (1200x630), the card shown when the link is shared.
// Base photo: assets/source/social-preview-base.jpg. Run: node scripts/make-social-preview.mjs
import sharp from 'sharp';

const W = 1200;
const H = 630;
const logo = async (file, height) => sharp(`public/assets/${file}`).resize({ height }).toBuffer();

// The angel moves to the right third; the empty left is filled with the chapel's black.
const photo = await sharp('assets/source/social-preview-base.jpg').resize(W, H, { fit: 'cover' }).toBuffer();
const base = await sharp({ create: { width: W, height: H, channels: 3, background: '#050606' } })
  .composite([{ input: photo, left: 300, top: 0 }])
  .png()
  .toBuffer();

const title = await sharp('public/assets/title-blinkless.webp').resize({ width: 520 }).toBuffer();
const titleMeta = await sharp(title).metadata();
const chrono = await logo('chronostrider-logo.webp', 34);
const ghost = await logo('ghostcache-logo.webp', 34);
const chronoMeta = await sharp(chrono).metadata();

const overlay = Buffer.from(`
<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="fade" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#050606" stop-opacity="1"/>
      <stop offset=".34" stop-color="#050606" stop-opacity=".96"/>
      <stop offset=".55" stop-color="#050606" stop-opacity=".45"/>
      <stop offset=".75" stop-color="#050606" stop-opacity="0"/>
    </linearGradient>
    <radialGradient id="vig" cx=".5" cy=".5" r=".75">
      <stop offset=".55" stop-color="#000" stop-opacity="0"/>
      <stop offset="1" stop-color="#000" stop-opacity=".7"/>
    </radialGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#fade)"/>
  <rect width="${W}" height="${H}" fill="url(#vig)"/>
  <rect x="64" y="${H - 138}" width="48" height="1" fill="#9a2b24"/>
  <text x="64" y="${H - 112}" font-family="Georgia, 'Times New Roman', serif" font-size="13" letter-spacing="5" fill="#b79a66">A FIRST-PERSON HORROR GAME IN YOUR BROWSER</text>
  <text x="64" y="${H - 214}" font-family="Georgia, 'Times New Roman', serif" font-style="italic" font-size="30" fill="#e6dcc4">The statues only move</text>
  <text x="64" y="${H - 176}" font-family="Georgia, 'Times New Roman', serif" font-style="italic" font-size="30" fill="#e6dcc4">when you stop looking.</text>
  <text x="${W - 56}" y="${H - 44}" text-anchor="end" font-family="Georgia, 'Times New Roman', serif" font-size="13" letter-spacing="5" fill="#b79a66">KIROWEEN 2026</text>
  <text x="${W - 56}" y="${H - 66}" text-anchor="end" font-family="Georgia, 'Times New Roman', serif" font-size="13" letter-spacing="5" fill="#8a8068">MADE WITH KIRO</text>
</svg>`);

await sharp(base)
  .composite([
    { input: overlay, left: 0, top: 0 },
    { input: title, left: 56, top: 70 },
    { input: chrono, left: 64, top: H - 62 },
    { input: ghost, left: 64 + chronoMeta.width + 28, top: H - 62 },
  ])
  .jpeg({ quality: 88, mozjpeg: true })
  .toFile('public/social-preview.jpg');

console.log(`title ${titleMeta.width}x${titleMeta.height}; wrote public/social-preview.jpg`);
