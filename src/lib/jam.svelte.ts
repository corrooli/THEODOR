// Jam pad model: derived analysis of app.jam plus the actions the UI needs.
import { infoOf, parseChordSymbol, type ChordRef } from '../core/chords';
import { analyzeSong, keyEq, type Key } from '../core/analysis';
import { jamFits, jamKeys, jamPatterns, jamScales, partIdeas } from '../core/jam';
import { rankNext, type Rated } from '../core/guide';
import { playSequence } from './audio';
import { chordMidis, instrumentTimbre, playChord } from './helpers';
import { chordItem, newSong } from './song';
import { app, go } from './state.svelte';
import { transport } from './transport.svelte';
import { mod12 } from '../core/notes';

class JamModel {
  /** selected chip (colours the neck), -1 = none */
  sel = $state(-1);

  chords = $derived(app.jam.chords);
  keys = $derived(jamKeys(app.jam.chords));
  key = $derived<Key | null>(app.jam.key ?? this.keys[0]?.key ?? null);
  pinned = $derived(app.jam.key !== null);
  analysis = $derived(this.key ? analyzeSong(this.chords.map(ref => ({ ref, beats: 4 })), this.key) : []);
  patterns = $derived(this.key ? jamPatterns(this.chords, this.key) : []);
  scales = $derived(jamScales(this.chords, this.key, app.settings.level));
  fits = $derived(this.key ? jamFits(this.chords, this.key, app.settings.level) : { diatonic: [], spice: [] });
  /** Good chords to play after the last chip, rated by the progression guide */
  next = $derived.by((): Rated[] => {
    if (!this.key || !this.chords.length) return [];
    const cands = [...this.fits.diatonic, ...this.fits.spice].map(f => f.ref);
    const ranked = rankNext(this.chords, cands, this.key, { goal: 'free', length: 4 }).filter(r => r.rating !== 'weak');
    const strong = ranked.filter(r => r.rating === 'strong').slice(0, 2);
    const rest = ranked.filter(r => r.rating === 'smooth').slice(0, 3 - strong.length);
    return [...strong, ...rest, ...ranked.filter(r => r.rating === 'surprise').slice(0, 1)];
  });
  ideas = $derived(this.key ? partIdeas(this.chords, this.key, app.settings.level) : []);
  selInfo = $derived(this.sel >= 0 && this.sel < this.chords.length ? infoOf(this.chords[this.sel]) : null);
  /** index of the chip being played by the loop, -1 = none */
  playingIndex = $derived(transport.playing && app.playingId?.startsWith('jam:') ? Number(app.playingId.slice(4)) : -1);
  looping = $derived(transport.playing && !!app.playingId?.startsWith('jam:'));

  add(refs: ChordRef[]) {
    if (!refs.length) return;
    this.stop();
    app.jam.chords = [...app.jam.chords, ...refs];
  }
  /** Parse "Am F C G" (or "Am, F | C"). Returns false if something did not parse. */
  addText(text: string): boolean {
    const tokens = text.trim().split(/[\s,|]+/).filter(t => t && t !== '-');
    const refs = tokens.map(t => parseChordSymbol(t));
    if (!tokens.length || refs.some(r => !r)) return false;
    this.add(refs as ChordRef[]);
    return true;
  }
  remove(i: number) {
    this.stop();
    app.jam.chords = app.jam.chords.filter((_, k) => k !== i);
    if (this.sel === i) this.sel = -1;
    else if (this.sel > i) this.sel--;
  }
  move(i: number, d: number) {
    const j = i + d;
    if (j < 0 || j >= app.jam.chords.length) return;
    this.stop();
    const next = [...app.jam.chords];
    [next[i], next[j]] = [next[j], next[i]];
    app.jam.chords = next;
    if (this.sel === i) this.sel = j;
  }
  clear() {
    this.stop();
    app.jam = { chords: [], key: null };
    this.sel = -1;
    app.overlayScale = null;
  }
  tap(i: number) {
    this.sel = this.sel === i ? -1 : i;
    playChord(this.chords[i]);
  }
  pinKey(k: Key) {
    app.jam.key = this.pinned && app.jam.key && keyEq(app.jam.key, k) ? null : k;
  }

  toggleLoop() {
    if (this.looping) { this.stop(); return; }
    this.stopPreview();
    transport.loop = true;
    transport.start(this.chords.map((ref, i) => ({ ...chordItem(ref, 4), id: `jam:${i}` })), 96);
  }
  stop() {
    if (this.looping) transport.stop();
    this.stopPreview();
  }

  private previewStop: (() => void) | null = null;
  previewing = $state<string | null>(null);
  /** Hear an idea right after your own chords, two beats each. */
  preview(id: string, refs: ChordRef[]) {
    const wasMe = this.previewing === id;
    this.stop();
    if (wasMe) return;
    const seq = [...this.chords, ...refs].map(ref => {
      const ci = infoOf(ref);
      return { notes: chordMidis(ref), bass: 36 + mod12(ci.bass), beats: 2 };
    });
    this.previewing = id;
    this.previewStop = playSequence(seq, {
      bpm: 110, loop: false, metronome: false, feel: 'strum', timbre: instrumentTimbre(),
      bassLine: app.settings.instrument !== 'bass', onEnd: () => this.stopPreview(),
    });
  }
  stopPreview() {
    this.previewStop?.();
    this.previewStop = null;
    this.previewing = null;
  }

  /** Promote the jam to a real song (opt-in structure). */
  saveAsSong() {
    if (!this.chords.length) return;
    this.stop();
    const s = newSong(`Jam ${new Date().toLocaleDateString()}`);
    s.sections[0].chords = this.chords.map(r => chordItem(r));
    s.key = app.jam.key;
    app.songs.unshift(s);
    app.currentId = s.id;
    go('song');
    app.notify(`Saved as “${s.title}”`);
  }
}

export const jam = new JamModel();
