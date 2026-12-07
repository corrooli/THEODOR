// Progression guide: rate the next chord against the last one, the phrase position and a goal,
// and describe the shape of a phrase (home / away / tension).
import { infoOf, refKey, type ChordRef } from './chords';
import { analyzeSong, romanFor, type ChordAnalysis, type HarmonicFunction, type Key } from './analysis';
import { mod12, pcName, pretty } from './notes';

export type Rating = 'strong' | 'smooth' | 'surprise' | 'weak';
export type Goal = 'free' | 'loop' | 'home' | 'build';
export interface Rated { ref: ChordRef; rating: Rating; reason: string }
export interface PhraseCtx {
  goal: Goal;
  /** bars per phrase (4 or 8) */
  length: number;
}

export const RATING_RANK: Record<Rating, number> = { strong: 3, smooth: 2, surprise: 1, weak: 0 };
export const RATING_LABEL: Record<Rating, string> = { strong: 'Strong', smooth: 'Smooth', surprise: 'Surprise', weak: 'Weak' };
export const GOALS: { id: Goal; label: string; hint: string }[] = [
  { id: 'free', label: 'Free', hint: 'No target, just good moves' },
  { id: 'loop', label: 'Loop', hint: 'Last chord leads back to the first' },
  { id: 'home', label: 'Ends home', hint: 'Close the phrase on the home chord' },
  { id: 'build', label: 'Builds up', hint: 'End on tension, hand over to the next part' },
];
export const FN_WORD: Record<HarmonicFunction, string> = { T: 'home', S: 'away', D: 'tension', '?': 'colour' };

const one = (ref: ChordRef, key: Key): ChordAnalysis => analyzeSong([{ ref, beats: 4 }], key)[0];
const sym = (r: ChordRef) => pretty(infoOf(r).symbol);
const SCALE = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10] };

export function isTonic(ref: ChordRef, key: Key): boolean {
  const ci = infoOf(ref);
  // a dominant 7 on the tonic (C7 in C) points away (V7/IV), it is not home
  if (ci.root !== key.tonic || /dim|b5/.test(ci.q.sym) || ci.q.dominant) return false;
  return key.mode === 'major' ? !ci.q.minorish : ci.q.minorish;
}

/** The root a chord wants to resolve to (dominants, secondary dominants, tritone subs, diminished), if any. */
export function pullTarget(ref: ChordRef, key: Key, a: ChordAnalysis = one(ref, key)): number | null {
  const ci = a.info;
  const inKey = (r: number) => SCALE[key.mode].includes(mod12(r - key.tonic));
  if (a.role === 'secondary-dominant') return mod12(ci.root - 7);
  const domType = ci.q.dominant || ci.q.sym === '';
  if (a.role === 'diatonic' && domType && mod12(ci.root - key.tonic) === 7) return key.tonic;
  if (ci.q.dominant && a.role !== 'diatonic' && inKey(ci.root - 1)) return mod12(ci.root - 1);
  if (/dim/.test(ci.q.sym) && inKey(ci.root + 1)) return mod12(ci.root + 1);
  return null;
}

const name = (pc: number, key: Key) => pretty(pcName(pc, [5, 10, 3, 8, 1, 6].includes(key.tonic) || key.mode === 'minor' && [2, 7, 0, 5].includes(key.tonic) ? 'flat' : undefined));

/** Rate a move with no phrase context. prev null = first chord. */
export function rateMove(prev: ChordRef | null, next: ChordRef, key: Key): [Rating, string] {
  const n = one(next, key);
  const roman = pretty(romanFor(n.info.root, n.info.qi, key.tonic));
  if (!prev) {
    if (isTonic(next, key)) return ['strong', 'Start at home: clear and grounded'];
    if (key.mode === 'major' && mod12(n.info.root - key.tonic) === 9 && n.info.q.minorish) return ['strong', `Start on ${roman}: the sad side of home`];
    if (n.fn === 'T') return ['smooth', `Start on ${roman}: home-ish, a bit softer`];
    if (n.fn === 'S') return ['smooth', 'Start away from home: a floating opener'];
    if (n.fn === 'D') return ['surprise', 'Start on tension: urgent, mid-sentence'];
    return ['weak', 'Starting outside the key hides where home is'];
  }
  if (refKey(prev) === refKey(next)) return ['weak', 'Same chord again: just hold it longer'];
  const p = one(prev, key);
  const pci = p.info, nci = n.info;

  // 1. The last chord pulls somewhere
  const target = pullTarget(prev, key, p);
  if (target !== null) {
    if (nci.root === target) return ['strong', `${sym(prev)} pulls straight into ${sym(next)}`];
    if (target === key.tonic && nci.q.minorish === (key.mode === 'major') && mod12(nci.root - key.tonic) === (key.mode === 'major' ? 9 : 8)) return ['surprise', `Deceptive: ${sym(prev)} promises home, ${sym(next)} swerves`];
    if (p.role === 'diatonic' && n.fn === 'S') return ['surprise', 'Tension backs off to away: a rock / blues move'];
    const nt = pullTarget(next, key, n);
    if (nt !== null && n.role !== 'diatonic') return ['smooth', `Chain of dominants: ${sym(next)} now points at ${name(nt, key)}`];
    return ['weak', `${sym(prev)} wants to go to ${name(target, key)}`];
  }

  // 2. The next chord is a pointer (secondary dominant, tritone sub, passing diminished)
  const nt = pullTarget(next, key, n);
  if (nt !== null && n.role !== 'diatonic') return ['smooth', `Sets up ${name(nt, key)}: go there next`];

  // 3. Colour from outside
  if (n.role === 'borrowed') {
    if (pci.root === nci.root && !pci.q.minorish && nci.q.minorish)
      return [mod12(nci.root - key.tonic) === 5 ? 'strong' : 'surprise', `${sym(prev)} → ${sym(next)}: the bittersweet major-to-minor`];
    const from = SCALE[key.mode === 'major' ? 'minor' : 'major'];
    const parallel = infoOf(next).tones.every(t => t.opt || from.includes(mod12(t.pc - key.tonic)));
    return ['surprise', `Borrowed colour: ${sym(next)} comes from ${parallel ? `the parallel ${key.mode === 'major' ? 'minor' : 'major'}` : 'another mode'}`];
  }
  if (n.role !== 'diatonic') return ['weak', 'Outside the key: give it a reason (resolve it right after)'];
  if (p.role === 'borrowed') {
    // iv, bVI and bVII fall home naturally (backdoor); other colours just return
    if (isTonic(next, key)) return [[5, 8, 10].includes(mod12(pci.root - key.tonic)) ? 'strong' : 'smooth', `Borrowed ${sym(prev)} lands home`];
    return ['smooth', 'Back inside the key'];
  }

  // 4. Function grammar: home → away → tension → home
  const down5 = mod12(pci.root - nci.root) === 7;
  const pf = p.fn, nf = n.fn;
  if (pf === 'T' && nf === 'S') return [down5 ? 'strong' : 'smooth', 'Leaves home: the away chord opens things up'];
  if (pf === 'T' && nf === 'D') return ['smooth', 'Straight to tension'];
  if (pf === 'T' && nf === 'T') return ['smooth', isTonic(next, key) ? 'Back home' : 'Stays home, new colour'];
  if (pf === 'S' && nf === 'D') return ['strong', 'Away → tension: sets up home'];
  if (pf === 'S' && nf === 'S') return [down5 ? 'strong' : 'smooth', 'Deeper away: same job, new colour'];
  if (pf === 'S' && nf === 'T') return ['smooth', isTonic(next, key) ? 'Plagal return: the gentle "Amen" home' : 'Drifts back towards home'];
  if (pf === 'D' && nf === 'T') return [isTonic(next, key) ? 'strong' : 'smooth', isTonic(next, key) ? 'Tension resolves home' : 'Tension eases'];
  if (pf === 'D' && nf === 'S') return ['surprise', 'Tension backs off to away: a rock / blues move'];
  if (pf === 'D' && nf === 'D') return ['weak', 'More tension on tension: keep it short'];
  return ['smooth', ''];
}

const UP: Record<Rating, Rating> = { weak: 'smooth', surprise: 'strong', smooth: 'strong', strong: 'strong' };
const DOWN: Record<Rating, Rating> = { strong: 'smooth', smooth: 'weak', surprise: 'weak', weak: 'weak' };

/** Rate `next` as the chord after `history`, aware of phrase position and goal. */
export function rateNext(history: ChordRef[], next: ChordRef, key: Key, ctx: PhraseCtx): Rated {
  const prev = history.length ? history[history.length - 1] : null;
  let [rating, reason] = rateMove(prev, next, key);
  const pos = history.length % ctx.length;
  const last = pos === ctx.length - 1, penult = pos === ctx.length - 2;
  const nfn = one(next, key).fn;
  const home = isTonic(next, key);
  const prevD = !!prev && one(prev, key).fn === 'D' && pullTarget(prev, key) === key.tonic;
  const add = (r: Rating, why: string) => { rating = r; reason = reason ? `${reason} · ${why}` : why; };

  if (ctx.goal === 'home') {
    if (last) {
      if (home) { rating = prevD ? 'strong' : UP[rating]; reason = prevD ? 'Ends home with a full cadence' : 'Ends home: the phrase closes'; }
      else add(DOWN[rating], 'last bar: aim for home');
    } else if (penult && nfn === 'D' && pullTarget(next, key) === key.tonic) add(UP[rating], 'perfect spot for tension before home');
    else if (penult && home) add(DOWN[rating], 'home this early takes the punch out of the ending');
  } else if (ctx.goal === 'build') {
    if (last) {
      if (nfn === 'D') add(UP[rating], 'ends on tension: hands over to the next part');
      else add(DOWN[rating], 'last bar: end on tension (V)');
    } else if (home && pos > 0) add(DOWN[rating], 'going home releases the build');
  } else if (ctx.goal === 'loop' && last && history.length >= 1) {
    const first = history[history.length - pos];
    const [seam] = rateMove(next, first, key);
    if (home && isTonic(first, key)) add(DOWN[rating], 'two home chords at the seam stall the loop');
    else if (seam === 'strong') { rating = UP[rating]; reason = `Loops back: ${sym(next)} pulls into ${sym(first)}`; }
    else if (seam === 'weak') add(DOWN[rating], `weak way back into ${sym(first)}`);
  }
  return { ref: next, rating, reason };
}

/** All candidates rated and sorted (best first, keeping the given order inside a rating). */
export function rankNext(history: ChordRef[], candidates: ChordRef[], key: Key, ctx: PhraseCtx): Rated[] {
  const seen = new Set<string>();
  return candidates
    .filter(c => (seen.has(refKey(c)) ? false : (seen.add(refKey(c)), true)))
    .map(c => rateNext(history, c, key, ctx))
    .map((r, i) => ({ r, i }))
    .sort((a, b) => RATING_RANK[b.r.rating] - RATING_RANK[a.r.rating] || a.i - b.i)
    .map(x => x.r);
}

// ---------- phrase shape ----------
export interface PhraseReport {
  fns: HarmonicFunction[];
  ending: string;
  notes: string[];
  goal: { met: boolean; text: string } | null;
}

export function phraseReport(chords: ChordRef[], key: Key, ctx: PhraseCtx): PhraseReport | null {
  if (!chords.length) return null;
  // a loop wraps around: the last chord is heard leading into the first
  const seq = ctx.goal === 'loop' && chords.length > 1 ? [...chords, chords[0]] : chords;
  const an = analyzeSong(seq.map(ref => ({ ref, beats: 4 })), key).slice(0, chords.length);
  const fns = an.map(a => a.fn);
  const last = chords[chords.length - 1];
  const lastFn = fns[fns.length - 1];
  const before = chords.length > 1 ? chords[chords.length - 2] : null;
  const fullCadence = isTonic(last, key) && !!before && pullTarget(before, key) === key.tonic;
  const ending = isTonic(last, key)
    ? (fullCadence ? 'Ends home with a full cadence: a clear full stop.' : 'Ends home: settled, sounds finished.')
    : lastFn === 'D' ? 'Ends on tension: a half cadence. It wants to go on, great for loops and before a new part.'
    : lastFn === 'S' ? 'Ends away from home: open and floating.'
    : lastFn === 'T' ? 'Ends near home: soft, not quite finished.'
    : 'Ends on a colour chord: unresolved, mysterious.';

  const notes: string[] = [];
  // three or more chords in a row doing the same job
  let run = 1;
  for (let i = 1; i <= fns.length; i++) {
    if (i < fns.length && fns[i] === fns[i - 1] && fns[i] !== '?') run++;
    else {
      if (run >= 3) notes.push(`Chords ${i - run + 1}–${i} all do the same job (${FN_WORD[fns[i - 1]]}). Try a ${fns[i - 1] === 'D' ? 'home' : 'tension'} chord in between.`);
      run = 1;
    }
  }
  if (chords.length >= 3 && fns.every(f => f === 'T')) notes.push('Never leaves home. An away chord (IV, ii) gives it somewhere to go.');
  if (chords.length >= 3 && !fns.includes('D')) notes.push('No tension yet. A V (or any dominant) makes coming home feel earned.');
  for (let i = 1; i < chords.length; i++) {
    const [r, why] = rateMove(chords[i - 1], chords[i], key);
    if (r === 'weak' && why) notes.push(`${sym(chords[i - 1])} → ${sym(chords[i])}: ${why.charAt(0).toLowerCase() + why.slice(1)}.`);
  }

  let goal: PhraseReport['goal'] = null;
  if (ctx.goal !== 'free' && chords.length >= ctx.length) {
    const end = chords[ctx.length - 1];
    const endFn = fns[ctx.length - 1];
    if (ctx.goal === 'home') goal = isTonic(end, key) ? { met: true, text: 'Goal met: the phrase lands home.' } : { met: false, text: `Goal: end home. Bar ${ctx.length} is ${sym(end)}; try the home chord there.` };
    else if (ctx.goal === 'build') goal = endFn === 'D' ? { met: true, text: 'Goal met: it ends on tension, ready for the next part.' } : { met: false, text: `Goal: build up. Bar ${ctx.length} should be tension (V), not ${sym(end)}.` };
    else {
      const [seam] = rateMove(end, chords[0], key);
      goal = seam === 'weak' || (isTonic(end, key) && isTonic(chords[0], key))
        ? { met: false, text: `Goal: loop. ${sym(end)} → ${sym(chords[0])} does not pull back to the top. Try a V or an away chord at the end.` }
        : { met: true, text: `Goal met: ${sym(end)} leads back into ${sym(chords[0])}.` };
    }
  }
  return { fns, ending, notes: notes.slice(0, 4), goal };
}
