<script lang="ts">
  import Icon from './Icon.svelte';
  import Sym from './Sym.svelte';
  import { app } from '../lib/state.svelte';
  import { jam } from '../lib/jam.svelte';
  import { keyEq, keyName } from '../core/analysis';
  import { infoOf } from '../core/chords';
  import { pretty } from '../core/notes';

  let text = $state('');
  let bad = $state(false);
  let input: HTMLInputElement | undefined = $state();
  const showAnalysis = $derived(app.settings.jamAnalysis);

  function submit(e: Event) {
    e.preventDefault();
    if (!text.trim()) return;
    if (jam.addText(text)) { text = ''; bad = false; }
    else { bad = true; app.notify('Type chord names like Am F C G7'); }
  }
  function onKey(e: KeyboardEvent) {
    // Backspace on an empty field takes the last chord off
    if (e.key === 'Backspace' && !text && jam.chords.length) jam.remove(jam.chords.length - 1);
  }
</script>

<section class="card jam" data-testid="jam">
  <div class="jhead">
    <div class="eyebrow">Jam · your chords</div>
    {#if jam.keys.length}
      <div class="keys" role="group" aria-label="Key">
        {#each jam.keys as k, i}
          {@const on = !!jam.key && keyEq(k.key, jam.key)}
          {#if i === 0 || k.confidence >= 60 || on}
            <button class="kchip" class:on onclick={() => jam.pinKey(k.key)} data-testid="jam-key"
              title={on && jam.pinned ? 'Pinned. Tap to go back to auto-detect' : 'Use this key'}>
              {pretty(keyName(k.key))}<small>{k.confidence}%</small>{#if on && jam.pinned}<Icon name="target" size={11} />{/if}
            </button>
          {/if}
        {/each}
      </div>
    {/if}
    <span class="sp"></span>
    {#if jam.chords.length}
      <button class="btn sm" class:primary={!jam.looping} onclick={() => jam.toggleLoop()} data-testid="jam-loop">
        <Icon name={jam.looping ? 'stop' : 'play'} size={14} /> {jam.looping ? 'Stop' : 'Loop'}
      </button>
      <button class="btn icon sm ghost" class:on={showAnalysis} onclick={() => (app.settings.jamAnalysis = !showAnalysis)}
        title={showAnalysis ? 'Hide numerals & cadences' : 'Show numerals & cadences'} aria-label="Toggle numerals and cadences" aria-pressed={showAnalysis}>
        <span class="rn">IV</span>
      </button>
      <button class="btn icon sm ghost" onclick={() => jam.saveAsSong()} title="Save as song (add sections, share)" aria-label="Save as song" data-testid="jam-save"><Icon name="layers" size={15} /></button>
      <button class="btn icon sm ghost" onclick={() => jam.clear()} title="Clear jam" aria-label="Clear jam" data-testid="jam-clear"><Icon name="trash" size={15} /></button>
    {/if}
  </div>

  <div class="chips">
    {#each jam.chords as c, i (i + ':' + c.root + c.q + (c.bass ?? ''))}
      {@const a = jam.analysis[i]}
      <div class="jchip hf-{showAnalysis ? (a?.fn ?? '?') : 'x'}" class:sel={jam.sel === i} class:playing={jam.playingIndex === i} data-testid="jam-chip">
        <button class="main" onclick={() => jam.tap(i)} title={a?.why ?? infoOf(c).fullName}>
          <b><Sym symbol={infoOf(c).symbol} /></b>
          {#if showAnalysis && a}<small>{pretty(a.roman)}</small>{/if}
        </button>
        {#if jam.sel === i}
          <span class="tools">
            <button onclick={() => jam.move(i, -1)} disabled={i === 0} aria-label="Move left"><Icon name="arrowL" size={13} /></button>
            <button onclick={() => jam.move(i, 1)} disabled={i === jam.chords.length - 1} aria-label="Move right"><Icon name="arrowR" size={13} /></button>
            <button onclick={() => jam.remove(i)} aria-label="Remove chord" data-testid="jam-remove"><Icon name="x" size={13} /></button>
          </span>
        {/if}
      </div>
    {/each}
    <form class="add" class:wide={!jam.chords.length} onsubmit={submit}>
      <input class="field" class:bad bind:this={input} bind:value={text} oninput={() => (bad = false)} onkeydown={onKey}
        placeholder={jam.chords.length ? '+ chord' : 'Type your chords: Am F C G'} aria-label="Add chords to the jam" data-testid="jam-input"
        autocapitalize="off" autocomplete="off" spellcheck="false" enterkeyhint="done" />
      <button class="btn sm" type="submit" aria-label="Add"><Icon name="plus" size={14} /></button>
    </form>
  </div>

  {#if showAnalysis && jam.patterns.length}
    <div class="cad" data-testid="jam-patterns">
      {#each jam.patterns as p}<span class="badge" title={p.about}>{p.name}</span>{/each}
    </div>
  {/if}
  {#if !jam.chords.length}
    <p class="muted hint">Jammed a few chords? Type them in, or tap one on the neck below and hit <b>+ Jam</b>. You get the key, the scales that fit and chords for your next part.</p>
  {/if}
</section>

<style>
  .jam { padding: 1rem 1.2rem; display: flex; flex-direction: column; gap: 0.7rem; }
  .jhead { display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; min-height: 30px; }
  .sp { flex: 1; }
  .keys { display: flex; gap: 0.3rem; flex-wrap: wrap; }
  .kchip { display: inline-flex; align-items: baseline; gap: 0.3rem; border: 1px solid var(--border); background: transparent; color: var(--text-2); border-radius: 999px; padding: 0.15rem 0.6rem; font-size: 0.8rem; font-weight: 600; cursor: pointer; }
  .kchip small { color: var(--muted); font-weight: 500; font-size: 0.7rem; }
  .kchip.on { border-color: var(--accent); color: var(--text); background: color-mix(in srgb, var(--accent) 14%, transparent); }
  .kchip :global(svg) { align-self: center; color: var(--accent); }
  .rn { font-family: var(--font-display); font-weight: 800; font-size: 0.78rem; opacity: 0.5; }
  .btn.on .rn { opacity: 1; color: var(--accent); }

  .chips { display: flex; flex-wrap: wrap; gap: 0.45rem; align-items: stretch; }
  .jchip { display: inline-flex; align-items: center; border-radius: 14px; background: color-mix(in srgb, var(--c) 12%, var(--surface-2));
    border: 1px solid color-mix(in srgb, var(--c) 40%, var(--border)); transition: border-color 0.15s, box-shadow 0.2s, transform 0.15s var(--ease); }
  .jchip.hf-x { --c: var(--border-strong); }
  .jchip .main { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 0; min-width: 3.2rem; min-height: 44px; padding: 0.25rem 0.7rem; border: 0; background: transparent; color: inherit; cursor: pointer; }
  .jchip b { font-family: var(--font-display); font-size: 1.15rem; line-height: 1.1; }
  .jchip small { font-size: 0.68rem; font-weight: 700; color: var(--c); }
  .jchip.sel { border-color: var(--accent); box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent) 25%, transparent); }
  .jchip.playing { transform: translateY(-2px); border-color: var(--c); box-shadow: 0 6px 18px -8px var(--c); }
  .tools { display: inline-flex; padding-right: 0.25rem; }
  .tools button { width: 30px; height: 36px; border: 0; background: transparent; color: var(--text-2); cursor: pointer; border-radius: 8px; display: grid; place-items: center; }
  .tools button:hover:not(:disabled) { background: var(--surface-3); color: var(--text); }
  .tools button:disabled { opacity: 0.3; }

  .add { display: flex; gap: 0.3rem; align-items: center; flex: 0 1 11rem; min-width: 8rem; }
  .add.wide { flex: 1 1 100%; max-width: 30rem; }
  .add input { height: 44px; font-size: 1rem; }
  .add input.bad { border-color: var(--brand-1); }
  .add .btn { height: 44px; width: 44px; padding: 0; justify-content: center; }
  .cad { display: flex; gap: 0.35rem; flex-wrap: wrap; }
  .cad .badge { cursor: help; }
  .hint { margin: 0; font-size: 0.88rem; }
  @media (max-width: 600px) { .jam { padding: 0.85rem; } .add { flex: 1 1 8rem; } }
</style>
