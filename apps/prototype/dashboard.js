/* GBM LIVE — admin dashboard (prototype). All actions persist (localStorage + IndexedDB) and reach open players live. */
{
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const C = GBM.CATEGORIES;
// SERVER: running on the GBM LIVE server (accounts, passwords, publishing). Otherwise a local preview with demo accounts.
const R = GBM.remote, SERVER = R.on;
let S = GBM.load();
const A = GBMAuth;
// A deleted announcement leaves every timeline; where it was is kept so Restore can put it back.
function takeOffTimelines(a) { const from = []; S.playlists.forEach(p => { const i = p.items.indexOf(a.id); if (i >= 0) { from.push([p.id, i]); p.items = p.items.filter(x => x !== a.id); } }); if (from.length) a.deletedFrom = (a.deletedFrom || []).concat(from); }
function putBackOnTimelines(a) { (a.deletedFrom || []).forEach(([pid, i]) => { const p = S.playlists.find(x => x.id === pid); if (p && !p.items.includes(a.id)) p.items.splice(Math.min(i, p.items.length), 0, a.id); }); a.deletedFrom = []; }
// Hours / minutes / seconds boxes that keep a hidden seconds field (#<id>uration style ids: <p>H, <p>M, <p>S) up to date.
function hmsInput(p, secs) { secs = Math.max(0, Math.round(+secs || 0)); const h = Math.floor(secs / 3600), m = Math.floor(secs % 3600 / 60), sc = secs % 60;
  return `<div class="hms" data-hms="${p}"><input type="number" id="${p}H" min="0" max="23" value="${String(h).padStart(2, '0')}" aria-label="Hours"><b>:</b><input type="number" id="${p}M" min="0" max="59" value="${String(m).padStart(2, '0')}" aria-label="Minutes"><b>:</b><input type="number" id="${p}S" min="0" max="59" value="${String(sc).padStart(2, '0')}" aria-label="Seconds"></div>`; }
document.addEventListener('input', e => { const box = e.target.closest && e.target.closest('[data-hms]'); if (!box) return; const p = box.dataset.hms; const g = k => Math.max(0, Math.floor(+($('#' + p + k) || {}).value || 0)); const t = g('H') * 3600 + Math.min(59, g('M')) * 60 + Math.min(59, g('S')); const hid = $('#' + (p === 'dur' ? 'duration' : p)); if (hid) hid.value = t; });
document.addEventListener('change', e => { const box = e.target.closest && e.target.closest('[data-hms]'); if (!box) return; const p = box.dataset.hms; const hid = $('#' + (p === 'dur' ? 'duration' : p)); const t = Math.max(3, +hid.value || 0); hid.value = t; const h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), sc = t % 60; $("#" + p + "H").value = String(h).padStart(2, "0"); $('#' + p + 'M').value = String(m).padStart(2, '0'); $('#' + p + 'S').value = String(sc).padStart(2, '0'); });
function normalize() { S.media = S.media || []; S.audit = S.audit || []; S.overrideHistory = S.overrideHistory || []; S.screens = S.screens || []; if (!SERVER && (!S.users || !S.users.length || S.users.some(u => !A.ROLES[u.role]))) S.users = A.DEMO_USERS.map(u => Object.assign({}, u)); S.settings.org = S.settings.org || null; A.syncRoles(S.settings); }
normalize();
const me = () => { if (SERVER) return R.user && !R.user.mustChange ? R.user : null; const ss = A.session(); const u = ss && S.users.find(x => x.id === ss.userId); return u && u.active !== false ? u : null; };
const can = p => A.can(me(), p, S.settings);
const HRC = A.HR_CATEGORIES;
const canCompose = () => can('content.edit') || can('content.hr');
// HR Admins may only touch New Joiner and Birthday items, on the timelines assigned to them.
const canEditAnn = a => !!a && (can('content.edit') || (can('content.hr') && HRC.includes(a.category)));
const myTimelines = () => { const u = me(); const t = (u && u.timelines) || []; return S.playlists.filter(p => can('content.edit') || !t.length || t.includes(p.id)); };
const AUD = [['all', 'General'], ['guests', 'Guest room'], ['other', 'Other']];
const audLabel = k => (AUD.find(a => a[0] === k) || [0, 'Audience not set'])[1];
// Which permission opens each page. Pages not listed are open to every signed-in role.
const VIEW_PERM = { create: ['content.edit', 'content.hr'], timeline: ['content.edit', 'content.hr'], ticker: 'content.edit', media: 'content.edit', motion: 'content.edit', categories: 'content.edit', breaking: 'broadcast.breaking', screens: 'screens.manage', brand: 'settings.manage', users: 'users.manage' };
const canView = v => !VIEW_PERM[v] || [].concat(VIEW_PERM[v]).some(can);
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
  if (SERVER) { if (msg) R.note(msg); GBM.save(S, why || 'edit'); refresh(); return; }
  if (msg) { S.audit.unshift({ at: new Date().toISOString(), who: me() ? `${me().name} · ${roleName(me().role)}` : 'System', msg }); S.audit = S.audit.slice(0, 300); }
  GBM.save(S, why || 'edit'); refresh();
}
function toast(t) { const e = $('#toast'); e.textContent = t; e.style.display = 'block'; clearTimeout(toast.t); toast.t = setTimeout(() => e.style.display = 'none', 2600); }
function modal(html) { $('#modalBody').innerHTML = html; $('#modal').classList.add('on'); setTimeout(guard); }
function closeModal() { $('#modal').classList.remove('on'); $('#modalBody').innerHTML = ''; }
$('#modal').addEventListener('click', e => { if (e.target.id === 'modal' || e.target.dataset.close != null) closeModal(); });
const byId = id => S.announcements.find(a => a.id === id);
const online = () => { const hb = GBM.heartbeats(); return Object.fromEntries(S.screens.map(s => [s.id, hb[s.id] && (SERVER || Date.now() - hb[s.id].at < 10000) ? hb[s.id] : null])); };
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

/* ----- move or copy an announcement to another timeline, after approval ----- */
const plName = id => (S.playlists.find(p => p.id === id) || { name: id }).name;
const tlReqs = () => (S.tlRequests || []).filter(r => r.status === 'pending');
function tlDesc(r, a) { return `${r.op === 'move' ? 'Move' : 'Copy'} “${(a && a.title) || 'an announcement'}” ${r.op === 'move' && r.from ? `from ${plName(r.from)} ` : ''}to ${r.to.map(plName).join(', ')}`; }
function applyTl(r) {
  const a = byId(r.annId); if (!a || a.deleted) return 'The announcement no longer exists.';
  const add = p => { if (p.items.includes(a.id)) return; const ci = p.items.indexOf('close'); ci >= 0 ? p.items.splice(ci, 0, a.id) : p.items.push(a.id); };
  r.to.forEach(id => { const p = S.playlists.find(x => x.id === id); if (p) add(p); });
  if (r.op === 'move' && r.from && !r.to.includes(r.from)) { const p = S.playlists.find(x => x.id === r.from); if (p) p.items = p.items.filter(x => x !== a.id); }
  return null;
}
function moveTlModal(a) {
  const inTl = S.playlists.filter(p => p.items.includes(a.id)); const mine = myTimelines(); const ok = can('content.approve');
  modal(`<h2>Move or copy to another timeline</h2><p class="small muted">“${esc(a.title || 'Untitled')}” is in ${inTl.length ? inTl.map(p => `<b>${esc(p.name)}</b>`).join(', ') : 'no timeline yet'}.</p>
    <div class="form"><div class="f wide"><span>What to do</span><div class="row">
      <label class="chip" style="display:inline-flex;align-items:center;gap:8px"><input type="radio" name="mvop" value="move" ${inTl.length ? 'checked' : 'disabled'}> Move: take it off one timeline and add it to another</label>
      <label class="chip" style="display:inline-flex;align-items:center;gap:8px"><input type="radio" name="mvop" value="copy" ${inTl.length ? '' : 'checked'}> Copy: keep it where it is and also add it to another</label></div></div>
      <label class="f" id="mvFromW">Move it off<select id="mvFrom">${inTl.map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}</select></label>
      <div class="f wide"><span>Add it to</span><div class="row" id="mvTo">${mine.filter(p => !p.items.includes(a.id)).map(p => `<label class="chip"><input type="checkbox" value="${esc(p.id)}"> ${esc(p.name)}</label>`).join('') || '<span class="small muted">It is already on every timeline you can use.</span>'}</div></div></div>
    <p class="small muted">Copy adds the same announcement to the other timeline, so later edits show on both. To make an independent version, use Duplicate. ${ok ? 'You can approve this change yourself, so it applies straight away.' : 'A Broadcast Admin or Super Admin approves the change before the timelines change.'}${SERVER ? ' TVs play it once the timeline is published.' : ''}</p>
    <div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn ghost" data-close>Cancel</button><button class="btn" id="mvGo">${ok ? 'Approve and apply' : 'Send for approval'}</button></div>`);
  const sync = () => { const mv = (document.querySelector('[name=mvop]:checked') || {}).value === 'move'; $('#mvFromW').style.display = mv ? '' : 'none'; };
  $$('[name=mvop]').forEach(r => r.onchange = sync); sync();
  $('#mvGo').onclick = () => {
    const op = document.querySelector('[name=mvop]:checked').value; const to = $$('#mvTo input:checked').map(i => i.value);
    if (!to.length) return toast('Choose at least one timeline to add it to');
    const u = me() || {}; const r = { id: GBM.uid('tlr'), annId: a.id, op, from: op === 'move' ? $('#mvFrom').value : null, to, by: u.name || u.username || '', byId: u.id || '', at: new Date().toISOString(), status: 'pending' };
    S.tlRequests = (S.tlRequests || []).filter(x => x.status === 'pending' || Date.now() - Date.parse(x.decidedAt || x.at) < 30 * 864e5);
    if (ok) { const err = applyTl(r); if (err) return toast(err); Object.assign(r, { status: 'approved', decidedBy: r.by, decidedAt: r.at }); S.tlRequests.push(r); closeModal(); commit('edit', `${tlDesc(r, a)} (approved by ${r.by})`); return toast(op === 'move' ? 'Moved' + (SERVER ? '. Publish the timelines so TVs play it.' : '') : 'Copied' + (SERVER ? '. Publish the timeline so TVs play it.' : '')); }
    S.tlRequests.push(r); closeModal(); commit('edit', `Asked to ${tlDesc(r, a).replace(/^./, c => c.toLowerCase())}`); toast('Sent for approval. The timelines change once it is approved.');
  };
}
function decideTl(id, how) {
  const r = (S.tlRequests || []).find(x => x.id === id); if (!r || r.status !== 'pending') return; const a = byId(r.annId); const u = me() || {};
  if (how === 'cancel') { S.tlRequests = S.tlRequests.filter(x => x !== r); commit('edit', `Cancelled the request to ${tlDesc(r, a).replace(/^./, c => c.toLowerCase())}`); return toast('Request cancelled'); }
  if (how === 'ok') { const err = applyTl(r); if (err) { r.status = 'rejected'; r.note = err; commit('edit', 'Closed a timeline request: ' + err); return toast(err); } }
  Object.assign(r, { status: how === 'ok' ? 'approved' : 'rejected', decidedBy: u.name || u.username || '', decidedAt: new Date().toISOString() });
  commit('edit', `${how === 'ok' ? 'Approved' : 'Rejected'}: ${tlDesc(r, a)}`);
  toast(how === 'ok' ? 'Approved and applied' + (SERVER ? '. Publish the timeline so TVs play it.' : '') : 'Rejected. The timelines stay as they were.');
}
function tlReqPanel() {
  const L = tlReqs(); if (!L.length) return ''; const ok = can('content.approve'); const u = me() || {};
  return `<div class="card" style="margin-bottom:12px;box-shadow:0 0 0 1px var(--amber, #F2A900)"><h2 style="margin-top:0">Timeline changes waiting for approval (${L.length})</h2><table class="small">${L.map(r => `<tr><td>${esc(tlDesc(r, byId(r.annId)))}<div class="muted">Asked by ${esc(r.by || 'someone')} · ${fmtDT(r.at)}</div></td><td style="text-align:right;white-space:nowrap">${ok ? `<button class="btn sm" data-tlr="ok" data-id="${r.id}">Approve</button> <button class="btn sm ghost" data-tlr="no" data-id="${r.id}">Reject</button>` : r.byId === u.id ? `<button class="btn sm ghost" data-tlr="cancel" data-id="${r.id}">Cancel request</button>` : '<span class="muted">Waiting for an approver</span>'}</td></tr>`).join('')}</table></div>`;
}

/* ---------- shell ---------- */
function renderNav() {
  const pend = S.announcements.filter(a => a.status === 'pending' && !a.deleted).length + tlReqs().length;
  $('#sidelogo').innerHTML = `<div class="logo"><div><img src="logo.svg" alt="GBM">LIVE<small>Broadcast control · prototype</small></div></div>`;
  $('#nav').innerHTML = NAV.map(([g, items]) => `<div class="grp">${g}</div>` + items.map(([id, l, ic, soon]) =>
    `<button data-go="${id}" class="${view === id ? 'on' : ''}" ${soon ? 'disabled title="Planned for Phase 3"' : !canView(id) ? 'disabled title="Your role cannot open this page"' : ''}><svg viewBox="0 0 24 24">${ICON[ic]}</svg>${l}${id === 'approvals' && pend ? `<span class="b">${pend}</span>` : ''}${soon ? '<span class="soon">Phase 3</span>' : ''}</button>`).join('')).join('');
}
$('#nav').addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b && !b.disabled) go(b.dataset.go); });
function go(v, opt) { view = v; if (v === 'create' && !(opt && opt.keep)) ui.wiz = null; if (v === 'approvals') { view = 'list'; ui.filter = 'pending'; } render(); scrollTo(0, 0); }
$('#quickNew').onclick = () => go('create');
$('#quickBreak').onclick = () => go('breaking');
function setDir(b) { document.body.classList.toggle('dir-b', b); const t = $('#dirTog'); t.setAttribute('aria-checked', b ? 'true' : 'false'); t.title = b ? 'Switch to light mode' : 'Switch to dark mode (this visit only)'; t.querySelector('i').textContent = b ? '☾' : '☀'; }
$('#dirTog').onclick = () => setDir(!document.body.classList.contains('dir-b'));
setDir(false); // the dashboard always opens in light mode; the switch changes it for this visit

function render() { if (!me()) return showLogin(); hideLogin(); renderMe(); if (!canView(view)) { renderNav(); $('#pageTitle').textContent = TITLES[view] || ''; $('#view').innerHTML = noAccess(view); guard(); return; } renderNav(); $('#pageTitle').textContent = TITLES[view] || (view === 'list' && ui.filter === 'pending' ? 'Approvals' : ''); $('#view').innerHTML = (V[view] || V.dashboard).html(); (V[view] || V.dashboard).after?.(); guard(); }
function refresh() { if (!me()) return render(); renderNav(); const v = V[view] || V.dashboard; if (v.update) v.update(); else { const y = scrollY; $('#view').innerHTML = v.html(); v.after?.(); scrollTo(0, y); } guard(); }
GBM.subscribe(m => {
  if (m.t === 'state') { S = GBM.load(); normalize(); if (m.msg && (m.why === 'denied' || m.why === 'conflict')) toast(m.msg); refresh(); return; }
  if (SERVER && (m.t === 'published' || m.t === 'tvs')) { refresh(); return; }
  if (SERVER && m.t === 'hb' && ['dashboard', 'live', 'screens'].includes(view)) { const v = V[view]; if (v.tick) v.tick(); }
});
document.addEventListener('click', e => { if (e.target.closest('[data-tvlink]')) shareLink('TV sign-in page', location.origin + '/player', 'Open this address in the browser or kiosk app on each office TV, then sign in with a TV account from Users &amp; Roles. The TV then shows up under Screen Management with its name and location.'); });
// Test player: opens a full-screen player in a new tab that plays a timeline exactly like a TV (published copy, sound, music).
document.addEventListener('click', e => {
  if (!e.target.closest('[data-testplayer]')) return;
  const tls = SERVER ? myTimelines() : S.playlists;
  modal(`<h2>Test player</h2><p class="small muted">Opens a new tab that plays a timeline the way a TV would${SERVER ? ': the last published version' : ''}, with video sound and background music. It does not appear under Screen Management.</p>
    <label>Timeline<select id="tpTl">${tls.map(p => `<option value="${esc(p.id)}" ${p.id === ui.pl ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>
    <label>Look<select id="tpLook"><option value="network">News Network</option><option value="studio">Studio Split</option><option value="minimal">Minimal Corporate</option></select></label>
    <div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn ghost" data-close>Cancel</button><button class="btn" id="tpGo">Open test player</button></div>`);
  $('#tpGo').onclick = () => { const tl = $('#tpTl').value, lk = $('#tpLook').value; window.open(`player.html?test&${SERVER ? 'timeline' : 'playlist'}=${encodeURIComponent(tl)}&concept=${lk}`, '_blank'); closeModal(); };
});
const emptyTvs = () => `<div class="card"><div class="empty"><h2>No TVs are signed in</h2><p class="muted">On each office TV, open <code>${esc(location.origin)}/player</code> and sign in with a TV account from Users &amp; Roles. Signed-in TVs appear here by name and location.</p><button class="btn" data-tvlink>TV sign-in link &amp; QR</button></div></div>`;
setInterval(() => { const v = V[view]; if (v && v.tick) v.tick(); }, 2000);

/* ---------- views ---------- */
const V = {};

V.dashboard = {
  html() {
    const d = dashSel();
    return `<div class="grid kpis" id="kpis"></div>
    <div class="grid split" style="margin-top:16px">
      <div class="card"><div class="row" style="justify-content:space-between"><h2 style="margin:0">${SERVER ? 'Timeline preview' : 'Live television preview'}</h2>
        <select id="dashScreen" style="width:auto">${(SERVER ? myTimelines() : S.screens).map(s => `<option value="${esc(s.id)}" ${s.id === ui.dash ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></div>
        <div style="margin-top:14px">${tv(d.src)}</div>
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
    const d = dashSel(); const hb = on[d.id]; const o = GBM.activeOverride(S);
    const k = [['Currently broadcasting', hb ? esc(hb.now) : '—', hb ? 'on ' + esc(d.name) : SERVER ? 'no signed-in TV on this timeline' : 'preview loading'],
      ['Connected screens', `${nOn}/${S.screens.length}`, nOn < S.screens.length ? `${S.screens.length - nOn} offline (player not open)` : 'all online'],
      ['Active announcements', live.length, 'eligible right now'], ['Scheduled', sched.length, 'start automatically'], ['Expiring within 7 days', exp.length, exp[0] ? esc(exp[0].title) : '—'],
      ['Pending approval', pend.length, pend.length ? 'review in Approvals' : 'all clear'], ["Today's broadcasts", today.filter(l => l.status === 'completed').length, `${today.length} plays logged`],
      SERVER ? ['Unpublished timelines', dirtyCount(), dirtyCount() ? 'press Publish to update TVs' : 'TVs show the latest version'] : ['Media storage', store, 'browser storage (prototype)'], ['System health', o ? 'Override live' : errs ? `${errs} errors` : 'Healthy', o ? esc(o.title) : 'no playback failures today']];
    if (!$('#kpis')) return; $('#kpis').innerHTML = k.map(([l, n, s], i) => `<div class="card kpi"><div class="l">${l}</div><div class="n" style="${i === 0 ? 'font-size:17px;line-height:1.3;min-height:44px' : ''}">${n}</div><div class="s">${s}</div></div>`).join('');
    const sc = d; const pl = S.playlists.find(p => p.id === sc.playlist) || S.playlists[0];
    const L = GBM.eligible(S, sc.playlist, Date.now(), sc.id); const i = Math.max(0, L.findIndex(a => hb && a.id === hb.ann));
    if (!$('#tvlabel')) return;
    $('#tvlabel').innerHTML = SERVER ? `<span class="dot ${hb ? 'on' : 'off'}"></span>${hb ? 'On air on ' + esc(d.name) : 'Working copy'} · Timeline: <b>${esc(pl.name)}</b> · ${pubInfo(pl.id) && pubInfo(pl.id).dirty ? 'has changes TVs are not showing yet' : 'TVs show this version'} · Loop length ${GBM.fmtDur(L.reduce((t, a) => t + GBM.itemSeconds(a), 0))}` : `<span class="dot ${hb ? 'on' : 'off'}"></span>${hb ? 'Online' : 'Connecting'} · Playlist: <b>${esc(pl.name)}</b> · Concept: ${esc(sc.concept)} · Language: ${esc(sc.lang)} · Loop length ${GBM.fmtDur(L.reduce((t, a) => t + GBM.itemSeconds(a), 0))}`;
    const next = L.slice(i + 1).concat(L.slice(0, i + 1)).slice(0, 6);
    $('#upnext').innerHTML = next.length ? `<table>${next.map(a => `<tr><td style="width:14px"><span class="sw" style="background:${C[a.category].color};box-shadow:inset -4px 0 0 ${C[a.category].accent}"></span></td><td>${esc(a.title)}<div class="small muted">${esc(C[a.category].name)}</div></td><td class="small muted" style="text-align:right">${GBM.fmtDur(GBM.itemSeconds(a))}</td></tr>`).join('')}</table>` : '<div class="empty">Nothing eligible: the fallback loop is playing.</div>';
    const attn = [...pend.map(a => [a, 'Awaiting approval', 'approve']), ...exp.map(a => [a, 'Expires ' + fmtDT(a.end), 'extend'])].slice(0, 6);
    $('#attn').innerHTML = attn.length ? `<table>${attn.map(([a, t, act]) => `<tr><td>${esc(a.title)}<div class="small muted">${t}</div></td><td style="text-align:right"><button class="btn sm ${act === 'approve' ? '' : 'ghost'}" data-${act}="${a.id}">${act === 'approve' ? 'Approve' : 'Extend 7 days'}</button></td></tr>`).join('')}</table>` : '<div class="empty">Nothing needs attention.</div>';
    $$('[data-approve]').forEach(b => b.onclick = () => { const a = byId(b.dataset.approve); a.status = 'approved'; a.publishedAt = new Date().toISOString(); commit('edit', `Approved “${a.title}”`); toast('Approved'); });
    $$('[data-extend]').forEach(b => b.onclick = () => { const a = byId(b.dataset.extend); a.end = new Date(Date.parse(a.end) + 7 * 864e5).toISOString(); commit('edit', `Extended “${a.title}” by 7 days`); toast('Expiry extended'); });
  },
  tick() { this.update(); }
};

function dashSel() {
  if (!SERVER) { const sc = S.screens.find(s => s.id === ui.dash) || S.screens[0]; ui.dash = sc.id; return Object.assign({ src: `player.html?screen=${sc.id}` }, sc); }
  const pls = myTimelines(); const pl = pls.find(p => p.id === ui.dash) || pls[0] || S.playlists[0]; ui.dash = pl.id; const t = S.screens.find(s => s.playlist === pl.id && s.online);
  return { id: t ? t.id : '_preview', name: t ? t.name : pl.name, playlist: pl.id, concept: t ? t.concept : 'network', lang: t ? t.lang : 'en', src: `player.html?embed&screen=_preview&playlist=${encodeURIComponent(pl.id)}` };
}
V.live = {
  html() {
    if (SERVER && !S.screens.length) return emptyTvs() + '<div class="card" style="margin-top:14px"><p style="margin:0">No TV handy? <button class="btn sm" data-testplayer>▶ Open the test player</button> to watch and hear a timeline full screen on this computer.</p></div>';
    return `<p class="muted" style="margin-top:0">${SERVER ? 'Each frame shows what a signed-in TV is playing: the published version of its timeline.' : 'Each frame below is a real player connected to the same broadcast engine, the way four office televisions would be. Changes you make anywhere in the dashboard reach them within a second.'}</p>
    <div class="grid wall">${S.screens.map(s => `<div class="card"><div class="row" style="justify-content:space-between;margin-bottom:12px"><b>${esc(s.name)}${s.location ? ` <span class="small muted">· ${esc(s.location)}</span>` : ''}</b><span class="small muted" id="st-${s.id}"></span></div>${tv(SERVER ? `player.html?screen=${encodeURIComponent(s.id)}&embed&live` : `player.html?screen=${s.id}`)}</div>`).join('')}</div>`;
  },
  update() { const on = online(); S.screens.forEach(s => { const e = $('#st-' + s.id); if (e) e.innerHTML = `<span class="dot ${on[s.id] ? 'on' : 'off'}"></span> ${on[s.id] ? esc(on[s.id].now) : 'connecting'}`; }); },
  after() { this.update(); }, tick() { this.update(); }
};

/* ----- announcements list ----- */
V.list = {
  html() {
    const F = [['all', 'All'], ['onair', 'On air'], ['scheduled', 'Scheduled'], ['pending', 'Pending approval'], ['draft', 'Drafts'], ['hidden', 'Hidden'], ['expired', 'Expired'], ['deleted', 'Deleted']];
    const match = a => { const s = statusOf(a)[0]; return ui.filter === 'all' ? !a.deleted : ui.filter === 'onair' ? s === 'On air' || s === 'Approved' : ui.filter === 'scheduled' ? s === 'Scheduled' : ui.filter === 'pending' ? s === 'Pending approval' || s === 'Unverified' : ui.filter === 'draft' ? s === 'Draft' : ui.filter === 'hidden' ? s === 'Hidden' : ui.filter === 'expired' ? s === 'Expired' : a.deleted; };
    const tlOf = a => S.playlists.filter(p => p.items.includes(a.id));
    const tf = ui.tlf || 'any', cf = ui.catf || 'any';
    const extra = a => (tf === 'any' || (tf === 'none' ? !tlOf(a).length : tlOf(a).some(p => p.id === tf))) && (cf === 'any' || a.category === cf);
    const base = S.announcements.filter(a => a.id[0] !== '_' && extra(a));
    // Play order: a chosen timeline lists its items start to end; "All timelines" follows each timeline in turn.
    const selPl = tf !== 'any' && tf !== 'none' ? S.playlists.find(p => p.id === tf) : null;
    const playN = {}; S.playlists.forEach(p => { let n = 0; playN[p.id] = {}; p.items.forEach(id => { const x = byId(id); if (x && !GBM.whyNot(x, Date.now())) playN[p.id][id] = ++n; }); });
    const sortKey = a => { if (selPl) return selPl.items.indexOf(a.id); for (let k = 0; k < S.playlists.length; k++) { const i = S.playlists[k].items.indexOf(a.id); if (i >= 0) return k * 1e5 + i; } return 1e9; };
    const rows = base.filter(match).map((a, i) => [a, sortKey(a), i]).sort((x, y) => (x[1] - y[1]) || (x[2] - y[2])).map(x => x[0]);
    const canDrag = !!selPl && can('content.edit') && ui.filter !== 'deleted';
    ui.listPl = selPl ? selPl.id : null;
    const mvd = selPl && ui.listMoved && ui.listMoved.pl === selPl.id ? ui.listMoved.map : null;
    const usedCats = [...new Set(S.announcements.filter(a => a.id[0] !== '_').map(a => a.category))].filter(k => C[k]);
    return `<div class="row" style="gap:12px;margin-bottom:12px;align-items:flex-end;flex-wrap:wrap">
      <label class="small muted">Broadcast timeline<select id="lTl" style="width:auto;min-width:200px"><option value="any">All timelines</option>${S.playlists.map(p => `<option value="${esc(p.id)}" ${tf === p.id ? 'selected' : ''}>${esc(p.name)} (${S.announcements.filter(a => a.id[0] !== '_' && !a.deleted && p.items.includes(a.id)).length})</option>`).join('')}<option value="none" ${tf === 'none' ? 'selected' : ''}>Not in any timeline</option></select></label>
      <label class="small muted">Category<select id="lCat" style="width:auto;min-width:200px"><option value="any">All categories</option>${usedCats.map(k => `<option value="${k}" ${cf === k ? 'selected' : ''}>${esc(C[k].name)}</option>`).join('')}</select></label>
      ${tf !== 'any' || cf !== 'any' ? '<button class="btn sm ghost" id="lClr">Clear filters</button>' : ''}
      <span class="small muted" style="flex:1;min-width:240px">Hide and Delete affect the announcement on every timeline it is in. To take it off just one timeline, use Remove from timeline on the Broadcast Timeline page.</span></div>
    <div class="steps">${F.map(([k, l]) => `<button data-f="${k}" class="${ui.filter === k ? 'on' : ''}">${l} (${base.filter(a => { const o = ui.filter; ui.filter = k; const r = match(a); ui.filter = o; return r; }).length})</button>`).join('')}</div>
    ${selPl ? `<div style="margin-bottom:12px">${publishCard(selPl)}</div>` : ''}
    <p class="small ${selPl ? '' : 'muted'}" style="margin:0 0 10px">${selPl ? (canDrag ? `Listed in play order for <b>${esc(selPl.name)}</b>, start to end. <b>Drag a row by ⠿</b> (or use ↑ ↓) to change the order. It saves at once; then press <b>Publish this order</b> so TVs play it.` : `Listed in play order for <b>${esc(selPl.name)}</b>, start to end.`) : 'Listed in play order: General from start to end, then the next timeline. To change the order by drag and drop, pick one timeline under Broadcast timeline.'}</p>
    ${tlReqPanel()}
    <div class="card scroll"><table class="stack lst"><thead><tr>${selPl ? '<th style="width:74px">Order</th>' : ''}<th></th><th>Announcement</th><th>Timelines</th><th>Category</th><th>Status</th><th>Schedule (Doha)</th><th>Visibility</th><th style="text-align:right">Actions</th></tr></thead><tbody>
    ${rows.map(a => { const mv = mvd && mvd[a.id]; return `<tr class="${mv ? (mv.main ? 'moved' : 'shifted') : ''}" ${canDrag && selPl.items.includes(a.id) ? `draggable="true" data-drag="${a.id}"` : ''}>${selPl ? `<td class="ord">${canDrag ? `<span class="dh" title="Drag to change the order" aria-hidden="true">⠿</span>` : ''}<b>${playN[selPl.id][a.id] ? playN[selPl.id][a.id] : '–'}</b>${mv ? `<span class="mvb ${mv.d < 0 ? 'up' : 'dn'}${mv.main ? '' : ' sm'}" title="Moved ${mv.d < 0 ? 'up' : 'down'} ${Math.abs(mv.d)} place${Math.abs(mv.d) === 1 ? '' : 's'}">${mv.d < 0 ? '▲' : '▼'}${mv.main ? ' ' + Math.abs(mv.d) : ''}</span>` : ''}${canDrag ? `<span class="ud"><button class="btn sm ghost" data-lmv="-1" data-id="${a.id}" aria-label="Move ${esc(a.title)} up">↑</button><button class="btn sm ghost" data-lmv="1" data-id="${a.id}" aria-label="Move ${esc(a.title)} down">↓</button></span>` : ''}</td>` : ''}<td><span class="sw" style="background:${C[a.category].color};box-shadow:inset -4px 0 0 ${C[a.category].accent}"></span></td>
      <td class="ttl"><b>${esc(a.title)}</b><div class="small muted">${esc(a.subtitle)}</div>${a.titleAr ? `<div class="small ar" dir="rtl" style="text-align:left">${esc(a.titleAr)}</div>` : ''}</td>
      <td class="small">${tlOf(a).length ? tlOf(a).map(p => { const n = playN[p.id][a.id]; const w = n ? '' : GBM.whyNot(a, Date.now()); return `<span class="chip ${n ? 'ok' : ''}" style="margin:0 4px 4px 0;display:inline-block" title="${n ? `Plays ${n} of ${Object.keys(playN[p.id]).length} on ${esc(p.name)}` : `In ${esc(p.name)} but not playing: ${esc(w || '')}`}">${esc(p.name)} · ${n ? '▶ ' + n : 'skipped'}</span>`; }).join('') : '<span class="muted">Not in any timeline</span>'}${tlReqs().filter(r => r.annId === a.id).map(r => `<span class="chip warn" style="margin:0 4px 4px 0;display:inline-block" title="Waiting for approval">${r.op === 'move' ? 'Move' : 'Copy'} → ${esc(r.to.map(plName).join(', '))} · waiting</span>`).join('')}</td>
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
        <button class="btn sm ghost" data-a="mvtl" data-id="${a.id}">Move to timeline</button>
        <button class="btn sm ghost" data-a="del" data-id="${a.id}" style="color:var(--red)">Delete</button>`}
      </div>${a.reviewNote ? `<div class="small muted">Reviewer: ${esc(a.reviewNote)}</div>` : ''}</td></tr>`; }).join('') || '<tr><td colspan="${canDrag ? 9 : 8}"><div class="empty">No announcements in this view.</div></td></tr>'}
    </tbody></table></div>`;
  },
  after() {
    $$('[data-f]').forEach(b => b.onclick = () => { ui.filter = b.dataset.f; render(); });
    $$('[data-tlr]').forEach(b => b.onclick = () => decideTl(b.dataset.id, b.dataset.tlr));
    if ($('#lTl')) $('#lTl').onchange = e => { ui.tlf = e.target.value; render(); };
    if ($('#lCat')) $('#lCat').onchange = e => { ui.catf = e.target.value; render(); };
    if ($('#lClr')) $('#lClr').onclick = () => { ui.tlf = 'any'; ui.catf = 'any'; render(); };
    const pl = ui.listPl && S.playlists.find(p => p.id === ui.listPl);
    if (pl) {
      const move = (id, to) => { const from = pl.items.indexOf(id); if (from < 0) return; to = Math.max(0, Math.min(pl.items.length - 1, to)); if (to === from) return; const before = pl.items.slice(); pl.items.splice(from, 1); pl.items.splice(to, 0, id); const map = {}; pl.items.forEach((x, i) => { const j = before.indexOf(x); if (j !== i) map[x] = { d: i - j, main: x === id }; }); ui.listMoved = { pl: pl.id, id, map }; ui.listFocus = id; commit('edit', `Changed the order of “${pl.name}”`); toast(SERVER ? 'Order saved. Press Publish this order to send it to TVs.' : 'Order saved'); };
      if ($('#tPublish')) $('#tPublish').onclick = () => publishTimeline(pl);
      if (ui.listFocus) { const r = document.querySelector(`tr[data-drag="${ui.listFocus}"]`); ui.listFocus = null; if (r) { const b = r.getBoundingClientRect(); if (b.top < 0 || b.bottom > innerHeight) r.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); } }
      $$('[data-plfirst]').forEach(b => b.onclick = () => move(b.dataset.plfirst, 0));
      $$('[data-tlok]').forEach(b => b.onclick = () => { const a = byId(b.dataset.tlok); if (!a) return; a.status = 'approved'; a.publishedAt = new Date().toISOString(); commit('edit', `Approved “${a.title}”`); toast(SERVER ? 'Approved. Press Publish this order to send it to TVs.' : 'Approved'); });
      // ↑ ↓ jump over the rows shown in this list, so filtered-out items keep their place
      $$('[data-lmv]').forEach(b => b.onclick = () => { const vis = $$('[data-drag]').map(r => r.dataset.drag); const k = vis.indexOf(b.dataset.id) + (+b.dataset.lmv); if (k < 0 || k >= vis.length) return; move(b.dataset.id, pl.items.indexOf(vis[k])); });
      let dragId = null; const clear = () => $$('tr.drop-before, tr.drop-after').forEach(r => r.classList.remove('drop-before', 'drop-after'));
      $$('[data-drag]').forEach(r => {
        r.ondragstart = e => { if (e.target.closest('button')) return e.preventDefault(); dragId = r.dataset.drag; r.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', dragId); };
        r.ondragend = () => { r.classList.remove('dragging'); clear(); dragId = null; };
        r.ondragover = e => { if (!dragId || dragId === r.dataset.drag) return; e.preventDefault(); const b = r.getBoundingClientRect(); clear(); r.classList.add(e.clientY < b.top + b.height / 2 ? 'drop-before' : 'drop-after'); };
        r.ondragleave = () => r.classList.remove('drop-before', 'drop-after');
        r.ondrop = e => { e.preventDefault(); if (!dragId || dragId === r.dataset.drag) return; const after = r.classList.contains('drop-after'); clear();
          const src = dragId; const items = pl.items.filter(x => x !== src); let t = items.indexOf(r.dataset.drag) + (after ? 1 : 0); items.splice(t, 0, src); move(src, items.indexOf(src)); };
      });
    }
    $$('[data-a]').forEach(b => b.onclick = () => {
      const a = byId(b.dataset.id); const act = b.dataset.a;
      if (act === 'preview') return previewModal(a.id);
      if (act === 'edit') { ui.wiz = JSON.parse(JSON.stringify(a)); ui.step = 1; return go('create', { keep: true }); }
      if (act === 'hide') { a.hidden = !a.hidden; commit('edit', `${a.hidden ? 'Hid' : 'Unhid'} “${a.title}”`); return toast(a.hidden ? 'Hidden from playback (not deleted)' : 'Back in playback'); }
      if (act === 'del') { a.deleted = true; a.deletedAt = new Date().toISOString(); takeOffTimelines(a); commit('edit', `Deleted “${a.title}”`); return toast('Deleted and taken off its timelines. You can restore it.'); }
      if (act === 'restore') { const back = (a.deletedFrom || []).length; a.deleted = false; putBackOnTimelines(a); commit('edit', `Restored “${a.title}”`); return toast(back ? 'Restored to its timelines' : 'Restored'); }
      if (act === 'approve') { a.status = 'approved'; a.publishedAt = new Date().toISOString(); commit('edit', `Approved “${a.title}”`); return toast('Approved'); }
      if (act === 'submit') { a.status = 'pending'; commit('edit', `Submitted “${a.title}” for approval`); return toast('Submitted for approval'); }
      if (act === 'verify') { a.verified = true; commit('edit', `Verified source for “${a.title}”`); return toast('Source marked verified'); }
      if (act === 'reject') { modal(`<h2>Reject “${esc(a.title)}”</h2><label class="f">Reason for the editor<textarea id="rj"></textarea></label><div class="row" style="margin-top:14px;justify-content:flex-end"><button class="btn ghost" data-close>Cancel</button><button class="btn red" id="rjGo">Reject</button></div>`); $('#rjGo').onclick = () => { a.status = 'draft'; a.reviewNote = $('#rj').value || 'Rejected'; closeModal(); commit('edit', `Rejected “${a.title}”`); toast('Returned to the editor'); }; return; }
      if (act === 'mvtl') return moveTlModal(a);
      if (act === 'dup') { const c = JSON.parse(JSON.stringify(a)); c.id = GBM.uid('ann'); c.title += ' (copy)'; c.status = 'draft'; c.createdAt = new Date().toISOString(); S.announcements.push(c); commit('edit', `Duplicated “${a.title}”`); return toast('Duplicated as draft'); }
    });
  }
};

function previewModal(id, concept) {
  const a = byId(id); const cs = concept || (S.screens[0] || {}).concept || 'network';
  modal(`<div class="row" style="justify-content:space-between"><h2 style="margin:0">${esc(a.title)}</h2><button class="btn sm ghost" data-close>Close</button></div>
    <div class="steps" style="margin:12px 0">${['network', 'studio', 'minimal'].map(c => `<button data-pc="${c}" class="${c === cs ? 'on' : ''}">${{ network: 'News Network', studio: 'Studio Split', minimal: 'Minimal Corporate' }[c]}</button>`).join('')}</div>
    ${tv(`player.html?preview=${id}&embed&concept=${cs}`)}<p class="small muted">Television mockup. Plays the intro and the content in a loop with this announcement's real settings.</p>`);
  $$('[data-pc]').forEach(b => b.onclick = () => previewModal(id, b.dataset.pc));
}
$('#modal .card').style.maxWidth = '980px';

/* ----- create / edit wizard ----- */

/* ---------- "where does it show" schematics for the announcement editor ---------- */
const ZONES = { topbar: 'Top bar: GBM logo, clock and date', ticker: 'News ticker along the bottom', cat: 'Category label', title: 'Headline', subtitle: 'Subtitle', ar: 'Arabic line', desc: 'Description or message', media: 'Image, gallery or video, behind or beside the text', banner: 'Title banner above the headline', photo: 'Portrait photo', qr: 'QR code', meta: 'Department and source line', teaser: 'Teaser clip that plays before the announcement', text: 'Title and description block', countdown: 'Countdown clock', name: 'Person’s name' };
function screenSVG(z) {
  const on = k => z === k || (z === 'text' && ['title', 'subtitle', 'desc', 'cat', 'ar'].includes(k)); const f = k => on(k) ? '#6DBD4F' : 'rgba(255,255,255,.22)';
  return `<svg viewBox="0 0 160 90" class="scr" aria-hidden="true"><rect width="160" height="90" rx="5" fill="#0B2545"/>${z === 'media' ? '<rect x="0" y="10" width="160" height="72" fill="rgba(109,189,79,.35)"/><path d="M96 70l14-18 10 12 7-8 15 14z" fill="#6DBD4F"/><circle cx="122" cy="30" r="5" fill="#6DBD4F"/>' : ''}
    <rect x="0" y="0" width="160" height="10" fill="${on('topbar') ? '#6DBD4F' : 'rgba(255,255,255,.12)'}"/><rect x="5" y="3" width="16" height="4" rx="1" fill="${on('topbar') ? '#0B2545' : 'rgba(255,255,255,.35)'}"/><rect x="138" y="3" width="17" height="4" rx="1" fill="${on('topbar') ? '#0B2545' : 'rgba(255,255,255,.35)'}"/>
    <rect x="10" y="14" width="46" height="7" rx="1.5" fill="${on('banner') ? '#6DBD4F' : 'none'}" stroke="${on('banner') ? 'none' : 'rgba(255,255,255,.14)'}" stroke-dasharray="2 2"/>
    <rect x="10" y="25" width="24" height="3" rx="1" fill="${f('cat')}"/><rect x="10" y="31" width="78" height="7" rx="1.5" fill="${f('title')}"/><rect x="10" y="40" width="56" height="7" rx="1.5" fill="${f('title')}"/>
    <rect x="10" y="51" width="48" height="4" rx="1" fill="${f('subtitle')}"/><rect x="10" y="58" width="36" height="4" rx="1" fill="${f('ar')}"/><rect x="10" y="65" width="70" height="2.5" rx="1" fill="${f('desc')}"/><rect x="10" y="70" width="60" height="2.5" rx="1" fill="${f('desc')}"/><rect x="10" y="75" width="34" height="2" rx="1" fill="${f('meta')}"/>
    <circle cx="124" cy="40" r="15" fill="${on('photo') ? '#6DBD4F' : 'rgba(255,255,255,.10)'}"/><rect x="108" y="59" width="32" height="3" rx="1" fill="${on('name') ? '#6DBD4F' : 'rgba(255,255,255,.14)'}"/><rect x="138" y="62" width="14" height="14" rx="1.5" fill="${on('qr') ? '#6DBD4F' : 'rgba(255,255,255,.08)'}"/>
    ${on('countdown') ? '<g fill="#6DBD4F"><rect x="10" y="58" width="12" height="10" rx="1.5"/><rect x="25" y="58" width="12" height="10" rx="1.5"/><rect x="40" y="58" width="12" height="10" rx="1.5"/><rect x="55" y="58" width="12" height="10" rx="1.5"/></g>' : ''}
    <rect x="0" y="82" width="160" height="8" fill="${on('ticker') ? '#6DBD4F' : 'rgba(255,255,255,.12)'}"/><rect x="0" y="82" width="22" height="8" fill="${on('ticker') ? '#3E8E1E' : 'rgba(255,255,255,.2)'}"/>
    ${z === 'teaser' ? '<rect width="160" height="90" rx="5" fill="rgba(6,14,29,.82)"/><text x="80" y="42" text-anchor="middle" font-size="13" font-weight="800" fill="#6DBD4F" font-family="Inter,sans-serif">GBM</text><text x="80" y="56" text-anchor="middle" font-size="6.5" font-weight="700" fill="#fff" letter-spacing="2" font-family="Inter,sans-serif">TEASER · 3–6 s</text>' : ''}</svg>`;
}
// small screen icon beside a field; hover or focus shows a larger preview with a caption
const zt = (z, note) => `<span class="zt" tabindex="0" aria-label="Where it shows: ${esc(ZONES[z] || z)}">${screenSVG(z)}<span class="ztip" role="tooltip">${screenSVG(z)}<b>${esc(ZONES[z] || z)}</b>${note ? `<small>${note}</small>` : ''}</span></span>`;
const zl = (label, z, note) => `<span class="zlab">${label}${zt(z, note)}</span>`;
// mini picture of each built-in template for the type cards
function typeThumb(k, cat) {
  const c = (C[cat] || {}).color || '#0B2545', a = (C[cat] || {}).accent || '#6DBD4F';
  const L = (x, y, w, h, f) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1.5" fill="${f || 'rgba(255,255,255,.75)'}"/>`;
  const art = {
    text: L(12, 34, 80, 8) + L(12, 45, 56, 8) + L(12, 58, 40, 4, a),
    image: '<rect x="8" y="14" width="144" height="62" rx="3" fill="rgba(255,255,255,.12)"/><path d="M30 70l30-34 20 22 14-14 30 26z" fill="rgba(255,255,255,.65)"/><circle cx="118" cy="32" r="8" fill="' + a + '"/>',
    video: '<rect x="8" y="14" width="144" height="62" rx="3" fill="rgba(255,255,255,.12)"/><circle cx="80" cy="45" r="16" fill="rgba(255,255,255,.85)"/><path d="M75 37v16l13-8z" fill="' + c + '"/>',
    joiner: '<circle cx="46" cy="45" r="20" fill="rgba(255,255,255,.85)"/>' + L(76, 30, 60, 5, a) + L(76, 40, 70, 8) + L(76, 52, 50, 4, 'rgba(255,255,255,.5)'),
    birthday: '<circle cx="40" cy="40" r="10" fill="#F2A900"/><circle cx="58" cy="32" r="9" fill="#6DBD4F"/><circle cx="50" cy="52" r="8" fill="#E5547A"/>' + L(76, 34, 66, 8) + L(76, 47, 44, 4, a),
    executive: L(12, 14, 56, 9, a) + L(12, 30, 60, 7) + L(12, 40, 44, 7) + '<rect x="96" y="28" width="2" height="46" fill="' + a + '"/>' + L(104, 30, 46, 3, 'rgba(255,255,255,.5)') + L(104, 37, 42, 3, 'rgba(255,255,255,.5)') + L(104, 44, 46, 3, 'rgba(255,255,255,.5)') + L(104, 51, 38, 3, 'rgba(255,255,255,.5)'),
    breaking: '<rect x="0" y="28" width="160" height="16" fill="#fff"/><text x="80" y="40" text-anchor="middle" font-size="11" font-weight="900" fill="#D7263D" font-family="Inter,sans-serif">BREAKING</text>' + L(20, 52, 120, 6),
    partner: '<rect x="30" y="26" width="40" height="22" rx="3" fill="rgba(255,255,255,.85)"/><rect x="90" y="26" width="40" height="22" rx="3" fill="' + a + '"/>' + L(40, 58, 80, 5),
    countdown: [24, 56, 88, 120].map(x => `<rect x="${x - 12}" y="30" width="26" height="24" rx="3" fill="rgba(255,255,255,.85)"/>`).join('') + L(30, 62, 100, 4, a),
    seasonal: '<circle cx="80" cy="38" r="15" fill="#E8C766"/><circle cx="86" cy="33" r="13" fill="' + c + '"/>' + L(40, 60, 80, 6),
    visitor: L(50, 30, 60, 5, a) + L(30, 40, 100, 9) + L(55, 54, 50, 4, 'rgba(255,255,255,.5)')
  }[k] || '';
  return `<svg viewBox="0 0 160 90" class="tthumb" aria-hidden="true"><rect width="160" height="90" rx="6" fill="${c}"/><rect width="160" height="7" fill="rgba(0,0,0,.25)"/><rect y="84" width="160" height="6" fill="rgba(255,255,255,.18)"/>${art}</svg>`;
}
const TYPES = [['text', 'Text announcement', 'Headline on branded motion background', 'corporate'], ['image', 'Image announcement', 'PNG, JPG, WebP or SVG', 'corporate'], ['video', 'Video announcement', 'MP4, MOV or WebM', 'corporate'], ['joiner', 'New joiner', 'Photo + details → animated welcome', 'joiner'], ['birthday', 'Employee birthday', 'Photo + birthday → wishes from GBM', 'birthday'], ['executive', 'Message from Management', 'Leadership message, portrait, optional title banner', 'management'], ['breaking', 'Breaking news', 'Red treatment, P1 priority', 'breaking'], ['partner', 'Partner news', 'Co-branded technology story', 'partner'], ['countdown', 'Event countdown', 'Live days / hours / minutes', 'events'], ['seasonal', 'Seasonal greeting', 'Ramadan, Eid, National Day', 'ramadan'], ['visitor', 'Visitor welcome', 'Reception guest screen', 'visitor']];
// Animated background when there is no picture or video: a design, and for the seasonal ones three colours
const PAL_PRESETS = [['Midnight & gold', '#2A2366', '#070A24', '#F2C14E'], ['Emerald & gold', '#0F5C57', '#03201F', '#E8C766'], ['Teal & gold', '#123E4A', '#050B1E', '#E8C766'], ['Royal purple', '#4B2A7B', '#120726', '#F0C35A'], ['Sunset', '#E0794A', '#2B1048', '#FFD27A'], ['Maroon & white', '#8A1538', '#2A0612', '#FFFFFF']];
function bgDesignHTML(w) {
  const k = w.bgDesign || ''; const eff = k || ({ eid: 'eid', ramadan: 'ramadan', nationalday: 'national' }[w.category] || '');
  const seas = GBM.SEASONAL_BG.includes(eff); const D = GBM.BG_PAL[eff] || ['#123E4A', '#050B1E', '#E8C766']; const p = w.palette || {};
  const c = (id, lab, val) => `<label class="f" style="font-weight:400"><span>${lab}</span><input type="color" id="${id}" value="${esc(val)}" style="width:64px;height:36px;padding:2px"></label>`;
  return `<div class="form" style="margin-top:14px"><label class="f" data-zone="media">${zl('Background design', 'media', 'The animated background behind the announcement text when there is no picture or video.')}<select id="bgDesign">${Object.entries(GBM.BG_DESIGNS).map(([v, l]) => `<option value="${v}" ${k === v ? 'selected' : ''}>${l}${v === '' ? ` (${C[w.category].name})` : ''}</option>`).join('')}</select><span class="h">No media: GBM LIVE animates this design behind your text.</span></label>
    ${seas ? `<div class="f wide" data-zone="media"><span>Colours</span><div class="row" style="gap:14px;align-items:flex-end">${c('pc1', 'Background', p.c1 || D[0])}${c('pc2', 'Edges', p.c2 || D[1])}${c('pc3', 'Gold accent', p.acc || D[2])}<button type="button" class="btn sm ghost" id="palReset">Reset colours</button></div>
      <div class="row" style="gap:6px;margin-top:8px">${PAL_PRESETS.map((x, i) => `<button type="button" class="btn sm ghost" data-pal="${i}" title="${x[0]}"><i style="display:inline-block;width:14px;height:14px;border-radius:50%;background:linear-gradient(135deg,${x[1]} 50%,${x[3]} 50%);vertical-align:-2px;margin-right:6px"></i>${x[0]}</button>`).join('')}</div>
      <span class="h">The same colours are used by the teaser, when it is one of the Ramadan &amp; Eid designs.</span></div>` : ''}</div>`;
}
const STEPS = ['Template', 'Content & media', 'Display & schedule', 'Review & publish'];
V.create = {
  html() {
    if (!ui.wiz) {
      const hr = !can('content.edit');
      ui.wiz = GBM.ann(Object.assign({ id: GBM.uid('ann'), status: 'draft', demo: false, type: 'text', start: null, end: new Date(Date.now() + 14 * 864e5).toISOString() }, hr ? { type: 'joiner', category: 'joiner', title: 'Welcome to the GBM family' } : {}));
      if (hr) { const it = C.joiner.intro; ui.wiz.intro = { enabled: it !== 'none', template: it, duration: GBM.INTRO_DEFAULT_SEC[it] }; ui.wiz.person = ui.wiz.person || { name: '', title: '', dept: '' }; }
      ui.wiz._playlists = myTimelines().map(p => p.id).filter(id => id === 'main').slice(0, 1); ui.step = 0;
    }
    const w = ui.wiz; w._playlists = w._playlists || S.playlists.filter(p => p.items.includes(w.id)).map(p => p.id);
    const isEdit = !!byId(w.id);
    if (ui.step > 3 || ui.step < 0) ui.step = 0;
    const pvPane = `<aside class="wzpv"><div class="row" style="justify-content:space-between;align-items:center;margin-bottom:8px"><b>Live preview</b><div class="dirsw sm" role="group" aria-label="Preview look">${[['network', 'News Network'], ['studio', 'Studio Split'], ['minimal', 'Minimal']].map(([k, l]) => `<button data-wzc="${k}" class="${(ui.pvc || 'network') === k ? 'on' : ''}">${l}</button>`).join('')}</div></div>${tv('player.html?preview=_wiz&embed&muted')}`
      + `<div class="row" style="justify-content:space-between;margin-top:10px;gap:8px"><span class="small muted">Point at a field to see where it shows on the TV.</span><button class="btn sm ghost" id="wzTeaser">${ui.wzIntro ? '■ Skip the teaser' : '▶ Play with teaser'}</button></div>`
      + `<div class="wzsum small"><span>${esc(C[w.category].name)}</span><span>Teaser: ${w.intro && w.intro.enabled ? esc(GBM.teaserName(S.settings, w.intro.template)) : 'off'}</span><span>${GBM.fmtHMS(GBM.itemSeconds(w))} on screen</span></div></aside>`;
    const body = ui.step === 3 ? this.s6(w) : `<div class="wz"><div class="wzform">${[() => this.s0(w) + this.s3(w), () => this.s2(w) + this.s1(w), () => this.s4(w) + this.s5(w)][ui.step]()}</div>${pvPane}</div>`;
    return `<div class="card"><div class="row" style="justify-content:space-between"><div class="steps" style="margin:0">${STEPS.map((s, i) => `<button data-step="${i}" class="${i === ui.step ? 'on' : ''} ${i < ui.step ? 'done' : ''}"><i>${i < ui.step ? '✓' : i + 1}</i>${s}</button>`).join('')}</div><span class="small muted">${isEdit ? 'Editing' : 'New'} · Asia/Qatar time</span></div>
      <div style="margin-top:18px">${body}</div>
      <div class="row" style="margin-top:20px;justify-content:space-between"><button class="btn ghost" id="wBack" ${ui.step ? '' : 'disabled'}>Back</button>
      <div class="row"><button class="btn ghost" id="wCancel">Cancel</button><button class="btn ghost" id="wDraft">Save as draft</button>${ui.step < 3 ? `<button class="btn" id="wNext">Continue to ${STEPS[ui.step + 1]}</button>` : ''}</div></div></div>`;
  },
  s0(w) { return `<h3 class="wsec">1 · Choose a template <span class="small muted">The live preview on the right shows it with its teaser.</span></h3>${can('content.edit') ? '' : '<p class="muted small">HR Admins can compose New Joiner and Happy Birthday announcements. A Broadcast Admin approves them and publishes the timeline.</p>'}<div class="types">${TYPES.filter(t => can('content.edit') || HRC.includes(t[3])).map(([k, l, d, cat]) => `<button data-type="${k}" class="${ui.wzType === k || (!ui.wzType && w.type === k) ? 'on' : ''}">${typeThumb(k, cat)}<b>${l}</b><span>${d}</span><em>${esc(C[cat].name)} · ${esc(GBM.teaserName(S.settings, C[cat].intro))}</em></button>`).join('')}</div>`; },
  s1(w) {
    const p = w.person || {};
    return `<h3 class="wsec">Text</h3><div class="form">
      <label class="f wide" data-zone="title">${zl('Headline', 'title')}<input type="text" id="title" value="${esc(w.title)}" maxlength="90"><span class="h">Keep TV headlines under about 60 characters for readability at a distance.</span></label>
      <label class="f" data-zone="subtitle">${zl('Subtitle', 'subtitle')}<input type="text" id="subtitle" value="${esc(w.subtitle)}"></label>
      <label class="f" data-zone="cat">${zl('Category', 'cat', 'Sets the colours, the label and the default teaser.')}<select id="category">${Object.entries(C).filter(([k]) => k !== 'channel' && (can('content.edit') || HRC.includes(k))).map(([k, c]) => `<option value="${k}" ${w.category === k ? 'selected' : ''}>${c.name}</option>`).join('')}</select></label>
      <label class="f" data-zone="ar">${zl('Arabic headline', 'ar', 'Shown under the English headline. Screens set to Arabic show it as the headline.')}<input type="text" id="titleAr" dir="rtl" value="${esc(w.titleAr)}"></label>
      <label class="f" data-zone="ar">${zl('Arabic subtitle', 'ar', 'Shown under the Arabic headline on bilingual screens, and as the subtitle on Arabic screens.')}<input type="text" id="subtitleAr" dir="rtl" value="${esc(w.subtitleAr)}"></label>
      <label class="f wide" data-zone="desc">${zl(w.category === 'management' ? 'Message' : 'Description', 'desc', 'In News Network it shows with photos and video; Studio Split and Minimal show it in the side panel.')}<textarea id="description" ${w.category === 'management' ? 'rows="8"' : ''} ${w.msgDir === 'rtl' ? 'dir="rtl"' : w.msgDir === 'ltr' ? 'dir="ltr"' : 'style="unicode-bidi:plaintext;text-align:start"'}>${esc(w.description)}</textarea>${w.category === 'management' ? '<span class="h">Write the full message. If it is longer than the screen, it scrolls up slowly on its own, timed to fit the display duration in step 3.</span>' : ''}</label>
      ${w.description || w.category === 'management' ? `<label class="f" data-zone="desc">${zl('Text direction', 'desc', 'Automatic: each paragraph follows its own language, so Arabic paragraphs read right to left and English ones left to right.')}<select id="msgDir"><option value="" ${!w.msgDir ? 'selected' : ''}>Automatic, per paragraph (English left, Arabic right)</option><option value="rtl" ${w.msgDir === 'rtl' ? 'selected' : ''}>Right to left (Arabic)</option><option value="ltr" ${w.msgDir === 'ltr' ? 'selected' : ''}>Left to right (English)</option></select></label>` : ''}
      ${w.category === 'management' ? `<label class="f" data-zone="text">${zl('Background', 'text', 'Bright office: dark text on a light, daylight background. Dark: white text on the dark GBM background. With a picture or video set as the background, the text is always light.')}<select id="execTheme"><option value="" ${w.execTheme !== 'dark' ? 'selected' : ''}>Bright office (light)</option><option value="dark" ${w.execTheme === 'dark' ? 'selected' : ''}>Dark GBM</option></select></label>` : ''}
      ${w.category === 'management' ? `<label class="f wide" data-zone="banner">${zl('Title banner (optional) · image', 'banner')}<input type="file" id="bannerUp" accept="image/png,image/jpeg,image/webp,image/svg+xml"><span class="h">${w.banner ? 'Banner added: it shows above the message. Choose a file to replace it. <button type="button" class="btn sm ghost" id="bannerRm">Remove banner</button>' : 'A wide image such as a heading strip or logo lockup, shown above the headline. PNG with a transparent background works best.'}</span></label>` : ''}
      <label class="f" data-zone="meta">${zl('Department', 'meta')}<input type="text" id="department" value="${esc(w.department)}"></label>
      <label class="f" data-zone="meta">${zl('Source', 'meta')}<input type="text" id="source" value="${esc(w.source)}"></label>
      <label class="f" data-zone="qr">${zl('QR code destination', 'qr', 'Viewers scan it with a phone to open this link.')}<input type="url" id="qr" value="${esc(w.qr)}" placeholder="https://"></label>
      <label class="f">Priority<select id="priority">${Object.entries(GBM.PRIORITY).map(([k, l]) => `<option value="${k}" ${w.priority === k ? 'selected' : ''}>${k} · ${l}</option>`).join('')}</select></label>
      ${w.type === 'birthday' ? `<label class="f">Birthday<input type="date" id="p_dob" value="${p.dob ? '2000-' + esc(p.dob) : ''}"><span class="h">Only the day and month are shown on screen, never the year or age. The announcement is scheduled for that day automatically.</span></label>` : ''}
      ${w.type === 'joiner' || w.type === 'executive' || w.type === 'birthday' ? `<label class="f" data-zone="name">${zl('Full name', 'name')}<input type="text" id="p_name" value="${esc(p.name)}"></label><label class="f">Job title<input type="text" id="p_title" value="${esc(p.title)}"></label><label class="f">Department<input type="text" id="p_dept" value="${esc(p.dept)}"></label>
        <label class="f" data-zone="photo">${zl('Photograph · image', 'photo', 'Cropped to a circle.')}<input type="file" id="p_photo" accept="image/png,image/jpeg,image/webp"><span class="h">${w.type === 'executive' ? (p.photoId ? 'Photo uploaded: it shows large on the right. Choose a file to replace it.' : 'Shown large on the right of the screen. Use a waist-up photo, ideally landscape or square with a plain or removed background.') : p.photoId ? 'Photo uploaded. Choose a file to replace it.' : 'Cropped to a circle automatically.'}</span></label>` : ''}
      ${w.type === 'countdown' ? `<label class="f" data-zone="countdown">${zl('Count down to', 'countdown')}<input type="datetime-local" id="countdownTo" value="${toLocalInput(w.countdownTo)}"></label>` : ''}
      ${w.category === 'government' ? `<div class="hl wide">Government content needs an official source, source URL and original publication date, and cannot play until a reviewer marks it verified.</div>` : ''}
    </div>`;
  },
  s2(w) {
    const list = GBM.mediaList(w); const m = list[0];
    return `<h3 class="wsec" data-zone="media">${zl('Background, picture or video', 'media', 'Leave empty for the template’s animated background. Add an image, a gallery or a video to show it on screen.')}</h3>${GBM.mediaList(w).length ? `<label class="f" data-zone="media" style="margin:0 0 12px;max-width:520px">${zl('Show it as', 'media', 'Background: the full announcement text sits on top of your image or video. Picture with caption: the media fills the screen with a caption bar at the bottom.')}<select id="mediaMode"><option value="bg" ${w.mediaMode === 'bg' ? 'selected' : ''}>Background behind the announcement text</option><option value="" ${w.mediaMode !== 'bg' ? 'selected' : ''}>Main picture with a caption bar</option></select><span class="h">Background mode applies to the News Network look; Studio Split and Minimal show the media in their picture card.</span></label>` : ''}<div class="drop" id="drop" tabindex="0" data-zone="media">Drop images or a video here, or <u>choose files</u><div class="small">Add up to ${GAL_MAX} images to show them together: up to 3 sit side by side, more than 3 scroll across the screen from right to left. Phone-shaped (portrait) videos and posters are centred with a blurred copy behind.</div><div class="small">PNG, JPG, WebP, SVG (sanitised) · MP4, MOV, WebM</div><input type="file" id="file" multiple accept="image/png,image/jpeg,image/webp,image/svg+xml,video/mp4,video/quicktime,video/webm" hidden></div>
      <div id="upmsg" class="small" style="margin-top:10px"></div>
      ${list.length > 1 ? `<h2 style="margin-top:16px">Gallery · ${list.length} images</h2><p class="small muted">${list.length > 3 ? 'More than 3 images: they scroll from right to left in this order and repeat.' : 'Shown side by side, centred.'} Use the arrows to change the order.</p>
        <div class="galed">${list.map((x, i) => `<div class="gitem"><div id="gth-${i}" class="thumb"></div><div class="small" title="${esc(x.name)}">${i + 1}. ${esc(x.name)}</div><div class="row" style="gap:4px"><button class="btn sm ghost" data-gmv="${i}" data-d="-1" ${i ? '' : 'disabled'} aria-label="Move earlier">◀</button><button class="btn sm ghost" data-gmv="${i}" data-d="1" ${i < list.length - 1 ? '' : 'disabled'} aria-label="Move later">▶</button><button class="btn sm ghost" data-grm="${i}" style="color:var(--red)">Remove</button></div></div>`).join('')}</div>
        ${list.length > 3 ? `<div class="form" style="margin-top:12px"><label class="f">Scroll speed <b id="gsv">${spdLabel(w.galSpeed)}</b><input type="range" id="galSpeed" min="0.25" max="3" step="0.25" value="${+w.galSpeed || 1}"><span class="h">Slower ← → Faster. One full pass takes about <b id="gpass">${galPassSecs(w)}</b> seconds; the announcement stays on screen at least that long.</span></label></div>` : ''}
        <button class="btn sm ghost" id="rmMedia" style="margin-top:10px">Remove all images</button>`
      : m ? `<div class="row" style="margin-top:14px"><div id="mthumb"></div><div><b>${esc(m.name)}</b><div class="small muted">${m.kind} · ${m.w}×${m.h}${m.h > m.w ? ' (portrait)' : ''}${m.dur ? ' · ' + GBM.fmtDur(m.dur) : ''} · ${(m.size / 1048576).toFixed(1)} MB</div>
        <div class="row" style="margin-top:8px"><label class="f" style="font-weight:400"><span>Fit</span><select id="fit" style="width:auto"><option value="contain" ${w.fit !== 'cover' ? 'selected' : ''}>Centred with blurred fill (never crops)</option><option value="cover" ${w.fit === 'cover' ? 'selected' : ''}>Fill the screen (crops edges)</option></select></label>
        <button class="btn sm ghost" id="rmMedia">Remove media</button></div>${m.kind === 'image' ? '<p class="small muted">Add more images to make a gallery.</p>' : ''}</div></div>
        ${m.kind === 'video' ? `<div class="form" style="margin-top:12px"><div class="f"><label for="vol">Original video sound <b id="vvv">${w.volume === 0 ? 'Muted' : (w.volume ?? 80) + '%'}</b></label><input type="range" id="vol" min="0" max="100" step="5" value="${w.volume ?? 80}"><span class="h"><label style="font-weight:400"><input type="checkbox" id="vmute" ${w.volume === 0 ? 'checked' : ''}> Mute the video's own sound</label></span></div>
          <label class="f">Background music during this video<select id="musicUnder">${[['default', 'Use the system setting'], ['duck', 'Lower the music'], ['pause', 'Pause the music'], ['keep', 'Keep the music level']].map(([k, l]) => `<option value="${k}" ${(w.musicUnder || 'default') === k ? 'selected' : ''}>${l}</option>`).join('')}</select><span class="h">Only matters when the video plays with sound. ${S.settings.audio ? '' : 'Player audio is Muted in Brand & System Settings, so videos play silently on the TVs.'}</span></label></div>` : ''}` : bgDesignHTML(w)}
      ${S.media.length ? `<h2 style="margin-top:18px">Or add from the media library</h2><div class="row">${S.media.slice(-12).map(x => `<button class="btn sm ghost" data-pick="${x.id}">${esc(x.name)}</button>`).join('')}</div>` : ''}`;
  },
  s3(w) {
    return `<h3 class="wsec">2 · Teaser before the announcement</h3><div class="form"><label class="f" data-zone="teaser">${zl('Teaser clip', 'teaser', 'A short branded animation that plays before the announcement.')}<select id="i_on"><option value="1" ${w.intro.enabled ? 'selected' : ''}>Show teaser</option><option value="0" ${!w.intro.enabled ? 'selected' : ''}>Hide teaser</option></select></label>
      <label class="f" data-zone="teaser">Teaser design<select id="i_tpl">${GBM.teaserList(S.settings).map(([k, l]) => `<option value="${k}" ${w.intro.template === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <label class="f" data-zone="teaser">Teaser length (seconds)<input type="number" id="i_dur" min="0" max="12" step=".5" value="${w.intro.duration}"></label>
      <label class="f" data-zone="teaser">${zl('Teaser title (optional)', 'teaser', 'Replaces the big words of the teaser animation.')}<input type="text" id="t_title" maxlength="60" value="${esc(w.intro.title || '')}" placeholder="Uses the template's wording if empty"></label>
      <label class="f" data-zone="teaser">${zl('Teaser text (optional)', 'teaser', 'The second line of the teaser animation.')}<input type="text" id="t_text" maxlength="90" value="${esc(w.intro.text || '')}" placeholder="For example: Big news from Cloud Solutions"></label>
      <label class="f wide" data-zone="teaser">${zl('Teaser background (optional) · image or short video', 'teaser', 'Shown behind the teaser animation only. For a background behind the announcement itself, add it in step 2, Content & media.')}<input type="file" id="t_bg" accept="image/png,image/jpeg,image/webp,video/mp4,video/webm"><span class="h">${w.intro.bg ? `Using ${esc((w.intro.bg.name) || 'uploaded media')}. <a href="#" id="t_bgrm">Remove</a>` : 'An image or short video behind the teaser animation. Leave empty for the animated GBM background.'}</span></label></div>
      <p class="small muted">When a teaser plays on TVs (every item, only on a category change, or at intervals) is set in Brand &amp; System Settings.</p>`;
  },
  s4(w) {
    return `<h3 class="wsec">On screen</h3><div class="form"><label class="f" data-zone="text">${zl('Layout', 'text', 'Branded layout follows each screen’s look. Fullscreen centres the content.')}<select id="layout"><option value="news" ${w.layout !== 'fullscreen' ? 'selected' : ''}>Branded broadcast layout</option><option value="fullscreen" ${w.layout === 'fullscreen' ? 'selected' : ''}>Fullscreen content</option></select></label>
      <label class="f" data-zone="cat">${zl('Category label on screen', 'cat')}<select id="hideCat"><option value="0" ${!w.hideCat ? 'selected' : ''}>Show</option><option value="1" ${w.hideCat ? 'selected' : ''}>Hide while it plays</option></select><span class="h">Hide it for full-screen videos, images and galleries. The teaser before the announcement still names the category.</span></label>
      <div class="f"><span>Display duration <span class="small muted">hours : minutes : seconds</span></span>${hmsInput('dur', w.duration)}<input type="hidden" id="duration" value="${w.duration}"></div>
      ${w.media && w.media.kind === 'video' ? `<label class="f">Video<select id="playToEnd"><option value="1" ${w.playToEnd ? 'selected' : ''}>Play until it finishes (${w.media.dur ? GBM.fmtHMS(w.media.dur) : 'auto'})</option><option value="0" ${!w.playToEnd ? 'selected' : ''}>Loop for the display duration</option></select></label>` : ''}
      <label class="f" data-zone="text">${zl('Title and description on screen', 'text', 'Hide them to let an image, gallery or video fill the screen.')}<select id="hideText"><option value="0" ${!(w.hideText || w.lowerThird === false) ? 'selected' : ''}>Show</option><option value="1" ${w.hideText || w.lowerThird === false ? 'selected' : ''}>Hide: the media fills the screen</option></select><span class="h">${GBM.mediaList(w).length ? 'Hiding works in every look (network, studio, minimal).' : 'Only applies when the announcement has an image, gallery or video.'}</span></label>
      <label class="f" data-zone="ticker">${zl('Ticker', 'ticker')}<select id="tickerOn"><option value="1" ${w.ticker !== false ? 'selected' : ''}>Show</option><option value="0" ${w.ticker === false ? 'selected' : ''}>Hide during this item</option></select></label>
      <label class="f" data-zone="topbar">${zl('Channel branding', 'topbar')}<select id="brandingOff"><option value="0" ${!w.brandingOff ? 'selected' : ''}>Show top bar</option><option value="1" ${w.brandingOff ? 'selected' : ''}>Hide top bar</option></select></label>
      <label class="f">Minimum gap between repeats (minutes)<input type="number" id="minGapMin" min="0" value="${w.minGapMin || 0}"></label></div>
      <p class="small muted">Slot length including intro and transition: <b>${GBM.fmtDur(GBM.itemSeconds(w))}</b></p>`;
  },
  s5(w) {
    return `<h3 class="wsec">When and where</h3><div class="form"><label class="f">Start (Doha)<input type="datetime-local" id="start" value="${toLocalInput(w.start)}"><span class="h">Leave empty to start immediately.</span></label>
      <label class="f">End (Doha)<input type="datetime-local" id="end" value="${toLocalInput(w.end)}"><span class="h">Expired items stop playing automatically, also offline.</span></label>
      <label class="f">Visibility<select id="visibility">${['internal', 'selected screens', 'public website', 'internal and public', 'social media export'].map(v => `<option ${w.visibility === v ? 'selected' : ''}>${v}</option>`).join('')}</select><span class="h">New items default to internal. Public pages only ever show items marked public.</span></label>
      <div class="f wide">Target screens<div class="row" id="targets"><label class="chip"><input type="checkbox" value="all" ${w.targets.includes('all') ? 'checked' : ''}> All screens</label>${S.screens.map(s => `<label class="chip"><input type="checkbox" value="${s.id}" ${w.targets.includes(s.id) ? 'checked' : ''}> ${esc(s.name)}</label>`).join('')}</div></div>
      <div class="f wide">Add to timelines<div class="row" id="pls">${myTimelines().map(p => `<label class="chip"><input type="checkbox" value="${p.id}" ${w._playlists.includes(p.id) ? 'checked' : ''}> ${esc(p.name)}</label>`).join('')}</div></div></div>`;
  },
  s6(w) {
    return `<div class="grid split"><div><div id="pvwrap"></div><div class="row" style="margin-top:12px"><button class="btn ghost sm" id="pvRefresh">Refresh preview</button>${['network', 'studio', 'minimal'].map(c => `<button class="btn sm ghost" data-pvc="${c}">${c}</button>`).join('')}</div></div>
      <div class="card" style="box-shadow:0 0 0 1px var(--line)"><h2>Ready to publish</h2><table class="small">${[['Headline', w.title], ['Category', C[w.category].name + (w.hideCat ? ' (label hidden on screen)' : '')], ['Intro', w.intro.enabled ? GBM.teaserName(S.settings, w.intro.template) : 'Off'], ['Media', (l => l.length > 1 ? `Gallery of ${l.length} images${l.length > 3 ? ', scrolling' : ''}` : l.length ? `${l[0].kind}${l[0].h > l[0].w ? ' (portrait)' : ''}` : 'Branded motion background')(GBM.mediaList(w)) + ((w.hideText || w.lowerThird === false) && GBM.mediaList(w).length ? ' · title hidden' : '')], ['Slot', GBM.fmtHMS(GBM.itemSeconds(w))], ['Starts', w.start ? fmtDT(w.start) : 'Immediately'], ['Ends', w.end ? fmtDT(w.end) : 'No expiry'], ['Screens', w.targets.join(', ')], ['Timelines', w._playlists.map(id => (S.playlists.find(p => p.id === id) || { name: id }).name).join(', ') || 'None'], ['Visibility', w.visibility]].map(([k, v]) => `<tr><td class="muted">${k}</td><td>${esc(v)}</td></tr>`).join('')}</table>
      ${!w.title ? '<p class="small" style="color:var(--red)">Add a headline before publishing.</p>' : ''}
      <div class="row" style="margin-top:14px"><button class="btn ${can('content.approve') ? 'ghost' : ''}" id="wSubmit">Submit for approval</button>${can('content.approve') ? `<button class="btn" id="wPublish" ${w.title ? '' : 'disabled'}>${w.start && Date.parse(w.start) > Date.now() ? 'Approve and schedule' : SERVER ? 'Approve' : 'Publish now'}</button>` : ''}</div>
      ${SERVER ? '<p class="small muted">Approved items reach TVs when their timeline is published.</p>' : ''}</div></div>`;
  },
  read() {
    const w = ui.wiz; const v = id => { const e = document.getElementById(id); return e ? e.value : undefined; };
    ['title', 'subtitle', 'titleAr', 'subtitleAr', 'description', 'department', 'source', 'qr', 'priority', 'layout', 'visibility', 'fit', 'mediaMode', 'msgDir', 'execTheme'].forEach(k => { const x = v(k); if (x !== undefined) w[k] = x; });
    if (v('hideCat') !== undefined) w.hideCat = v('hideCat') === '1';
    if (v('category') !== undefined && v('category') !== w.category) { w.category = v('category'); w.bgDesign = ''; const t = C[w.category].intro; w.intro = { enabled: t !== 'none', template: t, duration: GBM.INTRO_DEFAULT_SEC[t] }; }
    if (v('p_name') !== undefined) { w.person = Object.assign(w.person || {}, { name: v('p_name'), title: v('p_title'), dept: v('p_dept') }); w.person.initials = (w.person.name || '').split(/\s+/).map(s => s[0] || '').join('').slice(0, 2).toUpperCase(); if (w.type === 'joiner' && w.person.name && !w.subtitle) w.subtitle = `${w.person.name} · ${w.person.title}`; }
    if (v('p_dob') !== undefined && w.person) { const d = v('p_dob'); const md = d ? d.slice(5, 10) : ''; if (md && md !== w.person.dob) { w.person.dob = md; const [mm, dd] = md.split('-').map(Number); const now = new Date(Date.now() + 3 * 3600e3); let y = now.getUTCFullYear(); const day = yr => new Date(Date.UTC(yr, mm - 1, dd) - 3 * 3600e3); if (day(y).getTime() + 864e5 < Date.now()) y++; w.start = day(y).toISOString(); w.end = new Date(day(y).getTime() + 864e5 - 60e3).toISOString(); } if (!md) w.person.dob = ''; if (w.type === 'birthday' && w.person.name) w.title = `Happy Birthday, ${w.person.name}`; }
    if (v('t_title') !== undefined) { w.intro = Object.assign(w.intro || {}, { title: v('t_title').trim(), text: v('t_text').trim() }); }
    if (v('vol') !== undefined) { w.volume = $('#vmute').checked ? 0 : +v('vol'); w.musicUnder = v('musicUnder'); }
    if (v('galSpeed') !== undefined) w.galSpeed = +v('galSpeed');
    if (v('countdownTo') !== undefined) w.countdownTo = fromLocalInput(v('countdownTo'));
    if (v('i_tpl') !== undefined) {
      const nt = v('i_tpl'), changed = nt !== w.intro.template;
      w.intro = Object.assign(w.intro || {}, { template: nt, duration: +v('i_dur') || 0, enabled: v('i_on') === '1' && nt !== 'none' });
      // Seasonal greeting: the teaser picked sets the occasion (category label) and the matching background
      const occ = { ramadan: 'ramadan', iftar: w.category === 'eid' ? 'eid' : 'ramadan', eid: 'eid', seasonal: w.category === 'ramadan' ? 'ramadan' : 'eid', national: 'nationalday' }[nt];
      if (changed && occ && (ui.wzType === 'seasonal' || ['eid', 'ramadan', 'nationalday'].includes(w.category))) { w.category = occ; w.bgDesign = nt === 'national' ? '' : nt; }
    }
    if (v('bgDesign') !== undefined) w.bgDesign = v('bgDesign');
    if (v('pc1') !== undefined) { const eff = w.bgDesign || ({ eid: 'eid', ramadan: 'ramadan' }[w.category] || ''); const D = GBM.BG_PAL[eff] || []; const p = { c1: v('pc1'), c2: v('pc2'), acc: v('pc3') }; w.palette = p.c1 === D[0] && p.c2 === D[1] && p.acc === D[2] ? null : p; }
    if (v('duration') !== undefined) { w.duration = Math.max(3, +v('duration') || 10); w.hideText = v('hideText') === '1'; w.lowerThird = !w.hideText; w.brandingOff = v('brandingOff') === '1'; w.ticker = v('tickerOn') !== '0'; w.minGapMin = +v('minGapMin') || 0; if (v('playToEnd') !== undefined) { w.playToEnd = v('playToEnd') === '1'; } }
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
    $$('[data-step]').forEach(b => b.onclick = () => { self.read(); ui.step = +b.dataset.step; if (ui.step) ui.wzIntro = false; render(); });
    const fr = $('.wzpv iframe');
    if (fr) {
      const send = () => { try { fr.contentWindow.postMessage({ t: 'gbm-wiz', a: JSON.parse(JSON.stringify(w)), intro: !!ui.wzIntro, concept: ui.pvc || 'network' }, location.origin); } catch (e) {} };
      const hl = z => { try { fr.contentWindow.postMessage({ t: 'gbm-hl', z }, location.origin); } catch (e) {} };
      window._wzSend = { send, win: fr.contentWindow };
      if (!window._wzReady) { window._wzReady = true; addEventListener('message', e => { const c = window._wzSend; if (e.origin === location.origin && c && e.source === c.win && e.data && e.data.t === 'gbm-wiz-ready') c.send(); }); }
      fr.addEventListener('load', () => { window._wzSend.win = fr.contentWindow; setTimeout(send, 400); });
      let tmr; const later = () => { clearTimeout(tmr); tmr = setTimeout(() => { self.read(); send(); const z = document.querySelector('.wzform [data-zone]:focus-within'); if (z) setTimeout(() => hl(z.dataset.zone), 900); }, 600); };
      $('.wzform').addEventListener('input', later); $('.wzform').addEventListener('change', later);
      $$('.wzform [data-zone]').forEach(el => { el.addEventListener('mouseenter', () => hl(el.dataset.zone)); el.addEventListener('mouseleave', () => hl(null)); el.addEventListener('focusin', () => hl(el.dataset.zone)); el.addEventListener('focusout', () => hl(null)); });
      $$('[data-wzc]').forEach(b => b.onclick = () => { ui.pvc = b.dataset.wzc; $$('[data-wzc]').forEach(x => x.classList.toggle('on', x === b)); send(); });
      $('#wzTeaser').onclick = () => { ui.wzIntro = !ui.wzIntro; $('#wzTeaser').textContent = ui.wzIntro ? '■ Skip the teaser' : '▶ Play with teaser'; self.read(); send(); };
    }
    $('#wBack').onclick = () => { self.read(); ui.step--; ui.wzIntro = !ui.step; render(); };
    if ($('#wNext')) $('#wNext').onclick = () => { self.read(); ui.step++; ui.wzIntro = false; render(); scrollTo(0, 0); };
    $('#wCancel').onclick = () => { ui.wiz = null; go('list'); };
    $('#wDraft').onclick = () => { self.persist(byId(w.id) && w.status !== 'draft' ? null : 'draft'); commit('edit', `Saved “${w.title || 'Untitled'}”`); toast('Saved'); };
    $$('[data-type]').forEach(b => b.onclick = () => { const t = TYPES.find(x => x[0] === b.dataset.type); w.type = t[0] === 'partner' || t[0] === 'seasonal' ? 'text' : t[0] === 'breaking' ? 'text' : t[0]; w.category = t[3]; const it = C[w.category].intro; w.intro = { enabled: it !== 'none', template: it, duration: GBM.INTRO_DEFAULT_SEC[it] }; if (t[0] === 'breaking') w.priority = 'P1'; if (t[0] === 'seasonal') w.layout = 'fullscreen'; if (t[0] === 'birthday') { w.title = w.title || 'Happy Birthday'; w.description = w.description || 'Wishing you a wonderful birthday and a fantastic year ahead.'; w.person = w.person || { name: '', title: '', dept: '' }; w._playlists = myTimelines().filter(p => /hr|lounge|main/i.test(p.id + p.name)).map(p => p.id); }
      if (t[0] === 'joiner') { w.title = w.title || 'Welcome to the GBM family'; w.end = new Date(Date.now() + 14 * 864e5).toISOString(); } if (t[0] === 'visitor') { w.title = 'GBM Qatar welcomes'; w.end = new Date(Date.now() + 864e5).toISOString(); } if (t[0] === 'countdown') w.countdownTo = w.countdownTo || new Date(Date.now() + 30 * 864e5).toISOString(); ui.wzType = t[0]; ui.wzIntro = true; render(); });
    const tb = $('#t_bg'); if (tb) tb.onchange = async () => { const f = tb.files[0]; if (!f) return; self.read(); if (!/^(image\/(png|jpeg|webp)|video\/(mp4|webm))$/.test(f.type)) return toast('Use a PNG, JPG, WebP, MP4 or WebM file'); if (f.size > 60 * 1048576) return toast('Keep teaser backgrounds under 60 MB'); const id = await GBM.mediaPut(f); w.intro.bg = { id, name: f.name, kind: f.type.startsWith('video') ? 'video' : 'image' }; toast('Teaser background added'); render(); };
    if ($('#t_bgrm')) $('#t_bgrm').onclick = e => { e.preventDefault(); self.read(); delete w.intro.bg; render(); };
    const bu = $('#bannerUp'); if (bu) bu.onchange = async () => { const f = bu.files[0]; if (!f) return; self.read(); w.banner = await GBM.mediaPut(f); toast('Title banner added'); render(); };
    if ($('#bannerRm')) $('#bannerRm').onclick = e => { e.preventDefault(); self.read(); delete w.banner; render(); };
    if ($('#category')) $('#category').addEventListener('change', () => { self.read(); render(); });
    if ($('#msgDir')) $('#msgDir').addEventListener('change', () => { self.read(); render(); });
    if ($('#bgDesign')) $('#bgDesign').addEventListener('change', () => { self.read(); w.palette = null; render(); });
    if ($('#i_tpl')) $('#i_tpl').addEventListener('change', () => { self.read(); render(); });
    $$('[data-pal]').forEach(b => b.onclick = () => { const x = PAL_PRESETS[+b.dataset.pal]; self.read(); w.palette = { c1: x[1], c2: x[2], acc: x[3] }; render(); });
    if ($('#palReset')) $('#palReset').onclick = () => { self.read(); w.palette = null; render(); };
    const pp = $('#p_photo'); if (pp) pp.onchange = async () => { const f = pp.files[0]; if (!f) return; self.read(); w.person = w.person || {}; w.person.photoId = await GBM.mediaPut(f); toast('Photo uploaded'); };
    const drop = $('#drop'); if (drop) {
      const fi = $('#file'); drop.onclick = () => fi.click(); drop.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') fi.click(); };
      drop.ondragover = e => { e.preventDefault(); drop.classList.add('over'); }; drop.ondragleave = () => drop.classList.remove('over');
      drop.ondrop = e => { e.preventDefault(); drop.classList.remove('over'); handleFiles([...e.dataTransfer.files]); };
      fi.onchange = () => handleFiles([...fi.files]);
      if (w.media) GBM.mediaURL(w.media).then(u => { if (!u || !$('#mthumb')) return; $('#mthumb').innerHTML = w.media.kind === 'video' ? `<video class="thumb" src="${u}" muted></video>` : `<img class="thumb" src="${u}" alt="">`; });
      GBM.mediaList(w).forEach((x, i) => { if (!$('#gth-' + i)) return; GBM.mediaURL(x).then(u => { const e = $('#gth-' + i); if (u && e) e.innerHTML = `<img class="thumb" src="${u}" alt="">`; }); });
      $$('[data-pick]').forEach(b => b.onclick = () => { self.read(); const msg = addMedia(w, S.media.find(m => m.id === b.dataset.pick)); render(); if (msg) $('#upmsg').textContent = msg; });
      $$('[data-grm]').forEach(b => b.onclick = () => { self.read(); const l = GBM.mediaList(w); l.splice(+b.dataset.grm, 1); setMediaList(w, l); render(); });
      $$('[data-gmv]').forEach(b => b.onclick = () => { self.read(); const l = GBM.mediaList(w); const i = +b.dataset.gmv, j = i + +b.dataset.d; if (j < 0 || j >= l.length) return; [l[i], l[j]] = [l[j], l[i]]; setMediaList(w, l); render(); });
      if ($('#rmMedia')) $('#rmMedia').onclick = () => { setMediaList(w, []); render(); };
      if ($('#vol')) { const upd = () => { const mt = $('#vmute').checked; $('#vvv').textContent = mt || +$('#vol').value === 0 ? 'Muted' : $('#vol').value + '%'; }; $('#vol').oninput = () => { if (+$('#vol').value > 0) $('#vmute').checked = false; upd(); }; $('#vmute').onchange = upd; }
      if ($('#galSpeed')) $('#galSpeed').oninput = () => { w.galSpeed = +$('#galSpeed').value; $('#gsv').textContent = spdLabel(w.galSpeed); $('#gpass').textContent = galPassSecs(w); };
    }
    if (ui.step === 3) {
      const pv = c => { self.persist(); GBM.save(S, 'edit'); $('#pvwrap').innerHTML = tv(`player.html?preview=${w.id}&embed&concept=${c || 'network'}&t=${Date.now()}`); };
      if (!byId(w.id)) { w.status = w.status || 'draft'; } pv();
      $('#pvRefresh').onclick = () => pv(); $$('[data-pvc]').forEach(b => b.onclick = () => pv(b.dataset.pvc));
      $('#wSubmit').onclick = () => { self.persist('pending'); commit('edit', `Submitted “${w.title}” for approval`); toast('Submitted for approval'); ui.wiz = null; ui.filter = 'pending'; go('list'); };
      if ($('#wPublish')) $('#wPublish').onclick = () => { self.persist('approved'); const a = byId(w.id); a.publishedAt = new Date().toISOString(); commit('edit', `Approved “${w.title}”`); toast(SERVER ? 'Approved. Press Publish on the timeline to send it to TVs.' : a.start && Date.parse(a.start) > Date.now() ? 'Scheduled' : 'Published to the selected screens'); if (w._playlists && w._playlists[0]) ui.pl = w._playlists[0]; ui.wiz = null; go('timeline'); };
    }
  }
};
const GAL_MAX = 12;
const spdLabel = x => { x = +x || 1; return x === 1 ? '1× (default)' : x + '×'; };
// Rough time for one full pass of a scrolling gallery on a 1920×1080 TV (matches the player's 37 px/s default).
function galPassSecs(w) { const l = GBM.mediaList(w); const h = (w.hideText || w.lowerThird === false) ? 846 : 610; const px = l.reduce((s, m) => s + (m.w && m.h ? h * m.w / m.h : h * .8) + 32, 0); return Math.round(Math.max(8, px / (37 * (+w.galSpeed || 1)))); }
// The wizard keeps media as one ordered list: one video, or 1 to GAL_MAX images (2 or more make a gallery).
function setMediaList(w, list) {
  w.media = list[0] || null; w.gallery = list.length > 1 ? list.slice(0, GAL_MAX) : [];
  if (['text', 'image', 'video'].includes(w.type)) w.type = w.media ? w.media.kind : 'text';
}
function addMedia(w, m) {
  if (!m) return '';
  const cur = GBM.mediaList(w);
  if (m.kind === 'video') { setMediaList(w, [m]); if (m.dur) { w.playToEnd = true; w.duration = Math.ceil(m.dur); } return cur.length ? 'A video plays on its own, so it replaced the images.' : ''; }
  const imgs = cur.filter(x => x.kind === 'image');
  if (imgs.some(x => x.id === m.id)) return `${m.name} is already in this announcement.`;
  if (imgs.length >= GAL_MAX) return `A gallery holds up to ${GAL_MAX} images.`;
  setMediaList(w, imgs.concat(m));
  const n = imgs.length + 1; if (n > 3 && (+w.duration || 0) < n * 5) w.duration = n * 5; // time for the gallery to scroll past
  return cur.some(x => x.kind === 'video') ? 'Images replaced the video.' : '';
}
async function handleFiles(files) {
  const w = ui.wiz; const msg = $('#upmsg'); V.create.read(); const notes = [];
  for (const f of files.slice(0, GAL_MAX)) {
    const ok = /^(image\/(png|jpeg|webp|svg\+xml)|video\/(mp4|quicktime|webm))$/.test(f.type);
    if (!ok) { msg.innerHTML = `<span style="color:var(--red)">${esc(f.name)}: this format is not supported yet.</span>`; continue; }
    if (f.size > 300 * 1048576) { msg.innerHTML = `<span style="color:var(--red)">${esc(f.name)} is larger than 300 MB. Please compress it (a 1080p video for TVs is usually well under 100 MB) and try again.</span>`; continue; }
    if (f.type === 'image/svg+xml') { const t = await f.text(); if (/<script|on\w+\s*=|javascript:|<foreignObject/i.test(t)) { msg.innerHTML = `<span style="color:var(--red)">${esc(f.name)} contains scripts and was rejected.</span>`; continue; } }
    const dup = S.media.find(m => m.name === f.name && m.size === f.size);
    if (dup) { const n = addMedia(w, dup); notes.push(n || `${f.name} is already in the library, so the existing copy is used.`); continue; }
    msg.textContent = `Uploading ${f.name}…`;
    const kind = f.type.startsWith('video') ? 'video' : 'image'; const url = URL.createObjectURL(f);
    const meta = await new Promise(r => { if (kind === 'image') { const i = new Image(); i.onload = () => r({ w: i.naturalWidth, h: i.naturalHeight }); i.onerror = () => r({ w: 0, h: 0 }); i.src = url; } else { const v = document.createElement('video'); v.preload = 'metadata'; v.onloadedmetadata = () => r({ w: v.videoWidth, h: v.videoHeight, dur: v.duration }); v.onerror = () => r({ w: 0, h: 0 }); v.src = url; } });
    const big = f.size > 8 * 1048576, mb = (f.size / 1048576).toFixed(0);
    if (big) msg.textContent = `Uploading ${f.name} (${mb} MB)… 0%`;
    let id; try { id = await GBM.mediaPut(f, p => { msg.textContent = `Uploading ${f.name} (${mb} MB)… ${Math.round(p * 100)}%`; }); } catch (e) { msg.innerHTML = `<span style="color:var(--red)">${esc(f.name)}: ${esc(e.message)}</span>`; continue; }
    const m = { id, kind, name: f.name, size: f.size, type: f.type, w: meta.w, h: meta.h, dur: meta.dur, at: new Date().toISOString() };
    S.media.push(m); const note = addMedia(w, m);
    const lo = Math.min(meta.w, meta.h), hi = Math.max(meta.w, meta.h);
    const warn = meta.w && (hi < 1000 || lo < 640) ? ` Resolution ${meta.w}×${meta.h} is below HD and may look soft on large screens.` : '';
    notes.push(`Uploaded ${f.name}.${warn}${note ? ' ' + note : ''}`);
    GBM.save(S, 'media');
  }
  const t = notes.join(' ') || msg.textContent; render(); $('#upmsg').textContent = t;
}

/* ----- timeline ----- */
V.timeline = {
  html() {
    const pls = myTimelines(); const pl = pls.find(p => p.id === ui.pl) || pls[0];
    if (!pl) return '<div class="card"><div class="empty">No timelines are assigned to you yet. Ask a Super Admin to assign one under Users &amp; Roles.</div></div>';
    ui.pl = pl.id; const hr = !can('content.edit');
    const on = online(); const playing = new Set(S.screens.filter(s => s.playlist === pl.id && on[s.id]).map(s => on[s.id].ann));
    const z = ui.zoom; let acc = 0; let pn = 0; const playNo = {}; pl.items.forEach((id, i) => { if (!GBM.whyNot(byId(id), Date.now())) playNo[i] = ++pn; });
    const blocks = pl.items.map((id, i) => {
      const a = byId(id); if (!a) return '';
      const why = GBM.whyNot(a, Date.now()); const secs = GBM.itemSeconds(a); const intro = a.intro && a.intro.enabled ? a.intro.duration : 0;
      const c = C[a.category]; acc += why ? 0 : secs; const lock = hr && !HRC.includes(a.category);
      return `<div class="blk${lock ? ' lock' : ''} ${ui.sel.has(i) ? 'sel' : ''} ${a.hidden ? 'hid' : ''} ${why && !a.hidden ? 'inel' : ''} ${playing.has(a.id) ? 'now' : ''}" draggable="${lock ? 'false' : 'true'}" data-i="${i}" style="width:${Math.max(110, secs * z)}px" title="${esc(a.title)}${why ? ' — not playing: ' + why : ''}">
        <div class="cb" style="background-color:${c.color};border-bottom:2px solid ${c.accent}"></div>
        <div class="in">${intro ? `<div class="intro" style="width:${Math.max(16, intro * z)}px">INTRO ${intro}s</div>` : ''}<div class="bd"><b>${esc(a.title)}</b><span class="t">${playNo[i] ? `<b class="pno" title="Plays ${playNo[i]} of ${pn}">▶ ${playNo[i]}</b>` : '<b class="pno off" title="Does not play">not playing</b>'} · ${a.duration}s${a.playToEnd ? ' · to end' : ''}</span><span class="small muted">${why ? esc(why) : esc(c.name)}</span></div></div>
        ${lock ? '' : `<div class="mv" role="group" aria-label="Move ${esc(a.title)}"><button data-mv="first" data-mi="${i}" title="Move to first" ${i === 0 ? 'disabled' : ''}>&#x21E4;</button><button data-mv="-1" data-mi="${i}" title="Move earlier" ${i === 0 ? 'disabled' : ''}>&#x25C0;</button><span title="Play position">${playNo[i] ? `${playNo[i]}/${pn}` : '–'}</span><button data-mv="1" data-mi="${i}" title="Move later" ${i === pl.items.length - 1 ? 'disabled' : ''}>&#x25B6;</button><button data-mv="last" data-mi="${i}" title="Move to last" ${i === pl.items.length - 1 ? 'disabled' : ''}>&#x21E5;</button></div>`}
        ${playing.has(a.id) ? '<span class="nowtag">ON AIR</span>' : ''}${lock ? '' : `<div class="rs" data-rs="${i}" title="Drag to change duration"></div>`}</div>`;
    }).join('');
    const total = playlistSecs(pl, true), all = playlistSecs(pl, false);
    const ticks = []; for (let s = 0; s <= all + 30; s += 30) ticks.push(`<span style="position:absolute;left:${s * z}px">${GBM.fmtDur(s)}</span>`);
    return `<div class="card"><div class="tl-head"><select id="plSel" style="width:auto" aria-label="Timeline">${pls.map(p => `<option value="${p.id}" ${p.id === pl.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select>
      ${hr ? `<span class="chip">${esc(audLabel(pl.audience))}</span>` : `<label class="small muted row" style="gap:6px">Audience <select id="plAud" style="width:auto">${AUD.map(([k, l]) => `<option value="${k}" ${pl.audience === k ? 'selected' : ''}>${l}</option>`).join('')}${pl.audience && !AUD.some(a => a[0] === pl.audience) ? `<option selected>${esc(pl.audience)}</option>` : ''}</select></label><button class="btn sm ghost" id="tNew">New timeline</button>`}
      <span class="chip ok">Loop ${GBM.fmtDur(total)} on air</span><span class="chip">${pl.items.length} items · ${GBM.fmtDur(all)} if all were eligible</span>
      <span class="small muted">${SERVER ? 'TVs' : 'Screens'}: ${S.screens.filter(s => s.playlist === pl.id).map(s => esc(s.name)).join(', ') || 'none'}</span><div style="flex:1"></div>
      <label class="small muted row">Zoom <input type="range" id="zoom" min="2" max="14" value="${z}"></label></div>
      <div class="row" style="margin-bottom:12px">
        <button class="btn sm ghost" id="tUndo" ${ui.undo.length ? '' : 'disabled'}>Undo</button><button class="btn sm ghost" id="tRedo" ${ui.redo.length ? '' : 'disabled'}>Redo</button>
        ${hr ? '' : `<button class="btn sm ghost" data-t="copy">Copy</button><button class="btn sm ghost" data-t="paste" ${ui.clip.length ? '' : 'disabled'}>Paste</button><button class="btn sm ghost" data-t="dup">Duplicate</button>
        <button class="btn sm ghost" data-t="hide">Hide / unhide</button>`}<button class="btn sm ghost" data-t="remove">Remove from timeline</button>
        <button class="btn sm ghost" id="tAdd">Add item</button>${hr ? '' : '<button class="btn sm ghost" id="tSaveAs">Copy as new timeline</button>'}${!hr && S.playlists.length > 1 && pl.id !== 'main' ? '<button class="btn sm ghost" id="tDel" style="color:var(--red)">Delete timeline</button>' : ''}<button class="btn sm" id="tPreview">Preview timeline</button></div>
      ${publishCard(pl)}
      <div class="tl"><div style="min-width:${all * z + 200}px"><div class="tl-ruler">${ticks.join('')}</div><div class="tl-track" id="track">${blocks}</div></div></div>
      <div class="legend" style="margin-top:12px"><span>Use ◀ ▶ on a block to move it one place, ⇤ ⇥ to send it first or last, or drag blocks · select a block and press ← → (Alt+← → for first/last) · drag a block's right edge to change its duration · click to select, Shift-click for several · Delete key removes · Ctrl+Z / Ctrl+Y</span></div>
      <div class="legend" style="margin-top:8px"><span><span class="sw" style="background:repeating-linear-gradient(135deg,rgba(63,193,224,.5) 0 3px,transparent 3px 6px)"></span> intro</span><span>dashed amber = in the timeline but not eligible now (scheduled, expired, draft…)</span><span>striped = hidden</span>${hr ? '<span>greyed = not yours to move</span>' : ''}</div></div>
      <div class="card" style="margin-top:16px"><h2>Running order</h2><div class="scroll"><table class="stack"><thead><tr><th>#</th><th>Content</th><th>Intro</th><th>Display</th><th>Starts at (loop)</th><th>State</th></tr></thead><tbody>${(() => { let t = 0; return pl.items.map((id, i) => { const a = byId(id); if (!a) return ''; const why = GBM.whyNot(a, Date.now()); const st = why ? '—' : GBM.fmtDur(t); if (!why) t += GBM.itemSeconds(a); return `<tr><td>${String(i + 1).padStart(2, '0')}</td><td>${esc(a.title)}</td><td>${a.intro.enabled ? a.intro.duration + ' s' : '—'}</td><td>${a.playToEnd ? 'to end' : a.duration + ' s'}</td><td>${st}</td><td>${chip(statusOf(a))}</td></tr>`; }).join(''); })()}</tbody></table></div></div>`;
  },
  snap() { const pl = S.playlists.find(p => p.id === ui.pl); ui.undo.push(JSON.stringify({ items: pl.items, anns: S.announcements.map(a => [a.id, a.duration, a.hidden]) })); ui.undo = ui.undo.slice(-50); ui.redo = []; },
  restore(j) { const d = JSON.parse(j); const pl = S.playlists.find(p => p.id === ui.pl); pl.items = d.items; d.anns.forEach(([id, du, h]) => { const a = byId(id); if (a) { a.duration = du; a.hidden = h; } }); },
  cur() { const pl = S.playlists.find(p => p.id === ui.pl); return JSON.stringify({ items: pl.items, anns: S.announcements.map(a => [a.id, a.duration, a.hidden]) }); },
  after() {
    const self = this; const pl = S.playlists.find(p => p.id === ui.pl); if (!pl || !$('#plSel')) return; const hr = !can('content.edit');
    if (!hr && can('content.delete')) { const dead = S.announcements.filter(a => a.deleted && S.playlists.some(p => p.items.includes(a.id))); if (dead.length) { dead.forEach(takeOffTimelines); ui.sel.clear(); commit('edit', `Took ${dead.length} deleted announcement${dead.length === 1 ? '' : 's'} off the timelines`); toast(`${dead.length} deleted announcement${dead.length === 1 ? ' was' : 's were'} taken off the timelines`); return render(); } }
    if ($('#tPublish')) $('#tPublish').onclick = () => publishTimeline(pl);
    $$('[data-plfirst]').forEach(b => b.onclick = () => { const i = pl.items.indexOf(b.dataset.plfirst); if (i > 0) self.moveTo(i, 0); });
    $$('[data-tlok]').forEach(b => b.onclick = () => { const a = byId(b.dataset.tlok); if (!a) return; a.status = 'approved'; a.publishedAt = new Date().toISOString(); commit('edit', `Approved “${a.title}”`); toast(SERVER ? 'Approved. Press Publish this order to send it to TVs.' : 'Approved'); });
    if ($('#plAud')) $('#plAud').onchange = e => { pl.audience = e.target.value; commit('edit', `Set the audience of “${pl.name}” to ${audLabel(pl.audience)}`); };
    if ($('#tNew')) $('#tNew').onclick = () => {
      modal(`<h2>New timeline</h2><p class="muted small">A timeline is the running order one group of TVs plays. Assign it to TV accounts under Users &amp; Roles.</p><label>Name<input type="text" id="ntn" maxlength="60" placeholder="e.g. Finance floor"></label><label>Audience<select id="nta">${AUD.map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></label>
        <label><input type="checkbox" id="ntc" checked style="display:inline;width:auto;margin-right:6px">Start with the opening and closing slides</label><p class="small" id="ntErr" style="color:var(--red)"></p>
        <div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn ghost" data-close>Cancel</button><button class="btn" id="ntGo">Create timeline</button></div>`);
      $('#ntGo').onclick = () => { const name = $('#ntn').value.trim(); if (!name) return $('#ntErr').textContent = 'Give the timeline a name.'; const id = GBM.uid('tl'); S.playlists.push({ id, name, audience: $('#nta').value, items: $('#ntc').checked ? ['open', 'close'].filter(byId) : [] }); ui.pl = id; closeModal(); commit('edit', `Created the “${name}” timeline`); render(); };
    };
    if ($('#tDel')) $('#tDel').onclick = () => { modal(`<h2>Delete “${esc(pl.name)}”?</h2><p>The announcements stay in the library. TVs and accounts that use this timeline move to another one.${SERVER ? ' TVs keep the last published copy until the next Publish all.' : ''}</p><div class="row" style="justify-content:flex-end"><button class="btn ghost" data-close>Cancel</button><button class="btn red" id="tdGo">Delete timeline</button></div>`); $('#tdGo').onclick = () => { S.playlists = S.playlists.filter(p => p.id !== pl.id); if (!SERVER) S.screens.forEach(sc => { if (sc.playlist === pl.id) sc.playlist = S.playlists[0].id; }); ui.pl = S.playlists[0].id; closeModal(); commit('edit', `Deleted the “${pl.name}” timeline`); render(); }; };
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
    // Arrow buttons: move a clip one place earlier/later, or straight to first/last.
    const moveTo = (from, to) => { to = Math.max(0, Math.min(pl.items.length - 1, to)); if (to === from) return; self.snap(); const [x] = pl.items.splice(from, 1); pl.items.splice(to, 0, x); ui.sel = new Set([to]); commit('order', `Moved “${(byId(x) || {}).title || x}” to position ${to + 1} in “${pl.name}”`); };
    self.moveTo = moveTo;
    $$('[data-mv]').forEach(b => { b.onclick = e => { e.stopPropagation(); const i = +b.dataset.mi, m = b.dataset.mv; moveTo(i, m === 'first' ? 0 : m === 'last' ? pl.items.length - 1 : i + (+m)); }; b.onmousedown = e => e.stopPropagation(); });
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
      if (t === 'remove' && hr && s.some(i => !HRC.includes((byId(pl.items[i]) || {}).category))) { ui.undo.pop(); return toast('You can only remove New Joiner and Birthday items'); }
      if (t === 'remove') { pl.items = pl.items.filter((_, i) => !ui.sel.has(i)); ui.sel.clear(); commit('order', `Removed ${s.length} from “${pl.name}”`); }
    });
    $('#tAdd').onclick = () => { const opts = S.announcements.filter(a => !a.deleted && !pl.items.includes(a.id) && (!hr || HRC.includes(a.category))); modal(`<h2>Add to “${esc(pl.name)}”</h2><table>${opts.map(a => `<tr><td>${esc(a.title)}<div class="small muted">${esc(C[a.category].name)}</div></td><td>${chip(statusOf(a))}</td><td style="text-align:right"><button class="btn sm" data-add="${a.id}">Add</button></td></tr>`).join('') || '<tr><td>Everything you can add is already in this timeline.</td></tr>'}</table><div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn ghost" data-close>Done</button></div>`); $$('[data-add]').forEach(b => b.onclick = () => { self.snap(); const ci = pl.items.indexOf('close'); ci >= 0 ? pl.items.splice(ci, 0, b.dataset.add) : pl.items.push(b.dataset.add); b.disabled = true; b.textContent = 'Added'; GBM.save(S, 'order'); }); };
    if ($('#tSaveAs')) $('#tSaveAs').onclick = () => { modal(`<h2>Copy as new timeline</h2><label class="f">Name<input type="text" id="npn" value="${esc(pl.name)} (copy)"></label><div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn ghost" data-close>Cancel</button><button class="btn" id="npGo">Save</button></div>`); $('#npGo').onclick = () => { const id = GBM.uid('pl'); const nm = $('#npn').value || 'New timeline'; S.playlists.push({ id, name: nm, audience: pl.audience, items: [...pl.items] }); ui.pl = id; closeModal(); commit('edit', `Created the “${nm}” timeline`); render(); }; };
    $('#tPreview').onclick = () => { modal(`<div class="row" style="justify-content:space-between"><h2 style="margin:0">${esc(pl.name)}</h2><button class="btn sm ghost" data-close>Close</button></div><div style="margin-top:12px">${tv(`player.html?screen=_preview&playlist=${pl.id}&embed`)}</div><p class="small muted">Plays the whole timeline from the start, as a TV would${SERVER ? ', including changes not yet published' : ''}.</p>`); };
  },
  key(e) {
    if (view !== 'timeline' || /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && ui.undo.length) { e.preventDefault(); $('#tUndo').click(); }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y' && ui.redo.length) { e.preventDefault(); $('#tRedo').click(); }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c') $('[data-t=copy]').click();
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v' && ui.clip.length) $('[data-t=paste]').click();
    if ((e.key === 'Delete' || e.key === 'Backspace') && ui.sel.size) $('[data-t=remove]').click();
    if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && ui.sel.size === 1 && this.moveTo) { e.preventDefault(); const i = [...ui.sel][0], pl = S.playlists.find(p => p.id === ui.pl); this.moveTo(i, e.altKey ? (e.key === 'ArrowLeft' ? 0 : pl.items.length - 1) : i + (e.key === 'ArrowLeft' ? -1 : 1)); }
  },
  tick() { if (!$('#modal').classList.contains('on') && !document.querySelector('.blk.dragging') && !document.querySelector('[data-rs]:active') && !(document.activeElement && document.activeElement.tagName === 'SELECT')) { const y = scrollY, x = $('.tl') && $('.tl').scrollLeft; $('#view').innerHTML = this.html(); this.after(); scrollTo(0, y); if ($('.tl')) $('.tl').scrollLeft = x; } }
};
document.addEventListener('keydown', e => V.timeline.key(e));
document.addEventListener('toggle', e => { const t = e.target; if (t && t.dataset && t.dataset.pcsec) (ui.pcOpen || (ui.pcOpen = {}))[t.dataset.pcsec] = t.open; }, true);
function publishCard(pl) {
  const tvs = S.screens.filter(s => s.playlist === pl.id);
  const ok = [], skip = [];
  pl.items.forEach(id => { const a = byId(id); if (!a) return; const why = GBM.whyNot(a, Date.now()); (why ? skip : ok).push([a, why]); });
  const canOk = can('content.approve');
  const fix = (a, why) => canOk && ['draft', 'awaiting approval'].includes(why) && !(a.category === 'government' && !a.verified) ? `<button class="pc-first ok" data-tlok="${a.id}" title="Approve so it plays">✓ Approve</button>` : '';
  const why2 = w => ({ draft: 'draft, not approved yet', 'awaiting approval': 'waiting for approval', hidden: 'hidden', scheduled: 'scheduled for later', expired: 'expired', 'unverified source': 'government source not verified yet', rejected: 'rejected' })[w] || w;
  const op = ui.pcOpen || (ui.pcOpen = {});
  const meta = a => `${esc((C[a.category] || {}).name || '')} · ${GBM.fmtDur(GBM.itemSeconds(a))}`;
  const stripe = a => `style="--cc:${(C[a.category] || {}).color || '#6DBD4F'}"`;
  const peek = ok.slice(0, 3).map(([a], i) => `${i + 1} ${esc(a.title || 'Untitled')}`).join(' · ') + (ok.length > 3 ? ` · +${ok.length - 3} more` : '');
  const order = `<details class="pc-sec" data-pcsec="order" ${op.order ? 'open' : ''}><summary><span class="pc-sum">${SERVER ? 'Play order on TVs and the Test player' : 'Play order on screens'}</span><span class="pc-cnt">${ok.length}</span><span class="pc-peek">${ok.length ? peek : 'nothing is ready to play'}</span></summary>
    ${ok.length ? `<div class="pc-grid">${ok.map(([a], i) => `<div class="pc-card" ${stripe(a)}><span class="pc-no">${i + 1}</span><div class="pc-body"><div class="pc-t" title="${esc(a.title || 'Untitled')}">${esc(a.title || 'Untitled')}</div><div class="pc-m">${meta(a)}</div></div>${i && (can('content.edit') || HRC.includes(a.category)) ? `<button class="pc-first" data-plfirst="${a.id}" title="Play this first">⇤ First</button>` : ''}</div>`).join('')}</div>` : ''}</details>
    ${skip.length ? `<details class="pc-sec skip" data-pcsec="skip" ${op.skip ? 'open' : ''}><summary><span class="pc-sum">Skipped, in the timeline but not playing</span><span class="pc-cnt warn">${skip.length}</span><span class="pc-peek">${[...new Set(skip.map(([, w]) => why2(w)))].map(esc).join(' · ')}</span></summary>
    <div class="pc-grid">${skip.map(([a, w]) => `<div class="pc-card off" ${stripe(a)}><span class="pc-no">–</span><div class="pc-body"><div class="pc-t" title="${esc(a.title || 'Untitled')}">${esc(a.title || 'Untitled')}</div><div class="pc-m"><span class="pc-why">${esc(why2(w))}</span></div></div>${fix(a, w)}</div>`).join('')}</div></details>` : ''}`;
  if (!SERVER) return `<div class="pubcard pc"><div class="pc-st ok">✓ In this preview, changes reach screens straight away.</div>${order}</div>`;
  const p = pubInfo(pl.id) || {}; const canPub = can('publish.timeline') || can('publish.all');
  const saving = R.timer || R.pushing;
  const st = saving ? ['busy', 'Saving your changes…'] : !p.at ? ['warn', 'This timeline has never been published. TVs show nothing from it yet.'] : p.dirty ? ['warn', `Your changes are saved, but TVs still play the version published ${fmtDT(p.at)}. Press Publish this order to send them.`] : ['ok', `✓ Live: TVs play exactly this order. Published ${fmtDT(p.at)} by ${esc(p.by)}.`];
  return `<div class="pubcard pc ${st[0]}"><div class="row" style="justify-content:space-between;align-items:center;gap:10px">
    <div class="pc-st ${st[0]}">${st[1]}</div>
    <div class="row" style="gap:8px">${canPub ? `<button class="btn ${p.dirty || !p.at ? '' : 'ghost'}" id="tPublish" ${saving ? 'disabled' : ''}>${p.dirty || !p.at ? 'Publish this order' : 'Publish again'}</button>` : '<span class="small muted">A Broadcast Admin or Super Admin publishes this timeline.</span>'}<button class="btn ghost" data-testplayer>▶ Test player</button></div></div>
    ${order}
    <p class="small muted" style="margin:6px 0 0">${tvs.length ? `Plays on ${tvs.length} TV${tvs.length === 1 ? '' : 's'}: ${tvs.map(s => esc(s.name)).join(', ')}` : 'No signed-in TV plays this timeline yet.'}</p></div>`;
}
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
const LocalScreens = {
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
  after() { this.update(); $('#addScr').onclick = pairFlow; $('#shareDash').onclick = () => shareLink('Dashboard for colleagues', baseURL() + 'index.html', 'Colleagues open this on their computer and sign in with their GBM LIVE account.'); }, tick() { this.update(); }
};
// On the server, TVs sign themselves in with a TV account; only signed-in TVs are listed, grouped by location.
const ServerScreens = {
  html() {
    return `<div class="card"><div class="row" style="justify-content:space-between;margin-bottom:6px"><h2 style="margin:0">Signed-in TVs</h2><div class="row" style="gap:6px"><button class="btn ghost" id="shareDash">Dashboard link</button><button class="btn" data-tvlink>TV sign-in link &amp; QR</button></div></div>
    <p class="small muted">A TV appears here once someone signs it in at <code>${esc(location.origin)}/player</code> with a TV account. It plays the published version of its timeline. On the TV, press M on the keyboard or remote to switch timeline or sign out.</p><div id="scrRows"></div></div>
    ${can('users.manage') ? `<div class="card" style="margin-top:14px"><div class="row" style="justify-content:space-between;margin-bottom:6px"><h2 style="margin:0">Who is signed in</h2><button class="btn sm ghost" id="ssRef">Refresh</button></div>
    <p class="small muted" style="margin-top:0">Every sign-in on the dashboard and TV players, plus every screen playing a broadcast link, with its device and the timeline it plays.</p>
    <div class="row" style="gap:12px;flex-wrap:wrap;align-items:flex-end;margin-bottom:10px">
      <label class="small muted">Person<select id="ssWho" style="width:auto;min-width:180px"><option value="">Everyone</option></select></label>
      <label class="small muted">Signed in to<select id="ssKind" style="width:auto"><option value="">Dashboard and TV player</option><option value="dash">Dashboard</option><option value="tv">TV player</option><option value="link">Broadcast link</option></select></label>
      <label class="small muted">Timeline<select id="ssTl" style="width:auto;min-width:150px"><option value="">All timelines</option>${S.playlists.map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}<option value="-">Not playing (dashboard)</option></select></label>
      <label class="small muted">Device<select id="ssDev" style="width:auto"><option value="">All devices</option><option value="tv">TVs</option><option value="computer">Computers</option><option value="phone">Phones</option><option value="tablet">Tablets</option><option value="other">Other</option></select></label>
      <label class="small muted">Location<select id="ssLoc" style="width:auto;min-width:150px"><option value="">All locations</option></select></label>
      <label class="small" style="display:flex;gap:6px;align-items:center"><input type="checkbox" id="ssOn"> Online now only</label>
      <span class="small muted" id="ssSum" style="flex:1;text-align:right"></span></div>
    <div id="ssRows"><div class="small muted">Loading…</div></div></div>` : ''}
    ${can('screens.manage') ? `<div class="card" style="margin-top:14px"><h2 style="margin:0 0 6px">Broadcast links <span class="small muted">· no sign-in</span></h2>
    <p class="small muted" style="margin-top:0">A broadcast link plays the published version of one timeline on any TV, computer or phone browser, without a GBM LIVE account. <b style="color:#F2C14E">Anyone who has the link can watch</b>, so share it only with the people and screens that should see that timeline. Each link expires, and you can turn it off here at any time.</p>
    <div class="form" style="grid-template-columns:repeat(auto-fit,minmax(160px,1fr));align-items:end">
      <label class="f">Timeline<select id="shTl"><option value="">Choose a timeline…</option>${S.playlists.map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}</select><span class="h">The link plays only this timeline</span></label>
      <label class="f">Link name<input type="text" id="shName" maxlength="60" placeholder="e.g. Hilton Media"></label>
      <label class="f" style="grid-column:span 2">Short address<div class="row" style="gap:4px;flex-wrap:nowrap"><span class="small muted" style="white-space:nowrap">${esc(location.host)}/</span><input type="text" id="shShort" maxlength="40" placeholder="hilton-media" autocomplete="off" spellcheck="false"></div><span class="h">Easy to type on a TV, but anyone who guesses it can watch while the link is valid. Leave empty for a harder-to-guess address.</span></label>
      <label class="f">Look<select id="shLook"><option value="network">network</option><option value="studio">studio</option><option value="minimal">minimal</option></select></label>
      <label class="f">Language<select id="shLang"><option value="en">English</option><option value="ar">Arabic</option><option value="bi">Bilingual</option></select></label>
      <label class="f">Plays from (Doha)<input type="datetime-local" id="shStart"><span class="h">Empty: straight away</span></label>
      <label class="f">Until (Doha)<input type="datetime-local" id="shEnd" value="${toLocalInput(new Date(Date.now() + 30 * 864e5).toISOString())}"><span class="h">Then the link stops working</span></label>
      <label class="f">Quick end<select id="shDays"><option value="">Custom</option><option value="1">1 day</option><option value="7">7 days</option><option value="30">30 days</option><option value="90">90 days</option><option value="365">1 year</option></select></label>
      <button class="btn" id="shMake">Create link</button></div>
    <div id="shRows" style="margin-top:12px"><div class="small muted">Loading links…</div></div></div>` : ''}`;
  },
  async loadShares() {
    const el = $('#shRows'); if (!el) return;
    const r = await R.api('GET', '/shares'); if (!$('#shRows')) return;
    if (!r.ok) { el.innerHTML = `<div class="small" style="color:var(--red)">${esc(r.data.error || 'Could not load the links.')}</div>`; return; }
    const list = r.data.shares.sort((a, b) => b.created.localeCompare(a.created)); ui.shares = list;
    if (!list.length) { el.innerHTML = '<div class="empty">No broadcast links yet.</div>'; return; }
    const tlName = id => (S.playlists.find(p => p.id === id) || { name: id }).name;
    const total = list.reduce((n, x) => n + (x.watching || 0), 0);
    el.innerHTML = `<p class="small" style="margin:0 0 8px">${total ? `<b>${total}</b> screen${total === 1 ? '' : 's'} playing broadcast links right now.` : 'No screen is playing a broadcast link right now.'}</p><div class="scroll"><table class="stack"><thead><tr><th>Link</th><th>Timeline</th><th>Playing now</th><th>Opened on</th><th>Plays (Doha)</th><th>Last opened</th><th></th></tr></thead><tbody>${list.map(x => `<tr>
      <td><b>${esc(x.name)}</b>${x.slug ? `<div class="small"><code>${esc(location.host)}/${esc(x.slug)}</code></div>` : ''}<div class="small muted">${esc(x.concept)} · ${esc(x.lang)} · made by ${esc(x.by)}</div></td><td>${esc(tlName(x.timeline))}</td>
      <td>${x.watching ? `<span class="chip ok"><span class="dot on"></span>${x.watching} device${x.watching === 1 ? '' : 's'}</span><div class="small">${devSplit(x.nowByType)}</div>` : '<span class="small muted">None</span>'}</td>
      <td class="small">${x.seenTotal ? `<b>${x.seenTotal}</b> device${x.seenTotal === 1 ? '' : 's'}<div>${devSplit(x.seenByType)}</div><button class="btn sm ghost" data-shdev="${esc(x.id)}" style="margin-top:4px">Devices</button>` : '<span class="muted">Not opened yet</span>'}</td>
      <td class="small">${x.expired ? '<span class="chip bad">Expired</span>' : `${x.upcoming ? `<span class="chip warn">Starts ${fmtDT(x.start)}</span><div class="muted">until ${fmtDT(x.expires)}</div>` : `${x.start ? `From ${fmtDT(x.start)}<br>` : ''}Until ${fmtDT(x.expires)}`}`}</td><td class="small">${x.lastSeen ? fmtDT(new Date(x.lastSeen).toISOString()) : 'Not opened yet'}</td>
      <td><div class="row" style="gap:4px;justify-content:flex-end">${x.expired ? '' : `<button class="btn sm" data-shcopy="${esc(x.id)}">Copy link</button><button class="btn sm ghost" data-shqr="${esc(x.id)}">QR</button><button class="btn sm ghost" data-shtv="${esc(x.id)}">Connect a TV</button>`}<button class="btn sm ghost" data-shoff="${esc(x.id)}" style="color:var(--red)">${x.expired ? 'Remove' : 'Turn off'}</button></div></td></tr>`).join('')}</tbody></table></div>`;
    const urlOf = x => x.slug ? `${location.origin}/${x.slug}` : `${location.origin}/player.html?share=${x.key}`;
    const byId2 = id => ui.shares.find(x => x.id === id);
    $$('[data-shcopy]').forEach(b => b.onclick = async () => { const u = urlOf(byId2(b.dataset.shcopy)); try { await navigator.clipboard.writeText(u); toast('Broadcast link copied'); } catch (e) { shareLink('Broadcast link', u, 'Open this address on the TV, computer or phone that should play the broadcast.', SHARE_NOTE); } });
    $$('[data-shqr]').forEach(b => b.onclick = () => { const x = byId2(b.dataset.shqr); shareLink(`Broadcast link · ${x.name}`, urlOf(x), 'Open this address on the TV, computer or phone that should play the broadcast, or scan the QR code with a phone.', SHARE_NOTE); });
    $$('[data-shdev]').forEach(b => b.onclick = () => { const x = byId2(b.dataset.shdev); modal(`<div class="row" style="justify-content:space-between"><h2 style="margin:0">Devices on “${esc(x.name)}”</h2><button class="btn sm ghost" data-close>Close</button></div>
      <p class="small muted">${x.seenTotal} device${x.seenTotal === 1 ? '' : 's'} opened this link: ${devSplit(x.seenByType)}. Each browser counts once. A device is “playing now” if it checked in during the last minute.</p>
      <div class="scroll" style="max-height:60vh"><table class="stack small"><thead><tr><th>Device</th><th>Status</th><th>First opened</th><th>Last seen (Doha)</th></tr></thead><tbody>${(x.devices || []).map(d => `<tr><td>${DEV_ICON[d.type] || '•'} ${esc(d.label)}</td><td>${d.online ? '<span class="chip ok"><span class="dot on"></span>Playing now</span>' : '<span class="muted">Not playing</span>'}</td><td>${fmtDT(new Date(d.first).toISOString())}</td><td>${fmtDT(new Date(d.last).toISOString())}</td></tr>`).join('')}</tbody></table></div>`); });
    $$('[data-shtv]').forEach(b => b.onclick = () => pairTvModal(byId2(b.dataset.shtv)));
    if (ui.pairCode && !$('#modal').classList.contains('on')) { const live = list.filter(x => !x.expired); const c = ui.pairCode; ui.pairCode = null; if (live.length) pairTvModal(live[0], c, live); else toast('Create a broadcast link first, then connect the TV.'); }
    $$('[data-shoff]').forEach(b => b.onclick = async () => { const x = byId2(b.dataset.shoff); const r2 = await R.api('DELETE', '/shares/' + x.id); toast(r2.ok ? `“${x.name}” turned off. Screens using it stop within a minute.` : (r2.data.error || 'Could not turn it off')); ServerScreens.loadShares(); });
  },
  update() {
    const el = $('#scrRows'); if (!el) return;
    if (el.contains(document.activeElement) && document.activeElement.tagName === 'SELECT') return;
    if (!S.screens.length) { el.innerHTML = '<div class="empty">No TVs are signed in right now.</div>'; return; }
    const groups = {}; S.screens.forEach(s => { const k = s.location || 'No location set'; (groups[k] = groups[k] || []).push(s); });
    el.innerHTML = Object.keys(groups).sort().map(loc => `<h3 class="tvloc">${esc(loc)} <span class="small muted">· ${groups[loc].length} TV${groups[loc].length === 1 ? '' : 's'}</span></h3><div class="scroll"><table class="stack"><thead><tr><th>TV</th><th>Status</th><th>Now playing</th><th>Timeline</th><th>Look</th><th>Language</th><th></th></tr></thead><tbody>${groups[loc].sort((a, b) => a.name.localeCompare(b.name)).map(s => {
      const tls = S.playlists.filter(p => !s.allowed || s.allowed.includes(p.id)); const pub = pubInfo(s.playlist);
      return `<tr><td><b>${esc(s.name)}</b><div class="small muted">Signed in as ${esc(s.userName || s.username || '')}${s.signedInAt ? ' · since ' + fmtDT(s.signedInAt) : ''}</div></td>
      <td>${s.online ? '<span class="chip ok"><span class="dot on"></span>Online</span>' : '<span class="chip bad">Offline</span>'}<div class="small muted">${!s.online && s.lastSeen ? 'last seen ' + fmtDT(new Date(s.lastSeen).toISOString()) : ''}</div></td>
      <td class="small">${s.online && s.now ? esc(s.now) : '—'}</td>
      <td><select data-tvt="${esc(s.id)}" aria-label="Timeline for ${esc(s.name)}">${tls.map(p => `<option value="${esc(p.id)}" ${p.id === s.playlist ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select>${pub && pub.dirty ? '<div class="small" style="color:#F2C14E">Has unpublished changes</div>' : ''}</td>
      <td><select data-tvc="${esc(s.id)}" aria-label="Look">${['network', 'studio', 'minimal'].map(c => `<option ${c === s.concept ? 'selected' : ''}>${c}</option>`).join('')}</select></td>
      <td><select data-tvl="${esc(s.id)}" aria-label="Language">${[['en', 'English'], ['ar', 'Arabic'], ['bi', 'Bilingual']].map(([k, l]) => `<option value="${k}" ${k === s.lang ? 'selected' : ''}>${l}</option>`).join('')}</select></td>
      <td><div class="row" style="gap:4px"><button class="btn sm" data-gotl="${esc(s.playlist)}">Go to timeline</button><button class="btn sm ghost" data-watch="${esc(s.id)}">Watch</button><button class="btn sm ghost" data-tvout="${esc(s.id)}" style="color:var(--red)">Sign out</button></div></td></tr>`; }).join('')}</tbody></table></div>`).join('');
    const upd = (id, body) => R.tvUpdate(id, body).then(r => toast(r.ok ? 'TV updated' : (r.data.error || 'Could not update the TV')));
    $$('[data-tvt]').forEach(x => x.onchange = () => upd(x.dataset.tvt, { timeline: x.value }));
    $$('[data-tvc]').forEach(x => x.onchange = () => upd(x.dataset.tvc, { concept: x.value }));
    $$('[data-tvl]').forEach(x => x.onchange = () => upd(x.dataset.tvl, { lang: x.value }));
    $$('[data-gotl]').forEach(b => b.onclick = () => { ui.pl = b.dataset.gotl; go('timeline'); });
    $$('[data-watch]').forEach(b => b.onclick = () => { const s = S.screens.find(z => z.id === b.dataset.watch); modal(`<div class="row" style="justify-content:space-between"><h2 style="margin:0">${esc(s.name)}</h2><button class="btn sm ghost" data-close>Close</button></div><div style="margin-top:12px">${tv('player.html?screen=' + encodeURIComponent(s.id) + '&embed&live')}</div><p class="small muted">What this TV plays: the published version of its timeline.</p>`); });
    $$('[data-tvout]').forEach(b => b.onclick = () => { const s = S.screens.find(z => z.id === b.dataset.tvout); modal(`<h2>Sign out ${esc(s.name)}?</h2><p>The TV stops broadcasting and shows its sign-in screen. Someone has to sign it in again with a TV account.</p><div class="row" style="justify-content:flex-end"><button class="btn ghost" data-close>Cancel</button><button class="btn red" id="soGo">Sign out TV</button></div>`); $('#soGo').onclick = async () => { const r = await R.api('POST', '/tvs/' + encodeURIComponent(s.id) + '/signout'); closeModal(); if (!r.ok) return toast(r.data.error || 'Could not sign out the TV'); await R.refreshTvs(); toast('TV signed out'); }; });
  },
  async loadSessions() {
    const el = $('#ssRows'); if (!el) return;
    const r = await R.api('GET', '/sessions'); if (!$('#ssRows')) return;
    if (!r.ok) { el.innerHTML = `<div class="small" style="color:var(--red)">${esc(r.data.error || 'Could not load sign-ins.')}</div>`; return; }
    ui.sessions = r.data.sessions; this.paintSessions();
  },
  paintSessions() {
    const el = $('#ssRows'); if (!el || !ui.sessions) return; const all = ui.sessions;
    const who = $('#ssWho'); const keep = who.dataset.want || who.value; who.dataset.want = '';
    const people = [...new Map(all.map(x => [x.userId, x])).values()].sort((a, b) => a.name.localeCompare(b.name));
    who.innerHTML = '<option value="">Everyone</option>' + people.map(p => `<option value="${esc(p.userId)}">${esc(p.name)} (${all.filter(x => x.userId === p.userId).length})</option>`).join(''); who.value = people.some(p => p.userId === keep) ? keep : '';
    const lsel = $('#ssLoc'); const lkeep = lsel.dataset.want || lsel.value; lsel.dataset.want = ''; const locs = [...new Set(all.map(x => x.tvLocation || ''))].sort();
    lsel.innerHTML = '<option value="">All locations</option>' + locs.map(l => `<option value="${esc(l || '-')}">${l ? esc(l) : 'No location set'}</option>`).join(''); lsel.value = locs.some(l => (l || '-') === lkeep) ? lkeep : '';
    const f = { who: who.value, kind: $('#ssKind').value, dev: $('#ssDev').value, on: $('#ssOn').checked, loc: lsel.value, tl: $('#ssTl').value };
    const rows = all.filter(x => (!f.tl || (f.tl === '-' ? !x.timeline : x.timeline === f.tl)) && (!f.loc || (x.tvLocation || '-') === f.loc) && (!f.who || x.userId === f.who) && (!f.kind || x.kind === f.kind) && (!f.dev || x.device.type === f.dev) && (!f.on || x.online));
    const nSign = all.filter(x => x.kind !== 'link').length; $('#ssSum').textContent = `${nSign} sign-in${nSign === 1 ? '' : 's'} · ${people.filter(p => !/^link:/.test(p.userId)).length} ${people.filter(p => !/^link:/.test(p.userId)).length === 1 ? 'person' : 'people'} · ${all.filter(x => x.kind === 'link').length} on broadcast links · ${all.filter(x => x.online).length} online now`;
    const tlNm = id => (S.playlists.find(p => p.id === id) || { name: id }).name;
    const roles = R.roles || {}; const ago = t => t ? fmtDT(new Date(t).toISOString()) : '—';
    if (!rows.length) { el.innerHTML = '<div class="empty">No sign-ins match these filters.</div>'; return; }
    el.innerHTML = `<div class="scroll"><table class="stack"><thead><tr><th>Person</th><th>Signed in to</th><th>Timeline</th><th>Device</th><th>Status</th><th>Signed in</th><th></th></tr></thead><tbody>${rows.map(x => `<tr>
      <td><b>${esc(x.name)}</b>${x.me ? ' <span class="chip">You, here</span>' : ''}<div class="small muted">${esc(x.username)}${x.role ? ' · ' + esc(roles[x.role] || x.role) : ''}</div></td>
      <td>${x.kind === 'tv' ? 'TV player' : x.kind === 'link' ? 'Broadcast link' : 'Dashboard'}</td>
      <td>${x.timeline ? `<span class="chip ok">▶ ${esc(tlNm(x.timeline))}</span>` : '<span class="small muted">Not playing</span>'}${x.kind === 'dash' ? `<div class="small muted">Can manage: ${x.allowed ? esc(x.allowed.map(tlNm).join(', ')) : 'all timelines'}</div>` : x.kind === 'tv' && x.allowed && x.allowed.length > 1 ? `<div class="small muted">Allowed: ${esc(x.allowed.map(tlNm).join(', '))}</div>` : ''}</td>
      <td>${x.tvName ? `<b>${esc(x.tvName)}</b>${x.tvLocation ? ` <span class="small muted">· ${esc(x.tvLocation)}</span>` : ''}<div class="small muted">${esc(x.device.label)}</div>` : `${esc(x.device.label)}<div class="small muted">No name given</div>`}</td>
      <td>${x.online ? '<span class="chip ok"><span class="dot on"></span>Online</span>' : `<span class="small muted">Last active ${ago(x.lastActive)}</span>`}</td>
      <td class="small">${x.created ? fmtDT(x.created) : '—'}</td>
      <td style="text-align:right">${x.kind === 'link' ? '<span class="small muted">Turn off under Broadcast links</span>' : ''}<div class="row" style="gap:4px;justify-content:flex-end;${x.kind === 'link' ? 'display:none' : ''}"><button class="btn sm ghost" data-ssname="${esc(x.sid)}">Name &amp; location</button>${x.me ? '' : `<button class="btn sm ghost" data-ssout="${esc(x.sid)}" style="color:var(--red)">Sign out</button>`}</div></td></tr>`).join('')}</tbody></table></div>`;
    $$('[data-ssname]').forEach(b => b.onclick = () => { const x = ui.sessions.find(z => z.sid === b.dataset.ssname);
      modal(`<h2>Name this device</h2><p class="small muted">${esc(x.name)} · ${x.kind === 'tv' ? 'TV player' : 'Dashboard'} · ${esc(x.device.label)}</p><div class="form" style="grid-template-columns:1fr 1fr"><label class="f">Device name<input type="text" id="snN" maxlength="60" value="${esc(x.tvName || '')}" placeholder="e.g. Reception TV"></label><label class="f">Location<input type="text" id="snL" maxlength="60" value="${esc(x.tvLocation || '')}" placeholder="e.g. Ground floor"></label></div><div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn ghost" data-close>Cancel</button><button class="btn" id="snGo">Save</button></div>`);
      $('#snN').focus(); $('#snGo').onclick = async () => { const r2 = await R.api('PATCH', '/sessions/' + x.sid, { name: $('#snN').value, location: $('#snL').value }); closeModal(); toast(r2.ok ? 'Device name saved' : (r2.data.error || 'Could not save')); ServerScreens.loadSessions(); if (x.kind === 'tv') R.refreshTvs(); }; });
    $$('[data-ssout]').forEach(b => b.onclick = async () => { const x = ui.sessions.find(z => z.sid === b.dataset.ssout); const r2 = await R.api('DELETE', '/sessions/' + x.sid); toast(r2.ok ? `${x.name} is signed out on ${x.device.label}.` : (r2.data.error || 'Could not sign out')); ServerScreens.loadSessions(); });
  },
  after() {
    this.update(); this.loadShares(); this.loadSessions(); ui.ssAt = Date.now();
    const sf = ui.ssF || {}; if ($('#ssKind')) { $('#ssKind').value = sf.kind || ''; $('#ssDev').value = sf.dev || ''; $('#ssOn').checked = !!sf.on; $('#ssWho').dataset.want = sf.who || ''; $('#ssLoc').dataset.want = sf.loc || ''; $('#ssTl').value = sf.tl || ''; }
    ['#ssWho', '#ssKind', '#ssDev', '#ssOn', '#ssLoc', '#ssTl'].forEach(id => { const e = $(id); if (e) e.onchange = () => { ui.ssF = { who: $('#ssWho').value, kind: $('#ssKind').value, dev: $('#ssDev').value, on: $('#ssOn').checked, loc: $('#ssLoc').value, tl: $('#ssTl').value }; this.paintSessions(); }; });
    const rf = $('#ssRef'); if (rf) rf.onclick = () => { this.loadSessions(); this.loadShares(); };
    if ($('#shDays')) $('#shDays').onchange = e => { const d = +e.target.value; if (!d) return; const s = fromLocalInput($('#shStart').value); $('#shEnd').value = toLocalInput(new Date(Math.max(Date.now(), s ? Date.parse(s) : 0) + d * 864e5).toISOString()); };
    if ($('#shEnd')) $('#shEnd').oninput = () => { $('#shDays').value = ''; };
    if ($('#shName')) $('#shName').oninput = () => { const s = $('#shShort'); if (!s.dataset.typed) s.value = $('#shName').value.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40); };
    if ($('#shShort')) $('#shShort').oninput = e => { e.target.dataset.typed = e.target.value ? '1' : ''; };
    const mk = $('#shMake'); if (mk) mk.onclick = async () => {
      const start = fromLocalInput($('#shStart').value), end = fromLocalInput($('#shEnd').value); const tl = S.playlists.find(p => p.id === $('#shTl').value);
      if (!tl) { $('#shTl').focus(); return toast('Choose which timeline this link plays'); }
      if (!end) return toast('Choose until when the link plays');
      if (start && Date.parse(end) <= Date.parse(start)) return toast('The end must be after the start');
      const short = $('#shShort').value.trim().toLowerCase();
      if (short && !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(short)) return toast('Short address: letters, numbers and single dashes only, like hilton-media');
      const nm = $('#shName').value.trim() || tl.name, look = $('#shLook').value, lng = $('#shLang').value;
      const ok = await new Promise(res => { modal(`<h2>Create this broadcast link?</h2><table class="small"><tr><td class="muted">Timeline</td><td><b>${esc(tl.name)}</b> (${tl.items.length} items)</td></tr><tr><td class="muted">Link name</td><td>${esc(nm)}</td></tr><tr><td class="muted">Address</td><td>${short ? `<b>${esc(location.host)}/${esc(short)}</b>` : 'Short address with 4 random characters'}</td></tr><tr><td class="muted">Plays</td><td>${start ? 'From ' + fmtDT(start) : 'From now'} until ${fmtDT(end)} (Doha)</td></tr><tr><td class="muted">Look · language</td><td>${esc(look)} · ${esc({ en: 'English', ar: 'Arabic', bi: 'Bilingual' }[lng])}</td></tr></table>
        <p class="small muted">Anyone with the link or QR code can watch the published version of this timeline during that time, without signing in.</p><div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn ghost" id="shNo">Cancel</button><button class="btn" id="shYes">Create link</button></div>`);
        $('#shNo').onclick = () => { closeModal(); res(false); }; $('#shYes').onclick = () => { closeModal(); res(true); }; });
      if (!ok) return;
      mk.disabled = true; const r = await R.api('POST', '/shares', { timeline: $('#shTl').value, name: $('#shName').value, concept: $('#shLook').value, lang: $('#shLang').value, start, end, short: short || undefined }); mk.disabled = false;
      if (!r.ok) return toast(r.data.error || 'Could not create the link');
      $('#shName').value = ''; $('#shStart').value = ''; $('#shShort').value = ''; delete $('#shShort').dataset.typed; await this.loadShares();
      shareLink(`Broadcast link · ${r.data.share.name}`, r.data.share.slug ? `${location.origin}/${r.data.share.slug}` : `${location.origin}/player.html?share=${r.data.share.key}`, 'Open this address on the TV, computer or phone that should play the broadcast, or scan the QR code with a phone.', SHARE_NOTE);
    };
    $('#shareDash').onclick = () => shareLink('Dashboard for colleagues', location.origin + '/', 'Colleagues open this on their computer and sign in with the username and password a Super Admin gave them.'); }, tick() { this.update(); if (Date.now() - (ui.ssAt || 0) > 30000) { ui.ssAt = Date.now(); if (!document.activeElement || !document.activeElement.closest('#ssRows, .card select')) { this.loadSessions(); this.loadShares(); } } }
};
V.screens = SERVER ? ServerScreens : LocalScreens;
const baseURL = () => location.href.split(/[?#]/)[0].replace(/[^/]*$/, '');
function qrSVG(url) { try { const q = qrcode(0, 'M'); q.addData(url); q.make(); return q.createSvgTag({ cellSize: 5, margin: 2, scalable: true }); } catch (e) { return ''; } }
const DEV_ICON = { tv: '📺', phone: '📱', tablet: '📱', computer: '💻', other: '•' };
const devSplit = o => { const n = o || {}; const L = [['tv', 'TV', 'TVs'], ['phone', 'phone', 'phones'], ['tablet', 'tablet', 'tablets'], ['computer', 'computer', 'computers'], ['other', 'other', 'other']].filter(([k]) => n[k]).map(([k, a, b]) => `${DEV_ICON[k]} ${n[k]} ${n[k] === 1 ? a : b}`); return L.join(' · ') || 'none'; };
// Connect a TV that shows a code on /tv to a broadcast link
function pairTvModal(x, code, list) {
  modal(`<h2>Connect a TV</h2><p class="small">On the TV's browser, open <b><code>${esc(location.host)}/tv</code></b>. It shows a 6-digit code. Type that code here.</p>
    <div class="form">${list && list.length > 1 ? `<label class="f">Broadcast link<select id="ptLink">${list.map(l => `<option value="${esc(l.id)}" ${l.id === x.id ? 'selected' : ''}>${esc(l.name)}</option>`).join('')}</select></label>` : `<div class="f"><span>Broadcast link</span><b style="display:block;margin-top:6px">${esc(x.name)}</b></div>`}
    <label class="f">Code on the TV<input type="text" id="ptCode" inputmode="numeric" maxlength="7" autocomplete="off" value="${esc(code || '')}" placeholder="123 456" style="font-size:28px;letter-spacing:.15em"></label></div>
    <p class="small muted">The TV starts playing this link within a few seconds. Press OK on the remote for full screen.</p><div id="ptMsg" class="small" style="color:var(--red)"></div>
    <div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn ghost" data-close>Cancel</button><button class="btn" id="ptGo">Connect</button></div>`);
  setTimeout(() => $('#ptCode') && $('#ptCode').focus(), 50);
  $('#ptGo').onclick = async () => {
    const id = $('#ptLink') ? $('#ptLink').value : x.id; const c = $('#ptCode').value.replace(/\D/g, '');
    if (c.length !== 6) return $('#ptMsg').textContent = 'Type the 6 digits shown on the TV.';
    $('#ptGo').disabled = true; const r = await R.api('POST', `/shares/${id}/pair`, { code: c }); if ($('#ptGo')) $('#ptGo').disabled = false;
    if (!r.ok) return $('#ptMsg').textContent = r.data.error || 'Could not connect the TV.';
    closeModal(); toast('TV connected. It starts playing in a few seconds.');
  };
}
function shareScreen(sc) {
  shareLink(`${sc.name} TV`, `${baseURL()}player.html?screen=${encodeURIComponent(sc.id)}`, `Type this address into the kiosk browser's Start URL on the ${esc(sc.name)} TV (see the TV setup guide). Scan the QR code with a phone to check what this screen plays.`);
}
const SHARE_NOTE = 'Anyone with this link can watch this timeline without signing in, during the time you set, until you turn it off under Screen Management. Opened early, it shows when it starts.';
function shareLink(title, url, help, note) {
  const local = /^(localhost|127\.|\[::1\])/.test(location.hostname), sandbox = /claude\.ai|claudeusercontent|anthropic/.test(location.hostname);
  const warn = sandbox ? 'This address is your private Claude preview, so other people and TVs cannot open it. Host GBM LIVE first, then share from there.'
    : local ? 'This is a localhost address, which only works on this computer. On other devices, replace "localhost" with this PC\'s network address (run ipconfig to find it).' : '';
  const qr = qrSVG(url);
  modal(`<div class="row" style="justify-content:space-between"><h2 style="margin:0">${esc(title)}</h2><button class="btn sm ghost" data-close>Close</button></div>
    ${warn ? `<p class="lg-note" style="margin-top:12px">${esc(warn)}</p>` : ''}
    <div class="grid" style="grid-template-columns:200px minmax(0,1fr);gap:18px;align-items:center;margin-top:12px">
      <div style="background:#fff;border-radius:10px;padding:8px;width:200px">${qr || '<div class="small" style="color:#333;padding:20px">QR code needs internet access</div>'}</div>
      <div><label class="small muted">Address</label><div class="row"><input type="text" id="shUrl" readonly value="${esc(url)}"><button class="btn" id="shCopy">Copy</button></div>
      <p class="small">${help}</p><p class="small muted">${note ? esc(note) : SERVER ? 'The link alone shows nothing private: a TV must sign in with a GBM LIVE account before it plays anything.' : 'In this preview anyone with a player link can watch that screen. On the hosted site, TVs must sign in first.'}</p></div></div>`);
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
const simList = () => SERVER ? S.playlists.map(p => ({ id: p.id, name: p.name, playlist: p.id })) : S.screens;
V.sim = {
  html() {
    const at = ui.simAt || new Date(Date.now() + 864e5).toISOString();
    return `<div class="card"><div class="form"><label class="f">Date and time (Doha)<input type="datetime-local" id="simAt" value="${toLocalInput(at)}"></label><label class="f">${SERVER ? 'Timeline' : 'Screen'}<select id="simScr">${simList().map(s => `<option value="${s.id}" ${s.id === ui.simScreen ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label></div><div id="simOut" style="margin-top:16px"></div></div>`;
  },
  after() {
    const run = () => {
      ui.simAt = fromLocalInput($('#simAt').value); ui.simScreen = $('#simScr').value; const t = Date.parse(ui.simAt); const sc = simList().find(s => s.id === ui.simScreen) || simList()[0]; const pl = S.playlists.find(p => p.id === sc.playlist);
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
// What each GBM animation says by default: [headline, second line].
const TEASER_WORDS = { network: ['LIVE', 'the announcement’s category'], breaking: ['BREAKING NEWS', 'the announcement’s headline'], joiner: ['WELCOME TO THE GBM FAMILY', 'the new joiner’s department'], tech: ['TECHNOLOGY SPOTLIGHT', 'the announcement’s category'], national: ['Qatar National Day', '18 · 12'], seasonal: ['رمضان كريم', 'the announcement’s headline'], executive: ['MESSAGE FROM MANAGEMENT', 'nothing extra'], minimal: ['the announcement’s category', 'nothing extra'], birthday: ['HAPPY BIRTHDAY', 'nothing extra'] };
V.motion = {
  html() {
    const m = (S.settings.motion || {})[ui.motion] || {};
    const mode = ui.moMode && ui.moMode[0] === ui.motion ? ui.moMode[1] : (m.mode === 'video' && m.video ? 'video' : 'default'); const vid = mode === 'video';
    const c = Object.assign({ font: 'inter', weight: 'bold', titleSize: 96, textSize: 40, color: '#ffffff', pos: 'bottom', align: 'center', band: 'shadow', whole: true, sound: false }, m.vcfg || {});
    const lg = Object.assign({ on: true, pos: 'br', size: 'm' }, c.logo || {});
    const title = m.title || c.title || '', text = m.text || c.text || '';
    const opt = (list, val) => list.map(([k, l]) => `<option value="${k}" ${String(val) === k ? 'selected' : ''}>${l}</option>`).join('');
    const dur = m.duration || GBM.teaserSec(S.settings, ui.motion); const isCx = !!m.custom; const base = GBM.teaserBase(S.settings, ui.motion); const words = TEASER_WORDS[base] || TEASER_WORDS.network;
    return `<div class="grid split"><div class="card"><div class="row" style="justify-content:space-between;align-items:center"><h2 style="margin:0">${esc(GBM.teaserName(S.settings, ui.motion))}</h2>${isCx ? '<button class="btn sm ghost" id="moDel" style="color:var(--red)">Delete this teaser</button>' : ''}</div>
      ${isCx ? `<div class="form" style="margin:10px 0"><label class="f">Teaser name<input type="text" id="moName" maxlength="40" value="${esc(m.name || '')}" placeholder="e.g. Town Hall"></label></div>` : ''}<div id="moTv">${tv(`player.html?intro=${ui.motion}&embed&t=${Date.now()}`)}</div><p class="small muted">Preview of the saved teaser. Press Save to see your changes here.</p>

      <div class="mo-step"><span class="mo-n">1</span><b>Choose the look</b></div>
      <div class="mo-looks">
        <label class="mo-look ${vid ? '' : 'on'}"><input type="radio" name="moMode" value="default" ${vid ? '' : 'checked'}><b>GBM animation</b><span>The built-in branded motion graphic (default).</span></label>
        <label class="mo-look ${vid ? 'on' : ''}"><input type="radio" name="moMode" value="video" ${vid ? 'checked' : ''}><b>Our own video</b><span>${m.video ? `Using <b>${esc(m.video.name)}</b>` : 'Upload an MP4 or MOV.'}</span></label>
      </div>
      ${isCx && !vid ? `<div class="form" style="margin-top:10px"><label class="f">Animation style<select id="moBase">${Object.entries(GBM.INTRO_TEMPLATES).filter(([k]) => k !== 'none').map(([k, l]) => `<option value="${k}" ${base === k ? 'selected' : ''}>${esc(l.replace(/^\d+ · /, ''))}</option>`).join('')}</select><span class="h">Your teaser uses this GBM animation design with your own words, background and length.</span></label></div>` : ''}
      ${vid ? `<div class="mo-up"><button class="btn ${m.video ? 'ghost' : ''}" id="moVidBtn">${m.video ? 'Replace video' : 'Upload video'}</button><input type="file" id="moVid" accept="video/mp4,video/quicktime,video/webm,.mov" hidden><span class="small muted" id="moVidMsg">${m.video ? `${esc(m.video.name)}${m.video.size ? ' · ' + Math.round(m.video.size / 1048576) + ' MB' : ''}` : 'MP4 (H.264) plays on every TV. Up to 300 MB.'}</span></div>` : ''}

      <div class="mo-step"><span class="mo-n">2</span><b>Words on screen</b> <span class="small muted">optional · English or Arabic</span></div>
      <div class="form">
        <label class="f">${vid ? 'Title' : 'Headline'}<input type="text" id="moTitle" maxlength="80" dir="auto" value="${esc(title)}" placeholder="${vid ? 'No title' : esc(words[0])}">${vid ? '' : `<span class="h">Replaces “${esc(words[0])}”. Leave empty to keep it.</span>`}</label>
        <label class="f">${vid ? 'Description' : 'Second line'}<input type="text" id="moText" maxlength="140" dir="auto" value="${esc(text)}" placeholder="${vid ? 'Optional second line' : esc(words[1])}">${vid ? '' : `<span class="h">Leave empty for: ${esc(words[1])}.</span>`}</label>
      </div>
      ${vid ? `<details class="mo-more" ${m.vcfg ? '' : ''}><summary>Text style: font, size, colour, position</summary><div class="form" style="margin-top:8px">
          <label class="f">Font<select id="mvFont">${opt([['inter', 'Modern sans'], ['arabic', 'Arabic (IBM Plex Sans Arabic)'], ['serif', 'Classic serif'], ['impact', 'Bold headline']], c.font)}</select></label>
          <label class="f">Colour<input type="color" id="mvColor" value="${esc(c.color)}" style="height:42px;padding:4px"></label>
          <label class="f">Title size <span class="small muted" id="mvTsL">${c.titleSize}px</span><input type="range" id="mvTs" min="40" max="180" step="2" value="${c.titleSize}"></label>
          <label class="f">Description size <span class="small muted" id="mvDsL">${c.textSize}px</span><input type="range" id="mvDs" min="20" max="96" step="2" value="${c.textSize}"></label>
          <label class="f">Position<select id="mvPos">${opt([['top', 'Top'], ['center', 'Middle'], ['bottom', 'Bottom']], c.pos)}</select></label>
          <label class="f">Alignment<select id="mvAlign">${opt([['left', 'Left'], ['center', 'Centre'], ['right', 'Right']], c.align)}</select></label>
          <label class="f">Behind the text<select id="mvBand">${opt([['shadow', 'Soft shadow'], ['band', 'Dark band'], ['none', 'Nothing']], c.band)}</select></label>
          <label class="f">Title weight<select id="mvWeight">${opt([['bold', 'Bold'], ['regular', 'Regular']], c.weight)}</select></label>
        </div></details>` : ''}

      ${vid ? `<div class="mo-step"><span class="mo-n">3</span><b>GBM logo</b></div>
      <div class="form">
        <label class="f">Position<select id="mvLogoPos">${opt([['off', 'No logo'], ['tl', 'Top left'], ['tc', 'Top centre'], ['tr', 'Top right'], ['c', 'Centre'], ['bl', 'Bottom left'], ['bc', 'Bottom centre'], ['br', 'Bottom right']], lg.on ? lg.pos : 'off')}</select></label>
        <label class="f">Size<select id="mvLogoSize">${opt([['s', 'Small'], ['m', 'Medium'], ['l', 'Large']], lg.size)}</select></label>
      </div>` : ''}

      <div class="mo-step"><span class="mo-n">${vid ? 4 : 3}</span><b>Timing${vid ? ' and sound' : ''}</b></div>
      <div class="form">
        ${vid ? `<label class="f">Length<select id="mvWhole">${opt([['1', 'Whole video (up to 2 minutes)'], ['0', 'Cut at a set length']], c.whole ? '1' : '0')}</select></label>` : ''}
        <label class="f" id="moDurF" style="${vid && c.whole ? 'display:none' : ''}">Seconds<input type="number" id="moDur" min="2" max="${vid ? 60 : 12}" step=".5" value="${dur}"></label>
        ${vid ? `<label class="f">Video sound<select id="mvSound">${opt([['0', 'Muted'], ['1', 'On (background music goes quiet)']], c.sound ? '1' : '0')}</select></label>` : ''}
      </div>
      ${vid ? '' : `<details class="mo-more"><summary>Picture or video behind the animation</summary><div style="margin-top:8px"><input type="file" id="moBg" accept="image/png,image/jpeg,image/webp,video/mp4,video/webm"><div class="small muted" style="margin-top:4px">${m.bg ? `Using ${esc(m.bg.name)}. <a href="#" id="moBgRm">Remove</a>` : 'Optional. The animation plays softly over it.'}</div></div></details>`}

      <div class="row" style="justify-content:space-between;margin-top:16px;align-items:center"><button class="btn ghost" id="moReset" title="Back to the built-in animation with its own wording. An uploaded video stays saved.">Restore GBM default</button><button class="btn" id="moSave">Save teaser</button></div>
      <p class="small muted">If an announcement has its own teaser wording or background, it uses the GBM animation.</p></div>
      <div class="card"><div class="row" style="justify-content:space-between;align-items:center"><h2 style="margin:0">Teaser templates</h2>${can('content.edit') ? '<button class="btn sm" id="moNew">+ New teaser</button>' : ''}</div><div class="grid" style="gap:8px;margin-top:12px">${GBM.teaserList(S.settings).filter(([k]) => k !== 'none').map(([k, l]) => { const c = (S.settings.motion || {})[k]; return `<button class="btn ${k === ui.motion ? '' : 'ghost'}" data-mo="${k}" style="justify-content:space-between">${esc(l)}<span class="small">${c && c.custom ? 'custom · ' : ''}${c && c.mode === 'video' && c.video ? 'our video · ' : c && !c.custom && (c.title || c.text || c.bg || c.duration) ? 'customised · ' : ''}${GBM.teaserSec(S.settings, k)}s</span></button>`; }).join('')}</div>
      <p class="small muted">Each announcement can show or hide its teaser in the editor. Categories set which template is used by default.</p></div></div>`;
  },
  after() {
    $$('[data-mo]').forEach(b => b.onclick = () => { ui.motion = b.dataset.mo; ui.moMode = null; render(); });
    if (!can('content.edit')) { $$('#view .card:first-child input,#view .card:first-child select,#view .card:first-child button').forEach(x => x.disabled = true); return; }
    const name = GBM.teaserName(S.settings, ui.motion);
    if ($('#moNew')) $('#moNew').onclick = () => { S.settings.motion = S.settings.motion || {}; const n = GBM.teaserList(S.settings).filter(([k]) => /^cx_/.test(k)).length + 1; const k = 'cx_' + GBM.uid('t').replace(/[^a-z0-9]/gi, '').slice(-8).toLowerCase(); S.settings.motion[k] = { custom: true, name: 'Custom teaser ' + n, base: 'network', mode: 'default', duration: 5, created: new Date().toISOString() }; ui.motion = k; ui.moMode = null; commit('edit', `Created the “Custom teaser ${n}” teaser`); toast('New teaser created. Give it a name, then choose a look.'); render(); setTimeout(() => { const e = $('#moName'); if (e) { e.focus(); e.select(); } }, 50); };
    if ($('#moDel')) $('#moDel').onclick = () => {
      const k = ui.motion; const using = S.announcements.filter(a => !a.deleted && a.intro && a.intro.template === k); const b = GBM.teaserBase(S.settings, k);
      modal(`<h2>Delete “${esc((S.settings.motion[k] || {}).name || 'this teaser')}”?</h2><p>${using.length ? `${using.length} announcement${using.length === 1 ? ' uses' : 's use'} it. They will play the ${esc(GBM.INTRO_TEMPLATES[b].replace(/^\d+ · /, ''))} animation instead.` : 'No announcement uses it.'} An uploaded video stays in the media library.</p><div class="row" style="justify-content:flex-end"><button class="btn ghost" data-close>Cancel</button><button class="btn red" id="moDelGo">Delete teaser</button></div>`);
      $('#moDelGo').onclick = () => { const nm = (S.settings.motion[k] || {}).name || 'Custom teaser'; using.forEach(a => { a.intro.template = b; }); delete S.settings.motion[k]; ui.motion = 'network'; ui.moMode = null; closeModal(); commit('edit', `Deleted the “${nm}” teaser`); toast('Teaser deleted'); render(); };
    };
    const cur = () => { S.settings.motion = S.settings.motion || {}; return S.settings.motion[ui.motion] = S.settings.motion[ui.motion] || {}; };
    // switching the look keeps what was typed and only changes which options show
    $$('[name=moMode]').forEach(r => r.onchange = () => { const keep = { t: $('#moTitle').value, d: $('#moText').value, n: $('#moName') && $('#moName').value }; ui.moMode = [ui.motion, r.value]; render(); $('#moTitle').value = keep.t; $('#moText').value = keep.d; if (keep.n != null && $('#moName')) $('#moName').value = keep.n; if (r.value === 'video' && !cur().video) $('#moVid').click(); });
    if ($('#mvTs')) { $('#mvTs').oninput = e => { $('#mvTsL').textContent = e.target.value + 'px'; }; $('#mvDs').oninput = e => { $('#mvDsL').textContent = e.target.value + 'px'; }; }
    if ($('#mvWhole')) $('#mvWhole').onchange = e => { $('#moDurF').style.display = e.target.value === '1' ? 'none' : ''; };
    if ($('#moVidBtn')) $('#moVidBtn').onclick = () => $('#moVid').click();
    if ($('#moVid')) $('#moVid').onchange = async () => {
      const f = $('#moVid').files[0]; if (!f) return; const mov = /\.mov$/i.test(f.name);
      if (!/^video\/(mp4|quicktime|webm)$/.test(f.type) && !mov) return toast('Use an MP4, MOV or WebM video');
      if (f.size > 300 * 1048576) return toast('Videos can be up to 300 MB. Please compress it first.');
      const blob = f.type ? f : new File([f], f.name, { type: 'video/quicktime' }); const mb = Math.round(f.size / 1048576);
      $('#moVidMsg').textContent = `Uploading ${f.name} (${mb} MB)…`; $('#moSave').disabled = true; $('#moVidBtn').disabled = true;
      try { const id = await GBM.mediaPut(blob, p => { $('#moVidMsg').textContent = `Uploading ${f.name} (${mb} MB)… ${Math.round(p * 100)}%`; }); const c = cur(); this.read(c); c.video = { id, name: f.name, size: f.size, kind: 'video', type: blob.type }; c.mode = 'video'; ui.moMode = null; commit('edit', `Uploaded a video for the ${name} teaser`); toast('Video uploaded and saved. It now plays as this teaser.'); render(); }
      catch (e) { $('#moVidMsg').innerHTML = `<span style="color:var(--red)">${esc(e.message)}</span>`; $('#moSave').disabled = false; $('#moVidBtn').disabled = false; }
    };
    if ($('#moBg')) $('#moBg').onchange = async () => { const f = $('#moBg').files[0]; if (!f) return; if (!/^(image\/(png|jpeg|webp)|video\/(mp4|webm))$/.test(f.type)) return toast('Use a PNG, JPG, WebP, MP4 or WebM file'); if (f.size > 300 * 1048576) return toast('Keep backgrounds under 300 MB'); const id = await GBM.mediaPut(f); const c = cur(); this.read(c); c.bg = { id, name: f.name, kind: f.type.startsWith('video') ? 'video' : 'image' }; commit('edit', `Uploaded a background for the ${name} teaser`); render(); };
    if ($('#moBgRm')) $('#moBgRm').onclick = e => { e.preventDefault(); delete cur().bg; commit('edit', `Removed the ${name} teaser background`); render(); };
    $('#moSave').onclick = () => {
      const c = cur(); const mode = ($$('[name=moMode]').find(r => r.checked) || {}).value || 'default';
      if (mode === 'video' && !c.video) return toast('Upload a video first, or choose the GBM animation.');
      const was = c.mode; c.mode = mode; this.read(c); ui.moMode = null;
      commit('edit', mode === 'video' ? `Set the ${name} teaser to play our video` : `${was === 'video' ? 'Switched back to the GBM animation for' : 'Updated'} the ${name} teaser`);
      toast(mode === 'video' ? 'Saved. This teaser plays your video. Publish to send it to TVs.' : was === 'video' ? 'Saved. The GBM animation is back; your video stays saved.' : 'Teaser saved'); render();
    };
    $('#moReset').onclick = () => { const c = cur(); if (c.custom) { c.mode = 'default'; c.title = ''; c.text = ''; delete c.bg; ui.moMode = null; commit('edit', `Reset the ${name} teaser to its animation`); toast('Back to its GBM animation. An uploaded video stays saved.'); return render(); } const keep = c.video ? { video: c.video, vcfg: c.vcfg } : null; S.settings.motion[ui.motion] = keep ? Object.assign({ mode: 'default' }, keep) : {}; if (!keep) delete S.settings.motion[ui.motion]; ui.moMode = null; commit('edit', `Restored the GBM default for the ${name} teaser`); toast(keep ? 'GBM default restored. Your video stays saved under “Our own video”.' : 'GBM default restored'); render(); };
  },
  read(c) {
    c.title = $('#moTitle').value.trim(); c.text = $('#moText').value.trim();
    if (c.custom) { if ($('#moName')) c.name = $('#moName').value.trim() || c.name || 'Custom teaser'; if ($('#moBase')) c.base = $('#moBase').value; }
    const vid = !!$('#mvLogoPos'); const whole = vid && $('#mvWhole').value === '1';
    if ($('#moDur')) c.duration = Math.min(vid ? 60 : 12, Math.max(2, +$('#moDur').value || GBM.teaserSec(S.settings, ui.motion)));
    if (!vid) return;
    const lp = $('#mvLogoPos').value;
    c.vcfg = Object.assign({}, c.vcfg || {}, { title: c.title, text: c.text, logo: { on: lp !== 'off', pos: lp === 'off' ? ((c.vcfg && c.vcfg.logo && c.vcfg.logo.pos) || 'br') : lp, size: $('#mvLogoSize').value }, whole, sound: $('#mvSound').value === '1' },
      $('#mvFont') ? { font: $('#mvFont').value, weight: $('#mvWeight').value, titleSize: +$('#mvTs').value, textSize: +$('#mvDs').value, color: $('#mvColor').value, band: $('#mvBand').value, pos: $('#mvPos').value, align: $('#mvAlign').value } : {});
  }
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

function musicCfg() { const m = Object.assign({ mode: 'off', volume: 50, under: 'duck', tracks: [] }, S.settings.music || {}); m.tracks = (m.tracks || []).slice(); return m; }
/* ----- media library ----- */
V.media = {
  html() {
    return `<div class="card"><div class="row" style="justify-content:space-between"><h2 style="margin:0">Media library</h2><button class="btn" id="mNew">Upload in a new announcement</button></div>
      ${S.media.length ? `<div class="grid gal" style="margin-top:14px">${S.media.map(m => `<div><div id="mt-${m.id}" class="thumb" style="width:100%"></div><b class="small">${esc(m.name)}</b><div class="small muted">${m.kind} · ${m.w}×${m.h}${m.dur ? ' · ' + GBM.fmtDur(m.dur) : ''} · used by ${S.announcements.filter(a => a.media && a.media.id === m.id).length}</div></div>`).join('')}</div>` : '<div class="empty">No uploads yet. Upload a PNG or MP4 from Create Announcement, step 3.</div>'}
      <p class="small muted">Prototype storage is this browser (IndexedDB). Production stores media in Azure Blob Storage behind expiring signed URLs, with server-side transcoding (FFmpeg), checksums and malware scanning.</p></div>`;
  },
  after() { $('#mNew').onclick = () => { go('create'); ui.step = 1; render(); }; S.media.forEach(async m => { const u = await GBM.mediaURL(m); const e = $('#mt-' + m.id); if (u && e) e.outerHTML = m.kind === 'video' ? `<video class="thumb" style="width:100%" src="${u}" muted controls></video>` : `<img class="thumb" style="width:100%;object-fit:contain" src="${u}" alt="">`; }); }
};

/* ----- categories ----- */
V.categories = {
  html() { return `<div class="card scroll"><table class="stack"><thead><tr><th></th><th>Category</th><th>Arabic</th><th>Default intro</th><th>Items</th></tr></thead><tbody>${Object.entries(C).filter(([k]) => k !== 'channel').map(([k, c]) => `<tr><td><span class="sw" style="width:28px;height:18px;background:${c.color};box-shadow:inset -8px 0 0 ${c.accent}"></span></td><td><b>${c.name}</b></td><td class="ar" dir="rtl" style="text-align:left">${c.ar}</td><td>${GBM.INTRO_TEMPLATES[c.intro]}</td><td>${S.announcements.filter(a => a.category === k && !a.deleted).length}</td></tr>`).join('')}</tbody></table><p class="small muted">Creating, reordering and restyling custom categories arrives in Phase 3 with the database.</p></div>`; }
};

/* ----- brand & settings ----- */
V.brand = {
  html() {
    const s = S.settings; const mu = musicCfg();
    return `<div class="grid split"><div class="card"><h2>Playback</h2><div class="form">
      <label class="f">Introductions play<select id="st_intro"><option value="always" ${s.introMode === 'always' ? 'selected' : ''}>Before every announcement</option><option value="category" ${s.introMode === 'category' ? 'selected' : ''}>Only when the category changes</option><option value="interval" ${s.introMode === 'interval' ? 'selected' : ''}>At most every 5 minutes</option></select></label>
      <label class="f">Up Next preview<select id="st_up"><option value="1" ${s.upNext ? 'selected' : ''}>Show 5 seconds before the end</option><option value="0" ${!s.upNext ? 'selected' : ''}>Off</option></select></label>
      <label class="f">TV-safe margin (% of width)<input type="number" id="st_safe" min="0" max="8" step=".5" value="${s.safeMargin}"></label>
      <label class="f">Player audio<select id="st_audio"><option value="0" ${!s.audio ? 'selected' : ''}>Muted</option><option value="1" ${s.audio ? 'selected' : ''}>On</option></select></label></div>
      <div class="row" style="margin-top:14px"><button class="btn" id="st_save">Save settings</button></div>
      <h2 style="margin-top:22px">Background music</h2><p class="small muted">Plays quietly on the TVs under the whole broadcast. It dips while a video with its own sound plays and pauses for breaking news. The TV browser must allow autoplay (Fully Kiosk: Autoplay Videos on).</p>
      <div class="form">
      <label class="f">Music<select id="mu_mode"><option value="off" ${mu.mode === 'off' ? 'selected' : ''}>Off</option><option value="builtin" ${mu.mode === 'builtin' ? 'selected' : ''}>GBM Ambient (built in, royalty-free)</option><option value="tracks" ${mu.mode === 'tracks' ? 'selected' : ''}>Our own music files</option></select><span class="h">GBM Ambient is an original calm corporate piece generated live on each TV, so there is no licence to buy.</span></label>
      <label class="f">Music volume <b id="mu_vv">${mu.volume}%</b><input type="range" id="mu_vol" min="0" max="100" step="5" value="${mu.volume}"></label>
      <label class="f">Under videos with their own sound<select id="mu_under"><option value="duck" ${mu.under === 'duck' ? 'selected' : ''}>Lower the music</option><option value="pause" ${mu.under === 'pause' ? 'selected' : ''}>Pause the music</option><option value="keep" ${mu.under === 'keep' ? 'selected' : ''}>Keep the music level</option></select></label>
      <div class="f wide"><span>Our own music files</span><div class="small muted" style="margin:4px 0 8px">MP3, M4A, OGG or WAV, up to 60 MB each. They play in this order and repeat. Use only music GBM holds a licence for.</div>
        ${(mu.tracks || []).map((t, i) => `<div class="row" style="gap:8px;margin-bottom:6px"><span class="small">${i + 1}. ${esc(t.name)}</span><button class="btn sm ghost" data-murm="${i}" style="color:var(--red)">Remove</button></div>`).join('') || '<div class="small muted">No music files yet.</div>'}
        <input type="file" id="mu_file" accept="audio/mpeg,audio/mp4,audio/x-m4a,audio/aac,audio/ogg,audio/wav,audio/x-wav" multiple style="margin-top:6px"></div></div>
      <div class="row" style="margin-top:12px"><button class="btn ghost" id="mu_try">▶ Listen here</button><button class="btn" id="mu_save">Save music</button></div></div>
      <div class="card"><h2>Brand</h2><p class="small">Screens use the official GBM logo you supplied (GBM-4.0-Logo-1.svg). Upload a different logo here only to override it.</p>
      <label class="f">Logo<input type="file" id="st_logo" accept="image/png,image/svg+xml"></label>
      <p class="small muted">GBM green #6DBD4F comes from the logo file; blue #2B3B93 and teal #237C76 are sampled from GBM's own broadcast videos. Navy, maroon (national occasions) and red (breaking news only) are working choices until the brand guidelines arrive.</p>
      <div class="row">${['#2B3B93', '#237C76', '#6DBD4F', '#0B2545', '#3FC1E0', '#8A1538', '#D7263D'].map(c => `<span class="sw" style="width:36px;height:36px;border-radius:8px;background:${c}" title="${c}"></span>`).join('')}</div>
      <h2 style="margin-top:20px">Demo data</h2><p class="small muted">Restores the sample announcements, playlists and screens and clears the play log.</p><button class="btn ghost" id="st_reset" style="color:var(--red)">Reset demo data</button></div></div>`;
  },
  after() {
    $('#st_save').onclick = () => { const s = S.settings; s.introMode = $('#st_intro').value; s.upNext = $('#st_up').value === '1'; s.safeMargin = +$('#st_safe').value; s.audio = $('#st_audio').value === '1'; commit('edit', 'Updated playback settings'); toast('Saved'); };
    $('#st_logo').onchange = async e => { const f = e.target.files[0]; if (!f) return; if (f.type === 'image/svg+xml' && /<script|on\w+\s*=/i.test(await f.text())) return toast('That SVG contains scripts and was rejected'); S.settings.logoId = await GBM.mediaPut(f); commit('reset', 'Uploaded logo'); toast('Logo applied. Screens reload it on their next sync.'); };
    const mu = musicCfg(); let trying = false;
    const readMu = () => { mu.mode = $('#mu_mode').value; mu.volume = +$('#mu_vol').value; mu.under = $('#mu_under').value; };
    $('#mu_vol').oninput = () => { $('#mu_vv').textContent = $('#mu_vol').value + '%'; if (trying) { readMu(); GBMMusic.configure(mu, GBM.mediaURL); } };
    $('#mu_try').onclick = () => { readMu(); trying = !trying; if (trying) { if (mu.mode === 'off') { trying = false; return toast('Choose GBM Ambient or your own files first'); } if (mu.mode === 'tracks' && !mu.tracks.length) { trying = false; return toast('Add a music file first'); } GBMMusic.configure(mu, GBM.mediaURL); } else GBMMusic.stop(); $('#mu_try').textContent = trying ? '■ Stop' : '▶ Listen here'; };
    $('#mu_save').onclick = () => { readMu(); S.settings.music = mu; GBMMusic.stop(); commit('edit', `Background music: ${mu.mode === 'off' ? 'off' : mu.mode === 'builtin' ? 'GBM Ambient' : mu.tracks.length + ' music file(s)'} at ${mu.volume}%`); toast(SERVER ? 'Saved. Press Publish so the TVs pick it up.' : 'Saved'); };
    $$('[data-murm]').forEach(b => b.onclick = () => { readMu(); mu.tracks.splice(+b.dataset.murm, 1); S.settings.music = mu; GBMMusic.stop(); commit('edit', 'Removed a background music file'); render(); });
    $('#mu_file').onchange = async () => {
      readMu(); const files = [...$('#mu_file').files];
      for (const f of files) {
        if (!/^audio\/(mpeg|mp4|x-m4a|aac|ogg|wav|x-wav)$/.test(f.type)) { toast(`${f.name}: use MP3, M4A, OGG or WAV`); continue; }
        if (f.size > 60 * 1048576) { toast(`${f.name} is larger than 60 MB`); continue; }
        try { const id = await GBM.mediaPut(f); mu.tracks.push({ id, kind: 'audio', name: f.name, size: f.size, type: f.type }); } catch (e) { toast(`${f.name}: ${e.message}`); }
      }
      if (mu.tracks.length && mu.mode === 'off') mu.mode = 'tracks';
      S.settings.music = mu; GBMMusic.stop(); commit('edit', 'Added background music'); render();
    };
    $('#st_reset').onclick = () => { modal(`<h2>Reset demo data?</h2><p>Your edits, uploads references and the play log are cleared.</p><div class="row" style="justify-content:flex-end"><button class="btn ghost" data-close>Cancel</button><button class="btn red" id="rsGo">Reset</button></div>`); $('#rsGo').onclick = () => { S = GBM.reset(); normalize(); closeModal(); toast('Demo data restored'); render(); }; };
  }
};

V.audit = { html() { return `<div class="card scroll"><table class="stack"><thead><tr><th>When (Doha)</th><th>Who</th><th>Action</th></tr></thead><tbody>${S.audit.map(a => `<tr><td class="small">${fmtDT(a.at)}</td><td class="small">${esc(a.who)}</td><td>${esc(a.msg)}</td></tr>`).join('') || '<tr><td colspan="3"><div class="empty">No activity yet.</div></td></tr>'}</tbody></table></div>`; } };


/* ---------- sign-in, roles, accounts ---------- */
const initials = n => String(n || '?').replace(/\(.*\)/, '').trim().split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase();
const roleName = r => (A.ROLES[r] || { name: r }).name;
function loginShell(inner) {
  let el = $('#login'); if (!el) { el = document.createElement('div'); el.id = 'login'; document.body.appendChild(el); }
  el.innerHTML = `<div class="lg-card" role="dialog" aria-labelledby="lgT"><div class="lg-brand"><img src="logo.svg" alt="GBM"><span>LIVE</span></div>${inner}</div>`;
  el.style.display = 'flex'; document.body.classList.add('locked');
  const f = el.querySelector('input'); if (f) f.focus();
  return el;
}
function showLogin() { return SERVER ? serverLogin() : demoLogin(); }
function demoLogin() {
  const users = S.users.filter(u => u.active !== false);
  const el = loginShell(`<h1 id="lgT">Sign in to GBM LIVE</h1>
    <p class="muted">Broadcast control for GBM Qatar office screens.</p>
    <div class="lg-note"><b>Preview mode.</b> This copy runs without the GBM LIVE server, so there are no passwords. Pick a demo account to see what each role can do. On the hosted site, people sign in with the username and password a Super Admin gives them.</div>
    <div class="lg-users">${users.map(u => `<button class="lg-user" data-uid="${esc(u.id)}"><span class="av">${esc(initials(u.name))}</span><span class="t"><b>${esc(u.name)}</b><small>${esc(roleName(u.role))} · ${esc((A.ROLES[u.role] || {}).desc || '')}</small></span></button>`).join('')}</div>`);
  el.querySelectorAll('[data-uid]').forEach(b => b.onclick = () => enter(S.users.find(x => x.id === b.dataset.uid)));
}
function enter(u) { A.signIn(u.id); u.lastSignIn = new Date().toISOString(); commit('edit', 'Signed in (demo account)'); view = 'dashboard'; render(); afterSignIn(); }
const pwHelp = 'At least 10 characters, with letters and at least one number.';
function serverLogin() {
  if (R.user && R.user.mustChange) {
    const el = loginShell(`<h1 id="lgT">Choose your password</h1><p class="muted">Signed in as <b>${esc(R.user.username)}</b>. Replace the temporary password you were given with one only you know.</p>
      <form id="pwF"><label>Temporary password<input type="password" id="pwC" autocomplete="current-password" required></label>
      <label>New password<input type="password" id="pwN" autocomplete="new-password" required></label><label>New password again<input type="password" id="pwN2" autocomplete="new-password" required></label>
      <p class="small muted">${pwHelp}</p><p class="small lg-err" id="lgErr" role="alert"></p><button class="btn" type="submit">Save password and continue</button> <button class="btn ghost" type="button" id="lgOut">Sign out</button></form>`);
    el.querySelector('#lgOut').onclick = signOut;
    el.querySelector('#pwF').onsubmit = async e => {
      e.preventDefault(); const err = el.querySelector('#lgErr');
      if ($('#pwN').value !== $('#pwN2').value) return err.textContent = 'The two new passwords do not match.';
      const r = await R.api('POST', '/password', { current: $('#pwC').value, password: $('#pwN').value });
      if (!r.ok) return err.textContent = r.data.error || 'Could not change the password.';
      location.reload();
    };
    return;
  }
  if (R.setup && R.setup.needsSetup) {
    const el = loginShell(`<h1 id="lgT">Set up GBM LIVE</h1><p class="muted">Create the first Super Admin account. You will create everyone else's accounts from Users &amp; Roles.</p>
      ${R.setup.codeConfigured ? '' : `<div class="lg-note"><b>Add the setup code first.</b> In Cloudflare, open the gbm-live Worker, then Settings, Variables and Secrets. Add a secret named <code>ADMIN_SETUP_CODE</code> with a long code only you know, and deploy. Then reload this page.</div>`}
      <form id="suF"><label>Setup code<input type="password" id="suC" autocomplete="off" required></label>
      <label>Your name<input type="text" id="suN" required maxlength="80" placeholder="e.g. Marketing Lead"></label>
      <label>Username<input type="text" id="suU" required autocapitalize="none" spellcheck="false" autocomplete="username" placeholder="e.g. marketing.admin"></label>
      <label>Password<input type="password" id="suP" autocomplete="new-password" required></label><label>Password again<input type="password" id="suP2" autocomplete="new-password" required></label>
      <p class="small muted">${pwHelp} The setup code works only once, for the first account.</p><p class="small lg-err" id="lgErr" role="alert"></p><button class="btn" type="submit">Create Super Admin</button></form>`);
    el.querySelector('#suF').onsubmit = async e => {
      e.preventDefault(); const err = el.querySelector('#lgErr');
      if ($('#suP').value !== $('#suP2').value) return err.textContent = 'The two passwords do not match.';
      const r = await R.api('POST', '/setup', { code: $('#suC').value, name: $('#suN').value, username: $('#suU').value, password: $('#suP').value });
      if (!r.ok) return err.textContent = r.data.error || 'Setup failed.';
      location.reload();
    };
    return;
  }
  const el = loginShell(`<h1 id="lgT">Sign in to GBM LIVE</h1><p class="muted">Broadcast control for GBM Qatar office screens.</p>
    <form id="lgF"><label>Username<input type="text" id="lgU" required autocapitalize="none" spellcheck="false" autocomplete="username"></label>
    <label>Password<input type="password" id="lgP" required autocomplete="current-password"></label>
    <label>Device name <span class="small muted">(optional)</span><input type="text" id="lgDN" maxlength="60" placeholder="e.g. Reception TV, Faham's laptop" value="${esc((JSON.parse(localStorage.getItem('gbmlive.devinfo') || '{}')).name || '')}"></label>
    <label>Location <span class="small muted">(optional)</span><input type="text" id="lgDL" maxlength="60" placeholder="e.g. Ground floor, Marketing office" value="${esc((JSON.parse(localStorage.getItem('gbmlive.devinfo') || '{}')).location || '')}"></label>
    <p class="small muted" style="margin:-4px 0 8px">Shown to Super Admins in Screen Management, so they know which device is signed in.</p>
    <p class="small lg-err" id="lgErr" role="alert"></p><button class="btn" type="submit">Sign in</button></form>
    <p class="small muted">Your username and first password come from a GBM LIVE Super Admin. Forgot your password? Ask a Super Admin to reset it.</p>`);
  el.querySelector('#lgF').onsubmit = async e => {
    e.preventDefault(); const err = el.querySelector('#lgErr'); err.textContent = '';
    const dev = { name: $('#lgDN').value.trim(), location: $('#lgDL').value.trim() }; localStorage.setItem('gbmlive.devinfo', JSON.stringify(dev));
    const r = await R.api('POST', '/login', { kind: 'dash', username: $('#lgU').value, password: $('#lgP').value, device: dev });
    if (!r.ok) return err.textContent = r.data.error || 'Could not sign in.';
    location.reload();
  };
}
async function signOut() {
  if (SERVER) { await R.api('POST', '/logout?as=dash'); location.reload(); return; }
  commit('edit', 'Signed out'); A.signOut(); closeModal(); render();
}
function hideLogin() { const el = $('#login'); if (el) el.style.display = 'none'; document.body.classList.remove('locked'); }
function renderMe() {
  const u = me(); if (!u) return;
  const showAbout = SERVER && can('users.manage');
  const IC = { set: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/></svg>', about: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></svg>', out: '<svg viewBox="0 0 24 24"><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l-5-5 5-5M5 12h11"/></svg>' };
  $('#me').innerHTML = `<button class="mechip" id="meTog" aria-haspopup="menu" aria-expanded="false" title="Account"><span class="av">${esc(initials(u.name))}</span><span><b>${esc(u.name)}</b><small>${esc(roleName(u.role))}</small></span><span class="chev" aria-hidden="true">▾</span></button><div class="memenu" id="meMenu" role="menu" hidden><div class="mh"><b>${esc(u.name)}</b><small>${esc(roleName(u.role))}</small></div><button id="meBtn" role="menuitem">${IC.set}Account settings</button>${showAbout ? `<a href="/about" target="_blank" rel="noopener" role="menuitem" title="Security status and hosting cost report">${IC.about}About the app</a>` : ''}<button class="out" id="meQuick" role="menuitem">${IC.out}Sign out</button></div>`;
  const menu = $('#meMenu'), tog = $('#meTog');
  const setOpen = o => { menu.hidden = !o; tog.setAttribute('aria-expanded', o ? 'true' : 'false'); };
  tog.onclick = e => { e.stopPropagation(); setOpen(menu.hidden); };
  menu.onclick = e => { if (e.target.closest('a,button')) setOpen(false); };
  if (!window._meDoc) { window._meDoc = 1; document.addEventListener('click', e => { const m = $('#meMenu'); if (m && !m.hidden && !e.target.closest('#me')) { m.hidden = true; $('#meTog').setAttribute('aria-expanded', 'false'); } }); window.addEventListener('blur', () => { const m = $('#meMenu'); if (m && !m.hidden) { m.hidden = true; $('#meTog').setAttribute('aria-expanded', 'false'); } }); document.addEventListener('keydown', e => { const m = $('#meMenu'); if (e.key === 'Escape' && m && !m.hidden) { m.hidden = true; $('#meTog').focus(); } }); }
  $('#meQuick').onclick = signOut;
  $('#meBtn').onclick = () => {
    modal(`<h2>${esc(u.name)}</h2><p class="muted">${esc(u.username ? 'Username: ' + u.username : '')}</p><p><span class="chip ok">${esc(roleName(u.role))}</span></p><p>${esc((A.ROLES[u.role] || {}).desc || '')}</p>${permList(u.role)}
      <p class="small muted">Timelines: ${esc(myTimelines().map(p => p.name).join(', ') || 'none')}</p>
      <div class="row" style="justify-content:flex-end;margin-top:14px"><button class="btn ghost" data-close>Close</button>${SERVER ? '<button class="btn ghost" id="mePw">Change password</button>' : ''}<button class="btn ghost" id="meTour">Show welcome again</button><button class="btn" id="meOut">Sign out</button></div>`);
    $('#meOut').onclick = signOut; $('#meTour').onclick = () => { closeModal(); tour(true); };
    if ($('#mePw')) $('#mePw').onclick = changePassword;
  };
}
function changePassword() {
  modal(`<h2>Change password</h2><label>Current password<input type="password" id="cpC" autocomplete="current-password"></label><label>New password<input type="password" id="cpN" autocomplete="new-password"></label><label>New password again<input type="password" id="cpN2" autocomplete="new-password"></label>
    <p class="small muted">${pwHelp} Your other signed-in browsers will be signed out.</p><p class="small" id="cpErr" style="color:var(--red)"></p>
    <div class="row" style="justify-content:flex-end"><button class="btn ghost" data-close>Cancel</button><button class="btn" id="cpGo">Save</button></div>`);
  $('#cpGo').onclick = async () => {
    if ($('#cpN').value !== $('#cpN2').value) return $('#cpErr').textContent = 'The two new passwords do not match.';
    const r = await R.api('POST', '/password', { current: $('#cpC').value, password: $('#cpN').value });
    if (!r.ok) return $('#cpErr').textContent = r.data.error || 'Could not change the password.';
    closeModal(); toast('Password changed');
  };
}
const PERM_LABEL = {
  'content.edit': 'Create and edit all announcements, timelines, ticker, media and motion graphics',
  'content.hr': 'Compose New Joiner and Happy Birthday announcements',
  'content.approve': 'Approve, reject and verify announcements',
  'content.delete': 'Delete and restore announcements',
  'broadcast.breaking': 'Send breaking news and emergency alerts',
  'screens.manage': 'Manage signed-in TVs',
  'publish.timeline': 'Publish a timeline to its TVs',
  'publish.all': 'Publish all changes to every TV at once',
  'settings.manage': 'Change brand and system settings',
  'users.manage': 'Create accounts, reset passwords, assign timelines and set permissions'
};
const permList = role => { const ps = A.permsFor(role, S.settings); return `<ul class="perms">${A.ALL_PERMS.map(p => `<li class="${ps.includes(p) ? 'y' : 'n'}">${ps.includes(p) ? '✓' : '✕'} ${PERM_LABEL[p]}</li>`).join('')}</ul>`; };
function noAccess(v) { return `<div class="card"><div class="empty"><h2>Your role can't open ${esc(TITLES[v] || 'this page')}</h2><p class="muted">You are signed in as ${esc(roleName(me().role))}. Ask a Super Admin if you need more access.</p><button class="btn" data-go="dashboard">Back to dashboard</button></div></div>`; }
$('#view').addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b && b.closest('#view')) go(b.dataset.go); });
// Disable actions the signed-in role may not take. The server enforces the same rules.
const ACTION_PERM = { approve: 'content.approve', reject: 'content.approve', verify: 'content.approve', edit: 'item', dup: 'item', mvtl: 'item', submit: 'item', hide: 'item', del: 'content.delete', restore: 'content.delete' };
function guard() {
  if (!me()) return;
  $$('[data-a]').forEach(b => { const p = ACTION_PERM[b.dataset.a]; if (!p) return; const ok = p === 'item' ? canEditAnn(byId(b.dataset.id)) : can(p); if (!ok) { b.disabled = true; b.title = 'Your role cannot do this'; b.classList.add('nope'); } });
  $('#quickNew').disabled = !canCompose(); $('#quickBreak').disabled = !can('broadcast.breaking');
  $('#quickNew').title = canCompose() ? '' : 'Your role cannot create announcements'; $('#quickBreak').title = can('broadcast.breaking') ? '' : 'Only admins can send breaking news';
  renderPublishAll();
}
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && b.classList.contains('nope')) { e.stopImmediatePropagation(); e.preventDefault(); toast('Your role cannot do this'); } }, true);

/* ----- publishing (server): TVs play the published copy ----- */
const pubInfo = id => SERVER && R.published && R.published.timelines ? R.published.timelines[id] : null;
const dirtyCount = () => SERVER && R.published ? Object.values(R.published.timelines || {}).filter(t => t.dirty).length + (R.published.globalDirty ? 1 : 0) : 0;
function renderPublishAll() {
  const b = $('#pubAll'); if (!b) return;
  b.hidden = !(SERVER && can('publish.all'));
  const n = dirtyCount(); b.textContent = n ? `Publish all (${n})` : 'Publish all'; b.classList.toggle('ghost', !n);
  b.title = n ? 'Send every change to all TVs' : 'Everything is already live';
}
if ($('#pubAll')) $('#pubAll').onclick = () => {
  const n = dirtyCount();
  modal(`<h2>Publish all changes?</h2><p>${n ? `${n} timeline${n === 1 ? ' has' : 's have'} changes that TVs are not showing yet.` : 'TVs already show the latest version.'} Publishing sends every timeline, the ticker and settings to all signed-in TVs within a few seconds.</p>
    <div class="row" style="justify-content:flex-end"><button class="btn ghost" data-close>Cancel</button><button class="btn" id="paGo">Publish all</button></div>`);
  $('#paGo').onclick = async () => { $('#paGo').disabled = true; await R.flush(); const r = await R.publish(); closeModal(); if (!r.ok) return toast(r.data.error || 'Publish failed'); toast('Published to every TV'); refresh(); };
};
async function publishTimeline(pl) {
  const b = $('#tPublish'); if (b) { b.disabled = true; b.textContent = 'Publishing…'; }
  await R.flush(); const r = await R.publish(pl.id);
  if (!r.ok) { refresh(); return toast(r.data.error || 'Publish failed'); }
  const n = pl.items.filter(id => !GBM.whyNot(byId(id), Date.now())).length;
  toast(`Published. TVs on “${pl.name}” now play these ${n} items in this order.`); refresh();
}

function afterSignIn() {
  const u = me(); if (!u) return;
  { const pc = new URLSearchParams(location.search).get('pair'); if (pc && /^\d{6}$/.test(pc)) { history.replaceState(null, '', location.pathname); if (SERVER && can('screens.manage')) { ui.pairCode = pc; setTimeout(() => go('screens')); } else toast('Ask a Super Admin or Broadcast Admin to connect this TV.'); } }
  if (SERVER && R.fresh && can('settings.manage')) { R.note('Loaded the starting demo channel'); GBM.save(S, 'seed'); }
  if (!S.settings.org && can('users.manage')) { S.settings.org = { name: 'GBM Qatar', tz: 'Asia/Qatar', langs: 'bi', setupAt: new Date().toISOString() }; GBM.save(S, 'edit'); }
  const seen = (() => { try { return JSON.parse(localStorage.getItem('gbmlive.toured') || '{}'); } catch (e) { return {}; } })();
  if (!seen[u.id]) tour();
}
function tour(force) {
  const u = me(); if (!u) return;
  const start = { SUPER_ADMIN: ['users', 'Create accounts for your team'], BROADCAST_ADMIN: ['timeline', 'Open the broadcast timelines'], HR_ADMIN: ['create', 'Compose a birthday or welcome'], VIEWER: ['live', 'Watch the live screens'] }[u.role] || ['dashboard', 'Go to the dashboard'];
  modal(`<h2>Welcome, ${esc(String(u.name).replace(/\s*\(demo\)/, ''))}</h2><p>You are a <b>${esc(roleName(u.role))}</b>. ${esc((A.ROLES[u.role] || {}).desc || '')}</p>${permList(u.role)}
    <p class="small muted">Pages you can't use are greyed out in the menu. Every change you make is recorded in Activity Logs under your name.${SERVER ? ' TVs keep showing the last published version until someone presses Publish.' : ''}</p>
    <div class="row" style="justify-content:flex-end;margin-top:14px">${u.role === 'VIEWER' ? '<a class="btn ghost" href="/player" id="tourTv">Play on this device as a screen</a>' : ''}<button class="btn ghost" data-close id="tourSkip">Got it</button><button class="btn" id="tourGo">${esc(start[1])}</button></div>`);
  const done = () => { try { const s = JSON.parse(localStorage.getItem('gbmlive.toured') || '{}'); s[u.id] = 1; localStorage.setItem('gbmlive.toured', JSON.stringify(s)); } catch (e) {} };
  $('#tourSkip').addEventListener('click', done);
  $('#tourGo').onclick = () => { done(); closeModal(); go(start[0]); };
}

/* ----- Users & Roles ----- */
const PRESETS = [['BROADCAST_ADMIN', 'Broadcast Admin (Marketing)', 'broadcast.admin', []], ['HR_ADMIN', 'HR Admin', 'hr.admin', ['main']], ['VIEWER', 'Viewer', 'viewer', []], ['VIEWER', 'TV account (Reception)', 'tv.reception', ['partners']]];
function showTempPassword(u, pw, again) {
  modal(`<h2>${again ? 'New temporary password' : 'Account created'}</h2>
    <p>Give these to <b>${esc(u.name)}</b> in person or over a private chat. The password is shown only now. They choose their own password the first time they sign in, on any device.</p>
    <table class="small"><tr><td class="muted">Username</td><td><code>${esc(u.username)}</code></td></tr><tr><td class="muted">Temporary password</td><td><code id="tpw">${esc(pw)}</code></td></tr><tr><td class="muted">Dashboard</td><td><code>${esc(location.origin)}</code></td></tr><tr><td class="muted">TV or phone screen</td><td><code>${esc(location.origin)}/player</code></td></tr></table>
    <p class="small muted">${u.role === 'VIEWER' && (u.timelines || []).length ? 'For a TV or phone that should play the broadcast and appear under Screen Management, sign in at ' + esc(location.origin) + '/player. Signing in at the dashboard address does not add a screen.' : ''}</p>
    <div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn ghost" id="tpCopy">Copy username and password</button><button class="btn" data-close>Done</button></div>`);
  $('#tpCopy').onclick = async () => { try { await navigator.clipboard.writeText(`GBM LIVE\nAddress: ${location.origin}\nUsername: ${u.username}\nTemporary password: ${pw}`); toast('Copied'); } catch (e) { toast('Select the text and copy it'); } };
}
V.users = {
  list: null,
  async load() { const r = await R.api('GET', '/users'); if (r.ok) { this.list = r.data.users; if (view === 'users') render(); } else toast(r.data.error || 'Could not load accounts'); },
  html() {
    if (SERVER && !this.list) { this.load(); return '<div class="card"><div class="empty">Loading accounts…</div></div>'; }
    const users = SERVER ? this.list : S.users; const u = me();
    const supers = users.filter(x => x.role === 'SUPER_ADMIN' && x.active !== false).length;
    const tlBoxes = (sel, attr) => S.playlists.map(p => `<label class="chip"><input type="checkbox" ${attr} value="${esc(p.id)}" ${sel.includes(p.id) ? 'checked' : ''}> ${esc(p.name)}</label>`).join('');
    const rp = (S.settings.rolePerms || {});
    return `<div class="card" style="margin-bottom:16px"><h2>Create an account</h2>
      <p class="muted small">${SERVER ? 'GBM LIVE makes a one-time password for the new account. The person picks their own password at first sign-in.' : 'Preview mode: accounts here have no password. On the hosted site, each account gets a one-time password.'} A TV signs in with an account too: give it the Viewer role and tick the timelines that TV may play.</p>
      <div class="row" style="margin-bottom:8px"><span class="small muted">Quick fill:</span>${PRESETS.map((p, i) => `<button class="btn ghost sm" data-preset="${i}">${esc(p[1])}</button>`).join('')}</div>
      <div class="row"><input type="text" id="uiN" placeholder="Full name or TV name" maxlength="80"><input type="text" id="uiU" placeholder="username" autocapitalize="none" spellcheck="false"><select id="uiR">${Object.entries(A.ROLES).map(([k, r]) => `<option value="${k}" ${k === 'BROADCAST_ADMIN' ? 'selected' : ''}>${r.name}${r.team ? ' (' + r.team + ')' : ''}</option>`).join('')}</select><button class="btn" id="uiAdd">Create account</button></div>
      <div class="row" style="margin-top:8px" id="uiTl"><span class="small muted">Timelines:</span>${tlBoxes([], 'data-newtl')}<span class="small muted">None ticked means all timelines.</span></div>
      <p class="small" id="uiErr" style="color:var(--red)"></p></div>
      <div class="card scroll"><table class="stack"><thead><tr><th>Account</th><th>Role</th><th>Timelines it may use</th><th>Status</th><th>Last sign-in (Doha)</th><th></th></tr></thead><tbody>
      ${users.map(x => { const self = x.id === u.id, lastSuper = x.role === 'SUPER_ADMIN' && supers <= 1 && x.active !== false;
        return `<tr><td><b>${esc(x.name)}</b><div class="small muted">${esc(x.username || '')}</div></td>
        <td><select data-role="${esc(x.id)}" ${self || lastSuper || !can('users.manage') ? 'disabled title="' + (self ? 'You cannot change your own role' : lastSuper ? 'At least one Super Admin is required' : '') + '"' : ''}>${Object.entries(A.ROLES).map(([k, r]) => `<option value="${k}" ${x.role === k ? 'selected' : ''}>${r.name}</option>`).join('')}</select></td>
        <td><div class="row" style="gap:4px">${tlBoxes(x.timelines || [], `data-utl="${esc(x.id)}"`)}</div>${(x.timelines || []).length ? '' : '<div class="small muted">All timelines</div>'}</td>
        <td>${x.active === false ? chip(['Deactivated', 'bad']) : x.mustChange ? chip(['Waiting for first sign-in', 'warn']) : chip(['Active', 'ok'])}${x.demo ? ' <span class="chip">Demo</span>' : ''}</td>
        <td class="small">${fmtDT(x.lastSignIn)}</td>
        <td><div class="row" style="gap:4px">${SERVER ? `<button class="btn ghost sm" data-reset="${esc(x.id)}">Reset password</button>` : ''}${self ? '<span class="small muted">You</span>' : `<button class="btn ghost sm" data-toggle="${esc(x.id)}" ${lastSuper ? 'disabled title="At least one Super Admin is required"' : ''}>${x.active === false ? 'Reactivate' : 'Deactivate'}</button>${can('users.manage') && !lastSuper ? `<button class="btn ghost sm" data-udel="${esc(x.id)}" style="color:var(--red)">Delete</button>` : ''}`}</div></td></tr>`; }).join('')}
      </tbody></table></div>
      <div class="card" style="margin-top:16px"><div class="row" style="justify-content:space-between"><h2 style="margin:0">What each role can do</h2>${can('users.manage') ? '<button class="btn ghost" id="rNew">New role</button>' : ''}</div>
      <p class="muted small">Tick a box to give a role more access, for example to let HR Admins publish their own timelines. Super Admins always keep account, settings and Publish all rights. Roles you create can be deleted once nobody has them.</p>
      <div class="scroll"><table class="stack"><thead><tr><th>Permission</th>${Object.entries(A.ROLES).map(([k, r]) => `<th>${esc(r.name)}${r.custom ? `<div><span class="chip">Custom</span> <button class="btn ghost sm" data-rdel="${esc(k)}" style="color:var(--red)">Delete</button></div>` : ''}</th>`).join('')}</tr></thead><tbody>
      ${A.ALL_PERMS.map(p => `<tr><td class="small">${PERM_LABEL[p]}</td>${Object.keys(A.ROLES).map(k => { const has = A.permsFor(k, S.settings).includes(p); const locked = k === 'SUPER_ADMIN' && A.SUPER_LOCKED.includes(p); return `<td><input type="checkbox" data-rp="${k}" value="${p}" ${has ? 'checked' : ''} ${locked ? 'disabled title="Always on for Super Admins"' : ''} aria-label="${esc(A.ROLES[k].name)}: ${esc(PERM_LABEL[p])}"></td>`; }).join('')}</tr>`).join('')}
      </tbody></table></div>
      <div class="row" style="justify-content:flex-end;margin-top:12px">${Object.keys(rp).length ? '<button class="btn ghost" id="rpReset">Back to defaults</button>' : ''}<button class="btn" id="rpSave">Save permissions</button></div></div>`;
  },
  after() {
    const self = this; if (!$('#uiAdd')) return;
    const after = async (r, msg) => { if (!r.ok) { toast(r.data.error || 'That did not work'); } else if (msg) toast(msg); await self.load(); };
    $$('[data-preset]').forEach(b => b.onclick = () => { const p = PRESETS[+b.dataset.preset]; $('#uiR').value = p[0]; $('#uiN').value = p[1].replace(/ \(Marketing\)/, ''); $('#uiU').value = p[2]; $$('[data-newtl]').forEach(c => c.checked = p[3].includes(c.value)); $('#uiN').focus(); });
    $('#uiAdd').onclick = async () => {
      const name = $('#uiN').value.trim(), username = $('#uiU').value.trim().toLowerCase(), role = $('#uiR').value, timelines = $$('[data-newtl]:checked').map(c => c.value);
      const err = t => $('#uiErr').textContent = t;
      if (!name) return err('Enter a name.');
      if (!A.validUsername(username)) return err('Usernames use 3 to 40 letters, numbers, dots, dashes or underscores.');
      if (!SERVER) {
        if (S.users.some(x => x.username === username)) return err('That username is taken.');
        S.users.push({ id: 'u_' + Math.random().toString(36).slice(2, 9), name, username, role, timelines, active: true, lastSignIn: null });
        commit('edit', `Created ${roleName(role)} account “${username}”`); return render();
      }
      const r = await R.api('POST', '/users', { name, username, role, timelines });
      if (!r.ok) return err(r.data.error || 'Could not create the account.');
      await self.load(); showTempPassword(r.data.user, r.data.tempPassword);
    };
    const patch = (id, body, msg) => SERVER ? R.api('PATCH', '/users/' + id, body).then(r => after(r, msg)) : (Object.assign(S.users.find(y => y.id === id), body), commit('edit', msg), render());
    $$('[data-role]').forEach(s => s.onchange = () => patch(s.dataset.role, { role: s.value }, `Role changed to ${roleName(s.value)}`));
    $$('[data-utl]').forEach(c => c.onchange = () => { const id = c.dataset.utl; patch(id, { timelines: $$(`[data-utl="${id}"]:checked`).map(x => x.value) }, 'Timelines updated'); });
    $$('[data-toggle]').forEach(b => b.onclick = () => { const x = (SERVER ? self.list : S.users).find(y => y.id === b.dataset.toggle); patch(x.id, { active: x.active === false }, x.active === false ? `Reactivated ${x.name}` : `Deactivated ${x.name}`); });
    $$('[data-udel]').forEach(b => b.onclick = () => {
      const x = (SERVER ? self.list : S.users).find(y => y.id === b.dataset.udel); const tvs = S.screens.filter(t => t.userId === x.id);
      modal(`<h2>Delete ${esc(x.name)}'s account?</h2><p>The account <b>${esc(x.username || '')}</b> is removed for good and can no longer sign in.${tvs.length ? ` ${tvs.length} TV${tvs.length === 1 ? ' is' : 's are'} signed in with it (${esc(tvs.map(t => t.name).join(', '))}) and will be signed out.` : ''} Their past actions stay in Activity Logs. This cannot be undone; to pause access instead, use Deactivate.</p>
        <div class="row" style="justify-content:flex-end"><button class="btn ghost" data-close>Cancel</button><button class="btn red" id="udGo">Delete account</button></div>`);
      $('#udGo').onclick = async () => {
        if (!SERVER) { S.users = S.users.filter(y => y.id !== x.id); closeModal(); commit('edit', `Deleted the account “${x.username}”`); return render(); }
        const r = await R.api('DELETE', '/users/' + x.id); closeModal();
        if (!r.ok) return toast(r.data.error || 'Could not delete the account');
        toast(`${x.name}'s account was deleted`); if (r.data.tvsSignedOut) R.refreshTvs(); await self.load();
      };
    });
    $$('[data-reset]').forEach(b => b.onclick = () => {
      const x = self.list.find(y => y.id === b.dataset.reset);
      modal(`<h2>Reset ${esc(x.name)}'s password?</h2><p>Their current password stops working and they are signed out of the dashboard. You get a new one-time password to give them. Signed-in TVs stay signed in.</p><div class="row" style="justify-content:flex-end"><button class="btn ghost" data-close>Cancel</button><button class="btn" id="rsGo">Reset password</button></div>`);
      $('#rsGo').onclick = async () => { const r = await R.api('POST', '/users/' + x.id + '/reset'); if (!r.ok) return toast(r.data.error || 'Could not reset'); await self.load(); showTempPassword(r.data.user, r.data.tempPassword, true); };
    });
    $('#rpSave').onclick = () => {
      const rp = {}; Object.keys(A.ROLES).forEach(k => { rp[k] = $$(`[data-rp="${k}"]:checked`).map(c => c.value); });
      S.settings.rolePerms = rp; commit('edit', 'Changed role permissions'); toast('Permissions saved. People see the change the next time their page loads.'); render();
    };
    if ($('#rNew')) $('#rNew').onclick = () => {
      modal(`<h2>New role</h2><p class="muted small">Give it a name, then tick what it may do in the permissions table and press Save permissions. Assign it to people from the Role column.</p>
        <label>Role name<input type="text" id="rnN" maxlength="40" placeholder="e.g. Finance Editor"></label><label>What it is for (optional)<input type="text" id="rnD" maxlength="120"></label>
        <label>Start with the permissions of<select id="rnF"><option value="">No permissions</option>${Object.entries(A.ROLES).filter(([k]) => k !== 'SUPER_ADMIN').map(([k, r]) => `<option value="${k}">${esc(r.name)}</option>`).join('')}</select></label>
        <p class="small" id="rnErr" style="color:var(--red)"></p><div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn ghost" data-close>Cancel</button><button class="btn" id="rnGo">Create role</button></div>`);
      $('#rnGo').onclick = () => {
        const name = $('#rnN').value.trim(); if (!name) return $('#rnErr').textContent = 'Give the role a name.';
        if (Object.values(A.ROLES).some(r => r.name.toLowerCase() === name.toLowerCase())) return $('#rnErr').textContent = 'A role with that name already exists.';
        let key = 'CUSTOM_' + (name.toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 30) || 'ROLE'); while (A.ROLES[key]) key += '_2';
        S.settings.customRoles = Object.assign({}, S.settings.customRoles, { [key]: { name, desc: $('#rnD').value.trim() } });
        S.settings.rolePerms = Object.assign({}, S.settings.rolePerms, { [key]: $('#rnF').value ? A.permsFor($('#rnF').value, S.settings).filter(p => !A.SUPER_LOCKED.includes(p)) : [] });
        A.syncRoles(S.settings); closeModal(); commit('edit', `Created the role “${name}”`); toast('Role created. Tick its permissions below, then Save permissions.'); render();
      };
    };
    $$('[data-rdel]').forEach(b => b.onclick = () => {
      const k = b.dataset.rdel, r = A.ROLES[k]; const users = SERVER ? self.list : S.users; const using = users.filter(u => u.role === k);
      if (using.length) return modal(`<h2>“${esc(r.name)}” is still in use</h2><p>${esc(using.map(u => u.name).join(', '))} ${using.length === 1 ? 'has' : 'have'} this role. Give ${using.length === 1 ? 'them' : 'each of them'} another role first, then delete it.</p><div class="row" style="justify-content:flex-end"><button class="btn" data-close>OK</button></div>`);
      modal(`<h2>Delete the role “${esc(r.name)}”?</h2><p>Nobody has this role, so nothing else changes. You can create it again later.</p><div class="row" style="justify-content:flex-end"><button class="btn ghost" data-close>Cancel</button><button class="btn red" id="rdGo">Delete role</button></div>`);
      $('#rdGo').onclick = () => {
        const cr = Object.assign({}, S.settings.customRoles); delete cr[k]; S.settings.customRoles = cr;
        if (S.settings.rolePerms) { const rp = Object.assign({}, S.settings.rolePerms); delete rp[k]; S.settings.rolePerms = rp; }
        A.syncRoles(S.settings); closeModal(); commit('edit', `Deleted the role “${r.name}”`); toast('Role deleted'); render();
      };
    });
    if ($('#rpReset')) $('#rpReset').onclick = () => { const keep = Object.fromEntries(Object.entries(S.settings.rolePerms || {}).filter(([k]) => !A.BUILT_IN.includes(k))); if (Object.keys(keep).length) S.settings.rolePerms = keep; else delete S.settings.rolePerms; commit('edit', 'Reset role permissions to defaults'); toast('Back to the default permissions'); render(); };
  }
};

// Views holding forms or embedded players must not be rebuilt by background updates.
['create', 'sim', 'motion', 'brand', 'media', 'users'].forEach(k => V[k].update = () => {});
render();
if (me()) afterSignIn();
addEventListener('beforeunload', e => { if (SERVER && (R.timer || R.pushing)) { R.flush(); e.preventDefault(); } });
}
