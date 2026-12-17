/* GBM LIVE — admin dashboard (prototype). All actions persist (localStorage + IndexedDB) and reach open players live. */
{
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const C = GBM.CATEGORIES;
let S = GBM.load();
const A = GBMAuth;
function normalize() { S.media = S.media || []; S.audit = S.audit || []; S.overrideHistory = S.overrideHistory || []; if (!S.users || !S.users.length) S.users = A.DEMO_USERS.map(u => Object.assign({}, u)); S.settings.org = S.settings.org || null; }
normalize();
const me = () => { const ss = A.session(); const u = ss && S.users.find(x => x.id === ss.userId); return u && u.active !== false ? u : null; };
const can = p => A.can(me(), p);
// Which permission opens each page. Pages not listed are open to every signed-in role.
const VIEW_PERM = { create: 'content.edit', timeline: 'content.edit', ticker: 'content.edit', media: 'content.edit', motion: 'content.edit', categories: 'content.edit', breaking: 'broadcast.breaking', screens: 'screens.manage', brand: 'settings.manage', users: 'users.manage' };
const canView = v => !VIEW_PERM[v] || can(VIEW_PERM[v]);
let view = 'dashboard';
const ui = { pl: 'main', sel: new Set(), undo: [], redo: [], clip: [], zoom: 5, filter: 'all', wiz: null, step: 0, dash: 'reception', simAt: null, simScreen: 'reception', motion: 'network' };

const ICON = {
  dash: '<path d="M3 13h8V3H3zM13 21h8V11h-8zM3 21h8v-6H3zM13 3v6h8V3z"/>', live: '<circle cx="12" cy="12" r="3"/><path d="M5.6 5.6a9 9 0 0 0 0 12.8M18.4 5.6a9 9 0 0 1 0 12.8"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>', tl: '<rect x="3" y="5" width="7" height="6" rx="1"/><rect x="12" y="5" width="9" height="6" rx="1"/><rect x="3" y="14" width="12" height="5" rx="1"/>',
  bolt: '<path d="M13 2 3 14h9l-1 8 10-12h-9z"/>', tick: '<path d="M3 12h18M7 8l-4 4 4 4"/>', tv: '<rect x="2" y="5" width="20" height="13" rx="2"/><path d="M8 21h8"/>', clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 3"/>',
  film: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M7 3v18M17 3v18M3 8h4M17 8h4M3 16h4M17 16h4"/>', chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>', brush: '<path d="M18 2l4 4-11 11-4-4zM7 13l-4 8 8-4"/>',
  img: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-5-5L5 21"/>', tag: '<path d="M20 12 12 20l-9-9V3h8z"/><circle cx="7.5" cy="7.5" r="1"/>', check: '<path d="M20 6 9 17l-5-5"/>', log: '<path d="M4 4h16v16H4zM8 8h8M8 12h8M8 16h5"/>',
  cal: '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4"/>', ai: '<path d="M12 3l2 5 5 2-5 2-2 5-2-5-5-2 5-2z"/>', users: '<circle cx="9" cy="8" r="4"/><path d="M2 21c0-4 3-6 7-6s7 2 7 6M17 11a3 3 0 1 0 0-6M22 21c0-3-2-5-5-5"/>', tpl: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M9 9v12"/>', gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'
};
const NAV = [
  ['Broadcast', [['dashboard', 'Dashboard', 'dash'], ['live', 'Live Broadcast', 'live'], ['breaking', 'Breaking News', 'bolt'], ['timeline', 'Broadcast Timeline', 'tl'], ['sim', 'Schedule Simulator', 'clock']]],
  ['Content', [['create', 'Create Announcement', 'plus'], ['list', 'All Announcements', 'list'], ['approvals', 'Approvals', 'check'], ['media', 'Media Library', 'img'], ['motion', 'Motion Graphics', 'film'], ['categories', 'News Categories', 'tag'], ['ticker', 'Ticker Manager', 'tick'], ['calendar', 'Calendar', 'cal', 1], ['templates', 'Templates', 'tpl', 1], ['ai', 'AI Assistant', 'ai', 1]]],
  ['Operations', [['screens', 'Screen Management', 'tv'], ['analytics', 'Analytics', 'chart'], ['brand', 'Brand & System Settings', 'brush'], ['users', 'Users & Roles', 'users'], ['audit', 'Activity Logs', 'log']]]
];
const TITLES = Object.fromEntries(NAV.flatMap(g => g[1]).map(x => [x[0], x[1]]));

/* ---------- helpers ---------- */
function commit(why, msg) {
  if (msg) { S.audit.unshift({ at: new Date().toISOString(), who: me() ? `${me().name} · ${A.ROLES[me().role].name}` : 'System', msg }); S.audit = S.audit.slice(0, 300); }
  GBM.save(S, why || 'edit'); refresh();
}
function toast(t) { const e = $('#toast'); e.textContent = t; e.style.display = 'block'; clearTimeout(toast.t); toast.t = setTimeout(() => e.style.display = 'none', 2600); }
function modal(html) { $('#modalBody').innerHTML = html; $('#modal').classList.add('on'); setTimeout(guard); }
function closeModal() { $('#modal').classList.remove('on'); $('#modalBody').innerHTML = ''; }
$('#modal').addEventListener('click', e => { if (e.target.id === 'modal' || e.target.dataset.close != null) closeModal(); });
const byId = id => S.announcements.find(a => a.id === id);
const online = () => { const hb = GBM.heartbeats(); return Object.fromEntries(S.screens.map(s => [s.id, hb[s.id] && Date.now() - hb[s.id].at < 10000 ? hb[s.id] : null])); };
function statusOf(a) {
  if (a.deleted) return ['Deleted', 'bad'];
  const w = GBM.whyNot(a, Date.now());
  if (!w) return S.playlists.some(p => p.items.includes(a.id)) ? ['On air', 'ok'] : ['Approved', 'ok'];
  return ({ hidden: ['Hidden', ''], draft: ['Draft', ''], 'awaiting approval': ['Pending approval', 'warn'], scheduled: ['Scheduled', 'warn'], expired: ['Expired', 'bad'], rejected: ['Rejected', 'bad'], 'unverified source': ['Unverified', 'warn'] })[w] || [w, ''];
}
const chip = ([t, k]) => `<span class="chip ${k}">${esc(t)}</span>`;
const fmtDT = iso => iso ? new Intl.DateTimeFormat('en-GB', { timeZone: GBM.TZ, day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(iso)) : '—';
const toLocalInput = iso => { if (!iso) return ''; const d = new Date(iso); const z = new Date(d.getTime() + 3 * 3600e3); return z.toISOString().slice(0, 16); }; // Asia/Qatar is UTC+3, no DST
const fromLocalInput = v => v ? new Date(v + ':00+03:00').toISOString() : null;
const tv = (src, h) => `<div class="tv" ${h ? `style="height:${h}"` : ''}><iframe src="${src}" title="Broadcast preview" allow="autoplay; fullscreen"></iframe></div>`;
function playlistSecs(pl, eligibleOnly) { return pl.items.map(byId).filter(a => a && (!eligibleOnly || !GBM.whyNot(a, Date.now()))).reduce((t, a) => t + GBM.itemSeconds(a), 0); }

/* ---------- shell ---------- */
function renderNav() {
  const pend = S.announcements.filter(a => a.status === 'pending' && !a.deleted).length;
  $('#nav').innerHTML = `<div class="logo"><div><img src="logo.svg" alt="GBM">LIVE<small>Broadcast control · prototype</small></div></div>` + NAV.map(([g, items]) => `<div class="grp">${g}</div>` + items.map(([id, l, ic, soon]) =>
    `<button data-go="${id}" class="${view === id ? 'on' : ''}" ${soon ? 'disabled title="Planned for Phase 3"' : !canView(id) ? 'disabled title="Your role cannot open this page"' : ''}><svg viewBox="0 0 24 24">${ICON[ic]}</svg>${l}${id === 'approvals' && pend ? `<span class="b">${pend}</span>` : ''}${soon ? '<span class="soon">Phase 3</span>' : ''}</button>`).join('')).join('');
}
$('#nav').addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b && !b.disabled) go(b.dataset.go); });
function go(v, opt) { view = v; if (v === 'create' && !(opt && opt.keep)) ui.wiz = null; if (v === 'approvals') { view = 'list'; ui.filter = 'pending'; } render(); scrollTo(0, 0); }
$('#quickNew').onclick = () => go('create');
$('#quickBreak').onclick = () => go('breaking');
function setDir(b) { document.body.classList.toggle('dir-b', b); $('#dirA').classList.toggle('on', !b); $('#dirB').classList.toggle('on', b); try { localStorage.setItem('gbmlive.dir', b ? 'b' : 'a'); } catch (e) {} }
$('#dirA').onclick = () => setDir(false); $('#dirB').onclick = () => setDir(true);
try { setDir(localStorage.getItem('gbmlive.dir') !== 'a'); } catch (e) { setDir(true); }

function render() { if (!me()) return showLogin(); hideLogin(); renderMe(); if (!canView(view)) { renderNav(); $('#pageTitle').textContent = TITLES[view] || ''; $('#view').innerHTML = noAccess(view); guard(); return; } renderNav(); $('#pageTitle').textContent = TITLES[view] || (view === 'list' && ui.filter === 'pending' ? 'Approvals' : ''); $('#view').innerHTML = (V[view] || V.dashboard).html(); (V[view] || V.dashboard).after?.(); guard(); }
function refresh() { if (!me()) return render(); renderNav(); const v = V[view] || V.dashboard; if (v.update) v.update(); else { const y = scrollY; $('#view').innerHTML = v.html(); v.after?.(); scrollTo(0, y); } guard(); }
GBM.subscribe(m => { if (m.t !== 'state') return; S = GBM.load(); normalize(); refresh(); });
setInterval(() => { const v = V[view]; if (v && v.tick) v.tick(); }, 2000);

/* ---------- views ---------- */
const V = {};

V.dashboard = {
  html() {
    return `<div class="grid kpis" id="kpis"></div>
    <div class="grid split" style="margin-top:16px">
      <div class="card"><div class="row" style="justify-content:space-between"><h2 style="margin:0">Live television preview</h2>
        <select id="dashScreen" style="width:auto">${S.screens.map(s => `<option value="${s.id}" ${s.id === ui.dash ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></div>
        <div style="margin-top:14px">${tv(`player.html?screen=${ui.dash}`)}</div>
        <div class="tvlabel" id="tvlabel"></div>
        <div class="row" style="margin-top:14px"><button class="btn" data-go2="create">New announcement</button><button class="btn ghost" data-go2="media">Upload media</button><button class="btn red" data-go2="breaking">Publish urgent message</button><button class="btn ghost" data-go2="screens">Manage displays</button><button class="btn ghost" id="fsBtn">Fullscreen</button></div>
      </div>
      <div class="grid" style="align-content:start">
        <div class="card"><h2>Up next on this screen</h2><div id="upnext"></div></div>
        <div class="card"><h2>Needs attention</h2><div id="attn"></div></div>
      </div>
    </div>`;
  },
  after() {
    $('#dashScreen').onchange = e => { ui.dash = e.target.value; render(); };
    $$('[data-go2]').forEach(b => b.onclick = () => go(b.dataset.go2));
    $('#fsBtn').onclick = () => $('.tv iframe').requestFullscreen?.().catch(() => toast('Fullscreen is not allowed in this viewer'));
    this.update();
  },
  async update() {
    const on = online(); const nOn = Object.values(on).filter(Boolean).length;
    const live = S.announcements.filter(a => !GBM.whyNot(a, Date.now()));
    const sched = S.announcements.filter(a => GBM.whyNot(a, Date.now()) === 'scheduled' && !a.deleted);
    const exp = live.filter(a => a.end && Date.parse(a.end) - Date.now() < 7 * 864e5);
    const pend = S.announcements.filter(a => a.status === 'pending' && !a.deleted);
    const today = GBM.playLog().filter(l => l.start.slice(0, 10) === new Date().toISOString().slice(0, 10));
    const errs = today.filter(l => l.status === 'error').length;
    let store = ''; try { const e = await navigator.storage.estimate(); store = `${(e.usage / 1048576).toFixed(1)} MB`; } catch (e) { store = '—'; }
    const hb = on[ui.dash]; const o = GBM.activeOverride(S);
    const k = [['Currently broadcasting', hb ? esc(hb.now) : '—', hb ? 'on ' + esc(S.screens.find(s => s.id === ui.dash).name) : 'preview loading'],
      ['Connected screens', `${nOn}/${S.screens.length}`, nOn < S.screens.length ? `${S.screens.length - nOn} offline (player not open)` : 'all online'],
      ['Active announcements', live.length, 'eligible right now'], ['Scheduled', sched.length, 'start automatically'], ['Expiring within 7 days', exp.length, exp[0] ? esc(exp[0].title) : '—'],
      ['Pending approval', pend.length, pend.length ? 'review in Approvals' : 'all clear'], ["Today's broadcasts", today.filter(l => l.status === 'completed').length, `${today.length} plays logged`],
      ['Media storage', store, 'browser storage (prototype)'], ['System health', o ? 'Override live' : errs ? `${errs} errors` : 'Healthy', o ? esc(o.title) : 'no playback failures today']];
    if (!$('#kpis')) return; $('#kpis').innerHTML = k.map(([l, n, s], i) => `<div class="card kpi"><div class="l">${l}</div><div class="n" style="${i === 0 ? 'font-size:17px;line-height:1.3;min-height:44px' : ''}">${n}</div><div class="s">${s}</div></div>`).join('');
    const sc = S.screens.find(s => s.id === ui.dash); const pl = S.playlists.find(p => p.id === sc.playlist);
    const L = GBM.eligible(S, sc.playlist, Date.now(), sc.id); const i = Math.max(0, L.findIndex(a => hb && a.id === hb.ann));
    $('#tvlabel').innerHTML = `<span class="dot ${hb ? 'on' : 'off'}"></span>${hb ? 'Online' : 'Connecting'} · Playlist: <b>${esc(pl.name)}</b> · Concept: ${esc(sc.concept)} · Language: ${esc(sc.lang)} · Loop length ${GBM.fmtDur(L.reduce((t, a) => t + GBM.itemSeconds(a), 0))}`;
    const next = L.slice(i + 1).concat(L.slice(0, i + 1)).slice(0, 6);
    $('#upnext').innerHTML = next.length ? `<table>${next.map(a => `<tr><td style="width:14px"><span class="sw" style="background:${C[a.category].color};box-shadow:inset -4px 0 0 ${C[a.category].accent}"></span></td><td>${esc(a.title)}<div class="small muted">${esc(C[a.category].name)}</div></td><td class="small muted" style="text-align:right">${GBM.fmtDur(GBM.itemSeconds(a))}</td></tr>`).join('')}</table>` : '<div class="empty">Nothing eligible: the fallback loop is playing.</div>';
    const attn = [...pend.map(a => [a, 'Awaiting approval', 'approve']), ...exp.map(a => [a, 'Expires ' + fmtDT(a.end), 'extend'])].slice(0, 6);
    $('#attn').innerHTML = attn.length ? `<table>${attn.map(([a, t, act]) => `<tr><td>${esc(a.title)}<div class="small muted">${t}</div></td><td style="text-align:right"><button class="btn sm ${act === 'approve' ? '' : 'ghost'}" data-${act}="${a.id}">${act === 'approve' ? 'Approve' : 'Extend 7 days'}</button></td></tr>`).join('')}</table>` : '<div class="empty">Nothing needs attention.</div>';
    $$('[data-approve]').forEach(b => b.onclick = () => { const a = byId(b.dataset.approve); a.status = 'approved'; a.publishedAt = new Date().toISOString(); commit('edit', `Approved “${a.title}”`); toast('Approved'); });
    $$('[data-extend]').forEach(b => b.onclick = () => { const a = byId(b.dataset.extend); a.end = new Date(Date.parse(a.end) + 7 * 864e5).toISOString(); commit('edit', `Extended “${a.title}” by 7 days`); toast('Expiry extended'); });
  },
  tick() { this.update(); }
};

V.live = {
  html() {
    return `<p class="muted" style="margin-top:0">Each frame below is a real player connected to the same broadcast engine, the way four office televisions would be. Changes you make anywhere in the dashboard reach them within a second.</p>
    <div class="grid wall">${S.screens.map(s => `<div class="card"><div class="row" style="justify-content:space-between;margin-bottom:12px"><b>${esc(s.name)}</b><span class="small muted" id="st-${s.id}"></span></div>${tv(`player.html?screen=${s.id}`)}</div>`).join('')}</div>`;
  },
  update() { const on = online(); S.screens.forEach(s => { const e = $('#st-' + s.id); if (e) e.innerHTML = `<span class="dot ${on[s.id] ? 'on' : 'off'}"></span> ${on[s.id] ? esc(on[s.id].now) : 'connecting'}`; }); },
  after() { this.update(); }, tick() { this.update(); }
};

/* ----- announcements list ----- */
V.list = {
  html() {
    const F = [['all', 'All'], ['onair', 'On air'], ['scheduled', 'Scheduled'], ['pending', 'Pending approval'], ['draft', 'Drafts'], ['hidden', 'Hidden'], ['expired', 'Expired'], ['deleted', 'Deleted']];
    const match = a => { const s = statusOf(a)[0]; return ui.filter === 'all' ? !a.deleted : ui.filter === 'onair' ? s === 'On air' || s === 'Approved' : ui.filter === 'scheduled' ? s === 'Scheduled' : ui.filter === 'pending' ? s === 'Pending approval' || s === 'Unverified' : ui.filter === 'draft' ? s === 'Draft' : ui.filter === 'hidden' ? s === 'Hidden' : ui.filter === 'expired' ? s === 'Expired' : a.deleted; };
    const rows = S.announcements.filter(a => a.id[0] !== '_' && match(a));
    return `<div class="steps">${F.map(([k, l]) => `<button data-f="${k}" class="${ui.filter === k ? 'on' : ''}">${l} (${S.announcements.filter(a => a.id[0] !== '_' && (ui.filter = ui.filter, true) && (() => { const o = ui.filter; ui.filter = k; const r = match(a); ui.filter = o; return r; })()).length})</button>`).join('')}</div>
    <div class="card scroll"><table class="stack"><thead><tr><th></th><th>Announcement</th><th>Category</th><th>Status</th><th>Schedule (Doha)</th><th>Visibility</th><th style="text-align:right">Actions</th></tr></thead><tbody>
    ${rows.map(a => `<tr><td><span class="sw" style="background:${C[a.category].color};box-shadow:inset -4px 0 0 ${C[a.category].accent}"></span></td>
      <td><b>${esc(a.title)}</b><div class="small muted">${esc(a.subtitle)}</div>${a.titleAr ? `<div class="small ar" dir="rtl" style="text-align:left">${esc(a.titleAr)}</div>` : ''}</td>
      <td class="small">${esc(C[a.category].name)}<div class="muted">${a.priority} · ${GBM.fmtDur(GBM.itemSeconds(a))}</div></td><td>${chip(statusOf(a))}</td>
      <td class="small">${a.start ? 'From ' + fmtDT(a.start) : 'Now'}<div class="muted">${a.end ? 'Until ' + fmtDT(a.end) : 'No expiry'}</div></td><td class="small">${esc(a.visibility)}</td>
      <td style="text-align:right"><div class="row" style="justify-content:flex-end;gap:6px">
        <button class="btn sm ghost" data-a="preview" data-id="${a.id}">Preview</button>
        ${a.deleted ? `<button class="btn sm" data-a="restore" data-id="${a.id}">Restore</button>` : `
        ${a.status === 'pending' ? `<button class="btn sm" data-a="approve" data-id="${a.id}">Approve</button><button class="btn sm ghost" data-a="reject" data-id="${a.id}">Reject</button>` : ''}
        ${a.status === 'draft' ? `<button class="btn sm ghost" data-a="submit" data-id="${a.id}">Submit</button>` : ''}
        ${a.category === 'government' && !a.verified ? `<button class="btn sm ghost" data-a="verify" data-id="${a.id}">Mark verified</button>` : ''}
        <button class="btn sm ghost" data-a="edit" data-id="${a.id}">Edit</button>
        <button class="btn sm ghost" data-a="hide" data-id="${a.id}">${a.hidden ? 'Unhide' : 'Hide'}</button>
        <button class="btn sm ghost" data-a="dup" data-id="${a.id}">Duplicate</button>
        <button class="btn sm ghost" data-a="del" data-id="${a.id}" style="color:var(--red)">Delete</button>`}
      </div>${a.reviewNote ? `<div class="small muted">Reviewer: ${esc(a.reviewNote)}</div>` : ''}</td></tr>`).join('') || '<tr><td colspan="7"><div class="empty">No announcements in this view.</div></td></tr>'}
    </tbody></table></div>`;
  },
  after() {
    $$('[data-f]').forEach(b => b.onclick = () => { ui.filter = b.dataset.f; render(); });
    $$('[data-a]').forEach(b => b.onclick = () => {
      const a = byId(b.dataset.id); const act = b.dataset.a;
      if (act === 'preview') return previewModal(a.id);
      if (act === 'edit') { ui.wiz = JSON.parse(JSON.stringify(a)); ui.step = 1; return go('create', { keep: true }); }
      if (act === 'hide') { a.hidden = !a.hidden; commit('edit', `${a.hidden ? 'Hid' : 'Unhid'} “${a.title}”`); return toast(a.hidden ? 'Hidden from playback (not deleted)' : 'Back in playback'); }
      if (act === 'del') { a.deleted = true; a.deletedAt = new Date().toISOString(); commit('edit', `Deleted “${a.title}”`); return toast('Moved to Deleted. You can restore it.'); }
      if (act === 'restore') { a.deleted = false; commit('edit', `Restored “${a.title}”`); return toast('Restored'); }
      if (act === 'approve') { a.status = 'approved'; a.publishedAt = new Date().toISOString(); commit('edit', `Approved “${a.title}”`); return toast('Approved'); }
      if (act === 'submit') { a.status = 'pending'; commit('edit', `Submitted “${a.title}” for approval`); return toast('Submitted for approval'); }
      if (act === 'verify') { a.verified = true; commit('edit', `Verified source for “${a.title}”`); return toast('Source marked verified'); }
      if (act === 'reject') { modal(`<h2>Reject “${esc(a.title)}”</h2><label class="f">Reason for the editor<textarea id="rj"></textarea></label><div class="row" style="margin-top:14px;justify-content:flex-end"><button class="btn ghost" data-close>Cancel</button><button class="btn red" id="rjGo">Reject</button></div>`); $('#rjGo').onclick = () => { a.status = 'draft'; a.reviewNote = $('#rj').value || 'Rejected'; closeModal(); commit('edit', `Rejected “${a.title}”`); toast('Returned to the editor'); }; return; }
      if (act === 'dup') { const c = JSON.parse(JSON.stringify(a)); c.id = GBM.uid('ann'); c.title += ' (copy)'; c.status = 'draft'; c.createdAt = new Date().toISOString(); S.announcements.push(c); commit('edit', `Duplicated “${a.title}”`); return toast('Duplicated as draft'); }
    });
  }
};

function previewModal(id, concept) {
  const a = byId(id); const cs = concept || S.screens[0].concept;
  modal(`<div class="row" style="justify-content:space-between"><h2 style="margin:0">${esc(a.title)}</h2><button class="btn sm ghost" data-close>Close</button></div>
    <div class="steps" style="margin:12px 0">${['network', 'studio', 'minimal'].map(c => `<button data-pc="${c}" class="${c === cs ? 'on' : ''}">${{ network: 'News Network', studio: 'Studio Split', minimal: 'Minimal Corporate' }[c]}</button>`).join('')}</div>
    ${tv(`player.html?preview=${id}&embed&concept=${cs}`)}<p class="small muted">Television mockup. Plays the intro and the content in a loop with this announcement's real settings.</p>`);
  $$('[data-pc]').forEach(b => b.onclick = () => previewModal(id, b.dataset.pc));
}
$('#modal .card').style.maxWidth = '980px';

/* ----- create / edit wizard ----- */
const TYPES = [['text', 'Text announcement', 'Headline on branded motion background', 'corporate'], ['image', 'Image announcement', 'PNG, JPG, WebP or SVG', 'corporate'], ['video', 'Video announcement', 'MP4, MOV or WebM', 'corporate'], ['joiner', 'New joiner', 'Photo + details → animated welcome', 'joiner'], ['executive', 'Executive message', 'Leadership portrait or video', 'management'], ['breaking', 'Breaking news', 'Red treatment, P1 priority', 'breaking'], ['partner', 'Partner news', 'Co-branded technology story', 'partner'], ['countdown', 'Event countdown', 'Live days / hours / minutes', 'events'], ['seasonal', 'Seasonal greeting', 'National Day, Ramadan, Eid', 'nationalday'], ['visitor', 'Visitor welcome', 'Reception guest screen', 'visitor']];
const STEPS = ['Type', 'Content', 'Media', 'Template', 'Playback', 'Schedule', 'Preview & publish'];
V.create = {
  html() {
    if (!ui.wiz) { ui.wiz = GBM.ann({ id: GBM.uid('ann'), status: 'draft', demo: false, type: 'text', start: null, end: new Date(Date.now() + 14 * 864e5).toISOString() }); ui.wiz._playlists = ['main']; ui.step = 0; }
    const w = ui.wiz; w._playlists = w._playlists || S.playlists.filter(p => p.items.includes(w.id)).map(p => p.id);
    const isEdit = !!byId(w.id);
    const body = [this.s0, this.s1, this.s2, this.s3, this.s4, this.s5, this.s6][ui.step].call(this, w);
    return `<div class="card"><div class="row" style="justify-content:space-between"><div class="steps" style="margin:0">${STEPS.map((s, i) => `<button data-step="${i}" class="${i === ui.step ? 'on' : ''}">${i + 1}. ${s}</button>`).join('')}</div><span class="small muted">${isEdit ? 'Editing' : 'New'} · Asia/Qatar time</span></div>
      <div style="margin-top:18px">${body}</div>
      <div class="row" style="margin-top:20px;justify-content:space-between"><button class="btn ghost" id="wBack" ${ui.step ? '' : 'disabled'}>Back</button>
      <div class="row"><button class="btn ghost" id="wCancel">Cancel</button><button class="btn ghost" id="wDraft">Save as draft</button>${ui.step < 6 ? '<button class="btn" id="wNext">Continue</button>' : ''}</div></div></div>`;
  },
  s0(w) { return `<div class="types">${TYPES.map(([k, l, d]) => `<button data-type="${k}" class="${w.type === k || (k === 'image' && w.type === 'image') ? 'on' : ''}"><b>${l}</b><span>${d}</span></button>`).join('')}</div>`; },
  s1(w) {
    const p = w.person || {};
    return `<div class="form">
      <label class="f wide">Headline<input type="text" id="title" value="${esc(w.title)}" maxlength="90"><span class="h">Keep TV headlines under about 60 characters for readability at a distance.</span></label>
      <label class="f">Subtitle<input type="text" id="subtitle" value="${esc(w.subtitle)}"></label>
      <label class="f">Category<select id="category">${Object.entries(C).filter(([k]) => k !== 'channel').map(([k, c]) => `<option value="${k}" ${w.category === k ? 'selected' : ''}>${c.name}</option>`).join('')}</select></label>
      <label class="f">Arabic headline<input type="text" id="titleAr" dir="rtl" value="${esc(w.titleAr)}"></label>
      <label class="f">Arabic subtitle<input type="text" id="subtitleAr" dir="rtl" value="${esc(w.subtitleAr)}"></label>
      <label class="f wide">Description<textarea id="description">${esc(w.description)}</textarea></label>
      <label class="f">Department<input type="text" id="department" value="${esc(w.department)}"></label>
      <label class="f">Source<input type="text" id="source" value="${esc(w.source)}"></label>
      <label class="f">QR code destination<input type="url" id="qr" value="${esc(w.qr)}" placeholder="https://"></label>
      <label class="f">Priority<select id="priority">${Object.entries(GBM.PRIORITY).map(([k, l]) => `<option value="${k}" ${w.priority === k ? 'selected' : ''}>${k} · ${l}</option>`).join('')}</select></label>
      ${w.type === 'joiner' || w.type === 'executive' ? `<label class="f">Full name<input type="text" id="p_name" value="${esc(p.name)}"></label><label class="f">Job title<input type="text" id="p_title" value="${esc(p.title)}"></label><label class="f">Department<input type="text" id="p_dept" value="${esc(p.dept)}"></label>
        <label class="f">Photograph<input type="file" id="p_photo" accept="image/png,image/jpeg,image/webp"><span class="h">${p.photoId ? 'Photo uploaded. Choose a file to replace it.' : 'Cropped to a circle automatically.'}</span></label>` : ''}
      ${w.type === 'countdown' ? `<label class="f">Count down to<input type="datetime-local" id="countdownTo" value="${toLocalInput(w.countdownTo)}"></label>` : ''}
      ${w.category === 'government' ? `<div class="hl wide">Government content needs an official source, source URL and original publication date, and cannot play until a reviewer marks it verified.</div>` : ''}
    </div>`;
  },
  s2(w) {
    const m = w.media;
    return `<div class="drop" id="drop" tabindex="0">Drop images or videos here, or <u>choose files</u><div class="small">PNG, JPG, WebP, SVG (sanitised) · MP4, MOV, WebM · PDF and PowerPoint conversion arrives with the media service</div><input type="file" id="file" accept="image/png,image/jpeg,image/webp,image/svg+xml,video/mp4,video/quicktime,video/webm" hidden></div>
      <div id="upmsg" class="small" style="margin-top:10px"></div>
      ${m ? `<div class="row" style="margin-top:14px"><div id="mthumb"></div><div><b>${esc(m.name)}</b><div class="small muted">${m.kind} · ${m.w}×${m.h}${m.dur ? ' · ' + GBM.fmtDur(m.dur) : ''} · ${(m.size / 1048576).toFixed(1)} MB</div>
        <div class="row" style="margin-top:8px"><label class="f" style="font-weight:400"><span>Fit</span><select id="fit" style="width:auto"><option value="contain" ${w.fit !== 'cover' ? 'selected' : ''}>Contain with blurred fill (never crops)</option><option value="cover" ${w.fit === 'cover' ? 'selected' : ''}>Fill the screen (crops edges)</option></select></label>
        <button class="btn sm ghost" id="rmMedia">Remove media</button></div></div></div>` : '<p class="muted small">No media: GBM LIVE will generate a branded motion background from the category and text.</p>'}
      ${S.media.length ? `<h2 style="margin-top:18px">Or pick from the media library</h2><div class="row">${S.media.slice(-8).map(x => `<button class="btn sm ghost" data-pick="${x.id}">${esc(x.name)}</button>`).join('')}</div>` : ''}`;
  },
  s3(w) {
    return `<div class="form"><label class="f">Layout<select id="layout"><option value="news" ${w.layout !== 'fullscreen' ? 'selected' : ''}>Branded broadcast layout (follows each screen's concept)</option><option value="fullscreen" ${w.layout === 'fullscreen' ? 'selected' : ''}>Fullscreen content</option></select></label>
      <label class="f">Introduction template<select id="i_tpl">${Object.entries(GBM.INTRO_TEMPLATES).map(([k, l]) => `<option value="${k}" ${w.intro.template === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <label class="f">Introduction length (seconds)<input type="number" id="i_dur" min="0" max="12" step=".5" value="${w.intro.duration}"></label>
      <label class="f"><span>Introduction</span><select id="i_on"><option value="1" ${w.intro.enabled ? 'selected' : ''}>Enabled</option><option value="0" ${!w.intro.enabled ? 'selected' : ''}>Disabled</option></select></label></div>
      <p class="small muted">Preview any template in Motion Graphics. When an intro plays (every item, only on category change, or at intervals) is set in Brand &amp; System Settings.</p>`;
  },
  s4(w) {
    return `<div class="form"><label class="f">Display duration (seconds)<input type="number" id="duration" min="3" max="600" value="${w.duration}"></label>
      ${w.media && w.media.kind === 'video' ? `<label class="f">Video<select id="playToEnd"><option value="1" ${w.playToEnd ? 'selected' : ''}>Play until it finishes (${w.media.dur ? GBM.fmtDur(w.media.dur) : 'auto'})</option><option value="0" ${!w.playToEnd ? 'selected' : ''}>Loop for the display duration</option></select></label><label class="f">Volume (%)<input type="number" id="volume" min="0" max="100" value="${w.volume ?? 80}"></label>` : ''}
      <label class="f"><span>Lower-third</span><select id="lowerThird"><option value="1" ${w.lowerThird ? 'selected' : ''}>Show</option><option value="0" ${!w.lowerThird ? 'selected' : ''}>Hide</option></select></label>
      <label class="f"><span>Ticker</span><select id="tickerOn"><option value="1" ${w.ticker !== false ? 'selected' : ''}>Show</option><option value="0" ${w.ticker === false ? 'selected' : ''}>Hide during this item</option></select></label>
      <label class="f"><span>Channel branding</span><select id="brandingOff"><option value="0" ${!w.brandingOff ? 'selected' : ''}>Show top bar</option><option value="1" ${w.brandingOff ? 'selected' : ''}>Hide top bar</option></select></label>
      <label class="f">Minimum gap between repeats (minutes)<input type="number" id="minGapMin" min="0" value="${w.minGapMin || 0}"></label></div>
      <p class="small muted">Slot length including intro and transition: <b>${GBM.fmtDur(GBM.itemSeconds(w))}</b></p>`;
  },
  s5(w) {
    return `<div class="form"><label class="f">Start (Doha)<input type="datetime-local" id="start" value="${toLocalInput(w.start)}"><span class="h">Leave empty to start immediately.</span></label>
      <label class="f">End (Doha)<input type="datetime-local" id="end" value="${toLocalInput(w.end)}"><span class="h">Expired items stop playing automatically, also offline.</span></label>
      <label class="f">Visibility<select id="visibility">${['internal', 'selected screens', 'public website', 'internal and public', 'social media export'].map(v => `<option ${w.visibility === v ? 'selected' : ''}>${v}</option>`).join('')}</select><span class="h">New items default to internal. Public pages only ever show items marked public.</span></label>
      <div class="f wide">Target screens<div class="row" id="targets"><label class="chip"><input type="checkbox" value="all" ${w.targets.includes('all') ? 'checked' : ''}> All screens</label>${S.screens.map(s => `<label class="chip"><input type="checkbox" value="${s.id}" ${w.targets.includes(s.id) ? 'checked' : ''}> ${esc(s.name)}</label>`).join('')}</div></div>
      <div class="f wide">Add to playlists<div class="row" id="pls">${S.playlists.map(p => `<label class="chip"><input type="checkbox" value="${p.id}" ${w._playlists.includes(p.id) ? 'checked' : ''}> ${esc(p.name)}</label>`).join('')}</div></div></div>`;
  },
  s6(w) {
    return `<div class="grid split"><div><div id="pvwrap"></div><div class="row" style="margin-top:12px"><button class="btn ghost sm" id="pvRefresh">Refresh preview</button>${['network', 'studio', 'minimal'].map(c => `<button class="btn sm ghost" data-pvc="${c}">${c}</button>`).join('')}</div></div>
      <div class="card" style="box-shadow:0 0 0 1px var(--line)"><h2>Ready to publish</h2><table class="small">${[['Headline', w.title], ['Category', C[w.category].name], ['Intro', w.intro.enabled ? GBM.INTRO_TEMPLATES[w.intro.template] : 'Off'], ['Slot', GBM.fmtDur(GBM.itemSeconds(w))], ['Starts', w.start ? fmtDT(w.start) : 'Immediately'], ['Ends', w.end ? fmtDT(w.end) : 'No expiry'], ['Screens', w.targets.join(', ')], ['Playlists', w._playlists.map(id => S.playlists.find(p => p.id === id).name).join(', ') || 'None'], ['Visibility', w.visibility]].map(([k, v]) => `<tr><td class="muted">${k}</td><td>${esc(v)}</td></tr>`).join('')}</table>
      ${!w.title ? '<p class="small" style="color:var(--red)">Add a headline before publishing.</p>' : ''}
      <div class="row" style="margin-top:14px"><button class="btn ghost" id="wSubmit">Submit for approval</button><button class="btn" id="wPublish" ${w.title ? '' : 'disabled'}>${w.start && Date.parse(w.start) > Date.now() ? 'Schedule' : 'Publish now'}</button></div></div></div>`;
  },
  read() {
    const w = ui.wiz; const v = id => { const e = document.getElementById(id); return e ? e.value : undefined; };
    ['title', 'subtitle', 'titleAr', 'subtitleAr', 'description', 'department', 'source', 'qr', 'priority', 'layout', 'visibility', 'fit'].forEach(k => { const x = v(k); if (x !== undefined) w[k] = x; });
    if (v('category') !== undefined && v('category') !== w.category) { w.category = v('category'); const t = C[w.category].intro; w.intro = { enabled: t !== 'none', template: t, duration: GBM.INTRO_DEFAULT_SEC[t] }; }
    if (v('p_name') !== undefined) { w.person = Object.assign(w.person || {}, { name: v('p_name'), title: v('p_title'), dept: v('p_dept') }); w.person.initials = (w.person.name || '').split(/\s+/).map(s => s[0] || '').join('').slice(0, 2).toUpperCase(); if (w.type === 'joiner' && w.person.name && !w.subtitle) w.subtitle = `${w.person.name} · ${w.person.title}`; }
    if (v('countdownTo') !== undefined) w.countdownTo = fromLocalInput(v('countdownTo'));
    if (v('i_tpl') !== undefined) { w.intro = { template: v('i_tpl'), duration: +v('i_dur') || 0, enabled: v('i_on') === '1' && v('i_tpl') !== 'none' }; }
    if (v('duration') !== undefined) { w.duration = Math.max(3, +v('duration') || 10); w.lowerThird = v('lowerThird') === '1'; w.brandingOff = v('brandingOff') === '1'; w.ticker = v('tickerOn') !== '0'; w.minGapMin = +v('minGapMin') || 0; if (v('playToEnd') !== undefined) { w.playToEnd = v('playToEnd') === '1'; w.volume = +v('volume'); } }
    if (v('start') !== undefined) { w.start = fromLocalInput(v('start')); w.end = fromLocalInput(v('end')); w.targets = $$('#targets input:checked').map(i => i.value); if (!w.targets.length) w.targets = ['all']; w._playlists = $$('#pls input:checked').map(i => i.value); }
  },
  persist(status) {
    const w = ui.wiz; this.read(); if (status) w.status = status;
    const clean = Object.assign({}, w); const pls = clean._playlists || []; delete clean._playlists;
    const i = S.announcements.findIndex(a => a.id === w.id); if (i >= 0) S.announcements[i] = clean; else S.announcements.push(clean);
    S.playlists.forEach(p => { const has = p.items.includes(w.id); if (pls.includes(p.id) && !has) { const ci = p.items.indexOf('close'); ci >= 0 ? p.items.splice(ci, 0, w.id) : p.items.push(w.id); } if (!pls.includes(p.id) && has) p.items = p.items.filter(x => x !== w.id); });
  },
  after() {
    const self = this, w = ui.wiz;
    $$('[data-step]').forEach(b => b.onclick = () => { self.read(); ui.step = +b.dataset.step; render(); });
    $('#wBack').onclick = () => { self.read(); ui.step--; render(); };
    if ($('#wNext')) $('#wNext').onclick = () => { self.read(); ui.step++; render(); };
    $('#wCancel').onclick = () => { ui.wiz = null; go('list'); };
    $('#wDraft').onclick = () => { self.persist(byId(w.id) && w.status !== 'draft' ? null : 'draft'); commit('edit', `Saved “${w.title || 'Untitled'}”`); toast('Saved'); };
    $$('[data-type]').forEach(b => b.onclick = () => { const t = TYPES.find(x => x[0] === b.dataset.type); w.type = t[0] === 'partner' || t[0] === 'seasonal' ? 'text' : t[0] === 'breaking' ? 'text' : t[0]; w.category = t[3]; const it = C[w.category].intro; w.intro = { enabled: it !== 'none', template: it, duration: GBM.INTRO_DEFAULT_SEC[it] }; if (t[0] === 'breaking') w.priority = 'P1'; if (t[0] === 'seasonal') w.layout = 'fullscreen'; if (t[0] === 'joiner') { w.title = w.title || 'Welcome to the GBM family'; w.end = new Date(Date.now() + 14 * 864e5).toISOString(); } if (t[0] === 'visitor') { w.title = 'GBM Qatar welcomes'; w.end = new Date(Date.now() + 864e5).toISOString(); } if (t[0] === 'countdown') w.countdownTo = w.countdownTo || new Date(Date.now() + 30 * 864e5).toISOString(); ui.step = 1; render(); });
    const pp = $('#p_photo'); if (pp) pp.onchange = async () => { const f = pp.files[0]; if (!f) return; self.read(); w.person = w.person || {}; w.person.photoId = await GBM.mediaPut(f); toast('Photo uploaded'); };
    const drop = $('#drop'); if (drop) {
      const fi = $('#file'); drop.onclick = () => fi.click(); drop.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') fi.click(); };
      drop.ondragover = e => { e.preventDefault(); drop.classList.add('over'); }; drop.ondragleave = () => drop.classList.remove('over');
      drop.ondrop = e => { e.preventDefault(); drop.classList.remove('over'); handleFiles([...e.dataTransfer.files]); };
      fi.onchange = () => handleFiles([...fi.files]);
      if (w.media) GBM.mediaURL(w.media).then(u => { if (!u || !$('#mthumb')) return; $('#mthumb').innerHTML = w.media.kind === 'video' ? `<video class="thumb" src="${u}" muted></video>` : `<img class="thumb" src="${u}" alt="">`; });
      $$('[data-pick]').forEach(b => b.onclick = () => { w.media = S.media.find(m => m.id === b.dataset.pick); if (w.type === 'text') w.type = w.media.kind; render(); });
      if ($('#rmMedia')) $('#rmMedia').onclick = () => { w.media = null; render(); };
    }
    if (ui.step === 6) {
      const pv = c => { self.persist(); GBM.save(S, 'edit'); $('#pvwrap').innerHTML = tv(`player.html?preview=${w.id}&embed&concept=${c || 'network'}&t=${Date.now()}`); };
      if (!byId(w.id)) { w.status = w.status || 'draft'; } pv();
      $('#pvRefresh').onclick = () => pv(); $$('[data-pvc]').forEach(b => b.onclick = () => pv(b.dataset.pvc));
      $('#wSubmit').onclick = () => { self.persist('pending'); commit('edit', `Submitted “${w.title}” for approval`); toast('Submitted for approval'); ui.wiz = null; ui.filter = 'pending'; go('list'); };
      $('#wPublish').onclick = () => { self.persist('approved'); const a = byId(w.id); a.publishedAt = new Date().toISOString(); commit('edit', `Published “${w.title}”`); toast(a.start && Date.parse(a.start) > Date.now() ? 'Scheduled' : 'Published to the selected screens'); ui.wiz = null; go('timeline'); };
    }
  }
};
async function handleFiles(files) {
  const w = ui.wiz; const msg = $('#upmsg'); V.create.read();
  for (const f of files.slice(0, 10)) {
    const ok = /^(image\/(png|jpeg|webp|svg\+xml)|video\/(mp4|quicktime|webm))$/.test(f.type);
    if (!ok) { msg.innerHTML = `<span style="color:var(--red)">${esc(f.name)}: this format is not supported yet.</span>`; continue; }
    if (f.size > 500 * 1048576) { msg.textContent = `${f.name} is larger than 500 MB.`; continue; }
    if (f.type === 'image/svg+xml') { const t = await f.text(); if (/<script|on\w+\s*=|javascript:|<foreignObject/i.test(t)) { msg.innerHTML = `<span style="color:var(--red)">${esc(f.name)} contains scripts and was rejected.</span>`; continue; } }
    const dup = S.media.find(m => m.name === f.name && m.size === f.size);
    if (dup) { w.media = dup; msg.textContent = `${f.name} is already in the library, so the existing copy is used.`; continue; }
    msg.textContent = `Uploading ${f.name}…`;
    const kind = f.type.startsWith('video') ? 'video' : 'image'; const url = URL.createObjectURL(f);
    const meta = await new Promise(r => { if (kind === 'image') { const i = new Image(); i.onload = () => r({ w: i.naturalWidth, h: i.naturalHeight }); i.onerror = () => r({ w: 0, h: 0 }); i.src = url; } else { const v = document.createElement('video'); v.preload = 'metadata'; v.onloadedmetadata = () => r({ w: v.videoWidth, h: v.videoHeight, dur: v.duration }); v.onerror = () => r({ w: 0, h: 0 }); v.src = url; } });
    const id = await GBM.mediaPut(f);
    const m = { id, kind, name: f.name, size: f.size, type: f.type, w: meta.w, h: meta.h, dur: meta.dur, at: new Date().toISOString() };
    S.media.push(m); w.media = m; if (['text', 'image', 'video'].includes(w.type)) w.type = kind;
    if (kind === 'video' && meta.dur) { w.playToEnd = true; w.duration = Math.ceil(meta.dur); }
    const warn = meta.w && (meta.w < 1280 || meta.h < 720) ? ` Resolution ${meta.w}×${meta.h} is below HD and may look soft on large screens.` : '';
    msg.textContent = `Uploaded ${f.name}.${warn}`;
    GBM.save(S, 'media');
  }
  const t = msg.textContent; render(); $('#upmsg').textContent = t;
}

/* ----- timeline ----- */
V.timeline = {
  html() {
    const pl = S.playlists.find(p => p.id === ui.pl) || S.playlists[0]; ui.pl = pl.id;
    const on = online(); const playing = new Set(S.screens.filter(s => s.playlist === pl.id && on[s.id]).map(s => on[s.id].ann));
    const z = ui.zoom; let acc = 0;
    const blocks = pl.items.map((id, i) => {
      const a = byId(id); if (!a) return '';
      const why = GBM.whyNot(a, Date.now()); const secs = GBM.itemSeconds(a); const intro = a.intro && a.intro.enabled ? a.intro.duration : 0;
      const c = C[a.category]; acc += why ? 0 : secs;
      return `<div class="blk ${ui.sel.has(i) ? 'sel' : ''} ${a.hidden ? 'hid' : ''} ${why && !a.hidden ? 'inel' : ''} ${playing.has(a.id) ? 'now' : ''}" draggable="true" data-i="${i}" style="width:${Math.max(110, secs * z)}px" title="${esc(a.title)}${why ? ' — not playing: ' + why : ''}">
        <div class="cb" style="background-color:${c.color};border-bottom:2px solid ${c.accent}"></div>
        <div class="in">${intro ? `<div class="intro" style="width:${Math.max(16, intro * z)}px">INTRO ${intro}s</div>` : ''}<div class="bd"><b>${esc(a.title)}</b><span class="t">${String(i + 1).padStart(2, '0')} · ${a.duration}s${a.playToEnd ? ' · to end' : ''}</span><span class="small muted">${why ? esc(why) : esc(c.name)}</span></div></div>
        ${playing.has(a.id) ? '<span class="nowtag">ON AIR</span>' : ''}<div class="rs" data-rs="${i}" title="Drag to change duration"></div></div>`;
    }).join('');
    const total = playlistSecs(pl, true), all = playlistSecs(pl, false);
    const ticks = []; for (let s = 0; s <= all + 30; s += 30) ticks.push(`<span style="position:absolute;left:${s * z}px">${GBM.fmtDur(s)}</span>`);
    return `<div class="card"><div class="tl-head"><select id="plSel" style="width:auto">${S.playlists.map(p => `<option value="${p.id}" ${p.id === pl.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select>
      <span class="chip ok">Loop ${GBM.fmtDur(total)} on air</span><span class="chip">${pl.items.length} items · ${GBM.fmtDur(all)} if all were eligible</span>
      <span class="small muted">Screens: ${S.screens.filter(s => s.playlist === pl.id).map(s => esc(s.name)).join(', ') || 'none'}</span><div style="flex:1"></div>
      <label class="small muted row">Zoom <input type="range" id="zoom" min="2" max="14" value="${z}"></label></div>
      <div class="row" style="margin-bottom:12px">
        <button class="btn sm ghost" id="tUndo" ${ui.undo.length ? '' : 'disabled'}>Undo</button><button class="btn sm ghost" id="tRedo" ${ui.redo.length ? '' : 'disabled'}>Redo</button>
        <button class="btn sm ghost" data-t="copy">Copy</button><button class="btn sm ghost" data-t="paste" ${ui.clip.length ? '' : 'disabled'}>Paste</button><button class="btn sm ghost" data-t="dup">Duplicate</button>
        <button class="btn sm ghost" data-t="hide">Hide / unhide</button><button class="btn sm ghost" data-t="remove">Remove from playlist</button>
        <button class="btn sm ghost" id="tAdd">Add item</button><button class="btn sm ghost" id="tSaveAs">Save as new playlist</button><button class="btn sm" id="tPreview">Preview playlist</button></div>
      <div class="tl"><div style="min-width:${all * z + 200}px"><div class="tl-ruler">${ticks.join('')}</div><div class="tl-track" id="track">${blocks}</div></div></div>
      <div class="legend" style="margin-top:12px"><span>Drag blocks to reorder · drag a block's right edge to change its duration · click to select, Shift-click for several · Delete key removes · Ctrl+Z / Ctrl+Y</span></div>
      <div class="legend" style="margin-top:8px"><span><span class="sw" style="background:repeating-linear-gradient(135deg,rgba(63,193,224,.5) 0 3px,transparent 3px 6px)"></span> intro</span><span>dashed amber = in the playlist but not eligible now (scheduled, expired, draft…)</span><span>striped = hidden</span></div></div>
      <div class="card" style="margin-top:16px"><h2>Running order</h2><div class="scroll"><table class="stack"><thead><tr><th>#</th><th>Content</th><th>Intro</th><th>Display</th><th>Starts at (loop)</th><th>State</th></tr></thead><tbody>${(() => { let t = 0; return pl.items.map((id, i) => { const a = byId(id); if (!a) return ''; const why = GBM.whyNot(a, Date.now()); const st = why ? '—' : GBM.fmtDur(t); if (!why) t += GBM.itemSeconds(a); return `<tr><td>${String(i + 1).padStart(2, '0')}</td><td>${esc(a.title)}</td><td>${a.intro.enabled ? a.intro.duration + ' s' : '—'}</td><td>${a.playToEnd ? 'to end' : a.duration + ' s'}</td><td>${st}</td><td>${chip(statusOf(a))}</td></tr>`; }).join(''); })()}</tbody></table></div></div>`;
  },
  snap() { const pl = S.playlists.find(p => p.id === ui.pl); ui.undo.push(JSON.stringify({ items: pl.items, anns: S.announcements.map(a => [a.id, a.duration, a.hidden]) })); ui.undo = ui.undo.slice(-50); ui.redo = []; },
  restore(j) { const d = JSON.parse(j); const pl = S.playlists.find(p => p.id === ui.pl); pl.items = d.items; d.anns.forEach(([id, du, h]) => { const a = byId(id); if (a) { a.duration = du; a.hidden = h; } }); },
  cur() { const pl = S.playlists.find(p => p.id === ui.pl); return JSON.stringify({ items: pl.items, anns: S.announcements.map(a => [a.id, a.duration, a.hidden]) }); },
  after() {
    const self = this; const pl = S.playlists.find(p => p.id === ui.pl);
    $('#plSel').onchange = e => { ui.pl = e.target.value; ui.sel.clear(); ui.undo = []; ui.redo = []; render(); };
    $('#zoom').oninput = e => { ui.zoom = +e.target.value; render(); };
    let dragI = null;
    $$('.blk').forEach(b => {
      const i = +b.dataset.i;
      b.onclick = e => { if (e.shiftKey || e.metaKey || e.ctrlKey) { ui.sel.has(i) ? ui.sel.delete(i) : ui.sel.add(i); } else { ui.sel = new Set([i]); } render(); };
      b.ondblclick = () => { const a = byId(pl.items[i]); ui.wiz = JSON.parse(JSON.stringify(a)); ui.step = 1; go('create', { keep: true }); };
      b.ondragstart = e => { dragI = i; b.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(i)); };
      b.ondragend = () => b.classList.remove('dragging');
      b.ondragover = e => { e.preventDefault(); $$('.blk').forEach(x => x.classList.remove('dropL')); b.classList.add('dropL'); };
      b.ondrop = e => { e.preventDefault(); if (dragI == null || dragI === i) return; self.snap(); const [x] = pl.items.splice(dragI, 1); pl.items.splice(dragI < i ? i - 1 : i, 0, x); ui.sel = new Set([dragI < i ? i - 1 : i]); commit('order', `Reordered “${pl.name}”`); };
    });
    $('#track').ondragover = e => e.preventDefault();
    $('#track').ondrop = e => { if (e.target.id !== 'track' || dragI == null) return; self.snap(); const [x] = pl.items.splice(dragI, 1); pl.items.push(x); commit('order', `Reordered “${pl.name}”`); };
    $$('[data-rs]').forEach(h => h.onpointerdown = e => {
      e.preventDefault(); e.stopPropagation(); const i = +h.dataset.rs; const a = byId(pl.items[i]); const x0 = e.clientX, d0 = a.duration; const blk = h.parentElement; self.snap();
      blk.draggable = false; h.setPointerCapture(e.pointerId);
      h.onpointermove = ev => { a.duration = Math.max(3, Math.round(d0 + (ev.clientX - x0) / ui.zoom)); blk.style.width = Math.max(110, GBM.itemSeconds(a) * ui.zoom) + 'px'; blk.querySelector('.t').textContent = `${String(i + 1).padStart(2, '0')} · ${a.duration}s`; };
      h.onpointerup = () => { h.onpointermove = null; commit('edit', `Set “${a.title}” to ${a.duration}s`); };
    });
    const selIds = () => [...ui.sel].sort((a, b) => a - b);
    $('#tUndo').onclick = () => { ui.redo.push(self.cur()); self.restore(ui.undo.pop()); commit('order', 'Undo on timeline'); };
    $('#tRedo').onclick = () => { ui.undo.push(self.cur()); self.restore(ui.redo.pop()); commit('order', 'Redo on timeline'); };
    $$('[data-t]').forEach(b => b.onclick = () => {
      const t = b.dataset.t; const s = selIds(); if (!s.length && t !== 'paste') return toast('Select one or more blocks first');
      if (t === 'copy') { ui.clip = s.map(i => pl.items[i]); toast(`Copied ${s.length}`); return render(); }
      self.snap();
      if (t === 'paste') { const at = s.length ? s[s.length - 1] + 1 : pl.items.length; pl.items.splice(at, 0, ...ui.clip); commit('order', `Pasted ${ui.clip.length} item(s)`); }
      if (t === 'dup') { const at = s[s.length - 1] + 1; pl.items.splice(at, 0, ...s.map(i => pl.items[i])); commit('order', 'Duplicated on timeline'); }
      if (t === 'hide') { s.forEach(i => { const a = byId(pl.items[i]); a.hidden = !a.hidden; }); commit('edit', 'Toggled hidden on timeline'); }
      if (t === 'remove') { pl.items = pl.items.filter((_, i) => !ui.sel.has(i)); ui.sel.clear(); commit('order', `Removed ${s.length} from “${pl.name}”`); }
    });
    $('#tAdd').onclick = () => { const opts = S.announcements.filter(a => !a.deleted && !pl.items.includes(a.id)); modal(`<h2>Add to “${esc(pl.name)}”</h2><table>${opts.map(a => `<tr><td>${esc(a.title)}<div class="small muted">${esc(C[a.category].name)}</div></td><td>${chip(statusOf(a))}</td><td style="text-align:right"><button class="btn sm" data-add="${a.id}">Add</button></td></tr>`).join('') || '<tr><td>Everything is already in this playlist.</td></tr>'}</table><div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn ghost" data-close>Done</button></div>`); $$('[data-add]').forEach(b => b.onclick = () => { self.snap(); const ci = pl.items.indexOf('close'); ci >= 0 ? pl.items.splice(ci, 0, b.dataset.add) : pl.items.push(b.dataset.add); b.disabled = true; b.textContent = 'Added'; GBM.save(S, 'order'); }); };
    $('#tSaveAs').onclick = () => { modal(`<h2>Save as new playlist</h2><label class="f">Name<input type="text" id="npn" value="${esc(pl.name)} (copy)"></label><div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn ghost" data-close>Cancel</button><button class="btn" id="npGo">Save</button></div>`); $('#npGo').onclick = () => { const id = GBM.uid('pl'); S.playlists.push({ id, name: $('#npn').value || 'New playlist', items: [...pl.items] }); ui.pl = id; closeModal(); commit('edit', 'Created playlist ' + $('#npn')?.value); render(); }; };
    $('#tPreview').onclick = () => { modal(`<div class="row" style="justify-content:space-between"><h2 style="margin:0">${esc(pl.name)}</h2><button class="btn sm ghost" data-close>Close</button></div><div style="margin-top:12px">${tv(`player.html?screen=_preview&playlist=${pl.id}&embed`)}</div><p class="small muted">Plays the whole playlist from the start, as a screen would.</p>`); };
  },
  key(e) {
    if (view !== 'timeline' || /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && ui.undo.length) { e.preventDefault(); $('#tUndo').click(); }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y' && ui.redo.length) { e.preventDefault(); $('#tRedo').click(); }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c') $('[data-t=copy]').click();
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v' && ui.clip.length) $('[data-t=paste]').click();
    if ((e.key === 'Delete' || e.key === 'Backspace') && ui.sel.size) $('[data-t=remove]').click();
  },
  tick() { if (!document.querySelector('.blk.dragging') && !document.querySelector('[data-rs]:active')) { const y = scrollY, x = $('.tl') && $('.tl').scrollLeft; $('#view').innerHTML = this.html(); this.after(); scrollTo(0, y); if ($('.tl')) $('.tl').scrollLeft = x; } }
};
document.addEventListener('keydown', e => V.timeline.key(e));
V.timeline.update = V.timeline.tick;

/* ----- breaking news / broadcast now ----- */
V.breaking = {
  html() {
    const o = S.override && !S.override.dismissed && (!S.override.expiresAt || Date.parse(S.override.expiresAt) > Date.now()) ? S.override : null;
    const f = ui.brk || (ui.brk = { priority: 'P1', title: '', titleAr: '', message: '', mode: 'fullscreen', minutes: 10, targets: ['all'], audio: true, intro: true });
    return `${o ? `<div class="card" style="box-shadow:0 0 0 2px var(--red);margin-bottom:16px" id="ovStatus"></div>` : ''}
    <div class="grid split"><div class="card"><h2>Broadcast now</h2><div class="form">
      <label class="f">Priority<select id="b_pr"><option value="P1" ${f.priority === 'P1' ? 'selected' : ''}>P1 · Breaking news</option><option value="P0" ${f.priority === 'P0' ? 'selected' : ''}>P0 · Emergency</option></select></label>
      <label class="f">Display<select id="b_mode"><option value="fullscreen" ${f.mode === 'fullscreen' ? 'selected' : ''}>Fullscreen alert</option><option value="scroll" ${f.mode === 'scroll' ? 'selected' : ''}>Scrolling alert over normal programming</option></select></label>
      <label class="f wide">Headline<input type="text" id="b_title" value="${esc(f.title)}" placeholder="Fire drill at 11:00 today"></label>
      <label class="f wide">Arabic headline<input type="text" id="b_titleAr" dir="rtl" value="${esc(f.titleAr)}"></label>
      <label class="f wide">Message<textarea id="b_msg">${esc(f.message)}</textarea></label>
      <label class="f">Return to normal programming after (minutes)<input type="number" id="b_min" min="1" max="1440" value="${f.minutes}"></label>
      <label class="f">Image (optional)<input type="file" id="b_img" accept="image/*"></label>
      <div class="f wide">Send to<div class="row" id="b_t"><label class="chip"><input type="checkbox" value="all" ${f.targets.includes('all') ? 'checked' : ''}> All connected screens</label>${S.screens.map(s => `<label class="chip"><input type="checkbox" value="${s.id}" ${f.targets.includes(s.id) ? 'checked' : ''}> ${esc(s.name)}</label>`).join('')}</div></div>
      <label class="chip"><input type="checkbox" id="b_audio" ${f.audio ? 'checked' : ''}> Audio notification</label><label class="chip"><input type="checkbox" id="b_intro" ${f.intro ? 'checked' : ''}> Breaking News intro</label>
    </div><div class="row" style="margin-top:16px"><button class="btn red" id="b_go">Review and broadcast</button></div>
    <p class="small muted">GBM LIVE supplements, and does not replace, the building's established emergency communication systems.</p></div>
    <div class="card"><h2>Recent broadcasts</h2>${S.overrideHistory.length ? `<table>${S.overrideHistory.slice(0, 8).map(h => `<tr><td>${esc(h.title)}<div class="small muted">${fmtDT(h.sentAt)} · ${h.priority} · ${h.mode}</div></td><td class="small">${h.endedBy ? esc(h.endedBy) : ''}</td></tr>`).join('')}</table>` : '<div class="empty">No broadcasts yet.</div>'}</div></div>`;
  },
  read() { const f = ui.brk; f.priority = $('#b_pr').value; f.mode = $('#b_mode').value; f.title = $('#b_title').value.trim(); f.titleAr = $('#b_titleAr').value.trim(); f.message = $('#b_msg').value.trim(); f.minutes = Math.max(1, +$('#b_min').value || 10); f.targets = $$('#b_t input:checked').map(i => i.value); f.audio = $('#b_audio').checked; f.intro = $('#b_intro').checked; },
  after() {
    const self = this;
    $('#b_img').onchange = async e => { const fl = e.target.files[0]; if (fl) { ui.brk.mediaId = await GBM.mediaPut(fl); toast('Image attached'); } };
    $('#b_go').onclick = () => {
      self.read(); const f = ui.brk; if (!f.title) return toast('Add a headline first');
      if (!f.targets.length) return toast('Choose at least one screen');
      const on = online(); const tg = f.targets.includes('all') ? S.screens : S.screens.filter(s => f.targets.includes(s.id));
      modal(`<h2 style="color:var(--red)">Confirm ${f.priority === 'P0' ? 'emergency' : 'breaking news'} broadcast</h2>
        <div style="background:radial-gradient(circle at 50% 40%,#8a1020,#0a0f24 75%);color:#fff;border-radius:10px;padding:26px;aspect-ratio:16/9;display:flex;flex-direction:column;justify-content:center"><span style="align-self:flex-start;background:#fff;color:#D7263D;font-weight:900;padding:4px 10px;letter-spacing:.1em;font-size:13px">${f.priority === 'P0' ? 'EMERGENCY' : 'BREAKING NEWS'}</span><div style="font-size:30px;font-weight:900;margin-top:12px;line-height:1.1">${esc(f.title)}</div>${f.titleAr ? `<div class="ar" dir="rtl" style="font-size:22px;margin-top:6px;text-align:left">${esc(f.titleAr)}</div>` : ''}<div style="opacity:.85;margin-top:8px">${esc(f.message)}</div></div>
        <p>Interrupts programming on <b>${tg.length} screen(s)</b> for ${f.minutes} minutes (${f.mode}), then returns to the schedule automatically.</p>
        <table class="small">${tg.map(s => `<tr><td>${esc(s.name)}</td><td>${on[s.id] ? '<span class="dot on"></span> online' : '<span class="dot off"></span> offline: will receive it on reconnect if still active'}</td></tr>`).join('')}</table>
        <div class="row" style="justify-content:flex-end;margin-top:16px"><button class="btn ghost" data-close>Cancel</button><button class="btn red" id="b_conf">Broadcast now</button></div>`);
      $('#b_conf').onclick = () => {
        const now = Date.now(); const o = { id: GBM.uid('ov'), priority: f.priority, title: f.title, titleAr: f.titleAr, message: f.message, mode: f.mode, targets: f.targets.includes('all') ? ['all'] : f.targets, audio: f.audio, intro: f.intro, mediaId: f.mediaId || null, sentAt: new Date(now).toISOString(), expiresAt: new Date(now + f.minutes * 60e3).toISOString() };
        S.override = o; S.overrideHistory.unshift(Object.assign({}, o)); closeModal(); ui.brk = null; commit('override', `Broadcast ${o.priority}: “${o.title}”`); toast('Broadcasting'); render();
      };
    };
    this.update();
  },
  update() {
    const e = $('#ovStatus'); if (!e) { if (S.override && !S.override.dismissed && Date.parse(S.override.expiresAt) > Date.now()) render(); return; }
    const o = S.override; if (!o || o.dismissed || Date.parse(o.expiresAt) <= Date.now()) return render();
    const on = online(); const tg = o.targets.includes('all') ? S.screens : S.screens.filter(s => o.targets.includes(s.id));
    const left = Math.max(0, Date.parse(o.expiresAt) - Date.now());
    e.innerHTML = `<div class="row" style="justify-content:space-between"><div><span class="chip bad">ON AIR · ${o.priority}</span> <b style="font-size:18px;margin-left:6px">${esc(o.title)}</b><div class="small muted">Sent ${fmtDT(o.sentAt)} · returns to programming in ${GBM.fmtDur(left / 1000)}</div></div><button class="btn red" id="ovEnd">End broadcast and resume</button></div>
      <table class="small" style="margin-top:12px"><thead><tr><th>Screen</th><th>Delivery</th></tr></thead>${tg.map(s => `<tr><td>${esc(s.name)}</td><td>${on[s.id] ? (on[s.id].ack === o.id ? '<span class="chip ok">Acknowledged · on screen</span>' : '<span class="chip warn">Online · delivering</span>') : '<span class="chip bad">Offline · player not running</span>'}</td></tr>`).join('')}</table>`;
    $('#ovEnd').onclick = () => { S.override.dismissed = true; const h = S.overrideHistory.find(x => x.id === o.id); if (h) h.endedBy = 'Ended manually'; commit('override', `Ended broadcast “${o.title}”`); toast('Normal programming resumed'); render(); };
  },
  tick() { this.update(); }
};

/* ----- ticker ----- */
V.ticker = {
  html() {
    return `<div class="card"><div class="row" style="justify-content:space-between"><h2 style="margin:0">Ticker messages</h2><div class="row"><label class="chip"><input type="checkbox" id="tkVis" ${S.settings.tickerVisible !== false ? 'checked' : ''}> Ticker visible</label><label class="small muted row">Speed <input type="range" id="tkSpd" min="40" max="200" value="${S.settings.tickerSpeed}"></label></div></div>
      <div class="scroll"><table class="stack" style="margin-top:10px"><thead><tr><th>On</th><th>English</th><th>Arabic</th><th>Priority</th><th>Expires</th><th></th></tr></thead><tbody>${S.ticker.map((t, i) => `<tr><td><input type="checkbox" data-tk-on="${i}" ${t.enabled !== false ? 'checked' : ''} aria-label="Enabled"></td><td><input type="text" data-tk-en="${i}" value="${esc(t.text)}"></td><td><input type="text" dir="rtl" data-tk-ar="${i}" value="${esc(t.textAr || '')}"></td><td><select data-tk-pr="${i}"><option value="">Normal</option><option value="high" ${t.priority === 'high' ? 'selected' : ''}>High</option></select></td><td><input type="datetime-local" data-tk-end="${i}" value="${toLocalInput(t.end)}"></td><td><div class="row" style="gap:4px"><button class="btn sm ghost" data-tk-up="${i}" aria-label="Move up">↑</button><button class="btn sm ghost" data-tk-del="${i}" style="color:var(--red)">Delete</button></div></td></tr>`).join('')}</tbody></table></div>
      <div class="row" style="margin-top:12px"><button class="btn" id="tkAdd">Add message</button><span class="small muted">Edits go live on every screen as you type.</span></div></div>`;
  },
  after() {
    const save = (m) => { GBM.save(S, 'ticker'); if (m) commit('ticker', m); };
    $('#tkVis').onchange = e => { S.settings.tickerVisible = e.target.checked; commit('ticker', 'Ticker visibility changed'); };
    $('#tkSpd').onchange = e => { S.settings.tickerSpeed = +e.target.value; commit('ticker', 'Ticker speed ' + e.target.value); };
    $$('[data-tk-on]').forEach(x => x.onchange = () => { S.ticker[x.dataset.tkOn].enabled = x.checked; save(); });
    $$('[data-tk-en]').forEach(x => x.onchange = () => { S.ticker[x.dataset.tkEn].text = x.value; save(); });
    $$('[data-tk-ar]').forEach(x => x.onchange = () => { S.ticker[x.dataset.tkAr].textAr = x.value; save(); });
    $$('[data-tk-pr]').forEach(x => x.onchange = () => { S.ticker[x.dataset.tkPr].priority = x.value; save(); });
    $$('[data-tk-end]').forEach(x => x.onchange = () => { S.ticker[x.dataset.tkEnd].end = fromLocalInput(x.value); save(); });
    $$('[data-tk-del]').forEach(x => x.onclick = () => { S.ticker.splice(+x.dataset.tkDel, 1); commit('ticker', 'Deleted ticker message'); });
    $$('[data-tk-up]').forEach(x => x.onclick = () => { const i = +x.dataset.tkUp; if (i) { [S.ticker[i - 1], S.ticker[i]] = [S.ticker[i], S.ticker[i - 1]]; commit('ticker', 'Reordered ticker'); } });
    $('#tkAdd').onclick = () => { S.ticker.push({ id: GBM.uid('t'), text: 'New message', enabled: true }); commit('ticker', 'Added ticker message'); };
  },
  update() { if (!document.activeElement || !document.activeElement.matches('#view input')) { $('#view').innerHTML = this.html(); this.after(); } }
};

/* ----- screens ----- */
V.screens = {
  html() {
    return `<div class="card scroll"><div class="row" style="justify-content:space-between;margin-bottom:10px"><h2 style="margin:0">Office televisions</h2><button class="btn" id="addScr">Add new screen</button></div>
    <div class="row" style="margin-bottom:10px"><button class="btn ghost sm" id="shareDash">Share dashboard link</button><span class="small muted">Each screen's <b>Link &amp; QR</b> button gives the address to type into that TV's kiosk browser.</span></div>
    <table class="stack"><thead><tr><th>Screen</th><th>Status</th><th>Now playing</th><th>Playlist</th><th>Concept</th><th>Language</th><th>Player</th><th></th></tr></thead><tbody id="scrRows"></tbody></table>
    <p class="small muted">A screen shows online while its player is running (open Live Broadcast to start all four). Storage, cache and Android device health arrive with the Android TV app in Phase 5.</p></div>`;
  },
  update() {
    const on = online();
    $('#scrRows').innerHTML = S.screens.map(s => { const h = on[s.id]; return `<tr><td><b>${esc(s.name)}</b><div class="small muted">${esc(s.location)}</div></td><td>${h ? '<span class="chip ok"><span class="dot on"></span>Online</span>' : '<span class="chip bad">Offline</span>'}<div class="small muted">${h ? 'seen ' + Math.round((Date.now() - h.at) / 1000) + 's ago' : (GBM.heartbeats()[s.id] ? 'last seen ' + fmtDT(new Date(GBM.heartbeats()[s.id].at).toISOString()) : 'never connected')}</div></td>
      <td class="small">${h ? esc(h.now) : '—'}</td>
      <td><select data-sp="${s.id}">${S.playlists.map(p => `<option value="${p.id}" ${p.id === s.playlist ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></td>
      <td><select data-sc="${s.id}">${['network', 'studio', 'minimal'].map(c => `<option ${c === s.concept ? 'selected' : ''}>${c}</option>`).join('')}</select></td>
      <td><select data-sl="${s.id}">${[['en', 'English'], ['ar', 'Arabic'], ['bi', 'Bilingual']].map(([k, l]) => `<option value="${k}" ${k === s.lang ? 'selected' : ''}>${l}</option>`).join('')}</select></td>
      <td class="small">${h ? esc(h.app) + '<div class="muted">' + esc(h.res) + '</div>' : '—'}</td>
      <td><div class="row" style="gap:4px"><button class="btn sm" data-share="${s.id}">Link &amp; QR</button><button class="btn sm ghost" data-open="${s.id}">Open player</button><button class="btn sm ghost" data-sync="${s.id}">Sync now</button><button class="btn sm ghost" data-rm="${s.id}" style="color:var(--red)">Revoke</button></div></td></tr>`; }).join('');
    $$('[data-sp]').forEach(x => x.onchange = () => { S.screens.find(s => s.id === x.dataset.sp).playlist = x.value; commit('jump', 'Changed playlist'); });
    $$('[data-sc]').forEach(x => x.onchange = () => { S.screens.find(s => s.id === x.dataset.sc).concept = x.value; commit('edit', 'Changed concept'); });
    $$('[data-sl]').forEach(x => x.onchange = () => { S.screens.find(s => s.id === x.dataset.sl).lang = x.value; commit('jump', 'Changed language'); });
    $$('[data-open]').forEach(x => x.onclick = () => modal(`<div class="row" style="justify-content:space-between"><h2 style="margin:0">${esc(S.screens.find(s => s.id === x.dataset.open).name)}</h2><button class="btn sm ghost" data-close>Close</button></div><div style="margin-top:12px">${tv('player.html?screen=' + x.dataset.open)}</div>`));
    $$('[data-share]').forEach(x => x.onclick = () => shareScreen(S.screens.find(s => s.id === x.dataset.share)));
    $$('[data-sync]').forEach(x => x.onclick = () => { GBM.save(S, 'reset'); toast('Sync requested'); });
    $$('[data-rm]').forEach(x => x.onclick = () => { const s = S.screens.find(z => z.id === x.dataset.rm); modal(`<h2>Revoke ${esc(s.name)}?</h2><p>The device credential is revoked and the TV returns to its pairing screen. You can pair it again later.</p><div class="row" style="justify-content:flex-end"><button class="btn ghost" data-close>Cancel</button><button class="btn red" id="rvGo">Revoke</button></div>`); $('#rvGo').onclick = () => { S.screens = S.screens.filter(z => z.id !== s.id); closeModal(); commit('edit', `Revoked screen ${s.name}`); }; });
  },
  after() { this.update(); $('#addScr').onclick = pairFlow; $('#shareDash').onclick = () => shareLink('Dashboard for colleagues', baseURL() + 'index.html', 'Colleagues open this on their computer and sign in with the Google account you invited under Users & Roles.'); }, tick() { this.update(); }
};
const baseURL = () => location.href.split(/[?#]/)[0].replace(/[^/]*$/, '');
function qrSVG(url) { try { const q = qrcode(0, 'M'); q.addData(url); q.make(); return q.createSvgTag({ cellSize: 5, margin: 2, scalable: true }); } catch (e) { return ''; } }
function shareScreen(sc) {
  shareLink(`${sc.name} TV`, `${baseURL()}player.html?screen=${encodeURIComponent(sc.id)}`, `Type this address into the kiosk browser's Start URL on the ${esc(sc.name)} TV (see the TV setup guide). Scan the QR code with a phone to check what this screen plays.`);
}
function shareLink(title, url, help) {
  const local = /^(localhost|127\.|\[::1\])/.test(location.hostname), sandbox = /claude\.ai|claudeusercontent|anthropic/.test(location.hostname);
  const warn = sandbox ? 'This address is your private Claude preview, so other people and TVs cannot open it. Host GBM LIVE first, then share from there.'
    : local ? 'This is a localhost address, which only works on this computer. On other devices, replace "localhost" with this PC\'s network address (run ipconfig to find it).' : '';
  const qr = qrSVG(url);
  modal(`<div class="row" style="justify-content:space-between"><h2 style="margin:0">${esc(title)}</h2><button class="btn sm ghost" data-close>Close</button></div>
    ${warn ? `<p class="lg-note" style="margin-top:12px">${esc(warn)}</p>` : ''}
    <div class="grid" style="grid-template-columns:200px minmax(0,1fr);gap:18px;align-items:center;margin-top:12px">
      <div style="background:#fff;border-radius:10px;padding:8px;width:200px">${qr || '<div class="small" style="color:#333;padding:20px">QR code needs internet access</div>'}</div>
      <div><label class="small muted">Address</label><div class="row"><input type="text" id="shUrl" readonly value="${esc(url)}"><button class="btn" id="shCopy">Copy</button></div>
      <p class="small">${help}</p><p class="small muted">Anyone with a player link can watch that screen. Keep TV links inside GBM until the server version adds device pairing.</p></div></div>`);
  $('#shCopy').onclick = async () => { try { await navigator.clipboard.writeText(url); toast('Link copied'); } catch (e) { $('#shUrl').select(); toast('Press Ctrl+C to copy'); } };
}
function pairFlow() {
  const code = String(Math.floor(100000 + Math.random() * 900000)); const exp = Date.now() + 10 * 60e3; let tries = 0;
  modal(`<h2>Add new screen</h2><div class="grid" style="grid-template-columns:minmax(0,1fr) minmax(0,1fr)"><div><div class="small muted">Simulated TV (in production this is the Android TV app after install)</div>
    <div style="background:#06142B;color:#fff;border-radius:10px;aspect-ratio:16/9;display:grid;place-items:center;text-align:center;margin-top:6px"><div><b style="font-size:20px">GBM <span style="color:#6DBD4F">LIVE</span></b><div class="small" style="opacity:.7">Enter this code in the dashboard</div><div class="pair">${code}</div><div class="small" style="opacity:.6">Expires in 10 minutes</div></div></div></div>
    <div class="form" style="grid-template-columns:1fr"><label class="f">Pairing code<input type="text" id="pc" inputmode="numeric" maxlength="6" autocomplete="off"></label><label class="f">Screen name<input type="text" id="pn" placeholder="Meeting Room 2"></label><label class="f">Location<input type="text" id="ploc" placeholder="3rd floor"></label><label class="f">Playlist<select id="ppl">${S.playlists.map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join('')}</select></label><div id="pmsg" class="small"></div></div></div>
    <div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn ghost" data-close>Cancel</button><button class="btn" id="pGo">Pair screen</button></div>`);
  $('#pGo').onclick = () => {
    if (Date.now() > exp) return $('#pmsg').textContent = 'This code has expired. Restart pairing on the TV.';
    if (++tries > 5) return $('#pmsg').textContent = 'Too many attempts. Wait and restart pairing on the TV.';
    if ($('#pc').value.trim() !== code) return $('#pmsg').innerHTML = `<span style="color:var(--red)">Code does not match (${5 - tries} attempts left).</span>`;
    const id = ($('#pn').value || 'screen').toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-' + code.slice(0, 3);
    S.screens.push({ id, name: $('#pn').value || 'New screen', location: $('#ploc').value || '', playlist: $('#ppl').value, concept: 'network', lang: 'en', credential: 'dev_' + Math.random().toString(36).slice(2, 10) + '…(revocable)' });
    closeModal(); commit('edit', `Paired screen ${$('#pn')?.value || id}`); toast('Screen paired. It starts broadcasting as soon as its player opens.');
  };
}

/* ----- simulator ----- */
V.sim = {
  html() {
    const at = ui.simAt || new Date(Date.now() + 864e5).toISOString();
    return `<div class="card"><div class="form"><label class="f">Date and time (Doha)<input type="datetime-local" id="simAt" value="${toLocalInput(at)}"></label><label class="f">Screen<select id="simScr">${S.screens.map(s => `<option value="${s.id}" ${s.id === ui.simScreen ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label></div><div id="simOut" style="margin-top:16px"></div></div>`;
  },
  after() {
    const run = () => {
      ui.simAt = fromLocalInput($('#simAt').value); ui.simScreen = $('#simScr').value; const t = Date.parse(ui.simAt); const sc = S.screens.find(s => s.id === ui.simScreen); const pl = S.playlists.find(p => p.id === sc.playlist);
      const el = GBM.eligible(S, sc.playlist, t, sc.id); const o = GBM.activeOverride(S, sc.id, t);
      const out = pl.items.map(byId).filter(Boolean).filter(a => GBM.whyNot(a, t, sc.id));
      $('#simOut').innerHTML = `${o ? `<div class="hl" style="background:rgba(215,38,61,.12)">A ${o.priority} override is active at this time: “${esc(o.title)}”.</div>` : ''}
        <h2>Playing on ${esc(sc.name)} at ${fmtDT(ui.simAt)} · loop ${GBM.fmtDur(el.reduce((x, a) => x + GBM.itemSeconds(a), 0))}</h2>
        ${el.length ? `<table>${el.map((a, i) => `<tr><td>${i + 1}</td><td>${esc(a.title)}</td><td class="small muted">${esc(C[a.category].name)}</td><td class="small">${GBM.fmtDur(GBM.itemSeconds(a))}</td></tr>`).join('')}</table>` : '<div class="empty">Nothing eligible: the GBM fallback loop would play.</div>'}
        <h2 style="margin-top:18px">In the playlist but not playing</h2>${out.length ? `<table>${out.map(a => `<tr><td>${esc(a.title)}</td><td>${chip([GBM.whyNot(a, t, sc.id), 'warn'])}</td></tr>`).join('')}</table>` : '<div class="muted small">None.</div>'}`;
    };
    $('#simAt').onchange = run; $('#simScr').onchange = run; run();
  }
};

/* ----- motion graphics gallery ----- */
V.motion = {
  html() {
    return `<div class="grid split"><div class="card"><h2>${esc(GBM.INTRO_TEMPLATES[ui.motion])}</h2>${tv(`player.html?intro=${ui.motion}&embed`)}<p class="small muted">Real-time rendering at 1920×1080. In production, the complex cinematic templates are also pre-rendered to MP4 (Remotion) for the most reliable Android TV playback, with these real-time versions as the on-device fallback.</p></div>
      <div class="card"><h2>Introduction templates</h2><div class="grid" style="gap:8px">${Object.entries(GBM.INTRO_TEMPLATES).filter(([k]) => k !== 'none').map(([k, l]) => `<button class="btn ${k === ui.motion ? '' : 'ghost'}" data-mo="${k}" style="justify-content:space-between">${l}<span class="small">${GBM.INTRO_DEFAULT_SEC[k]}s</span></button>`).join('')}</div>
      <p class="small muted">Each announcement chooses its template, length and on/off in the editor. Categories set the default.</p></div></div>`;
  },
  after() { $$('[data-mo]').forEach(b => b.onclick = () => { ui.motion = b.dataset.mo; render(); }); }
};

/* ----- analytics ----- */
V.analytics = {
  html() {
    const L = GBM.playLog(); const comp = L.filter(l => l.status === 'completed'); const secs = comp.reduce((t, l) => t + l.secs, 0);
    const by = {}; comp.forEach(l => by[l.title] = (by[l.title] || 0) + 1); const top = Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 8); const mx = top[0] ? top[0][1] : 1;
    const bys = {}; L.forEach(l => bys[l.screen] = (bys[l.screen] || 0) + 1);
    const cats = {}; S.announcements.filter(a => !a.deleted).forEach(a => cats[a.category] = (cats[a.category] || 0) + 1); const cm = Math.max(...Object.values(cats));
    return `<div class="grid kpis">${[['Completed playbacks', comp.length], ['Playback time', GBM.fmtDur(secs)], ['Interrupted', L.filter(l => l.status === 'interrupted').length], ['Playback errors', L.filter(l => l.status === 'error').length], ['Announcements published', S.announcements.filter(a => a.status === 'approved' && !a.deleted).length], ['Screens reporting', Object.keys(bys).length]].map(([l, n]) => `<div class="card kpi"><div class="l">${l}</div><div class="n">${n}</div></div>`).join('')}</div>
    <div class="grid split" style="margin-top:16px"><div class="card"><h2>Most played (completed)</h2>${top.map(([t, n]) => `<div style="margin:8px 0"><div class="row small" style="justify-content:space-between"><span>${esc(t)}</span><b>${n}</b></div><div style="height:8px;background:var(--chip);border-radius:4px"><div style="height:8px;width:${n / mx * 100}%;background:var(--acc);border-radius:4px"></div></div></div>`).join('') || '<div class="empty">No plays yet. Keep a player open for a few minutes.</div>'}</div>
    <div class="card"><h2>Content by category</h2>${Object.entries(cats).sort((a, b) => b[1] - a[1]).map(([k, n]) => `<div class="row small" style="margin:6px 0"><span style="width:150px">${esc(C[k].name)}</span><div style="flex:1;height:8px;background:var(--chip);border-radius:4px"><div style="height:8px;width:${n / cm * 100}%;background:${C[k].color};border-radius:4px"></div></div><b>${n}</b></div>`).join('')}</div></div>
    <div class="card" style="margin-top:16px"><div class="row" style="justify-content:space-between"><h2 style="margin:0">Proof of play</h2><button class="btn sm ghost" id="csv">Copy as CSV</button></div><p class="small muted">Counts are playbacks on screens, not people who watched.</p>
    <div class="scroll"><table class="stack"><thead><tr><th>Announcement</th><th>ID</th><th>Screen</th><th>Start (Doha)</th><th>End</th><th>Seconds</th><th>Status</th></tr></thead><tbody>${L.slice(-80).reverse().map(l => `<tr><td>${esc(l.title)}</td><td class="small muted">${esc(l.ann)}</td><td>${esc(l.screen)}</td><td class="small">${fmtDT(l.start)}</td><td class="small">${fmtDT(l.end)}</td><td>${l.secs}</td><td>${chip([l.status, l.status === 'completed' ? 'ok' : l.status === 'error' ? 'bad' : 'warn'])}</td></tr>`).join('') || '<tr><td colspan="7"><div class="empty">No playback recorded yet.</div></td></tr>'}</tbody></table></div></div>`;
  },
  after() { $('#csv').onclick = async () => { const L = GBM.playLog(); const csv = 'announcement_id,title,screen_id,start,end,seconds,status\n' + L.map(l => [l.ann, '"' + String(l.title).replace(/"/g, '""') + '"', l.screen, l.start, l.end, l.secs, l.status].join(',')).join('\n'); try { await navigator.clipboard.writeText(csv); toast(`Copied ${L.length} rows`); } catch (e) { modal(`<h2>Proof of play CSV</h2><textarea style="min-height:300px">${esc(csv)}</textarea><div class="row" style="justify-content:flex-end;margin-top:10px"><button class="btn" data-close>Close</button></div>`); } }; },
  tick() { const y = scrollY; $('#view').innerHTML = this.html(); this.after(); scrollTo(0, y); }
};

/* ----- media library ----- */
V.media = {
  html() {
    return `<div class="card"><div class="row" style="justify-content:space-between"><h2 style="margin:0">Media library</h2><button class="btn" id="mNew">Upload in a new announcement</button></div>
      ${S.media.length ? `<div class="grid gal" style="margin-top:14px">${S.media.map(m => `<div><div id="mt-${m.id}" class="thumb" style="width:100%"></div><b class="small">${esc(m.name)}</b><div class="small muted">${m.kind} · ${m.w}×${m.h}${m.dur ? ' · ' + GBM.fmtDur(m.dur) : ''} · used by ${S.announcements.filter(a => a.media && a.media.id === m.id).length}</div></div>`).join('')}</div>` : '<div class="empty">No uploads yet. Upload a PNG or MP4 from Create Announcement, step 3.</div>'}
      <p class="small muted">Prototype storage is this browser (IndexedDB). Production stores media in Azure Blob Storage behind expiring signed URLs, with server-side transcoding (FFmpeg), checksums and malware scanning.</p></div>`;
  },
  after() { $('#mNew').onclick = () => { go('create'); ui.step = 2; render(); }; S.media.forEach(async m => { const u = await GBM.mediaURL(m); const e = $('#mt-' + m.id); if (u && e) e.outerHTML = m.kind === 'video' ? `<video class="thumb" style="width:100%" src="${u}" muted controls></video>` : `<img class="thumb" style="width:100%;object-fit:contain" src="${u}" alt="">`; }); }
};

/* ----- categories ----- */
V.categories = {
  html() { return `<div class="card scroll"><table class="stack"><thead><tr><th></th><th>Category</th><th>Arabic</th><th>Default intro</th><th>Items</th></tr></thead><tbody>${Object.entries(C).filter(([k]) => k !== 'channel').map(([k, c]) => `<tr><td><span class="sw" style="width:28px;height:18px;background:${c.color};box-shadow:inset -8px 0 0 ${c.accent}"></span></td><td><b>${c.name}</b></td><td class="ar" dir="rtl" style="text-align:left">${c.ar}</td><td>${GBM.INTRO_TEMPLATES[c.intro]}</td><td>${S.announcements.filter(a => a.category === k && !a.deleted).length}</td></tr>`).join('')}</tbody></table><p class="small muted">Creating, reordering and restyling custom categories arrives in Phase 3 with the database.</p></div>`; }
};

/* ----- brand & settings ----- */
V.brand = {
  html() {
    const s = S.settings;
    return `<div class="grid split"><div class="card"><h2>Playback</h2><div class="form">
      <label class="f">Introductions play<select id="st_intro"><option value="always" ${s.introMode === 'always' ? 'selected' : ''}>Before every announcement</option><option value="category" ${s.introMode === 'category' ? 'selected' : ''}>Only when the category changes</option><option value="interval" ${s.introMode === 'interval' ? 'selected' : ''}>At most every 5 minutes</option></select></label>
      <label class="f">Up Next preview<select id="st_up"><option value="1" ${s.upNext ? 'selected' : ''}>Show 5 seconds before the end</option><option value="0" ${!s.upNext ? 'selected' : ''}>Off</option></select></label>
      <label class="f">TV-safe margin (% of width)<input type="number" id="st_safe" min="0" max="8" step=".5" value="${s.safeMargin}"></label>
      <label class="f">Player audio<select id="st_audio"><option value="0" ${!s.audio ? 'selected' : ''}>Muted</option><option value="1" ${s.audio ? 'selected' : ''}>On</option></select></label></div>
      <div class="row" style="margin-top:14px"><button class="btn" id="st_save">Save settings</button></div></div>
      <div class="card"><h2>Brand</h2><p class="small">Screens use the official GBM logo you supplied (GBM-4.0-Logo-1.svg). Upload a different logo here only to override it.</p>
      <label class="f">Logo<input type="file" id="st_logo" accept="image/png,image/svg+xml"></label>
      <p class="small muted">GBM green #6DBD4F comes from the logo file; blue #2B3B93 and teal #237C76 are sampled from GBM's own broadcast videos. Navy, maroon (national occasions) and red (breaking news only) are working choices until the brand guidelines arrive.</p>
      <div class="row">${['#2B3B93', '#237C76', '#6DBD4F', '#0B2545', '#3FC1E0', '#8A1538', '#D7263D'].map(c => `<span class="sw" style="width:36px;height:36px;border-radius:8px;background:${c}" title="${c}"></span>`).join('')}</div>
      <h2 style="margin-top:20px">Demo data</h2><p class="small muted">Restores the sample announcements, playlists and screens and clears the play log.</p><button class="btn ghost" id="st_reset" style="color:var(--red)">Reset demo data</button></div></div>`;
  },
  after() {
    $('#st_save').onclick = () => { const s = S.settings; s.introMode = $('#st_intro').value; s.upNext = $('#st_up').value === '1'; s.safeMargin = +$('#st_safe').value; s.audio = $('#st_audio').value === '1'; commit('edit', 'Updated playback settings'); toast('Saved'); };
    $('#st_logo').onchange = async e => { const f = e.target.files[0]; if (!f) return; if (f.type === 'image/svg+xml' && /<script|on\w+\s*=/i.test(await f.text())) return toast('That SVG contains scripts and was rejected'); S.settings.logoId = await GBM.mediaPut(f); commit('reset', 'Uploaded logo'); toast('Logo applied. Screens reload it on their next sync.'); };
    $('#st_reset').onclick = () => { modal(`<h2>Reset demo data?</h2><p>Your edits, uploads references and the play log are cleared.</p><div class="row" style="justify-content:flex-end"><button class="btn ghost" data-close>Cancel</button><button class="btn red" id="rsGo">Reset</button></div>`); $('#rsGo').onclick = () => { S = GBM.reset(); normalize(); closeModal(); toast('Demo data restored'); render(); }; };
  }
};

V.audit = { html() { return `<div class="card scroll"><table class="stack"><thead><tr><th>When (Doha)</th><th>Who</th><th>Action</th></tr></thead><tbody>${S.audit.map(a => `<tr><td class="small">${fmtDT(a.at)}</td><td class="small">${esc(a.who)}</td><td>${esc(a.msg)}</td></tr>`).join('') || '<tr><td colspan="3"><div class="empty">No activity yet.</div></td></tr>'}</tbody></table></div>`; } };


/* ---------- sign-in, roles, onboarding ---------- */
const initials = n => String(n).replace(/\(.*\)/, '').trim().split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase();
function showLogin() {
  let el = $('#login'); if (!el) { el = document.createElement('div'); el.id = 'login'; document.body.appendChild(el); }
  const users = S.users.filter(u => u.active !== false);
  el.innerHTML = `<div class="lg-card" role="dialog" aria-labelledby="lgT">
    <div class="lg-brand"><img src="logo.svg" alt="GBM"><span>LIVE</span></div>
    <h1 id="lgT">Sign in to GBM LIVE</h1>
    <p class="muted">Broadcast control for GBM Qatar office screens.</p>
    <div id="gWrap">${A.authConfig(S.settings).googleClientId ? '<div id="gBtn" class="lg-g"></div>' : `<div class="lg-note"><b>Google sign-in is not set up yet.</b> A Super Admin adds the Google client ID under Users &amp; Roles, Sign-in settings. Until then, use a demo account below.</div>`}</div>
    <p class="small" id="gErr" role="alert" style="color:#FF8A95"></p>
    <p class="small muted">Sign in with the Google account a GBM LIVE admin invited. There is no separate GBM LIVE password.</p>
    <details class="lg-demo" ${A.authConfig(S.settings).googleClientId ? '' : 'open'}><summary>Use a prototype demo account</summary>
    <div class="lg-users">${users.map(u => `<button class="lg-user" data-uid="${esc(u.id)}"><span class="av">${esc(initials(u.name))}</span><span class="t"><b>${esc(u.name)}</b><small>${esc(A.ROLES[u.role].name)} · ${esc(A.ROLES[u.role].desc)}</small></span></button>`).join('')}</div>
    <p class="small muted">Demo accounts have no password and exist only in this browser. Each one shows what that role can and cannot do.</p></details>
  </div>`;
  el.style.display = 'flex'; document.body.classList.add('locked');
  googleButton();
  el.querySelectorAll('[data-uid]').forEach(b => b.onclick = () => {
    enter(S.users.find(x => x.id === b.dataset.uid));
  });
}
function enter(u, how) {
  A.signIn(u.id); u.lastSignIn = new Date().toISOString(); if (how) u.provider = how;
  commit('edit', how === 'google' ? 'Signed in with Google' : 'Signed in (demo account)'); view = 'dashboard'; render(); afterSignIn();
}
function googleButton() {
  const cfg = A.authConfig(S.settings); if (!cfg.googleClientId || !$('#gBtn')) return;
  const err = t => { $('#gErr').textContent = t; };
  const ready = () => {
    try {
      google.accounts.id.initialize({ client_id: cfg.googleClientId, ux_mode: 'popup', auto_select: false, hd: cfg.allowedDomain || undefined, callback: r => signInGoogle(r && r.credential, cfg, err) });
      google.accounts.id.renderButton($('#gBtn'), { theme: 'filled_black', size: 'large', shape: 'pill', text: 'signin_with', width: 320 });
    } catch (e) { err('Google sign-in could not start. Check the client ID and that this address is an authorised JavaScript origin.'); }
  };
  if (window.google && google.accounts && google.accounts.id) return ready();
  const sc = document.createElement('script'); sc.src = 'https://accounts.google.com/gsi/client'; sc.async = true; sc.onload = ready;
  sc.onerror = () => err('Could not reach Google. Check the internet connection.'); document.head.appendChild(sc);
}
// Only invited, active people get in. Their role comes from Users & Roles, never from Google.
function signInGoogle(credential, cfg, err) {
  const p = A.decodeJwt(credential);
  if (!p || !p.email) return err('Google did not return an account. Try again.');
  if (p.aud !== cfg.googleClientId || (p.exp && p.exp * 1000 < Date.now())) return err('That sign-in could not be checked. Try again.');
  if (p.email_verified === false) return err('That Google account has no verified email address.');
  const email = p.email.toLowerCase();
  if (cfg.allowedDomain && !email.endsWith('@' + cfg.allowedDomain)) return err(`Only @${cfg.allowedDomain} accounts can sign in.`);
  const u = S.users.find(x => x.email.toLowerCase() === email);
  if (!u) return err(`${email} hasn't been invited to GBM LIVE. Ask a Super Admin to add you under Users & Roles.`);
  if (u.active === false) return err('Your GBM LIVE access has been deactivated. Contact a Super Admin.');
  if (p.name && u.invited) u.name = p.name; if (p.picture) u.picture = p.picture; u.invited = false;
  enter(u, 'google');
}
window.__gbmTestGoogle = (cred) => signInGoogle(cred, A.authConfig(S.settings), t => { $('#gErr').textContent = t; });
function hideLogin() { const el = $('#login'); if (el) el.style.display = 'none'; document.body.classList.remove('locked'); }
function renderMe() {
  const u = me(); if (!u) return;
  $('#me').innerHTML = `<button class="mechip" id="meBtn" title="Account"><span class="av">${esc(initials(u.name))}</span><span><b>${esc(u.name)}</b><small>${esc(A.ROLES[u.role].name)}</small></span></button>`;
  $('#meBtn').onclick = () => modal(`<h2>${esc(u.name)}</h2><p class="muted">${esc(u.email)}</p><p><span class="chip ok">${esc(A.ROLES[u.role].name)}</span></p><p>${esc(A.ROLES[u.role].desc)}</p>${permList(u)}
    <div class="row" style="justify-content:flex-end;margin-top:14px"><button class="btn ghost" data-close>Close</button><button class="btn ghost" id="meTour">Show welcome again</button><button class="btn" id="meOut">Sign out</button></div>`) || ($('#meOut').onclick = () => { commit('edit', 'Signed out'); A.signOut(); try { google.accounts.id.disableAutoSelect(); } catch (e) {} closeModal(); render(); }, $('#meTour').onclick = () => { closeModal(); tour(true); });
}
const PERM_LABEL = { 'content.edit': 'Create and edit announcements, playlists, ticker and media', 'content.approve': 'Approve, reject and verify announcements', 'content.delete': 'Delete and restore announcements', 'broadcast.breaking': 'Send breaking news and emergency alerts', 'screens.manage': 'Pair and configure TVs', 'settings.manage': 'Change brand and playback settings', 'users.manage': 'Invite people and change roles' };
const permList = u => `<ul class="perms">${Object.keys(PERM_LABEL).map(p => `<li class="${A.can(u, p) ? 'y' : 'n'}">${A.can(u, p) ? '✓' : '✕'} ${PERM_LABEL[p]}</li>`).join('')}</ul>`;
function noAccess(v) { return `<div class="card"><div class="empty"><h2>Your role can't open ${esc(TITLES[v] || 'this page')}</h2><p class="muted">You are signed in as ${esc(A.ROLES[me().role].name)}. Ask a Super Admin to change your role if you need it.</p><button class="btn" data-go="dashboard" onclick="this.blur()">Back to dashboard</button></div></div>`; }
$('#view').addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b && b.closest('#view')) go(b.dataset.go); });
// Disable actions the signed-in role may not take. The server enforces the same rules in production.
const ACTION_PERM = { approve: 'content.approve', reject: 'content.approve', verify: 'content.approve', edit: 'content.edit', dup: 'content.edit', submit: 'content.edit', hide: 'content.edit', del: 'content.delete', restore: 'content.delete' };
function guard() {
  if (!me()) return;
  $$('[data-a]').forEach(b => { const p = ACTION_PERM[b.dataset.a]; if (p && !can(p)) { b.disabled = true; b.title = 'Your role cannot do this'; b.classList.add('nope'); } });
  $('#quickNew').disabled = !can('content.edit'); $('#quickBreak').disabled = !can('broadcast.breaking');
  $('#quickNew').title = can('content.edit') ? '' : 'Your role cannot create announcements'; $('#quickBreak').title = can('broadcast.breaking') ? '' : 'Only admins can send breaking news';
}
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && b.classList.contains('nope')) { e.stopImmediatePropagation(); e.preventDefault(); toast('Your role cannot do this'); } }, true);

function afterSignIn() {
  const u = me(); if (!u) return;
  if (!S.settings.org && u.role === 'SUPER_ADMIN') return onboarding();
  if (!S.settings.org) { toast('A Super Admin still needs to finish first-time setup'); }
  if (!u.toured) tour();
}
function tour(force) {
  const u = me(); if (!u || (u.toured && !force)) return;
  const start = { SUPER_ADMIN: ['users', 'Invite your team'], BROADCAST_ADMIN: ['timeline', 'Open the broadcast timeline'], EDITOR: ['create', 'Create your first announcement'], APPROVER: ['approvals', 'Review pending items'], SCREEN_OPERATOR: ['screens', 'Pair a TV'], VIEWER: ['live', 'Watch the live screens'] }[u.role];
  modal(`<h2>Welcome, ${esc(u.name.replace(/\s*\(demo\)/, ''))}</h2><p>You are a <b>${esc(A.ROLES[u.role].name)}</b>. ${esc(A.ROLES[u.role].desc)}</p>${permList(u)}
    <p class="small muted">Pages you can't use are greyed out in the menu. Every change you make is recorded in Activity Logs under your name.</p>
    <div class="row" style="justify-content:flex-end;margin-top:14px"><button class="btn ghost" data-close id="tourSkip">Got it</button><button class="btn" id="tourGo">${esc(start[1])}</button></div>`);
  const done = () => { u.toured = true; GBM.save(S, 'edit'); };
  $('#tourSkip').addEventListener('click', done);
  $('#tourGo').onclick = () => { done(); closeModal(); go(start[0]); };
}
function onboarding() {
  const o = { step: 0, name: 'GBM Qatar', tz: 'Asia/Qatar', langs: 'bi', screenName: 'Main Reception', screenLoc: 'Ground floor', concept: 'network', playlist: 'reception', invites: [] };
  const steps = ['Organisation', 'Brand', 'First screen', 'Invite team', 'Done'];
  const draw = () => {
    const head = `<div class="ob-steps">${steps.map((t, i) => `<span class="${i === o.step ? 'on' : i < o.step ? 'done' : ''}">${i + 1}. ${t}</span>`).join('')}</div>`;
    const body = [
      () => `<h2>Set up GBM LIVE</h2><p class="muted">First-time setup. You can change all of this later in Brand & System Settings.</p>
        <label>Organisation name<input type="text" id="obName" value="${esc(o.name)}"></label>
        <label>Time zone<select id="obTz"><option value="Asia/Qatar" selected>Asia/Qatar (Doha, UTC+3)</option></select></label>
        <label>Screen languages<select id="obLang"><option value="en">English</option><option value="ar">Arabic</option><option value="bi" selected>English and Arabic</option></select></label>`,
      () => `<h2>Brand</h2><p class="muted">The official GBM logo and colours are already applied to every screen.</p>
        <div class="ob-brand"><img src="logo.svg" alt="GBM logo"><span style="background:#6DBD4F"></span><span style="background:#2B3B93"></span><span style="background:#237C76"></span></div>
        <p class="small muted">To change the logo later, open Brand & System Settings. Brand guidelines and corporate fonts can be added when GBM shares them.</p>`,
      () => `<h2>Your first screen</h2><p class="muted">Name the first TV. Each screen has its own playlist and broadcast look.</p>
        <label>Screen name<input type="text" id="obSN" value="${esc(o.screenName)}"></label>
        <label>Location<input type="text" id="obSL" value="${esc(o.screenLoc)}"></label>
        <label>Broadcast look<select id="obC">${['network', 'studio', 'minimal'].map(c => `<option value="${c}" ${o.concept === c ? 'selected' : ''}>${c[0].toUpperCase() + c.slice(1)}</option>`).join('')}</select></label>
        <label>Playlist<select id="obP">${S.playlists.map(p => `<option value="${esc(p.id)}" ${o.playlist === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>`,
      () => `<h2>Invite your team</h2><p class="muted">Add the people who will run the channel. They sign in with Google using the email you enter here; no passwords are created or sent.</p>
        <div class="row"><input type="text" id="obIN" placeholder="Full name"><input id="obIE" placeholder="name@company.com" type="email"><select id="obIR">${Object.entries(A.ROLES).filter(([k]) => k !== 'SUPER_ADMIN').map(([k, r]) => `<option value="${k}">${r.name}</option>`).join('')}</select><button class="btn ghost" id="obIA">Add</button></div>
        <p class="small" id="obIErr" style="color:var(--red)"></p>
        <ul class="perms">${o.invites.map(i => `<li class="y">${esc(i.name)} · ${esc(i.email)} · ${esc(A.ROLES[i.role].name)}</li>`).join('') || '<li class="n">Nobody added yet. You can skip this and invite people later.</li>'}</ul>`,
      () => `<h2>You're ready</h2><p>${esc(o.name)} is set up. Point your first TV at this link:</p>
        <p><code>${esc(location.href.replace(/index\.html.*$|\/?$/, '/').replace(/\/\/$/, '/'))}player.html?screen=${esc(o.screenId || 'reception')}</code></p>
        <p class="small muted">The TV setup guide explains the kiosk app and the link for each screen.</p>`
    ][o.step]();
    const last = o.step === steps.length - 1;
    modal(`${head}${body}<div class="row" style="justify-content:flex-end;margin-top:16px">${o.step && !last ? '<button class="btn ghost" id="obBack">Back</button>' : ''}<button class="btn" id="obNext">${last ? 'Go to dashboard' : o.step === 3 && !o.invites.length ? 'Skip for now' : 'Continue'}</button></div>`);
    $('#obBack') && ($('#obBack').onclick = () => { o.step--; draw(); });
    if (o.step === 3) $('#obIA').onclick = () => {
      const name = $('#obIN').value.trim(), email = $('#obIE').value.trim().toLowerCase(), role = $('#obIR').value;
      if (!name) return $('#obIErr').textContent = 'Enter a name.';
      if (!A.validEmail(email)) return $('#obIErr').textContent = 'Enter a valid email address.';
      if (S.users.some(u => u.email === email) || o.invites.some(u => u.email === email)) return $('#obIErr').textContent = 'That person is already on the list.';
      o.invites.push({ name, email, role }); draw();
    };
    $('#obNext').onclick = () => {
      if (o.step === 0) { o.name = $('#obName').value.trim() || 'GBM Qatar'; o.tz = $('#obTz').value; o.langs = $('#obLang').value; }
      if (o.step === 2) {
        o.screenName = $('#obSN').value.trim() || 'Main Reception'; o.screenLoc = $('#obSL').value.trim(); o.concept = $('#obC').value; o.playlist = $('#obP').value;
        const sc = S.screens[0]; Object.assign(sc, { name: o.screenName, location: o.screenLoc, concept: o.concept, playlist: o.playlist }); o.screenId = sc.id;
      }
      if (o.step === 3) o.invites.forEach(i => S.users.push({ id: 'u_' + Math.random().toString(36).slice(2, 9), name: i.name, email: i.email, role: i.role, active: true, invited: true, lastSignIn: null, toured: false }));
      if (o.step === steps.length - 2) { S.settings.org = { name: o.name, tz: o.tz, langs: o.langs, setupAt: new Date().toISOString(), setupBy: me().id }; me().toured = true; commit('edit', `Completed first-time setup${o.invites.length ? `, invited ${o.invites.length} ${o.invites.length === 1 ? 'person' : 'people'}` : ''}`); }
      if (last) { closeModal(); return go('dashboard'); }
      o.step++; draw();
    };
  };
  draw();
}

V.users = {
  html() {
    const u = me(), supers = S.users.filter(x => x.role === 'SUPER_ADMIN' && x.active !== false).length;
    return `<div class="card" style="margin-bottom:16px"><h2>Invite someone</h2>
      <p class="muted small">People sign in with Google using the email you enter here. Their role decides what they can do. No passwords are created or sent from GBM LIVE.</p>
      <div class="row"><input type="text" id="uiN" placeholder="Full name"><input id="uiE" type="email" placeholder="name@company.com"><select id="uiR">${Object.entries(A.ROLES).map(([k, r]) => `<option value="${k}" ${k === 'EDITOR' ? 'selected' : ''}>${r.name}</option>`).join('')}</select><button class="btn" id="uiAdd">Invite</button></div>
      <p class="small" id="uiErr" style="color:var(--red)"></p></div>
      <div class="card scroll"><table class="stack"><thead><tr><th>Person</th><th>Role</th><th>Status</th><th>Last sign-in (Doha)</th><th></th></tr></thead><tbody>
      ${S.users.map(x => { const self = x.id === u.id, lastSuper = x.role === 'SUPER_ADMIN' && supers <= 1 && x.active !== false;
        return `<tr><td><b>${esc(x.name)}</b><div class="small muted">${esc(x.email)}</div></td>
        <td><select data-role="${esc(x.id)}" ${self || lastSuper ? 'disabled title="' + (self ? 'You cannot change your own role' : 'At least one Super Admin is required') + '"' : ''}>${Object.entries(A.ROLES).map(([k, r]) => `<option value="${k}" ${x.role === k ? 'selected' : ''}>${r.name}</option>`).join('')}</select></td>
        <td>${x.active === false ? chip(['Deactivated', 'bad']) : x.invited && !x.lastSignIn ? chip(['Invited', 'warn']) : chip(['Active', 'ok'])}${x.demo ? ' <span class="chip">Demo</span>' : ''}</td>
        <td class="small">${fmtDT(x.lastSignIn)}</td>
        <td>${self ? '<span class="small muted">You</span>' : `<button class="btn ghost sm" data-toggle="${esc(x.id)}" ${lastSuper ? 'disabled title="At least one Super Admin is required"' : ''}>${x.active === false ? 'Reactivate' : 'Deactivate'}</button>`}</td></tr>`; }).join('')}
      </tbody></table></div>
      <div class="card" style="margin-top:16px"><h2>Sign-in settings</h2>
      <p class="muted small">GBM LIVE signs people in with Google. Create an OAuth client ID (type: Web application) in Google Cloud Console, add this site's address as an authorised JavaScript origin, and paste the client ID here. Microsoft sign-in can replace Google later.</p>
      <div class="row"><input type="text" id="gCid" placeholder="1234567890-abc123.apps.googleusercontent.com" value="${esc((S.settings.auth || {}).googleClientId || '')}"><input type="text" id="gDom" placeholder="Allowed email domain (optional)" value="${esc((S.settings.auth || {}).allowedDomain || '')}"><button class="btn" id="gSave">Save</button></div>
      <p class="small muted">This site's origin: <code>${esc(location.origin)}</code></p>
      <p class="small" id="gSErr" style="color:var(--red)"></p></div>
      <div class="card" style="margin-top:16px"><h2>What each role can do</h2><div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(260px,1fr))">${Object.entries(A.ROLES).map(([k, r]) => `<div><b>${r.name}</b><p class="small muted">${r.desc}</p>${permList({ role: k, active: true })}</div>`).join('')}</div></div>`;
  },
  after() {
    $('#uiAdd').onclick = () => {
      const name = $('#uiN').value.trim(), email = $('#uiE').value.trim().toLowerCase(), role = $('#uiR').value;
      if (!name) return $('#uiErr').textContent = 'Enter a name.';
      if (!A.validEmail(email)) return $('#uiErr').textContent = 'Enter a valid email address.';
      if (S.users.some(x => x.email === email)) return $('#uiErr').textContent = 'Someone with that email is already here.';
      S.users.push({ id: 'u_' + Math.random().toString(36).slice(2, 9), name, email, role, active: true, invited: true, lastSignIn: null, toured: false });
      commit('edit', `Invited ${name} as ${A.ROLES[role].name}`); render(); toast(`${name} invited`);
    };
    $('#gSave').onclick = () => {
      const id = $('#gCid').value.trim(), dom = $('#gDom').value.trim().toLowerCase().replace(/^@/, '');
      if (id && !A.validClientId(id)) return $('#gSErr').textContent = 'That does not look like a Google client ID. It ends in .apps.googleusercontent.com.';
      if (dom && !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(dom)) return $('#gSErr').textContent = 'Enter a domain like gbmqatar.com, or leave it empty.';
      const realSuper = S.users.some(x => x.active !== false && x.role === 'SUPER_ADMIN' && !x.demo);
      S.settings.auth = { provider: 'google', googleClientId: id, allowedDomain: dom };
      commit('edit', id ? 'Saved Google sign-in settings' : 'Turned off Google sign-in'); render();
      toast(id ? (realSuper ? 'Saved. Google sign-in is on.' : 'Saved. Now invite yourself as Super Admin with your Google email.') : 'Google sign-in turned off');
    };
    $$('[data-role]').forEach(s => s.onchange = () => { const x = S.users.find(y => y.id === s.dataset.role); const from = x.role; x.role = s.value; commit('edit', `Changed ${x.name} from ${A.ROLES[from].name} to ${A.ROLES[x.role].name}`); render(); });
    $$('[data-toggle]').forEach(b => b.onclick = () => { const x = S.users.find(y => y.id === b.dataset.toggle); x.active = x.active === false; commit('edit', `${x.active ? 'Reactivated' : 'Deactivated'} ${x.name}`); render(); });
  }
};

// Views holding forms or embedded players must not be rebuilt by background updates.
['create', 'sim', 'motion', 'brand', 'media', 'users'].forEach(k => V[k].update = () => {});
render();
if (me()) afterSignIn();
}
