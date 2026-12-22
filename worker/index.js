/* GBM LIVE server (Cloudflare Worker + one Durable Object).
 *
 * The Worker serves the dashboard and TV player from apps/prototype and sends every /api/* request to a
 * single Durable Object ("Hub") that keeps the shared state: user accounts, the working copy of the
 * channel, what has been published to TVs, signed-in TVs and uploaded media.
 *
 * Security notes
 * - No passwords live in the code. The first Super Admin is created with ADMIN_SETUP_CODE, a secret the
 *   owner adds in Cloudflare (Settings → Variables and Secrets). Later accounts are created by admins
 *   with a one-time temporary password that must be changed at first sign-in.
 * - Passwords are stored as salted PBKDF2-SHA256 hashes. Sessions are random tokens kept as SHA-256
 *   hashes, sent in HttpOnly cookies. Repeated wrong passwords lock the account for 15 minutes.
 * - The server checks every change against the signed-in person's role, not only the browser.
 */
import { DurableObject } from 'cloudflare:workers';
import ABOUT_HTML from './about.html';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    // About the app: security and hosting report, for Super Admins only (not a public file).
    if (url.pathname === '/about' || url.pathname === '/about/') {
      const hub = env.HUB.get(env.HUB.idFromName('gbm-live'));
      const r = await hub.fetch(new Request(url.origin + '/api/about-page', { headers: request.headers }));
      if (r.status !== 200) return Response.redirect(url.origin + '/', 302);
      return r;
    }
    // Easy addresses for TVs: /tv shows a code to connect the TV; /go/<name> opens a broadcast link
    if (url.pathname === '/tv' || url.pathname === '/tv/') return Response.redirect(url.origin + '/player.html?connect', 302);
    if (url.pathname.startsWith('/go/')) {
      const hub = env.HUB.get(env.HUB.idFromName('gbm-live'));
      return hub.fetch(new Request(url.origin + '/api/go/' + encodeURIComponent(url.pathname.slice(4).replace(/\/+$/, '').toLowerCase()), { headers: request.headers, redirect: 'manual' }));
    }
    if (url.pathname.startsWith('/api/')) {
      // Changes must come from GBM LIVE's own pages: refuse writes sent from another website.
      const origin = request.headers.get('origin');
      if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method) && origin && origin !== url.origin) return new Response(JSON.stringify({ error: 'Request from another website refused.' }), { status: 403, headers: { 'content-type': 'application/json' } });
      const hub = env.HUB.get(env.HUB.idFromName('gbm-live'));
      return hub.fetch(request);
    }
    // gbm-live…/hilton-media: a broadcast link's own short name. Files of the app are served first, so only unknown names get here.
    if (/^\/[a-z0-9-]{3,40}\/?$/i.test(url.pathname) && !RESERVED_SLUGS.has(url.pathname.slice(1).replace(/\/$/, '').toLowerCase())) {
      const a = await env.ASSETS.fetch(request); if (a.status !== 404) return a;
      const hub = env.HUB.get(env.HUB.idFromName('gbm-live'));
      return hub.fetch(new Request(url.origin + '/api/go/' + encodeURIComponent(url.pathname.slice(1).replace(/\/$/, '').toLowerCase()), { headers: request.headers, redirect: 'manual' }));
    }
    return env.ASSETS.fetch(request);
  }
};
const RESERVED_SLUGS = new Set(['tv', 'go', 'api', 'about', 'player', 'index', 'vendor', 'media', 'logo', 'admin', 'login', 'setup', 'share', 'shares', 'dashboard', 'gbm', 'gbm-live', 'help', 'static', 'assets']);

/* ---------------- roles ---------------- */
export const ROLE_NAMES = { SUPER_ADMIN: 'Super Admin', BROADCAST_ADMIN: 'Broadcast Admin', HR_ADMIN: 'HR Admin', VIEWER: 'Viewer' };
export const DEFAULT_ROLE_PERMS = {
  SUPER_ADMIN: ['content.edit', 'content.hr', 'content.approve', 'content.delete', 'broadcast.breaking', 'screens.manage', 'settings.manage', 'users.manage', 'publish.timeline', 'publish.all'],
  BROADCAST_ADMIN: ['content.edit', 'content.hr', 'content.approve', 'content.delete', 'broadcast.breaking', 'screens.manage', 'publish.timeline'],
  HR_ADMIN: ['content.hr'],
  VIEWER: []
};
export const HR_CATEGORIES = ['joiner', 'birthday'];
const ALL_PERMS = [...new Set(Object.values(DEFAULT_ROLE_PERMS).flat())];
// Super Admins always keep these, so nobody can lock the organisation out.
const SUPER_LOCKED = ['users.manage', 'settings.manage', 'publish.all'];

// Built-in roles plus the custom roles a Super Admin created (settings.customRoles).
export function roleNames(settings) {
  const out = Object.assign({}, ROLE_NAMES);
  for (const [k, r] of Object.entries((settings && settings.customRoles) || {})) if (/^CUSTOM_[A-Z0-9_]{1,40}$/.test(k) && r && r.name) out[k] = String(r.name).slice(0, 40);
  return out;
}
export function permsFor(role, settings) {
  const custom = settings && settings.rolePerms && settings.rolePerms[role];
  let list = Array.isArray(custom) ? custom.filter(p => ALL_PERMS.includes(p)) : (DEFAULT_ROLE_PERMS[role] || []);
  if (role === 'SUPER_ADMIN') list = [...new Set([...list, ...SUPER_LOCKED])];
  return list;
}

/* ---------------- helpers ---------------- */
const enc = new TextEncoder();
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
const randHex = n => hex(crypto.getRandomValues(new Uint8Array(n)));
const sha256 = async s => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
async function pbkdf2(password, saltHex) {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const salt = new Uint8Array(saltHex.match(/../g).map(h => parseInt(h, 16)));
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 100000 }, key, 256));
}
function safeEqual(a, b) {
  a = String(a); b = String(b); let d = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) d |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return d === 0;
}
// Readable one-time passwords: no look-alike characters.
function tempPassword() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  const r = crypto.getRandomValues(new Uint8Array(12)); let s = '';
  for (let i = 0; i < 12; i++) { s += A[r[i] % A.length]; if (i === 3 || i === 7) s += '-'; }
  return s;
}
const SEC_HEADERS = { 'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin', 'strict-transport-security': 'max-age=31536000', 'x-frame-options': 'DENY' };
const json = (data, status = 200, headers = {}) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...SEC_HEADERS, ...headers } });
const fail = (status, error) => json({ error }, status);
const normUser = u => String(u || '').trim().toLowerCase();
const validUsername = u => /^[a-z0-9._-]{3,40}$/.test(u);
const passwordProblem = p => {
  p = String(p || '');
  if (p.length < 10) return 'Use at least 10 characters.';
  if (!/[a-z]/i.test(p) || !/[0-9]/.test(p)) return 'Use letters and at least one number.';
  return null;
};
function cookie(name, value, maxAge) {
  return `${name}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}
function readCookie(req, name) {
  const m = (req.headers.get('cookie') || '').match(new RegExp('(?:^|;\\s*)' + name + '=([a-f0-9]{64})'));
  return m ? m[1] : null;
}
const DASH_COOKIE = 'gbm_dash', TV_COOKIE = 'gbm_tv';
const DASH_TTL = 12 * 3600, TV_TTL = 180 * 24 * 3600;
const CHUNK = 1024 * 1024, MAX_MEDIA = 60 * 1024 * 1024, MAX_BIG = 300 * 1024 * 1024, PART = 4 * CHUNK;
const MEDIA_TYPES = /^(image\/(png|jpeg|webp|svg\+xml)|video\/(mp4|webm|quicktime)|audio\/(mpeg|mp4|x-m4a|aac|ogg|wav|x-wav))$/;
// A plain-words name for the device a browser runs on, from its user-agent.
export function describeUA(ua) {
  ua = String(ua || ''); if (!ua) return { type: 'other', label: 'Unknown device' };
  const br = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Firefox\//.test(ua) ? 'Firefox' : /Silk\//.test(ua) ? 'Silk' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'browser';
  let type = 'computer', os = 'Computer';
  if (/Android/.test(ua) && /(\bTV\b|AFT[A-Z]|BRAVIA|GoogleTV|Android TV|AndroidTV|SMART-TV|Chromecast|MiTV|; [A-Z0-9-]*TV[ ;)])/i.test(ua)) { type = 'tv'; os = 'Android TV'; }
  else if (/SMART-TV|SmartTV|Tizen|Web0S|webOS|HbbTV|NetCast/i.test(ua)) { type = 'tv'; os = 'Smart TV'; }
  else if (/iPhone|iPod/.test(ua)) { type = 'phone'; os = 'iPhone'; }
  else if (/iPad/.test(ua)) { type = 'tablet'; os = 'iPad'; }
  else if (/Android/.test(ua)) { type = /Mobile/.test(ua) ? 'phone' : 'tablet'; os = type === 'phone' ? 'Android phone' : 'Android tablet'; }
  else if (/Windows/.test(ua)) os = 'Windows computer';
  else if (/Macintosh|Mac OS X/.test(ua)) os = 'Mac';
  else if (/CrOS/.test(ua)) os = 'Chromebook';
  else if (/Linux/.test(ua)) os = 'Linux computer';
  else { type = 'other'; os = 'Device'; }
  return { type, label: `${os} · ${br}` };
}
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/* ---------------- the hub ---------------- */
export class Hub extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env); this.env = env; this.live = {};
    // Keep-alive pings are answered without waking the Durable Object, which keeps it inside the free plan.
    try { ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('{"t":"ping"}', '{"t":"pong"}')); } catch (e) {}
  }

  async fetch(req) {
    const url = new URL(req.url); const path = url.pathname.replace(/^\/api/, ''); const m = req.method;
    try {
      if (!this.migrated) { await this.migrateTimelines(); this.migrated = true; }
      if (path === '/health') return json({ ok: true, server: true });
      if (path === '/ws') return this.ws(req, url);
      if (path === '/setup' && m === 'GET') return json({ needsSetup: !(await this.ctx.storage.get('users') || []).length, codeConfigured: !!this.env.ADMIN_SETUP_CODE });
      if (path === '/setup' && m === 'POST') return this.setup(req);
      if (path === '/login' && m === 'POST') return this.login(req);
      if (path === '/logout' && m === 'POST') return this.logout(req, url);
      if (path.startsWith('/media/') && m === 'GET') return this.mediaGet(req, path.slice(7), url);
      if (path === '/share/feed' && m === 'GET') return this.shareFeed(url, req);
      if (path.startsWith('/go/') && m === 'GET') return this.goShort(decodeURIComponent(path.slice(4)), req, url);
      if (path === '/share/paircode' && m === 'POST') return this.pairCode(req);
      if (path === '/share/pair' && m === 'GET') return this.pairPoll(url);

      const kind = url.searchParams.get('as') === 'tv' || req.headers.get('x-gbm-client') === 'tv' ? 'tv' : 'dash';
      const ses = await this.session(req, kind);
      if (!ses) return fail(401, 'Please sign in.');
      const { user, sess, tokenHash } = ses;

      if (path === '/me' && m === 'GET') return json({ user: this.pub(user), perms: permsFor(user.role, (await this.getState()).data.settings), kind: sess.kind, device: sess.deviceId || null, roles: roleNames((await this.getState()).data.settings) });
      if (path === '/password' && m === 'POST') return this.changePassword(req, user, tokenHash);
      if (user.mustChange) return fail(403, 'Change your temporary password first.');

      if (sess.kind === 'tv') {
        if (path === '/tv/feed' && m === 'GET') return this.tvFeed(user, sess);
        if (path === '/tv/timeline' && m === 'POST') return this.tvChooseTimeline(req, user, sess, tokenHash);
        if (path === '/media' && m === 'GET') return fail(405, 'Not allowed');
        return fail(403, 'TVs can only read their broadcast.');
      }
      const st = await this.getState(); const perms = permsFor(user.role, st.data.settings); const can = p => perms.includes(p);

      if (path === '/state' && m === 'GET') return json({ version: st.version, state: Object.assign({}, st.data, { screens: await this.tvList() }), published: await this.publishedSummary() });
      if (path === '/preview/timeline' && m === 'GET') return this.testFeed(url.searchParams.get('id'), url.searchParams.get('concept'), url.searchParams.get('lang'));
      if (path === '/preview/feed' && m === 'GET') { const id = url.searchParams.get('device'); const tvs = (await this.ctx.storage.get('tvs')) || {}; if (!tvs[id]) return fail(404, 'No such TV.'); const owner = (await this.users()).find(u => u.id === tvs[id].userId) || user; return this.tvFeed(owner, { deviceId: id }); }
      if (path === '/state' && m === 'PUT') return this.putState(req, user, perms, st);
      if (path === '/publish' && m === 'POST') return this.publish(req, user, perms, st);
      if (path === '/shares' || path.startsWith('/shares/')) {
        if (!can('screens.manage')) return fail(403, 'Your role cannot manage broadcast links.');
        if (path === '/shares' && m === 'GET') return json({ shares: await this.shareList() });
        if (path === '/shares' && m === 'POST') return this.shareCreate(req, user, st);
        const sm = path.match(/^\/shares\/(sh_[a-f0-9]{12})$/);
        if (sm && m === 'DELETE') return this.shareRevoke(user, sm[1]);
        const pm = path.match(/^\/shares\/(sh_[a-f0-9]{12})\/pair$/);
        if (pm && m === 'POST') return this.pairBind(req, user, pm[1]);
      }
      if (path === '/media' || path.startsWith('/media/upload')) { if (!can('content.edit') && !can('content.hr') && !can('settings.manage')) return fail(403, 'Your role cannot upload media.'); }
      if (path === '/media' && m === 'POST') return this.mediaPut(req, user);
      if (path === '/media/upload' && m === 'POST') return this.uploadStart(req, user);
      const upm = path.match(/^\/media\/upload\/(md_[a-f0-9]{16})(\/done)?$/);
      if (upm && m === 'PUT' && !upm[2]) return this.uploadPart(req, user, upm[1], +url.searchParams.get('part'));
      if (upm && m === 'POST' && upm[2]) return this.uploadDone(user, upm[1]);
      if (path === '/about-page' && m === 'GET') {
        if (!can('users.manage')) return fail(403, 'Super Admins only.');
        return new Response(ABOUT_HTML, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', ...SEC_HEADERS, 'x-frame-options': 'DENY', 'x-robots-tag': 'noindex, nofollow',
          'content-security-policy': "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'" } });
      }
      if (path === '/about-stats' && m === 'GET') { if (!can('users.manage')) return fail(403, 'Super Admins only.'); return this.aboutStats(st); }
      if (path === '/sessions' && m === 'GET') { if (!can('users.manage')) return fail(403, 'Only Super Admins see who is signed in.'); return json({ sessions: await this.sessionList(tokenHash) }); }
      const ssm = path.match(/^\/sessions\/([a-f0-9]{16})$/);
      if (ssm && m === 'PATCH') { if (!can('users.manage')) return fail(403, 'Only Super Admins can rename devices.'); return this.sessionName(req, user, ssm[1]); }
      if (ssm && m === 'DELETE') { if (!can('users.manage')) return fail(403, 'Only Super Admins can sign people out.'); return this.sessionDrop(user, ssm[1], tokenHash); }
      if (path === '/users' && m === 'GET' && !can('users.manage')) return fail(403, 'Only Super Admins manage users.');
      if (path === '/users' && m === 'GET') return json({ users: (await this.users()).map(u => this.pub(u)), roles: roleNames(st.data.settings), defaults: DEFAULT_ROLE_PERMS, hrCategories: HR_CATEGORIES });
      if (path === '/users' && m === 'POST') { if (!can('users.manage')) return fail(403, 'Only Super Admins manage users.'); return this.createUser(req, user); }
      const um = path.match(/^\/users\/([a-z0-9_]+)(\/reset)?$/);
      if (um && m === 'PATCH') { if (!can('users.manage')) return fail(403, 'Only Super Admins manage users.'); return this.updateUser(req, user, um[1]); }
      if (um && !um[2] && m === 'DELETE') { if (!can('users.manage')) return fail(403, 'Only Super Admins manage users.'); return this.deleteUser(user, um[1]); }
      if (um && um[2] && m === 'POST') { if (!can('users.manage')) return fail(403, 'Only Super Admins manage users.'); return this.resetUser(user, um[1]); }
      if (path === '/tvs' && m === 'GET') return json({ tvs: await this.tvList() });
      const tm = path.match(/^\/tvs\/([a-z0-9-]+)(\/signout)?$/);
      if (tm && tm[2] && m === 'POST') { if (!can('screens.manage')) return fail(403, 'Your role cannot manage TVs.'); return this.tvSignOut(user, tm[1]); }
      if (tm && m === 'PATCH') { if (!can('screens.manage')) return fail(403, 'Your role cannot manage TVs.'); return this.tvUpdate(req, user, tm[1]); }
      return fail(404, 'Not found');
    } catch (e) {
      console.error(e && e.stack || e);
      return fail(500, 'Something went wrong on the server.');
    }
  }

  /* ----- accounts ----- */
  async users() { return (await this.ctx.storage.get('users')) || []; }
  pub(u) { return { id: u.id, name: u.name, username: u.username, role: u.role, active: u.active !== false, timelines: u.timelines || [], createdAt: u.createdAt, lastSignIn: u.lastSignIn || null, mustChange: !!u.mustChange }; }
  async audit(who, msg) {
    const st = await this.getState(); const a = st.data.audit || [];
    a.unshift({ at: new Date().toISOString(), who: who ? `${who.name} · ${roleNames(st.data.settings)[who.role] || who.role}` : 'System', msg });
    st.data.audit = a.slice(0, 500); st.version++; await this.ctx.storage.put('state', st); this.notify({ t: 'state', version: st.version });
  }

  async setup(req) {
    const b = await req.json().catch(() => ({}));
    if ((await this.users()).length) return fail(409, 'GBM LIVE is already set up. Sign in instead.');
    if (!this.env.ADMIN_SETUP_CODE) return fail(503, 'The setup code has not been added in Cloudflare yet.');
    if (!(await this.throttle('setup'))) return fail(429, 'Too many attempts. Wait 15 minutes.');
    if (!safeEqual(String(b.code || '').trim(), String(this.env.ADMIN_SETUP_CODE).trim())) { await this.failed('setup'); return fail(403, 'That setup code is not correct.'); }
    const username = normUser(b.username);
    if (!validUsername(username)) return fail(400, 'Usernames use 3 to 40 letters, numbers, dots, dashes or underscores.');
    const pp = passwordProblem(b.password); if (pp) return fail(400, pp);
    if (!String(b.name || '').trim()) return fail(400, 'Enter your name.');
    const user = { id: 'u_' + randHex(6), name: String(b.name).trim().slice(0, 80), username, role: 'SUPER_ADMIN', active: true, timelines: [], createdAt: new Date().toISOString() };
    await this.setPassword(user, b.password);
    await this.ctx.storage.put('users', [user]);
    await this.audit(user, 'Set up GBM LIVE and created the first Super Admin account');
    return this.startSession(user, 'dash', null, req);
  }

  async setPassword(user, password) {
    const salt = randHex(16);
    await this.ctx.storage.put('cred:' + user.username, { userId: user.id, salt, hash: await pbkdf2(password, salt) });
  }

  async throttle(key, max) { const f = await this.ctx.storage.get('fail:' + key); return !(f && f.n >= (max || 5) && f.until > Date.now()); }
  async failed(key) {
    const f = (await this.ctx.storage.get('fail:' + key)) || { n: 0, until: 0 };
    if (f.until < Date.now()) f.n = 0;
    f.n++; f.until = Date.now() + 15 * 60e3; await this.ctx.storage.put('fail:' + key, f);
  }

  async login(req) {
    const b = await req.json().catch(() => ({}));
    const username = normUser(b.username); const kind = b.kind === 'tv' ? 'tv' : 'dash';
    const generic = 'Username or password is not correct.';
    if (!username || !b.password) return fail(400, 'Enter your username and password.');
    const ipKey = 'ip:' + String(req.headers.get('cf-connecting-ip') || 'local').slice(0, 45);
    if (!(await this.throttle(username))) return fail(429, 'Too many attempts. This account is locked for 15 minutes.');
    if (!(await this.throttle(ipKey, 20))) return fail(429, 'Too many wrong sign-ins from this network. Wait 15 minutes.');
    const cred = await this.ctx.storage.get('cred:' + username);
    if (!cred) { await pbkdf2(String(b.password), randHex(16)); await this.failed(username); await this.failed(ipKey); return fail(401, generic); }
    if (!safeEqual(await pbkdf2(String(b.password), cred.salt), cred.hash)) { await this.failed(username); await this.failed(ipKey); return fail(401, generic); }
    const users = await this.users(); const user = users.find(u => u.id === cred.userId);
    if (!user || user.active === false) return fail(403, 'This account is deactivated. Contact a Super Admin.');
    await this.ctx.storage.delete('fail:' + username);
    user.lastSignIn = new Date().toISOString(); await this.ctx.storage.put('users', users);
    if (kind === 'tv') {
      const dev = b.device || {};
      const deviceId = /^[a-z0-9-]{8,64}$/.test(dev.id || '') ? dev.id : 'tv-' + randHex(8);
      const tvs = (await this.ctx.storage.get('tvs')) || {};
      const timelines = user.timelines && user.timelines.length ? user.timelines : null;
      const old = tvs[deviceId] || {};
      tvs[deviceId] = { id: deviceId, name: String(dev.name || old.name || 'Office TV').slice(0, 60), location: String(dev.location || old.location || '').slice(0, 60), userId: user.id, userName: user.name,
        timeline: (timelines && (timelines.includes(old.timeline) ? old.timeline : timelines[0])) || old.timeline || 'main', concept: old.concept || 'network', lang: old.lang || 'en', signedInAt: new Date().toISOString(), lastSeen: Date.now(), signedIn: true };
      await this.ctx.storage.put('tvs', tvs);
      await this.audit(user, `Signed in a TV: ${tvs[deviceId].name}${tvs[deviceId].location ? ' (' + tvs[deviceId].location + ')' : ''}`);
      this.notify({ t: 'tvs' });
      return this.startSession(user, 'tv', deviceId, req);
    }
    const dv = b.device || {}; const devName = String(dv.name || '').trim().slice(0, 60), devLoc = String(dv.location || '').trim().slice(0, 60);
    await this.audit(user, 'Signed in' + (devName ? ` on ${devName}${devLoc ? ' (' + devLoc + ')' : ''}` : ''));
    return this.startSession(user, 'dash', null, req, { devName, devLoc });
  }

  async startSession(user, kind, deviceId, req, extra) {
    const token = randHex(32); const ttl = kind === 'tv' ? TV_TTL : DASH_TTL;
    const ua = req ? String(req.headers.get('user-agent') || '').slice(0, 300) : '';
    await this.ctx.storage.put('sess:' + await sha256(token), { userId: user.id, kind, deviceId: deviceId || null, exp: Date.now() + ttl * 1000, created: new Date().toISOString(), ua, devName: (extra && extra.devName) || '', devLoc: (extra && extra.devLoc) || '' });
    return json({ ok: true, user: this.pub(user), device: deviceId || null }, 200, { 'set-cookie': cookie(kind === 'tv' ? TV_COOKIE : DASH_COOKIE, token, ttl) });
  }

  async session(req, kind) {
    const token = readCookie(req, kind === 'tv' ? TV_COOKIE : DASH_COOKIE); if (!token) return null;
    const tokenHash = await sha256(token); const sess = await this.ctx.storage.get('sess:' + tokenHash);
    if (!sess || sess.exp < Date.now() || sess.kind !== kind) return null;
    const user = (await this.users()).find(u => u.id === sess.userId);
    if (!user || user.active === false) return null;
    if (kind === 'tv') { const tvs = (await this.ctx.storage.get('tvs')) || {}; if (!tvs[sess.deviceId] || !tvs[sess.deviceId].signedIn) return null; }
    this.live['s:' + tokenHash.slice(0, 16)] = Date.now();
    return { user, sess, tokenHash };
  }

  async logout(req, url) {
    const kind = url.searchParams.get('as') === 'tv' ? 'tv' : 'dash';
    const ses = await this.session(req, kind);
    if (ses) {
      await this.ctx.storage.delete('sess:' + ses.tokenHash);
      if (kind === 'tv') { const tvs = (await this.ctx.storage.get('tvs')) || {}; if (tvs[ses.sess.deviceId]) { tvs[ses.sess.deviceId].signedIn = false; await this.ctx.storage.put('tvs', tvs); this.notify({ t: 'tvs' }); } }
      await this.audit(ses.user, kind === 'tv' ? 'Signed out a TV' : 'Signed out');
    }
    return json({ ok: true }, 200, { 'set-cookie': cookie(kind === 'tv' ? TV_COOKIE : DASH_COOKIE, '', 0) });
  }

  async changePassword(req, user, tokenHash) {
    const b = await req.json().catch(() => ({}));
    const cred = await this.ctx.storage.get('cred:' + user.username);
    if (!cred || !safeEqual(await pbkdf2(String(b.current || ''), cred.salt), cred.hash)) return fail(403, 'Your current password is not correct.');
    const pp = passwordProblem(b.password); if (pp) return fail(400, pp);
    if (b.password === b.current) return fail(400, 'Choose a password different from the current one.');
    await this.setPassword(user, b.password);
    const users = await this.users(); const u = users.find(x => x.id === user.id); u.mustChange = false; await this.ctx.storage.put('users', users);
    // sign out every other session of this person
    const all = await this.ctx.storage.list({ prefix: 'sess:' });
    for (const [k, s] of all) if (s.userId === user.id && k !== 'sess:' + tokenHash) await this.ctx.storage.delete(k);
    await this.audit(user, 'Changed their password');
    return json({ ok: true });
  }

  async createUser(req, admin) {
    const b = await req.json().catch(() => ({}));
    const username = normUser(b.username); const users = await this.users();
    if (!String(b.name || '').trim()) return fail(400, 'Enter a name.');
    if (!validUsername(username)) return fail(400, 'Usernames use 3 to 40 letters, numbers, dots, dashes or underscores.');
    if (users.some(u => u.username === username)) return fail(409, 'That username is taken.');
    const names = roleNames((await this.getState()).data.settings);
    if (!names[b.role]) return fail(400, 'Choose a role.');
    const user = { id: 'u_' + randHex(6), name: String(b.name).trim().slice(0, 80), username, role: b.role, active: true, timelines: Array.isArray(b.timelines) ? b.timelines.slice(0, 20).map(String) : [], createdAt: new Date().toISOString(), mustChange: true };
    const password = tempPassword(); await this.setPassword(user, password);
    users.push(user); await this.ctx.storage.put('users', users);
    await this.audit(admin, `Created ${names[user.role]} account “${user.username}” for ${user.name}`);
    return json({ user: this.pub(user), tempPassword: password });
  }

  async updateUser(req, admin, id) {
    const b = await req.json().catch(() => ({})); const users = await this.users(); const u = users.find(x => x.id === id);
    if (!u) return fail(404, 'No such user.');
    const supers = users.filter(x => x.role === 'SUPER_ADMIN' && x.active !== false);
    const changes = []; const names = roleNames((await this.getState()).data.settings);
    if (b.role !== undefined && b.role !== u.role) {
      if (!names[b.role]) return fail(400, 'Unknown role.');
      if (u.id === admin.id) return fail(400, 'You cannot change your own role.');
      if (u.role === 'SUPER_ADMIN' && supers.length <= 1) return fail(400, 'At least one Super Admin is required.');
      changes.push(`role ${names[u.role] || u.role} → ${names[b.role]}`); u.role = b.role;
    }
    if (b.active !== undefined && !!b.active !== (u.active !== false)) {
      if (u.id === admin.id) return fail(400, 'You cannot deactivate yourself.');
      if (!b.active && u.role === 'SUPER_ADMIN' && supers.length <= 1) return fail(400, 'At least one Super Admin is required.');
      u.active = !!b.active; changes.push(u.active ? 'reactivated' : 'deactivated');
      if (!u.active) await this.dropSessions(u.id);
    }
    if (Array.isArray(b.timelines)) { u.timelines = b.timelines.slice(0, 20).map(String); changes.push('timelines ' + (u.timelines.join(', ') || 'none')); }
    if (b.name !== undefined && String(b.name).trim()) { u.name = String(b.name).trim().slice(0, 80); }
    await this.ctx.storage.put('users', users);
    if (changes.length) await this.audit(admin, `Updated ${u.name}: ${changes.join('; ')}`);
    return json({ user: this.pub(u) });
  }

  async resetUser(admin, id) {
    const users = await this.users(); const u = users.find(x => x.id === id); if (!u) return fail(404, 'No such user.');
    const password = tempPassword(); await this.setPassword(u, password); u.mustChange = true;
    await this.ctx.storage.put('users', users); await this.dropSessions(u.id, 'dash');
    await this.ctx.storage.delete('fail:' + u.username);
    await this.audit(admin, `Reset the password for ${u.name}`);
    return json({ user: this.pub(u), tempPassword: password });
  }

  // Removes the account for good: its password, sessions, and any TVs signed in with it.
  async deleteUser(admin, id) {
    const users = await this.users(); const u = users.find(x => x.id === id); if (!u) return fail(404, 'No such user.');
    if (u.id === admin.id) return fail(400, 'You cannot delete your own account.');
    if (u.role === 'SUPER_ADMIN' && users.filter(x => x.role === 'SUPER_ADMIN' && x.active !== false && x.id !== u.id).length < 1) return fail(400, 'At least one Super Admin is required.');
    await this.ctx.storage.put('users', users.filter(x => x.id !== id));
    await this.ctx.storage.delete('cred:' + u.username); await this.ctx.storage.delete('fail:' + u.username);
    await this.dropSessions(u.id);
    const tvs = (await this.ctx.storage.get('tvs')) || {}; let tvCount = 0;
    for (const t of Object.values(tvs)) if (t.userId === u.id && t.signedIn) {
      t.signedIn = false; tvCount++;
      for (const ws of this.ctx.getWebSockets('tv')) if ((ws.deserializeAttachment() || {}).deviceId === t.id) { try { ws.send(JSON.stringify({ t: 'signedout' })); ws.close(4001, 'signed out'); } catch (e) {} }
    }
    if (tvCount) { await this.ctx.storage.put('tvs', tvs); this.notify({ t: 'tvs' }, 'dash'); }
    for (const ws of this.ctx.getWebSockets('dash')) if ((ws.deserializeAttachment() || {}).userId === u.id) { try { ws.send(JSON.stringify({ t: 'signedout' })); ws.close(4001, 'deleted'); } catch (e) {} }
    await this.audit(admin, `Deleted the account “${u.username}” (${u.name})${tvCount ? `, which signed out ${tvCount} TV${tvCount === 1 ? '' : 's'}` : ''}`);
    return json({ ok: true, tvsSignedOut: tvCount });
  }

  async dropSessions(userId, onlyKind) {
    const all = await this.ctx.storage.list({ prefix: 'sess:' });
    for (const [k, s] of all) if (s.userId === userId && (!onlyKind || s.kind === onlyKind)) await this.ctx.storage.delete(k);
  }

  /* ----- channel state ----- */
  // 2026-12-18: timelines are generic now: "General" (was "Main — everyone") and "Guest room" (was
  // "Partners & guest visitors"). The default "HR & employees" timeline is folded into General. Timelines
  // an admin renamed or created are left alone. Runs once per Durable Object.
  async migrateTimelines() {
    if (await this.ctx.storage.get('mig:timelines-v2')) return;
    const st = await this.getState(); const pls = (st.data && st.data.playlists) || [];
    const main = pls.find(p => p.id === 'main'), hr = pls.find(p => p.id === 'hr' && p.name === 'HR & employees'), guest = pls.find(p => p.id === 'partners' && p.name === 'Partners & guest visitors');
    if (main && main.name === 'Main — everyone') { main.name = 'General'; main.audience = 'all'; }
    if (guest) { guest.name = 'Guest room'; guest.audience = 'guests'; }
    if (hr && main) {
      const add = hr.items.filter(x => x !== 'open' && x !== 'close' && !main.items.includes(x)); const ci = main.items.indexOf('close');
      ci >= 0 ? main.items.splice(ci, 0, ...add) : main.items.push(...add);
      st.data.playlists = pls.filter(p => p !== hr);
      const users = await this.users(); let uc = false;
      users.forEach(u => { if ((u.timelines || []).includes('hr')) { u.timelines = [...new Set(u.timelines.map(t => t === 'hr' ? 'main' : t))]; uc = true; } });
      if (uc) await this.ctx.storage.put('users', users);
      const tvs = (await this.ctx.storage.get('tvs')) || {}; let tc = false;
      Object.values(tvs).forEach(t => { if (t.timeline === 'hr') { t.timeline = 'main'; tc = true; } });
      if (tc) await this.ctx.storage.put('tvs', tvs);
    }
    if (main || guest || hr) {
      st.version = (st.version || 0) + 1; await this.ctx.storage.put('state', st);
      const p = await this.ctx.storage.get('published');
      if (p && p.timelines) {
        if (p.timelines.main && main) p.timelines.main.name = main.name;
        if (p.timelines.partners && guest) p.timelines.partners.name = guest.name;
        if (hr && p.timelines.hr) delete p.timelines.hr;
        await this.ctx.storage.put('published', p);
      }
      await this.audit(null, 'Timelines simplified to General and Guest room');
    }
    await this.ctx.storage.put('mig:timelines-v2', true);
  }

  async getState() { return (await this.ctx.storage.get('state')) || { version: 0, data: {} }; }

  async putState(req, user, perms, st) {
    const b = await req.json().catch(() => null);
    if (!b || typeof b.state !== 'object') return fail(400, 'Bad request.');
    if (!['content.edit', 'content.hr', 'content.approve', 'content.delete', 'broadcast.breaking', 'screens.manage', 'settings.manage'].some(p => perms.includes(p))) return fail(403, 'Your role is read-only.');
    if (st.version && b.baseVersion !== st.version) return json({ error: 'Someone else changed GBM LIVE at the same time. Your view has been refreshed.', version: st.version, state: st.data }, 409);
    const next = Object.assign({}, b.state); delete next.users; delete next.audit; delete next.screens; // TVs are managed through /tvs
    const prev = st.data || {};
    const first = !(prev.announcements && prev.announcements.length); // the very first save seeds the channel
    if (!first) {
      const why = this.checkChange(prev, next, user, perms); if (why) return fail(403, why);
    } else if (!perms.includes('settings.manage')) return fail(403, 'A Super Admin must open the dashboard first.');
    const gone = Object.keys((prev.settings || {}).customRoles || {}).filter(k => !((next.settings || {}).customRoles || {})[k]);
    if (gone.length) {
      const inUse = (await this.users()).filter(u => gone.includes(u.role));
      if (inUse.length) return fail(409, `That role is still used by ${inUse.map(u => u.name).join(', ')}. Give them another role first.`);
    }
    next.audit = prev.audit || [];
    if (Array.isArray(b.auditAdd)) for (const msg of b.auditAdd.slice(0, 5)) next.audit.unshift({ at: new Date().toISOString(), who: `${user.name} · ${roleNames(prev.settings)[user.role] || user.role}`, msg: String(msg).slice(0, 200) });
    next.audit = next.audit.slice(0, 500);
    const out = { version: (st.version || 0) + 1, data: next };
    await this.ctx.storage.put('state', out);
    if (first) await this.publishAll(out.data, user, 'Initial publish');
    this.notify({ t: 'state', version: out.version });
    // the breaking-news override goes to TVs at once; everything else waits for Publish
    if (!same(prev.override, next.override)) this.notify({ t: 'feed' }, 'tv');
    return json({ version: out.version, published: await this.publishedSummary(out.data) });
  }

  // Returns a reason when this person's role does not allow the change, or null.
  checkChange(prev, next, user, perms) {
    const can = p => perms.includes(p);
    const writer = ['content.edit', 'content.hr', 'content.approve', 'content.delete', 'broadcast.breaking', 'screens.manage', 'settings.manage'].some(can);
    if (!writer) return 'Your role is read-only.';
    if (!same(prev.settings, next.settings)) {
      const a = Object.assign({}, prev.settings), z = Object.assign({}, next.settings);
      const motionOnly = same(Object.assign({}, a, { motion: 0 }), Object.assign({}, z, { motion: 0 }));
      if (!(can('settings.manage') || (motionOnly && can('content.edit')))) return 'Your role cannot change settings.';
      if ((!same(a.rolePerms, z.rolePerms) || !same(a.customRoles, z.customRoles)) && !can('users.manage')) return 'Only Super Admins change roles and permissions.';
    }
    if (!same(prev.override, next.override) && !can('broadcast.breaking')) return 'Your role cannot send breaking news.';
    if (!same(prev.screens, next.screens) && !can('screens.manage') && !can('content.edit')) return 'Your role cannot change screens.';
    if (!same(prev.ticker, next.ticker) && !can('content.edit')) return 'Your role cannot change the ticker.';
    if (!same(prev.categories, next.categories) && !can('content.edit')) return 'Your role cannot change categories.';
    // announcements
    const pa = new Map((prev.announcements || []).map(a => [a.id, a])), na = new Map((next.announcements || []).map(a => [a.id, a]));
    for (const id of new Set([...pa.keys(), ...na.keys()])) {
      const o = pa.get(id), n = na.get(id); if (same(o, n)) continue;
      if (can('content.edit')) {
        if (o && n && o.status !== n.status && ['published', 'approved', 'rejected'].includes(n.status) && o.status === 'pending' && !can('content.approve')) return 'Your role cannot approve announcements.';
        if ((n && n.deleted && !(o && o.deleted)) && !can('content.delete')) return 'Your role cannot delete announcements.';
        continue;
      }
      if (can('content.approve') && o && n && same(Object.assign({}, o, { status: 0, verified: 0, approvedBy: 0 }), Object.assign({}, n, { status: 0, verified: 0, approvedBy: 0 }))) continue;
      if (can('content.hr')) {
        const cats = [o && o.category, n && n.category].filter(Boolean);
        if (cats.every(c => HR_CATEGORIES.includes(c))) {
          if (n && ['published', 'approved'].includes(n.status) && !(o && o.status === n.status) && !can('content.approve')) return 'HR announcements are sent for approval. Use Submit for approval.';
          continue;
        }
        return 'Your role can only create New Joiner and Birthday announcements.';
      }
      return 'Your role cannot change announcements.';
    }
    // timeline move/copy requests: anyone who may change content can ask; only approvers decide
    if (!same(prev.tlRequests, next.tlRequests) && !can('content.approve')) {
      const pr = new Map((prev.tlRequests || []).map(r => [r.id, r])), nr = new Map((next.tlRequests || []).map(r => [r.id, r]));
      for (const id of new Set([...pr.keys(), ...nr.keys()])) {
        const o = pr.get(id), n = nr.get(id); if (same(o, n)) continue;
        if (!o) { if (n.status !== 'pending' || n.byId !== user.id) return 'Timeline changes are sent for approval.'; continue; }
        if (!n) { if (o.status === 'pending' && o.byId !== user.id) return 'Only an approver can close someone else’s request.'; continue; }
        return 'Only an approver can approve or reject a timeline change.';
      }
    }
    // timelines
    if (!same(prev.playlists, next.playlists) && !can('content.edit')) {
      const pp = new Map((prev.playlists || []).map(p => [p.id, p])), np = new Map((next.playlists || []).map(p => [p.id, p]));
      for (const id of new Set([...pp.keys(), ...np.keys()])) {
        const o = pp.get(id), n = np.get(id); if (same(o, n)) continue;
        if (!o || !n) return 'Your role cannot add or remove timelines.';
        if ((user.timelines || []).length && !user.timelines.includes(id)) return `You are not assigned to the “${o.name}” timeline.`;
        const changed = [...new Set([...o.items, ...n.items])].filter(x => o.items.filter(y => y === x).length !== n.items.filter(y => y === x).length);
        const nextAnns = new Map((next.announcements || []).map(a => [a.id, a]));
        const isHr = x => HR_CATEGORIES.includes((nextAnns.get(x) || pa.get(x) || {}).category);
        if (!changed.every(isHr)) return 'You can only add or remove New Joiner and Birthday items on your timelines.';
        if (!same(o.items.filter(x => !isHr(x)), n.items.filter(x => !isHr(x)))) return 'You can only move New Joiner and Birthday items.';
        if (!same(Object.assign({}, o, { items: 0 }), Object.assign({}, n, { items: 0 }))) return 'Your role cannot rename or reconfigure timelines.';
      }
    }
    for (const k of new Set([...Object.keys(prev), ...Object.keys(next)])) {
      if (['settings', 'override', 'screens', 'ticker', 'categories', 'announcements', 'playlists', 'media', 'audit', 'users', 'overrideHistory', 'version', 'tlRequests'].includes(k)) continue;
      if (!same(prev[k], next[k]) && !can('content.edit') && !can('settings.manage')) return 'Your role cannot make that change.';
    }
    return null;
  }

  /* ----- publishing: TVs play the published copy, not the working copy ----- */
  hashOf(data, pl) { return sha256(JSON.stringify([pl.items, this.snapshot(data, pl.items)])); }
  // For each timeline: when it was last published, by whom, and whether the working copy differs.
  async publishedSummary(data) {
    const p = (await this.ctx.storage.get('published')) || { timelines: {} };
    data = data || (await this.getState()).data || {};
    const timelines = {};
    for (const pl of data.playlists || []) {
      const pub = (p.timelines || {})[pl.id];
      timelines[pl.id] = { at: pub ? pub.at : null, by: pub ? pub.by : null, dirty: !pub || pub.hash !== await this.hashOf(data, pl) };
    }
    return { at: p.at || null, by: p.by || null, timelines, globalDirty: !!p.at && (!same(p.ticker, data.ticker || []) || !same(p.settings, data.settings || {})) };
  }
  snapshot(data, ids) {
    const byId = new Map((data.announcements || []).map(a => [a.id, a]));
    const out = {}; for (const id of ids) if (byId.get(id)) out[id] = byId.get(id); return out;
  }
  async publishAll(data, user, label) {
    const p = (await this.ctx.storage.get('published')) || { timelines: {}, anns: {} };
    const at = new Date().toISOString(), by = user.name;
    p.timelines = {}; p.anns = {};
    for (const pl of data.playlists || []) {
      p.timelines[pl.id] = { id: pl.id, name: pl.name, audience: pl.audience || '', items: pl.items.slice(), at, by, hash: await this.hashOf(data, pl) };
      Object.assign(p.anns, this.snapshot(data, pl.items));
    }
    p.ticker = data.ticker || []; p.settings = data.settings || {}; p.at = at; p.by = by;
    await this.ctx.storage.put('published', p);
    return p;
  }
  async publish(req, user, perms, st) {
    const b = await req.json().catch(() => ({}));
    if (b.timeline) {
      if (!perms.includes('publish.timeline') && !perms.includes('publish.all')) return fail(403, 'Your role cannot publish.');
      const pl = (st.data.playlists || []).find(x => x.id === b.timeline); if (!pl) return fail(404, 'No such timeline.');
      const p = (await this.ctx.storage.get('published')) || { timelines: {}, anns: {} };
      const at = new Date().toISOString();
      p.timelines[pl.id] = { id: pl.id, name: pl.name, audience: pl.audience || '', items: pl.items.slice(), at, by: user.name, hash: await this.hashOf(st.data, pl) };
      p.anns = Object.assign(p.anns || {}, this.snapshot(st.data, pl.items));
      // drop announcements no published timeline uses any more
      const used = new Set(Object.values(p.timelines).flatMap(t => t.items)); for (const k of Object.keys(p.anns)) if (!used.has(k)) delete p.anns[k];
      // the ticker and playback settings are shared by every timeline, so they go live too
      p.settings = st.data.settings || {}; p.ticker = st.data.ticker || [];
      await this.ctx.storage.put('published', p);
      await this.audit(user, `Published the “${pl.name}” timeline to its TVs`);
    } else {
      if (!perms.includes('publish.all')) return fail(403, 'Only Super Admins publish everything at once.');
      await this.publishAll(st.data, user);
      await this.audit(user, 'Published all changes to every TV');
    }
    this.notify({ t: 'feed' }, 'tv'); this.notify({ t: 'published' }, 'dash');
    return json({ ok: true, published: await this.publishedSummary() });
  }

  /* ----- TVs ----- */
  async tvList() {
    const tvs = (await this.ctx.storage.get('tvs')) || {};
    const live = new Set(this.ctx.getWebSockets('tv').map(ws => (ws.deserializeAttachment() || {}).deviceId));
    const users = await this.users();
    return Object.values(tvs).filter(t => t.signedIn).map(t => {
      const u = users.find(x => x.id === t.userId); const mem = this.live[t.id] || {};
      return Object.assign({}, t, mem, { saved: undefined, allowed: u && u.timelines && u.timelines.length ? u.timelines : null, username: u ? u.username : '', connected: live.has(t.id), online: live.has(t.id) });
    });
  }
  // Test player: what a TV on this timeline would play right now (the published copy), without creating a TV.
  async testFeed(id, concept, lang) {
    const p = (await this.ctx.storage.get('published')) || { timelines: {}, anns: {} };
    const st = await this.getState();
    const tl = p.timelines[id] || p.timelines[Object.keys(p.timelines)[0]];
    const items = tl ? tl.items : [];
    const look = ['network', 'studio', 'minimal'].includes(concept) ? concept : 'network';
    return json({
      server: true, tv: null,
      state: {
        announcements: items.map(x => p.anns[x]).filter(Boolean),
        playlists: tl ? [{ id: tl.id, name: tl.name, items }] : [],
        screens: [{ id: 'test', name: 'Test player', location: '', playlist: tl ? tl.id : '', concept: look, lang: ['en', 'ar', 'bi'].includes(lang) ? lang : 'en' }],
        settings: p.settings || {}, ticker: p.ticker || [], override: st.data.override || null, media: []
      },
      publishedAt: tl ? tl.at : null
    });
  }
  async tvFeed(user, sess) {
    const tvs = (await this.ctx.storage.get('tvs')) || {}; const tv = tvs[sess.deviceId];
    const p = (await this.ctx.storage.get('published')) || { timelines: {}, anns: {} };
    const st = await this.getState();
    const allowed = user.timelines && user.timelines.length ? user.timelines : Object.keys(p.timelines);
    const tl = p.timelines[tv.timeline] && allowed.includes(tv.timeline) ? p.timelines[tv.timeline] : p.timelines[allowed.find(id => p.timelines[id])];
    const items = tl ? tl.items : [];
    return json({
      server: true,
      tv: { id: tv.id, name: tv.name, location: tv.location, user: user.name, timeline: tl ? tl.id : null, choices: allowed.filter(id => p.timelines[id]).map(id => ({ id, name: p.timelines[id].name })) },
      state: {
        announcements: items.map(id => p.anns[id]).filter(Boolean),
        playlists: tl ? [{ id: tl.id, name: tl.name, items }] : [],
        screens: [{ id: tv.id, name: tv.name, location: tv.location, playlist: tl ? tl.id : '', concept: tv.concept || 'network', lang: tv.lang || 'en' }],
        settings: p.settings || {}, ticker: p.ticker || [], override: st.data.override || null, media: []
      },
      publishedAt: tl ? tl.at : null
    });
  }
  async aboutStats(st) {
    let bytes = 0, files = 0;
    for (const [, v] of await this.ctx.storage.list({ prefix: 'mmeta:' })) { bytes += v.size || 0; files++; }
    const users = await this.users(); const sess = await this.sessionList(''); const tvs = await this.tvList(); const shares = await this.shareList();
    const names = roleNames(st.data.settings); const byRole = {}; users.forEach(u => { const n = names[u.role] || u.role; byRole[n] = (byRole[n] || 0) + 1; });
    const p = (await this.ctx.storage.get('published')) || {};
    return json({ mediaBytes: bytes, mediaFiles: files, users: users.length, roles: Object.entries(byRole).map(([k, n]) => `${n} ${k}`).join(' · '),
      sessions: sess.length, online: sess.filter(x => x.online).length, tvs: tvs.length, tvsOnline: tvs.filter(t => t.online).length,
      shares: shares.filter(x => !x.expired).length, watching: shares.reduce((n, x) => n + (x.watching || 0), 0),
      announcements: (st.data.announcements || []).filter(a => a.id && a.id[0] !== '_' && !a.deleted).length, publishedAt: p.at || null });
  }
  /* ----- who is signed in, on which device ----- */
  async sessionList(myHash) {
    const all = await this.ctx.storage.list({ prefix: 'sess:' }); const users = await this.users(); const tvs = (await this.ctx.storage.get('tvs')) || {};
    const online = new Set(this.ctx.getWebSockets().map(ws => (ws.deserializeAttachment() || {}).sid).filter(Boolean));
    const out = []; const now = Date.now();
    for (const [k, x] of all) {
      if (x.exp < now) { await this.ctx.storage.delete(k); continue; }
      const u = users.find(y => y.id === x.userId); if (!u) continue;
      const sid = k.slice(5, 21); const tv = x.deviceId ? tvs[x.deviceId] : null;
      if (x.kind === 'tv' && (!tv || !tv.signedIn)) continue;
      const seen = Math.max(this.live['s:' + sid] || 0, tv && this.live[x.deviceId] ? this.live[x.deviceId].lastSeen || 0 : 0, tv ? tv.lastSeen || 0 : 0);
      out.push({ sid, kind: x.kind, timeline: tv ? tv.timeline : null, allowed: u.timelines && u.timelines.length ? u.timelines : null, userId: u.id, name: u.name, username: u.username, role: u.role, created: x.created || (tv && tv.signedInAt) || null,
        lastActive: seen || null, online: online.has(sid), device: describeUA(x.ua), tvName: tv ? tv.name : (x.devName || ''), tvLocation: tv ? tv.location : (x.devLoc || ''), me: sid === String(myHash || '').slice(0, 16) });
    }
    // Screens playing a broadcast link have no account; list them too, so every screen is in one place.
    for (const sh of await this.shareList()) for (const [vid, v] of Object.entries((this.live['share:' + sh.id] || {}).viewers || {})) {
      if (now - v.at > 70e3 || sh.expired) continue;
      out.push({ sid: 'lk_' + vid, kind: 'link', timeline: sh.timeline, allowed: null, userId: 'link:' + sh.id, name: 'Broadcast link · ' + sh.name, username: 'no account', role: '', created: null, lastActive: v.at, online: true, device: v.device, tvName: '', tvLocation: '', me: false });
    }
    return out.sort((a, b) => (b.online - a.online) || ((b.lastActive || 0) - (a.lastActive || 0)));
  }
  async sessionName(req, admin, sid) {
    const b = await req.json().catch(() => ({})); const name = String(b.name || '').trim().slice(0, 60), loc = String(b.location || '').trim().slice(0, 60);
    const hit = [...(await this.ctx.storage.list({ prefix: 'sess:' + sid }))][0]; if (!hit) return fail(404, 'That sign-in has already ended.');
    const [k, x] = hit;
    if (x.kind === 'tv' && x.deviceId) { const tvs = (await this.ctx.storage.get('tvs')) || {}; const t = tvs[x.deviceId]; if (t) { t.name = name || t.name; t.location = loc; await this.ctx.storage.put('tvs', tvs); this.notify({ t: 'tvs' }, 'dash'); } }
    else { x.devName = name; x.devLoc = loc; await this.ctx.storage.put(k, x); }
    await this.audit(admin, `Named a signed-in device “${name || 'no name'}”${loc ? ' (' + loc + ')' : ''}`);
    return json({ ok: true });
  }
  async sessionDrop(admin, sid, myHash) {
    if (sid === String(myHash || '').slice(0, 16)) return fail(400, 'This is your own sign-in. Use Sign out at the top instead.');
    const all = await this.ctx.storage.list({ prefix: 'sess:' + sid }); const hit = [...all][0]; if (!hit) return fail(404, 'That sign-in has already ended.');
    const [k, x] = hit; const u = (await this.users()).find(y => y.id === x.userId);
    await this.ctx.storage.delete(k);
    if (x.kind === 'tv' && x.deviceId) { const tvs = (await this.ctx.storage.get('tvs')) || {}; if (tvs[x.deviceId]) { tvs[x.deviceId].signedIn = false; await this.ctx.storage.put('tvs', tvs); } this.notify({ t: 'tvs' }, 'dash'); }
    for (const ws of this.ctx.getWebSockets()) if ((ws.deserializeAttachment() || {}).sid === sid) { try { ws.send(JSON.stringify({ t: 'signedout' })); ws.close(4001, 'signed out'); } catch (e) {} }
    await this.audit(admin, `Signed out ${u ? u.name : 'a user'} on ${describeUA(x.ua).label}${x.kind === 'tv' ? ' (TV player)' : ' (dashboard)'}`);
    return json({ ok: true });
  }

  /* ----- broadcast links: watch one published timeline without signing in ----- */
  // Short, readable address: the name plus 4 random characters (hard to guess, easy to type on a TV remote)
  makeSlug(name, sh) {
    const base = String(name || 'gbm').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24) || 'gbm';
    const A = 'abcdefghjkmnpqrstuvwxyz23456789'; const taken = new Set(Object.values(sh).map(x => x.slug));
    for (;;) { const r = crypto.getRandomValues(new Uint8Array(4)); const s = base + '-' + [...r].map(v => A[v % A.length]).join(''); if (!taken.has(s)) return s; }
  }
  async shareList() {
    const sh = (await this.ctx.storage.get('shares')) || {};
    let add = false; for (const x of Object.values(sh)) if (!x.revoked && !x.slug) { x.slug = this.makeSlug(x.name, sh); add = true; } // older links get a short address too
    if (add) await this.ctx.storage.put('shares', sh);
    const now = Date.now();
    const out = [];
    for (const x of Object.values(sh).filter(x => !x.revoked)) { const L = this.live['share:' + x.id] || {}; if (!L.seen) L.seen = (await this.ctx.storage.get('seen:' + x.id)) || {}; this.live['share:' + x.id] = L; }
    return Object.values(sh).filter(x => !x.revoked).map(x => { const L = this.live['share:' + x.id] || {}; const vs = Object.entries(L.viewers || {}).filter(([, v]) => now - v.at < 70e3).map(([k, v]) => Object.assign({ vid: k }, v));
      const sn = Object.entries(L.seen || {}).map(([k, v]) => Object.assign({ vid: k, online: vs.some(w => w.vid === k) }, v)).sort((a, b) => b.last - a.last);
      const byType = arr => arr.reduce((o, v) => (o[v.type] = (o[v.type] || 0) + 1, o), {});
      return Object.assign({}, x, { lastSeen: L.at || x.lastSeen || null, expired: !!(x.expires && Date.parse(x.expires) < now), upcoming: !!(x.start && Date.parse(x.start) > now), watching: vs.length, viewers: vs.map(v => ({ device: v.device, at: v.at })), nowByType: byType(vs.map(v => v.device)), seenTotal: sn.length, seenByType: byType(sn), devices: sn.slice(0, 100) }); });
  }
  async shareCreate(req, user, st) {
    const b = await req.json().catch(() => ({}));
    const pl = (st.data.playlists || []).find(x => x.id === b.timeline); if (!pl) return fail(404, 'No such timeline.');
    const days = [1, 7, 30, 90, 365].includes(+b.days) ? +b.days : 30; const now = Date.now();
    // Optional validity window: starts (default now) and ends (default the chosen number of days), at most a year ahead
    const t0 = b.start ? Date.parse(b.start) : now, t1 = b.end ? Date.parse(b.end) : Math.max(t0, now) + days * 864e5;
    if (!isFinite(t0) || !isFinite(t1)) return fail(400, 'Enter a valid start and end date.');
    if (t1 <= now + 60e3) return fail(400, 'The end time must be in the future.');
    if (t1 <= t0) return fail(400, 'The end time must be after the start time.');
    if (t1 > now + 366 * 864e5) return fail(400, 'A link can stay valid for one year at most.');
    const sh = (await this.ctx.storage.get('shares')) || {};
    if (Object.values(sh).filter(x => !x.revoked).length >= 50) return fail(400, 'Turn off some old links first (50 at most).');
    const id = 'sh_' + hex(crypto.getRandomValues(new Uint8Array(6))), key = hex(crypto.getRandomValues(new Uint8Array(24)));
    let slug;
    if (b.short) { // the admin's own short name, used exactly as typed: easy to type, but also easy to guess
      slug = String(b.short).trim().toLowerCase();
      if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || slug.length < 3 || slug.length > 40) return fail(400, 'Short address: 3 to 40 letters, numbers and single dashes, like hilton-media.');
      if (RESERVED_SLUGS.has(slug)) return fail(400, `“${slug}” is used by GBM LIVE itself. Choose another short address.`);
      if (Object.values(sh).some(x => !x.revoked && x.slug === slug)) return fail(409, `The short address “${slug}” is already used by another link. Choose another, or turn that link off first.`);
    } else slug = this.makeSlug(b.name || pl.name, sh);
    sh[id] = { id, key, timeline: pl.id, name: String(b.name || pl.name).trim().slice(0, 60) || pl.name, concept: ['network', 'studio', 'minimal'].includes(b.concept) ? b.concept : 'network', lang: ['en', 'ar', 'bi'].includes(b.lang) ? b.lang : 'en', created: new Date().toISOString(), by: user.name, slug, start: t0 > now ? new Date(t0).toISOString() : null, expires: new Date(t1).toISOString() };
    await this.ctx.storage.put('shares', sh);
    await this.audit(user, `Made a broadcast link “${sh[id].name}” for the “${pl.name}” timeline, valid ${sh[id].start ? 'from ' + sh[id].start + ' ' : ''}until ${sh[id].expires}`);
    return json({ share: sh[id] });
  }
  async shareRevoke(user, id) {
    const sh = (await this.ctx.storage.get('shares')) || {}; if (!sh[id]) return fail(404, 'No such link.');
    sh[id].revoked = new Date().toISOString(); sh[id].key = null; await this.ctx.storage.put('shares', sh); await this.ctx.storage.delete('seen:' + id);
    await this.audit(user, `Turned off the broadcast link “${sh[id].name}”`);
    return json({ ok: true });
  }
  async goShort(slug, req, url) {
    const ip = 'go:' + String(req.headers.get('cf-connecting-ip') || 'local').slice(0, 45);
    const page = (msg, st) => new Response(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>GBM LIVE</title><body style="background:#06142B;color:#fff;font:24px system-ui;display:grid;place-items:center;min-height:90vh;text-align:center"><p>${msg}</p></body>`, { status: st, headers: { 'content-type': 'text/html; charset=utf-8', 'x-robots-tag': 'noindex', ...SEC_HEADERS } });
    if (!(await this.throttle(ip, 20))) return page('Too many wrong addresses from this network. Wait 15 minutes.', 429);
    const sh = (await this.ctx.storage.get('shares')) || {};
    const x = /^[a-z0-9-]{3,40}$/.test(slug) ? Object.values(sh).find(v => v.slug === slug && v.key && !v.revoked) : null;
    if (!x) { await this.failed(ip); return page('This address does not exist or the link was turned off. Check the spelling, or ask a GBM LIVE admin.', 404); }
    return new Response(null, { status: 302, headers: { location: url.origin + '/player.html?share=' + x.key + '&fs', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
  }
  // TV code: the TV asks for a 6-digit code and waits; an admin types it in the dashboard and picks the link
  async pairCode(req) {
    const ip = 'pc:' + String(req.headers.get('cf-connecting-ip') || 'local').slice(0, 45);
    if (!(await this.throttle(ip, 40))) return fail(429, 'Too many codes from this network. Wait 15 minutes.');
    await this.failed(ip); // counts codes per network
    let code; for (let i = 0; i < 20; i++) { code = String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000)); const o = await this.ctx.storage.get('pair:' + code); if (!o || o.exp < Date.now()) break; }
    const secret = hex(crypto.getRandomValues(new Uint8Array(16))); const exp = Date.now() + 10 * 60e3;
    await this.ctx.storage.put('pair:' + code, { secret, exp, key: null });
    return json({ code, secret, exp });
  }
  async pairPoll(url) {
    const code = String(url.searchParams.get('code') || ''), s = String(url.searchParams.get('s') || '');
    if (!/^\d{6}$/.test(code)) return fail(400, 'Bad code.');
    const o = await this.ctx.storage.get('pair:' + code);
    if (!o || o.exp < Date.now()) return fail(404, 'This code has expired.');
    if (!safeEqual(o.secret, s)) return fail(403, 'Wrong code.');
    if (!o.key) return json({ waiting: true, exp: o.exp });
    await this.ctx.storage.delete('pair:' + code);
    return json({ key: o.key, name: o.name });
  }
  async pairBind(req, user, id) {
    const b = await req.json().catch(() => ({})); const code = String(b.code || '').replace(/\D/g, '');
    if (!(await this.throttle('bind:' + user.id, 10))) return fail(429, 'Too many wrong codes. Wait 15 minutes.');
    const o = /^\d{6}$/.test(code) ? await this.ctx.storage.get('pair:' + code) : null;
    if (!o || o.exp < Date.now() || o.key) { await this.failed('bind:' + user.id); return fail(404, 'That code is wrong or has expired. Check the number on the TV.'); }
    const sh = (await this.ctx.storage.get('shares')) || {}; const x = sh[id];
    if (!x || x.revoked || !x.key || (x.expires && Date.parse(x.expires) < Date.now())) return fail(404, 'This link is turned off or has expired.');
    o.key = x.key; o.name = x.name; await this.ctx.storage.put('pair:' + code, o);
    await this.audit(user, `Connected a TV to the broadcast link “${x.name}” with a code`);
    return json({ ok: true });
  }
  async shareByKey(k) {
    if (!k || !/^[a-f0-9]{48}$/.test(k)) return null;
    const sh = (await this.ctx.storage.get('shares')) || {};
    const x = Object.values(sh).find(v => v.key && safeEqual(v.key, k));
    if (!x || x.revoked || (x.expires && Date.parse(x.expires) < Date.now())) return null;
    return x;
  }
  async shareState(x) {
    const p = (await this.ctx.storage.get('published')) || { timelines: {}, anns: {} };
    const tl = p.timelines[x.timeline]; if (!tl) return null;
    const st = await this.getState(); const items = tl.items;
    return {
      tv: { id: 'share_' + x.id, name: x.name, location: '', user: 'Broadcast link', timeline: tl.id, choices: [] },
      state: {
        announcements: items.map(id => p.anns[id]).filter(Boolean),
        playlists: [{ id: tl.id, name: tl.name, items }],
        screens: [{ id: 'share_' + x.id, name: x.name, location: '', playlist: tl.id, concept: x.concept || 'network', lang: x.lang || 'en' }],
        settings: p.settings || {}, ticker: p.ticker || [], override: st.data.override || null, media: []
      },
      publishedAt: tl.at
    };
  }
  async shareFeed(url, req) {
    const x = await this.shareByKey(url.searchParams.get('k'));
    if (!x) return fail(404, 'This broadcast link is turned off or has expired. Ask a GBM LIVE admin for a new one.');
    if (x.start && Date.parse(x.start) > Date.now()) return json({ error: 'This broadcast has not started yet.', startsAt: x.start }, 403, { 'x-robots-tag': 'noindex, nofollow' });
    // Count the screens playing this link: each browser sends its own random id with every check (about every 20 s).
    const L = this.live['share:' + x.id] || (this.live['share:' + x.id] = { viewers: {} }); L.at = Date.now();
    const vid = url.searchParams.get('v');
    if (vid && /^[a-z0-9]{8,24}$/.test(vid)) {
      L.viewers[vid] = { at: L.at, device: (L.viewers[vid] && L.viewers[vid].device) || describeUA(req.headers.get('user-agent')) };
      // keep a small history of the devices that opened this link (saved at most every 10 minutes per device)
      const seen = L.seen || (L.seen = (await this.ctx.storage.get('seen:' + x.id)) || {}); const o = seen[vid];
      if (!o || L.at - o.last > 10 * 60e3) {
        seen[vid] = { type: L.viewers[vid].device.type, label: L.viewers[vid].device.label, first: (o && o.first) || L.at, last: L.at };
        const ks = Object.keys(seen); if (ks.length > 300) ks.sort((a, b) => seen[a].last - seen[b].last).slice(0, ks.length - 300).forEach(k => delete seen[k]);
        await this.ctx.storage.put('seen:' + x.id, seen);
      }
      const ids = Object.keys(L.viewers); if (ids.length > 300) ids.sort((a, b) => L.viewers[a].at - L.viewers[b].at).slice(0, ids.length - 300).forEach(i => delete L.viewers[i]);
    }
    const f = await this.shareState(x); if (!f) return fail(404, 'Nothing has been published on this timeline yet.');
    return json(Object.assign({ server: true }, f), 200, { 'x-robots-tag': 'noindex, nofollow' });
  }
  async tvChooseTimeline(req, user, sess) {
    const b = await req.json().catch(() => ({}));
    const allowed = user.timelines && user.timelines.length ? user.timelines : ((await this.getState()).data.playlists || []).map(p => p.id);
    if (!allowed.includes(b.timeline)) return fail(403, 'That timeline is not assigned to this account.');
    const tvs = (await this.ctx.storage.get('tvs')) || {}; tvs[sess.deviceId].timeline = b.timeline; await this.ctx.storage.put('tvs', tvs);
    this.notify({ t: 'tvs' }, 'dash'); return json({ ok: true });
  }
  async tvSignOut(admin, id) {
    const tvs = (await this.ctx.storage.get('tvs')) || {}; if (!tvs[id]) return fail(404, 'No such TV.');
    tvs[id].signedIn = false; await this.ctx.storage.put('tvs', tvs);
    const all = await this.ctx.storage.list({ prefix: 'sess:' }); for (const [k, s] of all) if (s.deviceId === id) await this.ctx.storage.delete(k);
    for (const ws of this.ctx.getWebSockets('tv')) if ((ws.deserializeAttachment() || {}).deviceId === id) { try { ws.send(JSON.stringify({ t: 'signedout' })); ws.close(4001, 'signed out'); } catch (e) {} }
    await this.audit(admin, `Signed out the TV “${tvs[id].name}”`); this.notify({ t: 'tvs' }, 'dash');
    return json({ ok: true });
  }
  async tvUpdate(req, admin, id) {
    const b = await req.json().catch(() => ({})); const tvs = (await this.ctx.storage.get('tvs')) || {}; const t = tvs[id]; if (!t) return fail(404, 'No such TV.');
    for (const k of ['name', 'location']) if (typeof b[k] === 'string' && b[k].trim()) t[k] = b[k].trim().slice(0, 60);
    if (['network', 'studio', 'minimal'].includes(b.concept)) t.concept = b.concept;
    if (['en', 'ar', 'bi'].includes(b.lang)) t.lang = b.lang;
    if (typeof b.timeline === 'string') t.timeline = b.timeline;
    await this.ctx.storage.put('tvs', tvs); this.notify({ t: 'tvs' }, 'dash');
    for (const ws of this.ctx.getWebSockets('tv')) if ((ws.deserializeAttachment() || {}).deviceId === id) try { ws.send(JSON.stringify({ t: 'feed' })); } catch (e) {}
    return json({ tv: t });
  }

  /* ----- live connections (hibernating WebSockets: cheap to keep open) ----- */
  async ws(req, url) {
    if (req.headers.get('upgrade') !== 'websocket') return fail(426, 'Expected a WebSocket.');
    const kind = url.searchParams.get('as') === 'tv' ? 'tv' : 'dash';
    const ses = await this.session(req, kind); if (!ses) return fail(401, 'Please sign in.');
    const pair = new WebSocketPair(); const [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server, [kind]);
    server.serializeAttachment({ kind, userId: ses.user.id, deviceId: ses.sess.deviceId || null, sid: ses.tokenHash.slice(0, 16) });
    if (kind === 'tv') this.notify({ t: 'tvs' }, 'dash');
    return new Response(null, { status: 101, webSocket: client });
  }
  async webSocketMessage(ws, msg) {
    const a = ws.deserializeAttachment() || {}; let m; try { m = JSON.parse(msg); } catch (e) { return; }
    if (a.kind === 'tv' && m.t === 'hb') {
      const info = { lastSeen: Date.now(), now: String(m.now || '').slice(0, 120), ann: String(m.ann || '').slice(0, 60), res: String(m.res || '').slice(0, 20), app: String(m.app || '').slice(0, 40), ack: m.ack || null };
      const prev = this.live[a.deviceId]; this.live[a.deviceId] = info;
      // Write to storage at most every 5 minutes per TV; dashboards get every update straight away.
      if (!prev || !prev.saved || info.lastSeen - prev.saved > 300e3) {
        const tvs = (await this.ctx.storage.get('tvs')) || {}; const t = tvs[a.deviceId]; if (!t || !t.signedIn) { try { ws.close(4001, 'signed out'); } catch (e) {} return; }
        Object.assign(t, info); await this.ctx.storage.put('tvs', tvs); info.saved = info.lastSeen;
      } else info.saved = prev.saved;
      this.notify({ t: 'hb', id: a.deviceId, now: info.now, ann: info.ann, ack: info.ack, at: info.lastSeen }, 'dash');
    }
    if (m.t === 'ping') ws.send('{"t":"pong"}');
  }
  async webSocketClose(ws) { const a = ws.deserializeAttachment() || {}; if (a.kind === 'tv') this.notify({ t: 'tvs' }, 'dash'); }
  notify(msg, tag) {
    const s = JSON.stringify(msg);
    for (const ws of this.ctx.getWebSockets(tag)) { try { ws.send(s); } catch (e) {} }
  }

  /* ----- media, stored in 1 MB pieces ----- */
  async mediaPut(req, user) {
    const type = (req.headers.get('content-type') || '').split(';')[0].trim();
    if (!MEDIA_TYPES.test(type)) return fail(415, 'Use PNG, JPG, WebP, SVG, MP4, WebM, MOV, MP3, M4A, OGG or WAV files.');
    const len = +req.headers.get('content-length') || 0; if (len > MAX_MEDIA) return fail(413, 'Files can be up to 60 MB.');
    const buf = new Uint8Array(await req.arrayBuffer()); if (!buf.length || buf.length > MAX_MEDIA) return fail(413, 'Files can be up to 60 MB.');
    if (type === 'image/svg+xml' && /<script|on\w+\s*=|javascript:/i.test(new TextDecoder().decode(buf))) return fail(415, 'That SVG contains scripts and was rejected.');
    const id = 'md_' + randHex(8); const n = Math.ceil(buf.length / CHUNK);
    for (let i = 0; i < n; i++) await this.ctx.storage.put(`mchunk:${id}:${i}`, buf.slice(i * CHUNK, (i + 1) * CHUNK));
    const name = decodeURIComponent(req.headers.get('x-file-name') || 'upload').slice(0, 120);
    await this.ctx.storage.put('mmeta:' + id, { id, name, type, size: buf.length, chunks: n, by: user.id, at: new Date().toISOString() });
    return json({ id, url: '/api/media/' + id, size: buf.length, type, name });
  }
  /* Large files arrive in 4 MB parts, so no single request is too big for Cloudflare or the hub's memory. */
  async uploadStart(req, user) {
    const b = await req.json().catch(() => ({})); const type = String(b.type || ''), size = +b.size || 0;
    if (!MEDIA_TYPES.test(type) || type === 'image/svg+xml') return fail(415, 'Use PNG, JPG, WebP, MP4, WebM, MOV, MP3, M4A, OGG or WAV files.');
    if (size <= 0 || size > MAX_BIG) return fail(413, 'Files can be up to 300 MB. Please compress the video and try again.');
    // Clear out uploads that were started over a day ago and never finished.
    const old = await this.ctx.storage.list({ prefix: 'mup:' }); const cut = Date.now() - 864e5;
    for (const [k, u] of old) if (u.started < cut) await this.dropUpload(k.slice(4), u);
    const id = 'md_' + randHex(8); const parts = Math.ceil(size / PART);
    await this.ctx.storage.put('mup:' + id, { id, name: String(b.name || 'upload').slice(0, 120), type, size, parts, got: [], by: user.id, started: Date.now() });
    return json({ id, partSize: PART, parts });
  }
  async uploadPart(req, user, id, part) {
    const u = await this.ctx.storage.get('mup:' + id); if (!u || u.by !== user.id) return fail(404, 'That upload has expired. Please start again.');
    if (!Number.isInteger(part) || part < 0 || part >= u.parts) return fail(400, 'Bad part number.');
    const want = part === u.parts - 1 ? u.size - part * PART : PART;
    const len = +req.headers.get('content-length') || 0; if (len > PART) return fail(413, 'Part too large.');
    const buf = new Uint8Array(await req.arrayBuffer()); if (buf.length !== want) return fail(400, 'That part arrived incomplete. Please try again.');
    const base = part * (PART / CHUNK);
    for (let i = 0; i * CHUNK < buf.length; i++) await this.ctx.storage.put(`mchunk:${id}:${base + i}`, buf.slice(i * CHUNK, (i + 1) * CHUNK));
    if (!u.got.includes(part)) { u.got.push(part); await this.ctx.storage.put('mup:' + id, u); }
    return json({ ok: true, part });
  }
  async uploadDone(user, id) {
    const u = await this.ctx.storage.get('mup:' + id); if (!u || u.by !== user.id) return fail(404, 'That upload has expired. Please start again.');
    if (u.got.length !== u.parts) return fail(400, `Only ${u.got.length} of ${u.parts} parts arrived. Please try again.`);
    await this.ctx.storage.put('mmeta:' + id, { id, name: u.name, type: u.type, size: u.size, chunks: Math.ceil(u.size / CHUNK), by: user.id, at: new Date().toISOString() });
    await this.ctx.storage.delete('mup:' + id);
    return json({ id, url: '/api/media/' + id, size: u.size, type: u.type, name: u.name });
  }
  async dropUpload(id, u) {
    const keys = []; for (let i = 0; i < Math.ceil(u.size / CHUNK); i++) keys.push(`mchunk:${id}:${i}`);
    for (let i = 0; i < keys.length; i += 128) await this.ctx.storage.delete(keys.slice(i, i + 128));
    await this.ctx.storage.delete('mup:' + id);
  }
  async mediaGet(req, id, url) {
    if (!/^md_[a-f0-9]{16}$/.test(id)) return fail(404, 'Not found');
    if (!(await this.session(req, 'dash')) && !(await this.session(req, 'tv'))) {
      // A broadcast link may load only the media its own published broadcast uses.
      const sh = await this.shareByKey(url && url.searchParams.get('k'));
      if (!sh) return fail(401, 'Please sign in.');
      const feed = await this.shareState(sh); if (!feed || !JSON.stringify(feed.state).includes(id)) return fail(404, 'Not found');
    }
    const meta = await this.ctx.storage.get('mmeta:' + id); if (!meta) return fail(404, 'Not found');
    let start = 0, end = meta.size - 1, status = 200; const range = req.headers.get('range');
    const rm = range && range.match(/bytes=(\d*)-(\d*)/);
    if (rm) { if (rm[1]) start = +rm[1]; if (rm[2]) end = Math.min(+rm[2], meta.size - 1); if (!rm[1] && rm[2]) { start = meta.size - +rm[2]; end = meta.size - 1; } status = 206; }
    if (start > end || start >= meta.size) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${meta.size}` } });
    // Stream the pieces one at a time, so a large video never sits whole in memory.
    const storage = this.ctx.storage; let i = Math.floor(start / CHUNK); const last = Math.floor(end / CHUNK);
    const body = new ReadableStream({
      async pull(ctl) {
        if (i > last) return ctl.close();
        const c = await storage.get(`mchunk:${id}:${i}`); const cs = i * CHUNK; i++;
        if (!c) return ctl.error(new Error('missing piece'));
        ctl.enqueue(c.subarray(Math.max(start, cs) - cs, Math.min(end, cs + c.length - 1) - cs + 1));
      }
    });
    const h = { 'content-type': meta.type, 'content-length': String(end - start + 1), 'accept-ranges': 'bytes', 'cache-control': 'private, max-age=86400', 'x-content-type-options': 'nosniff' };
    if (meta.type === 'image/svg+xml') h['content-security-policy'] = "default-src 'none'; style-src 'unsafe-inline'";
    if (status === 206) h['content-range'] = `bytes ${start}-${end}/${meta.size}`;
    return new Response(body, { status, headers: h });
  }
}
