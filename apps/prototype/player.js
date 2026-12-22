/* GBM LIVE — broadcast player (web player; same playback model as the Android TV app). */
(function () {
  'use strict';
  const $ = s => document.querySelector(s);
  const esc = GBMIntro.esc;
  const P = new URLSearchParams(location.search + '&' + location.hash.slice(1));
  const SCREEN = (GBM.remote.on && (GBM.remote.kind === 'tv' || GBM.remote.kind === 'share') && GBM.remote.tv) ? GBM.remote.tv.id : (P.get('screen') || 'reception');
  const PREVIEW = P.get('preview');           // play a single announcement in a loop
  const WIZ = PREVIEW === '_wiz';             // the editor's live preview: the draft arrives by postMessage, nothing is saved
  let wizDraft = null, wizIntro = false;
  const FORCE_CONCEPT = P.get('concept');
  const EMBED = P.has('embed');
  const TEST = P.has('test');
  // Dashboard frames (Live broadcast, home) stay silent until someone asks for sound: the 🔊 button, or double-click for full screen.
  const EMBED_SOUND = EMBED && !PREVIEW && !P.has('intro') && !P.has('muted');
  let soundOn = false, soundByBtn = false;           // test player opened from the dashboard: like a TV, but not counted as one
  let state = GBM.load();
  let idx = 0, lastCat = null, cur = null, curIntro = null, stopScene = null, generation = 0;
  let interrupt = null; const newInterrupt = () => { let r; const p = new Promise(x => (r = x)); p.fire = r; return p; };
  interrupt = newInterrupt();

  /* ---------- scaling 1920×1080 → viewport ---------- */
  function fit() { const s = Math.min(innerWidth / 1920, innerHeight / 1080); const st = $('#stage'); st.style.transform = `translate(${(innerWidth - 1920 * s) / 2}px,${(innerHeight - 1080 * s) / 2}px) scale(${s})`; }
  addEventListener('resize', fit); fit();
  let mv; addEventListener('mousemove', () => { document.body.classList.add('cursor'); clearTimeout(mv); mv = setTimeout(() => document.body.classList.remove('cursor'), 2500); });

  function screenCfg() { const sc = state.screens.find(s => s.id === SCREEN) || { id: SCREEN, name: 'Preview', playlist: 'main', concept: state.settings.defaultConcept, lang: 'en' }; return P.get('playlist') ? Object.assign({}, sc, { playlist: P.get('playlist') }) : sc; }
  function concept() { return (WIZ && document.body.dataset.force) || FORCE_CONCEPT || screenCfg().concept || 'network'; }
  function lang() { return P.get('lang') || screenCfg().lang || 'en'; }
  function applyConcept() {
    document.body.className = document.body.className.replace(/\bc-\w+/g, '').trim() + ' c-' + concept();
    document.documentElement.style.setProperty('--safe', state.settings.safeMargin ?? 3);
  }

  /* ---------- clock & top bar ---------- */
  function tickClock() {
    const now = new Date();
    $('#time').textContent = GBM.dohaTime(now).slice(0, 5);
    $('#date').textContent = GBM.dohaDate(now, lang() === 'ar' ? 'ar' : 'en') + ' · ' + GBM.hijriDate(now);
  }
  setInterval(tickClock, 1000); tickClock();
  function setMode(live) { const m = $('#mode'); m.className = 'mode' + (live ? ' live' : ''); m.querySelector('span').textContent = live ? 'LIVE' : 'SCHEDULED'; }

  /* ---------- ticker ---------- */
  let tickerSig = '';
  function buildTicker(alertText) {
    const tk = $('#ticker'); const msgs = alertText ? [{ text: alertText, priority: 'high' }, { text: alertText, priority: 'high' }] : state.ticker.filter(t => t.enabled !== false && !(t.end && Date.parse(t.end) < Date.now()) && !(t.start && Date.parse(t.start) > Date.now()));
    tk.classList.toggle('alert', !!alertText);
    tk.classList.toggle('hide', !alertText && (state.settings.tickerVisible === false || !msgs.length));
    const L = lang();
    const sig = JSON.stringify([msgs, L, state.settings.tickerSpeed, alertText]); if (sig === tickerSig) return; tickerSig = sig;
    $('#tklabel').textContent = alertText ? 'ALERT' : (L === 'ar' ? 'أخبار' : 'GBM NEWS');
    const item = t => { const useAr = (L === 'ar' || L === 'bi') && t.textAr; const txt = L === 'ar' && t.textAr ? t.textAr : t.text; return `<span class="tk-item ${t.priority === 'high' ? 'high' : ''}"><span ${L === 'ar' ? 'dir="rtl"' : ''}>${esc(txt)}</span>${L === 'bi' && useAr ? `<span class="tk-sep"></span><span dir="rtl" class="ar">${esc(t.textAr)}</span>` : ''}<span class="tk-sep"></span></span>`; };
    const html = msgs.map(item).join('');
    const tr = $('#tktrack'); tr.innerHTML = html + html; // doubled for seamless loop
    tr.getAnimations().forEach(a => a.cancel());
    requestAnimationFrame(() => {
      const w = tr.scrollWidth / 2; const speed = (state.settings.tickerSpeed || 90) * 1.6; // px/s at 1080p
      const rtl = L === 'ar';
      tr.style.left = rtl ? 'auto' : '0'; tr.style.right = rtl ? '0' : 'auto';
      tr.animate(rtl ? [{ transform: `translateX(0)` }, { transform: `translateX(${w}px)` }] : [{ transform: 'translateX(0)' }, { transform: `translateX(-${w}px)` }], { duration: (w / speed) * 1000, iterations: Infinity });
    });
  }

  /* ---------- QR ---------- */
  function qrSVG(url) { try { const q = qrcode(0, 'M'); q.addData(url); q.make(); return q.createSvgTag({ cellSize: 4, margin: 0, scalable: true }); } catch (e) { return ''; } }

  /* ---------- content rendering ---------- */
  function S_media(m) { return typeof m === 'object' ? m : ((state.media || []).find(x => x.id === m) || { id: m, kind: 'image' }); }
  function dobText(md) { const [m, d] = String(md).split('-').map(Number); if (!m || !d) return ''; return new Intl.DateTimeFormat(lang() === 'ar' ? 'ar-QA' : 'en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2000, m - 1, d))); }
  function sceneFor(a) {
    const c = a.category; const light = concept() === 'minimal' && a.layout !== 'fullscreen';
    if (a.type === 'ident') return 'branddark';
    if (a.bgDesign && GBM.BG_DESIGNS[a.bgDesign]) return a.bgDesign;
    if (c === 'birthday') return 'birthday';
    if (c === 'nationalday') return 'national'; if (c === 'eid') return 'eid'; if (c === 'ramadan') return 'ramadan'; if (c === 'breaking') return 'breaking';
    if (c === 'management' && execMode(a)) return execLight(a) ? 'execlight' : 'executive';
    if (light) return 'minimal';
    if (c === 'technology' || c === 'partner' || c === 'cyber') return 'tech'; if (c === 'management') return execLight(a) ? 'execlight' : 'executive';
    if (c === 'government' || c === 'safety') return 'network';
    return 'brand';
  }
  function T(a, k) { const L = lang(); return (L === 'ar' && a[k + 'Ar']) || a[k] || ''; }
  function countdownHTML(to) {
    const ms = Math.max(0, Date.parse(to) - Date.now()); const d = Math.floor(ms / 864e5), h = Math.floor(ms / 36e5) % 24, m = Math.floor(ms / 6e4) % 60, s = Math.floor(ms / 1e3) % 60;
    return [[d, 'days'], [h, 'hours'], [m, 'minutes'], [s, 'seconds']].map(([v, l]) => `<div><b>${String(v).padStart(2, '0')}</b><span>${l}</span></div>`).join('');
  }
  const isMsg = a => a.category === 'management';
  const bannerHTML = a => isMsg(a) && a.banner ? `<div class="mbanner"><img data-banner="${esc(a.banner)}" alt=""></div>` : '';
  const mdir = a => a.msgDir === 'rtl' ? 'dir="rtl" class="mtrack"' : a.msgDir === 'ltr' ? 'dir="ltr" class="mtrack"' : 'class="mtrack bidi"';
  const msgHTML = (a, cls) => a.description && a.type !== 'joiner' ? `<div class="mscroll ${cls || ''}"><div ${mdir(a)}>${esc(a.description)}</div></div>` : '';
  // Message from Management: label, headline, name and title on the left, large portrait on the right
  const execMode = a => isMsg(a) && !textHidden(a) && a.layout !== 'fullscreen' && (!GBM.mediaList(a).length || bgMode(a));
  const execLight = a => execMode(a) && !bgMode(a) && a.execTheme !== 'dark';
  function execHTML(a) {
    const cat = GBM.CATEGORIES[a.category] || GBM.CATEGORIES.corporate; const L = lang(); const p = a.person || {};
    const ar = L !== 'ar' ? [a.titleAr, a.subtitleAr].filter(Boolean).map((t, i) => `<div class="ex-ar ${i ? 'ar2' : ''}" dir="rtl">${esc(t)}</div>`).join('') : '';
    return `<div class="comp exec ${p.photoId ? 'hasph' : ''} in" dir="${L === 'ar' ? 'rtl' : 'ltr'}"><div class="ex-l">${bannerHTML(a)}${a.hideCat ? '' : `<div class="ex-tag">${esc(L === 'ar' ? cat.ar : cat.name)}</div>`}
      <h2 dir="auto">${esc(T(a, 'title'))}</h2>${T(a, 'subtitle') ? `<h3 dir="auto">${esc(T(a, 'subtitle'))}</h3>` : ''}${ar}
      ${p.name ? `<div class="ex-sig">${p.title ? `<span dir="auto">${esc(p.title)}</span><i></i>` : ''}<b dir="auto">${esc(p.name)}</b></div>` : ''}${msgHTML(a, 'ex-msg')}</div>
      ${p.photoId ? `<div class="ex-photo"><img data-exphoto="${esc(p.photoId)}" alt=""></div>` : ''}</div>`;
  }
  const bgMode = a => a.mediaMode === 'bg' && GBM.mediaList(a).length > 0;
  // Arabic lines for bilingual screens: headline and/or subtitle, whichever were filled in
  const arLines = (a, cls) => [a.titleAr ? `<div class="${cls}">${esc(a.titleAr)}</div>` : '', a.subtitleAr ? `<div class="${cls} ar2">${esc(a.subtitleAr)}</div>` : ''].join('');
  // long messages scroll up slowly: a pause to read the start, then up to the last line, timed to fit the announcement
  async function msgFx(a) {
    const $$ = s => [...document.querySelectorAll(s)];
    await Promise.all($$('img[data-exphoto]').map(async im => { const u = await GBM.mediaURL(im.dataset.exphoto); if (!u) return im.parentNode.remove(); im.src = u; }));
    await Promise.all($$('img[data-banner]').map(async im => { const u = await GBM.mediaURL(im.dataset.banner); if (!u) return im.parentNode.remove(); im.src = u; await new Promise(r => { im.onload = im.onerror = r; setTimeout(r, 3000); }); }));
    try { await document.fonts.ready; } catch (e) {}
    $$('.mscroll').forEach(box => { const tr = box.firstElementChild; if (!box.offsetParent) return; const over = tr.offsetHeight - box.clientHeight; box.classList.toggle('long', over > 4); if (over <= 4) return;
      const show = Math.max(8, +a.duration || 10); const dur = Math.max(4, Math.min(over / 22, show - 6));
      tr.style.setProperty('--mover', -over + 'px'); tr.style.animation = `mscroll ${dur.toFixed(1)}s linear 3s forwards`; });
  }
  function compHTML(a) {
    const cat = GBM.CATEGORIES[a.category] || GBM.CATEGORIES.corporate; const L = lang(); const dir = L === 'ar' ? 'rtl' : 'ltr';
    const arLine = (L === 'bi' || L === 'en') ? arLines(a, 'ar') : '';
    if (a.type === 'ident') return `<div class="comp center ident in"><span class="gx-logo"><b>GBM</b><i></i></span><div class="tag">${esc(T(a, 'subtitle'))}</div></div>`;
    if (a.type === 'birthday' && a.person) {
      return `<div class="comp joiner bday in" dir="${dir}"><div class="portrait" data-photo="1"><span>${esc(a.person.initials || '')}</span></div>
        <div class="who"><div class="kick">${L === 'ar' ? 'عيد ميلاد سعيد' : 'Happy Birthday'}</div><h2>${esc(a.person.name)}</h2><h3>${esc([a.person.title, a.person.dept].filter(Boolean).join(' · '))}</h3>${a.person.dob ? `<div class="bday-date">${esc(dobText(a.person.dob))}</div>` : ''}<div class="msg">${esc(a.description || '')}</div><div class="bday-from">${L === 'ar' ? 'من جميع زملائك في جي بي إم' : 'From all of us at GBM Qatar'}</div></div></div>`;
    }
    if (a.type === 'joiner' && a.person) {
      return `<div class="comp joiner in" dir="${dir}"><div class="portrait" data-photo="${esc(a.person.photo || '')}"><span>${esc(a.person.initials || a.person.name.split(' ').map(w => w[0]).join('').slice(0, 2))}</span></div>
        <div class="who"><div class="kick">${L === 'ar' ? 'مرحباً بك في عائلة جي بي إم' : 'Welcome to the GBM family'}</div><h2>${esc(a.person.name)}</h2><h3>${esc(a.person.title)} · ${esc(a.person.dept)}</h3><div class="msg">${esc(a.description || '')}</div></div></div>`;
    }
    if (a.type === 'countdown' || (a.countdownTo && Date.parse(a.countdownTo) > Date.now())) {
      return `<div class="comp in" dir="${dir}"><div class="kick">${esc(L === 'ar' ? cat.ar : cat.name)}</div><h2>${esc(T(a, 'title'))}</h2><h3>${esc(T(a, 'subtitle'))}</h3><div class="countdown" data-to="${esc(a.countdownTo || '')}">${countdownHTML(a.countdownTo)}</div></div>`;
    }
    if (a.type === 'visitor') return `<div class="comp center in"><div class="kick">${esc(a.title)}</div><h2>${esc((a.subtitle || '').split('·')[0])}</h2><h3>${esc((a.subtitle || '').split('·')[1] || '')}</h3><h3>${esc(a.description || '')}</h3></div>`;
    if (execMode(a)) return execHTML(a);
    const center = a.layout === 'fullscreen';
    const rule = sceneFor(a) === 'executive' ? '<i class="rule" aria-hidden="true"></i>' : '';
    return `<div class="comp ${center ? 'center' : ''} ${isMsg(a) && a.description && !center ? 'msg' : ''} in" dir="${dir}"><div class="mhead">${bannerHTML(a)}<div class="kick">${esc(L === 'ar' ? cat.ar : cat.name)}</div><h2>${esc(T(a, 'title'))}</h2>${T(a, 'subtitle') ? `<h3>${esc(T(a, 'subtitle'))}</h3>` : ''}${rule}${arLine}</div>${msgHTML(a)}</div>`;
  }

  const EMB = {
    shield: '<path d="M32 4 8 13v17c0 15 10 26 24 30 14-4 24-15 24-30V13z"/><path d="m22 32 7 7 14-15"/>',
    chip: '<rect x="16" y="16" width="32" height="32" rx="4"/><rect x="25" y="25" width="14" height="14"/><path d="M24 4v12M32 4v12M40 4v12M24 48v12M32 48v12M40 48v12M4 24h12M4 32h12M4 40h12M48 24h12M48 32h12M48 40h12"/>',
    globe: '<circle cx="32" cy="32" r="26"/><path d="M6 32h52M32 6c8 8 11 17 11 26s-3 18-11 26c-8-8-11-17-11-26S24 14 32 6z"/>',
    speaker: '<path d="M8 26v12h10l18 12V14L18 26z"/><path d="M44 22c4 3 6 6 6 10s-2 7-6 10M50 14c6 5 9 11 9 18s-3 13-9 18"/>',
    star: '<path d="m32 6 8 17 18 2-13 13 4 18-17-9-17 9 4-18L6 25l18-2z"/>',
    cal: '<rect x="8" y="12" width="48" height="44" rx="5"/><path d="M8 24h48M20 6v12M44 6v12"/>',
    cross: '<path d="M24 8h16v16h16v16H40v16H24V40H8V24h16z"/>'
  };
  function emblemHTML(a) {
    const cat = GBM.CATEGORIES[a.category] || GBM.CATEGORIES.corporate; const L = lang();
    const k = { cyber: 'shield', technology: 'chip', partner: 'globe', government: 'speaker', hr: 'speaker', recognition: 'star', events: 'cal', safety: 'cross' }[a.category] || 'globe';
    const inner = a.person ? `<span>${esc(a.person.initials || a.person.name.split(' ').map(w => w[0]).join('').slice(0, 2))}</span>` : `<svg viewBox="0 0 64 64">${EMB[k]}</svg>`;
    return `<div class="emblem in"><div class="em-ring" data-photo="${a.person && a.person.photoId ? 1 : ''}">${inner}</div>${a.person ? `<div class="em-name">${esc(a.person.name)}</div><div class="em-sub">${esc(a.person.title)}</div>` : `<div class="em-sub">${esc(L === 'ar' ? cat.ar : cat.name)}</div>`}</div>`;
  }

  // Title and description can be hidden when the item has media; the media then gets the whole screen.
  function textHidden(a) { return (a.hideText || a.lowerThird === false) && GBM.mediaList(a).length > 0; }
  function layoutClasses(a) { document.body.classList.toggle('full', a.layout === 'fullscreen' || execMode(a)); document.body.classList.toggle('exec', execMode(a)); document.body.classList.toggle('exec-light', execLight(a)); document.body.classList.toggle('notext', textHidden(a)); }
  // Several images: up to 3 side by side; more than 3 scroll right to left in a loop.
  const GAL_PXS = 37; // default scroll speed in pixels per second (1920-wide stage)
  async function renderGallery(v, urls, speed) {
    const many = urls.length > 3; v.classList.add('gallery');
    v.innerHTML = `<img class="media-bg" src="${urls[0]}" alt=""><div class="gal ${many ? 'run' : 'n' + urls.length}"><div class="gal-track">${(many ? urls.concat(urls) : urls).map(u => `<img src="${u}" alt="">`).join('')}</div></div>`;
    const els = [...v.querySelectorAll('.gal-track img')];
    await Promise.all(els.map(i => new Promise(r => { if (i.complete) return r(); i.onload = r; i.onerror = r; setTimeout(r, 4000); })));
    const bad = new Set(els.filter(i => !i.naturalWidth).map(i => i.getAttribute('src'))); els.forEach(i => { if (bad.has(i.getAttribute('src'))) i.remove(); });
    if (!v.querySelector('.gal-track img')) { v.innerHTML = ''; return null; }
    if (!many) return { videoEl: null };
    const track = v.querySelector('.gal-track'); const half = track.scrollWidth / 2; const secs = Math.max(8, half / (GAL_PXS * Math.min(3, Math.max(.25, +speed || 1))));
    track.style.setProperty('--run', (-half) + 'px'); track.style.animation = `galrun ${secs.toFixed(1)}s linear infinite`;
    return { videoEl: null, minSecs: Math.ceil(secs) };
  }

  let rvGen = 0;
  async function renderVisual(a) {
    const g = ++rvGen; const r = await renderVisual0(a); const v = $('#visual');
    if (g !== rvGen) return r; // a newer render started meanwhile
    if (bgMode(a) && !textHidden(a) && concept() === 'network' && v.querySelector('.media-fit, .gal')) {
      v.classList.add('bgtext'); v.insertAdjacentHTML('beforeend', '<div class="bgdim"></div>');
      const w = document.createElement('div'); w.innerHTML = compHTML(a); v.appendChild(w.firstElementChild);
    }
    return r;
  }
  async function renderVisual0(a) {
    const v = $('#visual'); if (stopScene) { stopScene(); stopScene = null; } v.innerHTML = ''; v.className = a.fit === 'cover' ? 'fit-cover' : '';
    layoutClasses(a);
    const items = GBM.mediaList(a); let videoEl = null;
    const imgs = items.filter(x => x.kind === 'image');
    if (imgs.length >= 2) {
      const urls = (await Promise.all(imgs.map(x => GBM.mediaURL(x)))).filter(Boolean);
      if (urls.length >= 2) { const g = await renderGallery(v, urls, a.galSpeed); if (g) return g; }
    }
    const m = items[0];
    if (m && (m.id || m.src)) {
      const url = await GBM.mediaURL(m);
      if (url && m.kind === 'image') {
        v.innerHTML = `<img class="media-bg" src="${url}" alt=""><img class="media-fit" src="${url}" alt="">`;
        const img = v.querySelector('.media-fit'); await new Promise(r => { img.onload = r; img.onerror = r; setTimeout(r, 3000); });
        if (img.naturalWidth && img.naturalHeight > img.naturalWidth * .9) v.classList.add('tall');
        if (!img.naturalWidth) { console.warn('image failed, using branded fallback'); v.innerHTML = ''; } else return { videoEl };
      } else if (url && m.kind === 'video') {
        v.innerHTML = `<video class="media-bg" muted playsinline loop src="${url}"></video><video class="media-fit" playsinline src="${url}"></video>`;
        videoEl = v.querySelector('.media-fit'); const bgv = v.querySelector('.media-bg');
        videoEl.muted = !state.settings.audio || P.has('muted') || (a.volume === 0) || (EMBED && !soundOn); videoEl.volume = (a.volume ?? 80) / 100;
        const ok = await new Promise(r => { videoEl.onloadeddata = () => r(true); videoEl.onerror = () => r(false); setTimeout(() => r(videoEl.readyState >= 2), 4000); });
        if (ok && videoEl.videoWidth && videoEl.videoHeight > videoEl.videoWidth * .9) v.classList.add('tall'); // phone-shaped video: centred with blurred fill
        if (ok) { try { await videoEl.play(); } catch (e) { videoEl.muted = true; try { await videoEl.play(); } catch (e2) {} } bgv.play().catch(() => {}); return { videoEl }; }
        console.warn('video failed, using branded fallback'); v.innerHTML = ''; videoEl = null;
      }
    }
    // Branded generated composition (no media, or media failed — never show a broken frame)
    stopScene = GBMIntro.scene(v, sceneFor(a), null, a.palette || null);
    const wrap = document.createElement('div'); wrap.innerHTML = compHTML(a); const comp = wrap.firstElementChild;
    const showComp = a.layout === 'fullscreen' || execMode(a) || concept() === 'network' || ['ident', 'joiner', 'countdown', 'visitor'].includes(a.type);
    if (showComp) v.appendChild(comp);
    else v.insertAdjacentHTML('beforeend', emblemHTML(a));
    const ph = v.querySelector('.portrait') || v.querySelector('.em-ring[data-photo="1"]');
    if (ph && a.person && a.person.photoId) { const u = await GBM.mediaURL(a.person.photoId); if (u) ph.innerHTML = `<img src="${u}" alt="">`; }
    return { videoEl };
  }

  function renderChrome(a, upcoming) {
    const cat = GBM.CATEGORIES[a.category] || GBM.CATEGORIES.corporate; const L = lang();
    const st = document.documentElement.style; st.setProperty('--cat', cat.color); st.setProperty('--acc', cat.accent === '#FFFFFF' ? '#fff' : cat.accent);
    $('#catchip').textContent = L === 'ar' ? cat.ar : cat.name; $('#catchip').style.visibility = a.category === 'channel' || a.hideCat ? 'hidden' : 'visible';
    layoutClasses(a);
    $('#top').style.opacity = a.brandingOff ? 0 : 1;
    $('#ticker').classList.toggle('itemoff', a.ticker === false);
    // lower third (concept 1)
    const l3 = $('#l3'); l3.classList.remove('on');
    const hasMedia = GBM.mediaList(a).length > 0;
    l3.classList.toggle('side', $('#visual').classList.contains('tall'));
    l3.classList.toggle('compact', $('#visual').classList.contains('gallery') || !!a.hideCat);
    const wantL3 = !textHidden(a) && !bgMode(a) && a.layout !== 'fullscreen' && concept() === 'network' && (hasMedia || !['ident', 'joiner', 'countdown', 'visitor'].includes(a.type)) && hasMedia;
    if (wantL3) {
      l3.innerHTML = `<div class="l3-cat">${esc(L === 'ar' ? cat.ar : cat.name)}</div><div class="l3-body" ${L === 'ar' ? 'dir="rtl"' : ''}><h1>${esc(T(a, 'title'))}</h1><p>${esc(T(a, 'subtitle'))}</p>${L !== 'ar' ? arLines(a, 'l3-ar') : ''}${a.description ? `<p class="l3-desc">${esc(a.description)}</p>` : ''}<div class="meta"><span>${esc(a.department || '')}</span><span>${esc(a.source || '')}</span><span>${GBM.dohaDate(new Date(a.publishedAt || a.createdAt), 'en')}</span></div></div>${a.qr ? `<div class="qr">${qrSVG(a.qr)}<small>Scan to learn more</small></div>` : ''}`;
      setTimeout(() => l3.classList.add('on'), 500);
    }
    // side panel (concepts 2 & 3)
    const pn = $('#panel');
    pn.classList.toggle('msg', isMsg(a));
    pn.innerHTML = `${bannerHTML(a)}${a.hideCat ? '' : `<div class="p-cat">${esc(L === 'ar' ? cat.ar : cat.name)}</div>`}<h1 ${L === 'ar' ? 'dir="rtl"' : ''}>${esc(T(a, 'title'))}</h1>${L !== 'ar' ? arLines(a, 'p-ar') : ''}<p ${L === 'ar' ? 'dir="rtl"' : ''}>${esc(T(a, 'subtitle'))}</p>${msgHTML(a)}
      <div class="p-meta">${esc([a.department, a.source].filter(Boolean).join(' · '))}</div>
      ${a.qr ? `<div class="p-qr">${qrSVG(a.qr)}<span>Scan to learn more</span></div>` : ''}
      <div class="p-next"><small>COMING UP</small><ul>${upcoming.slice(0, 3).map(n => `<li><i style="background:${(GBM.CATEGORIES[n.category] || {}).accent}"></i>${esc(n.title)}</li>`).join('')}</ul></div>`;
    $('#demo').style.display = a.demo ? 'block' : 'none';
  }

  function showUpNext(n) { if (!n || !state.settings.upNext || concept() !== 'network') return; $('#upnext div').textContent = n.title; $('#upnext').classList.add('on'); }
  function hideUpNext() { $('#upnext').classList.remove('on'); }

  /* ---------- waiting that can be interrupted ---------- */
  function wait(ms, myGen) { return new Promise(r => { const t = setTimeout(() => r('time'), ms); interrupt.then(() => { clearTimeout(t); r('int'); }); }); }

  /* ---------- override (Broadcast Now) ---------- */
  let ovShown = null;
  async function runOverride(o) {
    ovShown = o.id; setMode(true); if (global_music_ok()) GBMMusic.setLevel(0, .3);
    const ov = $('#override'); const L = lang();
    if (o.mode === 'scroll') { buildTicker(o.title + (o.message ? ' — ' + o.message : '')); return wait(2000); }
    if (o.intro !== false && !o._introDone) {
      const it = GBMIntro.play($('#stage'), 'breaking', { title: o.title, titleAr: o.titleAr, lang: L }, 3.5); o._introDone = true;
      await Promise.race([it.promise, interrupt.then(() => it.stop())]);
    }
    let img = ''; if (o.mediaId) { const u = await GBM.mediaURL(o.mediaId); if (u) img = `<img class="ov-img" src="${u}" alt="">`; }
    ov.innerHTML = `<div class="ov-in"><div class="ov-badge"><i></i>${o.priority === 'P0' ? 'EMERGENCY' : 'BREAKING NEWS'}</div><h2>${esc(o.title)}</h2>${o.titleAr ? `<div class="ar">${esc(o.titleAr)}</div>` : ''}${o.message ? `<p>${esc(o.message)}</p>` : ''}</div>${img}<div class="ov-bar"></div>`;
    ov.classList.add('on'); buildTicker(o.title);
    const bar = ov.querySelector('.ov-bar');
    const total = o.expiresAt ? Date.parse(o.expiresAt) - Date.parse(o.sentAt) : 0;
    if (total > 0) { const left = Date.parse(o.expiresAt) - Date.now(); bar.style.width = '100%'; bar.animate([{ transform: `scaleX(${left / total})` }, { transform: 'scaleX(0)' }], { duration: Math.max(0, left), fill: 'forwards' }); }
    if (o.audio && state.settings.audio) beep();
    const left = o.expiresAt ? Math.max(500, Date.parse(o.expiresAt) - Date.now()) : 3600e3;
    await wait(left);
  }
  function endOverride() { if (global_music_ok()) GBMMusic.setLevel(1, 1); $('#override').classList.remove('on'); ovShown = null; setMode(false); tickerSig = ''; buildTicker(); }
  function beep() { try { const c = new AudioContext(); [660, 880].forEach((f, i) => { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = f; g.gain.setValueAtTime(.0001, c.currentTime + i * .25); g.gain.exponentialRampToValueAtTime(.2, c.currentTime + i * .25 + .02); g.gain.exponentialRampToValueAtTime(.0001, c.currentTime + i * .25 + .22); o.connect(g).connect(c.destination); o.start(c.currentTime + i * .25); o.stop(c.currentTime + i * .25 + .25); }); } catch (e) {} }

  /* ---------- fallback (never a blank screen) ---------- */
  async function fallback(sec) {
    cur = null; $('#top').style.opacity = 1; $('#ticker').classList.remove('itemoff'); await renderVisual(GBM.ann({ id: '_fallback', category: 'channel', type: 'ident', title: 'GBM LIVE', subtitle: 'Stay Connected. Stay Informed.', layout: 'fullscreen', demo: false }));
    renderChrome({ category: 'channel', layout: 'fullscreen', title: '', demo: false }, []);
    await wait(sec * 1000);
  }

  /* ---------- intro gallery mode (?intro=template) ---------- */
  // A teaser template plays its GBM animation, or the video uploaded for it in Motion Graphics.
  async function startTeaser(tpl, tdef, data, seconds) {
    if (tdef && tdef.mode === 'video' && tdef.video) {
      const url = await GBM.mediaURL(tdef.video);
      if (url) {
        const cfg = Object.assign({}, tdef.vcfg || {}, { duration: tdef.duration || seconds }); const it = GBMIntro.playVideo($('#stage'), cfg, url, { muted: P.has('muted') || (EMBED && !soundOn) });
        if (cfg.sound && global_music_ok()) { GBMMusic.setLevel(0.2, true); it.promise.then(() => GBMMusic.setLevel(1, true)); } // keep music under the video's own sound
        return it;
      }
    }
    return GBMIntro.play($('#stage'), GBM.teaserBase(GBM.load().settings, tpl), data, seconds);
  }
  async function introLoop(tpl) {
    $('#boot').classList.add('gone'); $('#top').style.display = 'none'; $('#ticker').style.display = 'none'; $('#demo').style.display = 'none';
    const sample = { national: { title: 'Happy Qatar National Day' }, seasonal: { title: 'Ramadan Kareem', titleAr: 'رمضان كريم' }, ramadan: { title: 'Ramadan Kareem', titleAr: 'رمضان كريم' }, iftar: { title: 'Ramadan Kareem', titleAr: 'رمضان كريم' }, eid: { title: 'Eid Mubarak', titleAr: 'عيد مبارك' }, joiner: { personName: 'Layla Haddad', personTitle: 'Senior Cloud Architect', personDept: 'Cloud Solutions', initials: 'LH' }, executive: { personName: 'Demo Executive', personTitle: 'General Manager (sample)' }, breaking: { title: 'Fire drill at 11:00 today' }, tech: { title: 'Inside the AI-ready data centre', category: 'Technology News' } }[GBM.teaserBase(GBM.load().settings, tpl)] || { category: 'Corporate Announcement' };
    const base = GBM.teaserBase(GBM.load().settings, tpl);
    for (;;) {
      const tdef = ((GBM.load().settings || {}).motion || {})[tpl] || {}; const bgURL = tdef.bg ? await GBM.mediaURL(tdef.bg) : null;
      const it = await startTeaser(tpl, tdef, Object.assign({ lang: lang() }, base === 'birthday' ? { personName: 'Sara Ahmed (demo)', initials: 'SA', dobText: '17 December' } : sample, { teaserTitle: tdef.title, teaserText: tdef.text, bgURL, bgKind: tdef.bg && tdef.bg.kind }), tdef.duration || GBM.INTRO_DEFAULT_SEC[tpl] || 4); await it.promise; await new Promise(r => setTimeout(r, 600)); }
  }

  /* ---------- main loop ---------- */
  async function loop() {
    if (P.get('intro')) return introLoop(P.get('intro'));
    for (;;) {
      try {
        state = GBM.load(); applyConcept();
        const o = GBM.activeOverride(state, SCREEN);
        if (o && !PREVIEW) { await runOverride(o); continue; }
        if (ovShown) endOverride();
        buildTicker();
        const sc = screenCfg();
        let list = WIZ ? (wizDraft ? [wizDraft] : []) : PREVIEW ? state.announcements.filter(a => a.id === PREVIEW) : GBM.eligible(state, sc.playlist, Date.now(), SCREEN);
        if (!list.length) { if (WIZ) { await wait(60e3); continue; } await fallback(8); continue; }
        if (idx >= list.length) idx = 0;
        const a = list[idx]; const upcoming = list.slice(idx + 1).concat(list.slice(0, idx + 1)).filter(x => x.id !== a.id);
        cur = a; heartbeatNow(); if (TEST) testInfo(list, idx, a);
        const start = Date.now(); let status = 'completed';
        // 1. intro
        const mode = state.settings.introMode;
        const wantIntro = a.intro && a.intro.enabled && a.intro.template !== 'none' && (+a.intro.duration > 0) && (!WIZ || wizIntro) &&
          (WIZ || mode === 'always' || (mode === 'category' && a.category !== lastCat) || (mode === 'interval' && (Date.now() - (window._lastIntro || 0) > 5 * 60e3)));
        const cat = GBM.CATEGORIES[a.category] || {};
        const pre = renderVisual(a); // load media underneath the intro
        if (wantIntro) {
          window._lastIntro = Date.now();
          const ph = a.person && a.person.photoId ? await GBM.mediaURL(a.person.photoId) : null;
          const tdef = ((state.settings || {}).motion || {})[a.intro.template] || {};
          const bgm = a.intro.bg ? S_media(a.intro.bg) : tdef.bg || null; const bgURL = bgm ? await GBM.mediaURL(bgm) : null;
          curIntro = await startTeaser(a.intro.template, a.intro.bg || a.intro.title || a.intro.text ? null : tdef, { teaserTitle: a.intro.title || tdef.title, teaserText: a.intro.text || tdef.text, bgURL, bgKind: bgm && bgm.kind, dobText: a.person && a.person.dob ? dobText(a.person.dob) : '', title: a.title, titleAr: a.titleAr, subtitle: a.subtitle, category: cat.name, categoryAr: cat.ar, lang: lang(), personName: a.person && a.person.name, personTitle: a.person && a.person.title, personDept: a.person && a.person.dept, initials: a.person && a.person.initials, photo: ph, accent: cat.accent, palette: a.palette || null }, a.intro.duration);
          const r = await Promise.race([curIntro.promise.then(() => 'done'), interrupt.then(() => 'int')]);
          if (r === 'int') { curIntro.stop(); curIntro = null; status = 'interrupted'; logPlay(a, start, status); continue; }
          curIntro = null;
        }
        lastCat = a.category;
        // 2. content
        const { videoEl, minSecs } = await pre; renderChrome(a, upcoming); musicFor(a, videoEl); msgFx(a);
        let res;
        if (videoEl && a.playToEnd) {
          const dur = isFinite(videoEl.duration) ? videoEl.duration : a.duration;
          const remain = Math.max(1, dur - videoEl.currentTime);
          setTimeout(() => showUpNext(upcoming[0]), Math.max(0, remain - 5) * 1000);
          res = await Promise.race([new Promise(r => { videoEl.onended = () => r('time'); videoEl.onerror = () => r('error'); }), wait((remain + 3) * 1000)]);
        } else {
          if (videoEl) videoEl.loop = true;
          const ms = Math.max(+a.duration || 10, minSecs || 0) * 1000; // a scrolling gallery gets at least one full pass
          const un = setTimeout(() => showUpNext(upcoming[0]), Math.max(0, ms - 5000));
          // live countdown refresh
          const cd = setInterval(() => { const c = document.querySelector('.countdown[data-to]'); if (c && c.dataset.to) c.innerHTML = countdownHTML(c.dataset.to); }, 1000);
          res = await wait(ms); clearTimeout(un); clearInterval(cd);
        }
        hideUpNext();
        if (res === 'int') { status = 'interrupted'; logPlay(a, start, status); const s2 = GBM.load(); if (!GBM.activeOverride(s2, SCREEN)) { const still = !GBM.whyNot(s2.announcements.find(x => x.id === a.id), Date.now(), SCREEN); if (!still) idx++; } continue; }
        if (res === 'error') status = 'error';
        logPlay(a, start, status);
        idx++;
      } catch (e) {
        console.error('playback error — switching to fallback', e); idx++;
        try { await fallback(5); } catch (e2) {}
      }
    }
  }
  function logPlay(a, start, status) {
    if (PREVIEW || EMBED || TEST) return;
    GBM.logPlay({ ann: a.id, title: a.title, screen: SCREEN, start: new Date(start).toISOString(), end: new Date().toISOString(), secs: Math.round((Date.now() - start) / 100) / 10, status });
  }

  // Test player: a small label that says which published copy is playing and where in the order it is.
  let testPubAt = TEST ? GBM.remote.publishedAt : null, testNote = '';
  function testInfo(list, i, a) {
    let el = $('#testinfo'); if (!el) { el = document.createElement('div'); el.id = 'testinfo'; document.body.appendChild(el); }
    const at = GBM.remote.publishedAt ? GBM.dohaDate(new Date(GBM.remote.publishedAt), 'en') + ' ' + new Date(GBM.remote.publishedAt).toLocaleTimeString('en-GB', { timeZone: 'Asia/Qatar', hour: '2-digit', minute: '2-digit' }) : '';
    el.innerHTML = `<b>TEST</b> ${testNote ? `<span class="tn">${esc(testNote)}</span> · ` : ''}Published ${esc(at)} · <b>${i + 1} of ${list.length}</b> · ${esc(a.title || 'Untitled')}`;
    testNote = '';
  }
  /* ---------- heartbeat / acks / live updates ---------- */
  function heartbeatNow() {
    if (PREVIEW || EMBED || TEST) return;
    const o = GBM.activeOverride(state, SCREEN);
    GBM.heartbeat(SCREEN, { now: cur ? cur.title : (o ? o.title : 'Fallback'), ann: cur && cur.id, playlist: screenCfg().playlist, concept: concept(), app: 'web-player 0.1 (prototype)', res: `${screen.width}×${screen.height}`, online: navigator.onLine, ack: ovShown || (o && o.id) || null });
  }
  setInterval(heartbeatNow, 3000);
  GBM.subscribe(msg => {
    if (msg.t !== 'state') return;
    const before = state; state = GBM.load(); applyConcept(); syncMusic();
    const o = GBM.activeOverride(state, SCREEN);
    const changedOverride = (o && o.id) !== ovShown;
    const curGone = cur && GBM.whyNot(state.announcements.find(x => x.id === cur.id), Date.now(), SCREEN) && !PREVIEW;
    const pl = state.playlists.find(p => p.id === screenCfg().playlist); const bpl = before.playlists.find(p => p.id === (before.screens.find(s => s.id === SCREEN) || {}).playlist);
    const reordered = JSON.stringify(pl && pl.items) !== JSON.stringify(bpl && bpl.items);
    tickerSig = ''; buildTicker(ovShown && o && o.mode === 'scroll' ? o.title : undefined);
    // Test player: a new Publish starts the order again from item 1, so the new order is easy to check.
    if (TEST && GBM.remote.publishedAt && GBM.remote.publishedAt !== testPubAt) { testPubAt = GBM.remote.publishedAt; idx = 0; testNote = 'New version published, starting from item 1'; const f = interrupt.fire; interrupt = newInterrupt(); f(); heartbeatNow(); return; }
    if (changedOverride || curGone || msg.why === 'reset' || msg.why === 'jump' || (PREVIEW && msg.why === 'edit')) {
      if (msg.why === 'jump' && state._jump && state._jump.screen === SCREEN) { const L = GBM.eligible(state, screenCfg().playlist, Date.now(), SCREEN); idx = Math.max(0, L.findIndex(x => x.id === state._jump.id)); }
      const f = interrupt.fire; interrupt = newInterrupt(); f();
    } else if (reordered && cur) {
      const L = GBM.eligible(state, screenCfg().playlist, Date.now(), SCREEN); const i = L.findIndex(x => x.id === cur.id); if (i >= 0) idx = i;
    }
    heartbeatNow();
  });

  /* ---------- editor live preview: draft updates + "where does this show" highlights ---------- */
  const HL = { topbar: '#top', ticker: '#ticker', cat: '#catchip, .comp .kick, .ex-tag, #panel .p-cat, #l3 .l3-cat', title: '.comp h2, #panel h1, #l3 h1', subtitle: '.comp h3, #panel > p, #l3 p', ar: '.comp .ar, .ex-ar, #panel .p-ar', desc: '.mscroll, #panel > p:nth-of-type(2), .comp .msg', media: '#visual .media-fit, #visual .gal, #visual > img, #visual > video', banner: '.mbanner', photo: '.portrait, .em-ring, .ex-photo', qr: '#l3 .qr, #panel .p-qr', meta: '#l3 .meta, #panel .p-meta', text: '.comp, #panel, #l3', countdown: '.countdown', name: '.comp.joiner h2, .em-name, .ex-sig' };
  function highlight(z) {
    document.querySelectorAll('.wz-hl').forEach(e => e.classList.remove('wz-hl'));
    if (!z || !HL[z]) return;
    document.querySelectorAll(HL[z]).forEach(e => { if (e.offsetParent || e.id === 'top' || e.id === 'ticker') e.classList.add('wz-hl'); });
  }
  if (WIZ) setTimeout(() => { try { parent.postMessage({ t: 'gbm-wiz-ready' }, location.origin); } catch (e) {} }, 0);
  if (WIZ) addEventListener('message', e => {
    if (e.origin !== location.origin || e.source !== parent || !e.data) return;
    const d = e.data;
    if (d.t === 'gbm-wiz') { wizDraft = d.a; wizIntro = !!d.intro; if (d.concept) document.body.dataset.force = d.concept; idx = 0; const f = interrupt.fire; interrupt = newInterrupt(); f(); }
    if (d.t === 'gbm-hl') highlight(d.z);
  });

  /* ---------- boot ---------- */
  setTimeout(() => $('#boot').classList.add('gone'), EMBED || PREVIEW ? 0 : 1800);
  $('#bootname').textContent = screenCfg().name;
  // Background music: TVs only, never in dashboard previews or muted links.
  function syncMusic() { if (!global_music_ok()) return; GBMMusic.configure((state.settings || {}).music, GBM.mediaURL); }
  function global_music_ok() { return window.GBMMusic && (!EMBED || (EMBED_SOUND && soundOn)) && !PREVIEW && !P.has('muted'); }
  // Turn sound on or off in a dashboard frame. Only one frame plays sound at a time.
  const soundBus = EMBED_SOUND && window.BroadcastChannel ? new BroadcastChannel('gbmlive-sound') : null;
  const frameId = Math.random().toString(36).slice(2);
  function setSound(on, byBtn) {
    if (!EMBED_SOUND || on === soundOn) { if (byBtn !== undefined) soundByBtn = on && byBtn; paintSoundBtn(); return; }
    soundOn = on; soundByBtn = on && !!byBtn;
    if (on) { if (soundBus) soundBus.postMessage({ on: frameId }); syncMusic(); } else if (window.GBMMusic) GBMMusic.configure({ mode: 'off' });
    const v = document.querySelector('#visual video.media-fit');
    if (v && cur) { v.muted = !on || !state.settings.audio || cur.volume === 0; if (on) v.play().catch(() => {}); }
    if (on && cur) musicFor(cur, v);
    paintSoundBtn();
  }
  function paintSoundBtn() { const b = document.getElementById('sndbtn'); if (b) { b.textContent = soundOn ? '🔊 Sound on' : '🔇 Sound off'; b.classList.toggle('on', soundOn); b.title = soundOn ? 'Turn the sound off' : 'Hear the background music and video sound'; } }
  if (EMBED_SOUND) {
    const b = document.createElement('button'); b.id = 'sndbtn'; b.type = 'button'; document.body.appendChild(b); paintSoundBtn();
    b.addEventListener('click', e => { e.stopPropagation(); setSound(!soundOn, true); });
    b.addEventListener('dblclick', e => e.stopPropagation());
    if (soundBus) soundBus.onmessage = e => { if (e.data && e.data.on && e.data.on !== frameId) setSound(false); };
    // Double-click makes the frame full screen: play sound there, and stop again on leaving unless 🔊 was pressed.
    document.addEventListener('fullscreenchange', () => { if (document.fullscreenElement) setSound(true); else if (!soundByBtn) setSound(false); });
  }
  // How loud the music is under an item: full, dipped under a video with sound, or paused.
  function musicFor(a, videoEl) {
    if (!global_music_ok()) return;
    const rule = a.musicUnder && a.musicUnder !== 'default' ? a.musicUnder : (((state.settings || {}).music || {}).under || 'duck');
    const hasSound = videoEl && !videoEl.muted && videoEl.volume > 0;
    GBMMusic.setLevel(!hasSound || rule === 'keep' ? 1 : rule === 'pause' ? 0 : 0.2, hasSound ? .4 : 1);
  }
  applyConcept(); setMode(false); buildTicker(); heartbeatNow(); syncMusic();
  if (TEST) {
    const g = document.createElement('div'); g.id = 'testgate';
    g.innerHTML = `<div><div class="tg-k">TEST PLAYER</div><h2>Plays exactly what a TV on this timeline shows, with sound and background music.</h2><button id="tgGo">▶ Start full screen with sound</button><p>Press Esc to leave full screen, → to skip to the next item. It is not counted as a TV.</p></div>`;
    document.body.appendChild(g);
    g.querySelector('#tgGo').onclick = () => { document.documentElement.requestFullscreen?.().catch(() => {}); g.remove(); syncMusic(); };
  }
  // Browsers block sound until someone taps or presses a key; say so on screen instead of staying silent.
  if (window.GBMMusic && (!EMBED || EMBED_SOUND) && !PREVIEW) setInterval(() => {
    const blockedNow = global_music_ok() && GBMMusic.state.suspended; let h = document.getElementById('soundhint');
    if (blockedNow && !h) { h = document.createElement('div'); h.id = 'soundhint'; h.textContent = '🔇 Tap the screen or press OK to turn on the background music'; document.getElementById('stage').appendChild(h); }
    if (!blockedNow && h) h.remove();
  }, 1500);
  const useLogo = u => { window.GBM_LOGO_URL = u; document.documentElement.style.setProperty('--logo', `url("${u}")`); document.body.classList.add('haslogo'); };
  useLogo('logo.svg'); // official GBM logo (uploaded by GBM Marketing)
  if (GBM.load().settings.logoId) GBM.mediaURL(GBM.load().settings.logoId).then(u => { if (u) useLogo(u); });
  document.addEventListener('keydown', e => { if (e.key === 'f') document.documentElement.requestFullscreen?.().catch(() => {}); if (e.key === 'ArrowRight') { idx++; const f = interrupt.fire; interrupt = newInterrupt(); f(); } });
  document.addEventListener('dblclick', () => document.documentElement.requestFullscreen?.().catch(() => {}));
  loop();
})();
