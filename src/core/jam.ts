// Jam pad analysis: a handful of chords in, key + scales + chords that fit + ideas for another part out.
import { infoOf, qi, refKey, type ChordInfo, type ChordRef } from './chords';
import { corePcs, detectKey, detectPatterns, diatonicChord, romanFor, type Key, type KeyCandidate, type Mode, type PatternHit } from './analysis';
import { withinLevel, type Level } from './intervals';
import { mod12 } from './notes';
import { SCALES, scaleInfo, type ScaleInfo } from './scales';

const asSong = (chords: ChordRef[]) => chords.map(ref => ({ ref, beats: 4 }));

/** Top key candidates (best first). */
export function jamKeys(chords: ChordRef[], limit = 3): KeyCandidate[] {
  return chords.length ? detectKey(asSong(chords)).slice(0, limit) : [];
}

/** Flat spelling for flat keys, so chords we suggest read naturally. */
export function keyPref(key: Key): ChordRef['pref'] {
  const flats = key.mode === 'major' ? [5, 10, 3, 8, 1, 6] : [2, 7, 0, 5, 10, 3];
  return flats.includes(key.tonic) ? 'flat' : undefined;
}

/** Do the chords mostly carry 7ths (or more)? Then suggestions use 7th chords too. */
export function usesSevenths(chords: ChordRef[]): boolean {
  if (!chords.length) return false;
  const n = chords.filter(c => infoOf(c).tones.length >= 4).length;
  return n * 2 > chords.length;
}

// ---------- scales ----------
export interface ScaleClash {
  index: number;
  symbol: string;
  /** chord notes outside the scale */
  notes: string[];
  /** closest scale on the same root that fits this chord: switch to it over that chord */
  swap?: ScaleInfo;
}
export interface ScaleFit {
  info: ScaleInfo;
  /** 0–100: share of the chords' notes that sit inside the scale */
  fit: number;
  clashes: ScaleClash[];
  score: number;
}

const noteIn = (ci: ChordInfo, pc: number) => ci.tones.find(t => t.pc === pc)?.note ?? (ci.bass === pc ? ci.bassName : '?');

/**
 * Rank scales against a whole set of chords. Unlike plain reverse search, a scale may miss a note:
 * the fit says how much of the harmony it covers and the clashes say which chord breaks it.
 * Scales that agree on every note your chords use (relative modes, or modes that only differ on a note
 * nobody plays) collapse into the one that best matches the key. 8-note passing scales are left out:
 * they "fit" almost anything and say nothing.
 */
export function jamScales(chords: ChordRef[], key: Key | null, level: Level, limit = 8): ScaleFit[] {
  if (!chords.length) return [];
  const infos = chords.map(infoOf);
  const cores = infos.map(corePcs);
  const roots = new Set(infos.map(ci => ci.root));
  const used = new Set(cores.flat());
  const best = new Map<string, ScaleFit>();
  for (const s of SCALES) {
    if (!withinLevel(s.level, level) || s.semis.length > 7) continue;
    for (let root = 0; root < 12; root++) {
      const set = new Set(s.semis.map(x => mod12(root + x)));
      let sum = 0;
      const clashes: ScaleClash[] = [];
      cores.forEach((core, i) => {
        const outside = core.filter(p => !set.has(p));
        sum += (core.length - outside.length) / core.length;
        if (outside.length) clashes.push({ index: i, symbol: infos[i].symbol, notes: outside.map(p => noteIn(infos[i], p)) });
      });
      const fit = Math.round((100 * sum) / cores.length);
      if (fit < 60) continue;
      let score = fit;
      if (key && root === key.tonic) score += s.minorish === (key.mode === 'minor') ? 12 : 7;
      else if (roots.has(root)) score += 2;
      score += s.level === 'basic' ? 3 : s.level === 'jazz' ? 1 : 0;
      if (s.semis.length < 7) score -= 1;
      const id = [...set].filter(p => used.has(p)).sort((a, b) => a - b).join(',');
      const prev = best.get(id);
      if (!prev || score > prev.score) best.set(id, { info: scaleInfo(root, s.i, key ? keyPref(key) : undefined), fit, clashes, score });
    }
  }
  const out = [...best.values()].sort((a, b) => b.score - a.score || b.fit - a.fit).slice(0, limit);
  for (const f of out) for (const c of f.clashes) c.swap = swapFor(f.info, cores[c.index], level);
  return out;
}

/** A 7-note scale on the same root that contains the chord and shares the most notes with `from`. */
function swapFor(from: ScaleInfo, core: number[], level: Level): ScaleInfo | undefined {
  let pick: { si: number; shared: number } | undefined;
  for (const s of SCALES) {
    if (s.semis.length !== 7 || !withinLevel(s.level, level) || s.i === from.scale.i) continue;
    const set = new Set(s.semis.map(x => mod12(from.root + x)));
    if (!core.every(p => set.has(p))) continue;
    const shared = [...set].filter(p => from.pcs.has(p)).length * 2 + (s.level === 'basic' ? 1 : 0);
    if (!pick || shared > pick.shared) pick = { si: s.i, shared };
  }
  return pick ? scaleInfo(from.root, pick.si, from.ref.pref) : undefined;
}

// ---------- chords that fit ----------
export interface FitChord {
  ref: ChordRef;
  roman: string;
  role: string;
  tip: string;
  level: Level;
  /** already in the jam (same root and colour) */
  used: boolean;
}

const TRIAD: Record<string, string> = { maj7: '', m7: 'm', m7b5: 'dim', dim7: 'dim', '7': '' };
const DEGREES: Record<Mode, number[]> = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10] };

/** major / minor / dim / dom family, so "Am" counts as used when the jam has "Am7". */
function colour(ref: ChordRef): string {
  const q = infoOf(ref).q;
  if (/dim|b5/.test(q.sym)) return 'dim';
  if (q.minorish) return 'min';
  return 'maj';
}

function maker(key: Key, sevenths: boolean) {
  const pref = keyPref(key);
  return (deg: number, sym?: [string, string]): ChordRef => {
    const root = mod12(key.tonic + deg);
    const q = sym ? sym[sevenths ? 1 : 0] : (() => { const d = diatonicChord(key, deg).q; return sevenths ? d : TRIAD[d] ?? d; })();
    return { root, q, ...(pref ? { pref } : {}) };
  };
}

export function jamFits(chords: ChordRef[], key: Key, level: Level): { diatonic: FitChord[]; spice: FitChord[] } {
  const sevenths = usesSevenths(chords);
  const mk = maker(key, sevenths);
  const have = new Set(chords.map(c => `${mod12(c.root)}:${colour(c)}`));
  const fit = (ref: ChordRef, role: string, tip: string, lvl: Level = 'basic'): FitChord => ({
    ref, role, tip, level: lvl, roman: romanFor(ref.root, qi(ref.q), key.tonic), used: have.has(`${ref.root}:${colour(ref)}`),
  });
  const diatonic = DEGREES[key.mode].map(d => {
    const r = mk(d);
    const f = fit(r, 'In key', '');
    return { ...f, tip: `${f.roman}: lives in the key, always safe` };
  });

  const spice: FitChord[] = [];
  const add = (f: FitChord) => {
    if (!withinLevel(f.level, level) || f.used) return;
    if (diatonic.some(d => refKey(d.ref) === refKey(f.ref)) || spice.some(s => refKey(s.ref) === refKey(f.ref))) return;
    spice.push(f);
  };
  // Secondary dominants pointing at the chords you actually play (falls back to the whole key)
  const targets = DEGREES[key.mode].filter(d => d !== 0 && !/dim|b5/.test(diatonicChord(key, d).q));
  const played = targets.filter(d => have.has(`${mod12(key.tonic + d)}:${colour(mk(d))}`));
  for (const d of (played.length ? played : targets).slice(0, 3)) {
    const target = mk(d);
    add(fit(mk(d + 7, ['7', '7']), 'Secondary dominant', `Leads into ${infoOf(target).symbol}: play it just before`));
  }
  if (key.mode === 'major') {
    add(fit(mk(5, ['m', 'm7']), 'Borrowed', 'Minor iv: bittersweet, try it after the IV'));
    add(fit(mk(10, ['', '7']), 'Borrowed', '♭VII: rock / Mixolydian lift'));
    add(fit(mk(8, ['', 'maj7']), 'Borrowed', '♭VI: big, cinematic'));
    add(fit(mk(3, ['', 'maj7']), 'Borrowed', '♭III: darker detour'));
    add(fit(mk(1, ['7', '7']), 'Tritone sub', '♭II7: slides down into I instead of V7', 'jazz'));
    add(fit(mk(2, ['', '7']), 'Modal colour', 'II7: Lydian brightness', 'fusion'));
  } else {
    add(fit(mk(7, ['', '7']), 'Harmonic minor', 'Major V: strong pull back home'));
    add(fit(mk(5, ['', '7']), 'Dorian colour', 'Major IV: the Santana / funk minor sound'));
    add(fit(mk(0, ['', 'maj7']), 'Borrowed', 'Major I: brighten the ending (Picardy third)'));
    add(fit(mk(1, ['', 'maj7']), 'Phrygian colour', '♭II: dark Spanish / metal flavour', 'jazz'));
    add(fit(mk(11, ['dim', 'dim7']), 'Harmonic minor', 'vii°: tense, wants to go home', 'jazz'));
    add(fit(mk(0, ['m(maj7)', 'm(maj7)']), 'Modal colour', 'i(maj7): film-noir minor', 'fusion'));
  }
  return { diatonic, spice: spice.slice(0, 7) };
}

// ---------- ideas for another part ----------
export interface PartIdea {
  id: string;
  name: string;
  /** where it tends to work */
  use: string;
  chords: ChordRef[];
  romans: string[];
}

type Step = [number, [string, string]?];
interface PartTemplate { name: string; use: string; seq: Step[]; level: Level }

const M3: [string, string] = ['', 'maj7'], DOM: [string, string] = ['', '7'], MIN: [string, string] = ['m', 'm7'];
const PARTS: Record<Mode, PartTemplate[]> = {
  major: [
    { name: 'Lift', use: 'chorus', seq: [[5], [7], [0], [9]], level: 'basic' },
    { name: 'Pop axis', use: 'chorus', seq: [[0], [7], [9], [5]], level: 'basic' },
    { name: 'Build-up', use: 'pre-chorus', seq: [[2], [5], [7, DOM], [7, DOM]], level: 'basic' },
    { name: 'Minor turn', use: 'bridge', seq: [[9], [4], [5], [7]], level: 'basic' },
    { name: 'Epic rise', use: 'chorus · outro', seq: [[8, M3], [10, DOM], [0]], level: 'basic' },
    { name: 'Bittersweet', use: 'bridge · outro', seq: [[5], [5, MIN], [0]], level: 'basic' },
    { name: 'Turnaround', use: 'intro · ending', seq: [[0], [9], [2], [7, DOM]], level: 'basic' },
    { name: 'Backdoor', use: 'bridge · ending', seq: [[5, MIN], [10, DOM], [0]], level: 'jazz' },
    { name: 'Lydian float', use: 'intro · bridge', seq: [[0], [2, DOM], [0], [2, DOM]], level: 'fusion' },
  ],
  minor: [
    { name: 'Relative major', use: 'chorus', seq: [[3], [10], [0], [8]], level: 'basic' },
    { name: 'Epic rise', use: 'chorus · outro', seq: [[8], [10], [0]], level: 'basic' },
    { name: 'Build-up', use: 'pre-chorus', seq: [[5], [8], [7, DOM], [7, DOM]], level: 'basic' },
    { name: 'Andalusian', use: 'bridge', seq: [[0], [10], [8], [7, DOM]], level: 'basic' },
    { name: 'Dorian groove', use: 'bridge · jam', seq: [[0], [5, DOM], [0], [5, DOM]], level: 'basic' },
    { name: 'Major ending', use: 'outro', seq: [[5], [7, DOM], [0, M3]], level: 'basic' },
    { name: 'Minor ii–V–i', use: 'intro · turnaround', seq: [[2, ['dim', 'm7b5']], [7, DOM], [0]], level: 'jazz' },
    { name: 'Phrygian drop', use: 'bridge · riff', seq: [[0], [1, M3], [0], [1, M3]], level: 'jazz' },
  ],
};

export function partIdeas(chords: ChordRef[], key: Key, level: Level): PartIdea[] {
  const mk = maker(key, usesSevenths(chords));
  const mine = chords.map(refKey).join('|');
  return PARTS[key.mode]
    .filter(t => withinLevel(t.level, level))
    .map(t => {
      const cs = t.seq.map(([d, sym]) => mk(d, sym));
      return { id: t.name, name: t.name, use: t.use, chords: cs, romans: cs.map(c => romanFor(c.root, qi(c.q), key.tonic)) };
    })
    .filter(p => p.chords.map(refKey).join('|') !== mine);
}

// ---------- cadences ----------
/** Named patterns and cadences, including the jump from the last chord back to the first (jams loop). */
export function jamPatterns(chords: ChordRef[], key: Key): PatternHit[] {
  if (chords.length < 2) return [];
  const n = chords.length;
  const hits = detectPatterns(asSong([...chords, chords[0]]), key).filter(h => h.start < n && h.name !== 'Blues');
  const seen = new Set<string>();
  return hits.filter(h => (seen.has(h.name) ? false : (seen.add(h.name), true)));
}
