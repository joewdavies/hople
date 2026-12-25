// Proof that the city list is complete. Fixtures: pipeline/proof.ts.
import { describe, expect, it } from 'vitest';
import {
  awkward,
  explained,
  fixture,
  miss,
  reason,
  type Want,
} from '../data/found';

function check(wanted: Want[]) {
  const missed = wanted.flatMap((w) => {
    const why = miss(w);
    return why ? [`${w.id} ${w.cc} ${w.name}: ${why}`] : [];
  });
  expect(missed.slice(0, 20), `${missed.length} of ${wanted.length}`).toEqual(
    [],
  );
}

describe('every city is found', { timeout: 60_000 }, () => {
  it('national capitals', () => check(fixture('capitals')));
  it('regional capitals', () => check(fixture('regional')));
  it('Natural Earth populated places', () => check(fixture('places')));
  it('awkward names', () => check(awkward()));
  it('Wikidata cities and towns, or says why not', () => {
    const why = explained();
    check(fixture('wikidata').filter((w) => !reason(why, w)));
  });
});
