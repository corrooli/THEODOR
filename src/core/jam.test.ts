import { describe, expect, it } from 'vitest';
import { parseChordSymbol, infoOf, type ChordRef } from './chords';
import { keyName } from './analysis';
import { jamFits, jamKeys, jamPatterns, jamScales, partIdeas } from './jam';

const prog = (s: string) => s.split(' ').map(x => parseChordSymbol(x) as ChordRef);
const syms = (cs: ChordRef[]) => cs.map(c => infoOf(c).symbol);

describe('jam pad', () => {
  it('detects the key of a loop', () => {
    expect(keyName(jamKeys(prog('G C D'))[0].key)).toBe('G major');
    expect(keyName(jamKeys(prog('Am F C E7'))[0].key)).toBe('A minor');
  });

  it('ranks the key scale first, collapses relative modes and names clashes', () => {
    const chords = prog('Am F C E7');
    const key = jamKeys(chords)[0].key;
    const s = jamScales(chords, key, 'jazz');
    const aeolian = s[0];
    expect(aeolian.info.name).toBe('A Natural Minor (Aeolian)');
    expect(aeolian.fit).toBeLessThan(100);
    expect(aeolian.clashes[0]).toMatchObject({ symbol: 'E7', notes: ['G#'] });
    expect(aeolian.clashes[0].swap?.name).toBe('A Harmonic Minor');
    // C major has the same notes as A aeolian: only one of them shows up
    expect(s.some(x => x.info.name === 'C Major (Ionian)')).toBe(false);
    // Phrygian only differs from Aeolian on B/Bb, which no chord plays: merged
    expect(s.some(x => x.info.name === 'A Phrygian')).toBe(false);
    expect(s.some(x => x.info.scale.semis.length > 7)).toBe(false);
  });

  it('suggests chords that fit, marking the ones already used', () => {
    const chords = prog('C Am F');
    const { diatonic, spice } = jamFits(chords, { tonic: 0, mode: 'major' }, 'basic');
    expect(syms(diatonic.map(d => d.ref))).toEqual(['C', 'Dm', 'Em', 'F', 'G', 'Am', 'Bdim']);
    expect(diatonic.filter(d => d.used).map(d => d.roman)).toEqual(['I', 'IV', 'vi']);
    expect(syms(spice.map(s => s.ref))).toContain('E7'); // V of vi
    expect(syms(spice.map(s => s.ref))).toContain('Bb'); // borrowed bVII
  });

  it('uses 7th chords when the jam does', () => {
    const { diatonic } = jamFits(prog('Dm7 G7 Cmaj7'), { tonic: 0, mode: 'major' }, 'jazz');
    expect(syms(diatonic.map(d => d.ref)).slice(0, 2)).toEqual(['Cmaj7', 'Dm7']);
  });

  it('offers ideas for other parts in the same key', () => {
    const ideas = partIdeas(prog('Am F C G'), { tonic: 9, mode: 'minor' }, 'basic');
    const rel = ideas.find(i => i.name === 'Relative major')!;
    expect(syms(rel.chords)).toEqual(['C', 'G', 'Am', 'F']);
    expect(ideas.every(i => i.use.length > 0)).toBe(true);
  });

  it('finds cadences including the loop back to the top', () => {
    const hits = jamPatterns(prog('C F G'), { tonic: 0, mode: 'major' });
    expect(hits.map(h => h.name)).toContain('Authentic cadence');
  });
});
