<script lang="ts">
  import Icon from './Icon.svelte';
  import Sym from './Sym.svelte';
  import { app } from '../lib/state.svelte';
  import { jam } from '../lib/jam.svelte';
  import { infoOf, type ChordRef } from '../core/chords';
  import { pretty } from '../core/notes';
  import type { ScaleInfo } from '../core/scales';
  import { playChord, playScaleInfo } from '../lib/helpers';

  const sym = (r: ChordRef) => infoOf(r).symbol;
  const isOn = (s: ScaleInfo) => app.overlayScale?.id === s.ref.id && app.overlayScale?.root === s.root;

  function show(s: ScaleInfo) {
    if (isOn(s)) { app.overlayScale = null; return; }
    app.overlayScale = s.ref;
    app.overlayChord = null;
    // On a phone the neck is off-screen by now: bring it into view
    const board = document.querySelector('[data-testid="fretboard"]');
    if (board) {
      const r = board.getBoundingClientRect();
      if (r.bottom < 60 || r.top > innerHeight - 60) board.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }
  const addOne = (r: ChordRef) => { jam.add([r]); playChord(r); };
</script>

<div class="jres" data-testid="jam-results">
  <section class="card col">
    <div class="eyebrow">Scales over all your chords</div>
    {#if jam.scales.length}
      <ul class="scales" data-testid="jam-scales">
        {#each jam.scales as f}
          {@const on = isOn(f.info)}
          <li class:on>
            <button class="sname" onclick={() => show(f.info)} title="Show on the neck">
              <span class="row1">
                <span class="nm">{pretty(f.info.name)}</span>
                <span class="pct" class:full={f.fit === 100}>{f.fit}%</span>
              </span>
              <span class="bar"><i style="width: {f.fit}%"></i></span>
            </button>
            <button class="btn icon sm ghost" onclick={() => playScaleInfo(f.info)} aria-label="Hear scale" title="Hear it"><Icon name="play" size={13} /></button>
            <button class="btn icon sm ghost" onclick={() => (app.detail = { kind: 'scale', ref: f.info.ref })} aria-label="Scale details"><Icon name="info" size={14} /></button>
            {#if f.clashes.length}
              <div class="clash">
                {#each f.clashes.slice(0, 3) as c}
                  <span>
                    <b><Sym symbol={c.symbol} /></b> has {c.notes.map(pretty).join(', ')}{#if c.swap}: switch to
                      <button class="link" onclick={() => show(c.swap!)}>{pretty(c.swap.name)}</button>{/if}
                  </span>
                {/each}
                {#if f.clashes.length > 3}<span>+{f.clashes.length - 3} more</span>{/if}
              </div>
            {/if}
          </li>
        {/each}
      </ul>
      <p class="muted small">Tap a scale to see it on the neck. Tap a chord up top to colour its chord tones.</p>
    {:else}
      <p class="muted">No common scale. Try fewer chords, or pick a chord to see its own scales.</p>
    {/if}
  </section>

  <section class="card col">
    {#if jam.next.length}
      <div class="eyebrow">Good next after <Sym symbol={sym(jam.chords[jam.chords.length - 1])} /></div>
      <div class="nexts" data-testid="jam-next">
        {#each jam.next as r}
          <span class="nx {r.rating}">
            <button class="play" onclick={() => playChord(r.ref)} title={r.reason}><b><Sym symbol={sym(r.ref)} /></b><small>{r.reason}</small></button>
            <button class="plus" onclick={() => addOne(r.ref)} aria-label="Add {sym(r.ref)} to jam"><Icon name="plus" size={12} /></button>
          </span>
        {/each}
      </div>
    {/if}
    <div class="eyebrow" class:sub={jam.next.length > 0}>Chords that fit</div>
    <div class="fits" data-testid="jam-fits">
      {#each jam.fits.diatonic as f}
        <span class="fchip" class:used={f.used}>
          <button class="play" onclick={() => playChord(f.ref)} title={f.tip}><b><Sym symbol={sym(f.ref)} /></b><small>{pretty(f.roman)}</small></button>
          {#if !f.used}<button class="plus" onclick={() => addOne(f.ref)} aria-label="Add {sym(f.ref)} to jam"><Icon name="plus" size={12} /></button>{/if}
        </span>
      {/each}
    </div>
    {#if jam.fits.spice.length}
      <div class="eyebrow sub">A bit more colour</div>
      <div class="fits">
        {#each jam.fits.spice as f}
          <span class="fchip spice">
            <button class="play" onclick={() => playChord(f.ref)} title="{f.role}: {f.tip}"><b><Sym symbol={sym(f.ref)} /></b><small>{f.role}</small></button>
            <button class="plus" onclick={() => addOne(f.ref)} aria-label="Add {sym(f.ref)} to jam"><Icon name="plus" size={12} /></button>
          </span>
        {/each}
      </div>
    {/if}

    {#if jam.ideas.length}
      <div class="eyebrow sub">Ideas for another part</div>
      <ul class="ideas" data-testid="jam-ideas">
        {#each jam.ideas as p}
          <li class:on={jam.previewing === p.id}>
            <div class="itext">
              <span class="iname">{p.name} <small>{p.use}</small></span>
              <span class="iseq">
                {#each p.chords as c, k}<span class="ic"><Sym symbol={sym(c)} />{#if app.settings.jamAnalysis}<small>{pretty(p.romans[k])}</small>{/if}</span>{/each}
              </span>
            </div>
            <button class="btn icon sm" onclick={() => jam.preview(p.id, p.chords)} aria-label="Hear it after your chords" title="Hear it after your chords">
              <Icon name={jam.previewing === p.id ? 'stop' : 'play'} size={13} />
            </button>
            <button class="btn icon sm ghost" onclick={() => jam.add(p.chords)} aria-label="Add to jam" title="Add these chords to the jam"><Icon name="plus" size={14} /></button>
          </li>
        {/each}
      </ul>
    {/if}
  </section>
</div>

<style>
  .jres { display: grid; grid-template-columns: 1fr 1fr; gap: 1.2rem; }
  .col { padding: 1.1rem 1.3rem; display: flex; flex-direction: column; gap: 0.6rem; min-width: 0; }
  .eyebrow.sub { margin-top: 0.5rem; }
  .small { font-size: 0.8rem; margin: 0; }
  .scales, .ideas { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 0.35rem; }
  .scales li { display: flex; flex-wrap: wrap; align-items: center; gap: 0.1rem; border-radius: 12px; border: 1px solid var(--border); background: var(--surface-2); padding-right: 0.3rem; transition: border-color 0.15s; }
  .scales li.on { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 12%, var(--surface-2)); }
  .sname { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 0.3rem; border: 0; background: transparent; padding: 0.55rem 0.8rem; text-align: left; cursor: pointer; color: inherit; min-height: 44px; }
  .row1 { display: flex; justify-content: space-between; gap: 0.6rem; align-items: baseline; }
  .nm { font-weight: 600; }
  .pct { font-size: 0.78rem; font-weight: 700; color: var(--muted); font-variant-numeric: tabular-nums; }
  .pct.full { color: var(--fn-ext); }
  .bar { height: 4px; border-radius: 4px; background: var(--surface-3); overflow: hidden; }
  .bar i { display: block; height: 100%; background: var(--brand-grad); border-radius: 4px; }
  .clash { flex-basis: 100%; display: flex; flex-direction: column; gap: 0.1rem; padding: 0 0.8rem 0.5rem; font-size: 0.78rem; color: var(--text-2); }
  .link { border: 0; background: none; padding: 0; color: var(--accent); font: inherit; font-weight: 600; cursor: pointer; text-decoration: underline; text-underline-offset: 2px; }

  .fits { display: flex; flex-wrap: wrap; gap: 0.35rem; }
  .fchip { display: inline-flex; align-items: stretch; border-radius: 12px; border: 1px solid var(--border-strong); background: var(--surface-2); overflow: hidden; }
  .fchip.used { opacity: 0.55; border-style: dashed; }
  .fchip.spice { border-color: color-mix(in srgb, var(--brand-3) 45%, var(--border)); }
  .fchip .play { display: flex; flex-direction: column; align-items: center; min-width: 3rem; min-height: 44px; justify-content: center; padding: 0.2rem 0.6rem; border: 0; background: transparent; color: inherit; cursor: pointer; }
  .fchip .play:hover { background: var(--surface-3); }
  .fchip b { font-family: var(--font-display); font-size: 1rem; }
  .fchip small { font-size: 0.66rem; color: var(--muted); font-weight: 600; }
  .fchip .plus { border: 0; border-left: 1px solid var(--border); background: transparent; color: var(--text-2); width: 32px; cursor: pointer; display: grid; place-items: center; }
  .fchip .plus:hover { background: color-mix(in srgb, var(--accent) 18%, transparent); color: var(--text); }

  .nexts { display: grid; grid-template-columns: repeat(auto-fill, minmax(13rem, 1fr)); gap: 0.35rem; }
  .nx { display: flex; align-items: stretch; border-radius: 12px; border: 1.5px solid var(--rc); background: color-mix(in srgb, var(--rc) 9%, var(--surface-2)); overflow: hidden; }
  .nx.strong { --rc: var(--fn-ext); }
  .nx.smooth { --rc: var(--border-strong); }
  .nx.surprise { --rc: var(--brand-3); border-style: dashed; }
  .nx .play { flex: 1; display: flex; flex-direction: column; align-items: flex-start; gap: 0.05rem; min-height: 44px; padding: 0.35rem 0.7rem; border: 0; background: transparent; color: inherit; cursor: pointer; text-align: left; }
  .nx .play:hover { background: var(--surface-3); }
  .nx b { font-family: var(--font-display); font-size: 1rem; }
  .nx small { font-size: 0.72rem; color: var(--text-2); line-height: 1.25; }
  .nx .plus { border: 0; border-left: 1px solid var(--border); background: transparent; color: var(--text-2); width: 34px; cursor: pointer; display: grid; place-items: center; }
  .nx .plus:hover { background: color-mix(in srgb, var(--accent) 18%, transparent); color: var(--text); }
  .ideas li { display: flex; align-items: center; gap: 0.3rem; padding: 0.45rem 0.4rem 0.45rem 0.8rem; border-radius: 12px; border: 1px solid var(--border); background: var(--surface-2); }
  .ideas li.on { border-color: var(--accent); }
  .itext { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 0.15rem; }
  .iname { font-weight: 700; font-size: 0.85rem; }
  .iname small { font-weight: 600; font-size: 0.7rem; color: var(--muted); text-transform: uppercase; letter-spacing: 0.06em; margin-left: 0.3rem; }
  .iseq { display: flex; flex-wrap: wrap; gap: 0.2rem 0.6rem; }
  .ic { display: inline-flex; align-items: baseline; gap: 0.25rem; font-family: var(--font-display); font-weight: 700; }
  .ic small { font-family: var(--font-body, inherit); font-size: 0.66rem; color: var(--muted); font-weight: 600; }
  @media (max-width: 900px) { .jres { grid-template-columns: 1fr; } }
  @media (max-width: 600px) { .col { padding: 0.9rem; } }
</style>
