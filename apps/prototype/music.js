/* GBM LIVE background music.
 * Two sources:
 *  - "builtin": an original, calm corporate bed generated live with Web Audio (no audio file, no licence needed).
 *  - "tracks": music files GBM uploads to the media library (GBM must hold the licence for them).
 * The player dips or pauses the music while a video with its own sound plays, and during breaking news.
 */
(function (global) {
  'use strict';
  let meter = null, ctx = null, out = null, master = null, timer = 0, nextT = 0, step = 0, el = null, trackIdx = 0;
  let blocked = false, cfg = { mode: 'off', volume: 50, tracks: [] }, level = 1, playing = false, urlFor = null;
  const BPM = 88, EIGHTH = 60 / BPM / 2;
  const midi = n => 440 * Math.pow(2, (n - 69) / 12);
  // Original progression in D major, two sections that alternate every 16 bars.
  const SECTIONS = [
    [[50, [62, 66, 69, 73]], [45, [61, 64, 69, 73]], [47, [62, 66, 71, 74]], [43, [62, 67, 71, 74]]],   // D  A  Bm G
    [[47, [62, 66, 71, 74]], [43, [62, 67, 71, 74]], [50, [62, 66, 69, 73]], [45, [61, 64, 69, 76]]]    // Bm G  D  A
  ];
  const ARPS = [[0, 1, 2, 3, 2, 1, 2, 3], [0, 2, 1, 3, 0, 2, 3, 1], [3, 2, 1, 0, 1, 2, 3, 2]];

  function ensureCtx() {
    if (ctx) return ctx;
    const AC = global.AudioContext || global.webkitAudioContext; if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = 0;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 4; comp.attack.value = .01; comp.release.value = .25;
    master.connect(comp); comp.connect(ctx.destination); meter = ctx.createAnalyser(); meter.fftSize = 2048; comp.connect(meter);
    // small generated room reverb
    const len = ctx.sampleRate * 2.6, ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.4); }
    const rev = ctx.createConvolver(); rev.buffer = ir; const wet = ctx.createGain(); wet.gain.value = .28;
    out = ctx.createGain(); out.connect(master); out.connect(rev); rev.connect(wet); wet.connect(master);
    ['pointerdown', 'keydown', 'touchend', 'click'].forEach(e => global.addEventListener(e, () => { if (ctx.state !== 'running' && playing) ctx.resume().catch(() => {}); }, { passive: true }));
    return ctx;
  }
  function env(g, t, a, peak, d) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
  function pad(notes, t, dur) {
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1100; f.Q.value = .5;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(.05, t + 1.4); g.gain.setValueAtTime(.05, t + dur - .2); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 1.6);
    f.connect(g); g.connect(out);
    notes.forEach(n => [-7, 7].forEach(cents => { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = midi(n); o.detune.value = cents; o.connect(f); o.start(t); o.stop(t + dur + 1.8); }));
  }
  function pluck(n, t, vel) {
    const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = midi(n);
    const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = midi(n + 12);
    const g = ctx.createGain(); env(g, t, .008, .07 * vel, .55); const g2 = ctx.createGain(); g2.gain.value = .25;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2600;
    o.connect(g); o2.connect(g2); g2.connect(g); g.connect(f); f.connect(out);
    // dotted-eighth echo
    const dl = ctx.createDelay(1); dl.delayTime.value = EIGHTH * 1.5; const fb = ctx.createGain(); fb.gain.value = .3; const dg = ctx.createGain(); dg.gain.value = .35;
    f.connect(dl); dl.connect(fb); fb.connect(dl); dl.connect(dg); dg.connect(out);
    o.start(t); o2.start(t); o.stop(t + .7); o2.stop(t + .7);
    setTimeout(() => { try { dl.disconnect(); fb.disconnect(); } catch (e) {} }, (t - ctx.currentTime + 3) * 1000);
  }
  function bass(n, t, dur) { const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = midi(n - 12); const g = ctx.createGain(); env(g, t, .02, .16, dur); o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + .1); }
  function kick(t) { const o = ctx.createOscillator(); o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(42, t + .18); const g = ctx.createGain(); env(g, t, .004, .22, .28); o.connect(g); g.connect(master); o.start(t); o.stop(t + .35); }
  let noiseBuf = null;
  function tick(t, v) {
    if (!noiseBuf) { noiseBuf = ctx.createBuffer(1, ctx.sampleRate * .1, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const s = ctx.createBufferSource(); s.buffer = noiseBuf; const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 7500; const g = ctx.createGain(); env(g, t, .002, .025 * v, .05);
    s.connect(f); f.connect(g); g.connect(master); s.start(t); s.stop(t + .1);
  }
  function schedule() {
    while (nextT < ctx.currentTime + .4) {
      const bar = Math.floor(step / 8), e = step % 8, block = Math.floor(bar / 16);
      const sec = SECTIONS[block % 2], chord = sec[Math.floor(bar / 2) % 4], firstOfChord = bar % 2 === 0 && e === 0;
      const calm = bar % 16 >= 12; // a quieter 4 bars at the end of each block
      if (firstOfChord) pad(chord[1], nextT, EIGHTH * 16);
      if (e === 0 || e === 4) bass(chord[0], nextT, EIGHTH * 3.6);
      if (!calm || e % 2 === 0) { const arp = ARPS[block % ARPS.length]; pluck(chord[1][arp[e]] + (e >= 4 && block % 2 ? 12 : 0), nextT, e === 0 ? 1 : .75); }
      if (!calm && (e === 0 || e === 4) && bar % 16 >= 2) kick(nextT);
      if (!calm && e % 2 === 1) tick(nextT, e === 3 || e === 7 ? 1 : .6);
      nextT += EIGHTH; step++;
    }
  }
  function target() { return playing ? (cfg.volume / 100) * level : 0; }
  function applyLevel(fade) {
    const v = target();
    if (cfg.mode === 'builtin' && ctx) { master.gain.cancelScheduledValues(ctx.currentTime); master.gain.setTargetAtTime(v * 4, ctx.currentTime, fade || .6); }
    if (cfg.mode === 'tracks' && el) {
      const from = el.volume, to = Math.min(1, v), t0 = performance.now(), ms = (fade || .6) * 2500;
      clearInterval(el._fade); el._fade = setInterval(() => { const k = Math.min(1, (performance.now() - t0) / ms); el.volume = from + (to - from) * k; if (k >= 1) clearInterval(el._fade); }, 50);
      if (to === 0 && level === 0) setTimeout(() => { if (level === 0) el.pause(); }, ms); else if (el.paused) el.play().catch(() => {});
    }
  }
  async function playTrack() {
    if (!cfg.tracks.length || !urlFor) return;
    const t = cfg.tracks[trackIdx % cfg.tracks.length]; const u = await urlFor(t); if (!u) return;
    if (!el) { el = new Audio(); el.preload = 'auto'; el.onended = () => { trackIdx++; playTrack(); }; el.onerror = () => { trackIdx++; if (cfg.tracks.length > 1) setTimeout(playTrack, 1000); }; }
    el.src = u; el.volume = 0; blocked = false; try { await el.play(); } catch (e) { blocked = true; const go = () => { el.play().then(() => { blocked = false; }).catch(() => {}); }; ['pointerdown', 'keydown', 'touchend', 'click'].forEach(ev => global.addEventListener(ev, go, { once: true })); }
    applyLevel(1.5);
  }
  function stopAll() {
    playing = false;
    if (timer) { clearInterval(timer); timer = 0; }
    if (ctx) { master.gain.cancelScheduledValues(ctx.currentTime); master.gain.setTargetAtTime(0, ctx.currentTime, .3); }
    if (el) { el.pause(); el.removeAttribute('src'); }
  }
  const api = {
    // settings.music = { mode: 'off'|'builtin'|'tracks', volume: 0..100, tracks: [mediaRef] }
    configure(music, mediaURL) {
      const next = Object.assign({ mode: 'off', volume: 50, tracks: [] }, music || {});
      urlFor = mediaURL || urlFor;
      const same = next.mode === cfg.mode && JSON.stringify((next.tracks || []).map(t => t.id)) === JSON.stringify((cfg.tracks || []).map(t => t.id));
      cfg = next;
      if (same && playing) return applyLevel();
      stopAll(); if (cfg.mode === 'off') return;
      playing = true;
      if (cfg.mode === 'builtin') { if (!ensureCtx()) return; ctx.resume().catch(() => {}); nextT = ctx.currentTime + .1; step = 0; timer = setInterval(schedule, 100); schedule(); applyLevel(1.5); }
      else if (cfg.mode === 'tracks') { trackIdx = 0; playTrack(); }
    },
    // 1 = full music level, 0.2 = dipped under a video, 0 = paused
    setLevel(l, fade) { if (l === level) return; level = l; applyLevel(fade); },
    stop: stopAll,
    // loudness of what is playing right now, in dBFS (-100 = silence); for diagnostics
    loudness() { if (cfg.mode === 'tracks') return el && !el.paused ? 0 : -100; if (!meter) return -100; const d = new Float32Array(meter.fftSize); meter.getFloatTimeDomainData(d); let s = 0; for (const x of d) s += x * x; const r = Math.sqrt(s / d.length); return r ? Math.round(20 * Math.log10(r)) : -100; },
    get state() { return { mode: cfg.mode, playing, level, suspended: playing && level > 0 && ((cfg.mode === 'builtin' && !!ctx && ctx.state !== 'running') || (cfg.mode === 'tracks' && blocked)) }; }
  };
  global.GBMMusic = api;
})(window);
