import { describe, expect, it } from 'vitest';
import { parseChordSymbol, type ChordRef } from './chords';
import { phraseReport, rankNext, rateMove, rateNext } from './guide';

const C = (s: string) => parseChordSymbol(s) as ChordRef;
const P = (s: string) => s.split(' ').map(C);
const Cmaj = { tonic: 0, mode: 'major' as const };
const Amin = { tonic: 9, mode: 'minor' as const };
const free = { goal: 'free' as const, length: 4 };

describe('progression guide', () => {
  it('rates moves by function and resolution', () => {
    expect(rateMove(null, C('C'), Cmaj)[0]).toBe('strong');
    expect(rateMove(null, C('C7'), Cmaj)[0]).not.toBe('strong'); // V7/IV is not home
    expect(rateMove(C('G7'), C('C'), Cmaj)[0]).toBe('strong');
    expect(rateMove(C('F'), C('G'), Cmaj)[0]).toBe('strong');
    expect(rateMove(C('G7'), C('Am'), Cmaj)[0]).toBe('surprise'); // deceptive
    expect(rateMove(C('A7'), C('Dm'), Cmaj)[0]).toBe('strong');   // V/ii → ii
    expect(rateMove(C('A7'), C('F'), Cmaj)[0]).toBe('weak');      // unresolved
    expect(rateMove(C('F'), C('Fm'), Cmaj)[0]).toBe('strong');    // IV → iv
    expect(rateMove(C('Bb'), C('C'), Cmaj)[0]).toBe('strong');    // bVII → I
    expect(rateMove(C('C'), C('Cm'), Cmaj)[0]).toBe('surprise');  // I → i: colour, not a strong move
    expect(rateMove(C('F#m7'), C('Cmaj7'), Cmaj)[0]).not.toBe('strong');
    expect(rateMove(C('C'), C('C'), Cmaj)[0]).toBe('weak');
    expect(rateMove(C('E7'), C('Am'), Amin)[0]).toBe('strong');
  });

  it('adapts to the goal on the last bar', () => {
    const h = P('C F G');
    expect(rateNext(h, C('C'), Cmaj, { goal: 'home', length: 4 }).rating).toBe('strong');
    expect(rateNext(h, C('Am'), Cmaj, { goal: 'home', length: 4 }).rating).toBe('weak');
    expect(rateNext(P('C Am F'), C('G'), Cmaj, { goal: 'build', length: 4 }).rating).toBe('strong');
    expect(rateNext(P('C Am F'), C('C'), Cmaj, { goal: 'build', length: 4 }).rating).not.toBe('strong');
    // loop: G pulls back into the first chord C
    expect(rateNext(P('C Am F'), C('G'), Cmaj, { goal: 'loop', length: 4 }).reason).toMatch(/Loops back/);
  });

  it('ranks candidates best first', () => {
    const r = rankNext(P('C Dm'), P('C F G7 Am Bb'), Cmaj, free);
    expect(r[0].ref).toEqual(C('G7'));
  });

  it('describes the phrase shape and the goal', () => {
    const rep = phraseReport(P('C F G7 C'), Cmaj, { goal: 'home', length: 4 })!;
    expect(rep.fns).toEqual(['T', 'S', 'D', 'T']);
    expect(rep.ending).toMatch(/full cadence/);
    expect(rep.goal?.met).toBe(true);
    const flat = phraseReport(P('C Am Em C'), Cmaj, { goal: 'build', length: 4 })!;
    expect(flat.notes.join(' ')).toMatch(/same job|Never leaves home/);
    expect(flat.goal?.met).toBe(false);
  });
});
