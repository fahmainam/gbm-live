/* GBM LIVE — shared core: state store, demo seed, media store, scheduling engine.
   Prototype persistence: localStorage (state) + IndexedDB (uploaded media).
   In the production build this module is replaced by the API client + device cache. */
(function (global) {
  'use strict';
  const KEY = 'gbmlive.state.v2';
  const HB_KEY = 'gbmlive.heartbeats.v1';
  const LOG_KEY = 'gbmlive.pop.v1';
  const TZ = 'Asia/Qatar';
  const chan = ('BroadcastChannel' in global) ? new BroadcastChannel('gbmlive') : null;

  /* Brand tokens: green from the official GBM logo SVG (#6DBD4F); blue/teal sampled from GBM's own broadcast videos. */
  const BRAND = {
    navy: '#0B2545', midnight: '#06142B', green: '#6DBD4F', blue: '#2B3B93', teal: '#237C76', cyan: '#3FC1E0',
    silver: '#C9D1DB', maroon: '#8A1538', red: '#D7263D', white: '#FFFFFF', gold: '#C9A227'
  };

  const CATEGORIES = {
    breaking:   { name: 'Breaking News', ar: 'عاجل', color: '#D7263D', accent: '#FFFFFF', intro: 'breaking', icon: '⚡' },
    corporate:  { name: 'Corporate Announcement', ar: 'إعلان مؤسسي', color: '#0B2545', accent: '#6DBD4F', intro: 'network', icon: '◆' },
    joiner:     { name: 'New Joiner', ar: 'موظف جديد', color: '#1C6E8C', accent: '#6DBD4F', intro: 'joiner', icon: '★' },
    management: { name: 'Management Message', ar: 'رسالة الإدارة', color: '#14213D', accent: '#C9D1DB', intro: 'executive', icon: '◈' },
    technology: { name: 'Technology News', ar: 'أخبار التقنية', color: '#0E4D92', accent: '#3FC1E0', intro: 'tech', icon: '⬡' },
    partner:    { name: 'Partner News', ar: 'أخبار الشركاء', color: '#204E4A', accent: '#6DBD4F', intro: 'tech', icon: '⟡' },
    government: { name: 'Government Updates', ar: 'تحديثات حكومية', color: '#3B3F4A', accent: '#C9D1DB', intro: 'minimal', icon: '▣' },
    recognition:{ name: 'Employee Recognition', ar: 'تكريم الموظفين', color: '#1B2A4A', accent: '#C9A227', intro: 'network', icon: '✦' },
    events:     { name: 'Upcoming Events', ar: 'فعاليات قادمة', color: '#0B4F6C', accent: '#6DBD4F', intro: 'network', icon: '◷' },
    cyber:      { name: 'Cybersecurity Alert', ar: 'تنبيه أمن سيبراني', color: '#1D2B53', accent: '#F2A900', intro: 'tech', icon: '⛨' },
    hr:         { name: 'HR Announcement', ar: 'إعلان الموارد البشرية', color: '#25476A', accent: '#6DBD4F', intro: 'minimal', icon: '●' },
    eid:        { name: 'Eid Greetings', ar: 'تهنئة العيد', color: '#0F3D3E', accent: '#C9A227', intro: 'seasonal', icon: '☾' },
    ramadan:    { name: 'Ramadan Greetings', ar: 'تهنئة رمضان', color: '#1A1A40', accent: '#C9A227', intro: 'seasonal', icon: '☾' },
    nationalday:{ name: 'Qatar National Day', ar: 'اليوم الوطني', color: '#8A1538', accent: '#FFFFFF', intro: 'national', icon: '✧' },
    safety:     { name: 'Health and Safety', ar: 'الصحة والسلامة', color: '#2E5E4E', accent: '#6DBD4F', intro: 'minimal', icon: '✚' },
    profile:    { name: 'Corporate Profile', ar: 'الملف المؤسسي', color: '#0B2545', accent: '#6DBD4F', intro: 'network', icon: '◆' },
    visitor:    { name: 'Welcome', ar: 'أهلاً وسهلاً', color: '#0B2545', accent: '#6DBD4F', intro: 'minimal', icon: '✋' },
    channel:    { name: 'GBM LIVE', ar: 'جي بي إم لايف', color: '#06142B', accent: '#6DBD4F', intro: 'none', icon: '●' }
  };

  const INTRO_TEMPLATES = {
    none: 'No introduction', network: '01 · GBM News Network', breaking: '02 · Breaking News',
    joiner: '03 · New Joiner Reveal', tech: '04 · Technology Spotlight', national: '05 · Qatar National Day',
    seasonal: '06 · Ramadan & Eid', executive: '07 · Executive Message', minimal: '08 · Minimal Corporate'
  };
  const INTRO_DEFAULT_SEC = { none: 0, network: 4.5, breaking: 3.5, joiner: 6, tech: 4, national: 5, seasonal: 5, executive: 4.5, minimal: 3 };

  const PRIORITY = { P0: 'Emergency', P1: 'Breaking', P2: 'Time-sensitive', P3: 'Regular', P4: 'Evergreen' };

  function uid(p) { return (p || 'a') + '_' + Math.random().toString(36).slice(2, 9); }
  function isoDay(offsetDays, h) { const d = new Date(Date.now() + offsetDays * 864e5); if (h != null) d.setHours(h, 0, 0, 0); return d.toISOString(); }

  function ann(o) {
    const cat = CATEGORIES[o.category] || CATEGORIES.corporate;
    return Object.assign({
      id: uid('ann'), type: 'text', title: '', titleAr: '', subtitle: '', subtitleAr: '', description: '',
      category: 'corporate', department: 'Marketing', source: 'GBM Qatar', priority: 'P3',
      duration: 15, playToEnd: false, layout: 'news',
      intro: { enabled: cat.intro !== 'none', template: cat.intro, duration: INTRO_DEFAULT_SEC[cat.intro] || 0 },
      lowerThird: true, ticker: true, qr: '', media: null, person: null, countdownTo: null,
      status: 'approved', hidden: false, deleted: false, start: null, end: null,
      visibility: 'internal', targets: ['all'], demo: true, createdAt: new Date().toISOString(), minGapMin: 0
    }, o);
  }

  const DEMO_MEDIA = [
    { id: 'm_qnd', src: 'media/qnd.mp4', kind: 'video', name: 'GBM_QND_Widescreen_TV_1920x1080_Merged_Cinematic.mp4', w: 1920, h: 1080, dur: 39.7, size: 2541743 },
    { id: 'm_welcome', src: 'media/welcome.mp4', kind: 'video', name: 'GBM-Qatar_Welcome_Fahamullah-Khan.mp4', w: 1920, h: 1080, dur: 15, size: 1287973 },
    { id: 'm_eid', src: 'media/eid.jpg', kind: 'image', name: 'Asset 13@2x.png', w: 1920, h: 1377, size: 278244 },
    { id: 'm_idc', src: 'media/idc.jpg', kind: 'image', name: 'Linkedin Post -September-5.png', w: 1920, h: 1195, size: 218452 },
    { id: 'm_social', src: 'media/social.jpg', kind: 'image', name: 'GBM social launch.jpeg', w: 1600, h: 900, size: 213151 },
    { id: 'm_tr1', src: 'media/traffic1.jpg', kind: 'image', name: 'Traffic Law 19-2026 mobile phone.jpeg', w: 1152, h: 1440, size: 182962 },
    { id: 'm_tr2', src: 'media/traffic2.jpg', kind: 'image', name: 'Traffic Law 19-2026 reckless driving.jpeg', w: 1152, h: 1422, size: 233045 },
    { id: 'm_tr3', src: 'media/traffic3.jpg', kind: 'image', name: 'Traffic Law 19-2026 driving rules.jpg', w: 1536, h: 1920, size: 252099 }
  ];
  const M = id => DEMO_MEDIA.find(m => m.id === id);
  function seed() {
    const A = [
      ann({ id: 'open', category: 'channel', type: 'ident', title: 'GBM LIVE', subtitle: 'Stay Connected. Stay Informed.', titleAr: 'جي بي إم لايف', subtitleAr: 'ابقَ على اطلاع', duration: 8, lowerThird: false, priority: 'P4', layout: 'fullscreen' }),
      ann({ id: 'qnd', category: 'nationalday', title: 'Happy Qatar National Day', titleAr: 'كل عام وقطر بخير', subtitle: '18 December · A proud nation, a shared future', subtitleAr: '١٨ ديسمبر · اليوم الوطني لدولة قطر', description: 'GBM Qatar celebrates Qatar National Day with the whole community.', duration: 15, layout: 'fullscreen', priority: 'P2', countdownTo: '2026-12-18T00:00:00+03:00' }),
      ann({ id: 'qndvid', category: 'nationalday', type: 'video', title: 'Qatar National Day 2026', titleAr: 'اليوم الوطني لدولة قطر', subtitle: 'GBM Qatar celebrates the nation', media: M('m_qnd'), playToEnd: true, duration: 40, layout: 'fullscreen', lowerThird: false, brandingOff: true, priority: 'P2', demo: false, intro: { enabled: false, template: 'national', duration: 5 } }),
      ann({ id: 'welcomevid', category: 'joiner', type: 'video', title: 'Welcome, Fahamullah Khan', subtitle: 'Senior UI UX Designer', media: M('m_welcome'), playToEnd: true, duration: 15, layout: 'fullscreen', lowerThird: false, brandingOff: true, demo: false, person: { name: 'Fahamullah Khan', title: 'Senior UI UX Designer', dept: 'Marketing', initials: 'FK' }, intro: { enabled: false, template: 'joiner', duration: 6 } }),
      ann({ id: 'social', category: 'corporate', type: 'image', title: 'GBM is now on Instagram & Facebook', subtitle: 'Follow @GBM_QATAR for news, events and stories', media: M('m_social'), duration: 15, demo: false, layout: 'fullscreen', lowerThird: false, brandingOff: true, ticker: false, qr: 'https://gbmqatar.com/' }),
      ann({ id: 'idc', category: 'technology', type: 'image', title: 'From Sovereign Ambition to AI at Scale', subtitle: 'IDC InfoBrief · November 2026', media: M('m_idc'), duration: 20, demo: false, layout: 'fullscreen', lowerThird: false, brandingOff: true, ticker: false, source: 'IDC InfoBrief' }),
      ann({ id: 'exec1', category: 'management', type: 'executive', title: 'A message from the General Manager', titleAr: 'رسالة من المدير العام', subtitle: 'Our priorities for 2027', subtitleAr: 'أولوياتنا لعام ٢٠٢٧', description: 'DEMO — placeholder executive message. Replace with approved leadership content before publication.', person: { name: 'Demo Executive', title: 'General Manager (sample)', dept: 'Executive Office' }, duration: 30, priority: 'P3' }),
      ann({ id: 'join1', category: 'joiner', type: 'joiner', title: 'Welcome to the GBM family', titleAr: 'مرحباً بك في عائلة جي بي إم', subtitle: 'Layla Haddad · Senior Cloud Architect', subtitleAr: 'ليلى حداد · مهندسة حلول سحابية أولى', person: { name: 'Layla Haddad', title: 'Senior Cloud Architect', dept: 'Cloud Solutions', joined: '2026-12-14', initials: 'LH' }, description: 'We are delighted to welcome our newest team member and look forward to achieving great things together.', duration: 20, end: isoDay(14) }),
      ann({ id: 'part1', category: 'partner', title: 'Sample partner story — replace with approved content', subtitle: 'Partner: [Approved technology partner]', description: 'Placeholder. Do not publish partner claims until Marketing provides approved copy and logo rights.', duration: 25, qr: 'https://gbmqatar.com/' }),
      ann({ id: 'gov1', category: 'government', type: 'image', title: 'Traffic Law No. 19 of 2026: mobile phones while driving', titleAr: 'قانون المرور رقم ١٩ لسنة ٢٠٢٦: الانشغال بالهاتف أثناء القيادة', subtitle: 'Article 62 · Ministry of Interior awareness campaign', media: M('m_tr1'), source: 'Ministry of Interior, Qatar', department: 'Public awareness', duration: 20, verified: true, demo: false }),
      ann({ id: 'gov3', category: 'government', type: 'image', title: 'Traffic Law No. 19 of 2026: reckless driving', titleAr: 'القيادة برعونة أو عدم تحرز', subtitle: 'Article 64 · Ministry of Interior awareness campaign', media: M('m_tr2'), source: 'Ministry of Interior, Qatar', department: 'Public awareness', duration: 20, verified: true, demo: false }),
      ann({ id: 'prof', category: 'profile', type: 'video', title: 'GBM Qatar corporate profile', titleAr: 'الملف التعريفي لجي بي إم قطر', subtitle: 'Leading Digital Transformation', subtitleAr: 'ريادة التحول الرقمي', description: 'Corporate profile video placeholder — upload the approved MP4 in the Media Library.', duration: 30, priority: 'P4', layout: 'fullscreen' }),
      ann({ id: 'tech1', category: 'technology', title: 'Inside the AI-ready data centre', subtitle: 'Technology Spotlight · sample story', description: 'Sample technology story to demonstrate the Technology Spotlight introduction and lower-third.', duration: 20 }),
      ann({ id: 'cyber1', category: 'cyber', title: 'Think before you click', titleAr: 'فكّر قبل أن تنقر', subtitle: 'Phishing awareness · report suspicious email to IT Security', subtitleAr: 'التوعية بالتصيّد · أبلغ عن الرسائل المشبوهة', duration: 20, qr: 'https://gbmqatar.com/' }),
      ann({ id: 'evt1', category: 'events', type: 'countdown', title: 'Internal Innovation Day', subtitle: 'Sample event · date to be confirmed', description: 'Countdown demo. Set the real event date in the announcement editor.', countdownTo: isoDay(23, 9), duration: 15 }),
      ann({ id: 'join2', category: 'joiner', type: 'joiner', title: 'Welcome to the GBM family', subtitle: 'Omar Al-Sayed · Security Analyst', person: { name: 'Omar Al-Sayed', title: 'Security Analyst', dept: 'Security Solutions', joined: '2026-12-10', initials: 'OS' }, description: 'Please join us in welcoming Omar to the Security Solutions team.', duration: 20, end: isoDay(10) }),
      ann({ id: 'hr1', category: 'hr', title: 'Annual leave planning for Q1', subtitle: 'Submit requests through the HR portal by 31 December', duration: 15, end: isoDay(14) }),
      ann({ id: 'recog1', category: 'recognition', title: 'Employee of the Month', subtitle: 'Demo recognition · Sara Mansour, Managed Services', duration: 15, person: { name: 'Sara Mansour', title: 'Service Delivery Lead', dept: 'Managed Services', initials: 'SM' } }),
      ann({ id: 'close', category: 'channel', type: 'ident', title: 'GBM LIVE', subtitle: 'gbmqatar.com', duration: 8, lowerThird: false, priority: 'P4', layout: 'fullscreen' }),
      // Off-playlist library items (demonstrate hidden / scheduled / pending / expired states)
      ann({ id: 'join3', category: 'joiner', type: 'joiner', title: 'Welcome to the GBM family', subtitle: 'Noura Al-Kuwari · Project Coordinator', person: { name: 'Noura Al-Kuwari', title: 'Project Coordinator', dept: 'PMO', initials: 'NK' }, duration: 20, start: isoDay(3, 8), status: 'approved' }),
      ann({ id: 'exec2', category: 'management', type: 'executive', title: 'Year-end message to all employees', subtitle: 'Demo — awaiting approval', person: { name: 'Demo Executive', title: 'Director (sample)', dept: 'Executive Office' }, duration: 30, status: 'pending' }),
      ann({ id: 'tech2', category: 'technology', title: 'Cloud migration playbook', subtitle: 'Sample technology story', duration: 20, hidden: true }),
      ann({ id: 'tech3', category: 'technology', title: 'Hybrid cloud operations', subtitle: 'Sample technology story', duration: 20, status: 'draft' }),
      ann({ id: 'tech4', category: 'technology', title: 'Edge computing for smart buildings', subtitle: 'Sample technology story', duration: 20, end: isoDay(-2), status: 'approved' }),
      ann({ id: 'part2', category: 'partner', title: 'Sample partner story #2', subtitle: 'Placeholder content', duration: 20, status: 'draft' }),
      ann({ id: 'part3', category: 'partner', title: 'Sample partner story #3', subtitle: 'Placeholder content', duration: 20, status: 'draft' }),
      ann({ id: 'gov2', category: 'government', type: 'image', title: 'Traffic Law No. 19 of 2026: safe driving rules', subtitle: 'Awaiting source verification', media: M('m_tr3'), source: 'Ministry of Interior, Qatar', duration: 20, status: 'pending', verified: false, demo: false }),
      ann({ id: 'cyber2', category: 'cyber', title: 'Lock your screen when you step away', subtitle: 'Security awareness', duration: 15, status: 'approved', hidden: true }),
      ann({ id: 'eid', category: 'eid', type: 'image', media: M('m_eid'), demo: false, lowerThird: false, brandingOff: true, title: 'Eid Mubarak', titleAr: 'عيد مبارك', subtitle: 'Wishing you and your families joy and peace', subtitleAr: 'كل عام وأنتم بخير', duration: 15, layout: 'fullscreen', start: '2027-03-09T00:00:00+03:00', end: '2027-03-13T23:59:00+03:00' }),
      ann({ id: 'ramadan', category: 'ramadan', title: 'Ramadan Kareem', titleAr: 'رمضان كريم', subtitle: 'Wishing everyone a blessed month', subtitleAr: 'أعاده الله علينا وعليكم بالخير', duration: 15, layout: 'fullscreen', start: '2027-02-07T00:00:00+03:00', end: '2027-03-08T23:59:00+03:00' }),
      ann({ id: 'evt2', category: 'events', type: 'countdown', title: 'Partner technology summit (sample)', subtitle: 'Date to be confirmed', countdownTo: isoDay(45, 9), duration: 15, status: 'draft' }),
      ann({ id: 'urgent', category: 'breaking', type: 'text', title: 'Fire drill at 11:00 today', titleAr: 'تمرين إخلاء الساعة ١١:٠٠ اليوم', subtitle: 'Please follow the instructions of floor wardens', priority: 'P1', duration: 20, status: 'draft' }),
      ann({ id: 'visit1', category: 'visitor', type: 'visitor', title: 'GBM Qatar welcomes', subtitle: 'Demo Guest · Example Company', description: 'Quarterly business review', duration: 20, status: 'draft' })
    ];
    const order = ['open', 'qnd', 'qndvid', 'exec1', 'welcomevid', 'social', 'join1', 'idc', 'gov1', 'prof', 'tech1', 'cyber1', 'evt1', 'gov3', 'join2', 'hr1', 'recog1', 'eid', 'ramadan', 'close'];
    return {
      version: 2,
      announcements: A,
      playlists: [
        { id: 'main', name: 'Main office loop', items: order },
        { id: 'reception', name: 'Reception — profile & partners', items: ['open', 'qndvid', 'social', 'idc', 'prof', 'part1', 'tech1', 'evt1', 'close'] },
        { id: 'lounge', name: 'Employee lounge — HR & people', items: ['open', 'welcomevid', 'join1', 'join2', 'recog1', 'hr1', 'gov1', 'gov3', 'cyber1', 'qnd', 'close'] }
      ],
      ticker: [
        { id: 't1', text: 'Happy Qatar National Day from all of us at GBM Qatar', textAr: 'كل عام وقطر بخير', priority: 'high', enabled: true },
        { id: 't2', text: 'Welcome to our new joiners in Cloud and Security Solutions', enabled: true },
        { id: 't3', text: 'Report suspicious emails to IT Security', enabled: true },
        { id: 't4', text: 'DEMO CONTENT — all names and stories on this channel are fictional samples', enabled: true }
      ],
      screens: [
        { id: 'reception', name: 'Main Reception', location: 'Ground floor', playlist: 'reception', concept: 'network', lang: 'en' },
        { id: 'lounge', name: 'Employee Lounge', location: '2nd floor', playlist: 'lounge', concept: 'studio', lang: 'bi' },
        { id: 'exec', name: 'Executive Floor', location: '5th floor', playlist: 'main', concept: 'minimal', lang: 'en' },
        { id: 'booth', name: 'Exhibition Booth', location: 'Mobile', playlist: 'main', concept: 'network', lang: 'en' }
      ],
      override: null,
      acks: {},
      settings: { introMode: 'always', upNext: true, tickerSpeed: 90, tickerVisible: true, safeMargin: 3, defaultConcept: 'network', audio: false },
      trash: [],
      media: DEMO_MEDIA.slice()
    };
  }

  function load() {
    try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.version === 2) return s; } catch (e) {}
    const s = seed(); localStorage.setItem(KEY, JSON.stringify(s)); return s;
  }
  function save(s, why) {
    localStorage.setItem(KEY, JSON.stringify(s));
    if (chan) chan.postMessage({ t: 'state', why: why || '' });
  }
  function reset() { localStorage.removeItem(KEY); localStorage.removeItem(LOG_KEY); const s = load(); save(s, 'reset'); return s; }
  function subscribe(fn) {
    if (chan) chan.addEventListener('message', e => fn(e.data));
    else global.addEventListener('storage', e => { if (e.key === KEY || e.key === HB_KEY) fn({ t: e.key === KEY ? 'state' : 'hb' }); });
  }

  /* ---------- heartbeats & proof of play ---------- */
  function heartbeat(screenId, info) {
    let hb = {}; try { hb = JSON.parse(localStorage.getItem(HB_KEY)) || {}; } catch (e) {}
    hb[screenId] = Object.assign({ at: Date.now() }, info);
    localStorage.setItem(HB_KEY, JSON.stringify(hb));
    if (chan) chan.postMessage({ t: 'hb', screen: screenId });
  }
  function heartbeats() { try { return JSON.parse(localStorage.getItem(HB_KEY)) || {}; } catch (e) { return {}; } }
  function logPlay(entry) {
    let l = []; try { l = JSON.parse(localStorage.getItem(LOG_KEY)) || []; } catch (e) {}
    l.push(entry); if (l.length > 1000) l = l.slice(-1000);
    localStorage.setItem(LOG_KEY, JSON.stringify(l));
  }
  function playLog() { try { return JSON.parse(localStorage.getItem(LOG_KEY)) || []; } catch (e) { return []; } }

  /* ---------- scheduling & priority engine ---------- */
  function whyNot(a, at, screenId) {
    const t = at || Date.now();
    if (!a) return 'missing';
    if (a.deleted) return 'deleted';
    if (a.hidden) return 'hidden';
    if (a.status === 'draft') return 'draft';
    if (a.status === 'pending') return 'awaiting approval';
    if (a.status === 'rejected') return 'rejected';
    if (a.category === 'government' && !a.verified) return 'unverified source';
    if (a.start && Date.parse(a.start) > t) return 'scheduled';
    if (a.end && Date.parse(a.end) <= t) return 'expired';
    if (screenId && a.targets && !a.targets.includes('all') && !a.targets.includes(screenId)) return 'not targeted';
    return null;
  }
  function eligible(state, playlistId, at, screenId) {
    const pl = state.playlists.find(p => p.id === playlistId) || state.playlists[0];
    const byId = Object.fromEntries(state.announcements.map(a => [a.id, a]));
    // Deterministic: playlist order is the play order. P0/P1 interruptions are handled by overrides;
    // P2 items only become eligible inside their schedule window; expired/hidden/unapproved items drop out.
    return pl.items.map(id => byId[id]).filter(a => !whyNot(a, at, screenId));
  }
  function activeOverride(state, screenId, at) {
    const o = state.override; const t = at || Date.now();
    if (!o) return null;
    if (o.dismissed) return null;
    if (o.expiresAt && Date.parse(o.expiresAt) <= t) return null;
    if (screenId && o.targets && !o.targets.includes('all') && !o.targets.includes(screenId)) return null;
    return o;
  }
  function itemSeconds(a, s) { const intro = (a.intro && a.intro.enabled) ? (+a.intro.duration || 0) : 0; return intro + (+a.duration || 0) + 0.8; }

  /* ---------- IndexedDB media store ---------- */
  let dbp = null;
  function db() {
    if (!dbp) dbp = new Promise((res, rej) => { const r = indexedDB.open('gbmlive-media', 1); r.onupgradeneeded = () => r.result.createObjectStore('m'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    return dbp;
  }
  async function mediaPut(blob) {
    const id = uid('med'); const d = await db();
    await new Promise((res, rej) => { const tx = d.transaction('m', 'readwrite'); tx.objectStore('m').put(blob, id); tx.oncomplete = res; tx.onerror = () => rej(tx.error); });
    return id;
  }
  const urlCache = {};
  async function mediaURL(id) {
    if (!id) return null; if (typeof id === 'object') { if (id.src) return id.src; id = id.id; if (!id) return null; }
    if (urlCache[id]) return urlCache[id];
    const d = await db();
    const blob = await new Promise((res) => { const g = d.transaction('m').objectStore('m').get(id); g.onsuccess = () => res(g.result); g.onerror = () => res(null); });
    if (!blob) return null; return (urlCache[id] = URL.createObjectURL(blob));
  }

  /* ---------- time helpers (Doha) ---------- */
  function dohaTime(d) { return new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).format(d || new Date()); }
  function dohaDate(d, lang) { return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-QA' : 'en-GB', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(d || new Date()); }
  function hijriDate(d) { try { return new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { timeZone: TZ, day: 'numeric', month: 'long', year: 'numeric' }).format(d || new Date()); } catch (e) { return ''; } }
  function fmtDur(s) { s = Math.round(s); const m = Math.floor(s / 60), r = s % 60; return m ? `${m}m ${String(r).padStart(2, '0')}s` : `${r}s`; }

  global.GBM = { KEY, TZ, BRAND, CATEGORIES, INTRO_TEMPLATES, INTRO_DEFAULT_SEC, PRIORITY, uid, ann, seed, load, save, reset, subscribe,
    heartbeat, heartbeats, logPlay, playLog, whyNot, eligible, activeOverride, itemSeconds, mediaPut, mediaURL, dohaTime, dohaDate, hijriDate, fmtDur };
})(window);
