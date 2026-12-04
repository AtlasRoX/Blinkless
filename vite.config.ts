import { defineConfig, type Plugin } from 'vite';
import { readdir, writeFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';

/**
 * Dev-only endpoints for the inspector (`/inspector/`):
 * - GET  /__inspector/art     lists every image under public/assets
 * - POST /__inspector/tuning  writes public/tuning.json
 */
function inspectorApi(): Plugin {
  const publicDir = join(process.cwd(), 'public');
  async function images(dir: string): Promise<string[]> {
    const out: string[] = [];
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) out.push(...(await images(full)));
      else if (/\.(png|webp|jpe?g|svg)$/i.test(entry.name) && !/-(basecolor|normal|roughness)\.webp$/.test(entry.name))
        out.push('/' + relative(publicDir, full).split(sep).join('/'));
    }
    return out;
  }
  return {
    name: 'inspector-api',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__inspector/art', async (_req, res) => {
        res.setHeader('content-type', 'application/json');
        res.end(JSON.stringify(await images(join(publicDir, 'assets'))));
      });
      server.middlewares.use('/__inspector/tuning', (req, res) => {
        if (req.method !== 'POST') return void ((res.statusCode = 405), res.end());
        let body = '';
        req.on('data', (c) => (body += c));
        req.on('end', async () => {
          try {
            const data = JSON.parse(body);
            if (typeof data !== 'object' || !data.materials || !data.art) throw new Error('bad shape');
            await writeFile(join(publicDir, 'tuning.json'), JSON.stringify(data, null, 2) + '\n');
            res.end('ok');
          } catch (e) {
            res.statusCode = 400;
            res.end(String(e));
          }
        });
      });
    },
  };
}

/**
 * Fills `%SITE_URL%` in index.html (canonical and social-preview links) at
 * build time. Uses SITE_URL when set (for a custom domain), otherwise the
 * production domain Vercel exposes during its build. Without either, it falls back
 * to the live site, because social crawlers need absolute URLs.
 */
function siteUrl(): Plugin {
  return {
    name: 'site-url',
    transformIndexHtml(html) {
      const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
      const url = (process.env.SITE_URL || (vercel ? `https://${vercel}` : 'https://blinkless.vercel.app')).replace(/\/+$/, '');
      return html.replaceAll('%SITE_URL%', url);
    },
  };
}

export default defineConfig({
  plugins: [inspectorApi(), siteUrl()],
  server:{watch:{ignored:['**/tools/**','**/output/**','**/assets/source/**','**/skill/**','**/*.crdownload','**/*.part','**/*.tmp','**/public/tuning.json']}},
  build:{rollupOptions:{output:{manualChunks:{three:['three']}}},chunkSizeWarningLimit:650}
});
