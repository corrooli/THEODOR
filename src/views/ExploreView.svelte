<script lang="ts">
  import Icon from '../ui/Icon.svelte';
  import Sym from '../ui/Sym.svelte';
  import { app, go } from '../lib/state.svelte';
  import { infoOf, refKey, type ChordRef } from '../core/chords';
  import { detectKey, diatonicChord, keyName, romanNumeral, type Key, type Mode } from '../core/analysis';
  import { withinLevel, type Level } from '../core/intervals';
  import { mod12, pretty, ROOT_MAJ, ROOT_MIN } from '../core/notes';
  import { addToSong, playChord, playChordSequence } from '../lib/helpers';
  import { chordItem, newSong } from '../lib/song';
  import { FN_WORD, GOALS, RATING_LABEL, phraseReport, rankNext, rateNext, type Rated } from '../core/guide';
  import { analyzeSong } from '../core/analysis';

  // Start in the current song's key
  const songKey = $derived.by((): Key => {
    const s = app.song;
    if (s.key) return s.key;
    const seq = s.sections.flatMap(x => x.chords.map(c => ({ ref: c.ref, beats: c.beats })));
    return seq.length ? detectKey(seq)[0].key : { tonic: 0, mode: 'major' };
  });
  let override = $state<Key | null>(null);
  const key = $derived(override ?? songKey);
  const flatKey = $derived((key.mode === 'major' ? [5, 10, 3, 8, 1, 6] : [2, 7, 0, 5, 10, 3]).includes(key.tonic));
  const pref = $derived<ChordRef['pref']>(flatKey ? 'flat' : undefined);

  const basic = $derived(app.settings.level === 'basic');
  const triad = (q: string) => (basic ? ({ maj7: '', m7: 'm', m7b5: 'dim', dim7: 'dim' } as Record<string, string>)[q] ?? q : q);
  const mk = (root: number, q: string): ChordRef => ({ root: mod12(root), q, ...(pref ? { pref } : {}) });

  const DEGREES: Record<Mode, number[]> = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10] };
  const ROMAN_COL: Record<Mode, string[]> = { major: ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°'], minor: ['i', 'ii°', '♭III', 'iv', 'V', '♭VI', '♭VII'] };

  interface Cell { ref: ChordRef; role: string; level: Level; to?: number; tip: string }
  interface Row { id: string; name: string; blurb: string; level: Level; cells: (Cell | null)[] }

  const rows = $derived.by((): Row[] => {
    const degs = DEGREES[key.mode];
    const T = key.tonic;
    const dia = degs.map(d => { const r = diatonicChord(key, d); return mk(r.root, triad(r.q)); });
    // targets that can be tonicised: not the diminished / half-diminished chord
    const canTarget = (i: number) => !['m7b5', 'dim', 'dim7'].includes(diatonicChord(key, degs[i]).q);
    const secDom = degs.map((d, i) => (i === 0 || !canTarget(i) ? null : { ref: mk(T + d + 7, '7'), role: 'Secondary dominant', level: 'basic' as Level, to: i,
      tip: `V7 of ${ROMAN_COL[key.mode][i]} — pulls hard to ${infoOf(dia[i]).symbol}` }));
    const related = degs.map((d, i) => (i === 0 || !canTarget(i) ? null : { ref: mk(T + d + 2, basic ? 'm' : 'm7'), role: 'Related ii', level: 'jazz' as Level, to: i,
      tip: `ii of ${ROMAN_COL[key.mode][i]}: play it before the secondary dominant for a mini ii–V` }));
    const tritone = degs.map((d, i) => (!canTarget(i) ? null : { ref: mk(T + d + 1, '7'), role: 'Tritone sub', level: 'jazz' as Level, to: i,
      tip: `Tritone sub of V7/${ROMAN_COL[key.mode][i]}: same tension, bass slides down a half step into ${infoOf(dia[i]).symbol}` }));
    const passing = degs.map((d, i) => {
      const next = degs[i + 1];
      if (next === undefined || next - d !== 2) return null;
      return { ref: mk(T + d + 1, 'dim7'), role: 'Passing diminished', level: 'jazz' as Level, to: i + 1, tip: `Chromatic step between ${infoOf(dia[i]).symbol} and ${infoOf(dia[i + 1]).symbol}` };
    });
    const borrowedMajor: [number, string][] = [[0, basic ? 'm' : 'm7'], [2, basic ? 'dim' : 'm7b5'], [3, basic ? '' : 'maj7'], [5, basic ? 'm' : 'm7'], [7, basic ? 'm' : 'm7'], [8, basic ? '' : 'maj7'], [10, basic ? '' : '7']];
    const borrowedMinor: [number, string][] = [[0, basic ? '' : 'maj7'], [2, basic ? 'm' : 'm7'], [4, basic ? 'm' : 'm7'], [5, basic ? '' : '7'], [7, '7'], [9, basic ? 'm' : 'm7'], [11, basic ? 'dim' : 'm7b5']];
    const parallel = key.mode === 'major' ? 'minor' : 'major';
    const borrowed = (key.mode === 'major' ? borrowedMajor : borrowedMinor).map(([d, q], i) => {
      const r = mk(T + d, q);
      const same = refKey(r) === refKey(dia[i]);
      return same ? null : { ref: r, role: 'Borrowed', level: 'basic' as Level, tip: `Borrowed from ${pretty((parallel === 'major' ? ROOT_MAJ : ROOT_MIN)[T])} ${parallel} — same root, different colour` };
    });
    const modal: [number, string, string][] = key.mode === 'major'
      ? [[0, '', ''], [2, '7', 'Lydian II7 — bright, floating'], [0, '', ''], [5, 'm6', 'iv6 — the classic tear-jerker'], [1, 'maj7', '♭IImaj7 — Phrygian / Neapolitan colour'], [10, 'maj7', '♭VIImaj7 — Mixolydian-ish lift'], [6, 'm7b5', '♯ivø7 — Lydian, leads to V or iii']]
      : [[0, 'm(maj7)', 'i(maj7) — film-noir minor'], [1, 'maj7', '♭IImaj7 — Phrygian darkness'], [0, '', ''], [5, '7', 'IV7 — Dorian / funk minor'], [7, 'm7', 'v7 — Aeolian, softer than V7'], [9, 'm7b5', 'viø7 — Dorian colour'], [11, 'dim7', 'vii°7 — harmonic minor drama']];
    const modalCells = modal.map(([d, q, tip]) => (q ? { ref: mk(T + d, q), role: 'Modal colour', level: 'fusion' as Level, tip } : null));

    const out: Row[] = [
      { id: 'rel', name: 'Related ii', blurb: 'Set up each secondary dominant', level: 'jazz', cells: related },
      { id: 'sec', name: 'Secondary dominants', blurb: 'Point at any chord in the key', level: 'basic', cells: secDom },
      { id: 'tri', name: 'Tritone subs', blurb: 'Slide in by half step', level: 'jazz', cells: tritone },
      { id: 'dia', name: `Diatonic · ${keyName(key)}`, blurb: 'Home base: every chord in the key', level: 'basic', cells: dia.map((r, i) => ({ ref: r, role: 'Diatonic', level: 'basic', tip: `${ROMAN_COL[key.mode][i]} in ${keyName(key)}` })) },
      { id: 'pas', name: 'Passing diminished', blurb: 'Chromatic glue between neighbours', level: 'jazz', cells: passing },
      { id: 'bor', name: `Borrowed from ${parallel}`, blurb: 'Modal interchange: same root, other mode', level: 'basic', cells: borrowed },
      { id: 'mod', name: 'Modal colours', blurb: 'Fusion flavours — think outside the box', level: 'fusion', cells: modalCells },
    ];
    return out.filter(r => withinLevel(r.level, app.settings.level));
  });

  // ---------- sketch ----------
  let sketch = $state<ChordRef[]>([]);
  let last = $state<{ row: string; col: number; cell: Cell } | null>(null);

  function tap(row: Row, col: number, cell: Cell) {
    playChord(cell.ref);
    sketch = [...sketch, cell.ref];
    last = { row: row.id, col, cell };
  }
  // A strong next move: the target of a dominant-function chord, or a diatonic chord a 5th below
  function isTarget(row: Row, col: number, cell: Cell): boolean {
    if (!last) return false;
    const lc = last.cell;
    if (lc.to !== undefined) {
      if (last.row === 'rel') return row.id === 'sec' && col === lc.to || (row.id === 'tri' && col === lc.to);
      return row.id === 'dia' && col === lc.to;
    }
    if (row.id === 'sec' || row.id === 'tri') return false;
    return row.id === 'dia' && mod12(infoOf(lc.ref).root - infoOf(cell.ref).root) === 7;
  }

  // ---------- progression guide (opt-in) ----------
  const guideOn = $derived(app.settings.guide);
  const ctx = $derived({ goal: app.settings.guideGoal, length: app.settings.guideLen });
  // diatonic chords first, so equally rated picks favour the plain, in-key option
  const allRefs = $derived([...rows].sort((a, b) => (b.id === 'dia' ? 1 : 0) - (a.id === 'dia' ? 1 : 0)).flatMap(r => r.cells.flatMap(c => (c ? [c.ref] : []))));
  const ratings = $derived.by(() => {
    const m = new Map<string, Rated>();
    if (!guideOn) return m;
    for (const ref of allRefs) { const k = refKey(ref); if (!m.has(k)) m.set(k, rateNext(sketch, ref, key, ctx)); }
    return m;
  });
  /** A short menu of next moves: the best strong ones plus one smooth and one surprise, for variety */
  const nextPicks = $derived.by(() => {
    if (!guideOn) return [];
    const ranked = rankNext(sketch, allRefs, key, ctx);
    const strong = ranked.filter(r => r.rating === 'strong').slice(0, 2);
    const smooth = ranked.filter(r => r.rating === 'smooth').slice(0, strong.length ? 1 : 2);
    const surprise = ranked.filter(r => r.rating === 'surprise').slice(0, 1);
    return [...strong, ...smooth, ...surprise];
  });
  const moves = $derived(guideOn ? sketch.map((r, i) => rateNext(sketch.slice(0, i), r, key, ctx)) : []);
  const report = $derived(guideOn ? phraseReport(sketch, key, ctx) : null);
  const barNo = $derived((sketch.length % ctx.length) + 1);
  const lastA = $derived(guideOn && sketch.length ? analyzeSong([{ ref: sketch[sketch.length - 1], beats: 4 }], key)[0] : null);
  function pick(r: ChordRef) { playChord(r); sketch = [...sketch, r]; last = null; }

  function sendToSong() {
    if (!sketch.length) return;
    addToSong(sketch);
    sketch = [];
    last = null;
  }
  function newSongFromSketch() {
    if (!sketch.length) return;
    const s = newSong('Board sketch');
    s.key = key;
    s.sections[0].chords = sketch.map(r => chordItem(r));
    app.songs.unshift(s);
    app.currentId = s.id;
    sketch = [];
    last = null;
    go('song');
  }

  const ALL_KEYS: Key[] = [...Array(12).keys()].flatMap(t => [{ tonic: t, mode: 'major' as const }, { tonic: t, mode: 'minor' as const }]);
</script>

<div class="explore">
  <section class="card head">
    <div>
      <div class="eyebrow">Explore · harmony board</div>
      <h1>Every chord that makes sense in <span class="grad">{keyName(key)}</span></h1>
      <p class="muted">Tap chords to hear them and sketch a progression. After a dominant, its target lights up — follow the glow or break the rules.</p>
    </div>
    <div class="key-pick">
      <button class="btn sm" class:primary={guideOn} onclick={() => (app.settings.guide = !guideOn)} aria-pressed={guideOn} data-testid="guide-toggle"
        title="Rates every chord as a next move and coaches your phrase"><Icon name="bulb" size={14} /> Guide</button>
      <select class="field" value={`${key.tonic}:${key.mode}`} aria-label="Key"
        onchange={(e) => { const [t, m] = (e.target as HTMLSelectElement).value.split(':'); override = { tonic: +t, mode: m as Mode }; sketch = []; last = null; }}>
        {#each ALL_KEYS as k}<option value={`${k.tonic}:${k.mode}`}>{keyName(k)}</option>{/each}
      </select>
      {#if override}<button class="btn sm ghost" onclick={() => (override = null)}>Use song key</button>{/if}
    </div>
  </section>

  {#if guideOn}
    <section class="card coach" data-testid="coach">
      <div class="coach-top">
        <div class="seg sm" role="group" aria-label="Goal">
          {#each GOALS as g}<button class:on={ctx.goal === g.id} onclick={() => (app.settings.guideGoal = g.id)} title={g.hint}>{g.label}</button>{/each}
        </div>
        <div class="seg sm" role="group" aria-label="Phrase length">
          {#each [4, 8] as n}<button class:on={ctx.length === n} onclick={() => (app.settings.guideLen = n as 4 | 8)}>{n} bars</button>{/each}
        </div>
        <span class="sp"></span>
        <div class="legend">
          <span class="lg strong">Strong</span><span class="lg smooth">Smooth</span><span class="lg surprise">Surprise</span><span class="lg weak">Weak</span>
        </div>
      </div>
      <p class="coach-line">
        <b>Bar {barNo} of {ctx.length}</b>
        {#if lastA}
          · you're at <span class="hf hf-{lastA.fn}">{FN_WORD[lastA.fn]}</span> ({pretty(lastA.roman)}){#if moves.length}{@const m = moves[moves.length - 1]}. Last move: <span class="rt {m.rating}">{RATING_LABEL[m.rating].toLowerCase()}</span>{m.reason ? `, ${m.reason.charAt(0).toLowerCase()}${m.reason.slice(1)}` : ''}{/if}.
        {:else}
          · pick a starting chord. Home ({ROMAN_COL[key.mode][0]}) is the safe start{key.mode === 'major' ? ', vi sounds sadder, IV floats' : ', ♭VI or iv start moodier'}.
        {/if}
      </p>
      {#if nextPicks.length}
        <div class="picks">
          <span class="eyebrow">Try next</span>
          {#each nextPicks as r}
            <button class="pick {r.rating}" onclick={() => pick(r.ref)} data-testid="guide-pick">
              <b><Sym symbol={infoOf(r.ref).symbol} /></b><small>{r.reason}</small>
            </button>
          {/each}
        </div>
      {/if}
    </section>
  {/if}

  <section class="card board-wrap">
    <div class="board scroll-x">
      <div class="grid" style="--cols: 7">
        <div class="corner"></div>
        {#each ROMAN_COL[key.mode] as r}<div class="colhead">{r}</div>{/each}
        {#each rows as row (row.id)}
          <div class="rowhead" class:dia={row.id === 'dia'}>
            <strong>{row.name}</strong>
            <span>{row.blurb}</span>
          </div>
          {#each row.cells as cell, col}
            {#if cell}
              {@const ci = infoOf(cell.ref)}
              {@const rt = ratings.get(refKey(cell.ref))}
              <button class="cell row-{row.id} {rt ? 'rate-' + rt.rating : ''}" class:target={!guideOn && isTarget(row, col, cell)} class:last={last?.row === row.id && last?.col === col}
                onclick={() => tap(row, col, cell)} title={rt ? `${RATING_LABEL[rt.rating]}: ${rt.reason}\n${cell.tip}` : cell.tip} data-testid="board-cell" data-rating={rt?.rating}>
                <span class="sym"><Sym symbol={ci.symbol} /></span>
                <span class="rn">{pretty(romanNumeral(cell.ref, key.tonic))}</span>
              </button>
            {:else}
              <div class="cell empty"></div>
            {/if}
          {/each}
        {/each}
      </div>
    </div>
  </section>

  <section class="card sketch">
    <div class="sk-head">
      <div class="eyebrow">Your sketch</div>
      <span class="sp"></span>
      <button class="btn sm" onclick={() => playChordSequence(sketch, 0.9)} disabled={!sketch.length}><Icon name="play" size={13} /> Play</button>
      <button class="btn sm ghost" onclick={() => { sketch = sketch.slice(0, -1); last = null; }} disabled={!sketch.length}>Undo</button>
      <button class="btn sm ghost" onclick={() => { sketch = []; last = null; }} disabled={!sketch.length}>Clear</button>
      <button class="btn sm" onclick={sendToSong} disabled={!sketch.length}><Icon name="plus" size={13} /> Add to “{app.song.title}”</button>
      <button class="btn sm primary" onclick={newSongFromSketch} disabled={!sketch.length}>New song</button>
    </div>
    <div class="sk-chords">
      {#each sketch as r, i}
        {#if guideOn && i > 0}<span class="arrow rt {moves[i]?.rating}" title={moves[i]?.reason}>→</span>{/if}
        {#if guideOn && i > 0 && i % ctx.length === 0}<span class="phrase-break" aria-hidden="true"></span>{/if}
        <button class="sk {guideOn ? 'hf-' + (report?.fns[i] ?? '?') : ''}" class:fnc={guideOn} onclick={() => playChord(r)}>
          <Sym symbol={infoOf(r).symbol} /><small>{pretty(romanNumeral(r, key.tonic))}{#if guideOn && report} · {FN_WORD[report.fns[i]]}{/if}</small>
        </button>
        {#if !guideOn && i < sketch.length - 1}<span class="arrow">→</span>{/if}
      {:else}
        <span class="muted">{guideOn ? 'Tap a chord on the board or one of the picks above.' : 'Tap chords on the board. Try: V7/ii → ii → V → I.'}</span>
      {/each}
    </div>
    {#if guideOn && report}
      <div class="report" data-testid="phrase-report">
        <div class="arc" aria-hidden="true">
          {#each report.fns as f}<i class="hf-{f} lvl-{f}"></i>{/each}
        </div>
        <p>{report.ending}</p>
        {#if report.goal}<p class="goal" class:met={report.goal.met}>{report.goal.met ? '✓' : '→'} {report.goal.text}</p>{/if}
        {#each report.notes as n}<p class="note">{n}</p>{/each}
      </div>
    {/if}
  </section>
</div>

<style>
  .explore { display: flex; flex-direction: column; gap: 1.2rem; }
  .head { padding: 1.3rem 1.5rem; display: flex; justify-content: space-between; align-items: flex-end; gap: 1rem; flex-wrap: wrap; }
  h1 { font-size: clamp(1.4rem, 3vw, 2rem); margin: 0.2rem 0 0.3rem; }
  .grad { background: var(--brand-grad); -webkit-background-clip: text; background-clip: text; color: transparent; }
  .key-pick { display: flex; gap: 0.4rem; align-items: center; }
  .key-pick select { width: 11rem; }
  .board-wrap { padding: 1rem; }
  .grid { display: grid; grid-template-columns: 11rem repeat(var(--cols), minmax(5.6rem, 1fr)); gap: 0.4rem; min-width: 760px; }
  .colhead { text-align: center; font-family: var(--font-display); font-weight: 700; color: var(--muted); font-size: 0.85rem; padding-bottom: 0.2rem; }
  .rowhead { display: flex; flex-direction: column; justify-content: center; padding-right: 0.5rem; }
  .rowhead strong { font-size: 0.82rem; }
  .rowhead span { font-size: 0.7rem; color: var(--muted); line-height: 1.25; }
  .rowhead.dia strong { color: var(--accent); }
  .cell {
    min-height: 3.6rem; border-radius: 12px; border: 1px solid var(--border); background: var(--surface-2); cursor: pointer;
    display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 0.05rem; transition: transform 0.15s var(--ease), border-color 0.15s, box-shadow 0.25s, background 0.2s;
  }
  .cell.empty { background: transparent; border: 1px dashed var(--border); cursor: default; }
  .cell:not(.empty):hover { transform: translateY(-2px); border-color: var(--border-strong); }
  .cell .sym { font-family: var(--font-display); font-weight: 700; font-size: 1.05rem; }
  .cell .rn { font-size: 0.68rem; color: var(--muted); font-family: var(--font-display); }
  .row-dia { background: color-mix(in srgb, var(--accent) 12%, var(--surface-2)); border-color: color-mix(in srgb, var(--accent) 30%, transparent); }
  .row-sec { --c: var(--hf-D); }
  .row-tri { --c: var(--brand-2); }
  .row-rel { --c: var(--hf-S); }
  .row-pas { --c: var(--fn-seventh); }
  .row-bor { --c: var(--brand-3); }
  .row-mod { --c: var(--brand-1); }
  .cell[class*='row-']:not(.row-dia) { border-top: 3px solid color-mix(in srgb, var(--c) 70%, transparent); }
  .cell.target { border-color: var(--accent); box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent) 35%, transparent), 0 10px 28px -10px var(--accent); animation: glow 1.4s ease-in-out infinite; }
  .cell.last { outline: 2px solid var(--text); outline-offset: 1px; }
  @keyframes glow { 50% { box-shadow: 0 0 0 6px color-mix(in srgb, var(--accent) 15%, transparent), 0 10px 28px -10px var(--accent); } }
  .sketch { padding: 1rem 1.2rem; display: flex; flex-direction: column; gap: 0.7rem; }
  .sk-head { display: flex; gap: 0.4rem; align-items: center; flex-wrap: wrap; }
  .sp { flex: 1; }
  .sk-chords { display: flex; flex-wrap: wrap; gap: 0.4rem; align-items: center; min-height: 2.6rem; }
  .sk { display: inline-flex; flex-direction: column; align-items: center; border: 1px solid var(--border-strong); background: var(--surface-2); border-radius: 12px; padding: 0.3rem 0.7rem; cursor: pointer; font-family: var(--font-display); font-weight: 700; }
  .sk small { font-size: 0.65rem; color: var(--muted); }
  .arrow { color: var(--muted); }

  /* guide */
  .coach { padding: 0.9rem 1.2rem; display: flex; flex-direction: column; gap: 0.6rem; }
  .coach-top { display: flex; gap: 0.5rem; align-items: center; flex-wrap: wrap; }
  .seg.sm button { padding: 0.2rem 0.65rem; font-size: 0.8rem; }
  .legend { display: flex; gap: 0.6rem; font-size: 0.72rem; color: var(--muted); flex-wrap: wrap; }
  .lg { display: inline-flex; align-items: center; gap: 0.3rem; }
  .lg::before { content: ''; width: 0.75rem; height: 0.75rem; border-radius: 4px; border: 2px solid var(--rc); background: color-mix(in srgb, var(--rc) 20%, transparent); }
  .lg.surprise::before { border-style: dashed; }
  .lg.weak::before { opacity: 0.4; }
  .strong { --rc: var(--fn-ext); }
  .smooth { --rc: var(--border-strong); }
  .surprise { --rc: var(--brand-3); }
  .weak { --rc: var(--muted); }
  .coach-line { margin: 0; font-size: 0.92rem; line-height: 1.5; }
  .hf { color: var(--c); font-weight: 700; }
  .rt.strong { color: var(--fn-ext); font-weight: 700; }
  .rt.surprise { color: var(--brand-3); font-weight: 700; }
  .rt.weak { color: var(--muted); font-weight: 700; }
  .picks { display: flex; gap: 0.4rem; flex-wrap: wrap; align-items: center; }
  .pick { display: flex; flex-direction: column; align-items: flex-start; gap: 0.05rem; max-width: 15rem; min-height: 44px; padding: 0.35rem 0.75rem; border-radius: 12px; cursor: pointer; text-align: left; color: inherit;
    border: 1.5px solid var(--rc); background: color-mix(in srgb, var(--rc) 10%, var(--surface-2)); transition: transform 0.15s var(--ease); }
  .pick:hover { transform: translateY(-2px); }
  .pick.surprise { border-style: dashed; }
  .pick b { font-family: var(--font-display); font-size: 1rem; }
  .pick small { font-size: 0.72rem; color: var(--text-2); line-height: 1.25; }

  .cell.rate-strong { border: 2px solid var(--fn-ext); box-shadow: 0 6px 20px -10px var(--fn-ext); }
  .cell.rate-surprise { border: 2px dashed var(--brand-3); }
  .cell.rate-weak { opacity: 0.38; }
  .cell.rate-weak:hover { opacity: 0.8; }

  .sk.fnc { border-color: color-mix(in srgb, var(--c) 55%, var(--border)); background: color-mix(in srgb, var(--c) 12%, var(--surface-2)); }
  .arrow.rt.smooth { color: var(--text-2); }
  .phrase-break { width: 1px; align-self: stretch; background: var(--border-strong); margin: 0 0.3rem; }
  .report { display: flex; flex-direction: column; gap: 0.35rem; border-top: 1px solid var(--border); padding-top: 0.7rem; }
  .report p { margin: 0; font-size: 0.88rem; }
  .arc { display: flex; align-items: flex-end; gap: 3px; height: 34px; }
  .arc i { flex: 1; max-width: 3rem; border-radius: 4px 4px 2px 2px; background: var(--c); opacity: 0.85; }
  .lvl-T { height: 30%; }
  .lvl-S { height: 60%; }
  .lvl-D { height: 100%; }
  .lvl-\? { height: 45%; }
  .goal { font-weight: 600; color: var(--text-2); }
  .goal.met { color: var(--fn-ext); }
  .note { color: var(--text-2); }
  .note::before { content: '• '; color: var(--muted); }
</style>
