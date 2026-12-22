/* GBM LIVE — TV start-up. On the GBM LIVE server a TV signs in with an account a Super Admin created,
   and then plays only the published timeline assigned to that account. Without a server (plain files
   or the Claude preview) the player runs the local demo as before. */
(async () => {
  const P = new URLSearchParams(location.search + '&' + location.hash.slice(1));
  const asDash = P.has('embed') || P.has('preview') || P.has('intro') || P.has('test');
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const start = () => { const s = document.createElement('script'); s.src = 'player.js'; document.body.appendChild(s); };
  const R = GBM.remote;
  // Full screen button for TVs and broadcast links: shows on any key, mouse move or touch; OK/Enter or F toggles
  function fsButton() {
    if (!document.documentElement.requestFullscreen) return;
    const b = document.createElement('button'); b.id = 'fsbtn'; b.type = 'button';
    b.style.cssText = 'position:fixed;right:24px;bottom:24px;z-index:99999;padding:14px 22px;border-radius:12px;border:1px solid rgba(255,255,255,.35);background:rgba(6,20,43,.85);color:#fff;font:600 18px Inter,system-ui,sans-serif;cursor:pointer;transition:opacity .3s;box-shadow:0 8px 30px rgba(0,0,0,.4)';
    document.body.appendChild(b); let t = 0;
    const label = () => { b.textContent = document.fullscreenElement ? '✕ Exit full screen' : '⛶ Full screen (press OK)'; };
    const show = ms => { label(); b.style.opacity = '1'; b.style.pointerEvents = 'auto'; clearTimeout(t); t = setTimeout(() => { b.style.opacity = '0'; b.style.pointerEvents = 'none'; }, ms || 4000); };
    const toggle = () => { (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {}); };
    b.onclick = () => { toggle(); b.blur(); };
    document.addEventListener('fullscreenchange', () => show(3000));
    document.addEventListener('mousemove', () => show()); document.addEventListener('touchstart', () => show(), { passive: true });
    document.addEventListener('keydown', e => {
      if (e.key === 'f' || e.key === 'F') { e.preventDefault(); return toggle(); }
      if ((e.key === 'Enter' || e.key === ' ') && b.style.opacity === '1' && document.activeElement !== b && !document.getElementById('tvmenu')) { e.preventDefault(); toggle(); }
      show();
    });
    show(8000);
  }
  // TV code page (/tv): shows a code; an admin types it in the dashboard to choose this TV's broadcast
  if (P.has('connect')) {
    try { const h = await fetch('/api/health', { cache: 'no-store' }); if (!(await h.json()).server) throw 0; } catch (e) { return message('Connecting with a code works on the hosted GBM LIVE site only.'); }
    const run = async () => {
      const r = await fetch('/api/share/paircode', { method: 'POST' }); const d = await r.json().catch(() => ({}));
      if (!r.ok) return message(esc(d.error || 'Could not get a code. Check the connection.'));
      const dash = location.origin + '/?pair=' + d.code; let qr = '';
      try { const q = qrcode(0, 'M'); q.addData(dash); q.make(); qr = q.createSvgTag({ cellSize: 5, margin: 2, scalable: true }); } catch (e) {}
      shell(`<p class="tg-sub">Connect this screen to a broadcast</p><div style="font:800 96px/1 Inter,system-ui;letter-spacing:.12em;margin:18px 0 10px;color:#6DBD4F">${d.code.slice(0, 3)} ${d.code.slice(3)}</div>
        <p class="tg-msg">In the GBM LIVE dashboard, open <b>Screen Management → Broadcast links</b>, press <b>Connect a TV</b> on the link you want, and type this code. Or scan the QR code with your phone.</p>
        ${qr ? `<div style="background:#fff;border-radius:12px;padding:8px;width:170px;margin:14px auto 0">${qr}</div>` : ''}<p class="tg-sub" style="margin-top:12px">The code changes every 10 minutes.</p>`);
      const until = d.exp; const poll = async () => {
        if (Date.now() > until) return run();
        try { const p = await fetch(`/api/share/pair?code=${d.code}&s=${d.secret}`, { cache: 'no-store' }); const j = await p.json().catch(() => ({}));
          if (p.ok && j.key) return location.replace('/player.html?share=' + j.key + '&fs');
          if (p.status === 404) return run();
        } catch (e) {}
        setTimeout(poll, 3000);
      };
      setTimeout(poll, 3000);
    };
    return run();
  }
  // Broadcast link (player.html?share=…): plays one published timeline with no sign-in.
  if (P.get('share')) {
    try { const h = await fetch('/api/health', { cache: 'no-store' }); if (!(await h.json()).server) throw 0; } catch (e) { return message('Broadcast links work on the hosted GBM LIVE site only.'); }
    R.on = true; R.kind = 'share'; R.shareKey = P.get('share');
    const r = await R.pull();
    if (!r.ok && r.data.startsAt) { // opened early: say when it starts, then start by itself
      const at = Date.parse(r.data.startsAt); const when = new Intl.DateTimeFormat('en-GB', { dateStyle: 'full', timeStyle: 'short', timeZone: 'Asia/Qatar' }).format(new Date(at));
      setTimeout(() => location.reload(), Math.min(Math.max(5e3, at - Date.now() + 3e3), 6 * 3600e3)); // re-check at the start time (or every 6 hours)
      return message(`This broadcast starts on <b>${esc(when)}</b> (Doha time).<br>Leave this page open: it starts playing by itself.`);
    }
    if (!r.ok) return message(esc(r.data.error || 'This broadcast link does not work.'));
    fsButton(); return start();
  }
  const on = await GBM.boot(asDash ? 'dash' : 'tv');
  if (!on) return start();
  if (asDash) {
    if (!R.user) return message('Sign in to the GBM LIVE dashboard to see this preview.');
    if (P.has('test')) { R.testLook = P.get('concept') || ''; const r = await R.pull('tl:' + (P.get('timeline') || 'main')); if (!r.ok) return message(r.data.error || 'Could not load the timeline.'); if (!r.data.state.playlists.length) return message('Nothing has been published on this timeline yet. Press Publish in the dashboard first.'); }
    if (P.has('live') && P.get('screen')) { const r = await R.pull(P.get('screen')); if (!r.ok) return message(r.data.error || 'This TV is not signed in.'); }
    return start();
  }
  if (!R.user) return loginForm();
  if (R.user.mustChange) return changeForm();
  begin();

  function begin() {
    if (!R.tv) return message('This TV could not load its broadcast. Check the connection.', true);
    if (!R.tv.timeline) return message(`Signed in as ${esc(R.tv.user)}, but no timeline has been published for this account yet. A Super Admin or Broadcast Admin needs to press Publish.`, true);
    const g = document.getElementById('tvgate'); if (g) g.remove();
    start();
    setupMenu(); fsButton();
  }
  // Carry on in the same page after signing in, instead of reloading it. The press that signed the TV in
  // then also counts as the tap browsers ask for before they play sound, so the music starts by itself.
  async function continueHere() {
    await GBM.boot('tv');
    if (!R.user) return loginForm();
    if (R.user.mustChange) return changeForm();
    begin();
  }

  function shell(html) {
    let el = document.getElementById('tvgate');
    if (!el) { el = document.createElement('div'); el.id = 'tvgate'; document.body.appendChild(el); }
    el.innerHTML = `<div class="tg-card"><div class="tg-brand"><img src="logo.svg" alt="GBM"><span>LIVE</span></div>${html}</div>`;
    const b = document.getElementById('boot'); if (b) b.classList.add('gone');
    return el;
  }
  function message(html, withSignOut) {
    const el = shell(`<p class="tg-msg">${html}</p>${withSignOut ? '<button class="tg-btn ghost" id="tgOut">Sign out of this TV</button>' : ''}`);
    const o = el.querySelector('#tgOut'); if (o) o.onclick = signOut;
  }
  function deviceId() {
    let id = localStorage.getItem('gbmlive.device');
    if (!id) { id = 'tv-' + [...crypto.getRandomValues(new Uint8Array(8))].map(b => b.toString(16).padStart(2, '0')).join(''); localStorage.setItem('gbmlive.device', id); }
    return id;
  }
  function loginForm() {
    const saved = JSON.parse(localStorage.getItem('gbmlive.tvinfo') || '{}');
    const el = shell(`<h1>Sign in this TV</h1><p class="tg-sub">Use the TV account your GBM LIVE admin gave you. This TV will show the broadcast timeline assigned to that account.</p>
      <form id="tgForm" autocomplete="off">
        <label>TV name<input id="tgName" required maxlength="60" value="${esc(saved.name || '')}" placeholder="e.g. Main Reception TV"></label>
        <label>Location<input id="tgLoc" maxlength="60" value="${esc(saved.location || '')}" placeholder="e.g. Ground floor"></label>
        <label>Username<input id="tgUser" required autocapitalize="none" spellcheck="false" autocomplete="username"></label>
        <label>Password<input id="tgPass" type="password" required autocomplete="current-password"></label>
        <p class="tg-err" id="tgErr" role="alert"></p>
        <button class="tg-btn" type="submit">Sign in and start broadcasting</button>
      </form>`);
    el.querySelector('#tgName').focus();
    el.querySelector('#tgForm').onsubmit = async e => {
      e.preventDefault(); const err = el.querySelector('#tgErr'); err.textContent = '';
      const info = { name: el.querySelector('#tgName').value.trim(), location: el.querySelector('#tgLoc').value.trim() };
      localStorage.setItem('gbmlive.tvinfo', JSON.stringify(info));
      const r = await R.api('POST', '/login', { kind: 'tv', username: el.querySelector('#tgUser').value, password: el.querySelector('#tgPass').value, device: Object.assign({ id: deviceId() }, info) });
      if (!r.ok) { err.textContent = r.data.error || 'Could not sign in.'; return; }
      if (r.data.user && r.data.user.mustChange) return changeForm(el.querySelector('#tgPass').value);
      continueHere();
    };
  }
  // First sign-in with a one-time password: choose a new one right here, on any device.
  function changeForm(temp) {
    const el = shell(`<h1>Choose a new password</h1><p class="tg-sub">This account still has the one-time password from your admin. Choose your own to continue.</p>
      <form id="tgPw" autocomplete="off">
        ${temp ? '' : '<label>One-time password<input id="tgCur" type="password" required autocomplete="current-password"></label>'}
        <label>New password<input id="tgNew" type="password" required autocomplete="new-password"></label>
        <label>New password again<input id="tgNew2" type="password" required autocomplete="new-password"></label>
        <p class="tg-sub">At least 10 characters, with letters and at least one number.</p>
        <p class="tg-err" id="tgErr" role="alert"></p>
        <button class="tg-btn" type="submit">Save and start broadcasting</button><button class="tg-btn ghost" type="button" id="tgOut">Cancel and sign out</button>
      </form>`);
    el.querySelector('input').focus();
    el.querySelector('#tgOut').onclick = signOut;
    el.querySelector('#tgPw').onsubmit = async e => {
      e.preventDefault(); const err = el.querySelector('#tgErr'); err.textContent = '';
      const n = el.querySelector('#tgNew').value;
      if (n !== el.querySelector('#tgNew2').value) { err.textContent = 'The two new passwords do not match.'; return; }
      const r = await R.api('POST', '/password', { current: temp || el.querySelector('#tgCur').value, password: n });
      if (!r.ok) { err.textContent = r.data.error || 'Could not change the password.'; return; }
      continueHere();
    };
  }
  async function signOut() { await R.api('POST', '/logout?as=tv'); location.reload(); }
  // TV menu: press M (or the remote's Menu / OK long-press mapped to M) to switch timeline or sign out.
  function setupMenu() {
    if (setupMenu.done) return; setupMenu.done = true;
    document.addEventListener('keydown', e => {
      if (e.key !== 'm' && e.key !== 'M' && e.key !== 'ContextMenu') return;
      if (document.getElementById('tvmenu')) return document.getElementById('tvmenu').remove();
      const el = document.createElement('div'); el.id = 'tvmenu';
      el.innerHTML = `<div class="tg-card"><h1>${esc(R.tv.name)}</h1><p class="tg-sub">${esc(R.tv.location || '')} · signed in as ${esc(R.tv.user)}</p>
        ${R.tv.choices.length > 1 ? `<p class="tg-sub">Timeline</p>${R.tv.choices.map(c => `<button class="tg-btn ${c.id === R.tv.timeline ? '' : 'ghost'}" data-tl="${esc(c.id)}">${esc(c.name)}</button>`).join('')}` : ''}
        <button class="tg-btn ghost" id="tmOut">Sign out of this TV</button><button class="tg-btn ghost" id="tmClose">Close</button></div>`;
      document.body.appendChild(el);
      el.querySelectorAll('[data-tl]').forEach(b => b.onclick = async () => { await R.api('POST', '/tv/timeline', { timeline: b.dataset.tl }); el.remove(); await R.pull(); R.emit({ t: 'state', why: 'reset' }); });
      el.querySelector('#tmOut').onclick = signOut; el.querySelector('#tmClose').onclick = () => el.remove();
      (el.querySelector('[data-tl]') || el.querySelector('#tmClose')).focus();
    });
  }
})();
