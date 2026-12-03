// One download per recording, shared by the game's soundscape, its score and the
// prologue, and started while the chapel loads rather than at the first click.

const downloads = new Map<string, Promise<ArrayBuffer | null>>();

/** The bytes of /assets/NAME.mp3, fetched once. Null when missing (the dev server answers a missing file with HTML). */
export function download(name: string): Promise<ArrayBuffer | null> {
  let pending = downloads.get(name);
  if (!pending) {
    pending = fetch(`/assets/${name}.mp3`)
      .then((r) => (r.ok && (r.headers.get('content-type') ?? '').includes('audio') ? r.arrayBuffer() : null))
      .catch(() => null);
    downloads.set(name, pending);
  }
  return pending;
}

/** Decode a recording for one context. decodeAudioData detaches its input, so each call decodes a copy. */
export async function decode(ctx: BaseAudioContext, name: string): Promise<AudioBuffer | null> {
  const bytes = await download(name);
  if (!bytes) return null;
  try {
    return await ctx.decodeAudioData(bytes.slice(0));
  } catch {
    return null;
  }
}
