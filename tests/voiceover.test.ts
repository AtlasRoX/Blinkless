import test from 'node:test';
import assert from 'node:assert/strict';
import { CLIPS, SPREAD_CLIPS } from '../src/voiceover.ts';
import { BOOK } from '../src/watchbook.ts';
import { NOTE_TEXT, WAKELIN_LETTER, LAST_CYLINDER_LINES } from '../src/story.ts';

/** Page text as it reads aloud: struck words dropped, tags gone, whitespace collapsed. */
const plain = (html: string) => html.replace(/<s>.*?<\/s>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

const SOURCES: Record<string, string> = {
  'vo-note': NOTE_TEXT.join(' '),
  'vo-wakelin-letter': WAKELIN_LETTER.join(' '),
  'vo-ashcombe-2': LAST_CYLINDER_LINES.join(' '),
  'vo-book-0-frontis': BOOK[0].left,
  'vo-book-0-rules': BOOK[0].right,
  'vo-book-1-monks': BOOK[1].left,
  'vo-book-1-1539': BOOK[1].right,
  'vo-book-1-1887': BOOK[1].right,
  'vo-book-2-1889': BOOK[2].left,
  'vo-book-2-hale': BOOK[2].left,
  'vo-book-2-ambrose': BOOK[2].right,
  'vo-book-3-plea': BOOK[3].left,
  'vo-book-3-letter': BOOK[3].right,
};

test('every recording reads its page word for word, in order', () => {
  for (const clip of CLIPS) {
    const source = SOURCES[clip.id];
    assert.ok(source, `no source page for ${clip.id}`);
    const page = plain(source);
    let from = 0;
    // Each line of a clip is one passage of the page; passages keep the page's order.
    for (const line of clip.text.split('\n')) {
      const at = page.indexOf(plain(line), from);
      assert.ok(at >= 0, `${clip.id} drifted from its page: “${line}”`);
      from = at + 1;
    }
  }
});

test('every spread of the Book has its clips, and every clip exists', () => {
  assert.equal(SPREAD_CLIPS.length, BOOK.length);
  const ids = new Set(CLIPS.map((c) => c.id));
  for (const spread of SPREAD_CLIPS) for (const id of spread) assert.ok(ids.has(id), id);
});

test('clip ids are unique and Ellis is never voiced', () => {
  assert.equal(new Set(CLIPS.map((c) => c.id)).size, CLIPS.length);
  for (const clip of CLIPS) assert.ok(!clip.text.includes('Ellis Hale.'), clip.id);
});
