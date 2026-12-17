/* GBM LIVE — roles, permissions and sign-in.
   On the hosted site (server mode) people sign in with a username and password that a Super Admin
   creates for them; the server checks every change. This file holds the same role table for the
   browser, plus passwordless demo accounts that only exist when GBM LIVE runs without a server
   (for example as a claude.ai preview). */
window.GBMAuth = (() => {
  const SESSION_KEY = 'gbmlive.session.v2';
  const ROLES = {
    SUPER_ADMIN: { name: 'Super Admin', team: 'Marketing', desc: 'Everything: accounts and passwords, timeline assignment, brand and system settings, and Publish all.' },
    BROADCAST_ADMIN: { name: 'Broadcast Admin', team: 'Marketing', desc: 'Runs the channel: creates and edits all content, approves, sends breaking news, manages TVs and publishes timelines.' },
    HR_ADMIN: { name: 'HR Admin', team: 'HR', desc: 'Composes New Joiner and Happy Birthday announcements on assigned timelines and sends them for approval.' },
    VIEWER: { name: 'Viewer', team: '', desc: 'Read-only: watches live screens and sees schedules and reports.' }
  };
  // Must match DEFAULT_ROLE_PERMS in worker/index.js.
  const DEFAULT_ROLE_PERMS = {
    SUPER_ADMIN: ['content.edit', 'content.hr', 'content.approve', 'content.delete', 'broadcast.breaking', 'screens.manage', 'settings.manage', 'users.manage', 'publish.timeline', 'publish.all'],
    BROADCAST_ADMIN: ['content.edit', 'content.hr', 'content.approve', 'content.delete', 'broadcast.breaking', 'screens.manage', 'publish.timeline'],
    HR_ADMIN: ['content.hr'],
    VIEWER: []
  };
  const ALL_PERMS = ['content.edit', 'content.hr', 'content.approve', 'content.delete', 'broadcast.breaking', 'screens.manage', 'settings.manage', 'users.manage', 'publish.timeline', 'publish.all'];
  const SUPER_LOCKED = ['users.manage', 'settings.manage', 'publish.all'];
  const HR_CATEGORIES = ['joiner', 'birthday'];
  function permsFor(role, settings) {
    const custom = settings && settings.rolePerms && settings.rolePerms[role];
    let list = Array.isArray(custom) ? custom.filter(p => ALL_PERMS.includes(p)) : (DEFAULT_ROLE_PERMS[role] || []);
    if (role === 'SUPER_ADMIN') list = [...new Set([...list, ...SUPER_LOCKED])];
    return list;
  }
  // Fictional demo accounts, clearly labelled. Used only without a server.
  const DEMO_USERS = [
    { id: 'u_super', name: 'Super Admin (demo)', username: 'superadmin', role: 'SUPER_ADMIN', timelines: [] },
    { id: 'u_badmin', name: 'Broadcast Admin (demo)', username: 'broadcast', role: 'BROADCAST_ADMIN', timelines: [] },
    { id: 'u_hr', name: 'HR Admin (demo)', username: 'hr', role: 'HR_ADMIN', timelines: ['hr', 'main'] },
    { id: 'u_viewer', name: 'Viewer (demo)', username: 'viewer', role: 'VIEWER', timelines: [] }
  ].map(u => Object.assign({ active: true, demo: true, lastSignIn: null, toured: false }, u));

  const can = (user, perm, settings) => !!user && user.active !== false && !!ROLES[user.role] && permsFor(user.role, settings).includes(perm);
  const session = () => { try { return JSON.parse(localStorage.getItem(SESSION_KEY)); } catch (e) { return null; } };
  const signIn = id => localStorage.setItem(SESSION_KEY, JSON.stringify({ userId: id, at: new Date().toISOString() }));
  const signOut = () => localStorage.removeItem(SESSION_KEY);
  // Custom roles a Super Admin created live in settings.customRoles; merge them into ROLES.
  const BUILT_IN = Object.keys(ROLES);
  function syncRoles(settings) {
    const custom = (settings && settings.customRoles) || {};
    Object.keys(ROLES).forEach(k => { if (!BUILT_IN.includes(k) && !custom[k]) delete ROLES[k]; });
    Object.entries(custom).forEach(([k, r]) => { if (/^CUSTOM_[A-Z0-9_]{1,40}$/.test(k) && r && r.name) ROLES[k] = { name: String(r.name), team: '', desc: String(r.desc || 'Custom role.'), custom: true }; });
  }
  const validUsername = u => /^[a-z0-9._-]{3,40}$/.test(String(u || '').trim().toLowerCase());
  return { ROLES, BUILT_IN, syncRoles, DEFAULT_ROLE_PERMS, ALL_PERMS, SUPER_LOCKED, HR_CATEGORIES, DEMO_USERS, permsFor, can, session, signIn, signOut, validUsername };
})();
