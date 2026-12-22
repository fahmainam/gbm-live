/* GBM LIVE — shared core: state store, demo seed, media store, scheduling engine.
   Two modes:
   - Server mode (the Cloudflare deployment): state, accounts, publishing, TVs and media live on the
     GBM LIVE server (/api). Everyone sees the same channel.
   - Local mode (opened as plain files, or the Claude preview): localStorage + IndexedDB in this browser. */
(function (global) {
  'use strict';
  const KEY = 'gbmlive.state.v3';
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
    management: { name: 'Message from Management', ar: 'رسالة الإدارة', color: '#14213D', accent: '#C9D1DB', intro: 'executive', icon: '◈' },
    technology: { name: 'Technology News', ar: 'أخبار التقنية', color: '#0E4D92', accent: '#3FC1E0', intro: 'tech', icon: '⬡' },
    partner:    { name: 'Partner News', ar: 'أخبار الشركاء', color: '#204E4A', accent: '#6DBD4F', intro: 'tech', icon: '⟡' },
    government: { name: 'Government Updates', ar: 'تحديثات حكومية', color: '#3B3F4A', accent: '#C9D1DB', intro: 'minimal', icon: '▣' },
    recognition:{ name: 'Employee Recognition', ar: 'تكريم الموظفين', color: '#1B2A4A', accent: '#C9A227', intro: 'network', icon: '✦' },
    events:     { name: 'Upcoming Events', ar: 'فعاليات قادمة', color: '#0B4F6C', accent: '#6DBD4F', intro: 'network', icon: '◷' },
    cyber:      { name: 'Cybersecurity Alert', ar: 'تنبيه أمن سيبراني', color: '#1D2B53', accent: '#F2A900', intro: 'tech', icon: '⛨' },
    hr:         { name: 'HR Announcement', ar: 'إعلان الموارد البشرية', color: '#25476A', accent: '#6DBD4F', intro: 'minimal', icon: '●' },
    eid:        { name: 'Eid Greetings', ar: 'تهنئة العيد', color: '#0F3D3E', accent: '#C9A227', intro: 'eid', icon: '☾' },
    ramadan:    { name: 'Ramadan Greetings', ar: 'تهنئة رمضان', color: '#1A1A40', accent: '#C9A227', intro: 'ramadan', icon: '☾' },
    nationalday:{ name: 'Qatar National Day', ar: 'اليوم الوطني', color: '#8A1538', accent: '#FFFFFF', intro: 'national', icon: '✧' },
    safety:     { name: 'Health and Safety', ar: 'الصحة والسلامة', color: '#2E5E4E', accent: '#6DBD4F', intro: 'minimal', icon: '✚' },
    profile:    { name: 'Corporate Profile', ar: 'الملف المؤسسي', color: '#0B2545', accent: '#6DBD4F', intro: 'network', icon: '◆' },
    birthday:   { name: 'Employee Birthday', ar: 'عيد ميلاد سعيد', color: '#2B3B93', accent: '#F2C14E', intro: 'birthday', icon: '✿' },
    visitor:    { name: 'Welcome', ar: 'أهلاً وسهلاً', color: '#0B2545', accent: '#6DBD4F', intro: 'minimal', icon: '✋' },
    channel:    { name: 'GBM LIVE', ar: 'جي بي إم لايف', color: '#06142B', accent: '#6DBD4F', intro: 'none', icon: '●' }
  };

  const INTRO_TEMPLATES = {
    none: 'No introduction', network: '01 · GBM News Network', breaking: '02 · Breaking News',
    joiner: '03 · New Joiner Reveal', tech: '04 · Technology Spotlight', national: '05 · Qatar National Day',
    seasonal: '06 · Ramadan & Eid Crescent', executive: '07 · Message from Management', minimal: '08 · Minimal Corporate', birthday: '09 · Happy Birthday',
    ramadan: '10 · Ramadan Lanterns', eid: '11 · Eid Celebration', iftar: '12 · Desert Dusk (Ramadan & Eid)'
  };
  const INTRO_DEFAULT_SEC = { none: 0, network: 4.5, breaking: 3.5, joiner: 6, tech: 4, national: 5, seasonal: 5, executive: 4.5, minimal: 3, birthday: 5, ramadan: 5, eid: 5, iftar: 5 };
  // Background designs behind an announcement with no picture or video ('' follows the category)
  const BG_DESIGNS = { '': 'Match the category', ramadan: 'Ramadan Lanterns', eid: 'Eid Celebration', iftar: 'Desert Dusk', seasonal: 'Crescent & Lights', national: 'Qatar National Day', brand: 'GBM Brand', network: 'GBM News Network', tech: 'Technology', executive: 'Management' };
  const SEASONAL_BG = ['ramadan', 'eid', 'iftar', 'seasonal'];
  // default colours of the seasonal designs (the same as intros.js PAL)
  const BG_PAL = { seasonal: ['#123E4A', '#050B1E', '#E8C766'], ramadan: ['#2A2366', '#070A24', '#F2C14E'], eid: ['#0F5C57', '#03201F', '#E8C766'], iftar: ['#E0794A', '#2B1048', '#FFD27A'] };
  // Built-in teasers plus the custom ones made in Motion Graphics (settings.motion keys starting cx_).
  function teaserList(settings) {
    const m = (settings && settings.motion) || {}; const out = Object.entries(INTRO_TEMPLATES); let n = out.length - 1;
    Object.entries(m).filter(([k, v]) => /^cx_/.test(k) && v && v.custom).sort((a, b) => String(a[1].created || '').localeCompare(String(b[1].created || '')))
      .forEach(([k, v]) => out.push([k, String(++n).padStart(2, '0') + ' · ' + (v.name || 'Custom teaser')]));
    return out;
  }
  function teaserName(settings, k) { const e = teaserList(settings).find(x => x[0] === k); return e ? e[1] : 'Removed teaser'; }
  function teaserSec(settings, k) { const v = ((settings || {}).motion || {})[k]; return (v && v.duration) || INTRO_DEFAULT_SEC[k] || 5; }
  function teaserBase(settings, k) { const v = ((settings || {}).motion || {})[k]; return v && v.custom ? (v.base || 'network') : (INTRO_TEMPLATES[k] ? k : 'network'); }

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
    const md = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, month: '2-digit', day: '2-digit' }).format(new Date());
    const today0 = new Date(new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date()) + 'T00:00:00+03:00');
    A.push(ann({ id: 'bday1', category: 'birthday', type: 'birthday', title: 'Happy Birthday, Mariam Khalid', subtitle: 'Project Coordinator · Projects', description: 'Wishing you a wonderful birthday and a fantastic year ahead.', person: { name: 'Mariam Khalid', title: 'Project Coordinator (sample)', dept: 'Projects', initials: 'MK', dob: md.replace('/', '-') }, duration: 15, start: today0.toISOString(), end: new Date(today0.getTime() + 864e5 - 60e3).toISOString() }));
    const order = ['open', 'qnd', 'qndvid', 'exec1', 'welcomevid', 'social', 'join1', 'idc', 'gov1', 'prof', 'tech1', 'cyber1', 'evt1', 'gov3', 'join2', 'hr1', 'recog1', 'eid', 'ramadan', 'close'];
    return {
      version: 3,
      announcements: A,
      // Broadcast timelines by audience. Each TV account is assigned the timelines it may show.
      playlists: [
        { id: 'main', name: 'General', audience: 'all', items: order.slice(0, -1).concat(['bday1', 'close']) },
        { id: 'partners', name: 'Guest room', audience: 'guests', items: ['open', 'qndvid', 'social', 'idc', 'prof', 'part1', 'tech1', 'evt1', 'close'] }
      ],
      ticker: [
        { id: 't1', text: 'Happy Qatar National Day from all of us at GBM Qatar', textAr: 'كل عام وقطر بخير', priority: 'high', enabled: true },
        { id: 't2', text: 'Welcome to our new joiners in Cloud and Security Solutions', enabled: true },
        { id: 't3', text: 'Report suspicious emails to IT Security', enabled: true },
        { id: 't4', text: 'DEMO CONTENT — all names and stories on this channel are fictional samples', enabled: true }
      ],
      screens: [
        { id: 'reception', name: 'Main Reception', location: 'Ground floor', playlist: 'partners', concept: 'network', lang: 'en' },
        { id: 'lounge', name: 'Employee Lounge', location: '2nd floor', playlist: 'main', concept: 'studio', lang: 'bi' },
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
    if (remote.on) { if (!remote.cache) remote.cache = seed(); return remote.cache; }
    try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.version === 3) return s; } catch (e) {}
    const s = seed(); localStorage.setItem(KEY, JSON.stringify(s)); return s;
  }
  function save(s, why) {
    if (remote.on) { remote.cache = s; remote.queuePush(why); return; }
    localStorage.setItem(KEY, JSON.stringify(s));
    if (chan) chan.postMessage({ t: 'state', why: why || '' });
  }
  function reset() { if (remote.on) { const s = seed(); s.media = DEMO_MEDIA.slice(); save(s, 'reset'); return s; } localStorage.removeItem(KEY); localStorage.removeItem(LOG_KEY); const s = load(); save(s, 'reset'); return s; }
  function subscribe(fn) {
    if (remote.on) { remote.listeners.push(fn); remote.connect(); return; }
    if (chan) chan.addEventListener('message', e => fn(e.data));
    else global.addEventListener('storage', e => { if (e.key === KEY || e.key === HB_KEY) fn({ t: e.key === KEY ? 'state' : 'hb' }); });
  }

  /* ---------- heartbeats & proof of play ---------- */
  function heartbeat(screenId, info) {
    if (remote.on) {
      // Send only when what's on screen changes, or every 30 s, to keep the server quiet (and free).
      const l = remote.lastHb || {};
      if (remote.kind === 'tv' && (info.ann !== l.ann || info.ack !== l.ack || info.now !== l.now || Date.now() - (l.at || 0) > 30000)) { remote.lastHb = Object.assign({ at: Date.now() }, info); remote.send(Object.assign({ t: 'hb' }, info)); }
      return;
    }
    let hb = {}; try { hb = JSON.parse(localStorage.getItem(HB_KEY)) || {}; } catch (e) {}
    hb[screenId] = Object.assign({ at: Date.now() }, info);
    localStorage.setItem(HB_KEY, JSON.stringify(hb));
    if (chan) chan.postMessage({ t: 'hb', screen: screenId });
  }
  function heartbeats() { if (remote.on) return Object.fromEntries((remote.tvs || []).filter(t => t.online).map(t => [t.id, { at: t.lastSeen, now: t.now, ann: t.ann, app: t.app, res: t.res, ack: t.ack }])); try { return JSON.parse(localStorage.getItem(HB_KEY)) || {}; } catch (e) { return {}; } }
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
  // Ordered media of an announcement: its gallery when it has one, else its single media.
  function mediaList(a) { if (!a) return []; if (Array.isArray(a.gallery) && a.gallery.length) return a.gallery.filter(m => m && (m.id || m.src)); return a.media && (a.media.id || a.media.src) ? [a.media] : []; }
  function itemSeconds(a, s) { const intro = (a.intro && a.intro.enabled) ? (+a.intro.duration || 0) : 0; return intro + (+a.duration || 0) + 0.8; }

  /* ---------- IndexedDB media store ---------- */
  let dbp = null;
  function db() {
    if (!dbp) dbp = new Promise((res, rej) => { const r = indexedDB.open('gbmlive-media', 1); r.onupgradeneeded = () => r.result.createObjectStore('m'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    return dbp;
  }
  async function mediaPut(blob, onProgress) {
    if (remote.on && blob.size > 8 * 1048576 && blob.type !== 'image/svg+xml') return bigUpload(blob, onProgress);
    if (remote.on) {
      const r = await fetch('/api/media', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': blob.type || 'application/octet-stream', 'x-file-name': encodeURIComponent(blob.name || 'upload'), 'x-gbm-client': remote.kind }, body: blob });
      const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'Upload failed'); return j.id;
    }
    const id = uid('med'); const d = await db();
    await new Promise((res, rej) => { const tx = d.transaction('m', 'readwrite'); tx.objectStore('m').put(blob, id); tx.oncomplete = res; tx.onerror = () => rej(tx.error); });
    return id;
  }
  // Large files go up in parts (each retried up to 3 times), so big videos are not cut off.
  async function bigUpload(blob, onProgress) {
    const hd = { 'content-type': 'application/json', 'x-gbm-client': remote.kind };
    const call = async (url, opt) => { const r = await fetch(url, Object.assign({ credentials: 'same-origin' }, opt)); const j = await r.json().catch(() => ({})); if (!r.ok) { const e = new Error(j.error || 'Upload failed (' + r.status + ')'); e.status = r.status; throw e; } return j; };
    const s = await call('/api/media/upload', { method: 'POST', headers: hd, body: JSON.stringify({ name: blob.name || 'upload', type: blob.type, size: blob.size }) });
    for (let p = 0; p < s.parts; p++) {
      const part = blob.slice(p * s.partSize, Math.min(blob.size, (p + 1) * s.partSize));
      for (let tries = 1; ; tries++) {
        try { await call(`/api/media/upload/${s.id}?part=${p}`, { method: 'PUT', headers: { 'content-type': 'application/octet-stream', 'x-gbm-client': remote.kind }, body: part }); break; }
        catch (e) { if (tries >= 3 || (e.status && e.status < 500 && e.status !== 408 && e.status !== 429)) throw e; await new Promise(r => setTimeout(r, 1500 * tries)); }
      }
      if (onProgress) onProgress((p + 1) / s.parts);
    }
    return (await call(`/api/media/upload/${s.id}/done`, { method: 'POST', headers: hd })).id;
  }
  const urlCache = {};
  async function mediaURL(id) {
    if (!id) return null; if (typeof id === 'object') { if (id.src) return id.src; id = id.id; if (!id) return null; }
    if (urlCache[id]) return urlCache[id];
    if (/^md_[a-f0-9]{16}$/.test(id)) return '/api/media/' + id + (remote.shareKey ? '?k=' + remote.shareKey : '');
    if (remote.on) return null;
    const d = await db();
    const blob = await new Promise((res) => { const g = d.transaction('m').objectStore('m').get(id); g.onsuccess = () => res(g.result); g.onerror = () => res(null); });
    if (!blob) return null; return (urlCache[id] = URL.createObjectURL(blob));
  }

  // A random id for this browser, so a broadcast link can count how many screens play it. Not linked to a person.
  function viewerId() { let v = localStorage.getItem('gbmlive.viewer'); if (!v) { v = [...crypto.getRandomValues(new Uint8Array(8))].map(b => b.toString(36).padStart(2, '0')).join('').slice(0, 16); localStorage.setItem('gbmlive.viewer', v); } return v; }
  /* ---------- server mode ---------- */
  const remote = {
    on: false, kind: 'dash', user: null, perms: [], roles: {}, version: 0, cache: null, published: null, tv: null, tvs: [], listeners: [], ws: null, timer: 0, notes: [], pushing: false, again: false, setup: null,
    async api(method, path, body) {
      const r = await fetch('/api' + path, { method, credentials: 'same-origin', cache: 'no-store', headers: Object.assign({ 'x-gbm-client': remote.kind }, body !== undefined ? { 'content-type': 'application/json' } : {}), body: body !== undefined ? JSON.stringify(body) : undefined });
      const data = await r.json().catch(() => ({})); return { ok: r.ok, status: r.status, data };
    },
    emit(m) { remote.listeners.forEach(f => { try { f(m); } catch (e) { console.error(e); } }); },
    async pull(feedFor) {
      if (remote.kind === 'share') {
        const r = await remote.api('GET', '/share/feed?k=' + encodeURIComponent(remote.shareKey) + '&v=' + viewerId()); if (!r.ok) return r;
        remote.cache = r.data.state; remote.tv = r.data.tv; remote.publishedAt = r.data.publishedAt; return r;
      }
      if (remote.kind === 'tv' || feedFor) {
        const r = await remote.api('GET', !feedFor ? '/tv/feed' : /^tl:/.test(feedFor) ? '/preview/timeline?id=' + encodeURIComponent(feedFor.slice(3)) + '&concept=' + encodeURIComponent(remote.testLook || '') : '/preview/feed?device=' + encodeURIComponent(feedFor)); if (!r.ok) return r;
        if (feedFor) remote.feedFor = feedFor;
        remote.cache = r.data.state; remote.tv = r.data.tv; remote.publishedAt = r.data.publishedAt; return r;
      }
      const r = await remote.api('GET', '/state'); if (!r.ok) return r;
      remote.version = r.data.version; remote.published = r.data.published;
      const st = r.data.state && r.data.state.announcements ? r.data.state : null;
      remote.cache = st || seed(); remote.fresh = !st;
      remote.tvs = (r.data.state && r.data.state.screens) || []; remote.cache.screens = remote.mapTvs(remote.tvs); remote.cache.audit = (r.data.state && r.data.state.audit) || [];
      remote.cache.media = remote.cache.media || [];
      return r;
    },
    // A signed-in TV plays a timeline; the player calls that the screen's playlist.
    mapTvs(list) { return (list || []).map(t => Object.assign({}, t, { playlist: t.timeline })); },
    note(msg) { if (msg) remote.notes.push(msg); },
    queuePush() { clearTimeout(remote.timer); remote.timer = setTimeout(() => { remote.timer = 0; remote.push(); }, 250); },
    // Save anything still waiting, so a Publish sends the latest edits.
    async flush() { if (remote.timer) { clearTimeout(remote.timer); remote.timer = 0; await remote.push(); } while (remote.pushing) await new Promise(r => setTimeout(r, 50)); },
    async push() {
      if (remote.pushing) { remote.again = true; return; }
      remote.pushing = true; const notes = remote.notes.splice(0);
      const body = Object.assign({}, remote.cache); delete body.screens; delete body.audit; delete body.users;
      const r = await remote.api('PUT', '/state', { baseVersion: remote.version, state: body, auditAdd: notes });
      remote.pushing = false;
      if (r.ok) { remote.version = r.data.version; remote.fresh = false; if (r.data.published) { remote.published = r.data.published; remote.emit({ t: 'published' }); } }
      else if (r.status === 409) { await remote.pull(); remote.emit({ t: 'state', why: 'conflict', msg: r.data.error }); }
      else { await remote.pull(); remote.emit({ t: 'state', why: 'denied', msg: r.data.error || 'That change was not saved.' }); }
      if (remote.again) { remote.again = false; remote.push(); }
    },
    connect() {
      // A broadcast link has no account, so it checks for a new published version every 20 seconds instead.
      if (remote.kind === 'share') {
        if (remote.poll) return; let sig = JSON.stringify(remote.cache);
        remote.poll = setInterval(async () => { const r = await remote.pull(); if (!r.ok) { if (r.status === 404) location.reload(); return; } const n = JSON.stringify(remote.cache); if (n !== sig) { sig = n; remote.emit({ t: 'state', why: 'published' }); } }, 20000);
        return;
      }
      if (remote.ws || !remote.user) return;
      const ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/api/ws?as=' + remote.kind);
      remote.ws = ws; let ping;
      ws.onopen = () => { remote.backoff = 1000; ping = setInterval(() => { try { ws.send('{"t":"ping"}'); } catch (e) {} }, 25000); if (remote.kind === 'dash') remote.refreshTvs(); if (remote.lastHb) { remote.lastHb.at = 0; } };
      ws.onmessage = async e => {
        let m; try { m = JSON.parse(e.data); } catch (x) { return; }
        if (m.t === 'signedout') { location.reload(); return; }
        if (remote.kind === 'tv' && m.t === 'feed') { await remote.pull(); remote.emit({ t: 'state', why: 'published' }); }
        if (remote.feedFor) { if (['feed', 'published', 'tvs', 'state'].includes(m.t)) { await remote.pull(remote.feedFor); remote.emit({ t: 'state', why: 'published' }); } return; }
        if (remote.kind === 'dash' && m.t === 'state' && m.version > remote.version && !remote.pushing && !remote.timer) { await remote.pull(); remote.emit({ t: 'state', why: 'remote' }); }
        if (remote.kind === 'dash' && m.t === 'published') { const r = await remote.api('GET', '/state'); if (r.ok) remote.published = r.data.published; remote.emit({ t: 'published' }); }
        if (remote.kind === 'dash' && (m.t === 'tvs' || m.t === 'hb')) { if (m.t === 'hb') { const t = remote.tvs.find(x => x.id === m.id); if (t) Object.assign(t, { lastSeen: m.at, now: m.now, ann: m.ann, ack: m.ack, online: true }); if (remote.cache) remote.cache.screens = remote.mapTvs(remote.tvs); remote.emit({ t: 'hb', id: m.id }); } else remote.refreshTvs(); }
      };
      ws.onclose = () => { clearInterval(ping); remote.ws = null; remote.backoff = Math.min(30000, (remote.backoff || 1000) * 2); setTimeout(remote.connect, remote.backoff); };
    },
    async refreshTvs() { const r = await remote.api('GET', '/tvs'); if (r.ok) { remote.tvs = r.data.tvs; if (remote.cache) remote.cache.screens = remote.mapTvs(remote.tvs); remote.emit({ t: 'tvs' }); } },
    send(m) { if (remote.ws && remote.ws.readyState === 1) remote.ws.send(JSON.stringify(m)); },
    async publish(timeline) { const r = await remote.api('POST', '/publish', timeline ? { timeline } : {}); if (r.ok) remote.published = r.data.published; return r; },
    async tvUpdate(id, patch) { const r = await remote.api('PATCH', '/tvs/' + encodeURIComponent(id), patch); if (r.ok) await remote.refreshTvs(); return r; }
  };
  // kind: 'dash' for the dashboard and its previews, 'tv' for a television.
  async function boot(kind) {
    remote.kind = kind;
    try { const h = await fetch('/api/health', { cache: 'no-store' }); const j = await h.json(); if (!h.ok || !j.server) return false; } catch (e) { return false; }
    remote.on = true;
    const me = await remote.api('GET', '/me');
    if (me.ok) { remote.user = me.data.user; remote.perms = me.data.perms; remote.roles = me.data.roles || {}; remote.device = me.data.device; }
    else { const su = await remote.api('GET', '/setup'); remote.setup = su.ok ? su.data : null; }
    if (remote.user && !remote.user.mustChange) await remote.pull();
    return true;
  }

  /* ---------- time helpers (Doha) ---------- */
  function dohaTime(d) { return new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).format(d || new Date()); }
  function dohaDate(d, lang) { return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-QA' : 'en-GB', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(d || new Date()); }
  function hijriDate(d) { try { return new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { timeZone: TZ, day: 'numeric', month: 'long', year: 'numeric' }).format(d || new Date()); } catch (e) { return ''; } }
  function fmtDur(s) { s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), r = s % 60; return h ? `${h}h ${String(m).padStart(2, '0')}m ${String(r).padStart(2, '0')}s` : m ? `${m}m ${String(r).padStart(2, '0')}s` : `${r}s`; }
  // 01:05:30 style, for playback lengths.
  function fmtHMS(s) { s = Math.max(0, Math.round(+s || 0)); return [Math.floor(s / 3600), Math.floor(s % 3600 / 60), s % 60].map(n => String(n).padStart(2, '0')).join(':'); }

  // Every password box on any page (sign-in, first password, setup, TV) gets a Show/Hide button.
  function addShowPassword(input) {
    if (input.dataset.pw) return; input.dataset.pw = '1';
    const wrap = document.createElement('span'); wrap.className = 'pw-wrap';
    input.parentNode.insertBefore(wrap, input); wrap.appendChild(input);
    const b = document.createElement('button'); b.type = 'button'; b.className = 'pw-eye'; b.textContent = 'Show'; b.setAttribute('aria-label', 'Show password'); b.setAttribute('aria-pressed', 'false');
    b.onclick = e => { e.preventDefault(); const show = input.type === 'password'; input.type = show ? 'text' : 'password'; b.textContent = show ? 'Hide' : 'Show'; b.setAttribute('aria-label', show ? 'Hide password' : 'Show password'); b.setAttribute('aria-pressed', String(show)); };
    wrap.appendChild(b);
    if (input.form) input.form.addEventListener('submit', () => { input.type = 'password'; b.textContent = 'Show'; b.setAttribute('aria-pressed', 'false'); }, true);
  }
  function watchPasswords() {
    const st = document.createElement('style');
    st.textContent = '.pw-wrap{position:relative;display:block}.pw-wrap>input{width:100%;padding-right:76px!important;box-sizing:border-box}' +
      '.pw-eye{position:absolute;right:6px;top:50%;transform:translateY(-50%);border:0;border-radius:6px;padding:5px 10px;font:600 13px/1.2 inherit;font-family:inherit;cursor:pointer;background:rgba(11,37,69,.88);color:#fff}' +
      '.pw-eye:hover{background:#2B3B93}.pw-eye:focus-visible{outline:3px solid #6DBD4F;outline-offset:2px}';
    document.head.appendChild(st);
    const scan = () => document.querySelectorAll('input[type=password]:not([data-pw])').forEach(addShowPassword);
    let t = 0; scan(); new MutationObserver(() => { if (!t) t = setTimeout(() => { t = 0; scan(); }, 60); }).observe(document.body, { childList: true, subtree: true });
  }
  if (document.body) watchPasswords(); else document.addEventListener('DOMContentLoaded', watchPasswords);

  global.GBM = { remote, boot, KEY, TZ, BRAND, CATEGORIES, INTRO_TEMPLATES, INTRO_DEFAULT_SEC, BG_DESIGNS, SEASONAL_BG, BG_PAL, teaserList, teaserName, teaserSec, teaserBase, fmtHMS, PRIORITY, uid, ann, seed, load, save, reset, subscribe,
    heartbeat, heartbeats, logPlay, playLog, whyNot, eligible, activeOverride, itemSeconds, mediaList, mediaPut, mediaURL, dohaTime, dohaDate, hijriDate, fmtDur };
})(window);
