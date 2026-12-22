/* GBM LIVE — real-time motion graphics engine (prototype).
   Data-driven intros rendered on a 1920×1080 canvas with DOM typography on top (for crisp Latin + Arabic shaping).
   Production plan: same templates authored in Remotion for pre-rendered MP4s of the complex cinematic sequences;
   these lightweight real-time versions stay as the on-device fallback. */
(function (global) {
  'use strict';
  const W = 1920, H = 1080;
  const ease = t => t < 0 ? 0 : t > 1 ? 1 : 1 - Math.pow(1 - t, 3);
  const easeIO = t => t < 0 ? 0 : t > 1 ? 1 : t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const seg = (t, a, b) => clamp((t - a) / (b - a), 0, 1);

  // deterministic pseudo-random
  function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

  const sphere = (() => { const pts = [], n = 900, g = Math.PI * (3 - Math.sqrt(5)); for (let i = 0; i < n; i++) { const y = 1 - (i / (n - 1)) * 2, r = Math.sqrt(1 - y * y), th = g * i; pts.push([Math.cos(th) * r, y, Math.sin(th) * r]); } return pts; })();
  const parts = (() => { const r = rng(7), a = []; for (let i = 0; i < 260; i++) a.push({ x: r() * 2 - 1, y: r() * 2 - 1, z: r(), s: r() }); return a; })();

  function bg(ctx, c1, c2, cx, cy) {
    const g = ctx.createRadialGradient(cx || W / 2, cy || H / 2, 50, W / 2, H / 2, W * .75);
    g.addColorStop(0, c1); g.addColorStop(1, c2); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
  function globe(ctx, t, cx, cy, R, col, alpha) {
    const rot = t * .35, tilt = .35;
    for (const p of sphere) {
      let [x, y, z] = p;
      const x1 = x * Math.cos(rot) - z * Math.sin(rot), z1 = x * Math.sin(rot) + z * Math.cos(rot);
      const y2 = y * Math.cos(tilt) - z1 * Math.sin(tilt), z2 = y * Math.sin(tilt) + z1 * Math.cos(tilt);
      const d = (z2 + 1.6) / 2.6; const a = alpha * (z2 > 0 ? .9 : .18);
      ctx.fillStyle = col.replace('A', a.toFixed(3));
      ctx.fillRect(cx + x1 * R, cy + y2 * R, 2.4 * d, 2.4 * d);
    }
    ctx.strokeStyle = col.replace('A', (alpha * .35).toFixed(3)); ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.ellipse(cx, cy, R * 1.25, R * .32, -.2, 0, Math.PI * 2); ctx.stroke();
  }
  function waves(ctx, t, colA, colB, yBase, amp, n, alpha) {
    for (let k = 0; k < n; k++) {
      ctx.beginPath();
      const ph = t * 1.4 + k * .35;
      for (let x = -20; x <= W + 20; x += 16) {
        const y = yBase + Math.sin(x * .0032 + ph) * amp * (1 + k * .05) + Math.sin(x * .0011 - ph * .6) * amp * .6 + k * 9;
        x < 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      ctx.strokeStyle = (k % 2 ? colA : colB).replace('A', (alpha * (1 - k / n) * .9).toFixed(3));
      ctx.lineWidth = 1.6; ctx.stroke();
    }
  }
  function particles(ctx, t, col, speed, alpha) {
    for (const p of parts) {
      let z = (p.z - t * speed * .12) % 1; if (z < 0) z += 1;
      const sc = 1 / (z * 2.2 + .15); const x = W / 2 + p.x * W * .35 * sc, y = H / 2 + p.y * H * .35 * sc;
      if (x < 0 || x > W || y < 0 || y > H) continue;
      const a = alpha * (1 - z) * (.4 + p.s * .6); ctx.fillStyle = col.replace('A', a.toFixed(3));
      const s = 1.2 + sc * 1.1; ctx.fillRect(x, y, s, s);
    }
  }
  function streak(ctx, t, y, col, alpha) {
    const x = -600 + ((t * 1400) % (W + 1200));
    const g = ctx.createLinearGradient(x - 500, 0, x, 0); g.addColorStop(0, col.replace('A', 0)); g.addColorStop(1, col.replace('A', alpha));
    ctx.fillStyle = g; ctx.fillRect(x - 500, y, 500, 2);
  }
  // GBM signature: halftone dotted wave (as in GBM's own broadcast graphics)
  function dotwave(ctx, t, alpha, yBase, amp) {
    const step = 18, rows = 26;
    for (let x = -step; x < W + step; x += step) {
      const u = x / W;
      for (let k = 0; k < rows; k++) {
        const v = k / (rows - 1);
        const y = (yBase || H * .52) + Math.sin(u * 5.2 + t * .7 + v * 1.4) * (amp || 130) * (0.55 + u * .6) - u * 160 + (v - .5) * 200 * (0.6 + Math.sin(u * 3 + t * .4) * .25);
        const r = Math.max(0, Math.sin(v * Math.PI) * (2.8 + Math.sin(u * 7 + t) * 1.2));
        if (r < .3) continue;
        const g = Math.round(180 + 60 * u), b = Math.round(220 - 140 * u), rr = Math.round(60 + 50 * u);
        ctx.fillStyle = `rgba(${rr},${g},${b},${(alpha * (0.35 + v * .5)).toFixed(3)})`;
        ctx.beginPath(); ctx.arc(x + (k % 2) * step / 2, y, r, 0, 6.283); ctx.fill();
      }
    }
  }
  function brandBg(ctx) {
    const g = ctx.createLinearGradient(0, 0, W * .25, H); g.addColorStop(0, '#2B3B93'); g.addColorStop(.55, '#237C76'); g.addColorStop(1, '#4FBF55');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
  // Deep navy version for idents and the closing slide, so the green GBM logo stands out.
  function brandDarkBg(ctx) {
    const g = ctx.createLinearGradient(0, 0, W * .3, H); g.addColorStop(0, '#0B1A4A'); g.addColorStop(.6, '#132A6E'); g.addColorStop(1, '#0A1640');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    const r = ctx.createRadialGradient(W * .5, H * .45, 0, W * .5, H * .45, W * .45); r.addColorStop(0, 'rgba(43,59,147,.55)'); r.addColorStop(1, 'rgba(43,59,147,0)');
    ctx.fillStyle = r; ctx.fillRect(0, 0, W, H);
  }
  function rings(ctx, t, cx, cy, col, alpha) {
    for (let i = 0; i < 5; i++) {
      const R = 160 + i * 95, rot = t * (i % 2 ? -.6 : .45) * (1 + i * .1);
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(rot);
      ctx.strokeStyle = col.replace('A', (alpha * (.55 - i * .08)).toFixed(3)); ctx.lineWidth = i === 1 ? 6 : 2;
      ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * (1.1 + i * .15)); ctx.stroke();
      for (let k = 0; k < 48; k++) { if (k % 3) continue; const a = k / 48 * Math.PI * 2; ctx.beginPath(); ctx.moveTo(Math.cos(a) * (R + 8), Math.sin(a) * (R + 8)); ctx.lineTo(Math.cos(a) * (R + 22), Math.sin(a) * (R + 22)); ctx.stroke(); }
      ctx.restore();
    }
  }
  function network(ctx, t, col, alpha) {
    const r = rng(42); const nodes = [];
    for (let i = 0; i < 60; i++) nodes.push([r() * W, r() * H, r()]);
    ctx.lineWidth = 1;
    for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {
      const a = nodes[i], b = nodes[j]; const ax = a[0] + Math.sin(t + a[2] * 6) * 20, ay = a[1] + Math.cos(t + a[2] * 6) * 20, bx = b[0] + Math.sin(t + b[2] * 6) * 20, by = b[1] + Math.cos(t + b[2] * 6) * 20;
      const d = Math.hypot(ax - bx, ay - by); if (d > 260) continue;
      ctx.strokeStyle = col.replace('A', (alpha * (1 - d / 260) * .5).toFixed(3)); ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
    }
    for (const n of nodes) { ctx.fillStyle = col.replace('A', alpha.toFixed(3)); ctx.beginPath(); ctx.arc(n[0] + Math.sin(t + n[2] * 6) * 20, n[1] + Math.cos(t + n[2] * 6) * 20, 3 + n[2] * 3, 0, 7); ctx.fill(); }
  }
  function starPattern(ctx, t, col, reveal) {
    const s = 120; ctx.lineWidth = 1.4;
    for (let y = -s; y < H + s; y += s) for (let x = -s; x < W + s; x += s) {
      const d = Math.hypot(x - W / 2, y - H / 2) / (W * .7); const a = clamp((reveal - d) * 3, 0, 1); if (a <= 0) continue;
      ctx.strokeStyle = col.replace('A', (a * .28).toFixed(3));
      ctx.save(); ctx.translate(x + s / 2, y + s / 2); ctx.rotate(t * .05);
      for (let k = 0; k < 2; k++) { ctx.rotate(Math.PI / 4); ctx.strokeRect(-s * .3, -s * .3, s * .6, s * .6); }
      ctx.restore();
    }
  }
  function crescent(ctx, cx, cy, R, col, a) {
    ctx.save(); ctx.globalAlpha = a; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.clip();
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.arc(cx + R * .38, cy - R * .18, R * .86, 0, 7, true);
    ctx.fillStyle = col; ctx.shadowColor = 'rgba(255,214,120,.8)'; ctx.shadowBlur = 40; ctx.fill('evenodd'); ctx.restore();
  }
  // Qatar flag: maroon field, white hoist band with nine serrated points (ratio 11:28). Waving by column displacement.
  function qatarFlag(ctx, t, x0, y0, w, h, a) {
    const cols = 60; const cw = w / cols;
    ctx.save(); ctx.globalAlpha = a * .45; ctx.fillStyle = '#000'; ctx.filter = 'blur(18px)'; ctx.fillRect(x0 + 16, y0 + 24, w, h); ctx.restore();
    for (let i = 0; i < cols; i++) {
      const u = i / cols; const off = Math.sin(u * 6 - t * 3) * 14 * u; const shade = 1 - Math.cos(u * 6 - t * 3) * .12 * u;
      const x = x0 + i * cw; ctx.save(); ctx.beginPath(); ctx.rect(x - .5, y0 + off - 1, cw + 2, h + 2); ctx.clip();
      ctx.translate(0, off);
      ctx.fillStyle = `rgba(${Math.round(128 * shade)},${Math.round(16 * shade)},${Math.round(50 * shade)},${a})`; ctx.fillRect(x0, y0, w, h);
      ctx.fillStyle = `rgba(${Math.round(255 * shade)},${Math.round(255 * shade)},${Math.round(255 * shade)},${a})`;
      const base = x0 + w * (8 / 28) * .78, tip = x0 + w * (8 / 28) * 1.12, ph = h / 9;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(base, y0);
      for (let k = 0; k < 9; k++) { ctx.lineTo(tip, y0 + ph * (k + .5)); ctx.lineTo(base, y0 + ph * (k + 1)); }
      ctx.lineTo(x0, y0 + h); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }
  // Seasonal palette: background centre, background edge, accent (gold). The editor can change all three.
  const PAL = { seasonal: ['#123E4A', '#050B1E', '#E8C766'], ramadan: ['#2A2366', '#070A24', '#F2C14E'], eid: ['#0F5C57', '#03201F', '#E8C766'], iftar: ['#E0794A', '#2B1048', '#FFD27A'] };
  function pal(d, k) { const p = (d && d.palette) || {}; const D = PAL[k]; const ok = v => /^#[0-9a-f]{6}$/i.test(v || ''); return [ok(p.c1) ? p.c1 : D[0], ok(p.c2) ? p.c2 : D[1], ok(p.acc) ? p.acc : D[2]]; }
  function rgba(hex, a) { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`; }
  function stars(ctx, t, n, yMax, a) { const r = rng(7); for (let i = 0; i < n; i++) { const x = r() * W, y = r() * yMax, s = .6 + r() * 1.8, tw = .5 + .5 * Math.sin(t * (1 + r() * 2) + i); ctx.fillStyle = `rgba(255,250,230,${(.25 + .6 * tw) * a})`; ctx.beginPath(); ctx.arc(x, y, s, 0, 7); ctx.fill(); } }
  // Hanging lantern (fanous), drawn from its hook point
  function lantern(ctx, x, y, len, s, acc, glow, sway) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(sway);
    ctx.strokeStyle = rgba(acc, .55); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, len); ctx.stroke();
    ctx.translate(0, len);
    const g = ctx.createRadialGradient(0, s * 1.1, 2, 0, s * 1.1, s * 2.6); g.addColorStop(0, rgba(acc, .55 * glow)); g.addColorStop(1, rgba(acc, 0)); ctx.fillStyle = g; ctx.fillRect(-s * 2.6, -s * 1.5, s * 5.2, s * 5.2);
    ctx.fillStyle = rgba(acc, .95); ctx.beginPath(); ctx.moveTo(-s * .35, s * .25); ctx.lineTo(0, -s * .2); ctx.lineTo(s * .35, s * .25); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-s * .55, s * .3); ctx.lineTo(s * .55, s * .3); ctx.lineTo(s * .7, s * .7); ctx.lineTo(s * .55, s * 1.9); ctx.lineTo(-s * .55, s * 1.9); ctx.lineTo(-s * .7, s * .7); ctx.closePath();
    ctx.fillStyle = rgba('#FFE6A8', .35 + .35 * glow); ctx.fill(); ctx.strokeStyle = rgba(acc, .95); ctx.lineWidth = 2.2; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, s * .3); ctx.lineTo(0, s * 1.9); ctx.moveTo(-s * .62, s * .7); ctx.lineTo(s * .62, s * .7); ctx.stroke();
    ctx.fillStyle = rgba(acc, .95); ctx.beginPath(); ctx.moveTo(-s * .45, s * 1.9); ctx.lineTo(s * .45, s * 1.9); ctx.lineTo(0, s * 2.35); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  // Mosque and minaret skyline (stylised, original)
  function mosque(ctx, col, base) {
    ctx.fillStyle = col; const y = H - base;
    ctx.fillRect(0, y + 40, W, base);
    const dome = (cx, R, h) => { ctx.fillRect(cx - R, y + 40 - h, R * 2, h); ctx.beginPath(); ctx.ellipse(cx, y + 40 - h, R, R * 1.05, 0, Math.PI, 0); ctx.fill(); ctx.fillRect(cx - 2, y + 40 - h - R * 1.05 - 26, 4, 26); };
    const minaret = (cx, h) => { ctx.fillRect(cx - 14, y + 40 - h, 28, h); ctx.fillRect(cx - 20, y + 40 - h * .7, 40, 8); ctx.beginPath(); ctx.moveTo(cx - 14, y + 40 - h); ctx.lineTo(cx, y + 40 - h - 60); ctx.lineTo(cx + 14, y + 40 - h); ctx.fill(); };
    dome(W * .5, 150, 70); dome(W * .38, 70, 40); dome(W * .62, 70, 40); minaret(W * .3, 300); minaret(W * .7, 300); dome(W * .12, 60, 30); dome(W * .88, 60, 30); minaret(W * .04, 200); minaret(W * .96, 200);
  }
  function bursts(ctx, t, acc, spots, a) {
    spots.forEach(([x, y, off], i) => {
      const p = ((t * .35 + off) % 1); const R = 40 + p * 190; const al = (1 - p) * a;
      for (let k = 0; k < 18; k++) { const an = k / 18 * Math.PI * 2 + i; const px = x + Math.cos(an) * R, py = y + Math.sin(an) * R + p * p * 40; ctx.fillStyle = rgba(k % 3 ? acc : '#FFFFFF', al); ctx.beginPath(); ctx.arc(px, py, 5 * (1 - p * .5), 0, 7); ctx.fill(); }
    });
  }
  function curves(ctx, t, a, low) {
    const p = ease(t / 1.6);
    [['rgba(109,189,79,A)', 0], ['rgba(14,77,146,A)', 40], ['rgba(63,193,224,A)', 80]].forEach(([c, o], i) => {
      ctx.strokeStyle = c.replace('A', (a * .8).toFixed(3)); ctx.lineWidth = 6 - i * 1.5; ctx.beginPath();
      const L = W * p; for (let x = 0; x <= L; x += 12) { const y = low ? H * .93 - o * .6 + Math.sin(x * .0025 + t * .8 + i) * 26 - x * .035 : H * .78 - o + Math.sin(x * .0025 + t * .8 + i) * 50 - x * .12; x ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
      ctx.stroke();
    });
  }

  const TEMPLATES = {
    network(ctx, t, T, d) {
      const z = 1 + easeIO(t / T) * .12; ctx.save(); ctx.translate(W / 2, H / 2); ctx.scale(z, z); ctx.translate(-W / 2, -H / 2);
      bg(ctx, '#1F3A8A', '#050E26');
      waves(ctx, t, 'rgba(109,189,79,A)', 'rgba(63,193,224,A)', H * .7, 60, 14, ease(t / 1));
      globe(ctx, t, W / 2, H / 2, 330, 'rgba(120,200,255,A)', ease(t / 1.2));
      particles(ctx, t, 'rgba(200,240,255,A)', 1, .9);
      streak(ctx, t, H * .36, 'rgba(109,189,79,A)', .9); streak(ctx, t + .7, H * .64, 'rgba(63,193,224,A)', .7);
      ctx.restore();
    },
    branddark(ctx, t, T) {
      brandDarkBg(ctx); ctx.save(); ctx.globalAlpha = .55; dotwave(ctx, t, ease(t / 1.2)); ctx.restore();
    },
    brand(ctx, t, T) {
      brandBg(ctx); dotwave(ctx, t, ease(t / 1.2));
      const v = ctx.createLinearGradient(0, 0, 0, H); v.addColorStop(0, 'rgba(10,20,60,.25)'); v.addColorStop(.6, 'rgba(10,20,60,0)'); ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
    },
    tech(ctx, t, T, d) {
      bg(ctx, '#0D2C5A', '#030915', W * .3, H * .4);
      network(ctx, t, (d.accent || '#3FC1E0') === '#F2A900' ? 'rgba(242,169,0,A)' : 'rgba(63,193,224,A)', ease(t / .8) * .9);
      for (let i = 0; i < 26; i++) { const h = (Math.sin(i * 1.7 + t * 2) * .5 + .5) * 160 * ease(t / 1.2); ctx.fillStyle = `rgba(109,189,79,${.18 + (i % 3) * .1})`; ctx.fillRect(W * .62 + i * 26, H * .82 - h, 16, h); }
      particles(ctx, t, 'rgba(200,240,255,A)', 1.4, .7);
    },
    breaking(ctx, t, T) {
      bg(ctx, '#7A0E1C', '#0A0F24', W / 2, H / 2);
      rings(ctx, t, W / 2, H / 2, 'rgba(255,255,255,A)', ease(t / .6) * .8);
      for (let i = 0; i < 8; i++) { const y = H * .5 + (i - 4) * 70; const x = ((t * (900 + i * 80) + i * 300) % (W + 800)) - 400; ctx.fillStyle = `rgba(215,38,61,${.25 + (i % 2) * .2})`; ctx.fillRect(x, y, 380, 10); }
      // one controlled soft flash only (photosensitivity-safe: < 3 flashes/sec, low amplitude)
      const f = Math.max(0, 1 - Math.abs(t - .9) * 5) * .22; if (f > 0) { ctx.fillStyle = `rgba(255,255,255,${f})`; ctx.fillRect(0, 0, W, H); }
    },
    joiner(ctx, t, T) {
      bg(ctx, '#11406B', '#06142B', W * .3, H * .5);
      waves(ctx, t, 'rgba(109,189,79,A)', 'rgba(63,193,224,A)', H * .82, 40, 12, ease(t / 1));
      particles(ctx, t, 'rgba(255,255,255,A)', .5, .5);
      const p = ease((t - .5) / 1.1); ctx.strokeStyle = 'rgba(109,189,79,.95)'; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.arc(W * .3, H * .48, 250, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,.25)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(W * .3, H * .48, 275, 0, 7); ctx.stroke();
    },
    national(ctx, t, T, d) {
      bg(ctx, '#A01D44', '#3C0618', W / 2, H * .3);
      starPattern(ctx, t, 'rgba(255,255,255,A)', ease(t / 2) * 1.6);
      // Doha skyline silhouette (stylised, original)
      const r = rng(11); ctx.fillStyle = 'rgba(40,4,16,.85)'; let x = 0;
      while (x < W) { const w = 40 + r() * 70, h = 80 + r() * 260 * (Math.abs(x - W * .55) < 360 ? 1.6 : .7); ctx.fillRect(x, H - h, w - 6, h); if (r() > .7) { ctx.beginPath(); ctx.ellipse(x + w / 2 - 3, H - h, (w - 6) / 2, 30, 0, Math.PI, 0); ctx.fill(); } x += w; }
      if (d && d.scene) { qatarFlag(ctx, t, W - 360, H * .16, 300, 118, .9); } // small, top right: clear of the centred text
      else qatarFlag(ctx, t, W * .5 - 420 + (1 - ease(t / 1.4)) * 300, H * .14, 840, 330, ease(t / 1.2));
    },
    seasonal(ctx, t, T, d) {
      const [c1, c2, acc] = pal(d, 'seasonal');
      bg(ctx, c1, c2, W / 2, H * .3);
      starPattern(ctx, t, rgba(acc, 'A'), ease(t / 2.4) * 1.8);
      if (d && d.scene) crescent(ctx, W * .84, H * .62, 120, acc, 1); else crescent(ctx, W * .5, H * .3, 110, acc, ease((t - .6) / 1));
      for (let i = 0; i < 7; i++) { const x = W * (.12 + i * .127), y = H * .1 + Math.sin(t * 1.5 + i) * 8 + (i % 2) * 40; const a = ease((t - i * .12) / .8); const g = ctx.createRadialGradient(x, y + 120, 2, x, y + 120, 70); g.addColorStop(0, `rgba(255,214,120,${.8 * a})`); g.addColorStop(1, 'rgba(255,214,120,0)'); ctx.fillStyle = g; ctx.fillRect(x - 70, y + 50, 140, 140); ctx.strokeStyle = rgba(acc, .6 * a); ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, y + 80); ctx.stroke(); }
    },
    ramadan(ctx, t, T, d) {
      const [c1, c2, acc] = pal(d, 'ramadan'); const sc = d && d.scene;
      bg(ctx, c1, c2, W / 2, H * .25);
      stars(ctx, t, 140, H * .7, ease(t / 1.5));
      starPattern(ctx, t, rgba(acc, 'A'), ease(t / 2.4) * 1.1);
      crescent(ctx, sc ? W * .86 : W * .5, sc ? H * .2 : H * .26, sc ? 90 : 120, acc, sc ? 1 : ease((t - .5) / 1));
      const L = sc ? [[.06, 120], [.14, 220], [.22, 90], [.78, 110], [.94, 200]] : [[.08, 160], [.18, 260], [.28, 120], [.72, 140], [.82, 250], [.92, 170]];
      L.forEach(([fx, len], i) => lantern(ctx, W * fx, 0, len * (sc ? 1 : ease((t - i * .1) / 1)), sc ? 34 : 42, acc, .7 + .3 * Math.sin(t * 2 + i), Math.sin(t * .9 + i) * .05));
      mosque(ctx, rgba(c2, .92), sc ? 120 : 170);
    },
    eid(ctx, t, T, d) {
      const [c1, c2, acc] = pal(d, 'eid'); const sc = d && d.scene;
      bg(ctx, c1, c2, W / 2, H * .4);
      starPattern(ctx, t, rgba(acc, 'A'), ease(t / 2) * 1.6);
      stars(ctx, t, 90, H * .6, ease(t / 1.5));
      bursts(ctx, t, acc, sc ? [[W * .1, H * .22, 0], [W * .72, H * .16, .45], [W * .1, H * .72, .7], [W * .9, H * .7, .2]] : [[W * .2, H * .3, 0], [W * .8, H * .28, .35], [W * .5, H * .14, .7], [W * .12, H * .7, .5], [W * .9, H * .66, .15]], sc ? .9 : ease(t / 1));
      crescent(ctx, sc ? W * .87 : W * .5, sc ? H * .2 : H * .3, sc ? 85 : 110, acc, sc ? 1 : ease((t - .4) / 1));
      const v = ctx.createLinearGradient(0, H * .75, 0, H); v.addColorStop(0, rgba(c2, 0)); v.addColorStop(1, rgba(c2, .9)); ctx.fillStyle = v; ctx.fillRect(0, H * .75, W, H * .25);
    },
    iftar(ctx, t, T, d) {
      const [c1, c2, acc] = pal(d, 'iftar'); const sc = d && d.scene;
      const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, c2); g.addColorStop(.62, c1); g.addColorStop(1, c2); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      const sun = ctx.createRadialGradient(W * .5, H * .78, 10, W * .5, H * .78, 520); sun.addColorStop(0, rgba(acc, .65)); sun.addColorStop(1, rgba(acc, 0)); ctx.fillStyle = sun; ctx.fillRect(0, 0, W, H);
      stars(ctx, t, 80, H * .4, ease(t / 1.5));
      crescent(ctx, sc ? W * .85 : W * .5, sc ? H * .18 : H * .24, sc ? 80 : 110, acc, sc ? 1 : ease((t - .5) / 1));
      [[.8, .55, 30], [.86, .75, 22], [.92, .95, 16]].forEach(([y0, sh, amp], i) => { ctx.fillStyle = rgba(c2, sh); ctx.beginPath(); ctx.moveTo(0, H); for (let x = 0; x <= W; x += 20) ctx.lineTo(x, H * y0 + Math.sin(x * .002 + i * 2 + t * .1) * amp + Math.sin(x * .0007 + i) * amp * 2); ctx.lineTo(W, H); ctx.closePath(); ctx.fill(); });
      mosque(ctx, rgba(c2, .7), sc ? 60 : 90);
    },
    executive(ctx, t, T, d) {
      const z = 1 + t / T * .06; ctx.save(); ctx.translate(W / 2, H / 2); ctx.scale(z, z); ctx.translate(-W / 2, -H / 2);
      bg(ctx, '#23324F', '#070D1C', W * .7, H * .4);
      const r = rng(3); for (let i = 0; i < 40; i++) { const x = r() * W, y = r() * H, R = 20 + r() * 70; const g = ctx.createRadialGradient(x, y, 0, x, y, R); g.addColorStop(0, `rgba(201,209,219,${.08 + r() * .06})`); g.addColorStop(1, 'rgba(201,209,219,0)'); ctx.fillStyle = g; ctx.fillRect(x - R, y - R, R * 2, R * 2); }
      ctx.fillStyle = 'rgba(201,209,219,.08)'; for (let i = 0; i < 12; i++) ctx.fillRect(W * .55 + i * 70, 0, 2, H);
      ctx.restore();
      // behind live content the accent rule is laid out with the text (player.css .comp .rule), so it never crosses a line
      if (!(d && d.scene)) { ctx.fillStyle = 'rgba(109,189,79,.9)'; ctx.fillRect(W * .08, H * .62, 420 * ease((t - .6) / .8), 5); }
    },
    // bright office: daylight through tall windows, soft and quiet behind dark text
    execlight(ctx, t, T, d) {
      const g = ctx.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#FFFFFF'); g.addColorStop(.6, '#F1F4F8'); g.addColorStop(1, '#E3E9F1'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      const drift = Math.sin(t * .15) * 30;
      for (let i = 0; i < 7; i++) { const x = W * .3 + i * 210 + drift; const lg = ctx.createLinearGradient(x, 0, x + 170, 0); lg.addColorStop(0, 'rgba(255,255,255,0)'); lg.addColorStop(.5, 'rgba(255,255,255,.85)'); lg.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = lg; ctx.fillRect(x, 0, 170, H * .62); ctx.fillStyle = 'rgba(160,175,195,.18)'; ctx.fillRect(x + 168, 0, 6, H * .62); }
      for (let k = 0; k < 9; k++) { ctx.fillStyle = 'rgba(160,175,195,.07)'; ctx.fillRect(W * .3, 40 + k * 70, W * .7, 3); }
      ctx.fillStyle = 'rgba(150,165,185,.25)'; ctx.fillRect(0, H * .62, W, 4);
      const fl = ctx.createLinearGradient(0, H * .62, 0, H); fl.addColorStop(0, 'rgba(232,237,244,.9)'); fl.addColorStop(1, 'rgba(214,222,233,1)'); ctx.fillStyle = fl; ctx.fillRect(0, H * .62 + 4, W, H);
      const v = ctx.createRadialGradient(W * .3, H * .45, 100, W * .3, H * .45, W * .55); v.addColorStop(0, 'rgba(255,255,255,.75)'); v.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
    },
    minimal(ctx, t, T, d) {
      ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, W, H);
      curves(ctx, t, 1, d && d.scene); // behind live content the waves stay low, clear of names and titles
    },
    // Birthday: deep blue with slowly rising balloons and drifting confetti. Gentle motion, no flashing.
    birthday(ctx, t, T, o) {
      bg(ctx, '#1E2F7A', '#070F2E', W * .5, H * .4);
      const soft = o && o.scene ? .3 : 1; // behind text, balloons stay faint so the wishes stay readable
      const cols = ['#6DBD4F', '#3FC1E0', '#F2C14E', '#E86F8A', '#8FA3FF'];
      for (let i = 0; i < 14; i++) {
        const sx = ((i * 137) % 100) / 100, sp = 38 + (i % 5) * 9, r = 34 + (i % 4) * 10;
        const x = W * (.04 + sx * .92) + Math.sin(t * .8 + i) * 22, y = H + 140 - ((t * sp + i * 160) % (H + 320));
        ctx.globalAlpha = .82 * soft * ease(t / 1.2);
        ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, y + r * 1.2); ctx.quadraticCurveTo(x + 12, y + r * 2.2, x - 4, y + r * 3.4); ctx.stroke();
        const g = ctx.createRadialGradient(x - r * .35, y - r * .4, r * .1, x, y, r * 1.15); g.addColorStop(0, '#ffffff'); g.addColorStop(.25, cols[i % 5]); g.addColorStop(1, cols[i % 5]);
        ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, y, r, r * 1.2, 0, 0, Math.PI * 2); ctx.fill();
      }
      for (let i = 0; i < 70; i++) {
        const x = (i * 97 % W) + Math.sin(t + i) * 30, y = ((t * (40 + i % 7 * 8) + i * 53) % (H + 40)) - 20;
        ctx.globalAlpha = .55 * soft * ease(t / 1.5); ctx.fillStyle = cols[i % 5];
        ctx.save(); ctx.translate(x, y); ctx.rotate(t * (i % 2 ? 1 : -1) + i); ctx.fillRect(-6, -3, 12, 6); ctx.restore();
      }
      ctx.globalAlpha = 1;
    },
    ident(ctx, t, T) { TEMPLATES.network(ctx, t, T, {}); }
  };

  function logoHTML(light) {
    const logo = global.GBM_LOGO_URL;
    if (logo) return `<img class="gx-logoimg" src="${logo}" alt="GBM">`;
    return `<span class="gx-logo ${light ? 'light' : ''}"><b>GBM</b><i></i></span>`;
  }

  // Each template keeps its own design. A Title typed in Motion Graphics (or an announcement's teaser) replaces the
  // template's headline words, and a Description replaces or adds its second line. Empty fields keep the defaults.
  function fit(text, max, width, ratio) { const n = Math.max(1, String(text).length); return Math.round(Math.min(max, width / (n * (ratio || .6)))); }
  function overlayHTML(tpl, d) {
    const ar = d.lang === 'ar'; const title = (ar && d.titleAr) || d.title || ''; const cat = (ar && d.categoryAr) || d.category || '';
    const dir = ar ? 'rtl' : 'ltr';
    const T = (d.teaserTitle || '').trim(), X = (d.teaserText || '').trim();
    const line = (cls, txt, extra) => txt ? `<div class="${cls}" dir="auto"${extra ? ' ' + extra : ''}>${esc(txt)}</div>` : '';
    const portrait = `<div class="gx-portrait">${d.photo ? `<img src="${d.photo}">` : `<span>${esc(d.initials || '')}</span>`}</div>`;
    switch (tpl) {
      case 'birthday': return `<div class="gx gx-joiner gx-bday" dir="${dir}">${portrait}<div class="gx-jtext">${line('gx-kicker', T || (ar ? 'عيد ميلاد سعيد' : 'HAPPY BIRTHDAY'))}<div class="gx-name">${esc(d.personName || title)}</div>${line('gx-role', d.dobText || '')}${line('gx-dept', X)}</div>${logoHTML()}</div>`;
      case 'breaking': {
        let a = ar ? 'خبر' : 'BREAKING', b = ar ? 'عاجل' : 'NEWS';
        if (T) { const w = T.split(/\s+/); b = w.length > 1 ? w.pop() : ''; a = w.join(' '); }
        const big = fit(a.length > b.length ? a : b, 200, 1700, .66);
        return `<div class="gx gx-breaking" dir="${dir}"><div class="gx-bn1" dir="auto" style="font-size:${big}px">${esc(a)}</div>${b ? `<div class="gx-bn2" dir="auto" style="font-size:${big}px">${esc(b)}</div>` : ''}<div class="gx-bnline"></div>${line('gx-sub', X || title)}</div>`;
      }
      case 'joiner': return `<div class="gx gx-joiner" dir="${dir}">${portrait}<div class="gx-jtext">${line('gx-kicker', T || (ar ? 'مرحباً بك في عائلة جي بي إم' : 'WELCOME TO THE GBM FAMILY'))}<div class="gx-name">${esc(d.personName || title)}</div>${line('gx-role', d.personTitle || '')}${line('gx-dept', X || d.personDept || '')}</div>${logoHTML()}</div>`;
      case 'national': return `<div class="gx gx-national"><div class="gx-ar">اليوم الوطني لدولة قطر</div>${line('gx-en', T || d.title || 'Qatar National Day', `style="font-size:${fit(T || d.title || 'Qatar National Day', 120, 1700, .55)}px"`)}${line('gx-date', X || '18 · 12')}</div>`;
      case 'seasonal': case 'ramadan': case 'eid': case 'iftar': return `<div class="gx gx-seasonal">${line('gx-ar', T || d.titleAr || (tpl === 'eid' ? 'عيد مبارك' : 'رمضان كريم'))}${line('gx-en', X || d.title || (tpl === 'eid' ? 'Eid Mubarak' : 'Ramadan Kareem'))}</div>`;
      case 'executive': return `<div class="gx gx-exec" dir="${dir}">${line('gx-kicker', T || (ar ? 'رسالة الإدارة' : 'MESSAGE FROM MANAGEMENT'))}<div class="gx-name">${esc(d.personName || title)}</div>${line('gx-role', d.personTitle || '')}${line('gx-dept', X)}</div>`;
      case 'minimal': return `<div class="gx gx-minimal" dir="${dir}">${logoHTML(true)}${line('gx-cat', T || cat)}${line('gx-msub', X)}</div>`;
      case 'tech': return `<div class="gx gx-tech" dir="${dir}">${line('gx-kicker', T || (ar ? 'تسليط الضوء على التقنية' : 'TECHNOLOGY SPOTLIGHT'))}${line('gx-title', title)}${line('gx-sub', X || cat)}</div>`;
      default: {
        const live = T || 'LIVE'; const ls = live.length > 6 ? '.12em' : '.6em';
        return `<div class="gx gx-network" dir="${dir}">${logoHTML()}<div class="gx-live" dir="auto" style="letter-spacing:${ls};padding-left:${ls};font-size:${fit(live, 44, 1500, .9)}px">${esc(live)}</div><div class="gx-catbar"><span dir="auto">${esc(X || cat)}</span></div></div>`;
      }
    }
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

  /* play(container, template, data, seconds) → Promise resolved when finished. Returns {promise, stop}. */
  function play(el, tpl, data, seconds) {
    const T = Math.max(1, +seconds || 4);
    const wrap = document.createElement('div'); wrap.className = 'gx-wrap gx-t-' + tpl;
    wrap.style.setProperty('--gx-dur', T + 's');
    if (data && data.bgURL) { // editor-supplied teaser background; the motion graphic plays softly over it
      const m = document.createElement(data.bgKind === 'video' ? 'video' : 'img'); m.className = 'gx-bgmedia'; m.src = data.bgURL;
      if (data.bgKind === 'video') { m.muted = true; m.loop = true; m.autoplay = true; m.playsInline = true; m.play && m.play().catch(() => {}); }
      wrap.appendChild(m); wrap.classList.add('gx-hasbg');
    }
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H; wrap.appendChild(cv);
    const ov = document.createElement('div'); ov.className = 'gx-ov'; ov.innerHTML = overlayHTML(tpl, data || {}); wrap.appendChild(ov);
    el.appendChild(wrap);
    const ctx = cv.getContext('2d'); const fn = TEMPLATES[tpl] || TEMPLATES.network;
    let start = null, raf = 0, done; const promise = new Promise(r => (done = r));
    const reduce = global.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    function frame(ts) {
      if (start == null) start = ts; const t = (ts - start) / 1000;
      try { fn(ctx, reduce ? T * .6 : t, T, data || {}); } catch (e) { console.warn('intro frame error', e); }
      const out = seg(t, T - .45, T); if (out > 0) wrap.style.opacity = String(1 - out);
      if (t >= T) { cancelAnimationFrame(raf); wrap.remove(); done(); return; }
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
    return { promise, stop() { cancelAnimationFrame(raf); wrap.remove(); done(); } };
  }

  /* Our own teaser video, with optional title, text and GBM logo over it.
     cfg: { title, text, font, weight, titleSize, textSize, color, pos, align, band, logo: { on, pos, size }, whole, duration, sound } */
  const FONTS = { inter: 'Inter,"IBM Plex Sans Arabic",system-ui,sans-serif', arabic: '"IBM Plex Sans Arabic","Noto Sans Arabic",Inter,sans-serif', serif: 'Georgia,"Times New Roman","IBM Plex Sans Arabic",serif', impact: '"Arial Black","Helvetica Neue",Inter,"IBM Plex Sans Arabic",sans-serif' };
  const LOGO_W = { s: 160, m: 240, l: 360 };
  function playVideo(el, cfg, url, opts) {
    cfg = cfg || {}; opts = opts || {};
    const wrap = document.createElement('div'); wrap.className = 'gx-wrap gx-vid';
    const v = document.createElement('video'); v.className = 'gx-vidmedia'; v.src = url; v.playsInline = true; v.autoplay = true; v.preload = 'auto';
    v.muted = !(cfg.sound && !opts.muted); wrap.appendChild(v);
    const hasText = cfg.title || cfg.text;
    if (hasText) {
      const box = document.createElement('div'); box.className = `gx-vtext pos-${cfg.pos || 'bottom'} al-${cfg.align || 'center'}${cfg.band === 'band' ? ' band' : cfg.band === 'none' ? '' : ' shadow'}`;
      box.style.fontFamily = FONTS[cfg.font] || FONTS.inter; box.style.color = /^#[0-9a-f]{6}$/i.test(cfg.color || '') ? cfg.color : '#ffffff';
      box.innerHTML = (cfg.title ? `<div class="gx-vt" dir="auto" style="font-size:${Math.min(180, Math.max(24, +cfg.titleSize || 96))}px;font-weight:${cfg.weight === 'regular' ? 500 : 800}">${esc(cfg.title)}</div>` : '') + (cfg.text ? `<div class="gx-vd" dir="auto" style="font-size:${Math.min(96, Math.max(16, +cfg.textSize || 40))}px">${esc(cfg.text)}</div>` : '');
      wrap.appendChild(box);
    }
    const lg = cfg.logo || {};
    if (lg.on) { const im = document.createElement('img'); im.src = opts.logoURL || 'logo.svg'; im.alt = 'GBM'; im.className = 'gx-vlogo lp-' + (lg.pos || 'br'); im.style.width = (LOGO_W[lg.size] || LOGO_W.m) + 'px'; wrap.appendChild(im); }
    el.appendChild(wrap);
    let done, timer = 0, finished = false; const promise = new Promise(r => (done = r));
    const end = () => { if (finished) return; finished = true; clearTimeout(timer); wrap.classList.add('out'); setTimeout(() => { try { v.pause(); } catch (e) {} wrap.remove(); done(); }, 450); };
    const cap = Math.max(2, +cfg.duration || 6);
    const arm = () => { const d = isFinite(v.duration) && v.duration > 0 ? v.duration : cap; const secs = cfg.whole ? Math.min(d, 120) : Math.min(cap, d); clearTimeout(timer); timer = setTimeout(end, secs * 1000); };
    v.onloadedmetadata = arm; v.onended = end; v.onerror = () => { clearTimeout(timer); timer = setTimeout(end, 300); };
    timer = setTimeout(end, (cfg.whole ? 120 : cap) * 1000 + 4000); // safety net if the video never loads
    const p = v.play(); if (p && p.catch) p.catch(() => { v.muted = true; v.play().catch(() => {}); });
    return { promise, stop() { if (finished) return; finished = true; clearTimeout(timer); try { v.pause(); } catch (e) {} wrap.remove(); done(); }, video: v };
  }

  /* Ambient background loop for branded layouts and the fallback screen. */
  function ambient(el, kind) {
    const cv = document.createElement('canvas'); cv.width = W / 2; cv.height = H / 2; cv.className = 'gx-ambient'; el.appendChild(cv);
    const ctx = cv.getContext('2d'); ctx.scale(.5, .5); let raf, t0 = performance.now(), last = 0;
    function f(ts) {
      raf = requestAnimationFrame(f); if (ts - last < 66) return; last = ts; // ~15 fps is enough for a background
      const t = (ts - t0) / 1000;
      if (kind === 'light') { ctx.fillStyle = '#F6F8FB'; ctx.fillRect(0, 0, W, H); curves(ctx, 3 + t * .3, .35); }
      else { bg(ctx, '#0C2A52', '#040B1A'); waves(ctx, t * .4, 'rgba(109,189,79,A)', 'rgba(63,193,224,A)', H * .78, 50, 10, .55); particles(ctx, t * .3, 'rgba(200,240,255,A)', 1, .45); }
    }
    raf = requestAnimationFrame(f);
    return () => { cancelAnimationFrame(raf); cv.remove(); };
  }

  /* Looping full-frame scene (used as the living background of branded compositions). */
  function scene(el, tpl, fps, palette) {
    const fn = TEMPLATES[tpl] || TEMPLATES.network;
    const cv = document.createElement('canvas'); cv.width = W / 2; cv.height = H / 2; cv.className = 'scene'; el.appendChild(cv);
    const ctx = cv.getContext('2d'); ctx.scale(.5, .5); let raf, t0 = performance.now(), last = 0; const gap = 1000 / (fps || 24);
    function f(ts) { raf = requestAnimationFrame(f); if (ts - last < gap) return; last = ts; try { fn(ctx, 3.2 + (ts - t0) / 1000 * .5, 8, { scene: true, palette }); } catch (e) {} }
    raf = requestAnimationFrame(f);
    return () => { cancelAnimationFrame(raf); cv.remove(); };
  }

  global.GBMIntro = { play, playVideo, ambient, scene, esc, PAL, TEMPLATES: Object.keys(TEMPLATES) };
})(window);
