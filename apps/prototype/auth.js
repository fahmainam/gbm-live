/* GBM LIVE — roles, permissions and sign-in (prototype).
   People sign in with Google (Google Identity Services). Microsoft Entra ID can replace it later by
   switching the provider. There are no local passwords. Only people a Super Admin has invited
   (by email) can get in, and their role comes from the Users & Roles page.
   Passwordless demo accounts remain available for trying each role. */
window.GBMAuth = (() => {
  const SESSION_KEY = 'gbmlive.session.v1';
  const ROLES = {
    SUPER_ADMIN: { name: 'Super Admin', desc: 'Everything, including users, brand and system settings.' },
    BROADCAST_ADMIN: { name: 'Broadcast Admin', desc: 'Runs the channel: content, approvals, breaking news, screens and brand.' },
    EDITOR: { name: 'Editor', desc: 'Creates and edits announcements, playlists and the ticker, and submits them for approval.' },
    APPROVER: { name: 'Approver', desc: 'Reviews submitted announcements, approves or rejects them, and verifies government sources.' },
    SCREEN_OPERATOR: { name: 'Screen Operator', desc: 'Pairs and configures TVs and checks they are online.' },
    VIEWER: { name: 'Viewer', desc: 'Read-only: sees the dashboard, live screens, schedules and reports.' }
  };
  const PERMS = {
    'content.edit': ['SUPER_ADMIN', 'BROADCAST_ADMIN', 'EDITOR'],
    'content.approve': ['SUPER_ADMIN', 'BROADCAST_ADMIN', 'APPROVER'],
    'content.delete': ['SUPER_ADMIN', 'BROADCAST_ADMIN'],
    'broadcast.breaking': ['SUPER_ADMIN', 'BROADCAST_ADMIN'],
    'screens.manage': ['SUPER_ADMIN', 'BROADCAST_ADMIN', 'SCREEN_OPERATOR'],
    'settings.manage': ['SUPER_ADMIN', 'BROADCAST_ADMIN'],
    'users.manage': ['SUPER_ADMIN']
  };
  // Fictional demo accounts, clearly labelled. Replace with real people through Entra ID in production.
  const DEMO_USERS = [
    { id: 'u_super', name: 'Super Admin (demo)', email: 'superadmin@demo.gbmlive.local', role: 'SUPER_ADMIN' },
    { id: 'u_badmin', name: 'Broadcast Admin (demo)', email: 'broadcast@demo.gbmlive.local', role: 'BROADCAST_ADMIN' },
    { id: 'u_editor', name: 'Content Editor (demo)', email: 'editor@demo.gbmlive.local', role: 'EDITOR' },
    { id: 'u_approver', name: 'Approver (demo)', email: 'approver@demo.gbmlive.local', role: 'APPROVER' },
    { id: 'u_operator', name: 'Screen Operator (demo)', email: 'operator@demo.gbmlive.local', role: 'SCREEN_OPERATOR' },
    { id: 'u_viewer', name: 'Viewer (demo)', email: 'viewer@demo.gbmlive.local', role: 'VIEWER' }
  ].map(u => Object.assign({ active: true, demo: true, lastSignIn: null, toured: false }, u));

  const can = (user, perm) => !!user && user.active !== false && (PERMS[perm] || []).includes(user.role);
  const session = () => { try { return JSON.parse(localStorage.getItem(SESSION_KEY)); } catch (e) { return null; } };
  const signIn = id => localStorage.setItem(SESSION_KEY, JSON.stringify({ userId: id, at: new Date().toISOString() }));
  const signOut = () => localStorage.removeItem(SESSION_KEY);
  // Decode a Google ID token's payload. The prototype has no server, so it trusts the token that Google's
  // own script hands back; the production API verifies the signature, audience and expiry server-side.
  function decodeJwt(t) {
    const part = String(t || '').split('.')[1]; if (!part) return null;
    try { const b = atob(part.replace(/-/g, '+').replace(/_/g, '/')); return JSON.parse(decodeURIComponent(b.split('').map(c => '%' + c.charCodeAt(0).toString(16).padStart(2, '0')).join(''))); } catch (e) { return null; }
  }
  // Provider settings: deployment config (config.js) first, then what a Super Admin saved in the dashboard.
  function authConfig(settings) {
    const c = Object.assign({ provider: 'google', googleClientId: '', allowedDomain: '' }, window.GBM_CONFIG || {}, (settings && settings.auth) || {});
    c.googleClientId = String(c.googleClientId || '').trim(); c.allowedDomain = String(c.allowedDomain || '').trim().toLowerCase().replace(/^@/, '');
    return c;
  }
  const validClientId = id => /^[0-9]+-[a-z0-9]+\.apps\.googleusercontent\.com$/.test(String(id || '').trim());
  const validEmail = e => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(e || '').trim());
  return { ROLES, PERMS, DEMO_USERS, can, session, signIn, signOut, validEmail, decodeJwt, authConfig, validClientId };
})();
