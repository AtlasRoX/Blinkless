import test from 'node:test';
import assert from 'node:assert/strict';
import { VIGIL_PACE, VIGIL_SECONDS } from '../src/vigil.ts';
import { LAUDS_AT } from '../src/story.ts';

test('the vigil is fair: balanced eyes reach Lauds, a favoured side does not save the other',()=>{
  assert.equal(LAUDS_AT,VIGIL_SECONDS,'story and vigil agree on first light');
  // Watching each Veiled half the time keeps both well short of arm's length.
  assert(VIGIL_SECONDS*.5*VIGIL_PACE<.85);
  // Favouring one side about two to one lets the other arrive by dawn.
  assert(VIGIL_SECONDS*.65*VIGIL_PACE>=1);
  // Never looking at one lets it arrive long before first light.
  assert(1/VIGIL_PACE<VIGIL_SECONDS*.7);
});
