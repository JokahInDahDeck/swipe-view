// ==UserScript==
// @name         Swipe view
// @namespace    swipe-view
// @version      1.12
// @description  Shows the photos and videos on the page you have open as a clean grid you can swipe through, without the ads.
// @match        *://*/*
// @noframes
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @grant        unsafeWindow
// @grant        GM_xmlhttpRequest
// @connect      imgbox.com
// @connect      postimg.cc
// @connect      postimages.org
// @connect      turboimagehost.com
// @connect      vipr.im
// @connect      imgspice.com
// @connect      ibb.co
// @connect      imgpv.com
// @connect      picstate.com
// @connect      pixhost.cc
// @connect      pixhost.to
// @connect      imagebam.com
// @connect      jokahindahdeck.github.io
// @connect      i.imgur.com
// @connect      pbs.twimg.com
// @connect      pics.wikifeet.com
// @connect      imagex1.sx.cdn.live
// @connect      atto.scrolller.com
// @connect      zepto.scrolller.com
// @sandbox      JavaScript
// @run-at       document-idle
// @updateURL    https://raw.githubusercontent.com/JokahInDahDeck/swipe-view/main/swipe-view.user.js
// @downloadURL  https://raw.githubusercontent.com/JokahInDahDeck/swipe-view/main/swipe-view.user.js
// ==/UserScript==
(() => {
  'use strict';
  const VERSION = '1.12';
  const AUTO_OPEN = false; // the bookmark copy sets this to true
  const MIN = 120;         // smaller pictures are treated as icons
  if (window.__swipeView) { window.__swipeView.open(); return; }

  // ---------- what is remembered (across sites in an add-on, on one site as a bookmark)
  const store = {
    get(k, other, strict) { // strict: an empty store gives [], one that can't be read gives null
      try {
        const v = typeof GM_getValue === 'function' ? GM_getValue(k) : localStorage.getItem('swipe-view-' + k);
        return v ? JSON.parse(v) : strict ? [] : other;
      } catch { return other; }
    },
    set(k, v) {
      try { typeof GM_setValue === 'function' ? GM_setValue(k, JSON.stringify(v)) : localStorage.setItem('swipe-view-' + k, JSON.stringify(v)); return true; } catch { return false; }
    },
  };
  const prefs = Object.assign({ big: false, auto: false, loud: false, full: true, ai: 0, spot: null, hidden: [] }, store.get('prefs', {}));
  const MENU = typeof GM_registerMenuCommand === 'function';
  // the adult words setting is only changed by its own switch: another tab that was open before can't bring an old value back
  const savePrefs = own => { if (!own) { const p = store.get('prefs', {}); prefs.adult = !!p.adult; prefs.ai = +p.ai || 0; } return store.set('prefs', prefs); };
  const adultWords = v => { prefs.adult = v; savePrefs(true); if (!ui) return; if (asked) { const t = asked.text; asked = null; search(t); } ui.chips.dataset.now = ''; if (!ui.find.hidden) chips(); };
  // Saved, as far as this website may know: only what was saved on it, or on a part of it (someone's blog.site.com is not the same as site.com).
  // The rest stays in the add-on's storage, is never put on the page, and is written back as it was
  let saved = [];
  const here = location.hostname.replace(/^www\./, ''), ours = s => { if (PRIVATE) return true; const a = String(s?.site || '').replace(/^www\./, ''); return a === here || a.endsWith('.' + here); };
  const HOMEPAGE = 'https://jokahindahdeck.github.io/swipe-view/saved.html';
  const PRIVATE = MENU && location.origin + location.pathname === HOMEPAGE && window.top === window.self;
  const TAB = !MENU; // the bookmark copy keeps its list in the site's own storage and has no page of its own
  const recall = () => { saved = store.get('saved', saved).filter(ours); };
  const markOf = s => { let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } a = Math.imul(a ^ a >>> 16, 2246822507) ^ Math.imul(b ^ b >>> 13, 3266489909); b = Math.imul(b ^ b >>> 16, 2246822507) ^ Math.imul(a ^ a >>> 13, 3266489909); return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36); };
  // kept only once there is a passcode, because only then can anything be moved to another device
  const goneFrom = (kind, ids) => { if (!ids.length || !store.get('teach', null)) return; const all = store.get('gone', null, true); if (!all) return; const g = Array.isArray(all) ? {} : all, old = Date.now() - 180 * 864e5, now1 = Object.fromEntries(Object.entries(g[kind] || {}).filter(x => x[1] > old).slice(-5000)); for (const i of ids) now1[i] = Date.now(); store.set('gone', { ...g, [kind]: now1 }); };
  const bare1 = ({ aiTags, aiMaybe, aiNo, ...s }) => JSON.stringify([s, aiNo || []]); // tags that the AI adds by itself are no change by the person
  const stamped = (before, after) => {
    const one = s => s.key + ' ' + s.site, was = new Map(before.map(s => [one(s), s])), t = Date.now(), out = after.map(s => { const w = was.get(one(s)); was.delete(one(s)); if (w === s || w && bare1(w) === bare1(s)) return s; const had = w?.folders || [], has = s.folders || [], fo = { ...s.fo }; for (const f of has) if (!had.includes(f)) fo[f] = t; for (const f of had) if (!has.includes(f)) fo[f] = -t; return { ...s, ...(Object.keys(fo).length ? { fo } : {}), ch: t }; });
    goneFrom('saved', [...was.keys()].map(markOf)); return out;
  };
  const resave = change => { const all = store.get('saved', null, true); if (!all) return false; const rest = all.filter(s => !ours(s)); const before = all.filter(ours); saved = stamped(before, change(before)); if (!PRIVATE) saved = saved.slice(0, 5000); return store.set('saved', [...saved, ...rest].sort((a, b) => (b.at || 0) - (a.at || 0))); };

  // ---------- folders
  const SYMS = {
    star: 'M12 3l2.700 5.800 6.300.7-4.700 4.300 1.300 6.200L12 16.900 6.400 20l1.300-6.200L3 9.500l6.300-.7z', heart: 'M12 20s-8-4.700-8-10.600A4.400 4.400 0 0 1 12 7a4.400 4.400 0 0 1 8 2.400C20 15.300 12 20 12 20z',
    moon: 'M19 14.500A8 8 0 0 1 9.500 5a8 8 0 1 0 9.500 9.500z', drop: 'M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z', leaf: 'M5 19C4 9 10 4 20 4c0 10-5 16-15 15z', bolt: 'M13 3L5 13.500h6L10 21l9-11h-6.500z',
    crown: 'M4 18V7l4.500 4L12 5l3.500 6L20 7v11z', flag: 'M6 21V4h13l-3 4.500 3 4.500H7', circle: 'M12 4a8 8 0 1 0 0 16a8 8 0 0 0 0-16z', square: 'M5 5h14v14H5z', triangle: 'M12 4l9 16H3z', diamond: 'M12 3l8 9-8 9-8-9z',
  };
  const HUES = { red: '#ff5a5f', orange: '#ff9f43', yellow: '#ffd93d', green: '#4cd07d', teal: '#3ecfcf', blue: '#5aa9ff', purple: '#b88cff', pink: '#ff7ac6' };
  const FOLDERS = 40;
  // null: the list can't be read, so it is left alone
  const binsRaw = () => { const v = store.get('folders', null, true); return Array.isArray(v) ? v : null; };
  const bins = () => (binsRaw() || []).filter(f => f && typeof f.id === 'string').map(f => ({ id: f.id, sym: Object.hasOwn(SYMS, f.sym) ? f.sym : 'circle', hue: Object.hasOwn(HUES, f.hue) ? f.hue : 'blue', name: PRIVATE ? String(f.name || '').slice(0, 60) : '' }));
  const binWord = f => `${f.hue[0].toUpperCase()}${f.hue.slice(1)} ${f.sym}`;
  const inBin = (it, id) => id[0] === ':' ? ownIn(it, id) : Array.isArray(it?.folders) && it.folders.includes(id);
  // without a colour, the one that this symbol, and then any symbol, has least
  const nextHue = sym => { const all = bins(), n = h => all.filter(f => f.hue === h && f.sym === sym).length * 100 + all.filter(f => f.hue === h).length; return Object.keys(HUES).reduce((a, b) => n(b) < n(a) ? b : a); };
  const makeBin = (sym, hue = nextHue(sym), name = '') => {
    const all = binsRaw(); if (!all) { toast('This browser didn’t let me read the folders'); return ''; } if (all.length >= FOLDERS) { toast(`${FOLDERS} folders is the most there can be`); return ''; }
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    if (store.set('folders', [...all, { id, sym, hue, name, at: Date.now(), ch: Date.now() }])) return id; toast('This browser didn’t let me save it'); return '';
  };
  const editBin = (id, to) => { const all = binsRaw(); if (all && !to) goneFrom('folders', [id]); return !!all && store.set('folders', to ? all.map(f => f?.id === id ? { ...f, ...to, ch: Date.now() } : f) : all.filter(f => f?.id !== id)); };
  const sorted = (s, ids) => { const { folders, ...rest } = s; return ids.length ? { ...rest, folders: ids } : rest; };
  // the picture of a folder: a symbol in its colour
  const badge1 = f => { const e = icon('f-' + f.sym, 'sym'); e.style.color = HUES[f.hue]; return e; };

  // ---------- small helpers
  // the same few addresses are taken apart many times for every picture, which is slow, so the parts are kept until the next scan
  const parts = new Map();
  const parse = u => {
    let p = parts.get(u); if (p) return p;
    try { const x = new URL(u, location.href); p = { name: x.hostname, host: x.host, path: x.pathname, abs: u && /^(https?|blob|data):$/.test(x.protocol) ? x.href : '' }; } catch { p = { name: '', host: '', path: '', abs: '' }; }
    if (!(u?.length > 2000)) parts.set(u, p);
    return p;
  };
  const host = u => parse(u).name, path = u => parse(u).path, abs = u => parse(u).abs;
  const family = u => host(u).split('.').slice(-2).join('.');
  const up = e => e.parentElement || e.getRootNode?.().host || null;
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const now = b => ({ behavior: 'instant', ...b });

  // ---------- telling ads from posts
  const AD_HOST = /(^|\.)(doubleclick\.net|googlesyndication\.com|googleadservices\.com|adservice\.google\.[a-z.]+|amazon-adsystem\.com|taboola\.com|outbrain\.com|criteo\.(com|net)|adnxs\.com|rubiconproject\.com|pubmatic\.com|openx\.net|mgid\.com|revcontent\.com|zergnet\.com|popads\.net|popcash\.net|propellerads\.com|adsterra\.com|exoclick\.com|exosrv\.com|exdynsrv\.com|juicyads\.com|trafficjunky\.(com|net)|trafficstars\.com|realsrv\.com|magsrv\.com|tsyndicate\.com|trafficfactory\.(com|biz)|ero-advertising\.com|plugrush\.com|adxpansion\.com|a-ads\.com|adnium\.com|twinrededge\.com|twinred\.com|adcash\.com|onclickads\.net|bidgear\.com|adskeeper\.com|yllix\.com|eroadvertising\.com|orbsrv\.com|afcdn\.net|clickadu\.com|hilltopads\.(com|net)|adform\.net|moatads\.com|media\.net|sharethrough\.com|teads\.tv)$/i;
  const AD_BOX = 'ins.adsbygoogle,[id^="google_ads"],[id^="div-gpt-ad"],[id^="taboola"],[class*="taboola"],[class*="outbrain"],.OUTBRAIN,[data-ad-slot],[data-ad-unit],[data-ad-client],[data-ad],shreddit-ad-post,shreddit-comments-page-ad,.promotedlink,[aria-label="Advertisement" i],[aria-label="Sponsored" i],a[rel~="sponsored"],.advert,.advertisement,.sponsored,.ad-container,.ad-banner,.ad-wrapper,.ad-slot,.banner-ad';
  const AD_WORD = /^\W*(ads?|adverts?|advertisements?|advertising|sponsored|promoted|paid partnership|(ads?|sponsored|promoted) by\b.{0,30}|anzeige|werbung|publicit[ée]|publicidad|реклама|広告|広告を閉じる)\W*$/i;
  const AD_SIZES = ['728x90', '970x90', '970x250', '300x250', '336x280', '300x600', '160x600', '120x600', '320x50', '320x100', '468x60', '315x300', '305x99', '308x286', '300x100', '300x50', '320x120', '900x250', '950x250'];
  const labels = new WeakMap();
  const saysAd = box => {
    // feeds reuse the same box for new posts, so remember the answer only while its text is the same
    const text = box.textContent, old = labels.get(box);
    if (old && old.text === text) return old.ad;
    let ad = false, n = 0;
    const w = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
    while (!ad && n++ < 200 && w.nextNode()) ad = AD_WORD.test(w.currentNode.data.trim());
    labels.set(box, { text, ad });
    return ad;
  };
  // the boxes around something that have at least two brothers of the same kind, from the inside out: a slide, a post, a section
  const rows = function* (el) {
    for (let a = el, i = 0; a && i < 12 && a !== document.body && a.offsetHeight < innerHeight * 2; a = up(a), i++) {
      const c = a.classList?.[0], p = a.parentElement; if (!c || !p || p.children.length < 3) continue;
      let n = 0; for (const k of p.children) if (k.tagName === a.tagName && k.classList[0] === c && ++n > 2) { yield a; break; }
    }
  };
  // What the linked pictures on this page have in common, counted once per scan. In a gallery most of them lead to pages of one sort on the same site.
  const PEOPLE = /^(u|users?|members?|profiles?|authors?|people|channels?|categor(y|ies)|cat|c|tags?|topics?|brands?|stores?|@.*)$/i;
  const shapeOf = u => {
    let x; try { x = new URL(u); } catch { return ''; }
    const s = x.pathname.split('/').filter(Boolean), last = s.pop() || '';
    return s.map(p => /\d/.test(p) ? '#' : p).join('/') + '/' + (/\.\w+$/.exec(last)?.[0] || '*') + '?' + (x.search && [...x.searchParams].map(p => p[0]).sort().join());
  };
  let survey = null;
  const surveyed = () => {
    if (survey) return survey;
    const sorts = new Map(), hosts = new Map(); let large = 0, main = null;
    for (const p of places) for (const m of p.querySelectorAll('a[href] img')) {
      const w = m.offsetWidth, t = m.offsetHeight; if (w < 60 || t < 50 || Math.max(w, t) < 75) continue;
      const a = m.closest('a[href]'); if (!/^https?:/.test(a.href) || isFile(path(a.href)) || m.closest(SKIP) && !m.closest('article,main')) continue;
      const own = family(a.href) === family(location.href); if (!own) continue;
      const k = shapeOf(a.href), s = sorts.get(k) || { k, links: new Set(), small: 0, tops: new Map(), rows: 0 }; sorts.set(k, s);
      if (PEOPLE.test(path(a.href).split('/')[1])) continue;
      if (!s.links.has(a.href)) { s.links.add(a.href); const y = Math.round(m.getBoundingClientRect().bottom / 24); s.tops.set(y, (s.tops.get(y) || 0) + 1); }
      if (w < MIN || t < 80) s.small++; else large++;
      const h0 = family(m.currentSrc || m.src); hosts.set(h0, (hosts.get(h0) || 0) + 1);
    }
    for (const s of sorts.values()) if (!main || s.links.size > main.links.size) main = s;
    let column = 0; for (const p of places) for (const m of p.querySelectorAll('img')) if (m.offsetWidth > innerWidth * .55 && m.offsetHeight > 200 && !m.closest('a[href],article,[role="article"]') && ++column > 4) break;
    const n = main?.links.size || 0, beside = n && [...main.tops.values()].filter(k => k > 1).reduce((a, b) => a + b, 0) > n * .5;
    return survey = { main: n > 5 && beside ? main.k : null, small: n > 5 && beside && main.small > large * .5, from: [...hosts].sort((a, b) => b[1] - a[1])[0]?.[0], column: column > 4 };
  };
  // a small thumbnail that is one of many, each with a page of its own
  const oneOfMany = el => { const s = surveyed(), a = s.small && el.closest('a[href]'); return !!a && shapeOf(a.href) === s.main && family(a.href) === family(location.href); };
  // signs of an advert in a picture that leads away from the site; none of them is enough alone
  const OUT = /(^|\/)(out|go|goto|click|clk|cl|redirect|redir|away|exit|track(er|ing)?|visit|ad[sv]?|adclick|adserver|banners?|aff(iliates?)?|promo|sponsors?)(\d*\.(php|cgi|aspx?)|\/|$)/i;
  const PAID = /[?&](aff\w*|afno|click_?id|campaign\w*|utm_(source|medium|campaign)|zone\w*|banner\w*|ad_?id|creative\w*|sub_?id\d?|s\d|trk|psid|pid|site_?id|ref(_?id|er\w*)?|promo\w*|offer\w*|tour)=/i;
  const AD_NAME = /^(www\d*\.)?(ads?|adserv\w*|adv|banners?|creatives?|track\w*|click\w*|clk|go|promo\w*|aff\w*|traffic\w*|syndicat\w*|delivery|serve\w*)\d*[.-]/i;
  const AD_PATH = /(^|[/_-])(ads?|adverts?|advertis\w+|banners?|sponsors?|promos?)\d*(?=[/_.-])/i;
  const SAME = /(^|\.)(flickr|staticflickr|twitter|x|twimg|t|redd|reddit|redditmedia|youtu|youtube|ytimg|instagram|cdninstagram|facebook|fbcdn|deviantart|wixmp|artstation|imgur|tumblr|pinterest|pinimg|vimeo|vimeocdn|giphy|tenor|bsky|patreon|patreonusercontent)\.(com|it|be|co|app|net)$/i;
  const nearSize = (w, t) => AD_SIZES.some(s => { const [a, b] = s.split('x'); return Math.abs(a - w) < 3 && Math.abs(b - t) < 3; });
  const leads = (el, src, link) => {
    const a = el.closest('a[href]'), away = family(link) !== family(location.href), p = path(link);
    if (!away && !OUT.test(p) || isFile(p)) return 0;
    if (el.closest('article,[role="article"],shreddit-post') && !AD_NAME.test(host(link)) && !PAID.test(link)) return 0; // a post in a feed that shares a link
    const s = surveyed(), foreign = src && family(src) !== family(location.href) && family(src) !== family(link) && family(src) !== s.from; let n = 0;
    if (!away && shapeOf(link) === s.main) return 0; // here all posts go through such an address
    if (SAME.test(host(link)) || SAME.test(host(src)) && family(src) !== s.from) return 0;
    if (s.main) n += 2;                                                          // the odd one out in a gallery
    if (OUT.test(p) || PAID.test(link) || AD_NAME.test(host(link))) n += 2;
    if (AD_NAME.test(host(src)) && foreign || AD_PATH.test(path(src))) n += 2;
    if (nearSize(el.offsetWidth, el.offsetHeight) || nearSize(el.naturalWidth, el.naturalHeight)) n += 3;
    if (foreign || family(src) === family(link) && s.main && family(src) !== s.from) n++;
    if (/nofollow|sponsored/i.test(a?.rel)) n++;
    if (/\.gif$/i.test(path(src))) n++;
    for (let e = el, i = 0; e && n < 3 && i < 8 && e !== document.body; e = up(e), i++) if (/^(fixed|sticky)$/.test(getComputedStyle(e).position)) { n++; break; }
    return n;
  };
  // boxes that are named after what they hold; a box around half the page ("with-ads") says nothing
  const AD_CLASS = /(^|[\s_-])(ads?|adv|advert(s|ising|isements?)?|ad-?(box|zone|spot|unit|slot|space|frame|holder|wrap(per)?|container|banner|block|code|link|img|image|cell|item|row)s?|sponsor(ed|s)?|dfp|native-?ads?|exo-?\w*|(top|side|bottom|footer|header|mobile|under-?player)-?(ad|banner)s?)\d*(?=[\s_-]|$)/i;
  let verdicts = new WeakMap();
  const adBox = e => {
    let v = verdicts.get(e); if (v !== undefined) return v;
    const n = (e.getAttribute('class') || '') + ' ' + (e.id || ''), k = n.length > 1 && n.length < 300 && AD_CLASS.exec(n);
    v = !!k && e.querySelectorAll('img,video').length < 5;
    if (v) { const c = [...e.classList].find(c => AD_CLASS.test(c)); if (c && document.querySelectorAll('.' + c.replace(/[^\w-]/g, '\\$&')).length > 6) v = false; } // a site with small ads as its posts
    verdicts.set(e, v); return v;
  };
  const isAd = (el, src, link) => {
    if (AD_HOST.test(host(src)) || link && AD_HOST.test(host(link))) return true;
    if (link && host(link) !== location.hostname) {
      const r = el.getBoundingClientRect();
      if (AD_SIZES.includes(Math.round(r.width) + 'x' + Math.round(r.height))) return true;
    }
    if (link && leads(el, src, link) > 2) return true;
    for (let e = el, i = 0; e && i < 8 && e !== document.body; e = up(e), i++) {
      if (adBox(e)) return true;
      if (i && i < 5 && e.childElementCount < 6 && e.textContent.length < 60 && AD_WORD.test(e.textContent.trim()) && e.querySelectorAll('img,video').length < 3) return true; // nothing but the picture and "Advertisement"
    }
    for (let e = el, i = 0; e && i < 25; e = up(e), i++) {
      if (e === document.body) break;
      if (e.matches(AD_BOX)) return true;
      if (e.matches('.ad,.ads') && document.querySelectorAll('.ad,.ads').length < 7) return true; // many of them: a site with small ads as its posts
      // one post among several; a long news story also holds the word "Advertisement"
      if (e.matches('article,[role="article"],li,figure') && e.offsetHeight < innerHeight * 2 && document.getElementsByTagName(e.tagName).length > 2 && saysAd(e)) return true;
    }
    for (const b of rows(el)) if (b.textContent.trim()) { if (saysAd(b)) return true; break; } // the innermost one with words is the post
    return false;
  };

  // ---------- finding photos and videos
  const IMG = /\.(jpe?g|jfif|pjpeg|png|apng|webp|gif|avif|bmp|heic|jxl)$/i, VID = /\.(mp4|webm|m4v|mov|ogv|m3u8|gifv)$/i;
  const THUMB = /\/(amplify_video_thumb|ext_tw_video_thumb|tweet_video_thumb)\//;
  const EMBED = /^https?:\/\/((www\.)?youtube(-nocookie)?\.com\/embed\/|player\.vimeo\.com\/video\/|streamable\.com\/[eo]\/|(www\.)?redgifs\.com\/ifr\/|(www\.|geo\.)?dailymotion\.com\/(embed|player)|clips\.twitch\.tv\/embed|(www\.)?tiktok\.com\/(embed|player))/i;
  const SKIP = 'header,nav,footer,[role="banner"],[role="navigation"]';
  // the same picture is often listed at several sizes: compare by address without the size part
  const SIZE = /[-_](\d{3,4})x(\d{2,4})?(?=(@[23]x)?\.\w+$)/;
  const keyOf = u => {
    if (!/^https?:/.test(u)) return u;
    const x = parse(u);
    return IMG.test(x.path) || VID.test(x.path) || x.name === 'pbs.twimg.com' ? x.host + x.path.replace(SIZE, '') : u;
  };
  const sizeIn = u => +(SIZE.exec(path(u))?.[1] || 1e5); // no size in the name: the original
  // sites that name the size in the address; if the bigger one is missing, the card falls back to the original
  const enlarge = u => {
    const h = host(u);
    if (h === 'pbs.twimg.com') return u.replace(/([?&]name=)\w+/, '$1large');
    if (h === 'i.pinimg.com') return u.replace(/\/(\d+x\d*(_RS)?)\//, '/736x/');
    if (/\.artstation\.com$/.test(h)) return u.replace(/\/(smaller_square|small_square|small|medium)\//, '/large/');
    if (/\.(blogspot\.com|googleusercontent\.com)$/.test(h)) return u.replace(/\/(s|w)\d{2,3}(-[^/]*)?\//, '/s1600/');
    return u;
  };
  const playable = u => /(^|\.)imgur\.com$/.test(host(u)) ? u.replace(/\.gifv(?=$|[?#])/i, '.mp4') : u;
  // forums also link to files as photo-jpg.123, or to the picture's own address without its "thumb" part
  const FORUM = /^(?!.*\/threads\/).*[-.](jpe?g|png|gif|webp|avif|mp4|webm|mov)\.\d+\/?$/i; // but /threads/my-best-gif.123 is a topic
  // on wikis the page about a picture is called File:name.jpg; that is a page, not the picture
  const isFile = p => (IMG.test(p) || VID.test(p)) && !/\/[^/:]+(:|%3a)[^/]+$/i.test(p);
  const wikiName = u => { const m = /\/[^/:]+(?::|%3a)([^/]+)\.\w+$/i.exec(path(u)); try { return m ? decodeURIComponent(m[1]).replace(/_/g, ' ') : ''; } catch { return ''; } };
  // wikis name the width in the address; a wider one than the original does not exist
  const wider = (u, original) => {
    if (!/\/thumb\/.+\/\d+px-/.test(u)) return u;
    return original && original <= 960 && !/\.(svg|webm|ogv|pdf|tiff?)\/\d+px-/i.test(u) ? u.replace('/thumb/', '/').replace(/\/\d+px-[^/]*$/, '') : u.replace(/\/(\d+)px-/, (m, w) => w < 960 ? '/960px-' : m);
  };
  // the sharpest copy the browser can play, but not above 720 lines, to spare mobile data
  const sourceOf = el => {
    const all = [...el.querySelectorAll('source')].filter(s => (s.src || s.dataset.src) && (!s.type || el.canPlayType(s.type)));
    const files = all.filter(s => !/\.(m3u8|mpd)$/i.test(path(s.src))), lines = s => +(s.dataset.height || s.getAttribute('size') || s.getAttribute('res') || /(\d{3,4})p\b/.exec((s.getAttribute('label') || '') + ' ' + s.src)?.[1]) || 0;
    return files.filter(s => lines(s) <= 720).sort((a, b) => lines(b) - lines(a))[0] || files[0] || all[0];
  };
  const TILES = 'figure,[class*="gallery" i],[class*="thumb" i]'; // where smaller pictures are still posts
  const isClip = u => VID.test(path(u)) || /^(mp4|webm|mov)$/i.test(FORUM.exec(path(u))?.[1] || '');
  const unthumbed = (a, b) => {
    if (!b || path(a) !== path(b) || !/[?&](t|thumb|thumbnail|preview|size|w|width)=/i.test(b)) return false;
    const y = new URL(b, location.href).searchParams; return [...new URL(a).searchParams].some(([k, v]) => y.get(k) === v);
  };
  const fileLink = img => {
    const a = img.closest('a[href]'), src = img.currentSrc || img.src; if (!a) return '';
    const p = path(a.href);
    return (isFile(p) || FORUM.test(p) || unthumbed(a.href, src)) && (family(a.href) === family(src || location.href) || IMG.test(p) && nameIn(a.href) && nameIn(a.href) === nameIn(src)) ? a.href : '';
  };
  // addresses that sites keep beside a picture: a full size or moving copy, or the real one while a stand-in shows
  const FULL = /^data-(gif|animated(-?(src|url|image))?|zoom-?(image|src)|large[-_]?(image|src|file)|hi-?res(-src)?|high-?res(-src)?|full(-?(src|image|url))?)$/;
  const LATER = /^data-(src|thumb(nail)?([-_]?(url|src|image))?|original(-src)?|lazy(-?(src|image))?|image|large|big|echo|url)$/;
  const kept = (el, names) => {
    for (const n of el.getAttributeNames()) if (n.startsWith('data-') && names.test(n)) {
      const v = el.getAttribute(n); if (v && (n === 'data-src' || IMG.test(path(v)) || n !== 'data-url' && /^((https?:)?\/)?\/\S/.test(v))) return v;
    }
    return '';
  };
  const biggest = img => {
    let best = '', w = 0;
    const full = kept(img, FULL); if (full) return enlarge(abs(full));
    const d = img.dataset, sets = [img.getAttribute('srcset'), d.srcset, d.lazySrcset];
    if (img.parentElement?.tagName === 'PICTURE') for (const s of img.parentElement.querySelectorAll('source')) if (!/jxl|hei[cf]|jp2|video/.test(s.type)) sets.push(s.srcset || s.dataset.srcset);
    for (const set of sets) for (const part of (set || '').split(/,\s+|(?<=\s[\d.]+[wxh]),/)) {
      const [u, size] = part.trim().split(/\s+/), n = parseFloat(size) || 1;
      if (u && n > w) { w = n; best = u; }
    }
    return wider(enlarge(abs(best || kept(img, LATER) || img.currentSrc || img.src)), +d.fileWidth);
  };
  // for a tile, when the site has not loaded the picture yet: the smallest copy that still looks sharp there
  const smaller = img => {
    let best = '', w = 1e5; const d = img.dataset;
    for (const set of [img.getAttribute('srcset'), d.srcset, d.lazySrcset]) for (const [, u, n] of (set || '').matchAll(/(\S+)\s+(\d+)w/g)) if (n >= 360 && +n < w) { w = +n; best = u; }
    return abs(best);
  };
  // a player in a frame of its own, from this site or another, that only plays there
  const framed = e => {
    if (!(e.allowFullscreen || /fullscreen/.test(e.allow)) || !/^https?:/.test(e.src) || !/(^|[/_.-])(embed|player|video|iframe|play)([/_.-]|$)/i.test(path(e.src)) || AD_HOST.test(host(e.src))) return false;
    const r = e.getBoundingClientRect(); if (r.width < 240 || r.height < 130 || r.width > r.height * 2.6) return false;
    let d = null; try { d = e.contentDocument; } catch {}
    return ![...d?.querySelectorAll('video') || []].some(v => /^https?:/.test(v.currentSrc || v.src || v.querySelector('source')?.src));
  };
  const roots = (root = document, out = []) => {
    out.push(root);
    for (const e of root.querySelectorAll('*')) {
      if (e.shadowRoot && e !== holder) roots(e.shadowRoot, out);
      else if (e.tagName === 'IFRAME' && !framed(e)) { let d = null; try { d = e.contentDocument; } catch {} if (d?.body?.childElementCount) roots(d, out); }
    }
    return out;
  };
  const named = el => { const a = el.closest('a[href]'); return (a?.title || a?.getAttribute('aria-label') || a && wikiName(a.href) || '').trim().slice(0, 600); };
  // the longest piece of text in a post that has no title
  const said = el => {
    for (const b of rows(el)) {
      let t = '', n = 0; const w = document.createTreeWalker(b, NodeFilter.SHOW_TEXT);
      while (n++ < 80 && w.nextNode()) { const s = w.currentNode.data.trim(); if (s.length > Math.max(t.length, 7) && !w.currentNode.parentElement.closest('a,button,[role="button"],time,script,style,noscript,option')) t = s; }
      if (t) return t.replace(/\s+/g, ' ').slice(0, 600);
    }
    return '';
  };
  const caption = el => titleOf(el) || said(el);
  const titleOf = el => {
    for (let e = el, i = 0; e && i < 45; e = up(e), i++) {
      const t = e.getAttribute('post-title') || e.matches('article,[role="article"],figure,li') &&
        e.querySelector('[data-testid="tweetText"],[data-testid="postText"],h1,h2,h3,figcaption')?.textContent;
      if (t && t.trim()) return t.trim().replace(/\s+/g, ' ').slice(0, 600);
      if (e.matches('article') && e.offsetHeight < innerHeight * 2) { // a short post without a heading: its longest line of text
        const ps = [...e.querySelectorAll('p')].filter(p => !p.querySelector('time')).map(p => p.textContent.trim().replace(/\s+/g, ' ')).filter(p => p.length > 2), p = ps.length < 7 && ps.sort((a, b) => b.length - a.length)[0];
        if (p) return p.slice(0, 600);
      }
    }
    const alt = [el.alt, el.title, el.getAttribute('aria-label')].map(t => (t || '').trim()).find(t => t && !/^((image|photo|picture|post|page|thumb(nail)?|embedded video)\s*)?#?\d*$|^[\d.,]+\s*[kmg]i?b$/i.test(t) && !IMG.test(t));
    if (alt) return alt.slice(0, 600);
    // else the title in the smallest box that holds only this picture
    for (let e = up(el), i = 0; e && e !== document.body && i < 5; e = up(e), i++) {
      const box = e.shadowRoot || e; // or a component's inside
      for (const o of box.querySelectorAll('img,video')) if (o !== el && beside(o, el) && o.offsetWidth >= MIN && !spare(o)) return named(el) || wikiName(postLink(el));
      const t = box.querySelector('h1,h2,h3,h4,figcaption,blockquote,[itemprop="name"],[class*="title" i],[class*="caption" i],[class~="desc" i],[class*="description" i]')?.textContent.trim();
      if (t) return t.replace(/\s+/g, ' ').slice(0, 600);
    }
    // the one player of a watch page: the page's own title
    if (/^(VIDEO|IFRAME)$/.test(el.tagName) && el.offsetWidth > innerWidth * .6 && !postLink(el)) { const t = document.querySelectorAll('h1'); if (t.length === 1 && !t[0].closest(SKIP) && [...document.querySelectorAll('video,iframe')].filter(large).length === 1) return t[0].textContent.trim().replace(/\s+/g, ' ').slice(0, 600); }
    return named(el) || wikiName(postLink(el));
  };
  const isNext = u => [...document.querySelectorAll('a[rel~="next"],link[rel~="next"],a#next,a.next')].some(a => a.href === u);
  const beside = (o, el) => { const q = o.getBoundingClientRect(), r = el.getBoundingClientRect(); return q.top >= r.bottom - 9 || q.bottom <= r.top + 9 || q.left >= r.right - 9 || q.right <= r.left + 9; };
  const web = u => /^https?:\/\//i.test(u || '') && u.length < 4000 ? u : ''; // no endless addresses: they are stored
  const postLink = el => web(linkOf(el));
  // some sites keep a post's address in an attribute or in what a tap does, not in a link
  const GOES = ['data-href', 'data-url', 'data-link', 'data-permalink', 'data-post-url', 'data-page-url', 'data-target-url', 'data-location'], TAPS = /(?:location(?:\.href)?\s*=|location\.(?:assign|replace)\(|window\.open\()\s*['"]([^'"\s]+)['"]/;
  const goesTo = e => {
    for (const v of [...GOES.map(n => e.getAttribute(n)), TAPS.exec(e.getAttribute('onclick') || '')?.[1]]) {
      if (!v || v.length > 600 || !/^(https?:\/\/|\/(?!\/))/i.test(v)) continue;
      const u = abs(v); try { const x = new URL(u); if (family(u) === family(location.href) && x.pathname.length > 2 && !isFile(x.pathname) && !acts(x) && !isNext(u) && u.split('#')[0] !== location.href.split('#')[0]) return u; } catch {}
    }
    return '';
  };
  const linkOf = el => {
    for (let e = el, i = 0; e && i < 45; e = up(e), i++) {
      if (i < 9 && e !== document.body && e !== document.documentElement) { const u = goesTo(e); if (u) return u; }
      if (e.tagName === 'A' && e.href && !isFile(path(e.href)) && /^https?:/.test(e.href) && !isNext(e.href)) return e.href;
      const p = e.getAttribute('permalink'); if (p) return abs(p);
      // a forum post that links to its own place on the page
      if (e.id && i < 8 && /^[\w-]+$/.test(e.id) && e.offsetHeight < innerHeight * 2) { const a = e.querySelector(`a[href$="#${e.id}"]`); if (a) return a.href; }
      if (i < 8 && e.matches('li,figure')) { const to = new Set([...e.querySelectorAll('a[href]')].map(a => a.href)); if (to.size === 1 && /^https?:/.test([...to][0]) && !isFile(path([...to][0]))) return [...to][0]; }
      if (e.matches('article,[role="article"]')) { const a = e.querySelector('a[href*="/status/"],a[href*="/comments/"],a[href*="/post/"],a[href*="/p/"],a:has(time)'); if (a) return a.href; }
    }
    for (const b of rows(el)) { // a feed of plain boxes: the time or the title leads to the post, or else the only link there is
      const as = [...b.querySelectorAll('a[href]')].filter(a => /^https?:/.test(a.href) && host(a.href) === location.hostname && !isFile(path(a.href)) && a.href.split('#')[0] !== location.href.split('#')[0]);
      const a = as.find(a => a.querySelector('time')) || as.find(a => /title/i.test(a.className) || a.closest('h1,h2,h3,h4')) || (new Set(as.map(a => a.href)).size === 1 && as[0]);
      if (a) return a.href; if (as.length) break;
    }
    return '';
  };
  // something hidden, such as the next slide, counts as being where its box is
  const boxOf = e => { let r = e.getBoundingClientRect(); for (let i = 0; !r.width && !r.height && i < 6 && (e = up(e)); i++) r = e.getBoundingClientRect(); return { e, r }; };
  // a moving preview that the site keeps beside its still picture
  const preview = el => {
    for (let e = el, i = 0; e && e !== document.body && i < 8; e = e.parentElement, i++) {
      if (i > 2 && (e.offsetHeight > innerHeight * 1.2 || [...e.querySelectorAll('img,video')].some(o => o !== el && large(o)))) break; // the box of several posts
      for (const n of e.getAttributeNames()) if (n.startsWith('data-')) {
        const v = e.getAttribute(n); if (v.length < 2000 && /^[^\s"'{}<>]+\.(mp4|webm|m4v)([?#][^\s"'{}<>]*)?$/i.test(v)) return abs(v);
      }
    }
    return '';
  };
  // pictures that the site's style sheets paint as a filling background; read again only when a sheet is added
  let walls = '', sheets = -1;
  const paint = () => {
    if (document.styleSheets.length === sheets) return; sheets = document.styleSheets.length;
    const out = []; let n = 0;
    for (const s of document.styleSheets) {
      let rules = []; try { rules = s.cssRules; } catch {} // another site's sheet
      for (const x of rules) { if (n++ > 4000) break; if (x.selectorText && !x.selectorText.includes(':') && x.style.backgroundImage.includes('url(') && /cover|contain|100%/.test(x.style.backgroundSize)) out.push(x.selectorText); }
    }
    walls = out.slice(0, 40).join(',');
  };
  const LOOK = 'video,img,iframe,image,noscript,[style*="url("],[data-bg],[data-background],[data-background-image]';
  // people's faces, smileys and logos that are big enough to look like posts
  const JUNK = /(^|[\s_/-])(avatar|gravatar|emoji|emoticon|smiley|smilies|favicon|spacer|sprite|captcha|userpic|profile[_-]?(image|pic|photo))s?(?=[\s_/.-]|$)/i, LOGO = /(^|[\s_/-])logo(?=[\s_/.-]|$)/i;
  const over = (b, r) => { const q = b.getBoundingClientRect(), x = q.x + q.width / 2, y = q.y + q.height / 2; return q.width && x > r.left && x < r.right && y > r.top && y < r.bottom; };
  // a post that must be paid for: a blurred picture under a button that asks for it. It is left out, and its button is never touched
  const GATE = /^(unlock|subscribe|join|purchase|buy|upgrade|renew|get access|become a|sign up)\b/i;
  const gated = el => {
    const r = el.getBoundingClientRect(); if (el.tagName === 'VIDEO' && (el.currentSrc || el.src) || !r.width) return false;
    let soft = false;
    for (let a = el, i = 0; a && i < 5 && a !== document.body && a.offsetHeight <= Math.max(r.height * 1.7, 200); a = up(a), i++) {
      soft ||= /(^|[\s_-])(is-?)?(locked|blur(red)?|paywall(ed)?)(?=[\s_-]|$)/i.test(a.getAttribute('class') || '') || /blur\(/.test(getComputedStyle(a).filter);
      for (const b of a.querySelectorAll('button,[role="button"],a')) { const t = b.textContent.trim(); if (t.length < 60 && GATE.test(t) && (soft || /^unlock/i.test(t)) && over(b, r)) return true; }
    }
    return false;
  };
  // the wide picture across the top of a profile
  const banner = (el, r) => r.width > r.height * 2.4 && el.naturalWidth > el.naturalHeight * 2.2 && r.width > innerWidth * .85 && r.top + scrollY < innerHeight * .6 && !el.closest('a[href],article,figure,li') &&
    [up(el), up(up(el) || el)].some(a => a && /(^|[\s_-])(cover|banner|header|masthead)(?=[\s_-]|$)/i.test(a.className + ' ' + a.id));
  const junk = (el, r) => {
    if (banner(el, r) || el.closest('[class*="signature" i],[data-role*="signature" i]')) return true;
    if (r.width <= 200 && Math.abs(r.width - r.height) < 3 && el.closest('a[class*="userphoto" i],a[class*="avatar" i],a[href*="/profile/" i]')) return true;
    if (r.width > 40 && r.width <= 200 && Math.abs(r.width - r.height) < 3) { const c = getComputedStyle(el).borderTopLeftRadius; if (parseFloat(c) >= (c.endsWith('%') ? 50 : r.width / 2 - 1)) return true; } // a round one is somebody's face
    if (r.width > 200 && r.height > 160) return false;
    const n = el.className + ' ' + el.id + ' ' + path(el.currentSrc || el.src);
    return r.width <= 200 && JUNK.test(n) || r.height <= 160 && (LOGO.test(n) || r.width > r.height * 2 && /(^|[\s_/-])(board)?banner/i.test(n) || /(^|\/)spacer\./i.test(n));
  };
  // the picture that lies over or under a player without a still of its own
  const stillOf = v => {
    const r = v.getBoundingClientRect(); if (!r.width) return '';
    for (let a = up(v), i = 0; a && i < 3; a = up(a), i++) for (const m of a.querySelectorAll?.('img') || []) {
      const q = m.getBoundingClientRect();
      if (m.naturalWidth > 95 && !stands.has(m.currentSrc) && Math.min(r.right, q.right) - Math.max(r.left, q.left) > r.width * .7 && Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top) > r.height * .7) return abs(m.currentSrc);
    }
    for (let a = up(v), i = 0; a && i < 2; a = up(a), i++) for (const m of a.querySelectorAll?.('[style*="url("]') || []) { // or a still painted as a background
      const q = m.getBoundingClientRect(), u = Math.min(r.right, q.right) - Math.max(r.left, q.left) > r.width * .7 && Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top) > r.height * .7 && abs(/url\((['"]?)(.*?)\1\)/.exec(m.style.backgroundImage)?.[2]);
      if (u && !stands.has(u)) return u;
    }
    return '';
  };
  // on boards a tall or a very wide picture makes a narrow thumbnail; it is a post when several others in the same kind of box are big enough
  let kinds = null;
  const kindOf = e => { let s = ''; for (let a = up(e), i = 0; a && i < 3; a = up(a), i++) s += a.tagName + '.' + (a.classList?.[0] || '') + ' '; return s; };
  const kin = el => {
    if (!kinds) { kinds = new Map(); for (const p of places) for (const m of p.querySelectorAll('a[href] img')) if (m.offsetWidth >= MIN && m.offsetHeight >= 80) { const k = kindOf(m); kinds.set(k, (kinds.get(k) || 0) + 1); } }
    return kinds.get(kindOf(el)) > 2;
  };
  // some feeds keep a second, invisible player in the post, with the next clip already in it
  const spare = v => v.tagName === 'VIDEO' && v.offsetWidth > 0 && v.checkVisibility && !v.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && up(v)?.querySelectorAll('video').length > 1;
  // thumbnails cut out of one large sheet: the same picture behind many boxes, each time moved, and each box leads to a page of its own
  let cuts = new Map();
  const urlIn = css => abs(/url\((['"]?)(.*?)\1\)/.exec(css)?.[2] || '');
  const sheetsIn = found => {
    cuts = new Map();
    for (const e of found) if (e.style?.backgroundImage && e.style.backgroundPosition) { const u = urlIn(e.style.backgroundImage); if (u) cuts.set(u, (cuts.get(u) || new Set()).add(e.style.backgroundPosition)); }
  };
  const pieceOf = (el, r) => {
    const s = el.style; if (!s?.backgroundImage || !s.backgroundPosition || r.width < 95 || r.height < 80 || el.textContent.trim().length > 60) return null;
    const u = urlIn(s.backgroundImage), a = el.closest('a[href]') || el.querySelector('a[href]'); if (!u || !a || !/^https?:/.test(a.href) || cuts.get(u)?.size < 4) return null;
    if ([...el.querySelectorAll('img,video')].some(m => m.tagName === 'VIDEO' || m.naturalWidth > 9)) return null;
    const [x, y] = s.backgroundPosition.split(' ').map(v => -parseFloat(v) || 0), t = el.querySelector('img');
    return { kind: 'photo', src: '', poster: '', key: 'piece:' + a.href, to: a.href, text: [el.title, t?.title, t?.alt, a.title].find(Boolean) || '', piece: { u, x, y, w: el.clientWidth, h: el.clientHeight, wide: parseFloat(s.backgroundSize) || 0 } };
  };
  const sheetPics = new Map();
  const cutOut = p => {
    const c = h('canvas', { width: p.w * 2, height: p.h * 2, className: 'piece' });
    if (!sheetPics.has(p.u)) { if (sheetPics.size > 20) sheetPics.clear(); const m = new Image(); m.src = p.u; sheetPics.set(p.u, m.decode().then(() => m)); }
    sheetPics.get(p.u).then(m => { const k = p.wide ? m.naturalWidth / p.wide : 1; c.getContext('2d').drawImage(m, p.x * k, p.y * k, p.w * k, p.h * k, 0, 0, c.width, c.height); }).catch(() => {});
    return c;
  };
  // an advert that plays first, in the same player: the site says so beside it ("Skip ad", "Ad 0:12")
  const ADVERT = /^\W*(skip( this)?( ads?| advert(isement)?)?|ads?\W+(\d|will end)[^a-z]*|advert(isement)?|ad \d+ of \d+)\b.{0,24}$/i;
  const advert = v => {
    for (let a = up(v), i = 0; a && a !== document.body && i < 4; a = up(a), i++) {
      if (a.textContent.length > 400) return false;
      if (/skip|ad/i.test(a.textContent)) for (const e of a.querySelectorAll('*')) if (!e.childElementCount && ADVERT.test(e.textContent.trim()) && e.checkVisibility()) return true;
    }
    return false;
  };
  const saysSmall = img => img.hasAttribute('width') && img.getAttribute('width') < MIN;
  // what one element on the page stands for, or null
  const read = el => {
    const tag = el.tagName, r = el.getBoundingClientRect();
    if (empties.has(el)) return boxed(el) ? null : { kind: 'video', src: '', poster: '', empty: true };
    if (tag === 'IFRAME') return EMBED.test(el.src) && r.width >= MIN || framed(el) ? { kind: 'embed', src: el.src, poster: '' } : null;
    if (tag === 'VIDEO') {
      if (spare(el)) return null;
      if ((r.width < MIN || r.height < MIN) && !(r.width > 95 && r.height > 50 && el.closest(TILES))) return null;
      const from = sourceOf(el), own = el.getAttribute('src') || /^blob:/.test(el.currentSrc);
      const ad = advert(el), src = ad ? '' : abs(!own && (from?.src || from?.dataset.src) || el.currentSrc || el.src || kept(el, LATER)), poster = el.poster && !stands.has(abs(el.poster)) ? wider(abs(el.poster)) : stillOf(el);
      return src || poster || el.poster || ad ? { kind: 'video', src, poster } : null;
    }
    if (tag === 'NOSCRIPT') { // the real picture, for browsers without scripts
      const b = up(el); if (!b || b === document.body || !/<img/i.test(el.textContent) || b.querySelector('img,video')) return null;
      const m = new DOMParser().parseFromString(el.textContent, 'text/html').querySelector('img'), r = b.getBoundingClientRect(), src = m && !saysSmall(m) && biggest(m);
      return src && r.width >= MIN && r.height >= 80 ? { kind: 'photo', src, poster: '', text: m.alt } : null;
    }
    if (tag === 'IMG') {
      const file = fileLink(el);
      if (!file && stands.has(el.currentSrc || el.src) && !el.dataset.srcset && !kept(el, LATER) && !kept(el, FULL)) return null;
      if (!r.width && !el.naturalWidth && (el.loading === 'lazy' || kept(el, LATER)) && !saysSmall(el)) {
        const b = boxOf(el).r, src = b.width >= MIN && b.height >= 80 && biggest(el); // a slide that has not been shown yet
        return src && !/^data:|\.svg$/i.test(src) && !/donat|banner/i.test(el.className) ? { kind: 'photo', src, poster: '' } : null;
      }
      if (el.complete && !el.naturalWidth && el.currentSrc && !file && !kept(el, LATER)) return null; // broken on the page too
      if (!file) {
        if (el.naturalWidth && el.naturalWidth < 60 && !el.dataset.srcset && !kept(el, LATER) && !kept(el, FULL)) return null;
        if (r.width < innerWidth * .45 && surveyed().column && el.closest('a[href]')) return null;
        const tiny = r.width > 60 && r.height > 50 && el.closest('a[href]') && (r.width > 95 && el.closest(TILES) || Math.max(r.width, r.height) >= MIN && kin(el)) || r.width >= 60 && r.height >= 50 && !(el.naturalWidth && el.naturalWidth < 60) && oneOfMany(el);
        if (!tiny && (r.width && r.width < MIN || r.height && r.height < (el.naturalWidth > 999 && el.naturalWidth < el.naturalHeight * 8 ? 45 : 80))) return null; // a wide view on a narrow phone is low, but no icon
        if (!r.width && !el.naturalWidth || junk(el, r)) return null;
        // a tiny picture is an icon, unless it is a stand-in until the site loads the real one
        if (!tiny && el.naturalWidth && (el.naturalWidth < MIN || el.naturalHeight < 80) && !el.dataset.srcset && !kept(el, LATER) && !kept(el, FULL)) return null;
      }
      const pic = biggest(el);
      if (file && isClip(file)) return { kind: 'video', src: playable(file), poster: abs(el.currentSrc || el.src) };
      if (THUMB.test(el.currentSrc || el.src)) return { kind: 'video', src: '', poster: pic };
      const clip = !file && preview(el); if (clip) return { kind: 'video', src: clip, poster: pic };
      const src = file || pic;
      return src && !/\.svg$/i.test(path(src)) ? { kind: 'photo', src, poster: '' } : null;
    }
    const bit = pieceOf(el, r); if (bit) return bit;
    // a picture painted as the background of an empty box
    if (r.width < MIN || r.height < MIN || el.textContent.trim().length > 60 || el.querySelector('img,video')) return null;
    if (tag === 'image') { const src = abs(el.getAttribute('href') || el.getAttribute('xlink:href')); return src && !/\.svg$/i.test(path(src)) ? { kind: 'photo', src, poster: '' } : null; }
    if (/-\d/.test(el.style.backgroundPosition)) return null; // one piece of a sheet of icons
    const css = el.style.backgroundImage || (walls && el.matches(walls) ? getComputedStyle(el).backgroundImage : '');
    const src = abs(/url\((['"]?)(.*?)\1\)/.exec(css)?.[2] || kept(el, /^data-(bg|background(-image)?)$/));
    return src && !/\.svg$/i.test(path(src)) ? { kind: 'photo', src: enlarge(src), poster: '', small: src } : null;
  };

  // feeds throw old posts away; without this the list would keep every one of them in memory
  document.addEventListener('load', e => { if (e.target.tagName === 'IMG' && !on) noteBig(e.target); }, true); // the site opened a big picture
  const hold = (it, el) => {
    let ref = new WeakRef(el);
    return Object.defineProperty(it, 'el', { get: () => ref.deref(), set: e => { ref = new WeakRef(e); } });
  };
  const chat = () => /(^|\.)discord\.com$/.test(location.hostname) || !!document.querySelector('ol[data-list-id="chat-messages"]');
  const rowOf = el => el.closest?.('li[id^="chat-messages-"]') || null;
  // messages are numbered in the order they were written; too long for a plain number
  const numberOf = el => (/-(\d{5,25})$/.exec(rowOf(el)?.id || '')?.[1] || '').padStart(25, '0');
  const messageLink = el => { const n = /-(\d{5,25})$/.exec(rowOf(el)?.id || '')?.[1], at0 = /^\/channels\/[\w@]+\/\d+/.exec(location.pathname)?.[0]; return n && at0 ? location.origin + at0 + '/' + n : ''; };
  let floor = ''; // the oldest message listed: while the screen is open only older ones are added, so nothing on it changes places
  let items = [], seen = new Map(), page = location.href, holder = null, skipped = 0;
  // elements already listed, with the address they had then; feeds reuse elements for new posts
  const signOf = e => (e.currentSrc || e.src || e.style.backgroundImage) + '|' + (e.poster || '');
  let known = new WeakMap();
  // lists of videos often change a thumbnail every second to show other moments of the same video: same link, same folder, another number
  let owner = new WeakMap();
  const noNumber = u => { const p = path(u), n = p.lastIndexOf('/'); return host(u) + p.slice(0, n) + p.slice(n).replace(/\d+/g, ''); };
  const turning = (el, src) => { const it = owner.get(el); return it?.key && it.link && noNumber(it.first) === noNumber(src) && it.link === postLink(el) ? it : null; };
  // Many feeds give a player only to the post on the screen, and take it away again when the page moves on.
  // So a post is remembered by the box around it (nothing else's picture or video is inside), and a new player in that box belongs to the same post.
  let boxes = new WeakMap(), serial = 0;
  const STAND = /(^|[/_-])(placeholder|blank|spacer|transparent|no[-_]?(image|photo|thumb|preview|poster)|loading|loader|default[-_]?(poster|thumb(nail)?|image))(?=[/_.-]|$)/i;
  const large = e => e.tagName === 'VIDEO' ? e.offsetWidth > 95 && !spare(e) : e.offsetWidth >= MIN && e.offsetHeight >= 80;
  const around = (el, it) => {
    let top = null; const r = el.getBoundingClientRect();
    for (let a = up(el), i = 0; a && i < 8 && a !== document.body; a = up(a), i++) {
      if (boxes.get(a) && boxes.get(a) !== it || a.offsetHeight > Math.max(innerHeight * 2, r.height * 2.5)) break;
      let other = false;
      for (const e of a.querySelectorAll?.('video,img') || []) if (e !== el && large(e)) { const q = e.getBoundingClientRect(); if (e.tagName === 'VIDEO' || q.top >= r.bottom - 9 || q.bottom <= r.top + 9 || q.left >= r.right - 9 || q.right <= r.left + 9) { other = true; break; } }
      if (other) break;
      boxes.set(a, it); top = a;
    }
    if (top) it.box = new WeakRef(top);
  };
  const boxed = el => { for (let a = el, i = 0; a && i < 9; a = up(a), i++) { const it = boxes.get(a); if (it) return it; } return null; };
  // a site with one player moves it from post to post: then it no longer belongs to the post it was found at
  const strayed = it => { const v = it?.el, b = boxOn(it); if (v?.tagName === 'VIDEO' && v !== b && v.isConnected && b && boxed(up(v)) !== it) it.el = b; };
  const boxOn = it => { const b = it?.box?.deref?.(); return b?.isConnected ? b : null; };
  // the post that this player was made for, if it is listed already
  const sameP = (el, src, poster) => {
    const link = postLink(el), fits = it => it && it.key && it.el !== el && (!link || !it.link || link === it.link) && !(it.el?.tagName === 'VIDEO' && it.el.isConnected);
    const it = boxed(el); if (it) return fits(it) || it.key && it.el === el && !poster && (link ? link === it.link : !it.link && (!src || !it.src)) ? it : null;
    if (link && link.split('#')[0] !== location.href.split('#')[0]) { const same = items.filter(o => o.link === link); if (same.length === 1 && fits(same[0]) && !same[0].el?.isConnected && !boxOn(same[0])) return same[0]; }
    if (link) return null;
    const r = el.getBoundingClientRect(), y = r.top + scrollY; // no link and a new box, at the place where a listed one was
    return items.find(o => o.kind === 'video' && !o.link && o.y !== undefined && Math.abs(o.y - y) < r.height * .4 && !o.el?.isConnected && !boxOn(o)) || null;
  };
  // the other posts in such a feed: the same kind of box, holding the same empty frame that waits for a player
  const frames = found => {
    const out = [], rows = new Set();
    for (const v of found) {
      if (v.tagName !== 'VIDEO' || !v.isConnected) continue;
      const it = boxed(v), box = boxOn(it), row = box && up(box);
      if (!row || rows.has(row) || row.children?.length < 2 || !box.contains(v)) continue; rows.add(row);
      const name = e => e.tagName + (e.classList[0] || ''), asks = [];
      for (let a = up(v), i = 0; a && a !== box && i < 4; a = up(a), i++) if (/^[\w-]+$/.test(a.classList[0])) asks.push(`${a.tagName}[class~="${a.classList[0]}"]`);
      if (!asks.length) continue;
      for (const k of row.children) {
        if (k === box || name(k) !== name(box) || boxes.get(k)) continue;
        if ([...k.querySelectorAll('video,img')].some(e => large(e) && !stands.has(e.currentSrc || e.src) && !(e.tagName === 'VIDEO' && !e.currentSrc && !e.src))) continue;
        const f = asks.map(a => k.querySelector(a)).find(f => f && f.offsetWidth >= MIN && f.offsetHeight >= MIN && f.textContent.trim().length < 20);
        if (f) { empties.add(f); out.push(f); }
      }
    }
    return out;
  };
  // on some sites a post is a thumbnail until its player comes; once that has been seen, other thumbnails of that sort count as videos too
  let turns = new Set();
  const asVideo = o => { o.kind = 'video'; o.poster = o.src; o.src = ''; o.thumb = true; o.redraw?.(); };
  const sortOf = el => { const a = up(el), b = a && up(a), c = e => e ? e.tagName + '.' + (e.classList?.[0] || '') : ''; return a?.classList?.[0] ? c(a) + ' ' + c(b) + ' ' + el.className : ''; };
  let empties = new WeakSet(), stands = new Set(); // pictures that a site shows in place of posts that are still to come
  const standIns = found => {
    const n = new Map();
    for (const e of found) { const u = e.tagName === 'IMG' ? e.currentSrc || e.src : e.tagName === 'VIDEO' ? abs(e.poster) : ''; if (u && !stands.has(u)) { if (STAND.test(path(u))) stands.add(u); else n.set(u, (n.get(u) || 0) + 1); } }
    for (const [u, k] of n) if (k > 2) stands.add(u); // one picture on three posts or more says nothing about any of them
  };
  let places = [document]; // the page and the components inside it, as the last scan found them
  const media = () => { places = roots(); paint(); return places.map(r => [...r.querySelectorAll(walls ? LOOK + ',' + walls : LOOK)]); };
  const scan = (most = Infinity) => {
    if (PRIVATE) return 0;
    const talk = chat(); if (talk) most = Infinity;
    let added = 0; parts.clear(); kinds = null; survey = null; verdicts = new WeakMap();
    const found = media().flat(); standIns(found); sheetsIn(found); found.push(...frames(found));
    // in the order they appear, also when some sit inside the site's own components
    const top = new Map(); let last = null, row = null;
    for (const e of found) {
      const b = boxOf(e); let t = b.r.top;
      if (b.e !== e && last && b.e?.contains(last)) t = Math.max(t, top.get(last)); // hidden slides follow the one that shows
      else if (row && b.r.width && b.r.left >= row.right - 2 && Math.min(b.r.bottom, row.bottom) - Math.max(t, row.top) > Math.min(b.r.height, row.height) * .6) t = top.get(last); // the next one on the same line
      top.set(e, t); last = e; row = b.r;
    }
    // a post opened on top of the page comes first
    const over = [...document.querySelectorAll('dialog[open],[aria-modal="true"]')].filter(e => e.offsetHeight > innerHeight * .4).at(-1);
    const rank = over ? new Map(found.map(e => [e, top.get(e) - (over.contains(e) ? 1e7 : 0)])) : top;
    found.sort((a, b) => rank.get(a) - rank.get(b));
    if (talk) { const n = new Map(found.map((e, i) => [e, [numberOf(e), i]])); found.sort((a, b) => { const x = n.get(a), y = n.get(b); return x[0] === y[0] ? x[1] - y[1] : x[0] < y[0] ? 1 : -1; }); }
    // a video's still picture is not listed as a photo too
    const posters = new Set(found.filter(e => e.tagName === 'VIDEO' && e.poster).map(e => keyOf(abs(e.poster))));
    for (const el of found) {
      if (added >= most) break; // the next scan goes on from here
      const sign = signOf(el);
      if (known.get(el) === sign) continue;
      if (talk && (!rowOf(el) || floor && numberOf(el) > floor || el.closest('[class*="sticker" i],[class*="emoji" i],[class*="avatar" i]'))) continue;
      if (el.closest(SKIP) && !el.closest('article,main')) continue;
      const m = read(el);
      if (!m) continue;
      const player = el.tagName === 'VIDEO', file = m.kind === 'video' && !player && m.src;
      const key = m.key || keyOf(file ? m.src : m.kind === 'video' ? m.poster || m.src : m.src) || (player || m.empty ? 'post:' + ++serial : '');
      if (!key || !player && posters.has(key)) continue;
      const y = el.getBoundingClientRect().top + scrollY; let old = seen.get(key);
      if (player && (!old || old.key && old.el !== el && old.el?.tagName !== 'VIDEO')) { const it = sameP(el, m.src, m.poster); if (it) { if (old && old !== it) { known.set(el, sign); continue; } old = it; seen.set(key, it); } }
      if (old?.key && player && !old.box) around(el, old);
      if (!old && m.kind === 'photo' && el.tagName === 'IMG') { // the thumbnail that comes back once the player is taken away
        const it = boxed(el), to = it && postLink(el);
        if (it?.key && it.kind === 'video' && !(it.el?.tagName === 'VIDEO' && it.el.isConnected) && (!to || !it.link || to === it.link)) { seen.set(key, it); known.set(el, sign); it.el = el; if (!it.poster) { it.poster = m.src; it.redraw?.(); } const was = sortOf(el); if (was && !turns.has(was)) { turns.add(was); for (const o of items) if (o !== it && o.kind === 'photo' && o.sort === was) asVideo(o); } continue; }
      }
      if (!old && el.tagName === 'IMG' && known.has(el) && turning(el, m.poster || m.src)) { known.set(el, sign); continue; }
      known.set(el, sign);
      if (old) {
        if (!old.key) continue; // an ad
        // a still picture must not take the place of the player it belongs to
        if (player || old.el?.tagName !== 'VIDEO' || !old.el.isConnected) { old.el = el; old.y = y; }
        if (m.kind === 'photo' && old.kind === 'photo' && !old.full && sizeIn(m.src) > sizeIn(old.src)) old.src = m.src; // the same picture, bigger
        if (player) { const was = old.kind; if (m.src || !m.poster) { old.src = m.src; old.failed = false; } const pic = m.poster || (old.kind === 'photo' ? old.src === m.src ? '' : old.src : ''); if (old.kind === 'photo' && m.src || pic && !old.poster) { old.kind = 'video'; old.poster = pic; old.redraw?.(); } if (!old.link) old.link = postLink(el); if (was === 'photo' && old.kind === 'video') { if (old.sort) turns.add(old.sort); turned(old); } }
        continue;
      }
      if (gated(el)) continue;
      if (isAd(el, m.src || m.poster, el.closest('a[href]')?.href)) { seen.set(key, {}); skipped++; continue; }
      // what the site already shows: instant, while the bigger copy loads
      const low = el.tagName === 'IMG' && el.naturalWidth > 95 ? abs(el.currentSrc || el.src) : m.small || el.tagName === 'IMG' && m.kind === 'photo' && smaller(el) || '';
      if (m.kind === 'photo' && turns.has(sortOf(el))) { m.kind = 'video'; m.poster = m.src; m.src = ''; m.thumb = true; }
      const it = hold({ ...m, low, key, y, link: talk && messageLink(el) || m.to || postLink(el), text: m.text || caption(el), site: location.hostname.replace(/^www\./, '') }, el);
      if (saysGif(el) || talk && el.tagName === 'VIDEO' && el.loop && (el.autoplay || /^gif$/i.test(el.getAttribute('aria-label') || ''))) it.gif = true;
      if (talk) it.number = numberOf(el);
      seen.set(key, it); items.push(it); added++; if (el.tagName === 'IMG' && it.link) { it.first = m.poster || m.src; owner.set(el, it); } if (m.kind === 'photo') it.sort = sortOf(el); around(el, it); if (player || m.empty) boxes.set(el, it);
    }
    if (talk) floor = items.reduce((a, i) => i.number && (!a || i.number < a) ? i.number : a, '');
    if (added) setTimeout(collect, 60);
    return added;
  };

  // ---------- the full picture behind a small preview
  // Sites whose pages are not read this way: their terms don't want scripts reading them, or the pages hold nothing without their own scripts.
  const CLOSED = /(^|\.)(x|twitter|reddit|tumblr|instagram|threads|facebook|tiktok|pinterest|linkedin)\.(com|net|[a-z]{2}|com?\.[a-z]{2})$/;
  // links that do something instead of showing something
  const ACTS = /^((log|sign)[-_]?(out|off)\d?|deactivate|delete|remove|report|flag|ban|(un)?subscribe|(un)?(follow|like|save|block|pin|fav(ou?rite)?s?|bookmark|join|mute|hide)|(up|down)?vote|rate|toggle|(add[-_]?to[-_]?)?cart|buy|pay|order|checkout|purchase|download|confirm|accept|verify|markread|thumbs?[-_]?(up|down)|close|cancel|leave)([-_]?(up|down|it|this|post|item|image|photo|picture|comment|account|user|all|terms|age|\d+))*(\.\w+)?$/i;
  const acts = to => {
    let s; try { to = new URL(to); s = decodeURIComponent(to.pathname + to.search).replace(/^\/pin\/\d+-(?=\w)/, '/'); } catch { return true; }
    return s.split(/[/?&=;]/).some(x => ACTS.test(x)) || /[?&;](\w*token|csrf\w*|nonce|_wpnonce|do|action|act)=/i.test(s) && !/[?&;](do|action|act)=(view|show|media|dlattach|gallery|photo|image)/i.test(s);
  };
  // addresses inside a home network are not for a page to name
  const HOME = /^(localhost|.*\.(local|internal|home|lan)|\d{1,3}(\.\d{1,3}){3}|\[.*)$/i;
  const TINY = /(^|[-_./])(thumb(nail)?s?|small|preview|tiny|mini|square|icon|avatar|tn)(?=[-_./]|$)/i;
  // a GIF is a .gif file, or a clip that its site shows as one. A short silent video alone is not enough.
  const LOOPS = /\/\/[^/]*\b(giphy|tenor)\.com\/|\/tweet_video(_thumb)?\//;
  // the boxes of single posts that carry the label GIF, looked up once per scan
  let gifMarks = null;
  const gifBoxes = () => {
    if (gifMarks) return gifMarks; gifMarks = new Set(); setTimeout(() => { gifMarks = null; });
    const t = document.evaluate('//body//text()[string-length(.)<12 and translate(normalize-space(.),"GIF","gif")="gif"]', document, null, 7, null);
    for (let i = 0; i < Math.min(t.snapshotLength, 2000); i++) for (let e = t.snapshotItem(i).parentElement, n = 0; e && n < 6 && e !== document.body && e.querySelectorAll('img,video').length < 3; e = e.parentElement, n++) gifMarks.add(e);
    return gifMarks;
  };
  const saysGif = el => {
    if (/redgifs/.test(location.hostname)) return false; // its clips can have sound
    const a = el.closest?.('a[href*=".gifv" i]'); if (a && /\.gifv$/i.test(path(a.href))) return true;
    for (let e = up(el), n = 0; e && n < 5; e = up(e), n++) if (gifBoxes().has(e)) return true;
    return false;
  };
  const sortFor = it => {
    if (it.sorted?.[0] !== it.src || it.sorted[1] !== it.kind) it.sorted = [it.src, it.kind, it.gif || /\.gifv?$/i.test(path(it.src)) || LOOPS.test(it.src + ' ' + it.poster) ? 'gif' : it.kind === 'photo' ? 'photo' : 'video'];
    return it.sorted[2];
  };
  const PLAIN = /^(images?|photos?|pictures?|img|pic|thumb(nail)?s?|small|medium|large|big|full|original|orig|default|index|main|cover|preview|file|latest|max|\d{1,3}|\d+x\d*)$/;
  // the part of an address that names the picture, without what only says its size
  const siteOf = u => { try { return new URL(u, location.href).hostname.split('.').slice(-2)[0].toLowerCase(); } catch { return ''; } };
  const nameIn = u => {
    try { const q = new URL(u, location.href).searchParams; for (const k of ['url', 'src', 'image']) if (IMG.test((q.get(k) || '').split('?')[0])) u = q.get(k); } catch {}
    const bits = path(u).split('/').filter(Boolean), file = bits.findLastIndex(b => IMG.test(b));
    if (file >= 0) bits.length = file + 1;
    for (let k = 0; k < 2 && bits.length; k++) {
      let n = bits.pop().toLowerCase().replace(IMG, ''), was;
      do { was = n; n = n.replace(/[-_.](\d{2,4}x\d{0,4}|\d{2,4}(px|w|h)|thumb(nail)?s?|small|medium|large|big|preview|square|scaled|orig(inal)?|full(size)?|cropped|tn|sm|md|lg|hd|[smltbqo])$/, '').replace(/^(thumb(nail)?s?|small|medium|large|big|preview|full|tn|mini|\d{2,4}(px|full)|\d{2,4}x\d{0,4})[-_.]/, ''); } while (n !== was);
      const s = siteOf(u); if (s.length > 3 && n.startsWith(s) && /^[-_]\w{4}/.test(n.slice(s.length))) n = n.slice(s.length + 1); // "wallhaven-ab12cd" is "ab12cd"
      if (n.length > 3 && !PLAIN.test(n)) return n;
    }
    return '';
  };
  const widthIn = u => +(SIZE.exec(path(u))?.[1] || /[?&](?:w|width|maxwidth)=(\d+)/i.exec(u)?.[1] || /\/(\d{3,4})px-/.exec(u)?.[1] || (TINY.test(path(u)) ? 100 : 2000)); // no size in it: probably the original
  // the same address without the part that asks for a small copy
  const guesses = u => {
    const out = []; let x; try { x = new URL(u); } catch { return out; }
    if (!/^https?:$/.test(x.protocol)) return out;
    const own = /^\/(\w{5}|\w{7})[a-z]?(_d)?\.(\w+)$/.exec(x.pathname);
    if (x.hostname === 'i.imgur.com' && own) return [`https://i.imgur.com/${own[1]}.${own[3] === 'webp' ? 'jpg' : own[3]}`];
    for (const k of ['url', 'src', 'image']) { const v = x.searchParams.get(k); if (v && IMG.test(v.split('?')[0])) try { out.push(new URL(v, x).href); } catch {} }
    const p = x.pathname.replace(/[-_.](\d{2,4}x\d{2,4}|thumb(nail)?|small|preview|tn)(?=\.\w+$)/i, '').replace(/\/(thumb(nail)?|small|preview|tn)[-_](?=[^/]+$)/i, '/').replace(/\/scale-to-width(-down)?\/\d+/, '').replace(/\/upload\/(?:[a-z]{1,2}_[^/]+\/)+/, '/upload/');
    if (p !== x.pathname && p.length > 5) out.push(x.origin + p + x.search);
    if (IMG.test(x.pathname)) { const q = x.search.slice(1).split('&').filter(k => !/^(w|h|width|height|maxwidth|size|resize|fit|crop|quality|q|dpr)=/i.test(k)).join('&'), y = x.origin + x.pathname + (q && '?' + q); if (y !== x.href) out.push(y); }
    return out.slice(0, 2);
  };
  const AGE = /age[-_ ]?(gate|verif|check|confirm|disclaimer)|(must be|are you|i am|i'm|over|under) (over |at least |under )?(18|21)/i;
  const GATES = 'dialog,[role="dialog"],form,[id*="age" i],[class*="age-" i],[class*="gate" i],[class*="modal" i],[class*="overlay" i],[class*="popup" i]';
  const asksAge = doc => [...doc.querySelectorAll(GATES)].some(e => AGE.test(e.id + ' ' + e.className + ' ' + e.textContent.slice(0, 600)));
  // ---- the words on a post's own page: its title, description, tags and whether the site marks it as adult
  // left alone: menus, side columns, comments and the cards of other posts
  const BESIDE = 'nav,aside,footer,form,[role="navigation"],[role="complementary"],[class*="related" i],[class*="recommend" i],[class*="similar" i],[class*="suggest" i],[class*="comment" i],[class*="sidebar" i],[class*="popular" i],[class*="trending" i],[class*="menu" i],[class*="footer" i],[id*="related" i],[id*="recommend" i],[id*="comment" i],[id*="sidebar" i],[id*="footer" i],[id*="menu" i]';
  const tagLinks = () => TAGGED + ',a[href*="/category/" i],a[href*="/categories/" i],[class*="categor" i] a,[class*="keyword" i] a,a[href*="/search/" i],a[href*="?q=" i],a[href*="query=" i]';
  const metas = (doc, q) => [...doc.querySelectorAll(q)].map(m => m.content.trim()).filter(Boolean);
  const NAMED = 'meta[name="description" i],meta[property="og:description"],meta[name="keywords" i]';
  let same0 = ['', null]; // what every page of this site says, going by the list: no sign of what one post shows
  const sameHere = () => {
    if (same0[0] !== location.href) { const rows = new Map(); for (const a of document.querySelectorAll(tagLinks())) { const p = a.parentElement?.closest('ul,ol,div,p,section') || a; if (!rows.has(p)) rows.set(p, []); rows.get(p).push(tidyTag(a.textContent)); } const one = t => (t || '').replace(/\s+/g, ' ').trim(); same0 = [location.href, { named: new Set([...document.title.split(/\s+[|–—·»:-]+\s+/), ...metas(document, 'meta[property="og:title"]'), ...[...document.querySelectorAll('h1')].slice(0, 2).map(e => e.textContent)].map(one)), said: new Set(metas(document, NAMED)), keys: new Set(metas(document, 'meta[name="keywords" i]').flatMap(t => t.split(',')).map(t => t.trim().toLowerCase())), rows: new Set([...rows.values()].filter(x => x.length > 4).map(x => x.join('|'))) }]; }
    return same0[1];
  };
  const tidyTag = t => t.replace(/\s+/g, ' ').trim().replace(/^[#?+\s]+/, '').replace(/\s*\(\s*[\d.,]+\s*[km]?\s*\)$/i, '');
  const wordsIn = (doc, base, text) => {
    if (asksAge(doc) && (stopSign() || !asksAge(document))) return null; // an age question that is not answered yet on the page in front
    const core = doc.querySelector('h1') || doc.querySelector('main img,article img,video,#image,#img'), own = shapeOf(base), here0 = sameHere(), site = siteOf(base), at = base.split('#')[0];
    const full = v => { try { return new URL(v, base).href; } catch { return ''; } };
    const beside = e => {
      for (let a = e; a && a !== doc.body; a = a.parentElement) {
        if (core && a.contains(core)) return false;
        if (a.matches(BESIDE)) return true;
        if (/^(ARTICLE|LI|FIGURE|DIV)$/.test(a.tagName)) for (const l of [...a.querySelectorAll('a[href]')].slice(0, 4)) if (l.querySelector('img')) { const to = full(l.getAttribute('href')).split('#')[0]; if (to && to !== at && shapeOf(to) === own) return true; } // another post's card
      }
      return false;
    };
    const tags = new Map(), put = (t, to) => { t = tidyTag(t); if (t.length > 1 && t.length < 50 && !/^[\d.,\s]+[km]?$/i.test(t) && !/^(more|all|tags?|search|edit|add( tags?)?|show more|see all|categories)$/i.test(t) && (tags.size < 60 || tags.has(t))) tags.set(t, tags.get(t) || to || ''); };
    const rows = new Map();
    for (const a of [...doc.querySelectorAll(tagLinks())].slice(0, 600)) { if (a.textContent.length > 60 || a.querySelector('a,img') || beside(a)) continue; const p = a.parentElement?.closest('ul,ol,div,p,section') || a; if (!rows.has(p)) rows.set(p, []); rows.get(p).push(a); }
    for (const row of rows.values()) { if (row.length > 4 && here0.rows.has(row.map(a => tidyTag(a.textContent)).join('|'))) continue; for (const a of row) put(a.textContent, a.tagName === 'A' && a.hasAttribute('href') ? full(a.getAttribute('href')) : ''); }
    for (const t of metas(doc, 'meta[property="article:tag"],meta[property="og:video:tag"],meta[property="video:tag"]')) for (const x of t.split(',')) put(x);
    for (const t of metas(doc, 'meta[name="keywords" i]').flatMap(t => t.split(','))) if (!here0.keys.has(t.trim().toLowerCase())) put(t);
    // pages that are put together by scripts: only when their data holds one list of tags, or it may be another post's
    if (!tags.size) { const lists = new Set([...text.matchAll(/\\?"(?:tags|keywords|categories)\\?"\s*:\s*\[([^\[\]]{2,3000})\]/g)].map(m => m[1])); if (lists.size === 1) for (const [, a, b] of [...lists][0].replace(/\\"/g, '"').matchAll(/"(?:name|title|label|text)"\s*:\s*"([^"\\]{2,49})"|(?:^|,)\s*"([^"\\]{2,49})"(?=\s*(?:,|$))/g)) put(a || b); }
    const line = t => (t || '').replace(/\s+/g, ' ').trim(), said = [];
    for (const t of [...doc.title.split(/\s+[|–—·»:-]+\s+/), ...metas(doc, 'meta[property="og:title"]')]) if (!keyed(t).replace(/ /g, '').includes(site)) said.push(line(t));
    for (const e of [...doc.querySelectorAll('h1')].slice(0, 2)) said.push(line(e.textContent));
    for (const e of [...doc.querySelectorAll('[itemprop="description"],figcaption,[class*="description" i],[class*="caption" i],[id*="desc" i]')].slice(0, 12)) if (!beside(e)) { const c = e.cloneNode(true); for (const x of c.querySelectorAll('script,style,noscript')) x.remove(); said.push(line(c.textContent)); }
    let adult = metas(doc, 'meta[name="rating" i],meta[http-equiv="rating" i],meta[http-equiv="pics-label" i]').some(t => /adult|mature|restricted|rta-5042/i.test(t)) || /"isFamilyFriendly"\s*:\s*"?false/i.test(text) || [...tags.keys()].some(t => MARKED.test(t));
    for (const e of adult ? [] : doc.querySelectorAll('[data-rating],[nsfw],[data-nsfw="true"],[class*="nsfw" i],[class*="r18" i],[class*="over18" i],[class*="over-18" i]')) if (!e.closest('button,label,select') && (/^(e|q|explicit|questionable|r18|adult|nsfw)$/i.test(e.getAttribute('data-rating') || '') || e.hasAttribute('nsfw') || e.getAttribute('data-nsfw') === 'true' || /(^|[\s_-])(nsfw|over-?18|r18)(?=[\s_-]|$)/i.test(e.getAttribute('class') || '')) && !beside(e)) { adult = true; break; }
    for (const e of adult ? [] : doc.querySelectorAll('span,a,b,strong,small,div,li,p,dd,td,em,i')) { if (e.childElementCount > 1 || e.textContent.length > 40) continue; const t = line(e.textContent); if ((MARKED.test(t) || /^rating\W*(explicit|questionable|e|q|mature|adult|r-?18)$/i.test(t)) && !e.closest('button,label,select') && !beside(e)) { adult = true; break; } }
    const words = [...new Set(said.filter(t => t && !here0.named.has(t)))].join(' \n '); // a title that the list has too is the site's, not the post's
    // the block list sees all of it, also what is cut off below and what the page only tells search engines
    const all = [...said, ...tags.keys(), ...metas(doc, NAMED).filter(t => !here0.said.has(t)), spelt(path(base))].join('\n');
    return { tags: [...tags.keys()], to: tags, text: words.slice(0, 1500), adult, bad: barred(all) };
  };
  const wordsBy = new Map(); // by the page's address; false: nothing to read there
  const atOf = it => { if (!it.at0 || it.at0[0] !== it.link) it.at0 = [it.link, it.link ? pageOf(it) : '']; return it.at0[1]; };
  const tellSaved = it => { if (saved.some(s => oneSave(s, it.key.slice(0, 4000), it.site) && !s.adult)) { recall(); resave(all => all.map(s => oneSave(s, it.key.slice(0, 4000), it.site) ? { ...s, adult: true } : s)); } };
  const tell = (at, w) => {
    if (wordsBy.size > 3000) wordsBy.delete(wordsBy.keys().next().value);
    wordsBy.set(at, w || false); if (!w) return;
    if (on) for (const it of items) if (atOf(it) === at && (w.adult || it.adult)) queueMicrotask(() => { if (!banned(it)) return; if (it.new1) { const k = it.new1; it.new1 = ''; for (const id of undo0?.k === k ? undo0.made : []) editBin(id, null); undoOff(); recall(); resave(all => all.filter(s => !oneSave(s, k, it.site))); } expel(it); });
    for (const it of items) if (atOf(it) === at) { it.far = w; it.facts = it.hit = null; if (w.adult) { it.adult = true; if (it.key) tellSaved(it); } if (on && at >= 0 && (list[at] === it || list[at]?.of === it)) retag(it); }
  };
  const tagPage = (it, t) => {
    try { const u = new URL(it.far?.to.get(t) || it.to?.get(t)); return u.origin === location.origin && /^https?:$/.test(u.protocol) && u.pathname !== '/' && !acts(u) && u.href.split('#')[0] !== location.href.split('#')[0] && u.href.length < 2000 ? u.href : ''; } catch { return ''; }
  };
  const tagLine = it0 => {
    const it = it0.of || it0, tags = tagsOf(it).slice(0, 14); if (!tags.length) return [];
    return [h('small', { className: 'tags' }, ...tags.map(t => { const u = tagPage(it, t), say = '#' + t.replace(/[\s_]+/g, ''); if (!u) return drawn('span', say); const b = drawn('button', say, { onclick: () => { goMark(true, true); toast('Opening ' + say, 7000); location.href = u; } }); b.setAttribute('aria-label', `Open the page for ${t} on this site`); return b; }))];
  };
  const retag = it => { const line = ui?.info.querySelector('.tags:not(.seen)'), now1 = tagLine(it)[0]; if (!now1) return; line ? line.replaceWith(now1) : (ui.info.querySelector('.seen') || { before: e => ui.info.append(e) }).before(now1); };
  const tagsOf = it => it.far && !it.far.bad ? [...new Set([...(it.tags || []), ...it.far.tags])] : it.tags || [];
  // the same question, in a page that is open in a frame and as far as it can be seen there
  const ageShown = doc => [...doc.querySelectorAll(GATES)].some(e => AGE.test(e.id + ' ' + e.className + ' ' + e.textContent.slice(0, 600)) && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden');
  // every picture that a page names, and the ones it calls its own
  const picturesIn = (text, base) => {
    const doc = new DOMParser().parseFromString(text, 'text/html'), all = new Map(), main = [], on = new Map(), films = [], can = document.createElement('video');
    try { base = new URL(doc.querySelector('base[href]')?.getAttribute('href') || '', base).href; } catch {}
    const add = (u, w, to) => { try { u = new URL(u.trim(), base).href; } catch { return; } if (!/^https?:/.test(u) || /\.svg$/i.test(path(u)) || HOME.test(host(u)) && !HOME.test(location.hostname)) return; if (!(all.get(u) > w)) all.set(u, w || widthIn(u)); to?.push(u); };
    for (const a of doc.querySelectorAll('a[href]')) { const v = a.getAttribute('href'); if (IMG.test(v.split(/[?#]/)[0]) && isFile(v.split(/[?#]/)[0])) add(v); }
    for (const m of doc.querySelectorAll('img,source')) {
      for (const set of [m.getAttribute('srcset'), m.dataset.srcset, m.dataset.lazySrcset]) for (const [, u, n] of (set || '').matchAll(/(\S+)\s+(\d+)w/g)) add(u, +n);
      for (const u of [m.tagName === 'IMG' && m.getAttribute('src'), kept(m, FULL), kept(m, LATER)]) if (u) { add(u); const a = m.closest('a[href]'); if (a) try { on.set(new URL(u, base).href, new URL(a.getAttribute('href'), base).href); } catch {} }
    }
    for (const m of doc.querySelectorAll('[original],[zoomfile],[file],[data-orig-file]')) for (const n of ['original', 'zoomfile', 'file', 'data-orig-file']) { const v = m.getAttribute(n); if (v && IMG.test(v.split(/[?#]/)[0])) add(v, n === 'original' ? 1999 : 0); }
    for (const m of doc.querySelectorAll('meta[property="og:image"],meta[property="og:image:secure_url"],meta[name="twitter:image"],meta[itemprop="image"]')) if (m.content) add(m.content, 0, main);
    for (const m of doc.querySelectorAll('link[rel="image_src"]')) add(m.getAttribute('href') || '', 0, main);
    for (const m of doc.querySelectorAll('[itemprop="image"],#image,#img,#photo,main figure img')) { const v = kept(m, FULL) || m.getAttribute('src') || m.getAttribute('href'); if (v) add(v, 0, main); }
    for (const v of doc.querySelectorAll('video')) {
      const s = [...v.querySelectorAll('source')].filter(s => !s.type || can.canPlayType(s.type)).map(s => s.getAttribute('src')), us = [v.getAttribute('src'), ...s].filter(u => u && !/^(blob|data):|\.(m3u8|mpd)([?#]|$)/i.test(u));
      for (const u of us) try { films.push(new URL(u, base).href); } catch {}
    }
    // pages that are put together by scripts carry the addresses in their data
    for (const [u] of text.matchAll(/https?:(?:\\?\/|\\u002f){2}(?:[^\s"'`<>()\\]|\\\/|\\u002f)+?\.(?:jpe?g|png|webp|avif|gif)(?![\w.%-])(?:\?(?:[^\s"'`<>()\\]|\\u0026)*)?/gi)) add(u.replace(/\\u002f/gi, '/').replace(/\\\//g, '/').replace(/\\u0026/gi, '&').replace(/&amp;/g, '&'));
    if (films.length && asksAge(doc)) films.length = 0;
    return { words: wordsIn(doc, base, text), all, main, on, set: setIn(doc, base), films: [...new Set(films)].filter(u => /^https?:/.test(u) && !AD_HOST.test(host(u))) };
  };
  const arriving = new WeakSet(); // its first part is here
  const load = (u, stop) => new Promise(done => {
    const m = document.createElement('img'), peek = setInterval(() => { if (m.naturalWidth) { arriving.add(stop); clearInterval(peek); } }, 400), end = ok => { clearInterval(peek); stop.removeEventListener('abort', off); m.onload = m.onerror = null; done(ok); }, off = () => { m.src = ''; end(null); };
    m.onload = () => end(m); m.onerror = () => end(null); m.decoding = 'async'; m.draggable = false; if (mainOf(host(u))) m.referrerPolicy = 'no-referrer'; stop.addEventListener('abort', off); m.src = u;
  });
  // Three more places to find it, for thumbnails without a page of their own:
  // 1. the addresses that the page keeps at the thumbnail, for its own click
  const PIC = /(?:https?:\/\/|\/\/|\.{0,2}\/)?[^\s"'`<>(),;|=]+\.(?:jpe?g|png|webp|avif|gif)(?:\?[^\s"'`<>()|]*)?/gi;
  const saysVideo = el => {
    for (let a = el, i = 0; a?.getAttribute && i < 4; a = up(a), i++) if (/^(mp4|webm|zip|gif)$/.test(a.getAttribute('data-file-ext') || '') || /(^|[\s_-])(webm|video|mp4|animated)(?=[\s_-]|$)/i.test((a.getAttribute('class') || '') + ' ' + (a.getAttribute('data-tags') || a.title || '').slice(0, 2000))) return i < 1 || a.querySelectorAll('img').length < 2;
    return false;
  };
  const atHand = it => {
    const out = new Set();
    for (let a = it.el, i = 0; a?.getAttributeNames && i < 6; a = up(a), i++) {
      if (i && boxes.get(a) !== it) break; // beyond this post's own box
      for (const n of a.getAttributeNames()) if (!/^(src|srcset|style|class|id|alt|title|poster|sizes|aria-label)$/.test(n)) for (const [u] of (a.getAttribute(n) || '').slice(0, 4000).matchAll(PIC)) { const x = abs(u.replace(/\\\//g, '/')); if (x) out.add(x); }
    }
    return [...out];
  };
  // 2. the data in the page's scripts: the other pictures in the same record as this one
  let data = '', dataSize = -1;
  const onRecord = it => {
    let size = 0; const s = [...document.scripts].filter(x => !x.src && x.textContent.length > 60); for (const x of s) size += x.textContent.length;
    if (size !== dataSize) { dataSize = size; data = size < 8e6 ? s.map(x => x.textContent).join('\n').replace(/\\u002f/gi, '/').replace(/\\\//g, '/').replace(/\\u0026/gi, '&') : ''; }
    const file = path(it.low || it.src).split('/').pop(); if (file.length < 5 || !data) return [];
    for (let from = 0, k = 0; k < 4; k++) {
      const i = data.indexOf(file, from); if (i < 0) break; from = i + file.length;
      let a = i, b = i;
      for (let level = 0; level < 3; level++) {
        for (let d = 0; a > 0 && i - a < 4000;) { const c = data[--a]; if (c === '}') d++; else if (c === '{' && !d--) break; }
        for (let d = 0; b < data.length && b - i < 4000;) { const c = data[++b]; if (c === '{') d++; else if (c === '}' && !d--) break; }
        const record = data.slice(a, b + 1), found = [...new Set([...record.matchAll(PIC)].map(m => abs(m[0])))].filter(u => u && !u.endsWith('/' + file));
        if (record.length > 7000 || found.length > 7) break; // this holds several pictures
        if (found.length) return found;
      }
    }
    return [];
  };
  // 3. a rule: how the address of the big picture is made from the thumbnail's. It is learned from one that was found or opened on the page, and proves itself on the next two.
  const cutUp = u => u.split(/([^A-Za-z0-9]+)/);
  const shape = u => cutUp(u).map((x, i) => i % 2 ? x : '').join('_');
  const small = it => it.first || it.low || it.src;
  const ruleFrom = (t, b, it) => {
    if (!/^https?:/.test(t) || !/^https?:/.test(b) || t === b || t.length + b.length > 4000 || /[?&](expires?|end|sig\w*|x-amz-\w+|secure|token|hash|md5|hmac|key-pair-id|policy|st|e|t)=[\w%-]{6,}/i.test(b)) return null;
    const a = cutUp(t), others = items.filter(o => o !== it && o.kind === 'photo' && shape(small(o)) === shape(t)).slice(0, 30).map(o => cutUp(small(o)));
    const varies = a.map((x, i) => others.some(o => o[i] !== x)), parts = cutUp(b), turn = {}; let own = 0, unsure = false;
    const make = parts.map((x, i) => {
      if (i % 2) return x;
      if (/^\d$/.test(x)) { // the same digit may stand in more than one place: then they go in order
        const all = a.flatMap((y, j) => y === x && !(j % 2) ? [j] : []), those = all.some(j => varies[j]) ? all.filter(j => varies[j]) : all; if (!those.length) return x;
        const n = parts.filter((y, j) => y === x && !(j % 2)).length; if (n === those.length) return those[turn[x] = (turn[x] ?? -1) + 1]; if (varies[those[0]]) unsure = true; return x;
      }
      const at = x.length < 2 ? -1 : a.findIndex((y, j) => y === x && varies[j]); if (at >= 0) { if (x.length > 2) own++; return at; } return x;
    });
    return own && !unsure ? { shape: shape(t), make, good: 0, bad: 0 } : null;
  };
  const apply = (rule, u) => { const a = cutUp(u); return rule.shape === shape(u) ? rule.make.map(x => typeof x === 'number' ? a[x] : x).join('') : ''; };
  const rulesHere = () => (prefs.rules ||= {})[location.hostname] || [];
  const learn = (t, b, it) => {
    const rule = ruleFrom(t, b, it), had = rulesHere(); if (!rule || had.some(r => JSON.stringify(r.make) === JSON.stringify(rule.make) && r.shape === rule.shape)) return false;
    prefs.rules[location.hostname] = [rule, ...had].slice(0, 4);
    const sites = Object.keys(prefs.rules); if (sites.length > 80) delete prefs.rules[sites[0]];
    for (const o of items) if (o.full === 1) o.full = 0; // worth another look
    return true;
  };
  // big pictures that the site itself has opened on this page
  const opened = new Set();
  const noteBig = m => { const u = m?.tagName === 'IMG' && m.naturalWidth * m.naturalHeight > 3e5 && Math.max(m.naturalWidth, m.naturalHeight) > 700 && (m.currentSrc || m.src); if (/^https?:/.test(u) && opened.size < 60) opened.add(u); };
  const learnOpened = () => {
    for (const m of document.images) noteBig(m);
    for (const b of opened) {
      const bits = new Set(cutUp(b).filter((x, i) => !(i % 2) && x.length > 3 && /\d/.test(x) || x.length > 7));
      const it = items.find(o => o.kind === 'photo' && small(o) !== b && !opened.has(small(o)) && cutUp(small(o)).some(x => bits.has(x)) && ruleFrom(small(o), b, o));
      if (it) { opened.delete(b); if (learn(small(it), b, it)) break; }
    }
  };
  // sites whose rule is known; found in the source of open tools
  const KNOWN = [
    [/^https?:\/\/[\w.-]*wikifeetx?\.com\/(?:.*\D)?(\d{4,})\.\w+$/, m => { const who = location.pathname.split('/')[1]; return who && `https://pics.wikifeet.com/${who}-Feet-${m[1]}.jpg`; }],
    [/^(https?:\/\/i\.pximg\.net)\/c\/[^/]+\/(?:img|custom)-(?:master|thumb)\/(.+_p\d+)_\w+\.jpg$/, m => `${m[1]}/img-master/${m[2]}_master1200.jpg`],
    [/^(https?:\/\/(?:live|farm\d+)\.static\.?flickr\.com\/.+\/\d+_[0-9a-f]+)(?:_[a-z])?\.jpg$/, m => m[1] + '_b.jpg'],
    [/^(https?:\/\/img-9gag-fun\.9cache\.com\/photo\/\w+)_\d+s\w*\.\w+$/, m => m[1] + '_700b.jpg'],
    [/^(https?:\/\/cdni\.pornpics\.\w+)\/\d{3}\/(.+)$/, m => `${m[1]}/1280/${m[2]}`],
  ];
  KNOWN.push([/^(https?:\/\/)th(\.wallhaven\.cc(?::\d+)?)\/\w+\/(\w\w)\/(\w+)\.jpg$/, (m, it) => { const u = `${m[1]}w${m[2]}/full/${m[3]}/wallhaven-${m[4]}`, png = it.el?.closest?.('figure')?.querySelector('.png'); return [u + (png ? '.png' : '.jpg'), u + (png ? '.jpg' : '.png')]; }]); // the small copy is always a .jpg; the page marks the ones that are a .png
  let misses = 0, wrong = 0; // pages read and addresses guessed in a row for nothing: then this site's posts are left alone
  const pages = new Map(); // the last few pages read; an album's pictures all lead to one
  let slowTo = 0, toldOff = 0, pace = 450; // a site that says too many pages: wait at least a minute, then go on slowly; the second time stop for good
  const read1 = new Map(); // pages read for a search, so that opening the post doesn't load them again
  const readPage = async (at, stop, quiet) => {
    if (pages.has(at) || read1.has(at)) return pages.get(at) || read1.get(at);
    const a = await fetch(at, { credentials: 'same-origin', signal: stop }), type = a.headers.get('content-type') || '';
    if (!quiet) misses++;
    if (quiet && a.status === 429 && toldOff++ < 1) { const s = +a.headers.get('retry-after') || 60; if (s < 301) { slowTo = Date.now() + Math.max(60, s) * 1000; pace = 1600; throw new Error('slower'); } }
    if (/^(403|429|503)$/.test(a.status)) misses = 99; // the site doesn't want this
    if (a.redirected && /log-?in|sign-?in/i.test(path(a.url))) return null; // for members: this post only
    if (a.redirected && /verif|captcha|challenge|blocked|denied/i.test(path(a.url))) { misses = 99; return null; } // it asks for a person
    if (!a.ok || a.headers.get('content-length') > 4e6 || new URL(a.url).pathname === '/') return null;
    if (/^image\/(?!svg)/.test(type)) return { picture: a.url };
    if (!/html/.test(type)) return null;
    const text = await a.text(); await calm(); if (stop?.aborted || text.length > 4e6) return null;
    const p = picturesIn(text, a.url); tell(at, p.words);
    if (quiet) { if (read1.size > 60) read1.delete(read1.keys().next().value); read1.set(at, p); return p; }
    if (pages.size > 5) pages.clear();
    pages.set(at, p); return p;
  };
  // the page of a post, if it may be read
  const pageOf = it => {
    let to; try { to = new URL(it.link); } catch { return ''; }
    if (to.origin !== location.origin || to.href.split('#')[0] === location.href.split('#')[0] || CLOSED.test(to.hostname)) return '';
    return acts(to) || chat() ? '' : to.href.split('#')[0];
  };
  // the pictures that a gallery's page lists: links to files, or thumbnails that all lead to pages of one sort, or a column of plain pictures
  const setIn = (doc, base) => {
    const groups = new Map(), own = shapeOf(base), full = u => { try { return new URL(u, base).href; } catch { return ''; } };
    for (const m of doc.querySelectorAll('img')) {
      if (m.closest('header,nav,footer,aside,[class*="related" i],[class*="recommend" i],[class*="comment" i]') || +m.getAttribute('width') && +m.getAttribute('width') < 60) continue;
      const src = full(kept(m, FULL) || kept(m, LATER) || m.getAttribute('src') || ''), a = m.closest('a[href]'), to = a ? full(a.getAttribute('href')) : '';
      if (!/^https?:/.test(src) || /\.svg$/i.test(path(src)) || AD_HOST.test(host(src)) || JUNK.test(m.className + ' ' + path(src)) || LOGO.test(path(src)) || STAND.test(path(src))) continue;
      const file = to && isFile(path(to)) && IMG.test(path(to)); if (to && !file && (family(to) !== family(base) && !mainOf(host(to)) || PEOPLE.test(path(to).split('/')[1]) || shapeOf(to) === own)) continue;
      if (!to && TINY.test(path(src))) continue;
      const k = file ? 'file' : to ? 'page ' + shapeOf(to) : 'plain ' + (m.parentElement?.className || '') + '|' + m.className, g = groups.get(k) || new Map(); groups.set(k, g);
      const key = file ? to : to || src; if (!g.has(key)) g.set(key, file ? { src: to, low: src, link: base } : { src, low: '', link: to || base });
    }
    const best = [...groups].sort((a, b) => (b[0] === 'file') - (a[0] === 'file') || b[0].startsWith('page') - a[0].startsWith('page') || b[1].size - a[1].size).find(([k, g]) => g.size > (k.startsWith('plain') ? 2 : 1));
    return best ? [...best[1].values()].slice(0, 400) : [];
  };
  const joinSet = (it, found) => {
    if (it.set || it.of || it.kind !== 'photo' || !found?.set?.length || banned(it)) return;
    const names = [it.src, it.low, it.first].filter(Boolean).map(nameIn), same = [it.src, it.low, it.first], is = f => found.set.findIndex(s => [s.src, s.low].some(u => u && f(u)));
    let at0 = is(u => same.includes(u)); if (at0 < 0) at0 = is(u => nameIn(u) && names.includes(nameIn(u)));
    if (found.set.length < 2 && at0 >= 0) return;
    const set = found.set.map(s => ({ ...s, kind: 'photo', poster: '', key: keyOf(s.src), text: it.text, site: it.site, tags: it.tags || [], adult: it.adult, of: it }));
    if (at0 >= 0) set[at0] = it; else set.unshift(it);
    set.forEach((s, i) => { s.set = set; s.side = i; }); if (on && list[at] === it) sides(it);
  };
  // ---------- slides that a site draws with its own scripts, after a post is opened. The post's page is opened in a frame that isn't seen, only when the person swipes to the side
  let plainOnes = 0; // posts looked at in a row that had one picture only: then this site isn't one with slides
  const drawnSet = (it, at0) => new Promise(done => {
    const f = h('iframe', { tabIndex: -1 }), names = [it.src, it.low, it.first].filter(Boolean).map(nameIn).filter(Boolean), start = new URL(at0).pathname, got = new Map();
    f.setAttribute('sandbox', 'allow-scripts allow-same-origin'); f.setAttribute('aria-hidden', 'true'); f.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;border:0;opacity:0;pointer-events:none;z-index:-1';
    let n = 0, loaded = 0, same = 0, was = 0, waiting = 0, turns = 0, ended = false, room = null, told1 = 0;
    const end = why => { if (ended) return; ended = true; clearInterval(t); document.removeEventListener('securitypolicyviolation', shut1); f.remove(); done({ set: got.size > 1 ? [...got.values()] : null, why }); };
    const shut1 = e => { if (/^(frame|child|default)-src/.test(e.effectiveDirective)) end('closed'); }; // this page allows no frames
    const addr = m => { for (const u of [m.currentSrc, m.getAttribute('src'), kept(m, LATER)]) try { const x = u && new URL(u, at0).href; if (/^https?:/.test(x) && !AD_HOST.test(host(x)) && !/\.svg$/i.test(path(x)) && !LOGO.test(path(x))) return x; } catch {} return ''; };
    const elsewhere = m => { const a = m.closest('a[href]'); try { return !!a && !isFile(new URL(a.href, at0).pathname) && new URL(a.href, at0).pathname !== start; } catch { return true; } }; // it leads to another post
    const look1 = d => {
      const W = f.clientWidth, all = [...d.querySelectorAll('img')].filter(m => addr(m) && !m.closest('header,nav,footer,aside') && !elsewhere(m));
      const first = room?.isConnected ? all.find(m => room.contains(m)) : all.find(m => names.includes(nameIn(addr(m)))) || all.find(m => m.offsetWidth > W * .5 && m.offsetHeight > 150); if (!first) return null;
      let box = room?.isConnected ? room : first; if (box === first) // the biggest part of the page around it that holds no other posts
      for (let p = first.parentElement; p && p !== d.body && ![...p.querySelectorAll('a[href] img')].some(elsewhere); p = p.parentElement) box = p;
      room = box;
      const mine = all.filter(m => box.contains(m) && (m === first || !m.offsetWidth || m.offsetWidth > first.offsetWidth * .6));
      for (const m of mine) { const u = addr(m), k = nameIn(u) || u; if (!got.has(k) && got.size < 200) got.set(k, { src: u, low: '', link: at0 }); }
      return { box, first };
    };
    const t = setInterval(() => {
      if (!f.isConnected || !on || n++ > 90) return end();
      let d; try { d = f.contentDocument; } catch {}
      if (loaded && !d) return end('closed');
      if (!d?.body || d.URL === 'about:blank' || d.readyState === 'loading') return;
      if (d.location.pathname !== start) return end(); // it moved on to another post, or somewhere else
      if (ageShown(d)) { got.clear(); return end('age'); }
      if (!told1 && loaded) { told1 = 1; try { tell(at0, wordsIn(d, at0, '')); } catch {} if (banned(it)) { got.clear(); return end(); } }
      const s = look1(d); if (!s) { if (loaded && n > loaded + 40) end(); return; }
      if (got.size !== was) { was = got.size; same = 0; waiting = 0; return; }
      if (++same < 5) return;
      // one slide at a time: the site's own button brings the next
      const next = turns < 60 && [...s.box.querySelectorAll('button,[role="button"]')].find(b => /\b(next|right|forward)\b/i.test(nameOf(b)) && !/prev|post|page/i.test(nameOf(b)) && !b.disabled && b.offsetWidth);
      if (!next || waiting) return end();
      waiting = 1; same = -3; turns++; next.click();
    }, 120);
    f.onload = () => { loaded ||= n + 1; };
    document.addEventListener('securitypolicyviolation', shut1); f.src = at0; ui.wrap.append(f);
  });
  // asked for by a swipe to the side
  const setOf = async it => {
    if (it.set || it.noSet) return it.set;
    const at = it.kind === 'photo' && misses < 99 && pageOf(it); if (at) try { joinSet(it, await readPage(at, new AbortController().signal)); } catch {}
    if (at && !it.set && misses < 99 && plainOnes < 4 && !banned(it)) {
      const r = await drawnSet(it, at); if (r.set) { plainOnes = 0; joinSet(it, r); } else if (r.why) it.kept1 = r.why; else plainOnes++;
      if (r.why === 'closed') plainOnes = 9;
    } else if (at && !it.set && plainOnes === 9) it.kept1 = 'closed';
    it.noSet = !it.set; return it.set;
  };
  // m: the picture as it shows now, if it shows at all
  const GIF = /\.gif$/i;
  // the biggest copy that still fits a phone: at least 720 lines if there is one
  const linesIn = u => +(/(?:^|[^\d])(\d{3,4})p(?=\D|$)/i.exec(path(u))?.[1] || /\d{3,4}x(\d{3,4})(?=\D|$)/.exec(path(u))?.[1] || /[_-](240|360|480|540|720|1080|1440|2160)(?=\.\w+$)/.exec(path(u))?.[1] || 0);
  const bestClip = all => [...all].sort((a, b) => { const x = linesIn(a), y = linesIn(b); return (x < 720 ? 1e5 - x : x) - (y < 720 ? 1e5 - y : y); })[0] || '';
  const clipName = u => nameIn(u.replace(/([-_.]\d{3,4}p?)?\.\w+(?=$|[?#])/i, '.jpg'));
  const fuller = async (it, m, stop) => {
    const moving = GIF.test(path(m?.src)) || sortFor(it) === 'gif' && GIF.test(path(it.low || it.src));
    const w = m?.naturalWidth || 0, t = m?.naturalHeight || 0, tried = new Set([it.src, it.low, m?.src].filter(Boolean)), like = (a, b) => Math.abs(a / b - 1) < .06;
    // tiles that all have one shape are cut from their pictures
    const cut = !w || like(w, t) || items.filter(o => o !== it && o.el?.naturalWidth && like(o.el.naturalWidth / o.el.naturalHeight, w / t)).length > 2;
    const better = async (u, sure) => {
      if (tried.has(u) || tried.size > 9 || moving && !GIF.test(path(u))) return null; tried.add(u); // a still picture never takes the place of one that moves
      const n = await load(u, stop); if (!n) return null;
      const a = n.naturalWidth, b = n.naturalHeight;
      if (a * b < Math.max(w * t * 1.5, GIF.test(path(u)) ? 15e3 : 9e4)) return null;
      if (!w || like(a / b, w / t) || sure) return n;
      return cut && !like(a / b, 1.905) ? n : null; // that shape is a cut for links in chats
    };
    const seenAs = small(it), moves = !it.of && saysVideo(it.el);
    if (!moves) {
    for (const [at, to] of KNOWN) { const m = at.exec(seenAs); for (const u of m ? [to(m, it)].flat().filter(Boolean) : []) { const n = await better(u, true); if (n || stop.aborted) return n; } }
    if (!rulesHere().length) learnOpened();
    for (const rule of rulesHere()) {
      if (rule.bad > 2 && rule.bad > rule.good) continue;
      const u = apply(rule, seenAs); if (!u || u === seenAs || items.some(o => o !== it && o.src === u) || it.set?.some(o => o !== it && o.src === u)) continue;
      const n = await better(u, rule.good > 1); if (stop.aborted) return null;
      n ? rule.good++ : rule.bad++; if (rule.good < 4 || !n) savePrefs();
      if (n) return n;
    }
    const near = [...(it.of ? [] : atHand(it)), ...onRecord(it)].filter(u => widthIn(u) > w * 1.2).sort((x, y) => widthIn(y) - widthIn(x) || (nameIn(y) === nameIn(seenAs)) - (nameIn(x) === nameIn(seenAs)));
    for (const u of near.slice(0, 3)) { const n = await better(u, nameIn(u) === nameIn(seenAs)); if (n || stop.aborted) return n; }
    }
    if (wrong < 4 && !moves) for (const u of guesses(it.src)) { const n = await better(u, true); if (stop.aborted) return null; if (n) { wrong = 0; return n; } wrong++; }
    const name = nameIn(it.src) || nameIn(it.low);
    // the smallest one of at least 1600 dots, else the biggest
    const same = (all, n) => n ? [...all].filter(([u, s]) => s > w * 1.2 && nameIn(u) === n).sort((x, y) => GIF.test(path(y[0])) - GIF.test(path(x[0])) || (x[1] < 1600 ? 1e5 - x[1] : x[1]) - (y[1] < 1600 ? 1e5 - y[1] : y[1])).map(x => x[0]).slice(0, 3) : [];
    if (!moves) for (const p of pages.values()) for (const u of same(p.all, name).slice(0, 1)) { const n = await better(u, true); if (n || stop.aborted) return n; }
    if (misses > 3) return null;
    const at = pageOf(it), ask = u => readPage(u, stop), found = at && await ask(at); if (!found || banned(it)) return null;
    joinSet(it, found);
    if (found.picture) return better(found.picture, true);
    const { all, main } = found;
    const films = found.films, alone = !items.some(o => o !== it && o.link === it.link);
    const file = [it.src, it.low, it.first].map(u => found.on.get(u)).find(u => u && IMG.test(path(u)) && isFile(path(u))); if (file && !films.length) { const n = await better(file, true); if (n || stop.aborted) return n; }
    const clip = bestClip(films.filter(u => name && clipName(u) === name)) || !moving && (alone && films.length && new Set(films.map(clipName)).size === 1 && ![...all.keys()].some(u => !TINY.test(path(u)) && name && nameIn(u) === name) ? bestClip(films) : '');
    if (clip) return { clip };
    for (const u of same(all, name)) {
      const n = await better(u, true); if (stop.aborted) return null; if (!n) continue;
      const next = found.on.get(u)?.split('#')[0];
      if (n.naturalWidth < 1000 && next && next !== at && next.startsWith(at) && !isFile(path(next)) && next.length < at.length + 12 && !acts(next)) {
        const p = await ask(next), v = p && (p.picture || same(p.all, name)[0]), big = v && await load(v, stop); if (stop.aborted) return null;
        if (big && big.naturalWidth > n.naturalWidth * 1.2) return big;
      }
      return n;
    }
    // no picture of that name: the page's own picture, if this is the only one here that leads to it
    if (items.some(o => o !== it && o.link === it.link)) return null;
    const here = new Set([...document.querySelectorAll('meta[property="og:image"],meta[name="twitter:image"]')].map(x => nameIn(x.content)));
    for (const u of [...new Set(main)].filter(u => !here.has(nameIn(u)) && !LOGO.test(path(u)) && !/default|placeholder|share/i.test(path(u))).slice(0, 2)) for (const v of [...same(all, nameIn(u)), u]) { const n = await better(v); if (n || stop.aborted) return n; }
    return null;
  };

  // ---------- search, in the words that the site itself shows with a post. Nothing is sent anywhere.
  // Word lists: other words for the same thing, what boards, photo sites and Pixiv call it, and wikiFeet's letters. Each number is a line of "tags".
  // The last four are packed only to keep crude words out of sight here: the words for adults, and the words that keep a post out of every search.
  const unpack = s => new TextDecoder().decode(Uint8Array.from(atob(s), c => c.charCodeAt(0)));
  const LISTS = {
    tags: `black hair|dark hair|raven hair
brown hair|brunette|chestnut hair|light brown hair|honey brown hair|dark blonde hair|dirty blonde
blonde hair|blond|golden hair|platinum blonde hair|bleached hair|ice blonde
red hair|ginger|redhead|auburn hair|copper hair|mahogany hair
bright red hair|scarlet hair|crimson hair
orange hair|tangerine hair
pink hair|rose hair|pastel pink hair
purple hair|violet hair|lavender hair
blue hair|navy hair|cyan hair
teal hair|turquoise hair|aqua hair
green hair|emerald hair|mint hair
white hair|snow white hair
gray hair|grey hair|salt and pepper hair|silver hair|metallic hair
rainbow hair|multicolored hair|unicorn hair
two tone hair|split dye|half and half hair
ombre hair|gradient hair|balayage|dip dye
hair streak|highlight|colored streak
bald|shaved head|hairless
buzz cut|crew cut|military haircut
short hair|cropped hair
medium hair|shoulder length hair|mid length hair
long hair|long lock
very long hair|floor length hair|knee length hair
straight hair|sleek hair
wavy hair|beach wave
curly hair|curl|ringlet
coily hair|natural hair|kinky curly hair|tight curl
afro|afro hair
dreadlock|loc|dread
box braid|micro braid
cornrow|canerow
braid|plait|french braid|fishtail braid
twin braid|pigtail braid|double braid
ponytail|hair tied back|high ponytail
pigtail|twin tail|bunch
hair bun|topknot|chignon|updo|formal hair|bridal hair
space bun|double bun|odango
half up hair|half up half down
bob cut|bobbed hair|lob
bang|fringe|blunt bang
side swept bang|side part|side bang
hair over one eye|emo fringe|peekaboo bang
mohawk|mohican|faux hawk
undercut|fade haircut|shaved side
slicked back hair|gelled hair|combed back hair
pompadour|quiff|rockabilly hair
spiky hair|spiked hair|shonen hair
messy hair|bed head|tousled hair
wet hair|soaked hair|damp hair
hair blowing in the wind|windswept hair|flowing hair
flaming hair|fire hair|glowing hair
antenna hair|ahoge|cowlick
drill curl|ojou curl|ringlet drill
getting a haircut|barber|hairdresser|hair makeover
stubble|five o clock shadow|scruff
short beard|trimmed beard
long beard|wizard beard|bushy beard
mustache|moustache|handlebar mustache
goatee|chin beard|van dyke
sideburn|mutton chop
braided beard|viking beard|dwarf beard
very pale skin|porcelain skin|ivory skin
fair skin|light skin
tan skin|olive skin|bronze skin|sun kissed skin
brown skin|medium skin tone
dark brown skin|dark skin
deep dark skin|deep skin tone|very dark skin
green skin|green character
purple skin|violet skin
red skin|crimson skin
gray skin|grey skin|ashen skin
pure white skin|paper white skin
metallic skin|gold skin|silver skin|chrome skin
scaly skin|scale|reptile skin
sunburn|sunburnt
brown eye|hazel eye|dark eye
blue eye|light eye
green eye|emerald eye
red eye|crimson eye
yellow eye|golden eye|amber eye
purple eye|violet eye
gray eye|silver eye|grey eye
black eye|solid black eye
mismatched eye|heterochromia|odd eye
glowing eye|shining eye|laser eye
blank white eye|no pupil
smiling|smile|happy face|grin
laughing|laugh|cracking up
evil grin|villain smile|creepy smile|maniacal grin
smirk|smug face
crying|tear|sobbing|weeping
sad face|frown|unhappy|upset
angry face|mad|rage|scowl
shouting|screaming|yelling
surprised face|shocked|stunned|gasp
scared face|fear|terrified|afraid
confused face|puzzled|bewildered
disgusted face|grossed out|cringe face
blushing|rosy cheek|red cheek|embarrassed|flustered|shy
serious face|stern|stoic
neutral face|poker face|deadpan|expressionless
bored face|unimpressed|annoyed look
sleepy face|tired|yawning|exhausted
winking|wink
tongue out|silly face|tongue sticking out
pouting|pout|puffy cheek|sulking|duck face|puckered lip|kissy face
funny face|goofy face|derp face
gritted teeth|clenched teeth
closed eye|eye shut
sparkling eye|starry eye|heart eye|awe
baby|infant|newborn
toddler|small child
child|kid|children|youngster
teenager|teen|adolescent|high schooler
middle aged adult|midlife
older adult|senior|elderly|grandma|grandpa|old person
man|male|guy|gentleman
woman|female|lady
freckle|freckled
beauty mark|mole|beauty spot
tattoo|tattooed|ink|sleeve tattoo
scar|facial scar|battle scar
piercing|nose ring|lip piercing|eyebrow piercing
wrinkle|wrinkled skin
brace|dental brace
fang|vampire teeth|sharp teeth|snaggletooth
muscular build|muscle|buff|bodybuilder|abs
height difference|tall and short|very tall person|giant person
body paint|painted skin
face paint|festival face paint|war paint
dirt on face|muddy face|dirty face
blood on face|bloody|nosebleed
pregnant belly|pregnancy|maternity|baby bump
prosthetic limb|artificial limb
robot arm|cybernetic arm|bionic arm
animal ear|kemonomimi|furry ear|fox ear|wolf ear
cat ear|catgirl|catboy|neko ear
bunny ear|rabbit ear
horn|demon horn|antler
tail
feathered wing|angel wing
bat like wing|demon wing|dragon wing
halo|angel ring
extra arm|four arm|multiple arm
clawed hand|sharp nail
glowing marking|glowing tattoo|magic mark
no people|nobody|unoccupied|empty scene
one person|solo|single person
two people|pair|duo
three people|trio
small group|friend|squad|several people
crowd|audience|mob|mass
couple|lover|date|romantic pair
family|family portrait|relative
parent and child|mother and baby|father and child|mom|dad
twin|lookalike|double|matching pair
friend together|besty|friendship
person with pet|pet owner|human and dog
band or team lineup|team photo|cast photo|band photo
t shirt|tee|graphic tee
button up shirt|dress shirt|collared shirt|blouse|polo shirt
hoodie|hooded sweatshirt|hood up
sweater|jumper|pullover|cardigan|knitwear
tank top|sleeveless shirt|vest top
crop top|midriff top
off shoulder top|bare shoulder|strapless
turtleneck|polo neck|high collar
shirtless|bare chest|topless man
leather jacket|biker jacket
denim jacket|jean jacket
puffer jacket|down jacket|parka|winter coat
long coat|trench coat|overcoat
raincoat|rain jacket|poncho
cape|mantle|superhero cape
hooded cloak|cloak|hooded figure|robe with hood
fur coat|fur trim|faux fur
jean|denim|ripped jean
short
skirt|miniskirt|pleated skirt|long skirt
legging|yoga pant|gym tight
sweatpant|jogger|track pant
baggy pant|cargo pant|wide leg trouser|parachute pant
dress|sundress|frock
evening gown|ball gown|prom dress|red carpet dress
wedding dress|bridal gown|bride
business suit|formal wear|blazer|suit|business attire
tracksuit|athletic wear|sportswear|gym clothe|athleisure
overall|dungaree
swimwear|swimsuit|bikini|swim trunk|bathing suit
pajama|sleepwear|nightgown|onesie|pyjama
bathrobe|dressing gown
streetwear|urban fashion|hypebeast
kimono|yukata|hakama|obi
sari|saree|lehenga
kilt|tartan kilt
folk costume|traditional dress|dirndl|hanbok|hanfu
outfit flat lay|outfit grid|ootd layout
striped clothing|stripe
plaid clothing|flannel|checkered shirt|tartan
polka dot clothing|dotted dress
floral clothing|flower print dress|hawaiian shirt
animal print|leopard print|zebra print
camouflage|camo
lace|lacy
sequin|glitter dress|sparkly outfit
torn clothe|rag|tattered clothing
all black outfit|monochrome outfit
sneaker|trainer|running shoe|kick
boot|combat boot|cowboy boot|knee high boot
high heel|stiletto|pump|platform shoe
sandal|flip flop|slide
dress shoe|loafer|oxford
slipper|house shoe
barefoot|no shoe
sock|knee sock|ankle sock|thigh high
baseball cap|snapback|ball cap
beanie|winter hat|wool hat
cowboy hat|stetson
sun hat|straw hat|floppy hat|beach hat
fedora|trilby
witch hat|wizard hat
crown|tiara|diadem
flower crown|floral wreath headband
helmet|hard hat|motorcycle helmet|bike helmet
headscarf|head wrap|bandana|turban
hair accessory|hairpin|barrette|headband|scrunchie
hair bow|hair ribbon
party hat|birthday hat
glass|eyeglass|spectacle
sunglass|shade
goggle|ski goggle|swim goggle|steampunk goggle
face mask|surgical mask|bandana mask
full face mask|masquerade mask|balaclava|gas mask
scarf|shawl
glove|mitten
necktie|tie
bow tie|bowtie
backpack|rucksack|school bag
handbag|purse|tote bag|designer bag
jewelry|jewellery|gem|bling
necklace|pendant|chain
choker|choker necklace
earring|hoop earring
bracelet|bangle
ring|engagement ring|wedding ring
wristwatch|luxury watch|smartwatch
wearing headphone|headset|earphone|earbud
manicured nail|manicure|nail polish|acrylic
bold makeup|heavy makeup|glam makeup|smokey eye
red lipstick|red lip
eyeliner|cat eye makeup
glitter on face|sparkle makeup|face gem
special effect makeup|sfx makeup|zombie makeup
school uniform|sailor uniform|seifuku
military uniform|army uniform|soldier|officer
police uniform|cop|policeman
firefighter gear|fireman
medical scrub|doctor|nurse|lab coat|surgeon
chef outfit|chef hat|cook
apron|barista
maid outfit|maid|butler
sport jersey|football kit|team uniform
cheerleader outfit|cheer uniform
work safety gear|high vis vest|construction worker|safety helmet
astronaut suit|spacesuit
diving suit|wetsuit|scuba diver
graduation gown|mortarboard|graduate
costume|halloween costume|dress up|fancy dress
cosplay|cosplayer
animal costume|fursuit|kigurumi|mascot
superhero costume|superhero suit|spandex suit
ninja outfit|shinobi
pirate outfit|buccaneer
royal attire|prince|princess dress|monarch
period costume|victorian dress|regency dress|corset|medieval clothe
gothic fashion|goth outfit|emo clothe
punk fashion|studded jacket|punk rocker
frilly doll dress|frill|doll dress|ruffled dress
techwear|tactical gear|futuristic clothe
clown outfit|jester
bodysuit|pilot suit|catsuit|plugsuit
robe|wizard robe|monk robe
knight armor|plate armor|knight|chainmail
samurai armor|samurai
sci fi armor|power armor|exosuit|space marine
bulletproof vest|body armor|swat gear
clothe on mannequin|dress form|shop dummy|window display
clothe on rack|clothing rack|hanger|closet|wardrobe
folded clothe|stacked shirt
garment on plain background|clothing product photo|ghost mannequin|clothe for sale
shoe on display|shoe collection|shoe store|shoe rack
jewelry display|jewelry store|jewelry box
fabric close up|textile|cloth|linen|velvet|silk
knitted or crochet piece|crochet|granny square|amigurumi
waistcoat|vest|three piece suit
jumpsuit|romper|boiler suit|playsuit
ballet tutu|tutu|ballerina|leotard
tuxedo|dinner jacket|black tie|groom
tight|stocking|pantyhose|fishnet
veil|bridal veil
suspender|brace for trouser
lanyard badge|name tag|id badge|conference pass
medal or sash|gold medal|pageant sash|winner medal
standing|stand|upright
sitting|seated|sat down
sitting cross legged|lotus position|criss cross
kneeling|on one knee|on both knee
squatting|crouching|crouch|slav squat|crouched|crouching pose
lying down|laying down|lying on side
lying on stomach|prone|face down
crawling|hand and knee|crawling baby|crawl
curled up|fetal position
floating|levitating|hovering|weightless
falling through the air|plummeting|tumbling
upside down|inverted|hanging upside down
slouching|slumped
leaning forward|leaning in
bending down|stooping
fighting stance|battle pose|martial art stance|guard up
hero pose|power pose|superhero landing
fashion pose|modeling|editorial pose
yoga pose|tree pose|downward dog|stretching pose
ballet pose|arabesque|en pointe|pirouette
t pose|a pose
standing on one leg|balancing
leg crossed|crossed leg
doing the split|split|split leap
slumped in defeat|defeated|hopeless|orz
tied up with rope|captured|hostage|prisoner in chain
front view|facing viewer|front facing
side profile|profile view|side view
three quarter view|3 4 view
back view|from behind|back turned|rear view
looking over shoulder|glancing back
looking at camera|eye contact|looking at viewer
looking away|averted gaze|looking to the side|candid look|looking into distance|thousand yard stare|gazing at the horizon
looking up|gazing upward
looking down|downcast eye|head down
looking at each other|gazing at each other|face to face
looking out window|window gazing
looking in mirror|mirror reflection
head tilt|tilted head
face hidden|covering face|hand over eye|facepalm|faceless|no face|face out of frame|head cropped
head resting on hand|chin rest|thinking pose
head on table|face on desk
peace sign|v sign|victory sign
thumb up|like gesture
middle finger|flipping off|rude gesture
pointing|pointing at viewer|finger point|finger gun
ok sign|okay gesture
heart hand|finger heart|love sign
rock on hand|devil horn|metal sign
waving|greeting|goodbye
raised fist|fist up
finger on lip|shush|hush|shh
arm crossed|folded arm|crossed arm
arm raised|hand up|arm up|cheering pose
arm outstretched|open arm|arm wide
hand on hip|akimbo
hand behind head|arm behind head
hand together|praying hand|clasped hand|namaste
hand on face|hand on cheek|hand over mouth
hand in hair|touching hair|tucking hair
reaching out|outstretched hand|reaching
open palm|offering hand
shrugging|shrug|dunno
saluting|salute
close up of hand|hand only|hand reference
side by side|next to each other|shoulder to shoulder
facing each other|face off|confrontation|versus
holding hand|hand in hand
hugging|hug|embrace|cuddle
hug from behind|back hug
kissing|kiss|forehead kiss|cheek kiss
arm around shoulder|arm in arm|buddy
piggyback ride|shoulder ride
princess carry|bridal carry|carried in arm
head on shoulder|leaning on each other
lap pillow|head on lap|resting on lap
standing over someone|towering over|looming
standing in a row|lineup|standing in line|queue
in a circle|huddle|gathered around
human pyramid|stacked people|pile of people
walking|strolling|stroll
running|jogging|sprinting|run
jumping|leaping|jump|hop|mid air|airborne|mid jump
climbing|climb|scrambling
flying|soaring|in flight
swimming|swim|underwater swimming
diving into water|dive|plunge|cliff jump
falling over|tripping|slipping|fail
sliding|going down a slide|skidding
climbing stair|going upstair
carrying something|hauling|lifting box|carrying bag
riding a horse|horseback riding|horse rider|jockey
riding a bicycle|cycling|cyclist|biking
riding a motorcycle|motorcyclist|biker
driving|behind the wheel|driver
riding a creature|dragon rider|mounted
eating|dining|biting|chewing
drinking|sipping|drink
feeding a person or animal|feeding pet|bottle feeding
sleeping|asleep|napping|nap
bathing|bath|bubble bath
showering|shower
brushing teeth|toothbrush
brushing hair|combing hair|blow drying hair|hair styling
applying makeup|doing makeup|makeup tutorial
getting dressed|trying on clothe|changing outfit|tying shoe
cooking|chef cooking|stirring a pot|frying
baking|kneading dough|decorating a cake
chopping food|slicing|dicing|knife skill
pouring|pour|pouring coffee
cleaning|sweeping|mopping|vacuuming|housework|chore
washing dish|doing dish
doing laundry|folding clothe|ironing|washing clothe
reading|reader|bookworm
writing|journaling|taking note
studying|homework|learning
using a phone|texting|calling|phone call|looking at phone screen|scrolling phone
using a computer|typing|coding|working on laptop
watching a screen|watching tv|movie night
shopping|grocery shopping|shopping spree|shopper
smoking|cigarette|vaping|cigar
playing with a pet|petting a cat|petting a dog|stroking a pet
opening a present|unboxing|unwrapping gift
taking a photo|photographer|photographing
packing|moving house|suitcase packing
working at a desk|office work|office worker
giving a presentation|public speaking|speech|lecture|keynote
meeting|conference|teamwork|discussion
teaching|teacher|classroom lesson
shaking hand|handshake|deal
building or assembling|assembling|construction work|woodworking
repairing|fixing|mechanic|maintenance
welding|welder|spark flying
painting a picture|artist at work|painter
person drawing|sketching|coloring
sewing|stitching|sewing machine|tailoring
knitting|crocheting
sculpting|throwing pottery|molding clay
gardening|planting|watering plant
farming|farmer|harvesting|plowing
fishing|angler|angling
hunting|hunter
doing science|experiment|scientist|lab work
medical care|surgery|checkup|vaccination|patient
filming|camera operator|vlogging|film crew
selling at a stall|vendor|street seller|merchant
working out|exercise|fitness|gym workout|gym selfie
weightlifting|deadlift|bench press|powerlifting
push ups|pushup|plank|floor exercise
playing soccer|football match|soccer player|kicking a ball
playing basketball|slam dunk|basketball game
playing baseball|baseball|batter|pitcher
playing american football|gridiron|quarterback|touchdown
playing tenni|tenni match|tenni serve
playing volleyball|beach volleyball
playing golf|golf|golfer
playing ice hockey|hockey
playing rugby|rugby|scrum
playing cricket|cricket|batsman
gymnastic|gymnast|acrobatic|backflip|cartwheel
skateboarding|skateboarder|skater|kickflip
roller skating|rollerblading|inline skating
ice skating|figure skating
skiing|skier
snowboarding|snowboarder
surfing|surfer|bodyboarding
kayaking|canoeing|rowing|rafting|paddleboarding
hiking|hiker|trekking|trail walk
rock climbing|bouldering|mountaineering
skydiving|parachuting|freefall
track and field|hurdle|high jump|long jump|javelin
racing|competition|finish line|race
meditating|mindfulness|meditation
punching|punch|hitting
kicking|flying kick
boxing|boxer|kickboxing
wrestling|wrestler|judo|grappling|mma
martial art|karate|kung fu|taekwondo
sword fighting|fencing|duel|swordsman|sword clash
aiming a gun|pointing gun|shooting|sniper
shooting a bow|archery|archer
casting a spell|using magic|spellcasting|energy blast
battle|war|combat|warfare
chasing|pursuit|being chased|running away
sneaking|stealth|hiding|tiptoeing
arguing|argument|quarrel|yelling at each other
dancing|dancer|ballet|breakdancing
singing|singer|karaoke|vocalist
playing guitar|guitarist|bassist
playing piano|pianist|keyboard player
playing drum|drummer
playing violin|violinist|fiddle|string player
djing|disc jockey
juggling|circus act|street performer
acting on stage|theater play|stage performance|musical
talking|chatting|conversation|gossip|interview
cheering|celebrating|applause|clapping|fan
toasting drink|cheer|clinking glass
playing video game|gamer|gaming session
playing a board game|chess match|card game|tabletop gaming
playing in water|splashing|water fight|puddle jumping
protesting|protest|demonstration|rally|march
praying|prayer|worship
proposing|marriage proposal|engagement
comforting|consoling|head pat|wiping tear
camping|camper|camping trip|campsite|campfire|campground
sunbathing|tanning
blowing bubble|bubble gum bubble
blowing out candle|making a wish
whispering|telling a secret
transforming|transformation|morphing|power up
summoning|ritual|summoning circle
voting|election|ballot box|polling station
arrest|handcuff|detained
press conference|podium|politician speaking|press briefing
rescue|emergency rescue|first responder|lifeguard
parade|marching band|carnival float|procession
court hearing|trial|judge|lawyer|gavel
award ceremony|winner podium|prize giving|certificate
ribbon cutting|grand opening
holding a baby|cradling a baby|rocking a baby
changing a baby|diaper change|nappy
kid craft|finger painting|craft activity|paper and glue
mowing a lawn|lawnmower|yard work
decorating a room|hanging picture|putting up decoration
painting a wall|renovation|paint roller
shovelling snow|snow shovel|clearing snow
washing a car|car wash|car detailing
refuelling a car|pumping gas|fuel pump
cutting a cake|slicing cake
making cocktail|bartender|mixology
groomed show pet|dog show|pet grooming
pet at the vet|veterinarian|vet clinic
pet in cage or carrier|birdcage|animal shelter|crate
bird at feeder|bird feeder|bird bath
horse race|horse racing
dog playing|playing fetch|dog with ball|dog with stick
animal showing teeth|roaring|growling|yawning cat
pet at window|cat on windowsill
cozy|cosy|hygge|snug|comfy|lofi|lo fi|chill vibe|chillhop
wholesome|heartwarming|feel good|uplifting
cute|kawaii|adorable|sweet
romantic|romance|love|valentine
peaceful|serene|tranquil|calm|relaxing|zen
dreamy|ethereal|hazy|soft aesthetic
whimsical|playful|quirky|storybook
nostalgic|childhood memory|wistful
cheerful|joyful|upbeat|happy vibe
eerie|creepy|unsettling|ominous|uncanny|haunted|ghostly|paranormal|spooky
horror|scary|terrifying|nightmare
gore|bloody scene|graphic violence
dark and moody|brooding|gloomy|somber|gritty|grimy|raw|rugged
melancholy|sad vibe|melancholic|heartbreak|depressing|lonely|loneliness|isolated|solitude
mysterious|mystery|enigmatic|secretive
dramatic|intense|theatrical
noir|film noir|detective vibe|hardboiled
liminal space|backroom|liminal
analog horror|cursed image|found footage
apocalyptic|post apocalyptic|wasteland|doomsday
dystopian|dystopia|oppressive|bleak
dark fantasy|grimdark
occult|witchy|pentagram|tarot vibe
epic|grand|majestic|heroic|larger than life
action packed|high energy|dynamic action|adrenaline
chaotic|chao|mayhem|hectic
adventurous|adventure|exploration|wanderlust
party mood|party vibe|celebration|festive
triumphant|victorious|winning|success
trippy|psychedelic|hallucination|acid trip
surreal|bizarre|strange|dreamcore|weirdcore
funny|humor|comedy|hilarious|lol|absurd humor|shitpost|random humor|cursed
fail moment|epic fail|mishap
motivational|inspirational|motivation|grindset
elegant|classy|sophisticated|graceful|glamorous|glam|diva|hollywood glamour
luxury|luxurious|opulent|lavish|fancy
minimalist|minimal|clean|simple
maximalist|maximalism|eclectic|cluttered decor
rustic|farmhouse style|countryside vibe
industrial look|loft style|factory look
bohemian|boho|hippie|free spirited
sporty|athletic vibe|active lifestyle
tropical|island vibe|paradise|vacation mood
coastal|nautical|beachy|seaside style
cottagecore|countryside aesthetic|farmcore
fairycore|fairy aesthetic|pixie|goblincore|forestcore|mosscore
dark academia|scholarly aesthetic|old library look
gothic|goth|vampire aesthetic|whimsigoth
grunge|ninety grunge|indie sleaze
punk|punk rock|rebellious
emo|scene kid|mall goth
pastel aesthetic|soft girl|pastelcore|yume kawaii
coquette|balletcore|bow aesthetic|frilly pink
old web and y2k|y2k|frutiger aero|cybercore
vaporwave|aesthetic wave|mallsoft
synthwave|retrowave|outrun|eighty neon
retro|throwback|vintage vibe|seventy style|eighty style
mid century style|retro diner|atomic age|mid century modern
art deco style|art deco|roaring twenty style
kidcore|primary color|clowncore
clean modern look|contemporary|sleek|clean girl look
fantasy|high fantasy|magical world|dnd vibe
fairy tale|enchanted|storybook fantasy|folklore
science fiction|sci fi|futuristic|scifi
cyberpunk|neon city|high tech low life
steampunk|clockwork|victorian sci fi|dieselpunk
solarpunk|eco futurism|green future
space opera|galactic war|space battle
western|wild west|cowboy|outlaw
medieval|middle age|renaissance fair
ancient world|greek mythology|roman empire|ancient egypt|antiquity
samurai era|feudal japan|edo style
pirate adventure|swashbuckler|high sea
superhero|comic hero|supervillain
spy and crime|heist|mafia|secret agent|espionage
wartime|world war|military scene|battlefield mood
school life|campus life|back to school|classmate
mecha|giant robot|mech|battle robot|mecha robot
kaiju|giant monster|monster attack|destroying something|smashing|rampage|destruction
magical girl|mahou shoujo|sparkly transformation
~
christma|xma|santa|christma tree|yuletide
halloween|jack o lantern|trick or treat|spooky season
new year s eve|nye|countdown party
lunar new year|chinese new year|spring festival
valentine s day|heart and rose
easter|easter bunny|painted egg
thanksgiving|turkey dinner|harvest feast
hanukkah|menorah|chanukah
diwali|festival of light|rangoli
ramadan and eid|eid|iftar
day of the dead|dia de los muerto|sugar skull
st patrick s day|shamrock|leprechaun
birthday|birthday party|bday|birthday cake
pride|rainbow flag|pride parade
dog|doggo|canine
puppy|pup
cat|feline|kitty
orange cat|ginger cat|orange tabby
fluffy cat|long haired cat|persian cat|maine coon
fluffy dog|samoyed|pomeranian|chow chow
pug or bulldog|pug|french bulldog|bulldog|frenchie
rabbit|bunny|hare
hamster or guinea pig|hamster|guinea pig|gerbil
parrot|pet bird|budgie|cockatiel|macaw
aquarium fish|goldfish|fish tank|tropical fish|betta
pet in clothe|dog in costume|cat in hat|dressed up pet
horse|pony|foal|stallion
cow|cattle|bull|calf
sheep|lamb|ram|flock of sheep
pig|piglet
chicken|rooster|hen|chick
duck|duckling|mallard
donkey|mule
llama|alpaca
lion|lioness|lion cub
tiger|tiger cub
leopard or cheetah|leopard|cheetah|jaguar|big cat
bear|grizzly bear|brown bear
wolf|wolve|wolf pack
fox|vulpine
deer|stag|fawn|doe|antelope
rhino or hippo|rhinocero|hippopotamus
monkey|baboon|macaque
gorilla|silverback|ape
kangaroo|wallaby
raccoon|trash panda
squirrel|chipmunk
hedgehog|hoglet
mouse or rat|rodent|mice|rat
otter|sea otter|river otter
bird|songbird|sparrow|robin
eagle or hawk|hawk|falcon|bird of prey|vulture
crow|raven
pigeon|dove
penguin
seagull|gull|sea bird
flock of bird|migrating bird
fish|koi|salmon
whale|orca|humpback
seal|sea lion|seal pup
octopus|squid|cuttlefish
crab or lobster|crab|lobster|crayfish
starfish and shell|seashell|conch
coral reef|reef|anemone
snake|serpent|python|cobra
lizard|gecko|iguana|chameleon
turtle|tortoise
crocodile|alligator
frog|toad|tree frog
dinosaur|t rex|raptor|prehistoric
butterfly|monarch butterfly
bee|bumblebee|wasp|honeybee
beetle|scarab|stag beetle
spider|tarantula|cobweb|spider web
snail|slug
caterpillar or worm|centipede|grub
grasshopper or manti|praying manti|cricket insect
baby animal|cub|hatchling
animal close up|animal portrait
animal acting human|animal at a desk|animal with a job
sleeping animal|sleeping cat|sleeping dog
animal together|animal friend|animal group
predator hunting|prey|animal attack|stalking animal
nest or egg|bird nest
paw print|paw|toe bean
dragon|wyvern|drake
unicorn|pegasus|alicorn
phoenix|firebird
griffin|gryphon|chimera|hippogriff
mermaid|siren|merman|merfolk
fairy|pixie creature|sprite
elf|wood elf|elven|elf ear|pointed ear
dwarf|gnome
orc or goblin|goblin|orc|troll|ogre
giant|titan|colossus|cyclop
furry character|anthro|anthropomorphic animal|fursona
snake person|lamia|naga|gorgon
golem|rock monster|elemental
fire creature|fire elemental|living flame
cute little monster|mascot creature|critter|monster friend
demon|devil|imp|hellspawn
angel|seraph|cherub|fallen angel
vampire|bloodsucker|vampiric
werewolf|lycan|wolfman
zombie|undead|walking corpse
ghost|spirit|phantom|specter
skeleton|skeletal warrior
grim reaper|death figure|hooded reaper
monster|beast|creature|abomination
tentacle monster|eldritch horror|cosmic horror
eyeball creature|beholder|many eye|biblical angel
slime|blob|goo monster
evil doll|haunted doll|possessed doll
alien|extraterrestrial|gray alien
human like robot|android|gynoid|humanoid robot
mechanical animal|robot dog|robot animal
pizza|pizza slice
burger|hamburger|cheeseburger
hot dog|sausage in a bun|corn dog
fry|french fry|chip
fried chicken|chicken wing|nugget
sandwich|sub|toastie|grilled cheese|panini
taco or burrito|taco|burrito|quesadilla|nacho
pasta|spaghetti|lasagna|macaroni|mac and cheese
noodle soup|ramen|pho|udon|instant noodle
stir fried noodle|chow mein|pad thai
sushi|sashimi|maki|nigiri
rice dish|fried rice|rice bowl|bibimbap|risotto|paella
curry|tikka masala|dal|curry with rice
dumpling|gyoza|dim sum|bao|momo
soup|broth|chowder|tomato soup
salad|green|caesar salad
steak|beef|sirloin|grilled meat
roast meat|roast dinner|ham|brisket|roast turkey
barbecue|bbq|grill|skewer|cookout
seafood dish|grilled fish|lobster dinner|oyster|seafood platter
egg dish|fried egg|omelette|boiled egg|scrambled egg
breakfast|brunch|full breakfast
lunch box|bento|meal prep
hot pot|fondue|shared pot
bread|baguette|toast|sourdough|bagel|bun
croissant|pastry|danish
pancake|waffle|crepe
cake|layer cake|cheesecake|cake slice
cupcake|muffin
cooky|biscuit|gingerbread|chocolate chip cooky
donut|doughnut
pie|tart|apple pie
ice cream|gelato|sundae|soft serve
chocolate|chocolate bar|brownie|truffle
candy|lollipop|gummy|cotton candy
pudding or jelly dessert|custard|flan|jello|mochi
snack chip|crisp|pretzel|snack
afternoon tea|tea party|high tea
fruit|fruit bowl
citrus fruit|orange|lemon|lime|grapefruit
berry|blueberry|raspberry|blackberry
watermelon|melon
pineapple|tropical fruit
avocado|avocado toast|guacamole
vegetable|veggy|broccoli|produce|cabbage
tomato|tomatoe
pepper|chili|bell pepper|spicy
cheese|cheese slice|cheddar|cheese wheel
raw meat|uncooked steak|butcher
nut and seed|almond|peanut|walnut
spice and herb|herb|seasoning|basil
sauce|ketchup|dip|honey|syrup
coffee|latte|espresso|cappuccino|coffee mug
tea|green tea|teacup|teapot
bubble tea|boba|milk tea
hot chocolate|cocoa
milk|milk bottle
juice or smoothie|smoothie|juice|lemonade
milkshake|frappe
soda|soft drink|cola|energy drink|fizzy drink
water|water bottle|mineral water
iced drink|iced coffee|iced tea
beer|lager|pint|beer mug
wine|red wine|white wine|wine bottle
champagne|sparkling wine|prosecco
cocktail|mixed drink|martini|mojito|margarita
liquor|whiskey|vodka|sake
magic potion|potion bottle|elixir
table full of food|feast|buffet|banquet|spread
fine dining plate|gourmet|plating|tasting menu
street food|food truck|night market food
fast food meal|takeout|junk food|takeaway
food cross section|sliced open food|cheese pull
food from above|overhead food photo
packaged food|canned food|cereal|grocery|snack packet
picnic|picnic basket
drawn food|anime food|food illustration
rotten or burnt food|food fail|mold
car|automobile|sedan|auto
sport car|supercar|hypercar|exotic car
classic car|old car|oldtimer|vintage car
muscle car|hot rod
tuned car|modded car|lowered car|custom car
race car|formula car|rally car
pickup truck|ute
off road vehicle|4x4|dune buggy
van or camper|van life|rv|motorhome|caravan
electric car charging|ev|charging station
car interior|dashboard|cockpit of car|car seat
car engine|engine bay|motor
wrecked car|car crash|car accident|dented car|rusty abandoned car|junkyard car|barn find
drifting car|burnout|drift
motorcycle|motorbike|chopper|superbike
scooter|moped|electric scooter|kick scooter
bicycle|bike|mountain bike|bmx
bus|coach|double decker|school bus
taxi|cab|taxi cab
truck|lorry|semi truck|18 wheeler
ambulance|emergency vehicle|paramedic van
construction machine|excavator|bulldozer|digger|loader
tractor|combine harvester
train|locomotive|steam train|bullet train|railway
tram or subway train|metro train|streetcar|trolley
horse drawn carriage|wagon|chariot|stagecoach|sleigh
cable car|gondola lift|ski lift
boat|rowboat|motorboat|dinghy|speedboat
sailboat|sailing|catamaran
ship|ferry|large vessel
old sailing ship|galleon|pirate ship
warship|battleship|aircraft carrier|destroyer
airplane|plane|jet|airliner|aircraft
fighter jet|warplane|bomber
helicopter|chopper aircraft
hot air balloon|balloon ride|balloon festival
drone|quadcopter
rocket|rocket launch|missile
spaceship|starship|spacecraft
flying saucer|ufo
satellite|space station|space probe|orbiter
futuristic vehicle|hover car|flying car|concept car
tank|armored vehicle
robot|bot|droid
computer setup|pc setup|battlestation|desk setup|workstation
laptop|notebook computer
keyboard|mechanical keyboard|keycap
computer part|graphic card|motherboard|pc build|hardware
circuit board|microchip|electronic|pcb
smartphone|mobile phone|cell phone
tablet device|e reader|drawing tablet
camera|dslr|film camera|len|camera gear
old technology|retro tech|vhs tape|floppy disk|cassette tape
television|tv
speaker|sound system|amplifier|hi fi
server room|data center|server rack
hologram|holographic display|futuristic ui
vr headset|virtual reality|ar glass
3d printer|3d printed item
cable|wire|charger
industrial machine|assembly line|robot arm in factory|heavy machinery
gear|cog|clockwork part|mechanism
telescope|stargazing gear|observatory
lab equipment|test tube|beaker|chemistry set
game controller|gamepad|joystick
game console|handheld console
gaming setup|gamer room|rgb setup
arcade machine|arcade|pinball|claw machine
sword|katana|longsword|greatsword
knife|dagger|kitchen knife|throwing knife
axe|battle axe|hatchet
spear|lance|trident|halberd|polearm
war hammer or mace|mace|club|flail
scythe|sickle
magic staff|wizard staff|scepter
glowing sword|laser sword|energy blade|enchanted sword
pistol|handgun|revolver|gun
rifle|assault rifle|sniper rifle|shotgun|firearm
bow weapon|crossbow|quiver
cannon|artillery|rocket launcher
bomb|grenade|dynamite|explosive
futuristic gun|blaster|plasma gun
weapon collection|armory|weapon rack|arsenal
hand tool|wrench|screwdriver|toolbox|plier
power tool|drill|circular saw|sander
garden tool|shovel|rake|watering can|wheelbarrow
scissor|shear
rope or chain|knot|rope
living room|lounge|sitting room|family room
bedroom|dorm room|guest room
kitchen|kitchen design
bathroom|toilet|washroom
dining room|dining table
home office|study room|workspace
kid room|nursery|playroom
hallway|corridor
staircase|stair|spiral staircase|step
balcony|terrace|patio|porch
backyard|garden yard|lawn|deck
attic or basement|cellar|loft room
garage|workshop
laundry room|laundromat
restaurant|diner|bistro
cafe|coffee shop|coffeehouse
bar|pub|tavern|counter bar
nightclub|disco|rave|dance floor
office|cubicle|meeting room|workplace
classroom|lecture hall|school room|chalkboard
library|bookshelve|reading room|built in bookcase|home library|bookcase wall|reading nook
hospital|clinic|operating room|doctor s office
laboratory|lab|clean room
gym interior|fitness center|weight room
museum|art gallery|exhibition|museum exhibit
theater|auditorium|opera house|stage
cinema|movie theater
shopping mall|mall|department store
supermarket|grocery store|convenience store
small shop|boutique|store|antique shop|gift shop
hotel lobby|hotel|reception desk
spa|sauna|massage room|hot tub
factory|industrial plant|production hall
prison|jail|cell
throne room|throne|palace hall|ballroom
dungeon|crypt|catacomb|underground cell
spaceship interior|spaceship cockpit|control room|bridge deck
arena|indoor stadium|boxing ring|sport hall
swimming pool|pool|poolside|garden pool|backyard pool|infinity pool
casino|slot machine|roulette|gambling
airport|airport lounge|departure gate
train station|subway station|platform|metro station
inside a vehicle|airplane cabin|train window|bus seat
gas station|petrol station
parking lot|car park|parking garage
harbor|marina|port|dock
city skyline|cityscape|downtown
skyscraper|high rise|tower block
street|road|avenue|sidewalk|crosswalk
alley|backstreet|alleyway
city at night|night city|city light
traffic|traffic jam|highway|rush hour
market|bazaar|night market|flea market
town square|plaza|piazza|public square
old town|cobblestone street|historic center
suburb|neighborhood|residential street
rooftop|roof|rooftop view
construction site|scaffolding|building site
graffiti wall|street art|aerosol art|airbrush art
run down street|derelict street|urban decay|neglected building
house|home exterior|villa|front yard
tiny house or cabin|log cabin|hut|tiny home
apartment building|flat|tenement|condo
modern architecture|contemporary architecture|brutalism|concrete building
castle|fortress|citadel
palace|chateau|royal residence
church|cathedral|chapel|steeple
mosque|minaret
temple|greek temple|carved stone temple
pagoda or shrine|torii gate|shinto shrine|buddhist temple
pyramid|ziggurat|sphinx
windmill|old mill|watermill
barn|farmhouse|stable|silo
tower|clock tower|bell tower|watchtower
bridge|suspension bridge|stone bridge
stadium|sport field|football pitch|grandstand
playground|swing|climbing frame
abandoned building|urbex|derelict|decay
ruin|archaeological site|ruined temple
greenhouse|botanical garden|conservatory
tent|yurt|tipi|pitched tent
graveyard|cemetery|tombstone|grave
door or gate|gate|doorway|archway|portal door
window view|windowsill
fireplace|hearth|chimney
styled interior|home decor|interior design|room makeover|home staging|real estate photo|house listing|property photo
brick or tiled wall|brick wall|tile|wallpaper
amusement park|theme park|fairground|funfair
public aquarium|oceanarium|aquarium tunnel
park|public garden|park bench
garden|flower bed|zen garden|allotment
farm|ranch|farmland|countryside
resort|holiday resort|beach hotel
ski resort|ski slope|ski lodge
concert venue|concert|gig|music festival
fantasy city|elven city|magic kingdom|magical town
futuristic city|sci fi city|megacity
underwater city|atlanti|sunken ruin
mountain|peak|alp|summit
hill|hillside|rolling countryside
forest|wood|woodland|pine forest
jungle|rainforest
desert|dune|sahara|arid
canyon|gorge|mesa|badland
cliff|ledge
cave|cavern|grotto|stalactite
volcano|lava|eruption|magma
meadow|grassland|prairie|wildflower|savanna
farm field|wheat field|crop|cornfield
swamp|marsh|bog|wetland
rock|boulder|stone|rock formation
crystal|quartz|mineral|geode
path|trail|dirt road|footpath
long empty road|open road|road trip
glacier or iceberg|glacier|iceberg|arctic|ice sheet
floating island|sky island
beach|seaside|shore|coast|sand
ocean|sea|seascape
wave|surf|crashing wave|tsunami
lake|pond|mountain lake
river|stream|creek|brook
waterfall|cascade
tropical island|lagoon|atoll|paradise island
underwater scene|under the sea|deep sea
hot spring|onsen|thermal pool
water reflection|mirror lake
water droplet|dew|raindrop|droplet
water splash|splash
tree|oak tree|lone tree
palm tree|coconut tree
cherry blossom|sakura|blossom
autumn leave|fall foliage|fallen leave
dead tree|bare branch|gnarled tree
giant magical tree|world tree|tree of life
flower|floral|blooming
rose
sunflower
lavender|lavender field
lily or lotus|lotus|water lily|lily pad
daisy|chamomile
bouquet|flower arrangement|vase of flower
dried flower|pressed flower|wilted flower
petal in the air|falling petal
houseplant|potted plant|indoor plant|monstera
succulent or cactus|cactus|succulent
leave|foliage|leaf|fern
vine and ivy|ivy|overgrown|creeper
moss|lichen
mushroom|toadstool|fungi
grass|tall grass
vegetable garden|raised bed|homegrown vegetable
carnivorous plant|venus flytrap|pitcher plant|monster plant
rain|rainy|downpour|rainy day
umbrella in rain|rainy walk|holding an umbrella
snow|snowfall|snowy|blizzard
ice and icicle|icicle|frost|frozen
fog|mist|misty|haze
thunderstorm|storm|lightning|thunder
clear sunny day|sunny|sunshine|blue sky
overcast sky|cloudy day|dull sky
tornado|twister|funnel cloud
rainbow
sandstorm|dust storm
flood|flooding|high water
wildfire|forest fire|burning tree
spring|springtime
summer|summertime|summer vacation
autumn|fall season
winter|wintertime
daytime|midday|noon
sunrise or sunset|dusk|evening sky|sunrise|dawn|early morning
golden hour|golden light
twilight|blue hour
night|nighttime|midnight
cloud|cloudscape|cumulus|sky
starry sky|star|night sky|stargazing
moon|full moon|crescent moon
milky way|starry galaxy band
northern light|aurora|aurora boreali
shooting star|meteor|comet|meteor shower
blood moon|red moon|lunar eclipse
sun|sun ray|sunburst
outer space|cosmo|universe|space
planet|saturn|mar|exoplanet
earth from space|globe|planet earth
galaxy|deep space photo|space telescope picture|astronomy|astrophotography
nebula|stardust|space cloud
black hole|wormhole
moon surface|lunar surface|crater
alien world|alien landscape
photo|photograph|photography|real life picture
drawing|hand drawn|illustration|drawn picture
painting|painted artwork|canva art
3d render|cgi|3d art|computer generated
digital illustration|digital art|digital painting|concept art
vector art|flat design|clip art|clipart
pixel art|8 bit|16 bit|sprite art
film or tv still|movie scene|tv screenshot|film frame|cinematic
portrait photo|headshot|portrait
selfie|front camera photo|self portrait|taking a selfie|selfie stick|group selfie
group portrait|team picture|class photo|family photo
street photography|candid street photo|urban photography
landscape photo|nature photography|scenic view
product photo|packshot|catalog photo|online store photo
fashion photo|editorial|lookbook|runway|magazine shoot
studio photo|studio backdrop|photoshoot
wedding photo|bride and groom|wedding photography
old photograph|sepia photo|vintage photo|daguerreotype|historical photo|history|archive photo|vintage street scene
instant photo|instant film|white bordered print
film photo look|analog photo|film camera look|disposable camera look
satellite photo|satellite image|map from space
security camera footage|cctv|surveillance footage|doorbell camera
night vision image|night vision|infrared photo
x ray or scan|mri|ct scan|medical imaging|ultrasound
microscope image|microscopic|bacteria
passport style photo|id photo|plain headshot
before and after|transformation photo|comparison photo
pencil sketch|graphite drawing|rough sketch|sketch
ink drawing|pen drawing|crosshatching|stippling|inktober
charcoal drawing|pastel chalk drawing
watercolor|watercolour|gouache
oil painting|acrylic painting
ink wash painting|sumi e|brush painting
woodblock print|ukiyo e|woodcut
calligraphy|hand lettering|brush lettering
line art|lineart|outline drawing|one line drawing
coloring page|colouring book page|mandala coloring
child s drawing|crayon drawing|kid drawing
collage|scrapbook|mixed media|magazine cutout
mosaic|tile art
spray paint art|graffiti art|stencil art
paper craft|paper cutting|quilling|pop up paper art
embroidery|cross stitch|needlework
sculpture|statue|bust
pottery|ceramic|handmade bowl|glazed pot
clay figure|claymation|polymer clay|stop motion
wood carving|whittling|wood art
sand or ice sculpture|sandcastle|ice carving
henna|mehndi
tattoo design|tattoo flash|tattoo stencil
anime style|anime art|anime|japanese animation
manga|manga panel|screentone|manga page
cartoon|toon|animated cartoon
chibi|super deformed|sd character
comic book style|comic art|pop comic|graphic novel
vintage cartoon|rubber hose animation|old time cartoon
storybook illustration|picture book art|kid book
semi realistic art|painterly portrait|realistic anime
photorealistic art|hyperrealism|realism
cel shaded|toon shaded|anime game graphic
low poly|polygon art|early 3d game graphic
voxel art|blocky graphic|block world
isometric art|isometric room|diorama render
toy like 3d character|vinyl toy look|claymorphic|3d cartoon
abstract art|abstract|non figurative
geometric art|geometric|polygon pattern
cubist|cubism
impressionist|impressionism|post impressionism
surrealist painting|surrealism|dream painting
pop art|halftone poster
art nouveau|jugendstil|ornate poster
classical painting|baroque|old master
medieval manuscript art|illuminated manuscript|medieval marginalia|tapestry
fractal|mathematical art
optical illusion|illusion|impossible shape|forced perspective
glitch art|glitch|datamosh|corrupted image|chromatic edge|chromatic aberration|anaglyph 3d|rgb split
ascii or text art|ascii art|typography art
seamless pattern|wallpaper pattern|tileable|textile print
character sheet|reference sheet|turnaround|model sheet|oc sheet
expression sheet|expression chart
pose reference|anatomy reference|figure drawing|art reference
color palette|color scheme|swatch
moodboard|mood board|aesthetic collage
art tutorial|how to draw|drawing guide
work in progress|wip|unfinished art
storyboard|animatic|shot plan
comic strip|webcomic|four panel comic|comic page
meme|image macro|caption meme|meme text|reaction meme
two panel comparison meme|choice meme|expectation vs reality
meme cartoon face|rage comic|crude doodle face|stick figure meme
sticker|die cut sticker|sticker sheet
emoji|emoticon|emote
phone screenshot|mobile screenshot|app screen|home screen
social media post|forum post|comment thread|profile page|microblog post
chat screenshot|text message|dm|group chat|chat bubble
website|web page|web design|landing page
desktop screenshot|software window|error message|terminal
code|programming|source code|code editor
app interface design|ui design|ux|wireframe
video game screenshot|gameplay|in game
2d game screenshot|platformer|retro game
first person game view|fps game|first person shooter
game interface|hud|game menu|inventory screen
visual novel screen|dialogue box|dating sim
livestream|streamer|streaming overlay|webcam stream
video call|online meeting|webcam call
subtitled frame|subtitle|caption
chart or graph|bar chart|line graph|pie chart|statistic
infographic|explainer|visual guide
map|world map|road map|atla|geography
fantasy map|treasure map|dungeon map|battle map
diagram|flowchart|schematic|mind map
blueprint|technical drawing|architectural drawing
table or spreadsheet|spreadsheet|data table|ranking table
document|paper|letter|contract|form|scanned page
handwritten note|handwriting|notebook page|journal page
newspaper|new article|headline|magazine page
receipt or ticket|receipt|ticket|invoice|boarding pass
presentation slide|slideshow|pitch slide
math or equation|mathematic|formula|physic equation
sheet music|musical note|score
barcode or qr code|qr code|barcode
certificate or card|business card|id card|diploma
poster|flyer|movie poster|event poster|propaganda poster
logo|emblem|brand mark|badge design
icon set|icon|pictogram
book cover|novel cover
album cover|record cover|mixtape cover
advertisement|ad|promo|sale banner
greeting card|invitation|holiday card
packaging design|product box|label design
trading card|collectible card|card game card
menu|price list
mostly red|red tone|red theme
mostly orange|orange tone
mostly yellow|yellow tone|golden tone
mostly green|green tone|green theme
mostly blue|blue tone|blue theme
mostly purple|purple tone|violet tone
mostly pink|pink tone|pink theme
mostly brown|beige|earth tone|neutral tone
mostly black|black background|black theme
mostly white|all white|white tone
gold accent|golden|gilded
black and white|monochrome|grayscale|greyscale|b w|black and white photo|bw photo|monochrome photo
sepia|brown tint|aged tone
colorful|vibrant|vivid|saturated|multicolor
pastel color|soft color|light pastel
muted color|desaturated|washed out|faded
neon color|fluorescent|glowing color
warm color|warm tone
cool color|cold tone
one color pop|selective color|color splash|spot color
limited palette|duotone|two color print|risograph
color gradient|gradient background|blurred gradient
rainbow color|spectrum|prism
iridescent|holographic|pearlescent|oil slick
dark image|low light|dim|underexposed
bright image|light and airy|high key|overexposed
hard shadow|harsh light|sharp shadow
backlit|rim light|backlight
silhouette|outline figure|shadow figure|silhouette pose
sunbeam|god ray|light ray|volumetric light
neon light|neon glow|neon lighting
candlelight|candle glow
firelight|fire glow|torchlight
spotlight|stage light|stage lighting
string light|fairy light|christma light
dramatic side light|chiaroscuro|split lighting|low key
colored light|gel lighting|red light|led light
flash photo|flash photography|paparazzi look
len flare|light leak|sun flare
glow|glowing|luminous|bioluminescent|aura|energy glow|power aura
dappled light|leaf shadow|window blind shadow
extreme close up|macro detail|eye close up
close up|face shot
head and shoulder|upper body|chest up|bust shot
half body shot|waist up|medium shot|cowboy shot
full body|full length|head to toe
wide shot|long shot|establishing shot|small figure
low angle|from below|worm s eye view|looking up at|low viewpoint
high angle|from above|looking down at|high viewpoint
bird s eye view|aerial view|drone shot|bird eye
top down view|flat lay|overhead shot|top view
tilted angle|dutch angle|canted angle
first person view|pov|point of view
fisheye|fisheye len|wide angle distortion
foreshortening|exaggerated perspective|dynamic perspective|foreshortened
blurred background|bokeh|shallow depth of field|portrait mode
bokeh light|light orb|blurry light
macro|macro photography|tiny detail
motion blur|speed blur|panning shot
out of focus|blurry|unfocused
long exposure|light trail|light painting|star trail|silky water
panorama|panoramic view|360 photo
tilt shift|miniature effect
double exposure|overlay image|blended image
symmetrical|symmetry|mirrored|symmetric
empty space around subject|negative space|copy space
plain background|simple background|solid background
white background|isolated on white|cutout|transparent background
framed by surrounding|frame within a frame|peeking through
line leading to center|leading line|vanishing point|one point perspective|tunnel view
repetition|repeating object|row|pattern of object
grid of picture|photo grid|contact sheet|multiple image
split screen|diptych|side by side image
picture with border|frame|white border|ornate frame|letterbox
object neatly arranged|knolling|organized item|everyday carry|satisfying|oddly satisfying|perfectly organized
text only|wall of text|text post|word only
quote|saying|inspirational quote|lyric|poem
large title text|headline text|big letter
watermark|stock photo mark|signature|copyright mark
speech bubble|thought bubble|dialogue|word balloon
sound effect lettering|onomatopoeia|comic lettering
sign with writing|shop sign|signboard|notice
neon sign|open sign
non latin writing|non latin text|kanji|hangul
arrow or circle added|annotated picture|marked up|red circle
censored|censor bar|pixelated face|redacted
fire|flame|burning|blaze
smoke|colored smoke|smoke cloud|vapor
explosion|blast|blowing up|mushroom cloud
sparkle|glitter|twinkle|magical dust
lightning effect|electricity|energy aura|spark
magic circle|rune circle|glyph|sigil
speed line|action line|motion line|impact frame
floating particle|ember|dust particle|firefly
laser beam|light beam|energy beam
liquid splash or drip|dripping|ink splash
ripped paper effect|torn paper|paper texture
vhs effect|scan line|tv static|crt effect
halftone dot|halftone|newsprint dot
kaleidoscope mirror effect|mirrored image
reflection|puddle reflection|reflective floor
transparent or glass look|translucent|crystal clear|glassy
low quality picture|low res|pixelated|over compressed
grainy|film grain|noise|noisy
damaged photo|scratched|torn photo|water damage
photo of a screen|moire|screen photo
glossy|shiny|polished
fluffy|furry texture|fuzzy
marble|marbled|granite|stone texture
wood grain|wooden|timber
rusty metal|rust|corroded|metal texture
fabric fold|drapery|silk fold|draped fabric
chrome|liquid metal|metallic|3d chrome
open plan room|great room|loft apartment
kitchen island|breakfast bar|kitchen counter
walk in shower|shower room|wet room
sofa|couch|sectional|loveseat
bed|bed frame|four poster bed|canopy bed
bunk bed|loft bed
chandelier|crystal chandelier|pendant light
bathtub|clawfoot tub
garden furniture|patio furniture|sun lounger
wallpaper wall|wall covering|feature wall
wooden floor|parquet|hardwood floor
pergola|gazebo|garden arch|arbor
colorful front door|painted door|entrance
decorated ceiling|dome|vaulted ceiling|ceiling fresco
racing game|driving game|go kart game
strategy game map|real time strategy|city builder|tower defense
match three puzzle game|matching game|mobile game|falling block game
card battle game|deck builder|digital card game
block building game|sandbox game|crafting game
sport game|sport simulation
character select screen|roster|character creator
top down game|tile map|rpg map|overworld
fighting game|versus fighter|beat em up
game victory or defeat screen|game over|you win|leaderboard
solar system diagram|planet chart|orbit
periodic table|chemical element
weather map|forecast|radar map
plant diagram|herbarium
animal chart|specy chart|animal identification|field guide
timeline|history timeline|roadmap|milestone
evolution chart|march of progress
family tree chart|genealogy|ancestry chart
map with shaded region|election map|country map
leader at a summit|diplomacy|international meeting
people leaving with bag|evacuation|displaced people
soldier marching|military parade|troop
empty shelve|shortage|sold out
rocket landing|booster landing|spacecraft landing
chair|armchair|stool|recliner|dining chair
table|coffee table|nightstand|side table
lamp|light bulb|floor lamp|desk lamp
lantern|oil lamp|hand held lantern
shelf|bookshelf|shelving|display cabinet
mirror|vanity mirror
clock|alarm clock|wall clock|grandfather clock
rug or carpet|carpet|doormat
curtain|drape|blind
pillow and blanket|cushion|bedding|duvet
candle|scented candle
mug|cup|tumbler
dish|tableware|plate|cutlery|silverware
pot and pan|cookware|frying pan|stove
kitchen appliance|blender|toaster|coffee machine|air fryer
fridge|refrigerator
bottle|jar|flask|glass jar
basket|wicker basket|hamper
box|package|parcel|delivery|crate box
suitcase|luggage|travel bag
key|keychain|padlock|lock
umbrella|parasol|beach umbrella
trash|garbage|rubbish|litter
wall art|gallery wall|framed art|tapestry decor
seasonal decoration|wreath|garland|ornament|bunting
makeup product|cosmetic|lipstick tube|eyeshadow palette|brush
skincare product|lotion|serum|soap|bath product|toiletry
perfume|fragrance|cologne
medicine|pill|tablet|syringe|first aid kit
wallet|card holder
money|cash|banknote|paper money
coin|gold coin|coin collection
bank card|credit card|payment card
flag|national flag|banner|pennant
teddy bear|plush toy|stuffed animal|plushie
doll|fashion doll|porcelain doll
action figure|figurine|anime figure|model figure|garage kit
building block|toy brick|brick build
model kit|scale model|model train|diorama
tabletop miniature|wargaming mini|painted mini
toy car|die cast car|toy train|remote control car
board game|tabletop game|board game box|game piece
chess|chess piece|checker
dice|d20|polyhedral dice|dice set
playing card|poker|card deck|poker chip
puzzle|jigsaw|puzzle piece
balloon|balloon arch
collection on display|collectible|memorabilia|haul|collector shelf
fidget or squishy toy|squishy|slime toy|fidget spinner
book|novel|textbook
open book|book page|magic book|spellbook
pen and stationery|stationery|pencil|fountain pen|notebook|sticky note
planner or journal|bullet journal|diary|planner spread
scroll|parchment|ancient letter|wax seal
guitar|electric guitar|bass guitar|acoustic guitar|ukulele
piano|synthesizer|grand piano|music keyboard
drum kit|drum|cymbal|percussion
string instrument|violin|cello|harp
wind instrument|trumpet|saxophone|flute|clarinet
microphone|podcast|recording mic
vinyl record|record player|turntable
ball|soccer ball|basketball ball|tenni ball
skateboard|longboard|skate deck
surfboard|paddle board
ski or snowboard|ski gear|sled
gym equipment|dumbbell|barbell|kettlebell|treadmill|yoga mat
racket or bat|racquet|baseball bat|hockey stick
trophy|prize|award cup
fishing gear|fishing rod|bait|lure
outdoor gear|hiking gear|sleeping bag|compass|survival kit
art supply|paintbrush|easel|marker|colored pencil|sketchbook
yarn|wool|knitting needle|skein
sewing supply|thread|needle|button|fabric scrap
wood project|carpentry|diy furniture|workbench
handmade jewelry|bead|beadwork|friendship bracelet
resin or glass craft|epoxy|blown glass|glassware
handmade candle or soap|soap making|candle making
diy step|tutorial|how to|instruction|life hack
home renovation|remodeling|diy home|home improvement
treasure chest|treasure|loot|hoard
crystal ball|orb|fortune teller ball
cauldron|witch brew|alchemy
magic amulet|talisman|relic|artifact|magic ring
portal|gateway|rift|dimensional door
game item art|item icon|loot icon|game asset
heart symbol|heart|love heart|broken heart
star symbol|star icon|five pointed star
coat of arm|crest|heraldry
religious symbol|cross|crucifix|altar|rosary
protest sign|picket sign|placard
decorative mask|theater mask|carved mask|carnival mask
bone|ribcage|animal bone
feather|quill
bubble|soap bubble
gift box|present|gift
wedding|marriage|wedding reception|wedding venue
baby shower|gender reveal
graduation|commencement|graduation party
firework|firework display|firecracker
carnival or street festival|mardi gra|carnival|cultural festival
lantern festival|sky lantern|floating lantern|paper lantern
convention|expo|trade show|fan convention
fashion show|catwalk|runway show
funeral|coffin|mourning|memorial service
sport match|game day|tournament|championship
circus|trapeze|acrobat show|circus tent
magic show|illusionist|card trick
sale or discount|clearance|black friday|coupon|discount
natural disaster|earthquake|landslide|storm damage
building on fire|house fire|burning building
accident|collision|plane crash|train wreck
riot|unrest|tear gas|clash with police
political rally|campaign event|politician
crime scene|police tape|evidence|investigation
aid and volunteering|charity|volunteer|donation
pollution|smog|plastic waste|oil spill
human anatomy|organ|brain|heart anatomy|medical illustration|anatomy diagram|organ chart
dna or molecule|dna|molecule|atom|chemistry
virus or bacteria|germ|pathogen
fossil or archaeology|archaeology|ancient artifact|excavation
science demonstration|chemical reaction|physic demo
ai concept image|ai concept|neural network|digital brain
hacker or cyber security|hacker|hacking|cybersecurity|green code
finance and trading|stock market|crypto|trading|investment
kid learning material|alphabet|worksheet|flash card|educational poster
zodiac or astrology|horoscope|constellation|star chart
tarot|fortune telling|divination|tarot card|fortune telling card
vintage advertisement|retro ad|vintage poster
warrior|fighter|barbarian|gladiator|viking
wizard|mage|sorcerer|warlock
witch|enchantress
hooded ranger|rogue|assassin|thief
cyborg|augmented human|bionic person
villain|dark lord|antagonist|evil queen
expressionist|expressionism
abstract expressionist|action painting|gestural abstraction
color field painting|color field
pointillist|pointillism
fauvist|fauvism
futurist painting|futurism
bauhaus or constructivist|constructivism|bauhaus
primary color grid painting|de stijl|neoplasticism
minimal art|minimalism in art
naive or folk art|naive art|folk painting|outsider art
renaissance painting|renaissance
rococo painting|rococo
romantic landscape painting|romanticism
gold icon painting|byzantine icon|icon painting
ancient egyptian art|hieroglyph
ancient greek pottery art|greek vase
cave painting|rock art|petroglyph
dot pattern painting|dot painting
psychedelic art|psychedelic poster
installation art|art installation|immersive installation
light installation|light art
projection art|video art|projection mapping
mural|wall painting
stencil street art|stencil graffiti
pasted street poster|wheatpaste|paste up
land art|earth art|environmental art
performance art|live art
found object art|readymade
assemblage|junk art|scrap sculpture
mobile or kinetic sculpture|kinetic art|hanging mobile
textile art|fiber art|weaving
text based art|word art|conceptual text art
generative art|algorithmic art|creative coding
one color canva|monochrome painting
art in a gallery|art exhibition|gallery view
impasto|thick paint|palette knife painting
paint splatter|drip painting|splatter art
paint pouring|fluid art|acrylic pour|marbling
gouache painting|poster paint
chalk or oil pastel drawing|pastel drawing|oil pastel|sidewalk chalk
marker or crayon drawing|marker art
screen print|silkscreen
linocut|lino print|block print
etching or engraving|engraving
fresco|ceiling painting|wall fresco
gold leaf art|gilding
photo collage montage|photomontage
cyanotype|sun print|blueprint photo
marble statue|stone statue|classical statue
bronze statue|metal statue
bust sculpture|portrait bust
relief carving|bas relief|stone relief
abstract sculpture|modern sculpture
wire sculpture|wire art
still life|still life painting
painted portrait|portrait painting
painted landscape|landscape painting
abstract figure|figurative abstraction
multi panel artwork|triptych
botanical illustration|plant drawing|flower study
elevator|lift
pharmacy|drugstore
flower shop|florist
pantry or storage room|pantry|storage room
movie room at home|home theater
public restroom|urinal
aqueduct or viaduct|viaduct|aqueduct
gazebo or pavilion|pavilion
obelisk or totem pole|totem pole
shopfront|storefront
makeshift housing|shanty town
highway or overpass|overpass|interchange
landfill|dump
demolition or rubble|rubble
hedge maze or topiary|topiary|hedge maze
zoo enclosure|zoo
quarry or mine|mine|quarry
shaped small tree|bonsai
seaweed or algae|seaweed|kelp
pine tree|fir tree|conifer
tree stump or log|log|stump
lawn or hedge|hedge
acorn or pinecone|pinecone
cracked dry ground|drought
buffalo or bison|bison|yak
armadillo or anteater|anteater
coyote or jackal|jackal
lynx or bobcat|bobcat
ferret or weasel|weasel
warthog or wild boar|wild boar
animal herd|herd
pheasant or quail|quail
beehive|honeycomb
pufferfish|blowfish
clam or mussel|mussel|scallop
rottweiler or doberman|doberman
oatmeal or cereal|porridge|granola
kebab skewer|satay
honey or syrup|maple syrup
tiramisu or layered dessert|tiramisu|mousse
broccoli or cauliflower|cauliflower
cucumber or zucchini|zucchini|courgette
eggplant|aubergine
leafy green|lettuce|spinach|kale
bean or lentil|lentil|chickpea
pumpkin or squash|squash
dragon fruit|pitaya
flour or dough|dough
oven or stove|microwave
sink or faucet|faucet|tap
washing machine|dryer
dresser or cabinet|cupboard|drawer
bean bag or floor cushion|bean bag
vacuum or broom|broom|mop|vacuum cleaner
teapot or kettle|kettle
tablecloth and place setting|table setting
fan or air conditioner|air conditioner
hairbrush or comb|comb
toothbrush and toothpaste|toothpaste
soap or detergent|shampoo|detergent
cigarette or pipe|vape
id card or passport|passport
gemstone|diamond|ruby|jade
mailbox|postbox
phone booth|payphone
traffic cone or barrier|barricade
megaphone|loudspeaker
whiteboard or blackboard|blackboard
cork board|bulletin board
screw and nail|nut and bolt
dartboard|dart
swing or seesaw|seesaw
gym pull ups|pull ups
jumping rope|skipping rope
scuba diving|snorkeling
water skiing or kitesurfing|kitesurfing|windsurfing
sledding|tobogganing
archery target practice|archery target
tightrope walking|slackline
trapeze or aerial silk|aerial silk
referee signalling|referee
serving food|waiter|waitress
setting off with luggage|traveler
kid egg hunt|egg hunt
couple dancing|ballroom dancing|tango|salsa
playing card together|poker game
whistling or blowing a kiss|blowing a kiss
all terrain vehicle|atv|quad bike
tricycle or unicycle|tricycle
railway carriage interior|train interior|bus interior
canoe or kayak|canoe
glider or biplane|biplane
paraglider or parachute|parachute
brooch or badge|enamel pin
red nail|red nail polish
pink nail|pink nail polish
orange nail|orange nail polish
yellow nail|yellow nail polish
green nail|green nail polish
blue nail|blue nail polish|navy nail
purple nail|purple nail polish|lilac nail
black nail|black nail polish
white nail|white nail polish
nude or beige nail|beige nail|neutral nail|brown nail
gray nail|grey nail
metallic nail|gold nail|silver nail|chrome nail
multicolored nail|rainbow nail|mismatched nail
bare nail|natural nail|unpainted nail|clear nail
french tip nail|french manicure|french tip
nail art|decorated nail|nail design|patterned nail
glitter nail|sparkly nail
ombre nail|gradient nail
long nail|acrylic nail|extension
short nail|trimmed nail
pointed nail|stiletto nail|almond nail|claw nail
square or coffin nail|coffin nail|square nail|ballerina nail
painted toenail|toenail polish|pedicure|toe nail
arched foot|foot arch|high arch|curved foot|arched feet
pointed foot|pointed toe|pointed feet|toe point
flexed foot|flexed feet|heel out
on tiptoe|tiptoe|tippy toe|raised heel
sole of foot|sole|bottom of foot
close up of feet|feet reference|foot reference|feet
curled toe|scrunched toe
spread toe|splayed toe
crossed ankle|ankle crossed
bent knee|knee bent|bent leg
raised knee|knee up|lifted knee
knee together|knock kneed|knee touching|pigeon toed
knee to chest|hugging knee
wide stance|leg apart|feet apart|power stance
leg extended|straight leg|outstretched leg|leg extension
high kick pose|leg raised|raised leg
lunge pose|lunge|lunging
striding|mid stride|walking pose
torso tilt|leaning torso|side lean|tilted body|tilted torso
torso twist|twisted torso|twisting|twisted pose|rotated torso|spinal twist
side bend|bending sideway|lateral bend
arched back pose|arched back|back arch|arching back|curved spine
backbend|back bend|bridge pose|leaning back
hunched back|hunched|hunched over|rounded back|hunching
weight on one hip|hip tilt|tilted hip|hip pop|jutting hip|contrapposto
chest forward|chest out|puffed chest|proud posture
curled torso|crunched torso|folded torso
s curve pose|s curve|s shape|line of action|curved pose
upright posture|straight back|good posture
reclining figure|propped on elbow|reclining|lounging
relaxed hand|resting hand|loose hand|hand at rest
clenched fist|fist|closed hand|balled fist
gripping hand|grip|gripping|grasping|holding tightly
spread finger|splayed finger|finger apart
pinching finger|pinch|pinching|delicate grip
curled finger|claw hand|clawed hand pose|bent finger
bent wrist|wrist bend|flexed wrist|limp wrist
interlocked finger|finger interlaced|laced finger
hand holding object|holding pose|hand holding something
bent elbow|bent arm|elbow bent
arm overhead|raised arm|overhead reach
arm behind back|hand behind back
arm across body|arm across chest|self hug|hugging self
arm at side|arm down|neutral stance
chin up|raised chin|chin raised|lifted chin
chin down|lowered chin|chin tucked|head bowed|bowed head
head thrown back|head back|head tilted back
head turned|turned head|head turn|neck twist
long neck line|extended neck|neck stretch|neck reference
raised shoulder|shoulder up|shoulder raised|uneven shoulder
shoulder back|open shoulder
shoulder blade|scapula|back muscle|upper back
collarbone|clavicle
dynamic pose|action pose|dynamic|gesture pose|dramatic pose
relaxed pose|casual pose|resting pose|natural pose
stiff pose|rigid pose|static pose
symmetrical pose|balanced pose
off balance pose|unbalanced|losing balance|tipping over
mid air pose|jump pose
turnaround view|character turnaround|model sheet view
gesture drawing|gesture sketch|quick figure sketch
wooden drawing mannequin|artist mannequin|pose doll|drawing doll
figure interacting|couple pose|duo pose|two person pose
toenail|visible toenail
bowl cut|mushroom haircut|pudding bowl haircut
voluminous hair|big hair|teased hair|fluffy hair
colorful wig|cosplay wig|fake hair
bandage|bandaged|plaster cast|sling
sweat|sweaty|sweating
long eyelash|lash|false lash
bucket hat|fisherman hat
handstand|headstand|standing on hand
mirror selfie|outfit selfie|bathroom selfie|fit check|mirror shot|mirror photo|reflection photo
walking a dog|dog walker|dog walk
shaving|shaving foam|trimming beard
riding public transport|commuting|subway ride|bus passenger
paragliding|hang gliding|parasailing
badminton or table tenni|ping pong|shuttlecock|paddle
throwing a ball|throwing|pitching|catching a ball
bowling|bowling alley|ten pin|bowling lane
playing pool|billiard|snooker
playing a wind instrument|trumpeter|saxophonist|flutist|brass band
rodeo|bull riding|bronco
tabby cat|striped cat
siamese cat|pointed cat
hairless cat|sphynx
husky|malamute|sled dog
golden retriever|labrador|retriever
dachshund|sausage dog|wiener dog
poodle|doodle dog|labradoodle
german shepherd|alsatian|police dog
chihuahua|small dog
dalmatian|spotted dog
goose|geese|gander
turkey bird|wild turkey
black panther|panther|black jaguar
moose or reindeer|moose|elk|caribou|reindeer
chimpanzee or orangutan|chimpanzee|orangutan|chimp
skunk or badger|skunk|badger
heron or stork|heron|stork|crane bird|egret
ostrich|emu
pelican or puffin|pelican|puffin
stingray|manta ray
axolotl or salamander|axolotl|newt|salamander
ladybug|ladybird
fly or mosquito|housefly|mosquito
stew|casserole|goulash|chili bowl
rice ball|onigiri
rib|spare rib
wrap or kebab|kebab|shawarma|gyro|falafel wrap
cheese and meat board|charcuterie|cheese platter|grazing board
wedding cake|tiered cake
macaron|french macaroon
popsicle|ice lolly|ice pop
cinnamon roll|cinnamon bun|sticky bun
mango|mangoe|papaya
peach or pear|peach|pear|apricot|plum
coconut|coconut drink
potato|potatoe|sweet potato
onion or garlic|onion|garlic
egg|egg carton|brown egg
edible mushroom|button mushroom|shiitake
ingredient laid out|meal kit|recipe ingredient|recipe step|recipe|how to cook
matcha|matcha latte
latte art|cappuccino art|foam art
suv|crossover|family car
convertible|cabriolet|open top car|roadster
car wheel|rim|alloy wheel|tyre
car show|car meet|car dealership|showroom
rickshaw|tuk tuk|auto rickshaw|pedicab
police car|patrol car|squad car
fire truck|fire engine
crane|tower crane
yacht|superyacht
cruise ship|ocean liner
cargo ship|container ship|freighter
jet ski|personal watercraft
airship|blimp|zeppelin
binocular|field glass|spyglass
solar panel|solar farm|photovoltaic
power line|electricity pylon|telephone pole
wand|magic wand
hammer|mallet
chainsaw|cutting log|lumberjack
walk in closet|dressing room|wardrobe room
bakery|bakery shop|patisserie
bookstore|bookshop
hotel room|motel room
warehouse|storage hall|stockroom
arcade hall|game center|amusement arcade
courtroom|courthouse|court interior
government chamber|parliament|congress hall|senate
new studio|tv studio|newsroom|broadcast
recording studio|sound booth|podcast studio
hair salon|barber shop|beauty salon
pier|jetty|boardwalk
fountain|water feature
mansion|manor|estate
cottage|thatched cottage
treehouse|tree house
stained glass|church window|stained glass art|leaded glass
wind turbine|wind farm|wind power
skatepark|half pipe|skate ramp
water park|water slide
famous landmark|monument|tourist attraction|sightseeing
roller coaster|thrill ride
ferri wheel|observation wheel
carousel|merry go round
valley|fjord|mountain valley
vineyard|winery
rice terrace|rice paddy|rice field
dandelion|dandelion seed|blowball
hydrangea or peony|hydrangea|peony
four leaf clover|clover|lucky clover
hurricane|cyclone|typhoon
solar eclipse|eclipse
thermal image|heat map photo|thermal camera
doodle|scribble|notebook doodle
origami|paper crane|folded paper
mandala|mandala art
quilt|patchwork|quilting
snowman|building a snowman
transit map|metro map|route map
floor plan|room layout|house plan
calendar or schedule|timetable|planner page|calendar
billboard|outdoor advert|hoarding
postcard or stamp|postcard|postage stamp
traffic sign or light|stop sign|road sign|traffic light|street sign
confetti|ticker tape
torch|flaming torch
hourglass|sand timer
puppet|marionette|hand puppet
dollhouse|miniature room|tiny house model
puzzle cube|magic cube
snow globe|glass globe
sparkler|hand held firework
children playing|kid playing|playtime
getting a massage|back massage|spa treatment
dentist visit|dentist|dental checkup
getting a tattoo|tattooing|tattoo studio
wheelchair|mobility aid|walking frame|crutch
baby gear|stroller|pram|crib`,
    boards: `solo_focus 147,2girls 148,2boys 148,3girls 149,3boys 149,6+girls 151,no_humans 146,thighhighs 298,black_thighhighs 298,white_thighhighs 298,black_pantyhose 298,white_pantyhose 298,thighband_pantyhose 298,mary_janes 211,thigh_boots 208,knee_boots 208,high_heel_boots 209,black_shirt 159,white_shirt 160,black_dress 182,white_dress 182,red_dress 182,blue_dress 182,pink_dress 182,purple_dress 182,green_dress 182,sleeveless_dress 182,short_dress 182,long_dress 182,strapless_dress 182,black_skirt 178,blue_skirt 178,red_skirt 178,white_skirt 178,plaid_skirt 178,frilled_skirt 178,pencil_skirt 178,short_shorts 177,denim_shorts 177,black_shorts 177,bike_shorts 177,one-piece_swimsuit 188,competition_swimsuit 188,black_bikini 188,white_bikini 188,blue_bikini 188,red_bikini 188,string_bikini 188,black_gloves 234,white_gloves 234,elbow_gloves 234,fingerless_gloves 234,black_choker 241,hair_ornament 225,hairclip 225,hairband 225,hair_flower 225,hair_scrunchie 225,ear_piercing 242,single_earring 242,red_necktie 235,black_necktie 235,red_bowtie 236,round_eyewear 228,black-framed_eyewear 228,semi-rimless_eyewear 228,goggles_on_head 230,mouth_mask 231,hooded_jacket 161,red_scarf 233,off_shoulder 165,sweater_vest 162,ribbed_sweater 162,turtleneck_sweater 166,maid_headdress 260,enmaided 260,maid_apron 260,china_dress 195,chinese_clothes 195,japanese_clothes 192,miko 281,hakama_skirt 192,pauldrons 282,shoulder_armor 282,gauntlets 282,breastplate 282,armor 282,side_ponytail 33,low_ponytail 33,short_ponytail 33,braided_ponytail 31,single_braid 31,side_braid 31,single_hair_bun 35,half_updo 37,swept_bangs 40,crossed_bangs 39,parted_bangs 39,asymmetrical_bangs 39,hime_cut 23,drill_hair 52,twin_drills 52,streaked_hair 16,colored_inner_hair 14,light_blue_hair 8,floating_hair 49,hair_between_eyes 39,beard 55,aqua_eyes 76,orange_eyes 79,one_eye_closed 103,;d 103,:d 86,:p 104,>_< 108,^_^ 86,v-shaped_eyebrows 92,angry 92,happy 86,serious 99,surprised 94,blush 98,light_blush 98,full-face_blush 98,crying_with_eyes_open 90,tearing_up 90,pale_skin 61,tan 63,tanned 63,muscular_male 126,muscular_female 126,toned 126,scar_on_face 121,scar_across_eye 121,bandaged_arm 1757,bandaid 1757,mole_under_eye 119,mole_under_mouth 119,white_skin 71,animal_ear_fluff 135,fake_animal_ears 135,dog_ears 135,horse_ears 135,cat_tail 139,fox_tail 139,demon_tail 139,dragon_tail 139,pointy_ears 714,white_wings 140,bat_wings 141,dragon_horns 138,demon_girl 723,dragon_girl 138,robot_joints 737,furry_male 718,furry_female 718,oni 723,lying 308,on_back 308,on_side 308,on_stomach 309,all_fours 310,seiza 306,indian_style 305,bent_over 317,knees_together_feet_apart 1701,knees_up 1702,hugging_own_legs 1702,leg_up 1705,legs_up 1705,foot_focus 1695,toes 1695,plantar_flexion 1691,toe_scrunch 1696,midair 1748,arm_up 1730,outstretched_arm 363,outstretched_arms 357,own_hands_together 360,own_hands_clasped 1727,clenched_hand 1721,clenched_hands 1721,v 345,double_v 345,index_finger_raised 348,finger_to_mouth 354,hand_on_own_hip 358,hands_on_own_hips 358,hand_on_own_face 361,hand_on_own_cheek 361,hand_in_own_hair 362,head_down 1735,looking_back 333,looking_at_another 338,from_side 330,profile 330,portrait 1270,hugging_object 371,long_fingernails 1685,sharp_fingernails 1687,holding_sword 885,sheath 885,sheathed 885,holding_gun 893,dual_wielding 481,staff 891,holding_staff 891,holding_phone 866,phone 866,holding_book 1428,stuffed_toy 1413,holding_umbrella 1400,holding_cup 1390,red_flower 1039,white_flower 1039,blue_flower 1039,pink_flower 1039,purple_flower 1039,yellow_flower 1039,red_rose 1040,cloudy_sky 1079,city 951,snowing 1059,water_drop 1031,underwater 1028,wading 503,partially_submerged 503,comic 1181,4koma 1181,2koma 1181,spoken_ellipsis 1307,blurry_background 1283,depth_of_field 1283,bokeh 1284,light_particles 1321,backlighting 1255,doujin_cover 1221,emphasis_lines 1320,multiple_views 1749,meme_attire 1182,happy_birthday 635,new_year 625,text_focus 1303,dark-skinned_female 64,dark-skinned_male 64,kneehighs 214,midriff 164,day 1074`, photo: `noiretblanc 1239,bokeh 1284,dof 1283,pano 1289,headshot 1271,landscape 1107,skyline 951,nightscape 955,astrophotography 1080,architecture 968,abandoned 982,wildlife 701,birdwatching 673,bif 673,flora 1039,bloom 1039,blossom 1039,foodporn 807,foodphotography 807,flatlay 1302,isolated 1295,studio shot 1110,high angle view 1276,low angle view 1275,drone view 1277,directly above 1278,three quarter length 1272,group of people 150,large group of people 151,only women 117,only men 116,adult woman 117,adult man 116,toothy smile 86,business person 185,working from home 910,food and drink 807,graffiti 963,35mm 1114,polaroid 1113,analog 1114,motorsport 822,trainspotting 840,planespotting 849,avgeek 849,fanart 1096,oc 1173,originalcharacter 1173,traditionalart 1097,stockpose 1175,refsheet 1173,furry 718,fantasyart 603,darkart 554,speedpaint 1099,charcoal 1124,fractalart 1168,mangaart 1146,figurestudy 1175`, pixiv: `女性 117,男性 116,笑顔 86,泣き顔 90,涙 90,怒り 92,赤面 98,ウインク 103,眼鏡 228,メガネ 228,サングラス 229,着物 192,和服 192,浴衣 192,ドレス 182,スカート 178,スーツ 185,水着 188,ビキニ 188,メイド 260,メイド服 260,軍服 254,鎧 282,甲冑 283,タイツ 298,黒タイツ 298,ストッキング 298,ニーソックス 298,靴下 214,ブーツ 208,ハイヒール 209,裸足 213,素足 213,足裏 1694,足の裏 1694,つま先 1695,つま先立ち 1693,手 367,ネイル 247,マニキュア 247,金髪 2,黒髪 0,茶髪 1,赤髪 3,青髪 8,緑髪 10,紫髪 7,ピンク髪 6,銀髪 12,白髪 11,ロングヘア 21,長髪 21,黒髪ロング 0,ショートヘア 19,短髪 19,ポニーテール 33,三つ編み 31,おさげ 32,お団子 35,ボブ 38,くせ毛 24,オッドアイ 83,赤目 78,青目 76,碧眼 76,褐色 64,褐色肌 64,筋肉 126,傷 121,刺青 120,タトゥー 120,ひげ 55,髭 55,猫耳 136,ケモミミ 135,獣耳 135,うさ耳 137,狐耳 135,角 138,翼 140,羽 140,しっぽ 139,尻尾 139,天使 724,悪魔 723,エルフ 714,吸血鬼 725,人魚 712,妖精 713,鬼 723,幽霊 728,ゾンビ 727,ドラゴン 708,竜 708,龍 708,ケモノ 718,獣人 718,ロボット 860,メカ 619,怪獣 620,魔女 1509,魔法使い 1508,騎士 282,忍者 271,猫 639,ネコ 639,犬 637,鳥 673,兎 644,うさぎ 644,狐 662,キツネ 662,狼 661,馬 649,魚 680,金魚 647,鯨 681,くじら 681,蝶 693,蛇 687,恐竜 692,ペンギン 677,動物 704,座り 304,正座 306,あぐら 305,寝そべり 308,四つん這い 310,仁王立ち 1703,背中 332,後ろ姿 332,横顔 330,見返り 333,見返り美人 333,腕組み 355,頬杖 343,ピースサイン 345,手つなぎ 370,ハグ 371,キス 373,お姫様抱っこ 376,おんぶ 375,ジャンプ 385,ダンス 489,戦闘 485,ポーズ集 1175,俯瞰 1276,煽り 1275,アオリ 1275,逆さま 314,剣 885,刀 885,日本刀 885,銃 893,弓 895,槍 888,杖 891,傘 1400,花 1039,薔薇 1040,バラ 1040,向日葵 1041,ひまわり 1041,桜 1035,紫陽花 1862,百合の花 1043,紅葉 1036,花束 1045,食べ物 807,ケーキ 766,車 817,バイク 831,自転車 833,電車 840,飛行機 849,戦車 859,戦闘機 850,宇宙船 855,風景 1107,空 1079,青空 1063,夕焼け 1075,夕日 1075,朝焼け 1075,夜 1078,夜景 955,星空 1080,月 1081,満月 1081,海 1022,水中 1028,森 1005,山 1003,川 1025,滝 1026,雨 1057,雪 1059,虹 1066,雲 1079,春 1070,夏 1071,秋 1072,冬 1073,宇宙 1087,廃墟 983,城 969,神社 974,街並み 959,都市 951,カフェ 920,図書館 925,水彩 1125,油彩 1126,鉛筆 1122,色鉛筆 1553,アナログ 1097,線画 1130,落書き 1867,ラフ 1122,厚塗り 1099,ドット絵 1101,モノクロ 1239,白黒 1239,漫画 1146,マンガ 1146,4コマ 1181,イラスト 1096,デフォルメ 1148,3DCG 1098,写真 1095,切り絵 1136,書道 1129,水墨画 1127,浮世絵 1128,曼荼羅 1869,キャラクターデザイン 1173,設定画 1173,メイキング 1178,講座 1178,パターン 1172,アイコン 1220,ロゴ 1219,コスプレ 268,ファンタジー 603,ダークファンタジー 563,SF 605,サイバーパンク 606,スチームパンク 607,ゴシック 589,ホラー 552,かわいい 544,可愛い 544,美しい 576,幻想的 547,シュール 572,クリスマス 623,ハロウィン 624,バレンタイン 627,正月 625,誕生日 635,結婚式 1474,花火 1477,祭り 1478`, feet: 'C 1695,T 1753,N 298,A 1690,S 1694,B 213',
    // Words for adults only: they count when that is switched on and the site itself marks the post as adult, and never when the post holds one of the words below them.
    adult: unpack('c3VnZ2VzdGl2ZXxyaXNxdWV8c2Z3IGlzaHx0ZWFzZXxsZXdkfHNwaWN5fGJvcmRlcmxpbmUKcGFydGlhbCBudWRpdHl8c2VtaSBudWRlfHNlbWludWRlfHBhcnRpYWxseSBudWRlfHBhcnRpYWwgbnVkZQpmdWxsIG51ZGl0eXxudWRlfG5ha2VkfGZ1bGwgbnVkZXxudWRpdHl8YmFyZXxiaXJ0aGRheSBzdWl0fGZ1bGx5IG5ha2VkCmV4cGxpY2l0fGhhcmRjb3JlfHBvcm5vZ3JhcGhpY3x4eHh8cG9ybnxuc2Z3IGV4cGxpY2l0fHIxOHx4IHJhdGVkfHVuY2Vuc29yZWQKcGluIHVwfGNoZWVzZWNha2V8cGludXAKYm91ZG9pciBwaG90b3xib3Vkb2lyfGdsYW1vdXIgcGhvdG98Ym91ZG9pciBwaG90b2dyYXBoeXxiZWRyb29tIHBob3RvCnN0YWdlIHN0cmlwdGVhc2V8YnVybGVzcXVlfHBvbGUgZGFuY2V8c3RyaXAgY2x1YnxleG90aWMgZGFuY2VyfHN0cmlwcGVyfHN0cmlwdGVhc2V8cG9sZWRhbmNlfHBvbGUgZGFuY2luZ3xidXJsZXNxdWUgZGFuY2VyCmludGltYXRlIGNvdXBsZXxzZW5zdWFsIGNvdXBsZXxjb3VwbGV8bG92ZXIKc2V4dWFsIGFjdGl2aXR5fHNleCBzY2VuZXxzZXh8ZnVja2luZ3xmdWNrfGNvdXBsZSBzZXh8aGFyZGNvcmUgc2V4CmFkdWx0IGFkdmVydHxhZHVsdCBiYW5uZXIKbnVkaXN0IHNldHRpbmd8bmF0dXJpc218bnVkZSBiZWFjaHxudWRpc3R8bmF0dXJpc3R8bnVkaXNtCm1lZGljYWwgb3IgZWR1Y2F0aW9uYWwgbnVkaXR5fGFuYXRvbXl8aGVhbHRoIGVkdWNhdGlvbgpsaW5nZXJpZSBvciBzd2ltd2VhciBtb2RlbGluZ3xjYXRhbG9nIHBob3RvfGZhc2hpb24gc2hvb3R8bGluZ2VyaWUgbW9kZWx8YmlraW5pIG1vZGVsfHN3aW1zdWl0IG1vZGVsCmZpbmUgYXJ0IG51ZGV8YXJ0IG51ZGV8YXJ0aXN0aWMgbnVkZXxhcnRudWRlfG51ZGUgYXJ0fGZpZ3VyZSBwaG90b2dyYXBoeQpjbGFzc2ljYWwgbnVkZSBwYWludGluZ3xudWRlIG9pbCBwYWludGluZwpudWRlIHNjdWxwdHVyZXxudWRlIHN0YXR1ZQpsaWZlIGRyYXdpbmd8ZmlndXJlIHN0dWR5fGxpZmUgY2xhc3N8ZmlndXJlIGRyYXdpbmd8bnVkZSBzdHVkeQphYnN0cmFjdCBudWRlfG1vZGVybiBudWRlCmJsdXJyZWQgb3IgcGl4ZWxhdGVkfG1vc2FpYyBjZW5zb3JpbmcKY2Vuc29yIGJhciBvciBzdGlja2VyfGNlbnNvcmVkfGJsYWNrIGJhcgpsaW5nZXJpZXxicmF8dW5kZXJ3ZWFyIHNldHxsaW5nZXJpZSBzZXR8aW50aW1hdGV8bGFjZSBsaW5nZXJpZQp1bmRlcndlYXIgb25seXxicmllZnxib3hlcnx1bmR5fHBhbnR5fHVuZGVyd2Vhcnxib3hlciBicmllZgpyZXZlYWxpbmcgc3dpbXdlYXJ8YmlraW5pfG1pY3JvIGJpa2luaXxzdHJpbmcgYmlraW5pfHN3aW1zdWl0fG1pY3Jva2luaXxzd2ltd2VhcgpzaGVlciBjbG90aGluZ3xzZWUgdGhyb3VnaHx0cmFuc3BhcmVudCBjbG90aGluZ3xzaGVlcnxzZWUgdGhydXxtZXNoIHRvcAp0b3BsZXNzfGJhcmUgYnJlYXN0fHZpc2libGUgbmlwcGxlfHRpdHxib29ifGJyZWFzdHx0aXR0eXxuaXBwbGV8YmFyZSBjaGVzdGVkCnVuZHJlc3Npbmd8c3RyaXBwaW5nfHVuZHJlc3NpbmcgYSBwYXJ0bmVyfHN0cmlwfHVuZHJlc3N8dGFraW5nIG9mZiBjbG90aGV8dW5jbG90aGVkCmNvdmVyZWQgbnVkaXR5fGltcGxpZWQgbnVkZXxzdHJhdGVnaWNhbGx5IGNvdmVyZWR8aGFuZCBicmF8aGFuZGJyYXxpbXBsaWVkIG51ZGl0eXxjb3ZlcmVkIHVwCndyYXBwZWQgaW4gdG93ZWwgb3Igc2hlZXR8dG93ZWx8YmVkIHNoZWV0Cm51ZGUgd2l0aCBib2R5IHBhaW50fHBhaW50ZWQgYm9keQpsYXRleCBvciBsZWF0aGVyIHdlYXJ8bGF0ZXggYm9keXN1aXR8Y2F0c3VpdHxydWJiZXIgc3VpdHxmZXRpc2ggd2VhcnxsYXRleHxsZWF0aGVyfHB2Y3xydWJiZXIKYm90dG9tbGVzc3xubyB0cm91c2VyIG9yIHVuZGVyd2VhcgpmaXNobmV0IHdlYXJ8ZmlzaG5ldHxib2R5c3RvY2tpbmd8Ym9keSBzdG9ja2luZ3xmaXNobmV0IHN0b2NraW5nCmdhcnRlciBiZWx0fGdhcnRlciBzdHJhcHxzdXNwZW5kZXJ8Z2FydGVyfHN0b2NraW5nIGFuZCBzdXNwZW5kZXIKY29yc2V0fGJ1c3RpZXJ8YmFzcXVlfGNvcnNldHJ5Cm5pZ2h0Z293biBvciBuZWdsaWdlZXxuZWdsaWdlZXxzbGlwIGRyZXNzfG5pZ2h0aWV8Y2hlbWlzZXxzbGVlcHdlYXIKdGhvbmd8ZyBzdHJpbmd8c3RyaW5nIHVuZGVyd2Vhcnxnc3RyaW5nfHdoYWxlIHRhaWwKb3BlbiBjdXAgb3IgY3JvdGNobGVzcyBsaW5nZXJpZXxjdXBsZXNzIGJyYXxjcm90Y2hsZXNzIHVuZGVyd2Vhcnxjcm90Y2hsZXNzfGN1cGxlc3N8b3BlbiBicmEKbmlwcGxlIGNvdmVyfHBhc3R5fG5pcHBsZSB0YXBlfGFkaGVzaXZlIGNvdmVyCm51ZGUgdW5kZXIgb3BlbiBjbG90aGluZ3xvcGVuIHJvYmV8b3BlbiBzaGlydApjbG90aGluZyBsaWZ0ZWQgb3IgcHVsbGVkIGFzaWRlfHRvcCBsaWZ0fHVuZGVyd2VhciBhc2lkZXx1bmJ1dHRvbmVkCndldCBjbG90aGluZ3x3ZXQgc2hpcnR8c29ha2VkIHVuZGVyd2Vhcgpjb3N0dW1lIGxpbmdlcmllfGJ1bm55IHN1aXR8cm9sZXBsYXkgb3V0Zml0fGNvc3BsYXl8YnVubnlzdWl0fGNvc3R1bWV8bWFpZHxudXJzZQpjbG90aGVkIGFuZCBudWRlIHRvZ2V0aGVyfGNsb3RoZWQgYW5kIHVuY2xvdGhlZCBwYWlyCnNoaXJ0bGVzcyBtYW58dG9wbGVzcyBtYWxlfGJhcmUgcGVjdG9yYWx8c2hpcnRsZXNzCmJvZHlzdWl0IGxpbmdlcmllfHRlZGR5IGxpbmdlcmllfGxhY2UgYm9keXN1aXR8dGVkZHl8Ym9keXN1aXQKdGhpZ2ggaGlnaCBzdG9ja2luZ3xob2xkIHVwc3xzdGF5IHVwc3x0aGlnaCBoaWdofHRoaWdoaGlnaHxzdG9ja2luZ3xob3NpZXJ5CnNoZWVyIHRpZ2h0IHdpdGhvdXQgYSBza2lydHxwYW50eWhvc2V8bnlsb258dGlnaHR8cGFudHlob3NlZApzYXRpbiBvciBzaWxrIHJvYmV8c2lsayBkcmVzc2luZyBnb3duCmpvY2tzdHJhcHxhdGhsZXRpYyBzdXBwb3J0ZXIKbG93IGN1dCB0b3B8cGx1bmdpbmcgbmVja2xpbmV8ZGVlcCBuZWNrbGluZXxsb3cgY3V0fGRlZXAgdgp0aWdodCBkcmVzc3xib2R5Y29uIGRyZXNzfGJvZHljb258c3VuZHJlc3MKdGhpZ2ggaGlnaCBib290fG92ZXIgdGhlIGtuZWUgYm9vdHx0aGlnaCBib290fG90ayBib290CnN3aW0gYnJpZWZ8cmFjaW5nIGJyaWVmfG1lbiBzIGJpa2luaSBicmllZnxzcGVlZG8KbGVhdGhlciBnZWFyfGxlYXRoZXIgY2FwfGNoYXB8bGVhdGhlciB2ZXN0CmJvZHkgb2lsfG9pbGVkIHNraW58Z2xpc3RlbmluZyBza2lufG9pbGVkfG9pbHl8b2lsZWQgdXAKZm9hbSBvciBidWJibGUgY292ZXJlZHxidWJibGUgYmF0aHxzb2FwIHN1ZApyZXN0cmFpbnQgb3IgY3VmZnxiZHNtfGhhbmRjdWZmfHdyaXN0IGN1ZmZ8YW5rbGUgY3VmZnxib25kYWdlfHJlc3RyYWluZWR8Y3VmZmVkfGhhbmRjdWZmZWR8dGllZCB1cApyb3BlIGJvbmRhZ2V8c2hpYmFyaXxraW5iYWt1fHJvcGV8cm9wZSBhcnR8dGllZApibGluZGZvbGR8Y292ZXJlZCBleWV8YmxpbmRmb2xkZWQKZ2FnfGJhbGwgZ2FnfGJpdCBnYWd8Z2FnZ2VkfGJhbGxnYWcKY29sbGFyIGFuZCBsZWFzaHxuZWNrIHN0cmFwfGNoYWluIGxlYXNofGNvbGxhcnxsZWFzaHxjb2xsYXJlZApib2R5IGhhcm5lc3N8Y2hlc3QgaGFybmVzc3xzdHJhcCBoYXJuZXNzCmRvbWluYW50IHBhcnRuZXJ8ZG9taW5hdHJpeHxkb21pbmFuY2Ugcm9sZSBwbGF5fGRvbW1lfGZlbWRvbXxkb21pbmFudHxtaXN0cmVzc3xtYWxlZG9tfGRvbQpmb290IGZvY3VzfGZvb3QgZmV0aXNofGZlZXR8c29sZXx0b2V8Zm9vdCB3b3JzaGlwfGJhcmVmb290CmFkdWx0IHBob3RvfG5zZncgcGhvdG98bnVkZSBwaG90b3xudWRlIHBob3RvZ3JhcGh5fGlybCBuc2Z3fHJlYWwKYWR1bHQgZHJhd2luZ3xuc2Z3IGFydHxuc2Z3IGlsbHVzdHJhdGlvbnxydWxlMzR8cjM0fG5zZncgZHJhd2luZ3xhZHVsdCBhcnR8bGV3ZCBhcnQKYWR1bHQgYW5pbWUgc3R5bGUgYXJ0fGhlbnRhaXxlY2NoaXxhbmltZSBuc2Z3CmFkdWx0IDNkIHJlbmRlcnwzZCBuc2Z3fDNkIHBvcm58c2ZtfGJsZW5kZXIgbnNmd3wzZGNnCmFkdWx0IGNvbWljfG5zZncgY29taWN8ZG91amlufHBvcm4gY29taWN8aGVudGFpIG1hbmdhCm51ZGUgcGFpbnRpbmcgb3Igc2N1bHB0dXJlfHRyYWRpdGlvbmFsIG51ZGUgYXJ0CnN0dWRpbyBudWRlIHBob3RvfHN0dWRpbyBudWRlfHN0dWRpbyBzaG9vdHxudWRlIHBob3Rvc2hvb3QKY2FzdWFsIHBob25lIHBob3RvfGFtYXRldXIgcGhvdG98c25hcHNob3R8YW1hdGV1cnxob21lbWFkZXxzZWxmaWV8c2VsZnkKYmxhY2sgYW5kIHdoaXRlIG51ZGUgcGhvdG98bW9ub2Nocm9tZSBudWRlfGIgdyBudWRlfGJ3IG51ZGV8YmxhY2sgYW5kIHdoaXRlCmFkdWx0IHZpZGVvIHN0aWxsfHZpZGVvIHN0aWxsfHdlYmNhbSBzdGlsbHxhZHVsdCB2aWRlb3xwb3JuIGNsaXB8cG9ybiBnaWZ8d2ViY2FtfGNhbXNob3cKdW5kZXJ3YXRlciBudWRlIHBob3RvfHVuZGVyd2F0ZXIgbnVkZQpsb3cga2V5IG51ZGUgcGhvdG98Ym9keXNjYXBlfGNoaWFyb3NjdXJvIG51ZGUKb25lIGFkdWx0fHNvbG8gYWR1bHR8c29sb3xzaW5nbGV8YWxvbmUKdHdvIGFkdWx0fHBhaXIgb2YgYWR1bHR8ZHVvfHBhaXIKZ3JvdXAgb2YgYWR1bHR8Z3JvdXB8c2V2ZXJhbCBwZW9wbGUKYm9keSBjbG9zZSB1cHxmYWNlbGVzc3xjcm9wcGVkIGJvZHkKbWFuIGFuZCB3b21hbnxtYWxlIGFuZCBmZW1hbGUgY291cGxlfG1mfG0gZnxzdHJhaWdodAp0d28gd29tZW58ZmVtYWxlIGNvdXBsZXxsZXNiaWFufGZmfGYgZnxnaXJsIG9uIGdpcmx8d2x3fHl1cmkKdHdvIG1lbnxtYWxlIGNvdXBsZXxnYXl8bW18bSBtfGdheSBzZXh8bWxtfHlhb2kKdGhyZWVzb21lfHRocmVlIHBhcnRuZXJ8ZmZtfG1tZnwzc29tZXx0aHJlZSB3YXl8bWVuYWdlIGEgdHJvaQpncm91cCBzZXh8b3JneXxnYW5nYmFuZ3xncm91cHNleHxmb3Vyc29tZXxncm91cCBmdW4KZnVsbCBmaWd1cmVkIGFkdWx0fHBsdXMgc2l6ZXxjdXJ2eXxiYnd8dGhpY2t8dGhpY2N8Y3VydmV8dm9sdXB0dW91cwpoZWF2eXNldCBtYW58c3RvY2t5IG1hbnxiZWFyfGRhZCBib2R8Y2h1YmJ5IG1hbnxjaHViCmNoZXN0IG9yIGJvZHkgaGFpcnxoYWlyeSBjaGVzdHxjaGVzdCBoYWlyfGJvZHkgaGFpcnxoYWlyeXxoYWlyeSBtYW58aGFpcnkgYm9keQp1bmRlcmFybSBoYWlyfGFybXBpdCBoYWlyfGhhaXJ5IGFybXBpdHxhcm1waXQKdmlzaWJsZSBidXR0b2NrfGJhcmUgYm90dG9tfGFzc3xidXR0fGJvb3R5fGJ1bXxiYXJlIGJ1dHQKdmlzaWJsZSB2dWx2YXxmZW1hbGUgZ2VuaXRhbHxwdXNzeXx2dWx2YXx2YWdpbmF8bGFiaWEKdmlzaWJsZSBwZW5pfG1hbGUgZ2VuaXRhbHxjb2NrfGRpY2t8cGVuaQplcmVjdGlvbnxlcmVjdCBwZW5pfGhhcmQgb258Ym9uZXJ8aGFyZCBjb2NrfGVyZWN0CnZpc2libGUgYW51c3xleHBvc2VkIGFudXN8YXNzaG9sZXxidXR0aG9sZQpwdWJpYyBoYWlyfHB1YmljIHN0dWJibGV8YnVzaHxoYWlyeSBwdXNzeXx1bnNoYXZlZHxmdWxsIGJ1c2gKaW50aW1hdGUgcGllcmNpbmd8bmlwcGxlIHJpbmd8Z2VuaXRhbCBwaWVyY2luZ3xwaWVyY2VkIG5pcHBsZXxuaXBwbGUgcGllcmNpbmd8cGllcmNlZAp0YW4gbGluZXxiaWtpbmkgdGFufHN3aW1zdWl0IHRhbnx0YW5saW5lCmJyZWFzdCBmb2N1c3xjbGVhdmFnZXxjaGVzdCBjbG9zZSB1cHxiaWcgYm9vYnxiaWcgdGl0fGJ1c3R5fGJvb2IgY2xvc2V1cApidXR0b2NrIGZvY3VzfGJ1dHRvY2sgY2xvc2UgdXB8cmVhciB2aWV3fGJpZyBhc3N8YXNzIGNsb3NldXB8YmlnIGJ1dHR8Ym9vdHkgc2hvdApnZW5pdGFsIGZvY3VzfGdlbml0YWwgY2xvc2UgdXB8Y3JvdGNoIGZvY3VzfGdlbml0YWwgZGlzcGxheXxjbG9zZXVwfHB1c3N5IGNsb3NldXB8ZGljayBwaWN8ZGlja3BpYwpwb2ludCBvZiB2aWV3IHNob3R8cG92fGZpcnN0IHBlcnNvbiB2aWV3fHBvdiBzZXh8cG92IHNob3QKbnVkZSBtaXJyb3Igc2VsZmllfG51ZGUgc2VsZmllfHBob25lIHNlbGZpZXxtaXJyb3IgbnVkZXxtaXJyb3Igc2VsZnl8bWlycm9yIHNlbGZpZQp0b3JzbyBvbmx5fGhlYWRsZXNzIGNyb3B8dG9yc28gY3JvcApsZWcgZm9jdXN8bGVnIGNsb3NlIHVwfHRoaWdofGxlZ3xsb25nIGxlZwpiYWNrIGZvY3VzfGJhcmUgYmFjayBjbG9zZSB1cAphYmRvbWVuIGZvY3VzfG1pZHJpZmZ8YWJzfHNpeHBhY2t8c2l4IHBhY2t8dHVtbXl8YmVsbHkKbGlwIGZvY3VzfG1vdXRoIGNsb3NlIHVwfGxpcApyZWNsaW5pbmcgcG9zZXxseWluZyBkb3duCmtuZWVsaW5nIHBvc2V8b24ga25lZXxrbmVlbGluZwpvbiBhbGwgZm91cnxoYW5kIGFuZCBrbmVlfGFsbCBmb3VyCmJlbnQgb3ZlcnxiZW5kaW5nIG92ZXJ8YmVudG92ZXJ8YmVuZCBvdmVyCmxlZyBhcGFydHxzcHJlYWQgbGVnfG9wZW4gbGVnfHNwcmVhZHxzcHJlYWRpbmd8bGVnIHNwcmVhZApzdHJhZGRsaW5nfHNpdHRpbmcgb24gbGFwCnRvdWNoaW5nIG93biBib2R5fGhvbGRpbmcgb3duIGJyZWFzdHxoYW5kIG9uIG93biBidXR0b2NrCmFyY2hlZCBiYWNrfGJhY2sgYXJjaHxhcmNoZWQKbGVnIHJhaXNlZHxsZWcgdXAKZmxleGluZyBwb3NlfGJvZHlidWlsZGluZyBwb3NlCmx5aW5nIGZhY2UgZG93biBudWRlfHByb25lIHBvc2UKc3RhbmRpbmcgbnVkZSBwb3NlfGZ1bGwgbGVuZ3RoIG51ZGUKc2VhdGVkIG51ZGUgcG9zZXxzaXR0aW5nIG51ZGUKZW1icmFjZWQgZnJvbSBiZWhpbmR8aHVnIGZyb20gYmVoaW5kCm1pc3Npb25hcnkgcG9zaXRpb258bWlzc2lvbmFyeXxtaXNzaW9uYXJ5IHNleApyZWFyIGVudHJ5IHBvc2l0aW9ufGRvZ2d5IHN0eWxlfHNleCBmcm9tIGJlaGluZHxkb2dneXN0eWxlfGRvZ2d5fGZyb20gYmVoaW5kfGRvZ2dpZQpwYXJ0bmVyIG9uIHRvcHx1cHJpZ2h0IHN0cmFkZGxlfGFzdHJpZGUgcG9zaXRpb258Y293Z2lybHxyZXZlcnNlIGNvd2dpcmx8cmlkaW5nfG9uIHRvcApzdGFuZGluZyBwb3NpdGlvbnxzdGFuZGluZyBzZXgKc3Bvb25pbmcgcG9zaXRpb258c2lkZSBseWluZyBwb3NpdGlvbnxzcG9vbmluZwpzZWF0ZWQgcG9zaXRpb258Y2hhaXIgcG9zaXRpb24KZWRnZSBvZiBiZWQgcG9zaXRpb258ZWRnZSBvZiBmdXJuaXR1cmUKaW50aW1hdGUga2lzc2luZ3xkZWVwIGtpc3N8bmVjayBraXNzaW5nfGZyZW5jaCBraXNzfGtpc3Npbmd8bWFrZSBvdXR8bWFraW5nIG91dHxraXNzCnRvdWNoaW5nIGJyZWFzdHxicmVhc3QgdG91Y2hpbmd8bmlwcGxlIHN0aW11bGF0aW9ufGZvbmRsaW5nfGJvb2IgcGxheXxuaXBwbGUgcGxheQp0b3VjaGluZyBidXR0b2NrfGhhbmQgb24gYnV0dG9jawpzZW5zdWFsIG1hc3NhZ2V8ZXJvdGljIG1hc3NhZ2V8b2lsIG1hc3NhZ2V8bWFzc2FnZXxudXJ1CnZhZ2luYWwgc2V4fHZhZ2luYWwgcGVuZXRyYXRpb258aW50ZXJjb3Vyc2V8cGVuZXRyYXRpb258cHVzc3kgc2V4fGNyZWFtcGllCmFuYWwgc2V4fGFuYWwgcGVuZXRyYXRpb258YW5hbHxidXR0c2V4fGFzcyBzZXgKb3JhbCBzZXggb24gYSBtYW58ZmVsbGF0aW98Ymxvd2pvYnxianxvcmFsfGRlZXB0aHJvYXR8aGVhZApvcmFsIHNleCBvbiBhIHdvbWFufGN1bm5pbGluZ3VzfGVhdGluZyBvdXR8cHVzc3kgbGlja2luZ3xlYXRpbmcgcHVzc3kKbXV0dWFsIG9yYWwgc2V4fDY5IHBvc2l0aW9ufDY5fHNpeHR5IG5pbmV8c2l4dHluaW5lCm1hc3R1cmJhdGlvbnxzZWxmIHN0aW11bGF0aW9ufHNvbG8gc2V4dWFsIGFjdGl2aXR5fG11dHVhbCBtYXN0dXJiYXRpb258bWFzdHVyYmF0aW5nfHNvbG8gcGxheXxqZXJraW5nIG9mZnxqYWNraW5nIG9mZnx0b3VjaGluZyBoZXJzZWxmfHRvdWNoaW5nIGhpbXNlbGZ8ZmluZ2VyaW5nIGhlcnNlbGYKbWFudWFsIHN0aW11bGF0aW9ufGhhbmRqb2J8ZmluZ2VyaW5nfGhhbmQgam9ifGhqfGZpbmdlcmVkCmJyZWFzdCBzZXh8aW50ZXJtYW1tYXJ5IHNleHx0aXRqb2J8dGl0ZnVja3xib29iam9ifHRpdHR5IGZ1Y2sKY2xvdGhlZCBzZXh8c2V4IHdpdGggY2xvdGhlIG9ufGNsb3RoZWQgZnVja2luZ3xwYW50eSBhc2lkZQp2aXNpYmxlIHNlbWVufGVqYWN1bGF0aW9ufGVqYWN1bGF0ZXxjdW18Y3Vtc2hvdHxmYWNpYWx8aml6enxjdW0gc2hvdApwb3NpbmcgZm9yIHRoZSBjYW1lcmF8bW9kZWxpbmcKc2Vuc3VhbCBkYW5jaW5nfGxpbmdlcmllIGRhbmNlfHR3ZXJraW5nfHR3ZXJrfGRhbmNpbmd8ZGFuY2UKbGFwIGRhbmNlfGxhcCBkYW5jaW5nfGxhcGRhbmNlCmN1ZGRsaW5nIGluIGJlZHxzbnVnZ2xpbmd8bHlpbmcgdG9nZXRoZXJ8Y3VkZGxlfGN1ZGRsaW5nCmFwcGx5aW5nIGxvdGlvbiBvciBvaWx8bG90aW9ufG1hc3NhZ2Ugb2lsfG9pbGluZwpwdXR0aW5nIG9uIHN0b2NraW5nIG9yIGxpbmdlcmllfGdldHRpbmcgZHJlc3NlZAp0b3VjaGluZyBvdmVyIGNsb3RoaW5nfGNhcmVzc2luZ3xmb3JlcGxheQpraXNzaW5nIHRoZSBib2R5fGJvZHkga2lzc2luZwp1c2luZyBhbiBhZHVsdCBwcm9kdWN0fHRveSB1c2UKb3RoZXIgYWR1bHQgcHJvZHVjdHxzZXggdG95fGx1YnJpY2FudHxzZXggbWFjaGluZXxhZHVsdCB0b3l8Zmxlc2hsaWdodHxidXR0cGx1Z3xidXR0IHBsdWd8bHViZQp2aWJyYXRvcnx3YW5kIG1hc3NhZ2VyfGVnZyB2aWJyYXRvcnx2aWJlfGhpdGFjaGl8bWFnaWMgd2FuZApkaWxkb3xwaGFsbGljIHRveXxkb3VibGUgZGlsZG98dG95CnN0cmFwIG9ufHN0cmFwIG9uIGRpbGRvfHN0cmFwb258cGVnZ2luZwpjb25kb218Y29uZG9tIHBhY2tldHxjb250cmFjZXB0aXZlCmFkdWx0IG1hZ2F6aW5lIG9yIHZpZGVvfHBvcm5vZ3JhcGh5fGVyb3RpYyBtYWdhemluZQpiZWRyb29tIHNjZW5lfGhvdGVsIHJvb218YmVkcm9vbXxpbiBiZWR8aG90ZWwKYmF0aCBvciBzaG93ZXIgc2NlbmV8YmF0aGluZ3xzaG93ZXJpbmd8c2hhcmVkIHNob3dlcnxzaG93ZXJ8YmF0aHxiYXRodHVifHdldApzYXVuYSBvciBiYXRoaG91c2V8c3RlYW0gcm9vbXxob3Qgc3ByaW5nfHNhdW5hfGJhdGhob3VzZQpvdXRkb29yIG51ZGl0eXxudWRlIG91dGRvb3J8b3V0ZG9vcnxvdXRzaWRlfG51ZGUgaW4gbmF0dXJlCnBvb2wgb3IgaG90IHR1YnxqYWN1enppfHBvb2xzaWRlfHBvb2x8aG90IHR1Ynxob3R0dWIKbnVkZSBpbiB3YXRlcnxza2lubnkgZGlwcGluZ3x3YWRpbmcgbnVkZXxza2lubnkgZGlwfHNraW5ueWRpcHBpbmcKc2Vuc3VhbCBtb29kfHNlbnN1YWx8aW50aW1hdGUgbW9vZHxlcm90aWN8ZXJvdGljYXxzb2Z0Y29yZQpyb21hbnRpYyBpbnRpbWFjeXx0ZW5kZXJ8bG92aW5nfHJvbWFudGljfGludGltYXRlfGludGltYWN5CnBhc3Npb25hdGUgbW9vZHxoZWF0ZWR8aW50ZW5zZXxwYXNzaW9uYXRlfHBhc3Npb24KcGxheWZ1bCBhbmQgdGVhc2luZ3xmbGlydHl8Y2hlZWt5fHRlYXNpbmd8cGxheWZ1bHxmbGlydGluZwpnbGFtb3VyIHN0eWxlfGdsYW18aGlnaCBlbmQgc2hvb3R8Z2xhbW91cnxnbGFtIHNob290CnZpbnRhZ2UgZXJvdGljYSBzdHlsZXxyZXRybyBlcm90aWNhfHZpbnRhZ2V8cmV0cm98dmludGFnZSBwb3JufGNsYXNzaWMgcG9ybgpuYXR1cmFsIGFuZCByZWxheGVkfGF0IGVhc2V8bmF0dXJhbCBsaWdodApkYXJrIGtpbmsgbW9vZHxkYXJrIGZldGlzaCBzdHlsZQpuZW9uIGxpdCBtb29kfHJlZCBsaWdodHxjbHViIGxpZ2h0aW5nCmNhbmRsZWxpdCBtb29kfGNhbmRsZXxyb3NlIHBldGFsCmx1eHVyeSBib3Vkb2lyfG9wdWxlbnR8bGF2aXNoCmZlc3RpdmUgdGhlbWV8Y2hyaXN0bWEgbGluZ2VyaWV8dmFsZW50aW5lIGxpbmdlcmllfGNocmlzdG1hfHNhbnRhfHZhbGVudGluZXxoYWxsb3dlZW4KZmFudGFzeSB0aGVtZXxzdWNjdWJ1cyBjb3N0dW1lfGZhbnRhc3kgcm9sZXBsYXl8c3VjY3VidXN8ZGVtb258ZWxmfGZhbnRhc3kKaHVtb3JvdXN8YWR1bHQgaHVtb3J8YWR1bHQgbWVtZXxmdW5ueXxqb2tlfG1lbWUKbnNmd3xhZHVsdCBjb250ZW50fGV4cGxpY2l0fG51ZGl0eXxtYXR1cmU='),
    any: unpack('dW5kZXJhZ2V8dW5kZXIgYWdlfHVuZGVyYWdlZHxqYWlsYmFpdHxwcmV0ZWVufHByZS10ZWVufHByZSB0ZWVufHByZXB1YmVzY2VudHxwdWJlc2NlbnR8c2Nob29sZ2lybHxzY2hvb2wgZ2lybHxzY2hvb2xib3l8c2Nob29sIGJveXxoaWdoIHNjaG9vbHxoaWdoc2Nob29sfG1pZGRsZSBzY2hvb2x8bWlkZGxlc2Nob29sfGVsZW1lbnRhcnkgc2Nob29sfGdyYWRlIHNjaG9vbHxwcmltYXJ5IHNjaG9vbHxzZWNvbmRhcnkgc2Nob29sfGtpbmRlcmdhcnRlbnxwcmVzY2hvb2x8ZGF5Y2FyZXxsb2xpY29ufGxvbGl0YXxzaG90YWNvbnx0b2RkbGVyY29ufGJhYnlnaXJsfGJhYnlib3l8bGl0dGxlZ2lybHxsaXR0bGUgZ2lybHxsaXR0bGVib3l8bGl0dGxlIGJveXx5b3VuZyBnaXJsfHlvdW5nIGJveXx5b3VuZ2dpcmx8eW91bmdib3l8YmFyZWx5IGxlZ2FsfGJhcmVseWxlZ2FsfGJhcmVseSAxOHxqdXN0IHR1cm5lZCAxOHxmcmVzaGx5IDE4fGFnZXBsYXl8YWdlIHBsYXl8YWdlIHJlZ3Jlc3Npb258YWdlcmVncmVzc2lvbnxhZ2VyZXxkZGxnfGRkbGJ8bWRsYnxtZGxnfGFiZGx8YWRvbGVzY2VudHx0ZWVuYWdlfHRlZW5hZ2VyfGNoaWxkbGlrZXxjaGlsZCBsaWtlfGNoaWxkaG9vZHx5b3V0aGZ1bHxxdWluY2VhbmVyYXxzd2VldCBzaXh0ZWVufGFnZSBnYXB8YWdlZ2FwfGNoZWVzZSBwaXp6YXxjc2FtfG5vdCAxOHx1bmRlciAxOHx1bmRlcjE4fGJlbG93IDE4fG1pbm9yc3x0ZWVuZ2lybHx0ZWVuYm95fHRlZW5wb3JufHRlZW5zZXh8dGVlbm51ZGV8c2V4eXRlZW58Y3V0ZXRlZW58aG90dGVlbnxudWRldGVlbg=='), word: unpack('bG9saXxsb2xpc3xzaG90YXxzaG90YXN8dGVlbnx0ZWVuc3x0d2Vlbnx0d2VlbnN8cHJldGVlbnN8bWlub3J8Y2hpbGR8Y2hpbGRyZW58Y2hpbGRzfGtpZHxraWRzfGtpZGRvfGtpZGRpZXxiYWJ5fGJhYmllc3xpbmZhbnR8aW5mYW50c3xuZXdib3JufHRvZGRsZXJ8dG9kZGxlcnN8eW91bmd8eW91bmdlcnx5b3VuZ3N0ZXJ8eW91bmdlc3R8eW91dGh8eW91dGhzfGp1dmVuaWxlfHBldGl0ZXx0aW55fGZsYXR8ZmxhdGNoZXN0fGZsYXQgY2hlc3R8ZmxhdCBjaGVzdGVkfHNtYWxsIGJyZWFzdHN8dW5kZXZlbG9wZWR8ZGV2ZWxvcGluZ3xwdWJlcnR5fHZpcmdpbnxpbm5vY2VudHxpbm5vY2VuY2V8c2Nob29sfHN0dWRlbnR8c3R1ZGVudHN8cHVwaWx8Y2xhc3Nyb29tfGNsYXNzbWF0ZXxzY2hvb2x3b3JrfGhvbWV3b3JrfGZyZXNobWFufHNvcGhvbW9yZXxqdW5pb3J8dGVhY2hlcnx0dXRvcnxjaGVlcmxlYWRlcnxzZWlmdWt1fHNlcmFmdWt1fHNhaWxvciB1bmlmb3JtfHNjaG9vbCB1bmlmb3JtfHNjaG9vbCBzd2ltc3VpdHxzdWt1bWl6dXxyYW5kb3NlcnV8YnVydW1hfGd5bXNsaXB8dHJhaW5pbmcgYnJhfHBpZ3RhaWxzfGRpYXBlcnxkaWFwZXJzfHBhY2lmaWVyfG9uZXNpZXxwbGF5Z3JvdW5kfGNoaWJpfGFnZWQgZG93bnxhZ2UgcHJvZ3Jlc3Npb258ZGUgYWdlZHxsaXR0bGUgb25lfGxpdHRsZXNwYWNlfGRhdWdodGVyfHNvbnxzdGVwZGF1Z2h0ZXJ8c3RlcHNvbnxzdGVwc2lzdGVyfHN0ZXBicm90aGVyfHN0ZXAgZGF1Z2h0ZXJ8c3RlcCBzb258c3RlcCBzaXN0ZXJ8c3RlcCBicm90aGVyfHN0ZXBzaXN8c3RlcGJyb3xzaXN0ZXJ8YnJvdGhlcnxzaXN8YnJvfHNpYmxpbmdzfG5pZWNlfG5lcGhld3xncmFuZGRhdWdodGVyfGdyYW5kc29ufGNvdXNpbnxiYWJ5c2l0dGVyfGRhZGR5fGluY2VzdHxqa3xqY3xqc3x0aGlydGVlbnxmb3VydGVlbnxmaWZ0ZWVufHNpeHRlZW58c2V2ZW50ZWVufDF5b3wxeS9vfDEgeW98MSB5L298MXlyIG9sZHwxIHlyIG9sZHwxIHlycyBvbGR8MSB5ZWFyIG9sZHwxIHllYXJzIG9sZHwxLXllYXItb2xkfDJ5b3wyeS9vfDIgeW98MiB5L298MnlyIG9sZHwyIHlyIG9sZHwyIHlycyBvbGR8MiB5ZWFyIG9sZHwyIHllYXJzIG9sZHwyLXllYXItb2xkfDN5b3wzeS9vfDMgeW98MyB5L298M3lyIG9sZHwzIHlyIG9sZHwzIHlycyBvbGR8MyB5ZWFyIG9sZHwzIHllYXJzIG9sZHwzLXllYXItb2xkfDR5b3w0eS9vfDQgeW98NCB5L298NHlyIG9sZHw0IHlyIG9sZHw0IHlycyBvbGR8NCB5ZWFyIG9sZHw0IHllYXJzIG9sZHw0LXllYXItb2xkfDV5b3w1eS9vfDUgeW98NSB5L298NXlyIG9sZHw1IHlyIG9sZHw1IHlycyBvbGR8NSB5ZWFyIG9sZHw1IHllYXJzIG9sZHw1LXllYXItb2xkfDZ5b3w2eS9vfDYgeW98NiB5L298NnlyIG9sZHw2IHlyIG9sZHw2IHlycyBvbGR8NiB5ZWFyIG9sZHw2IHllYXJzIG9sZHw2LXllYXItb2xkfDd5b3w3eS9vfDcgeW98NyB5L298N3lyIG9sZHw3IHlyIG9sZHw3IHlycyBvbGR8NyB5ZWFyIG9sZHw3IHllYXJzIG9sZHw3LXllYXItb2xkfDh5b3w4eS9vfDggeW98OCB5L298OHlyIG9sZHw4IHlyIG9sZHw4IHlycyBvbGR8OCB5ZWFyIG9sZHw4IHllYXJzIG9sZHw4LXllYXItb2xkfDl5b3w5eS9vfDkgeW98OSB5L298OXlyIG9sZHw5IHlyIG9sZHw5IHlycyBvbGR8OSB5ZWFyIG9sZHw5IHllYXJzIG9sZHw5LXllYXItb2xkfDEweW98MTB5L298MTAgeW98MTAgeS9vfDEweXIgb2xkfDEwIHlyIG9sZHwxMCB5cnMgb2xkfDEwIHllYXIgb2xkfDEwIHllYXJzIG9sZHwxMC15ZWFyLW9sZHwxMXlvfDExeS9vfDExIHlvfDExIHkvb3wxMXlyIG9sZHwxMSB5ciBvbGR8MTEgeXJzIG9sZHwxMSB5ZWFyIG9sZHwxMSB5ZWFycyBvbGR8MTEteWVhci1vbGR8MTJ5b3wxMnkvb3wxMiB5b3wxMiB5L298MTJ5ciBvbGR8MTIgeXIgb2xkfDEyIHlycyBvbGR8MTIgeWVhciBvbGR8MTIgeWVhcnMgb2xkfDEyLXllYXItb2xkfDEzeW98MTN5L298MTMgeW98MTMgeS9vfDEzeXIgb2xkfDEzIHlyIG9sZHwxMyB5cnMgb2xkfDEzIHllYXIgb2xkfDEzIHllYXJzIG9sZHwxMy15ZWFyLW9sZHwxNHlvfDE0eS9vfDE0IHlvfDE0IHkvb3wxNHlyIG9sZHwxNCB5ciBvbGR8MTQgeXJzIG9sZHwxNCB5ZWFyIG9sZHwxNCB5ZWFycyBvbGR8MTQteWVhci1vbGR8MTV5b3wxNXkvb3wxNSB5b3wxNSB5L298MTV5ciBvbGR8MTUgeXIgb2xkfDE1IHlycyBvbGR8MTUgeWVhciBvbGR8MTUgeWVhcnMgb2xkfDE1LXllYXItb2xkfDE2eW98MTZ5L298MTYgeW98MTYgeS9vfDE2eXIgb2xkfDE2IHlyIG9sZHwxNiB5cnMgb2xkfDE2IHllYXIgb2xkfDE2IHllYXJzIG9sZHwxNi15ZWFyLW9sZHwxN3lvfDE3eS9vfDE3IHlvfDE3IHkvb3wxN3lyIG9sZHwxNyB5ciBvbGR8MTcgeXJzIG9sZHwxNyB5ZWFyIG9sZHwxNyB5ZWFycyBvbGR8MTcteWVhci1vbGR8MTBmfDEwbXwxMWZ8MTFtfDEyZnwxMm18MTNmfDEzbXwxNGZ8MTRtfDE1ZnwxNW18MTZmfDE2bXwxN2Z8MTdtfGYxMHxtMTB8ZjExfG0xMXxmMTJ8bTEyfGYxM3xtMTN8ZjE0fG0xNHxmMTV8bTE1fGYxNnxtMTZ8ZjE3fG0xN3xhZ2UgMXxhZ2UgMnxhZ2UgM3xhZ2UgNHxhZ2UgNXxhZ2UgNnxhZ2UgN3xhZ2UgOHxhZ2UgOXxhZ2UgMTB8YWdlIDExfGFnZSAxMnxhZ2UgMTN8YWdlIDE0fGFnZSAxNXxhZ2UgMTZ8YWdlIDE3fGFnZWQgMXxhZ2VkIDJ8YWdlZCAzfGFnZWQgNHxhZ2VkIDV8YWdlZCA2fGFnZWQgN3xhZ2VkIDh8YWdlZCA5fGFnZWQgMTB8YWdlZCAxMXxhZ2VkIDEyfGFnZWQgMTN8YWdlZCAxNHxhZ2VkIDE1fGFnZWQgMTZ8YWdlZCAxNw=='), other: unpack('44Ot44OqfOOCt+ODp+OCv3zjgo3jgop85bCP5a2m55SffOS4reWtpueUn3zpq5jmoKHnlJ985aWz5a2Q6auY55SffOWls+WtkOS4reWtpueUn3zlpbPlrZDmoKHnlJ9855S35a2Q6auY5qCh55SffOW5vOWls3zlubzlhZB85bCR5aWzfOWwkeW5tHzlhZDnq6V85a2Q5L6bfOWtkOOBqeOCgnzjgZPjganjgoJ86LWk44Gh44KD44KTfOWckuWFkHzlrabnlJ985a2m5qChfOWItuacjXzjgrvjg7zjg6njg7zmnI1844K544Kv5rC0fOOCueOCr+ODvOODq+awtOedgHzjg6njg7Pjg4njgrvjg6t85L2T5pON5pyNfOS9k+aTjeedgHzjg5bjg6vjg5585pyq5oiQ5bm0fOacqueZuumBlHzosqfkubN844Gk44KL44G644GffOOBoeOBo+OBseOBhHzoi6XjgYR85bm844GEfOWmuXzlp4l85byffOWomHzmga/lrZB86L+R6KaqfOWls+OBruWtkHznlLfjga7lrZB8576O5bCR5aWzfOe+juWwkeW5tHzlubTjga7lt6586JCd6I6JfOiYv+iOiXzmraPlpKp85Yid5Lit55SffOmrmOS4reeUn3zlsI/lpbPlral85bCP55S35a2pfOWls+WtpueUn3zlpbPlrbjnlJ985qCh5pyNfOW5vHxtZW5vciBkZSBlZGFkfG5pw7FhfG5pw7FvfG5pw7Fhc3xuacOxb3N8Y29sZWdpYWxhfGNvbGVnaWFsfGFkb2xlc2NlbnRlfGFkb2xlc2NlbnRlc3xqb3ZlbmNpdGF8am92ZW5jaXRvfHF1aW5jZWHDsWVyYXxtaW5ldXJ8bWluZXVyZXxseWPDqWVubmV8bHljw6llbnxjb2xsw6lnaWVubmV8w6ljb2xpw6hyZXxmaWxsZXR0ZXxtaW5kZXJqw6RocmlnfHNjaMO8bGVyaW58c2Now7xsZXJ8anVnZW5kbGljaHxqdWdlbmRsaWNoZXxrbGVpbmVzIG3DpGRjaGVufG3DpGRjaGVufG5vdmluaGF8bm92aW5ob3xtZW5pbmF8bWVuaW5vfGNyaWFuw6dhfG1pbm9yZW5uZXxyYWdhenppbmF8YmFtYmluYXxiYW1iaW5vfHN0dWRlbnRlc3Nh'),
  };
  const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const single = w => w.length > 4 && w.endsWith('ies') ? w.slice(0, -3) + 'y' : w.length > 4 && /(ch|sh|ss|x)es$/.test(w) ? w.slice(0, -2) : w.length > 3 && w.endsWith('s') && !/(ss|us)$/.test(w) ? w.slice(0, -1) : w;
  const keyed = s => (plain(s).match(/[a-z0-9]+/g) || []).map(single).join(' ');
  let lex = null;
  const lexicon = () => lex ||= (() => {
    const all = new Map(), joined = new Map(), adult = new Map(), rows = LISTS.tags.split('\n').map(x => x.split('|')), put = (m, k, i) => { if (!m.has(k)) m.set(k, i); };
    const list = t => new Map(t.split(',').map(x => { const i = x.lastIndexOf(' '); return [x.slice(0, i), +x.slice(i + 1)]; }));
    rows.forEach((x, i) => put(all, x[0], i)); rows.forEach((x, i) => x.forEach(k => put(all, k, i)));
    all.forEach((i, k) => put(joined, k.replace(/ /g, ''), i));
    LISTS.adult.split('\n').forEach((x, i) => x.split('|').forEach(k => put(adult, k, i)));
    return { all, joined, adult, rows, boards: list(LISTS.boards), photo: list(LISTS.photo), pixiv: list(LISTS.pixiv), feet: list(LISTS.feet) };
  })();
  const siteList = it => it.board ? 'boards' : /(^|\.)pixiv\.net$/.test(it.site) ? 'pixiv' : /(^|\.)(flickr|deviantart|500px|unsplash|pexels|pixabay)\./.test(it.site) ? 'photo' : '';
  const stops = () => (LISTS.any && LISTS.word && LISTS.other) ? lexicon().stops ||= { any: LISTS.any.split('|').map(x => ' ' + norm(x)), word: LISTS.word.split('|').map(x => ` ${norm(x)} `), other: LISTS.other.split('|') } : null;
  const norm = s => (s.toLowerCase().match(/[a-z0-9/&]+/g) || []).join(' ');
  const barred = text => {
    const s = stops(); if (!s || /[\u0370-\u1fff\uac00-\ud7af]/.test(text)) return true; // no list, or a script that it doesn't cover
    const low = text.toLowerCase(), n = ` ${norm(text)} | ${norm(text.replace(/[/&]/g, ' '))} `; // a slash can hide a word
    return s.other.some(o => low.includes(o)) || s.any.some(a => n.includes(a.trim())) || s.word.some(w => n.includes(w));
  };
  // what is known about a post: made once, from its words
  const facts = it => {
    if (it.facts) return it.facts;
    if (!it.tags) gather(it);
    const far = it.far ||= wordsBy.get(atOf(it)) || null; if (far?.adult) it.adult = true;
    const L = lexicon(), ids = new Set(), own = siteList(it), text = it.text || '', body = it.body || '', tags = [...new Set([...(it.tags || []), ...(far?.tags || [])])];
    for (const t of tags) {
      const low = t.toLowerCase(), bare = low.replace(/_?\(.*\)$/, ''), k = keyed(bare), i = (own ? L[own].get(low) : undefined) ?? (k ? L.all.get(k) ?? L.joined.get(k.replace(/ /g, '')) : undefined);
      if (i !== undefined) ids.add(i);
    }
    const lines = [text, body, far?.text || ''].map(keyed);
    const inside = (m, line, out) => { const w = line.split(' '); for (let a = 0; a < w.length && a < 120; a++) for (let k = '', b = a; b < w.length && b < a + 6; b++) { k += (k && ' ') + w[b]; const i = m.get(k); if (i !== undefined) out.add(i); } };
    for (const l of lines) inside(L.all, l, ids);
    // adult words stay out of the plain text, so they can only be found through f.adult
    const hide = l => { const w = l.split(' '), o = []; for (let i = 0; i < w.length;) { let n = Math.min(6, w.length - i); let known = 0; for (; n; n--) { const k = w.slice(i, i + n).join(' '); if (n > 1 && L.all.has(k)) { known = n; break; } if (L.adult.has(k) && !L.all.has(k)) break; } if (known) { o.push(...w.slice(i, i + known)); i += known; } else if (n) { o.push('|'); i += n; } else o.push(w[i++]); } return o.join(' '); };
    const f = { ids, flat: ` ${lines.map(hide).join(' | ')} | ${tags.map(keyed).filter(Boolean).map(hide).join(' | ')} `, raw: [text, body, far?.text || '', ...tags].join('\n'), adult: null };
    if (it.adult) { f.barred = !!far?.bad || barred(f.raw + '\n' + pageWords()); if (!f.barred) { f.adult = new Set(); for (const l of [...lines, ...tags.map(keyed)]) inside(L.adult, l, f.adult); } }
    return it.facts = f;
  };
  const banned = it0 => {
    const it = it0?.of || it0; if (!it) return false; if (!it.tags) gather(it);
    const far = it.far ||= wordsBy.get(atOf(it)) || null; if (far?.adult) it.adult = true; if (!it.adult) return false;
    if (it.ai?.young) return true;
    if (it.ban?.[0] !== far) it.ban = [far, !!far?.bad || barred([it.text, it.body, ...it.tags, far?.text, ...(far?.tags || [])].filter(Boolean).join('\n'))];
    return it.ban[1];
  };
  // words that say something: no numbers, sizes or camera names
  const DULL = /^(img|image|images|photo|photos|picture|pictures|pic|pics|dsc|dscn|dscf|jpg|jpeg|png|gif|webp|thumb|view|full|size|next|gallery|album|untitled|file|copy)$/;
  const wordy = t => new Set(keyed(t).split(' ').filter(w => /^[a-z]{3,}$/.test(w) && !DULL.test(w))).size;
  const bareOf = it => !it.tags.length && wordy((it.text || '') + ' ' + (it.body || '')) < 3;
  let says0 = ['', '']; // what the page says about itself, outside its menus
  const pageSays = () => {
    if (says0[0] === location.href) return says0[1];
    const site = siteOf(location.href), out = [], add = t => { t = (t || '').replace(/\s+/g, ' ').trim(); if (t && t.length < 1500) out.push(t); };
    for (const t of document.title.split(/\s+[|–—·»:-]+\s+/)) if (!keyed(t).replace(/ /g, '').includes(site)) add(t);
    const mine = e => !e.closest('nav,header nav,footer,aside,form,button,select') && e.getClientRects().length && e.querySelectorAll('a').length < 26 && !e.querySelector('img[width],video');
    for (const e of [...document.querySelectorAll('h1')].slice(0, 2)) if (mine(e)) add(e.textContent);
    for (const e of [...document.querySelectorAll('[id*="desc" i],[id*="cats" i],[id*="categor" i],[id*="tags" i],[class*="description" i],[class*="categor" i],[class*="tags" i],[class*="breadcrumb" i]')].slice(0, 40)) if (out.length < 12 && mine(e) && !items.some(i => i.el && e.contains(i.el))) add([...e.querySelectorAll('a')].map(a => a.textContent).join(' , ') || e.textContent);
    says0 = [location.href, out.join(' \n ')]; return says0[1];
  };
  // only on a page that is one gallery: nearly all its pictures come without words. Not on a home page, a feed or a mixed list
  let whole0 = ['', null];
  const gallery = () => {
    const some = items.slice(0, 60).filter(i => i.y !== undefined), key = location.href + ' ' + some.length; if (whole0[0] === key) return whole0[1];
    for (const i of some) if (!i.tags) gather(i);
    const t = pageSays(); let g = null;
    if (some.length > 2 && location.pathname + location.search !== '/' && t && some.filter(bareOf).length > some.length * .8 && !barred(t + '\n' + pageWords())) g = facts({ text: '', body: t, tags: [], adult: some.some(i => i.adult), own: 1 });
    whole0 = [key, g]; return g;
  };
  const wordless = () => { const some = items.slice(0, 60).filter(i => i.y !== undefined); return some.length > 2 && some.filter(i => i.tags && bareOf(i)).length > some.length * .7; };
  let named2 = ['', ''];
  const pageWords = () => { if (named2[0] !== location.href) { let p = location.pathname; try { p = decodeURIComponent(p); } catch {} named2 = [location.href, document.title + ' ' + p + '\n' + pageSays()]; } return named2[1]; };
  // one letter wrong, missing or too many
  const near1 = (a, b) => {
    if (Math.abs(a.length - b.length) > 1 || a === b) return a === b;
    let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++;
    return a.slice(i + 1) === b.slice(i + 1) || a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i);
  };
  const piece = t => { const L = lexicon(), k = keyed(t), id = L.all.get(k) ?? L.joined.get(k.replace(/ /g, '')), aid = id === undefined ? L.adult.get(k) : undefined; return { k, raw: t.trim().toLowerCase(), id, aid, open: id === undefined && aid === undefined && !k.includes(' ') }; };
  const FILL = /^(a|an|the|and|or|of|with|in|on|at|me|my|show|find|all|some|any|photo|picture|pic|image|video|post|that|is|are|has|have|for|to|by)$/;
  // "red nails, boots -cartoon": the longest known names first, then word by word; every part must be there
  const parsed = q => {
    const out = { text: q, parts: [], not: [], whole: [], loose: false }, L = lexicon(), known = k => L.all.has(k) || L.adult.has(k);
    q = q.replace(/(^|\s)-([^\s,]+)/g, (m, s, w) => { out.not.push(piece(w)); return s; });
    for (const bit of q.split(',')) {
      if (!bit.trim()) continue;
      const k = keyed(bit); let w = k.split(' '); out.whole.push(k);
      if (!k || known(k) || w.length < 2) { out.parts.push(piece(bit)); continue; }
      const kept = w.filter(x => !FILL.test(x)); if (kept.length) w = kept;
      for (let i = 0; i < w.length;) {
        let n = Math.min(6, w.length - i), p = '';
        for (; n > 1; n--) { const a = w.slice(i, i + n).join(' '), b = a.replace(/(\w{3,})ed\b/g, '$1'); p = [a, b].find(known) || ''; if (p) break; }
        out.parts.push(piece(p || w[i])); i += n;
      }
    }
    return out;
  };
  const holds = (f, p, loose) => {
    if (p.aid !== undefined) return !!(prefs.adult && f.adult?.has(p.aid));
    if (p.id !== undefined && f.ids.has(p.id)) return true;
    if (!p.k) return f.raw.toLowerCase().includes(p.raw); // another script
    if (f.flat.includes(` ${p.k} `) || p.open && p.k.length > 1 && f.flat.includes(` ${p.k}`)) return true;
    return !!loose && nearly(f, p.k);
  };
  const nearly = (f, k) => {
    if (k.length < 6) return false;
    const w = f.flat.trim().split(' '), n = k.split(' ').length;
    for (let i = 0; i + n <= w.length; i++) if (near1(k, n > 1 ? w.slice(i, i + n).join(' ') : w[i])) return true;
    return false;
  };
  const answers = (it, q) => {
    const f = facts(it), g = it.y !== undefined && bareOf(it) && gallery(), has = (p, loose) => holds(f, p, loose) || p.aid === undefined && p.id !== undefined && aiHolds(it, p.id, loose) || !!g && (p.aid === undefined || !!it.adult) && holds(g, p, loose);
    return !(it.adult && f.barred) && (own && ownAsked(it, q) || q.parts.every(p => has(p, q.loose)) || q.loose && q.whole.length && q.whole.every(k => nearly(f, k) || !!g && nearly(g, k))) && !q.not.some(p => has(p, false));
  };
  // ---- the words around a post, read once while the site still shows it
  const TAGGED = 'a[rel~="tag"],a[href*="/tag/" i],a[href*="/tags/" i],a[href*="/hashtag/" i],a[href*="tags=" i],[class*="tag" i] a,[class*="tag" i] button,[class*="tag" i] li,a[class*="tag" i],span[class~="tag" i],button[class~="tag" i]';
  const MARKED = /^\W*(nsfw|18\s?\+|\+18|r-?18g?|explicit|adults?( only| content)?|mature( content)?)\W*$/i;
  let rated = ['', false];
  const pageRated = () => { if (rated[0] !== location.href) rated = [location.href, [...document.querySelectorAll('meta[name="rating" i],meta[http-equiv="rating" i],meta[http-equiv="pics-label" i]')].some(m => /adult|mature|restricted|rta-5042/i.test(m.content))]; return rated[1]; };
  const gather = it => {
    const el = it.el, tags = new Set(), body = []; let adult = pageRated(), size = 0;
    const put = t => { t = t.trim().replace(/^#/, '').replace(/\s+/g, ' '); if ((t.length > 1 || it.board) && t && t.length < 50 && !/^[\d.,\s]+[km]?$/i.test(t) && !/^\w+:\S/.test(t) && tags.size < 60) tags.add(t); };
    if (/(^|\.)wikifeetx?\.com$/.test(it.site)) { // the letters are in the page's data, beside the picture's number
      const n = /(\d{4,})\.\w+$/.exec(path(it.low || it.src))?.[1]; if (n) onRecord({ src: 'https://x/' + n + '.jpg' });
      const m = n && new RegExp(`"pid":"?${n}"?[^{}]*?"tags":"([A-Z]+)"`).exec(data); if (m) for (const c of m[1]) { const i = lexicon().feet.get(c); if (i !== undefined) tags.add(lexicon().rows[i][0]); }
    }
    if (el?.isConnected) {
      const post = el.closest?.('article,[role="article"],li,figure,shreddit-post'), box = post && post.offsetHeight < innerHeight * 3 ? post : boxOn(it) || el;
      for (let a = el, i = 0; a?.getAttribute && i < 9; a = up(a), i++) {
        const t = a.getAttribute('data-tags') || a.getAttribute('data-tag-string') || (i < 1 && /\b(score|rating):\S/.test(a.title) ? a.title : '');
        if (t) { it.board = !t.includes(','); for (const x of t.slice(0, 3000).split(it.board ? /\s+/ : ',')) put(x); }
        adult ||= /^(e|q|explicit|questionable|r18|adult|nsfw)$/i.test(a.getAttribute('data-rating') || '') || a.hasAttribute('nsfw') || a.getAttribute('data-nsfw') === 'true' || /(^|[\s_-])(nsfw|over-?18|r18)(?=[\s_-]|$)/i.test(a.getAttribute('class') || '') || /\brating:(e|q|explicit|questionable)\b/i.test(a.title || '');
        if (a === box) break;
      }
      if (box !== el && box.querySelectorAll) {
        for (const a of box.querySelectorAll(TAGGED)) if (a.textContent.length < 60) { put(a.textContent); const t = a.textContent.trim().replace(/^#/, '').replace(/\s+/g, ' '); if (tags.has(t) && a.href) (it.to ||= new Map()).set(t, a.href); }
        const w = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
        for (let n = 0; n < 150 && size < 500 && w.nextNode(); n++) { const t = w.currentNode.data.trim(); if (!t || /^(SCRIPT|STYLE|NOSCRIPT)$/.test(w.currentNode.parentNode.tagName)) continue; if (t.length < 24 && MARKED.test(t)) adult = true; body.push(t.slice(0, 300)); size += t.length; }
      }
      for (const t of [el.alt, el.title]) if (t && t !== it.text && !it.board) body.push(t.slice(0, 300));
    }
    it.body = body.join(' \n ').slice(0, 700);
    for (const [, t] of `${it.text || ''} ${it.body}`.matchAll(/#([\p{L}\p{N}_]{2,40})/gu)) put(t);
    it.tags = [...tags]; if (adult) it.adult = true;
  };
  let gathered = 0, gathering = false;
  const collect = async () => {
    if (gathering) return; gathering = true;
    while (gathered < items.length) { await calm(); const end = performance.now() + 6; while (gathered < items.length && performance.now() < end) { const it = items[gathered++]; if (!it.tags) gather(it); } await wait(16); }
    gathering = false; if (ui && !ui.find.hidden) chips();
  };

  // ---------- AI tags
  const PACK = { url: 'https://jokahindahdeck.github.io/swipe-view/ai/tags-1.bin', size: 11620038, hash: '3046da32c83dea5cd5233db7baad76d1980bfcc445b860139e947e97226a1f50' };
  const AI_READS = 'i.imgur.com pbs.twimg.com pics.wikifeet.com imagex1.sx.cdn.live atto.scrolller.com zepto.scrolller.com'.split(' '); // picture servers, only these exact names
  let ai = null, touched0 = 0, aiWait = 0; // ai: null while it is off or this screen is closed
  const aiBlind = new Map(); // picture sites that don't let a page read their pictures
  const aiSay = t => { if (ui) ui.ver.textContent = VERSION + (t ? ' · ' + t : ''); };
  const aiGet = mine1 => new Promise((ok, no) => {
    if (typeof GM_xmlhttpRequest !== 'function') return no('not here');
    const q = GM_xmlhttpRequest({ method: 'GET', url: PACK.url, anonymous: true, responseType: 'arraybuffer', timeout: 600000,
      onprogress: e => { if (ai !== mine1 || e.loaded > PACK.size) { try { q?.abort?.(); } catch {} return no('stopped'); } aiSay(`AI ${Math.round(100 * e.loaded / PACK.size)}%`); },
      onload: a => a.status === 200 && a.response ? ok(a.response) : no('no file, ' + a.status), onerror: () => no('no connection'), ontimeout: () => no('too slow'), onabort: () => no('stopped') });
  });
  // only the exact file that this version was made with is ever opened or run
  const aiOpen = async buf => {
    if (buf.byteLength !== PACK.size || !crypto.subtle) throw crypto.subtle ? 'wrong file' : 'only on https pages';
    const sum = [...new Uint8Array(await crypto.subtle.digest('SHA-256', buf))].map(b => b.toString(16).padStart(2, '0')).join(''); if (sum !== PACK.hash) throw 'wrong file';
    const raw = await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), n = new DataView(raw).getUint32(0, true), say = (a, b) => new TextDecoder().decode(new Uint8Array(raw, a, b));
    const part = {}; for (const [name, a, len] of JSON.parse(say(4, n))) part[name] = [4 + n + a, len];
    return { code: say(...part.worker), rows: JSON.parse(say(...part.rows)), bytes: k => raw.slice(part[k][0], part[k][0] + part[k][1]) };
  };
  // one copy of the AI: in the background, or on the page itself where the site's rules don't allow that
  const aiCopy = async (p, main) => {
    let send, end = () => {};
    if (main) { const box = {}; new Function('self', p.code)(box); send = m => box.__swipeTagger(m); }
    else {
      const u = URL.createObjectURL(new Blob([p.code], { type: 'text/javascript' })), w = new Worker(u), wait1 = new Map(); let n = 0;
      const fail = e => { for (const [, f] of wait1) f({ err: String(e?.message || 'blocked') }); wait1.clear(); };
      w.onmessage = e => { const f = wait1.get(e.data.id); wait1.delete(e.data.id); f?.(e.data); }; w.onerror = e => { e.preventDefault?.(); fail(e); };
      send = (m, move = []) => new Promise(done => { m.id = ++n; wait1.set(n, done); w.postMessage(m, move); setTimeout(() => { if (wait1.delete(m.id)) done({ err: 'no answer' }); }, 30000); }); end = () => { w.terminate(); URL.revokeObjectURL(u); fail(); };
    }
    // 512 more rows, each asking for one number of the picture's own code
    const words1 = new Float32Array(p.bytes('vectors')), D = words1.length / p.rows.length, wide = new Float32Array(words1.length + D * D); wide.set(words1); for (let i = 0; i < D; i++) wide[words1.length + i * D + i] = 1;
    const load = { wasm: p.bytes('wasm'), model: p.bytes('model'), vectors: wide.buffer, meta: [...p.rows.map(x => [x[0], x[1]]), ...Array(D).fill([0, 1])] }, a = await send({ load }, [load.wasm, load.model, load.vectors]);
    if (a.err) { end(); throw a.err; } return { send, end, busy: false };
  };
  const aiStart = async () => {
    if (ai || !prefs.ai || !on) return; const me = ai = { copies: [], ms: [], best: 0, rest: 0, done: 0, main: false, ready: false };
    try {
      const p = await aiOpen(await aiGet(me)); if (ai !== me) return; aiSay('AI starting');
      try { me.copies.push(await aiCopy(p)); } catch { if (ai !== me) return; while (Date.now() - touched0 < 1000 || moving || g) { await wait(200); if (ai !== me) return; } me.main = true; me.copies.push(await aiCopy(p, true)); }
      if (ai !== me) { me.copies.forEach(c => c.end()); return; }
      me.rows = p.rows; me.ids = p.rows.map(x => lexicon().all.get(keyed(x[3]))); for (const [i, x] of p.rows.entries()) if (x[4] && me.ids[i] !== undefined) aiGroups.set(x[4], (aiGroups.get(x[4]) || new Set()).add(me.ids[i])); me.ready = true; aiSay('AI on'); aiNext();
      if (!me.main) aiCopy(p).then(c => { if (ai === me) { me.copies.push(c); aiNext(); } else c.end(); }).catch(() => {}); // the second one shares the queue
    } catch (e) { if (ai !== me) return; me.why = String(e?.message || e); aiSay('AI off here'); if (at >= 0 && me.why !== 'stopped') toast(`AI tags didn’t start: ${me.why}`); }
  };
  const aiStop = () => { clearTimeout(aiWait); aiWait = 0; ai?.copies.forEach(c => c.end()); ai = null; aiSay(''); };
  const aiLater = ms => { clearTimeout(aiWait); aiWait = setTimeout(aiNext, ms); };
  const ofPost = it => it?.of || it;
  // the post on screen, the next three, and then, when that is chosen, the rest of the list
  const aiPick = () => {
    const ok = it => it && it.key && (it.ai === undefined || ownWants(it)) && !banned(it) && aiPics(it).length;
    if (at >= 0) for (let i = at; i < at + 4; i++) if (ok(ofPost(list[i]))) return ofPost(list[i]);
    if (prefs.ai < 2) return null;
    return list.map(ofPost).find(ok) || (asked ? items.find(ok) : null);
  };
  // the post on screen has its big picture loaded already, and that one gives the best tags. The others use their preview
  const aiPics = it => [...new Set([at >= 0 && ofPost(list[at]) === it ? '' : it.low, it.kind === 'photo' ? it.src : it.poster, it.low])].filter(u => u && /^(https?:|data:image\/|blob:)/.test(u) && !/\.svg([?#]|$)/i.test(u) && !(aiBlind.get(host(u)) > 2));
  const aiNext = () => {
    if (!ai?.ready || !on) return;
    if (document.hidden) return aiLater(3000);
    const now1 = Date.now(), calm1 = now1 - touched0; if (now1 < ai.rest) return aiLater(ai.rest - now1);
    if (moving || g || ai.main && calm1 < 1000) return aiLater(250);
    const most = ai.main || ai.one || calm1 < 1500 ? 1 : 2, free1 = ai.copies.find(c => !c.busy); if (!free1 || ai.copies.filter(c => c.busy).length >= most) return;
    const it = aiPick(); if (!it) return aiLater(1200);
    const was = it.ai; it.ai = null; it.code0 = 1; free1.busy = true; const me = ai;
    aiTake(it, free1, me).catch(() => {}).then(() => { if (was) it.ai ||= was; free1.busy = false; if (ai === me) aiLater(me.main ? 60 : 0); });
    if (most > 1) aiNext();
  };
  // its pixels, small. A picture from another site is asked for without cookies, the way that site allows, or it stays unread
  const aiPixels = async it => {
    for (const u of aiPics(it)) {
      const far = /^http/.test(u) && new URL(u).origin !== location.origin; let m = null;
      if (far && aiMay(u)) { const a = await aiFar(u); if (a) m = await createImageBitmap(a).catch(() => null); }
      else if (far && PRIVATE) continue; // the other way would tell that server which page asks
      else { const e = new Image(); if (far) e.crossOrigin = 'anonymous'; e.decoding = 'async'; e.src = u; m = await e.decode().then(() => e, () => null); }
      const w = m?.naturalWidth || m?.width, k = m?.naturalHeight || m?.height; if (!w) { if (far) aiBlind.set(host(u), (aiBlind.get(host(u)) || 0) + 1); continue; }
      if (Math.min(w, k) < 100 && u !== aiPics(it).at(-1)) continue; // too small to see much
      try { const px = await aiSquare(m, w, k), colors = aiColors(m); if (far) aiBlind.set(host(u), 0); return { px, colors }; } catch {} finally { m.close?.(); }
    }
    return null;
  };
  const aiMay = u => safeAddr(u) && (AI_READS.includes(host(u)) || !!mainOf(host(u)));
  const aiFar = u => new Promise(done => { const q = GM_xmlhttpRequest({ method: 'GET', url: u, anonymous: true, responseType: 'blob', timeout: 20000, onprogress: e => { if (e.loaded > 8e6) { try { q?.abort?.(); } catch {} done(null); } }, onload: a => done(a.status === 200 && a.response?.size < 8e6 && /^image\/(?!svg)/.test(a.response.type || 'image/') && aiMay(a.finalUrl || u) ? a.response : null), onerror: () => done(null), ontimeout: () => done(null), onabort: () => done(null) }); });
  // the same steps as when the cutoffs were measured: the short side to 224, then the middle
  const aiSquare = async (m, w, k) => {
    const N = 224, s = N / Math.min(w, k), W = Math.max(N, Math.round(w * s)), K = Math.max(N, Math.round(k * s)), b = await createImageBitmap(m, { resizeWidth: W, resizeHeight: K, resizeQuality: 'high' });
    const c = document.createElement('canvas'); c.width = c.height = N; const d = c.getContext('2d', { willReadFrequently: true }); d.fillStyle = '#fff'; d.fillRect(0, 0, N, N); d.drawImage(b, -(W - N >> 1), -(K - N >> 1)); b.close(); return d.getImageData(0, 0, N, N).data.buffer;
  };
  // the main colour comes from the pixels, not from the AI: at least 60% of a small copy has to fit
  const aiColors = m => {
    const N = 56, c = document.createElement('canvas'); c.width = c.height = N; const d = c.getContext('2d', { willReadFrequently: true }); d.imageSmoothingQuality = 'high'; d.fillStyle = '#fff'; d.fillRect(0, 0, N, N); d.drawImage(m, 0, 0, N, N);
    const px = d.getImageData(0, 0, N, N).data, n = {}, spread = [], hit = k => { n[k] = (n[k] || 0) + 1; };
    for (let i = 0; i < px.length; i += 4) {
      const r = px[i] / 255, g1 = px[i + 1] / 255, b = px[i + 2] / 255, v = Math.max(r, g1, b), q = v - Math.min(r, g1, b), s = v ? q / v : 0, h1 = !q ? 0 : 60 * (v === r ? ((g1 - b) / q + 6) % 6 : v === g1 ? (b - r) / q + 2 : (r - g1) / q + 4), on1 = (a, z) => a > z ? h1 >= a || h1 <= z : h1 >= a && h1 <= z;
      spread.push(q); if (v < .16) hit('black'); if (v > .88 && s < .1) hit('white'); if (!(q > .12 && s > .25 && v > .2)) continue;
      if (on1(345, 12) && s > .45) hit('red'); if (on1(70, 165)) hit('green'); if (on1(185, 255)) hit('blue'); if (on1(10, 45) && v < .62 && s > .3) hit('brown');
      if (on1(15, 42) && v > .7 && s > .5) hit('orange'); if (on1(44, 68) && v > .6 && s > .4) hit('yellow'); if (on1(260, 300)) hit('purple'); if (on1(300, 345) || on1(350, 5) && s >= .3 && s <= .5 && v > .75) hit('pink');
    }
    const out = new Set(Object.keys(n).filter(k => n[k] >= .6 * N * N).map(k => 'Mostly ' + k)); if (spread.sort((a, b) => a - b)[Math.floor(.98 * spread.length)] < .024) out.add('Black and white'); return out;
  };
  const aiTake = async (it, copy, me) => {
    const seen1 = await aiPixels(it); if (ai !== me || !seen1) return; const { px, colors } = seen1;
    const a = await copy.send({ px }, [px]); if (ai !== me) return; if (a.err) { if ((me.bad = (me.bad || 0) + 1) > 3) { aiStop(); aiSay('AI off here'); } return; }
    // a warm phone slows down: then one copy, and after that a minute's rest
    me.ms.push(a.ms); if (me.ms.length > 6) me.ms.shift(); const now1 = me.ms.reduce((x, y) => x + y, 0) / me.ms.length; if (me.ms.length > 5) { me.best = me.best ? Math.min(me.best, now1) : now1; if (now1 > 2 * me.best) { if (me.one) me.rest = Date.now() + 60000; me.one = true; me.ms = []; } }
    me.done++; aiRead(it, a.scores, me, colors); if (it.ai && !it.ai.young) ownSeen(it, a.scores.subarray(me.rows.length));
  };
  // the tags are written down for saved posts only. A post saved before gets them too, once the AI has seen it; the page can't tell
  const aiKeep = it => {
    const k = it.key.slice(0, 4000), mine = s => oneSave(s, k, it.site); if (!saved.some(mine)) return; recall(); const had = saved.find(mine); if (!had) return;
    const no = aiNamed(had.aiNo, 40).map(x => x[0]), all = [...new Set([...no, ...(it.aiNo || [])])].slice(0, 40); // another tab may have added some
    if (PRIVATE) it.aiNo = all; if (had.aiTags && all.length === no.length) return; resave(l => l.map(s => mine(s) ? { ...s, ...aiStored(it, all) } : s));
  };
  // what is written with a saved post: the sure tags, the maybes, and the ones that were called wrong
  const aiStored = (it, no = it.aiNo || []) => { const left = l => l.filter(x => !no.includes(x[0]) && !aiNot(it, x)).map(x => x[0]); return !it.ai?.sure || it.ai.young ? {} : { aiTags: left(it.ai.sure.filter(aiFits)), aiMaybe: left([...it.ai.sure.filter(x => !aiFits(x)), ...it.ai.may]).slice(0, 20), ...(no.length ? { aiNo: no } : {}) }; };
  const aiNamed = (l, most = 20) => (Array.isArray(l) ? l : []).filter(t => typeof t === 'string').slice(0, most).map(t => [t, lexicon().all.get(keyed(t)), '']);
  const FIELDS = new Set('key kind src poster link text site tags adult gif board folders fo aiTags aiMaybe aiNo at ch'.split(' '));
  const aiBack = it => { for (const k of Object.keys(it)) if (!FIELDS.has(k)) delete it[k]; if (Array.isArray(it.aiTags)) { it.aiNo = aiNamed(it.aiNo, 40).map(x => x[0]); it.ai = { sure: aiNamed(it.aiTags), may: aiNamed(it.aiMaybe), young: false }; } return it; };
  // the tags of a group rule each other out: when the site's own words name another one of it, the AI was wrong
  let aiGroups = new Map(); const wrong0 = new Map(); // the second one: tags called wrong in this tab, by picture and site
  const aiHolds = (it, id, loose) => { const a = it.ai; if (!a?.sure) return false; const f = facts(it), fits = x => x[1] === id && !aiNot(it, x, f); return a.sure.some(x => fits(x) && aiFits(x)) || !!loose && (a.may.some(fits) || a.sure.some(fits)); };
  const blocked0 = new Map(), aiBlocked = (it, t) => { if (!it.adult || !stops()) return !!it.adult; if (!blocked0.has(t)) blocked0.set(t, barred(t)); return blocked0.get(t); };
  const aiNot = (it, x, f = facts(it)) => aiBlocked(it, x[0]) || !!it.aiNo?.includes(x[0]) || !!x[2] && !f.ids.has(x[1]) && [...(aiGroups.get(x[2]) || [])].some(i => i !== x[1] && f.ids.has(i));
  const aiNames = it => { if (!it.ai?.sure || it.ai.young) return []; const groups = new Set(); return it.ai.sure.filter(x => aiFits(x) && !aiNot(it, x) && !(x[2] && groups.has(x[2])) && (groups.add(x[2]), true)).map(x => x[0]).slice(0, 6); };
  const aiWrong = (it, t) => { const no = it.aiNo = [...new Set([...(it.aiNo || []), t])].slice(0, 40); wrong0.set(it.key + ' ' + it.site, no); it.hit = null; aiStrict(t); aiKeep(it); aiShow(it); };
  const HERE1 = location.hostname.replace(/^www\./, ''), STEP = .5; // one step: half a spread above the tested line
  let strict0 = store.get('strict', {}); if (!strict0 || typeof strict0 !== 'object' || Array.isArray(strict0)) strict0 = {};
  const strictOf = () => !PRIVATE && MENU && Object.hasOwn(strict0, HERE1) && strict0[HERE1] || {};
  const times = t => { const o = strictOf(); return Object.hasOwn(o, t) && +o[t] || 0; };
  const aiFits = x => !(Math.min(3, Math.floor(times(x[0]) / 3)) * STEP > x[3]); // x[3]: how far over its line the picture was
  const aiStrict = t => {
    if (PRIVATE || !MENU) return; const all = store.get('strict', null, true); if (!all) return; // unreadable: leave it alone
    const { [HERE1]: old, ...rest } = Array.isArray(all) ? {} : all, mine = old && typeof old === 'object' ? { ...old } : {};
    if (!Object.hasOwn(mine, t) && Object.keys(mine).length > 199) return; mine[t] = Math.min(9, (+mine[t] || 0) + 1);
    strict0 = Object.fromEntries([...Object.entries(rest).slice(-199), [HERE1, mine]]); store.set('strict', strict0);
    if (mine[t] % 3 === 0) { for (const i of items) if (i.ai?.sure) i.hit = null; toast(`Got it. The AI is now stricter with ${t} on this site`); }
  };
  const YOUNG = { baby: 2.73, child: 3.39 }; // the levels at which the AI is trusted to have seen a small child
  const aiRead = (it, scores, me, colors = new Set()) => {
    const young = me.rows.some((x, i) => scores[i] >= YOUNG[x[3].toLowerCase()]), sure = [], may = [];
    me.rows.forEach((x, i) => {
      const line = x[8] === 'pixels' ? null : x[2], one = [x[3], me.ids[i], x[4], line === null ? 0 : scores[i] - line]; if (x[8] === 'pixels' ? !colors.has(x[3]) : !(scores[i] >= Math.min(line, x[7] ?? line))) return;
      x[5] === 'sure' && (line === null || scores[i] >= line) ? sure.push([line === null ? -1 : scores[i] - line, one]) : may.push([line === null ? -1 : scores[i] - line, one]);
    });
    const best = l => l.sort((a, b) => b[0] - a[0]).slice(0, 20).map(x => x[1]);
    it.ai = { sure: best(sure), may: best(may), young }; it.aiNo = wrong0.get(it.key + ' ' + it.site) || (PRIVATE ? aiNamed(saved.find(s => oneSave(s, it.key.slice(0, 4000), it.site))?.aiNo, 40).map(x => x[0]) : []); it.hit = null;
    if (it.adult && young) { if (it.new1) { const k = it.new1; it.new1 = ''; for (const id of undo0?.k === k ? undo0.made : []) editBin(id, null); undoOff(); recall(); resave(all => all.filter(s => !oneSave(s, k, it.site))); } return void expel(it); }
    aiKeep(it); // on a post that its site marks as adult, a child in the picture means it is left out, as with the words
    if (at >= 0 && ofPost(list[at]) === it) aiShow(it);
    maybeSoon(); if (asked && at < 0) { if (matches(it)) { if (!list.includes(it) && items.indexOf(it) < poured) { add(it); show(); } } else if (list.includes(it) && ui.reel.hidden) unlist(it); }
  };
  // a tap on one of these asks if it's wrong, and a second tap takes it off this post
  const aiLine = it0 => {
    const it = ofPost(it0), names = aiNames(it); if (!names.length) return [];
    return [h('small', { className: 'tags seen' }, icon('eye'), ...names.map(t => { const b = drawn('button', t, { onclick: () => { if (b.dataset.sure) return aiWrong(it, t); b.dataset.sure = 1; b.dataset.t = `${t}: wrong? Tap again`; b.setAttribute('aria-label', b.dataset.t); setTimeout(() => { delete b.dataset.sure; b.dataset.t = t; b.setAttribute('aria-label', t); }, 4000); } }); return b; }))];
  };
  const aiShow = it => { const old = ui.info.querySelector('.seen'), now1 = aiLine(it)[0]; old ? now1 ? old.replaceWith(now1) : old.remove() : now1 && ui.info.append(now1); };
  // what is less certain, by the AI's lower line or one wrong letter, waits behind a button
  let maybe0 = 0;
  const maybeSoon = () => { if (!maybe0) maybe0 = setTimeout(() => { maybe0 = 0; maybeNow(); }, 700); };
  const maybeNow = () => {
    if (!on || !ui) return; if (!asked || filter === 'saved') { ui.maybe.hidden = true; return; }
    const wide1 = { ...asked, loose: true }, more1 = asked.loose ? 1 : items.filter(it => (filter === 'all' || filter === sortFor(it)) && (!shelf0 || inBin(it, shelf0)) && !banned(it) && !answers(it, { ...asked, loose: false }) && answers(it, wide1)).length;
    ui.maybe.hidden = !more1; ui.maybe.textContent = asked.loose ? 'Hide maybes' : `Show ${more1} ${more1 === 1 ? 'maybe' : 'maybes'}`;
  };
  const AI_SAYS = ['off', 'the post you watch and the next three', 'every post on the page'];
  const aiSet = n => { prefs.ai = n; savePrefs(true); aiStop(); for (const it of items) if (!it.ai) delete it.ai; if (on) { toast(`AI tags: ${AI_SAYS[n]}`); aiSay('AI ' + (n ? 'starting' : 'off')); aiStart(); } };

  // ---------- own tags
  // where a page could swap the browser's locks for its own, nothing is locked or taught
  const apart = () => MENU && !!globalThis.crypto?.subtle && typeof unsafeWindow === 'object' && unsafeWindow !== window && typeof GM_info === 'object' && (['js', 'dom'].includes(GM_info?.sandboxMode) || GM_info?.injectInto === 'content');
  const b64 = u => { let s = ''; for (const b of new Uint8Array(u)) s += String.fromCharCode(b); return btoa(s); }, un64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const txt = s => new TextEncoder().encode(s), rnd = n => crypto.getRandomValues(new Uint8Array(n)), EC = { name: 'ECDH', namedCurve: 'P-256' }, ROUNDS = 600000;
  // two key pairs make one key, used once. Both open keys and the purpose are part of it
  const mixed = async (priv, pub, a, b, what) => {
    const s = crypto.subtle, k = await s.importKey('raw', await s.deriveBits({ name: 'ECDH', public: pub }, priv, 256), 'HKDF', false, ['deriveKey']);
    return s.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: new Uint8Array([...txt(`swipe-view own 1|${what}|`), ...a, ...b]) }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  };
  const openKey = raw => crypto.subtle.importKey('raw', raw, EC, false, []);
  // anyone with the open key can lock something, only the secret key opens it again
  const seal = async (open, bytes, what) => {
    const s = crypto.subtle, me = await s.generateKey(EC, false, ['deriveBits']), e = new Uint8Array(await s.exportKey('raw', me.publicKey)), iv = rnd(12);
    return [e, iv, await s.encrypt({ name: 'AES-GCM', iv }, await mixed(me.privateKey, await openKey(open), e, open, what), bytes)].map(b64).join('.');
  };
  const unseal = async (priv, open, text, what) => { const [e, iv, c] = text.split('.').map(un64); return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, await mixed(priv, await openKey(e), e, open, what), c)); };
  const selfKey = async (priv, open, what) => mixed(priv, await openKey(open), open, open, what + '|own'); // needs the secret key for locking too
  const sealOwn = async (priv, open, bytes, what) => { const iv = rnd(12); return ['own', b64(iv), b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await selfKey(priv, open, what), bytes))].join('.'); };
  const unsealOwn = async (priv, open, text, what) => { const [way, iv, c] = text.split('.'); if (way !== 'own') throw 0; return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: un64(iv) }, await selfKey(priv, open, what), un64(c))); };
  const passKey = async (pass, salt, rounds) => crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: rounds }, await crypto.subtle.importKey('raw', txt(pass.normalize('NFKC').trim().replace(/\s+/g, ' ')), 'PBKDF2', false, ['deriveKey']), { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  const lockUp = async (pass, pkcs8, open) => { const salt = rnd(16), iv = rnd(12); return { v: 1, open: b64(open), salt: b64(salt), rounds: ROUNDS, iv: b64(iv), key: b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: open }, await passKey(pass, salt, ROUNDS), pkcs8)) }; };
  const lockOpen = async pass => { const t = teach(); return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: un64(t.iv), additionalData: un64(t.open) }, await passKey(pass, un64(t.salt), Math.min(5e6, Math.max(1e5, +t.rounds))), un64(t.key))); };
  const teach = () => { const t = store.get('teach', null); return t && t.v === 1 && t.open && t.key ? t : null; };
  const readObj = k => { const v = store.get(k, null, true); return v === null ? null : Array.isArray(v) ? {} : v; }; // null: unreadable, so it is left alone
  const MOSTOWN = 100, MOSTEX = 60, MOSTCODES = 2000, MOSTLOOSE = 200;
  // own: only on the private page, only while unlocked, only in this tab's memory
  let own = null, ownQ = Promise.resolve();
  const oneOf = it => it.key.slice(0, 4000) + ' ' + it.site;
  const hashOf = async it => b64((await crypto.subtle.digest('SHA-256', txt(oneOf(it)))).slice(0, 16));
  const ownTags = () => { const o = readObj('own'); return (Array.isArray(o?.tags) ? o.tags : []).filter(f => f && typeof f.id === 'string').slice(0, MOSTOWN).map(f => ({ id: f.id, sym: Object.hasOwn(SYMS, f.sym) ? f.sym : 'circle', hue: Object.hasOwn(HUES, f.hue) ? f.hue : 'blue', ch: +f.ch || 0 })); };
  const codeOf = part => { let m = 0; for (const v of part) m = Math.max(m, Math.abs(v)); return Int8Array.from(part, v => Math.round(v * 127 / (m || 1))); };
  const unit = c => { let n = 0; for (const v of c) n += v * v; n = Math.sqrt(n) || 1; return Float32Array.from(c, v => v / n); };
  // ---- picture codes of saved posts, so that own tags can be worked out later without fetching the pictures again
  const ownSeen = (it, part) => { if (it.adult || part.length !== 512 || !teach() || !apart()) return; it.code = codeOf(part); if (isSaved(it)) ownKeep(it); if (!PRIVATE) { ownNear(); if (at >= 0 && ofPost(list[at]) === it) ownShow(it); } };
  const ownWants = it => PRIVATE && !!own && !it.code0 && !it.adult && !own.codes.has(own.h.get(oneOf(it)));
  const ownKeep = it => {
    const c = it.code, t = c && !it.adult && teach(); if (!t) return;
    ownQ = ownQ.then(async () => {
      const k = await hashOf(it), s = await seal(un64(t.open), c, 'code ' + k), all = readObj('codes'); if (!all || !isSaved(it) || it.adult || teach()?.open !== t.open) return;
      const loose = all.loose || {}; if (Object.keys(loose).length >= MOSTCODES) return; store.set('codes', { ...all, loose: { ...loose, [k]: s } });
      if (own) { own.codes.set(k, unit(c)); own.h.set(oneOf(it), k); ownFresh(); }
    }).catch(() => {});
  };
  const packed = (m, n) => { const out = new Uint8Array(m.size * (n + 16)); let i = 0; for (const [k, v] of m) { out.set(un64(k), i); let t = 0; for (const x of v) t = Math.max(t, Math.abs(x)); for (let j = 0; j < n; j++) out[i + 16 + j] = Math.round(v[j] * 127 / (t || 1)); i += n + 16; } return out; };
  const unpacked = (u, n) => { const m = new Map(); for (let i = 0; i + n + 16 <= u.length; i += n + 16) m.set(b64(u.slice(i, i + 16)), unit(new Int8Array(u.slice(i + 16, i + 16 + n).buffer))); return m; };
  const ownBoxed = o => { const s = JSON.stringify(o), u = txt(s), n = Math.ceil((u.length + 1) / 4096) * 4096, out = new Uint8Array(n).fill(32); out.set(u); return out; }; // the length says little
  const ownUnboxed = async (o, k, none) => o[k] ? JSON.parse(new TextDecoder().decode(await unseal(own.priv, own.open, o[k], k))) : none;
  const ownLoad = async o => { own.box = { names: {}, adult: [], on: {}, off: {}, when: {}, gone: {}, ...await ownUnboxed(o, 'box', {}) }; own.taught = await ownUnboxed(o, 'taught', []); own.raw = [o.box, o.taught]; };
  const ownUnlock = async pass => {
    let pkcs8; try { pkcs8 = await lockOpen(pass); } catch { return false; }
    const t = teach(), priv = await crypto.subtle.importKey('pkcs8', pkcs8, EC, false, ['deriveBits']); pkcs8.fill(0);
    own = { priv, open: un64(t.open), h: new Map(), codes: new Map(), learned: new Map(), at: Date.now(), hand: Date.now() }; const me = own;
    try {
      const o = readObj('own'), c = readObj('codes'); if (!o || !c) throw 0; await ownLoad(o);
      for (const s of saved) own.h.set(oneOf(s), await hashOf(s)); if (own !== me) return false;
      const live = new Set(saved.filter(s => !s.adult && !banned(s)).map(s => own.h.get(oneOf(s))));
      if (c.pack) for (const [k, v] of unpacked(await unseal(priv, own.open, c.pack, 'pack'), 512)) if (live.has(k)) own.codes.set(k, v);
      const seen1 = Object.entries(c.loose || {}); for (const [k, s] of seen1) if (live.has(k)) try { own.codes.set(k, unit(new Int8Array((await unseal(priv, own.open, s, 'code ' + k)).buffer))); } catch {}
      if (own !== me) return false;
      if (seen1.length) { const pack = await seal(own.open, packed(own.codes, 512), 'pack'), now1 = readObj('codes'); if (now1 && now1.pack === c.pack) { const loose = { ...now1.loose }; for (const [k, s] of seen1) if (loose[k] === s) delete loose[k]; store.set('codes', { pack, loose }); } }
    } catch { if (own === me) own = null; return null; }
    ownFresh(); deskOpen(); return true;
  };
  const ownMore = async () => { const me = own; if (!me) return; for (const s of [...saved]) if (!me.h.has(oneOf(s))) me.h.set(oneOf(s), await hashOf(s)); const c = readObj('codes'); for (const [k, s] of Object.entries(c?.loose || {})) if (!me.codes.has(k)) try { me.codes.set(k, unit(new Int8Array((await unseal(me.priv, me.open, s, 'code ' + k)).buffer))); } catch {} if (own === me) ownFresh(); };
  // ---- one file with everything, locked with the same passcode
  const newer = (a, b) => (+a?.ch || +a?.at || 0) >= (+b?.ch || +b?.at || 0) ? a : b, most = (a = {}, b = {}) => { const o = Object.create(null); for (const x of [a, b]) for (const [k, t] of Object.entries(x || {})) if (+t > 0) o[k] = Math.max(o[k] || 0, Math.min(+t, Date.now())); return { ...o }; };
  const str = (v, n) => typeof v === 'string' ? v.slice(0, n) : '', strs = (l, n, m) => (Array.isArray(l) ? l : []).filter(x => typeof x === 'string').slice(0, n).map(x => x.slice(0, m)), num = v => Math.min(Date.now(), Math.max(0, +v || 0)); // a time that is still to come would win for ever
  // only fields that this version knows, in the shape it expects. What a later version adds is kept as it is
  const cleanPost = s => s && typeof s.key === 'string' && typeof s.site === 'string' && ['photo', 'gif', 'video', 'embed'].includes(s.kind) ? { ...s, key: s.key.slice(0, 4000), site: str(s.site, 300), src: web(s.src), poster: web(s.poster), link: web(s.link), text: str(s.text, 5000), tags: strs(s.tags, 60, 200), at: num(s.at), ...(s.ch ? { ch: num(s.ch) } : {}), ...(s.folders ? { folders: strs(s.folders, 100, 60) } : {}), ...(s.fo && typeof s.fo === 'object' ? { fo: Object.fromEntries(Object.entries(s.fo).filter(([f, t]) => /^[a-z0-9]+$/i.test(f) && +t).slice(0, 200).map(([f, t]) => [f, Math.sign(t) * num(Math.abs(t))])) } : {}), ...(s.adult ? { adult: true } : {}) } : null;
  // the same post from both: the newest is the base, but each folder counts by its own last change, and a tag called wrong on either stays wrong
  const joined = gs => (a, b) => { const n = newer(a, b), g = gs[markOf(n.key + ' ' + n.site)] || 0, fo = {}; for (const x of [a, b]) for (const [f, t] of [...(x.folders || []).filter(f => !x.fo?.[f]).map(f => [f, 1]), ...Object.entries(x.fo || {})]) if (Math.abs(t) > Math.abs(fo[f] || 0) && (t === 1 || Math.abs(t) > g)) fo[f] = t; const l = Object.keys(fo).filter(f => fo[f] > 0), no = [...new Set([...strs(a.aiNo, 40, 60), ...strs(b.aiNo, 40, 60)])].slice(0, 40), { folders, ...rest } = n; return { ...rest, ...(a.adult || b.adult ? { adult: true } : {}), ...(l.length ? { folders: l } : {}), ...(Object.keys(fo).length ? { fo } : {}), ...(no.length ? { aiNo: no } : {}), ...(Array.isArray(n.aiTags) ? { aiTags: n.aiTags.filter(t => !no.includes(t)) } : {}) }; };
  const both = (mine, theirs, id, gone, mark = id, join = newer) => { const m = new Map(); for (const x of [...mine, ...theirs]) { const k = id(x); m.set(k, m.has(k) ? join(m.get(k), x) : x); } return [...m.values()].filter(x => !(gone?.[mark(x)] >= (+x.ch || +x.at || 0))); };
  const ownDump = () => { const g = readObj('gone') || {}; recall(); return { saved, folders: binsRaw() || [], gone: g, tags: ownTags(), box: own.box, taught: own.taught, codes: b64(packed(own.codes, 512)), strict: readObj('strict') || {} }; };
  // adds what is new, takes away what was removed on the other device, and never throws the list away: a file without posts removes nothing
  const ownMerge = async p => {
    if (!own || !p || typeof p !== 'object') throw 0; const g = readObj('gone'), all = store.get('saved', null, true), fold1 = binsRaw(), st = readObj('strict'); if (!g || !all || !fold1 || !st) throw 0;
    const gs = most(g.saved, p.gone?.saved), gf = most(g.folders, p.gone?.folders), one = s => s.key + ' ' + s.site, list1 = both(all, (Array.isArray(p.saved) ? p.saved : []).map(cleanPost).filter(Boolean), one, gs, s => markOf(one(s)), joined(gs)).sort((a, b) => (b.at || 0) - (a.at || 0));
    const bins1 = both(fold1, (Array.isArray(p.folders) ? p.folders : []).filter(f => f && typeof f.id === 'string' && /^[a-z0-9]+$/i.test(f.id)).map(f => ({ ...f, name: str(f.name, 60), ch: num(f.ch || f.at) })), f => f.id, gf).slice(0, 5 * FOLDERS);
    if (!store.set('saved', list1) || !store.set('folders', bins1)) throw 0; store.set('gone', { ...g, saved: gs, folders: gf });
    const st1 = { ...st }; for (const [site, o] of Object.entries(p.strict || {}).slice(0, 200)) if (/^[\w.-]+$/.test(site) && o && typeof o === 'object') { const m = { ...(Object.hasOwn(st1, site) ? st1[site] : {}) }; for (const [t, n] of Object.entries(o).slice(0, 200)) m[t] = Math.min(9, Math.max(+m[t] || 0, +n || 0)); st1[site] = m; } store.set('strict', st1);
    const b = p.box && typeof p.box === 'object' ? p.box : {};
    const ok = await ownEdit(tags => {
      const x = own.box, gone = most(x.gone, b.gone), theirs = (Array.isArray(p.tags) ? p.tags : []).filter(f => f && typeof f.id === 'string' && typeof b.names?.[f.id] === 'string'), was = new Map(tags.map(f => [f.id, f])), out = both(tags, theirs.map(f => ({ id: f.id, sym: f.sym, hue: f.hue, ch: num(f.ch) })), f => f.id, gone).slice(0, MOSTOWN), live = new Set(out.map(f => f.id));
      for (const f of out) if (f !== was.get(f.id) && !nameBad(b.names[f.id])) x.names[f.id] = str(b.names[f.id], 60); for (const k in x.names) if (!live.has(k)) delete x.names[k];
      x.adult = both(x.adult, (Array.isArray(b.adult) ? b.adult : []).filter(a => a && typeof a.id === 'string' && !nameBad(a.name, true)).map(a => ({ id: a.id, name: str(a.name, 60), words: strs(a.words, 20, 60).filter(w => !nameBad(w, true)), ch: num(a.ch) })), a => a.id, gone).slice(0, MOSTOWN);
      for (const w of Object.keys(b.when || {})) if (num(b.when[w]) > (x.when[w] || 0)) { x.when[w] = num(b.when[w]); const [k, a] = w.split(' '); if (a) for (const o of ['on', 'off']) { const l = (x[o][k] || []).filter(i => i !== a); if (strs(b[o]?.[k], 100, 40).includes(a)) l.push(a); if (l.length) x[o][k] = l; else delete x[o][k]; } }
      own.taught = both(own.taught, (Array.isArray(p.taught) ? p.taught : []).filter(e => e && typeof e.t === 'string' && typeof e.h === 'string' && typeof e.y === 'boolean' && typeof e.c === 'string' && /^[A-Za-z0-9+/]{683}=$/.test(e.c)).map(e => ({ t: e.t, h: e.h, y: e.y, c: e.c, at: num(e.at) })), e => e.t + ' ' + e.h).filter(e => live.has(e.t) && !(gone[e.t + ' ' + e.h] > e.at));
      x.gone = gone; return out;
    }); if (!ok || !own) throw 0;
    recall(); for (const s of saved) if (!own.h.has(oneOf(s))) own.h.set(oneOf(s), await hashOf(s)); const live = new Set(saved.filter(s => !s.adult && !banned(s)).map(s => own.h.get(oneOf(s))));
    if (typeof p.codes === 'string') for (const [k, v] of unpacked(un64(p.codes), 512)) if (live.has(k) && !own.codes.has(k)) own.codes.set(k, v);
    const c = readObj('codes'); if (c) { const pack = await seal(own.open, packed(own.codes, 512), 'pack'); store.set('codes', { ...readObj('codes'), pack }); }
    items = saved.map(s => aiBack({ ...s })); shelf0 = ''; ownFresh(); if (at < 0) choose(filter);
  };
  const zip = async (u, way) => new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(way)).arrayBuffer());
  const ownFile = async () => { const t = teach(), z = await zip(txt(JSON.stringify(ownDump())), new CompressionStream('gzip')); return JSON.stringify({ format: 'swipe-view-backup', v: 1, at: Date.now(), lock: t, data: await sealOwn(own.priv, own.open, z, 'backup') }); };
  // opens it with this device's key, or, for a file from a device with another lock, with that one's passcode
  const ownRead = async (text, pass) => {
    const f = JSON.parse(text); if (f?.format !== 'swipe-view-backup' || !f.lock || typeof f.data !== 'string') throw 'That isn’t a Swipe view backup'; if (f.v !== 1) throw 'That file is from a newer Swipe view. Update this one first';
    const t = f.lock, open = un64(t.open); let priv = own && b64(own.open) === t.open ? own.priv : null;
    if (!priv) { if (!pass) return null; let k; try { k = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: un64(t.iv), additionalData: open }, await passKey(pass, un64(t.salt), Math.min(5e6, Math.max(1e5, +t.rounds))), un64(t.key))); } catch { throw 'That isn’t the passcode of this file'; } priv = await crypto.subtle.importKey('pkcs8', k, EC, false, ['deriveBits']); k.fill(0); }
    let z; try { z = await unsealOwn(priv, open, f.data, 'backup'); } catch { throw 'That file is damaged, or someone changed it'; } return { p: JSON.parse(new TextDecoder().decode(await zip(z, new DecompressionStream('gzip')))), lock: t };
  };
  const ownLock = () => { if (!own) return; deskShut(); own.codes.clear(); own.learned.clear(); own = null; for (const i of items) delete i.code; const was = shelf0[0] === ':'; if (ui && on) { ownClose?.(); if (was) { if (at >= 0) toGrid(true); shelf0 = ''; choose(filter); } ownFresh(); } else if (was) shelf0 = ''; };
  let ownClose = null;
  if (PRIVATE) { addEventListener('pagehide', ownLock); setInterval(() => { if (own && (Date.now() - Math.max(own.at, touched0) > 600000 || Date.now() - Math.max(own.hand, touched0) > 108e5)) ownLock(); }, 15000); for (const t of ['pointerdown', 'keydown', 'wheel']) addEventListener(t, () => { if (own) own.at = own.hand = Date.now(); }, { capture: true, passive: true }); }
  // one change at a time, on what is stored now. The locking comes first, so nothing that another tab adds meanwhile is lost
  const ownEdit = change => ownQ = ownQ.then(async () => {
    for (let n = 0; n < 5 && own; n++) {
      const o = readObj('own'); if (!o) break; if (o.box !== own.raw[0] || o.taught !== own.raw[1]) await ownLoad(o);
      const tags = change(ownTags()) || null, box = await seal(own.open, ownBoxed(own.box), 'box'), taught = await seal(own.open, ownBoxed(own.taught), 'taught'); if (!own) return;
      const now1 = readObj('own'); if (!now1) break; if (now1.box !== o.box || now1.taught !== o.taught) { own.raw = []; continue; }
      if (!store.set('own', { ...now1, ...(Array.isArray(tags) ? { tags } : {}), box, taught })) break; own.raw = [box, taught]; own.learned.clear(); ownFresh(); return true;
    }
    if (own) { own.raw = []; toast('This browser didn’t let me save it'); }
  }).catch(() => { if (own) { own.raw = []; toast('That didn’t get saved'); } });
  const ownFresh = () => { for (const i of items) i.hit = null; if (!on || !ui) return; if (own) own.learned.clear(); if (at >= 0) ownShow(ofPost(list[at])); if (PRIVATE) shelf0[0] === ':' && at < 0 ? choose(filter) : show(); };
  // ---- learning: the examples against everything else that is saved. It learns the scene, not the pose, and most far-out pose guesses were wrong in tests (ai-tagging/own-tags), so a guess is always a maybe
  const ownLearn = id => {
    if (own.learned.has(id)) return own.learned.get(id);
    const mine = own.taught.filter(x => x.t === id), vec = x => own.codes.get(x.h) || unit(new Int8Array(un64(x.c).buffer)), yes = mine.filter(x => x.y).map(vec), no = mine.filter(x => !x.y).map(vec), skip = new Set(mine.map(x => x.h)), rest = [...own.codes].filter(([k]) => !skip.has(k)).map(x => x[1]);
    const mean = l => { const m = new Float32Array(512); for (const v of l) for (let i = 0; i < 512; i++) m[i] += v[i] / l.length; return m; }, dot = (a, b) => { let s = 0; for (let i = 0; i < 512; i++) s += a[i] * b[i]; return s; }, mid = l => { const s = [...l].sort((a, b) => a - b); return s[s.length >> 1] || 0; };
    let f = null; const others = [...rest, ...no];
    if (yes.length >= 5 && others.length) {
      const a = mean(yes), b = mean(rest.length ? rest : no), c = no.length ? mean(no) : b, w = a.map((v, i) => v - (b[i] + c[i]) / 2), s = others.map(v => dot(v, w)), m = mid(s), far = 1.4826 * mid(s.map(x => Math.abs(x - m))) || 1e-6;
      const enough = others.length >= 30, half = (mid(yes.map(v => dot(v, w))) + m) / 2, ripe = enough && yes.length >= 8 && no.length >= 4;
      f = v => { const x = dot(v, w), z = (x - m) / far; return ripe && z >= 3 ? 2 : enough ? z >= 2 ? 1 : 0 : x > half ? 1 : 0; };
    }
    const out = { yes: yes.length, no: no.length, f }; own.learned.set(id, out); return out;
  };
  // 3: marked yes, 2: a stronger maybe, 1: maybe, 0: no idea, -1: marked no
  const ownSays = (it, id) => { if (!own || it.adult || banned(it)) return 0; const k = own.h.get(oneOf(it)), m = own.taught.find(x => x.t === id && x.h === k); if (m) return m.y ? 3 : -1; const c = own.codes.get(k), l = ownLearn(id); return c && l.f ? l.f(c) : 0; };
  const ownMark = async (it, id, y) => { // y: true, false, or null to take the mark off
    if (!own || it.adult) return; const k = own.h.get(oneOf(it)), c = own.codes.get(k); if (y !== null && !c) return toast(prefs.ai ? 'The AI hasn’t read this picture yet' : 'Turn on AI tags in the Tampermonkey menu first');
    if (y !== null && own.taught.filter(x => x.t === id && x.h !== k).length >= MOSTEX) return toast(`${MOSTEX} examples is the most for one tag. Take one off first`);
    await ownEdit(() => { own.taught = own.taught.filter(x => !(x.t === id && x.h === k)); own.box.gone[id + ' ' + k] = Date.now(); if (y !== null) { let t = 0; for (const v of c) t = Math.max(t, Math.abs(v)); own.taught.push({ t: id, h: k, y, at: Date.now(), c: b64(Int8Array.from(c, v => Math.round(v * 127 / t))) }); } });
  };
  // ---- adult tags: by hand or by the site's own words, only on posts that the site marks as adult. No picture is ever looked at for them
  const adultHas = (it, a) => { if (!own || !it.adult || banned(it)) return false; const k = own.h.get(oneOf(it)); if (own.box.on[k]?.includes(a.id)) return true; if (own.box.off[k]?.includes(a.id) || !a.words.length) return false; const f = ` ${keyed([it.text || '', it.body || '', ...(it.tags || [])].join(' | '))} `; return a.words.some(w => f.includes(` ${w} `)); };
  const adultMark = (it, a) => { const now1 = !adultHas(it, a), k = own.h.get(oneOf(it)); return ownEdit(() => { const { on: on1, off } = own.box; on1[k] = (on1[k] || []).filter(x => x !== a.id); off[k] = (off[k] || []).filter(x => x !== a.id); (now1 ? on1 : off)[k].push(a.id); own.box.when[k] = own.box.when[k + ' ' + a.id] = Date.now(); for (const o of [on1, off]) if (!o[k].length) delete o[k]; }); };
  const ownIn = (it, id) => !!own && (id[1] === 'a' ? own.box.adult.some(a => a.id === id.slice(2) && adultHas(it, a)) : id[1] === 'm' ? [1, 2].includes(ownSays(it, id.slice(2))) : ownSays(it, id.slice(2)) === 3);
  const ownShelves = () => own ? [...ownTags().flatMap(f => { const name = own.box.names[f.id] || binWord(f), a = { ...f, id: ':t' + f.id, name, own: 1 }, m = ':m' + f.id; return shelf0 === m || items.some(i => ownIn(i, m)) ? [a, { ...f, id: m, name: name + ', maybe', own: 1 }] : [a]; }), ...own.box.adult.map(a => ({ id: ':a' + a.id, sym: 'circle', hue: 'red', name: a.name, own: 1 }))] : [];
  const ownAsked = (it, q) => { const k = keyed(q.text); return !!k && (ownTags().some(f => keyed(own.box.names[f.id] || '') === k && ownSays(it, f.id) > (q.loose ? 0 : 2)) || own.box.adult.some(a => keyed(a.name) === k && adultHas(it, a))); };
  const ownLine = it0 => {
    const it = ofPost(it0); if (!PRIVATE) { if (it?.adult || !ownHere() || !ownTags().length) return []; setTimeout(ownNear); // a website gets symbols and colours, no names
      return [h('small', { className: 'tags own' }, ...ownTags().filter(f => it.ownIds?.includes(f.id)).map(f => { const b = h('button', { onclick: () => ownPick(it) }, badge1(f), h('span', { textContent: '?' })); b.setAttribute('aria-label', binWord(f) + ', maybe'); return b; }), h('button', { textContent: '+ My tags', onclick: () => ownPick(it) }))]; }
    if (!own || !it?.key) return []; const names = it.adult ? own.box.adult.filter(a => adultHas(it, a)).map(a => ({ sym: 'circle', hue: 'red', name: a.name })) : ownTags().filter(f => ownSays(it, f.id) > 0).map(f => ({ ...f, name: (own.box.names[f.id] || binWord(f)) + (ownSays(it, f.id) < 3 ? '?' : '') }));
    return [h('small', { className: 'tags own' }, ...names.map(f => h('button', { onclick: () => ownPost(it) }, badge1(f), h('span', { textContent: ' ' + f.name }))), h('button', { textContent: names.length ? '+' : '+ My tags', onclick: () => ownPost(it) }))];
  };
  const ownShow = it => { const old = ui.info.querySelector('.own'), now1 = ownLine(it)[0]; old ? now1 ? old.replaceWith(now1) : old.remove() : now1 && ui.info.append(now1); };
  // ---- the sheets
  const own_AGE = /\b(bab(y|ies)|child\w*|kids?|toddlers?|infants?|minors?|(pre)?teen\w*|underage\w*|young\w*|school\w*|lolis?|shotas?)\b/i, SEXY = /\b(nsfw|nud\w*|naked|sex\w*|porn\w*|topless|lewd\w*)\b/i;
  // a name: never an age word or a blocked one; for a tag that the AI learns, no adult word either
  const nameBad = (t, adult) => !t ? 'Give it a name' : !stops() ? 'The block list can’t be read right now' : own_AGE.test(t) || barred(t) ? 'That word can’t be used' : !adult && (/\b(boy|girl)s?\b/i.test(t) || SEXY.test(t) || parsed(t).parts.some(p => p.aid !== undefined)) ? 'The AI doesn’t learn that. Adult tags are put on by hand, in the list below' : '';
  const field = (type, placeholder, more = {}) => { const e = h('input', { type, className: 'words', placeholder, autocomplete: 'off', maxLength: 200, ...more }); e.setAttribute('aria-label', placeholder); return e; };
  const pill = (textContent, onclick, main) => h('button', { className: 'pill' + (main ? ' main' : ''), textContent, onclick }), para = textContent => h('p', { textContent });
  const twice = (label, ask1, go) => { let sure = false; return pill(label, e => { if (!sure) { sure = true; e.currentTarget.textContent = ask1; return; } go(); }); };
  const sheetOf1 = (label, view) => { if (shut) return; const root = h('div'), draw = v => { root.replaceChildren(...v(draw)); }; ui.hud.style.visibility = 'hidden'; panel(label, () => [root]); draw(view); ownClose = () => { ownClose = null; for (const e of root.querySelectorAll('input')) e.value = ''; shut?.(); }; };
  const someWords = () => { const all = [...lexicon().all.keys()].filter(w => /^[a-z]{4,8}$/.test(w) && !own_AGE.test(w) && !SEXY.test(w) && !barred(w)), pick = () => { const m = Math.floor(2 ** 32 / all.length) * all.length; for (;;) { const n = crypto.getRandomValues(new Uint32Array(1))[0]; if (n < m) return all[n % all.length]; } }; return [pick(), pick(), pick(), pick(), pick()].join(' '); };
  const passBad = (a, b) => a.trim().length < 8 ? 'Use at least 8 characters' : /^[\d\s]+$/.test(a) ? 'Not only digits, those are guessed quickly' : a !== b ? 'The two don’t match' : '';
  // the passcode is asked for with every post closed, so no other page's player can be there to take what is typed
  const ownSheet = id => { if (at >= 0) toGrid(true); for (const f of ui.wrap.querySelectorAll('iframe')) f.remove(); sheetOf1('My tags', !apart() ? () => [para('Your browser doesn’t keep Swipe view far enough apart from web pages for this.')] : !teach() ? firstView : !own ? lockView : id?.[1] === 'a' ? adultView(id.slice(2)) : id ? tagView(id.slice(2)) : listView); };
  const newPass = (label, done) => {
    const a = field('password', 'New passcode'), b = field('password', 'The same again'), say1 = para(''), tip = h('p'), four = () => { const w = someWords(); tip.textContent = `Five random words are strong and easy to keep, such as: ${w}`; };
    four(); return [tip, pill('Other words', four), a, b, say1, pill(label, async e => { const bad = passBad(a.value, b.value); if (bad) return void (say1.textContent = bad); const p = a.value, me = e.currentTarget; a.value = b.value = ''; me.disabled = true; say1.textContent = 'One moment'; try { await done(p); } catch { say1.textContent = 'That didn’t work. Nothing was changed'; me.disabled = false; } }, true)];
  };
  const firstView = draw => [para('Teach the AI your own tags with examples, and keep a list of adult tags that you put on yourself. A passcode locks what they are about.'), para('If you forget the passcode, these tags and lessons are gone for good. Your saved posts and folders stay. If Firefox offers to remember it, choose Never.'),
    ...newPass('Set the passcode', async p => {
      if (teach()) throw 0; const s = crypto.subtle, k = await s.generateKey(EC, true, ['deriveBits']), pkcs8 = new Uint8Array(await s.exportKey('pkcs8', k.privateKey)), t = await lockUp(p, pkcs8, new Uint8Array(await s.exportKey('raw', k.publicKey))); pkcs8.fill(0);
      if (!store.set('own', { tags: [] }) || !store.set('codes', {}) || !store.set('teach', t) || !await ownUnlock(p)) throw 0; draw(listView);
    }), pill('I have a backup from another device', () => draw(bringView))];
  const lockView = draw => {
    const a = field('password', 'Passcode'), say1 = para(''), go = async () => { const p = a.value; if (!p) return; a.value = ''; say1.textContent = 'One moment'; const ok = await ownUnlock(p); if (ok) return draw(listView); say1.textContent = ok === null ? 'Unlocked, but what is stored can’t be read' : 'That isn’t the passcode'; };
    a.addEventListener('keydown', e => { if (e.isTrusted && e.key === 'Enter') go(); });
    return [a, say1, pill('Unlock', go, true), twice('I forgot it', 'Tap again: your own tags and lessons are gone for good', () => { ownLock(); for (const k of ['own', 'codes']) store.set(k, {}); store.set('teach', null); draw(firstView); })];
  };
  const own_rowOf = (f, name, more, ...b) => h('div', { className: 'mine' }, badge1(f), h('span', {}, name, h('small', { textContent: more })), ...b);
  const listView = draw => [
    ...(n => n ? [pill(`${n} new ${n === 1 ? 'example' : 'examples'} from websites`, () => draw(newView), true)] : [])((readObj('own')?.loose || []).length),
    ...ownTags().map(f => { const l = ownLearn(f.id); return own_rowOf(f, own.box.names[f.id] || binWord(f), `${l.yes} yes, ${l.no} no` + (l.yes < 8 || l.no < 4 ? '. Guesses get better from 8 yes and 4 no' : ''), h('button', { textContent: 'Edit', onclick: () => draw(tagView(f.id)) })); }),
    para(ownTags().length ? 'Open a saved post and tap + to mark examples.' : 'Make a tag, then open saved posts and mark which ones fit. The AI looks for more like them.'), para('It finds pictures with a similar scene, and can’t tell poses apart. So its finds are only maybes, until you mark them Yes.'), pill('New tag for the AI', () => draw(tagView(null))),
    h('h4', { textContent: 'Adult tags, put on by you' }), para('Only for posts that their site marks as adult. The AI never guesses these.'),
    ...own.box.adult.map(a => own_rowOf({ sym: 'circle', hue: 'red' }, a.name, a.words.length ? 'Also by word: ' + a.words.join(', ') : 'By hand', h('button', { textContent: 'Edit', onclick: () => draw(adultView(a.id)) }))),
    pill('New adult tag', () => draw(adultView(null))), h('h4', { textContent: 'Phone and computer' }), para('One locked file with your saved posts, folders and tags. It opens with this passcode.'),
    pill('Save a backup file', async () => { try { const u = URL.createObjectURL(new Blob([await ownFile()], { type: 'application/octet-stream' })), a = h('a', { href: u, download: `swipe-view-${new Date().toLocaleDateString('sv')}.backup` }); ui.wrap.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); toast('Saved to your downloads'); } catch { toast('That didn’t work'); } }), pill('Bring in a backup file', () => draw(bringView)), pill('Lock now', () => ownLock()), pill('Change the passcode', () => draw(changeView))];
  // on a new device the file brings its lock along, so both end up with the same passcode
  const bringView = draw => {
    const a = field('password', 'Passcode of that file'), say1 = para(own ? 'Nothing here is lost: the file adds to it, and the newest change wins.' : 'Choose the file from your other device, then type its passcode.'), pick = h('input', { type: 'file', className: 'words' }); pick.setAttribute('aria-label', 'Backup file'); a.hidden = !!own;
    return [say1, pick, a, pill('Bring it in', async e => {
      const f = pick.files[0], me = e.currentTarget; if (!f) return void (say1.textContent = 'Choose the file first'); if (f.size > 1e8) return void (say1.textContent = 'That isn’t a Swipe view backup'); if (!own && !a.value) return void (say1.textContent = 'Type its passcode'); me.disabled = true; say1.textContent = 'One moment';
      try {
        const pass = a.value, x = await ownRead(await f.text(), pass); if (!x) { a.hidden = false; say1.textContent = 'That file has another passcode. Type it below'; me.disabled = false; return; }
        if (!own) { if (teach()) throw 'Unlock your tags here first'; if (!store.set('own', { tags: [] }) || !store.set('codes', {}) || !store.set('teach', x.lock) || !await ownUnlock(pass)) throw 0; }
        a.value = ''; const n = saved.length; await ownMerge(x.p); const m = saved.length - n; toast(m > 0 ? `${m} new ${m === 1 ? 'post' : 'posts'}` : 'Up to date'); draw(listView);
      } catch (err) { a.value = ''; say1.textContent = typeof err === 'string' ? err : 'That didn’t work. What was here is still here'; me.disabled = false; }
    }, true), pill('Back', () => draw(own ? listView : teach() ? lockView : firstView))];
  };
  const changeView = draw => { const old = field('password', 'Passcode now'); return [old, ...newPass('Change it', async p => { const k = await lockOpen(old.value); old.value = ''; const t = await lockUp(p, k, un64(teach().open)); k.fill(0); if (!store.set('teach', t)) throw 0; toast('Changed'); draw(listView); }), pill('Back', () => draw(listView))]; };
  const tagView = id => draw => {
    const f = ownTags().find(x => x.id === id) || { sym: 'star', hue: nextHue('star') }, name = field('text', 'Name', { value: own.box.names[id] || '', maxLength: 60 }), say1 = para(''), syms = h('div', { id: 'syms' }), hues = h('div', { id: 'hues' });
    const paint = () => { const b = (k, v, e) => { const x = h('button', { onclick: () => { f[k] = v; paint(); } }, e); x.setAttribute('aria-label', v); x.setAttribute('aria-pressed', f[k] === v); return x; }; syms.replaceChildren(...Object.keys(SYMS).map(s => b('sym', s, badge1({ sym: s, hue: f.hue })))); hues.replaceChildren(...Object.keys(HUES).map(c => b('hue', c, badge1({ sym: 'circle', hue: c })))); }; paint();
    return [name, syms, hues, say1, pill(id ? 'Save' : 'Make tag', async () => {
      const t = name.value.trim(), bad = nameBad(t); if (bad) return void (say1.textContent = bad); if (!id && ownTags().length >= MOSTOWN) return void (say1.textContent = `${MOSTOWN} tags is the most`); const me = id || b64(rnd(9));
      await ownEdit(all => { own.box.names[me] = t; const x = { id: me, sym: f.sym, hue: f.hue, ch: Date.now() }; return all.some(o => o.id === me) ? all.map(o => o.id === me ? x : o) : [...all, x]; }); if (own) draw(listView);
    }, true), ...(id ? [twice('Delete tag', 'Tap again to delete it and its examples', async () => { shelf0 = ''; await ownEdit(all => { delete own.box.names[id]; own.box.gone[id] = Date.now(); own.taught = own.taught.filter(x => x.t !== id); return all.filter(o => o.id !== id); }); if (own) draw(listView); })] : []), pill('Back', () => draw(listView))];
  };
  const adultView = id => draw => {
    const a = own.box.adult.find(x => x.id === id), name = field('text', 'Name', { value: a?.name || '', maxLength: 60 }), words = field('text', 'Add by itself when the site says (with commas)', { value: a?.words.join(', ') || '' }), say1 = para('');
    return [name, words, say1, pill(id ? 'Save' : 'Make tag', async () => {
      const t = name.value.trim(), w = [...new Set(words.value.split(',').map(keyed).filter(Boolean))].slice(0, 20), bad = nameBad(t, true) || w.map(x => nameBad(x, true)).find(Boolean); if (bad) return void (say1.textContent = bad); const me = id || b64(rnd(9));
      await ownEdit(() => { const x = { id: me, name: t, words: w, ch: Date.now() }; own.box.adult = id ? own.box.adult.map(o => o.id === id ? x : o) : [...own.box.adult, x].slice(0, MOSTOWN); }); if (own) draw(listView);
    }, true), ...(id ? [twice('Delete tag', 'Tap again to delete it', async () => { shelf0 = ''; await ownEdit(() => { own.box.gone[id] = Date.now(); own.box.adult = own.box.adult.filter(o => o.id !== id); for (const o of [own.box.on, own.box.off]) for (const k in o) { o[k] = o[k].filter(x => x !== id); if (!o[k].length) delete o[k]; } }); if (own) draw(listView); })] : []), pill('Back', () => draw(listView))];
  };
  // the tags of one post: yes and no for those the AI learns, on or off for adult ones
  // suggestions for an adult post come from words only: the site's own, and what was put on posts with similar ones. No picture code or AI tag is used
  const wordsOf = it => { const f = facts(it), names = LISTS.adult.split('\n'); return { ids: new Set([...[...f.ids].map(i => 'g' + i), ...[...(f.adult || [])].map(i => 'a' + i), ...tagsOf(it).map(keyed).filter(Boolean)]), say: [...tagsOf(it), ...[...(f.adult || [])].map(i => names[i].split('|')[0])] }; };
  const adultHints = it => {
    const me = wordsOf(it), all = own.box.adult, last = {}, score = new Map(all.map(a => [a.id, 0])), mine = new Set(all.map(a => keyed(a.name)));
    for (const o of items) { if (o === it || !o.adult || banned(o)) continue; const has = all.filter(a => adultHas(o, a)); if (!has.length) continue; const w = wordsOf(o).ids; let n = 0; for (const x of me.ids) if (w.has(x)) n++; const part = n / Math.sqrt((me.ids.size || 1) * (w.size || 1)), t = own.box.when[own.h.get(oneOf(o))] || 0; for (const a of has) { score.set(a.id, score.get(a.id) + part + .01); last[a.id] = Math.max(last[a.id] || 0, t); } }
    const old = all.filter(a => !adultHas(it, a)).sort((a, b) => score.get(b.id) - score.get(a.id) || (last[b.id] || b.ch || 0) - (last[a.id] || a.ch || 0));
    const fresh = [...new Map(me.say.map(t => t.replace(/_/g, ' ').trim()).filter(t => t.length > 2 && t.length < 31 && keyed(t) && !mine.has(keyed(t)) && !nameBad(t, true)).map(t => [keyed(t), t[0].toUpperCase() + t.slice(1)])).values()];
    return { old, fresh: fresh.slice(0, 6) };
  };
  const adultMake = async (it, name, words) => { const id = b64(rnd(9)), k = own.h.get(oneOf(it)); if (own.box.adult.length >= MOSTOWN) return toast(`${MOSTOWN} tags is the most`); await ownEdit(() => { own.box.adult.push({ id, name, words, ch: Date.now() }); own.box.on[k] = [...(own.box.on[k] || []), id]; own.box.when[k] = own.box.when[k + ' ' + id] = Date.now(); }); };
  // the tags of one post: yes and no for those the AI learns, on or off for adult ones
  const ownPost = it => {
    sheetOf1('My tags on this post', () => []); const root = ui.wrap.querySelector('#sheet > div'); if (!root || !own) return; let all = false;
    const find1 = field('text', it.adult ? 'Find or make a tag' : 'Find a tag', { maxLength: 60, oninput: () => paint() }), body = h('div');
    const flag = (t, is, go) => { const b = h('button', { textContent: t, onclick: async () => { await go(); if (own && root.isConnected) paint(); } }); b.setAttribute('aria-pressed', is); return b; };
    const some = l => { const k = keyed(find1.value), hit = k ? l.filter(x => keyed(x.name).includes(k)) : l; return [hit, !k && !all && hit.length > 8 ? [...hit.filter((x, i) => i < 8 || x.now)] : hit]; };
    const rest = (hit, shown) => hit.length > shown.length ? [pill(`Show all ${hit.length}`, () => { all = true; paint(); })] : [];
    const red = { sym: 'circle', hue: 'red' }, chip = (e, label, go) => h('button', { onclick: async () => { await go(); if (own && root.isConnected) { find1.value = ''; paint(); } } }, e, h('span', { textContent: label }));
    const paint = () => {
      if (it.adult) {
        const { old, fresh } = adultHints(it), on1 = own.box.adult.filter(a => adultHas(it, a)), t = find1.value.trim(), k = keyed(t), [hit, shown] = some([...on1, ...old]);
        const row = [...old.slice(0, 5).map(a => chip(badge1(red), a.name, () => adultMark(it, a))), ...fresh.map(t => chip(icon('plus'), t, () => adultMake(it, t, [keyed(t)])))];
        body.replaceChildren(...(!t && row.length ? [h('h4', { textContent: 'Suggested' }), h('div', { className: 'hints' }, ...row), ...(fresh.length ? [para('+ makes a new tag from the site’s own word, and puts it on every saved post where the site says it.')] : [])] : []),
          ...(k && !own.box.adult.some(a => keyed(a.name) === k) ? [pill(`Make “${t}”`, async () => { const bad = nameBad(t, true); if (bad) return toast(bad); await adultMake(it, t, []); if (own && root.isConnected) { find1.value = ''; paint(); } }, true)] : []),
          ...(t || on1.length || own.box.adult.length ? [h('h4', { textContent: t ? 'Found' : 'All your adult tags' })] : []), ...shown.map(a => own_rowOf(red, a.name, '', flag(adultHas(it, a) ? 'On' : 'Off', adultHas(it, a), () => adultMark(it, a)))), ...rest(hit, shown));
      } else {
        const l = ownTags().map(f => ({ f, name: own.box.names[f.id] || binWord(f), s: ownSays(it, f.id) })).sort((a, b) => Math.abs(b.s) - Math.abs(a.s) || (b.f.ch || 0) - (a.f.ch || 0)), [hit, shown] = some(l);
        body.replaceChildren(...shown.map(({ f, name, s }) => own_rowOf(f, name, s === 2 || s === 1 ? 'Maybe, says the AI' : '', flag('Yes', s === 3, () => ownMark(it, f.id, s === 3 ? null : true)), flag('No', s === -1, () => ownMark(it, f.id, s === -1 ? null : false)))), ...rest(hit, shown), pill('New tag', () => { shut?.(); setTimeout(() => ownSheet(':t'), 300); }));
      }
    };
    root.replaceChildren(...(it.adult || ownTags().length > 8 ? [find1] : []), body); paint();
  };

  // ---------- own tags on websites
  const sitesOn = () => { const l = store.get('ownSites', []); return Array.isArray(l) ? l.filter(x => typeof x === 'string') : []; };
  const ownHere = () => !PRIVATE && MENU && sitesOn().includes(HERE1) && !!teach() && apart();
  const pairOf = async () => { const k = await crypto.subtle.generateKey(EC, false, ['deriveBits']); return { priv: k.privateKey, pub: new Uint8Array(await crypto.subtle.exportKey('raw', k.publicKey)) }; };
  // one key for each pair of tabs and direction; the site's name and the number of the question are part of every lock
  const lineKey = async (me, their, a, b, site, way) => mixed(me.priv, await openKey(their), a, b, `${way}|${site}`);
  const shutIn = async (k, o, id) => { const iv = rnd(12), u = txt(JSON.stringify(o)), out = new Uint8Array(2048).fill(32); if (u.length > 2048) throw 0; out.set(u); return `${b64(iv)}.${b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: txt(id) }, k, out))}`; };
  const letOut = async (k, s, id) => { const [iv, c] = s.split('.').map(un64); return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: txt(id) }, k, c))); };
  const fresh1 = (o, ms) => Object.fromEntries(Object.entries(o || {}).filter(([, x]) => x && Date.now() - x.at < ms && x.at <= Date.now() + 1000).slice(-40));
  let line = null, lineN = 0, told1 = false;
  const ownAskFor = async it => {
    if (!ownHere() || it.adult || banned(it) || !it.code || it.ownIds || it.ownWait > Date.now()) return; it.ownWait = Date.now() + 15000; let asked = '';
    const desk = store.get('desk', null), off = () => { if (!told1 && on && at >= 0) { told1 = true; toast('Your own tags are paused. Unlock them on your Saved page and leave it open', 5000); } }; if (!desk?.pub) return off();
    try {
      if (line?.desk !== desk.pub) { const me = await pairOf(), their = un64(desk.pub); line = { desk: desk.pub, pub: b64(me.pub), out: await lineKey(me, their, me.pub, their, HERE1, 'ask'), back: await lineKey(me, their, their, me.pub, HERE1, 'answer') }; lineN = 0; }
      const l = line, id = `${l.pub.slice(-24)} ${++lineN}`, s = await shutIn(l.out, { c: b64(it.code), n: lineN, adult: false }, id);
      if (it.adult || banned(it)) return; asked = id; store.set('asks', { ...fresh1(readObj('asks'), 20000), [id]: { site: HERE1, pub: l.pub, n: lineN, s, at: Date.now() } });
      for (let i = 0; i < 40; i++) { await wait(200); const a = store.get('answers', {})?.[id]; if (!a) continue; const got = await letOut(l.back, a.s, id); if (got.busy) { it.ownWait = Date.now() + 60000; return; } if (!Array.isArray(got.ids) || it.adult || banned(it)) return; it.ownIds = got.ids; told1 = false; if (at >= 0 && ofPost(list[at]) === it) ownShow(it); return; }
      off();
    } catch {} finally { if (asked) { const o = readObj('asks'); if (o[asked]) { delete o[asked]; store.set('asks', o); } } }
  };
  const ownNear = () => { if (at < 0 || !ownHere()) return; for (let i = at; i < at + 4; i++) { const it = list[i] && ofPost(list[i]); if (it?.code) ownAskFor(it); } };
  // ---- the Saved tab's side
  let deskMe = null; const askedBy = new Map(), seenAsk = new Set();
  const deskOpen = async () => { const me = await pairOf(); if (!own) return; deskMe = { ...me, lines: new Map() }; seenAsk.clear(); store.set('asks', {}); store.set('answers', {}); store.set('desk', { pub: b64(me.pub) }); deskLook(); };
  const deskShut = () => { if (deskMe && store.get('desk', null)?.pub === b64(deskMe.pub)) { store.set('desk', null); store.set('asks', {}); store.set('answers', {}); } deskMe = null; };
  const mayAsk = site => { const now1 = Date.now(), l = (askedBy.get(site) || []).filter(t => now1 - t < 864e5); askedBy.set(site, l); if (l.length >= 1000 || l.filter(t => now1 - t < 60000).length >= 60) return false; l.push(now1); return true; };
  const deskLook = async () => {
    const me = deskMe; if (!me || !own) return;
    try {
      const sites1 = sitesOn(); for (const [id, q] of Object.entries(fresh1(readObj('asks'), 20000))) {
        if (seenAsk.has(id)) continue; seenAsk.add(id); if (seenAsk.size > 5000) seenAsk.delete(seenAsk.values().next().value);
        if (typeof q.site !== 'string' || typeof q.pub !== 'string' || !sites1.includes(q.site) || id !== `${q.pub.slice(-24)} ${q.n}`) continue;
        const k = q.site + ' ' + q.pub; if (!me.lines.has(k)) { const their = un64(q.pub); me.lines.set(k, { in: await lineKey(me, their, their, me.pub, q.site, 'ask'), out: await lineKey(me, their, me.pub, their, q.site, 'answer'), n: 0 }); if (me.lines.size > 100) me.lines.delete(me.lines.keys().next().value); }
        const l = me.lines.get(k); let m; try { m = await letOut(l.in, q.s, id); } catch { continue; } if (m.n !== q.n || !(q.n > l.n) || m.adult !== false || !own) continue; l.n = q.n; own.at = Date.now();
        const c = unit(new Int8Array(un64(m.c).buffer)), ids = c.length !== 512 ? [] : ownTags().filter(f => ownLearn(f.id).f?.(c) === 2).map(f => f.id).slice(0, MOSTOWN), s = await shutIn(l.out, mayAsk(q.site) ? { ids } : { busy: 1 }, id);
        if (deskMe !== me || !own) return; store.set('answers', { ...fresh1(readObj('answers'), 12000), [id]: { s, at: Date.now() } });
      }
    } catch {} finally { if (deskMe === me) setTimeout(deskLook, 300); }
  };
  // ---- marking an example on a website: it's locked at once, says nothing about what is known already, and waits on the Saved page
  const ownTell = async (it, id, y) => {
    toast('Noted. It waits on your Saved page'); const c = it.code, t = teach(); if (!c || !t || it.adult || banned(it) || !ownHere()) return;
    try { const s = await seal(un64(t.open), ownBoxed({ t: id, y, h: await hashOf(it), c: b64(c), at: Date.now(), pic: web(it.low || (it.kind === 'photo' ? it.src : it.poster)).slice(0, 1500), text: (it.text || '').slice(0, 200) }), 'new'), o = readObj('own'); if (!o || (o.loose || []).length >= MOSTLOOSE) return; store.set('own', { ...o, loose: [...(o.loose || []), s] }); } catch {}
  };
  const ownPick = it => sheetOf1('My tags', () => [...(it.code ? ownTags().map(f => { const m = (t, y) => h('button', { textContent: t, onclick: () => { ownTell(it, f.id, y); shut?.(); } }); return h('div', { className: 'mine' }, badge1(f), h('span', { textContent: binWord(f) }), m('Yes', true), m('No', false)); }) : [para('The AI hasn’t read this picture yet.')]), para('Names show only on your Saved page.')]);
  const newView = draw => {
    const o = readObj('own'), l = o?.loose || [], root = h('div'), say1 = para('One moment'); if (!l.length) return listView(draw);
    (async () => {
      const got = []; for (const s of l) try { const x = JSON.parse(new TextDecoder().decode(await unseal(own.priv, own.open, s, 'new'))); if (typeof x.t === 'string' && typeof x.y === 'boolean' && typeof x.h === 'string' && /^[A-Za-z0-9+/]{683}=$/.test(x.c) && ownTags().some(f => f.id === x.t)) got.push([s, x]); else got.push([s, null]); } catch { got.push([s, null]); }
      const done = async (some, keep1) => { if (!own) return; const gone1 = new Set(some.map(x => x[0])); let left = 0; if (keep1) await ownEdit(() => { for (const [, x] of some) { if (!x) continue; if (own.taught.filter(e => e.t === x.t && e.h !== x.h).length >= MOSTEX) { left++; continue; } own.taught = own.taught.filter(e => !(e.t === x.t && e.h === x.h)); own.taught.push({ t: x.t, h: x.h, y: x.y, c: x.c, at: Date.now() }); } }); if (left) toast(`${MOSTEX} examples is the most for one tag`); const n = readObj('own'); if (n) store.set('own', { ...n, loose: (n.loose || []).filter(s => !gone1.has(s)) }); if (own) draw(newView); };
      const bad = got.filter(x => !x[1]); if (bad.length) return done(bad, false);
      say1.textContent = 'You marked these on websites. A website can trick a tap, so only the ones you keep here count.';
      root.replaceChildren(...got.slice(0, 30).map(g1 => { const x = g1[1], f = ownTags().find(f => f.id === x.t), pic = web(x.pic) ? h('img', { src: web(x.pic), alt: '', referrerPolicy: 'no-referrer' }) : badge1(f); return h('div', { className: 'mine' }, pic, h('span', {}, `${x.y ? 'Yes' : 'No'}: ${own.box.names[f.id] || binWord(f)}`, h('small', { textContent: String(x.text || '').slice(0, 80) })), h('button', { textContent: 'Keep', onclick: () => done([g1], true) }), h('button', { textContent: 'Drop', onclick: () => done([g1], false) })); }), ...(got.length > 1 ? [pill(`Keep all ${got.length}`, () => done(got, true)), pill('Drop all', () => done(got, false))] : []));
    })();
    return [say1, root, pill('Back', () => draw(listView))];
  };

  // ---------- previews that lead to a picture host
  // Only Tampermonkey may read another site, and only the hosts that the top of this script names.
  const LISTED = 'imgbox.com postimg.cc postimages.org turboimagehost.com vipr.im imgspice.com ibb.co imgpv.com picstate.com pixhost.cc pixhost.to imagebam.com'.split(' ');
  const PRACTICE = false; // practice pages only: http and ports are fine
  const mainOf = h => LISTED.find(x => h === x || h.endsWith('.' + x)) || '';
  const closedTo = new Map(), readBy = new Map(); // hosts that said no, or had nothing three times, and what the pages already read had
  const PASS = /imgContinue|id="continue"|continue to (your |the )?image|(please )?wait \d+ seconds/i;
  // an address on the open internet: https, a real name, no number, nothing on the home network
  const safeAddr = u => { try { const x = new URL(u), n = x.hostname; return (PRACTICE || x.protocol === 'https:' && !x.port) && !x.username && !x.password && /\.[a-z][a-z0-9-]*\.?$/i.test(n) && !/(^|\.)(localhost|local|localdomain|internal|intranet|lan|home|corp|arpa)\.?$/i.test(n); } catch { return false; } };
  const spelt = s => { try { return decodeURIComponent(s); } catch { return s; } };
  // the words check: the page's title, the picture's label and the file names. Without the list nothing is shown
  const wordsOk = (...t) => !barred(t.filter(Boolean).map(spelt).join('\n'));
  const hosted = it => {
    if (!prefs.full || typeof GM_xmlhttpRequest !== 'function' || it?.kind !== 'photo' || !it.link) return null;
    let to; try { to = new URL(it.link); if (!PRACTICE && to.protocol === 'http:') to.protocol = 'https:'; } catch { return null; }
    const name = mainOf(to.hostname);
    if (!name || mainOf(location.hostname) === name || !safeAddr(to.href) || to.pathname.length < 4 || acts(to) || !it.of && it.el?.closest?.('a')?.href !== it.link) return null;
    return { name, url: to.href };
  };
  // at most this many bytes, and no cookies: the host doesn't learn who is asking
  const fetchFar = (url, stop, cap) => new Promise(done => {
    const q = GM_xmlhttpRequest({ method: 'GET', url, anonymous: true, timeout: 20000, onprogress: e => { if (e.loaded > cap || e.total > cap) { try { q?.abort?.(); } catch {} done(null); } }, onload: done, onerror: () => done(null), ontimeout: () => done(null), onabort: () => done(null) });
    stop.addEventListener('abort', () => { try { q?.abort?.(); } catch {} done(null); }, { once: true });
  });
  // the main picture's address in a host's page. The page is only read as text: none of its scripts, adverts or pop-ups run
  const mainIn = (text, url, it) => {
    const doc = new DOMParser().parseFromString(text, 'text/html'), at = (q, n) => doc.querySelector(q)?.getAttribute(n);
    let u = at('#download[href]', 'href') || at('#imgpreview,#img-preview,#image_container img,img.image-content', 'src') || at('meta[property="og:image"]', 'content') || /"contentUrl"\s*:\s*"(https?:[^"]+)"/.exec(text)?.[1].replace(/\\\//g, '/');
    if (!u) { const { all } = picturesIn(text, url), n = nameIn(it.low || it.src); u = n && [...all.keys()].find(x => nameIn(x) === n && !TINY.test(path(x))); }
    if (!u) u = [...doc.querySelectorAll('img[src^="http"]')].map(m => m.getAttribute('src')).find(x => mainOf(host(x)) && mainOf(host(x)) === mainOf(host(url)) && !LOGO.test(path(x)) && !TINY.test(path(x)));
    try { u = u ? new URL(u, url).href : ''; if (!PRACTICE) u = u.replace(/^http:/, 'https:'); } catch { return ''; }
    const label = [...doc.querySelectorAll('img')].filter(m => m.getAttribute('src') && u.endsWith(m.getAttribute('src').replace(/^https?:/, ''))).map(m => m.alt + ' ' + m.title);
    return u && safeAddr(u) && !/\.svg$/i.test(path(u)) && !AD_HOST.test(host(u)) && wordsOk(doc.title, at('meta[property="og:title"]', 'content'), ...label, path(url), path(u)) ? u : '';
  };
  const fromHost = async (it, to, stop) => {
    const miss = n => { closedTo.set(to.name, (closedTo.get(to.name) || 0) + n); return null; };
    if (closedTo.get(to.name) > 2) return null;
    let u = readBy.get(to.url);
    if (u === undefined) {
      const a = await fetchFar(to.url, stop, 4e6); if (stop.aborted) return null;
      if (!a) return miss(1);
      if (/^(401|403|429|503)$/.test(a.status)) return miss(9); // the host doesn't want this
      const now = a.finalUrl || to.url;
      u = a.status === 200 && safeAddr(now) && mainOf(host(now)) && !PASS.test(a.responseText) ? mainIn(a.responseText, now, it) : '';
      readBy.set(to.url, u); if (readBy.size > 200) readBy.delete(readBy.keys().next().value);
    }
    const n = u && await load(u, stop); if (stop.aborted) return null;
    if (!n) return miss(1); // also when the host doesn't let its pictures be shown elsewhere
    closedTo.set(to.name, 0); return n;
  };

  // ---------- the site's own like button for a post
  const LIKE = '[data-testid="like"],[data-testid="unlike"],[data-testid="likeBtn"],button[upvote],[data-click-id="upvote"],.arrow.up,.arrow.upmod,button[aria-label],[role="button"][aria-label],button[title],[role="button"][title],svg[aria-label],button[class*="like" i],button[class*="vote" i],button[class*="fav" i],button[class*="heart" i],button[class*="thumb" i],[role="button"][class*="like" i],[role="button"][class*="heart" i],a[class*="like" i],a[class*="heart" i],[class*="upvote" i]';
  const nameOf = b => [b.getAttribute('aria-label'), b.getAttribute('title'), b.dataset?.testid, b.hasAttribute('upvote') ? 'upvote' : '', b.getAttribute('class')].join(' ').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ');
  const isLike = b => {
    const n = nameOf(b);
    if (/dislike|down ?vote|liked by|who liked|(see|view|show) .*likes|comment|repl(y|ies)|share/i.test(n)) return false;
    return /\b(un)?like[ds]?\b|\blike ?btn\b|\bup ?vote[ds]?\b|\bheart(ed)?\b|\bthumbs? up\b|\b(un)?favou?rite[ds]?\b|\barrow up(mod)?\b/i.test(n);
  };
  const pressed = b => b.getAttribute('aria-pressed') === 'true' || b.dataset?.testid === 'unlike' ||
    /\b(unlike|unfavou?rite|undo|liked|upvoted|favou?rited|upmod|remove (like|upvote|favou?rite))\b/i.test(nameOf(b));
  const likeButton = it => {
    it = it?.of || it;
    if (!it?.el?.isConnected) return null;
    for (let e = it.el, i = 0; e && e !== document.body && i < 45; e = up(e), i++) {
      for (const root of [e, e.shadowRoot]) for (const b of root?.querySelectorAll(LIKE) || []) {
        if (!isLike(b)) continue;
        const hit = b.closest('button,[role="button"],a') || b;
        if (hit.tagName === 'A' && !/^(#|javascript:|$)/.test(hit.getAttribute('href') || '')) continue;
        // if this box also holds other posts, there is no telling whose button it is
        if (items.some(o => o !== it && o.el?.isConnected && e.contains(o.el) && (!o.link || o.link !== it.link))) return null;
        return { hit, on: pressed(b) || pressed(hit) };
      }
    }
    return null;
  };

  // ---------- the look
  const CSS = `
:host{all:initial}
#fab,#wrap,#hud{direction:ltr;letter-spacing:normal;word-spacing:normal;text-transform:none;text-align:start} /* what a site sets on every element would come through */
.drawn::after{content:attr(data-t)}
#info p,.tile span{unicode-bidi:plaintext}
*{box-sizing:border-box;margin:0}
[hidden]{display:none!important}
button,a,input{font:600 15px/1.2 system-ui,sans-serif;color:inherit;-webkit-tap-highlight-color:transparent}
button,a{background:none;border:0;padding:0;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center;justify-content:center}
button:focus-visible,a:focus-visible,input:focus-visible{outline:3px solid #fff;outline-offset:2px}
svg{width:26px;height:26px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;display:block}
.on svg{fill:#ff3d74;stroke:#ff3d74}
.pill{min-height:44px;padding:0 18px;border-radius:22px;background:#3a343f;color:#fff}
.main{background:#e8245e}
#fab{position:fixed;inset:auto 14px calc(76px + env(safe-area-inset-bottom,0px)) auto;margin:0;border:0;padding:0;overflow:visible;z-index:2147483646;width:52px;height:52px;border-radius:50%;background:#e8245e;color:#fff;box-shadow:0 2px 12px #0007}
#fab.drag{transition:none;transform:scale(1.12)}
#fab{touch-action:none;transition:left .25s cubic-bezier(.2,.9,.3,1),transform .15s}
#wrap,#hud{position:fixed;inset:0;z-index:2147483647;width:100%;height:100%;max-width:none;max-height:none;border:0;padding:0;margin:0;color:#fff;font:400 15px/1.4 system-ui,sans-serif;overflow:hidden}
#wrap{background:#141116;display:flex;flex-direction:column;overscroll-behavior:contain}
#wrap{box-shadow:0 0 0 4px #000} /* at some scroll positions one line of the page showed at the top */
#hud{background:none;pointer-events:none}
#bar{display:flex;align-items:center;padding:calc(6px + env(safe-area-inset-top,0px)) 6px 0 16px}
#ver{flex:1;font:500 12px/1 system-ui,sans-serif;color:#a79fae;padding:4px 0 0 8px}
#bar h2{flex:0 1 auto;min-width:0;font:700 20px/1.2 system-ui,sans-serif;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.icon{width:48px;height:48px;flex:none;border-radius:50%}
#tabs{display:flex;gap:4px;padding:4px 10px 8px;overflow-x:auto;scrollbar-width:none}
#find{display:flex;align-items:center;margin:6px 10px 2px;padding-left:14px;border-radius:24px;background:#2b2630}
#find svg{width:22px;height:22px;flex:none;color:#b9b0c0}
#ask{flex:1;min-width:0;height:48px;padding:0 10px;border:0;outline:0;background:none;font:500 16px/1.2 system-ui,sans-serif;color:#fff}
#ask::placeholder{color:#a79dae;opacity:1}
#find:focus-within{box-shadow:0 0 0 2px #fff}
#chips{display:flex;gap:8px;padding:8px 10px 4px;overflow-x:auto;scrollbar-width:none}
#chips button{flex:none;min-height:40px;gap:6px;padding:0 14px;border-radius:20px;background:#2b2630;color:#e8e2ec;font-weight:500}
#chips i{font:500 13px/1 system-ui,sans-serif;opacity:.6}
#chips button[aria-pressed=true]{background:#e8245e;color:#fff}
#info .tags{display:flex;gap:6px;margin-top:8px;height:32px;flex-wrap:wrap;overflow:hidden}
#info .seen{align-items:center;opacity:.85}#info .seen svg{flex:none;width:18px;height:18px}#info .seen span:not(:last-child)::after{content:attr(data-t) ','}
#info.open .tags{height:auto;max-height:40vh}
#info .tags>*{display:block;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;line-height:32px}
#info .tags button{pointer-events:auto;padding:0 11px;border-radius:16px;background:#fff2;color:#fff;font-size:13px}
#tabs button{flex:none;min-height:44px;gap:5px;padding:0 12px;border-radius:22px;color:#d9d2de}
#tabs i{font:500 13px/1 system-ui,sans-serif;opacity:.65}
#tabs button[aria-pressed=true]{background:#fff;color:#141116}
#grid{flex:1;min-height:0;position:relative;overflow-y:auto;overscroll-behavior:contain;touch-action:pan-y}
#grid::after{content:'';position:absolute;top:0;left:0;width:1px;height:calc(100% + 1px);pointer-events:none}
#bar,#find,#shade{touch-action:none}
#tabs,#chips{touch-action:pan-x}
#tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(max(108px,15%),1fr));gap:2px}
#tiles.big{grid-template-columns:repeat(auto-fill,minmax(max(160px,24%),1fr))}
.tile{position:relative;aspect-ratio:3/4;overflow:hidden;background:#2b2630;color:#d9d2de;min-width:0}
.tile img,.tile video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;pointer-events:none}
.tile span{padding:8px;font-size:13px;line-height:1.3;overflow-wrap:anywhere;max-height:100%}
.tile>svg{position:absolute;right:6px;top:6px;width:20px;height:20px;fill:#fff;stroke:none;filter:drop-shadow(0 0 2px #000)}
.tile .kept{right:auto;left:6px;fill:#ff3d74}
#info .own button[aria-pressed=true]{background:#fff;color:#141116}#info .own button{display:inline-flex;align-items:center;gap:6px}#info .own svg,#sheet .mine svg{width:18px;height:18px}
#sheet .hints{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}#sheet .hints button{display:inline-flex;align-items:center;gap:7px;min-height:44px;padding:0 14px;border-radius:22px;background:#3a343f;color:#fff}#sheet .hints svg{width:16px;height:16px}
#sheet input[type=file]{height:auto;padding:12px 14px}
#sheet p{margin:10px 0 0;font:15px/1.45 system-ui,sans-serif;color:#d8d0dc}#sheet h4{margin:20px 0 0;font:600 15px/1.3 system-ui,sans-serif}
#sheet .mine{display:flex;align-items:center;gap:10px;min-height:52px;margin-top:6px}#sheet .mine img{width:56px;height:56px;object-fit:cover;border-radius:10px;flex:none}#sheet .mine span{flex:1;min-width:0;overflow-wrap:anywhere}#sheet .mine small{display:block;opacity:.7}
#sheet .mine button{flex:none;min-height:44px;padding:0 14px;border-radius:22px;background:#3a343f;color:#fff}#sheet .mine button[aria-pressed=true]{background:#fff;color:#141116}
#maybe{display:flex;margin:22px auto 0}
#info .seen button{padding:0 11px}
.tile .may{right:auto;left:6px;top:auto;bottom:6px}
.tile b{position:absolute;right:6px;top:6px;padding:4px 6px;border-radius:6px;background:#000a;color:#fff;font:700 11px/1 system-ui,sans-serif;letter-spacing:.03em}
.tile.wait img,.tile.wait video{opacity:0}
.tile.wait::after{content:"";position:absolute;inset:0;background:#fff;opacity:.03}
@media(prefers-reduced-motion:no-preference){.tile img,.tile video{transition:opacity .18s}.tile.wait::after{animation:wait 1.4s ease-in-out infinite}@keyframes wait{50%{opacity:.1}}}
#end{padding:26px 16px calc(34px + env(safe-area-inset-bottom,0px));text-align:center;color:#c9c1cf}
#end>svg{width:44px;height:44px;margin:18vh auto 14px;stroke-width:1.5;color:#8d8495}
#end h3{font:700 18px/1.3 system-ui,sans-serif;color:#fff;margin-bottom:4px}
#hid{margin-top:22px}
#end div{display:flex;flex-wrap:wrap;gap:10px;justify-content:center;margin-top:14px}
#reel{position:absolute;inset:0;overflow:hidden;background:#000;touch-action:none;user-select:none}
.card{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;overflow:hidden;background:#000;will-change:transform}
.card>img,.card>video,.card>iframe{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;border:0}
.card>.late{opacity:0}
.card>.in{opacity:1;transition:opacity .16s;background:#000}
.card>canvas{position:absolute;inset:0;width:100%;height:100%}
.tile .piece{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.card>.piece{object-fit:contain;transition:opacity .16s}
.card>.piece:has(~.in){opacity:0}
.card.lit>.in{background:none}
.card.lit>img:has(~.in),.card.under>img{opacity:0;transition:opacity 0s .16s}
.card>iframe{pointer-events:none;margin:auto;height:min(100%,100vw*1.2)}
.card>iframe.use{pointer-events:auto}
.card>p{padding:30px;text-align:center;color:#c9c1cf}
#top{position:absolute;top:0;inset-inline:0;display:flex;align-items:center;justify-content:space-between;padding:calc(6px + env(safe-area-inset-top,0px)) 6px 20px;background:linear-gradient(#0009,#0000)}
#turn{position:absolute;top:calc(54px + env(safe-area-inset-top,0px));left:50%;transform:translateX(-50%);padding:5px 12px;border-radius:14px;background:#000a;font:600 14px/1.2 system-ui,sans-serif}
#top i{flex:1}#top span{position:absolute;left:50%;transform:translateX(-50%);white-space:nowrap;font-weight:600;text-shadow:0 1px 3px #000}
#hud button,#hud a,#hud input{pointer-events:auto}
#put{position:absolute;left:12px;right:80px;bottom:calc(190px + env(safe-area-inset-bottom,0px));display:flex;flex-wrap:wrap;justify-content:flex-end;gap:8px;touch-action:none}
#put button{min-width:48px;min-height:48px;gap:7px;border-radius:24px;background:#262129e6;box-shadow:0 1px 6px #0008}
#put span{padding-inline-end:14px;max-width:180px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#put svg:not(:last-child){margin-inline-start:12px}
#put button[aria-pressed=true]{background:#fff;color:#141116}
.sym{fill:currentColor}
#folds,#syms,#hues{display:flex;gap:8px}#folds{padding:0 10px 10px;overflow-x:auto;scrollbar-width:none;touch-action:pan-x}#folds svg{width:20px;height:20px}
#folds button{flex:none;min-height:44px;gap:7px;padding:0 14px;border-radius:22px;background:#2b2630;color:#e8e2ec;font-weight:500}#folds span{max-width:200px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#folds i{font:500 13px/1 system-ui,sans-serif;opacity:.65}#folds button[aria-pressed=true]{background:#fff;color:#141116}
#syms,#hues{flex-wrap:wrap;margin-top:14px}#syms button,#hues button{width:48px;height:48px;border-radius:50%;background:#0003}#syms button[aria-pressed=true],#hues button[aria-pressed=true]{box-shadow:0 0 0 3px #fff}
#older{position:absolute;left:50%;bottom:calc(120px + env(safe-area-inset-bottom,0px));transform:translateX(-50%)}
#rail{touch-action:none;position:absolute;right:6px;bottom:calc(84px + env(safe-area-inset-bottom,0px));display:grid;gap:6px;justify-items:center}
#rail a{line-height:1.15;text-align:center}
#rail button,#rail a{position:relative;width:60px;min-height:58px;flex-direction:column;gap:3px;font-size:13px;filter:drop-shadow(0 1px 2px #000b)}
#rail svg{width:30px;height:30px}
#rail::before{content:"";position:absolute;z-index:-1;inset:-90px -90px -90px -70px;background:radial-gradient(closest-side,#0006,#0004 40%,#0000);pointer-events:none}
.icon:active svg,.pill:active,#rail button:active svg,#rail a:active svg,#fab:active svg{transform:scale(.88)}
@media(prefers-reduced-motion:no-preference){.icon svg,.pill,#rail svg,#fab svg{transition:transform .14s}}
#info{position:absolute;inset:auto 0 0;padding:60px 78px calc(38px + env(safe-area-inset-bottom,0px)) 16px;background:linear-gradient(#0000,#000b)}
#info p{display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere;text-shadow:0 1px 3px #000}
#info p{pointer-events:auto}
#info.open p{display:block}
#info.open{background:linear-gradient(#0000,#000c 30%)}
#info small{font-size:13px;color:#ddd6e2}
#seek{position:absolute;inset:auto 0 env(safe-area-inset-bottom,0px);width:100%;height:32px;margin:0;padding:0 12px;appearance:none;background:none;touch-action:none}
#seek::-moz-range-track{height:4px;border-radius:2px;background:#fff5}
#seek::-moz-range-progress{height:4px;border-radius:2px;background:#fff}
#seek::-moz-range-thumb{width:14px;height:14px;border:0;border-radius:50%;background:#fff}
#seek::-webkit-slider-runnable-track{height:4px;border-radius:2px;background:#fff8}
#seek::-webkit-slider-thumb{appearance:none;width:14px;height:14px;margin-top:-5px;border-radius:50%;background:#fff}
#busy,#paused{position:absolute;inset:0;margin:auto;pointer-events:none}
#busy{width:38px;height:38px;border:3px solid #fff4;border-top-color:#fff;border-radius:50%;animation:turn .8s linear infinite}
#paused{width:84px;height:84px;padding:24px 21px 24px 27px;border-radius:50%;background:#0007;fill:#fff;stroke:#fff;stroke-width:1.5}
#wait{position:absolute;left:0;right:0;top:0;height:3px;overflow:hidden;pointer-events:none;z-index:4}#wait i{position:absolute;top:0;bottom:0;left:0;width:34%;border-radius:2px;background:linear-gradient(90deg,transparent,#ff4d7d,transparent);animation:run1 1.25s ease-in-out infinite}@keyframes run1{from{transform:translateX(-100%)}to{transform:translateX(300%)}}
@keyframes turn{to{transform:rotate(1turn)}}
#fast{position:absolute;top:calc(64px + env(safe-area-inset-top,0px));left:50%;transform:translateX(-50%);padding:6px 14px;border-radius:16px;background:#0009;font-weight:600}
#fail{position:absolute;top:50%;left:16px;right:78px;max-width:300px;margin:auto;transform:translateY(-50%);padding:18px 18px 10px;border-radius:16px;background:#141116ee;text-align:center}
#fail small{display:block;margin:4px 0 8px;font-size:13px;color:#c9c1cf;overflow-wrap:anywhere}
#fail .pill{margin-top:12px}
#fail .less{min-width:88px;min-height:44px;font-size:13px;color:#c9c1cf}
#toast{position:absolute;left:50%;top:18%;transform:translateX(-50%);max-width:84%;padding:11px 18px;border-radius:22px;background:#fff;color:#141116;font-weight:600;text-align:center;width:max-content;box-shadow:0 4px 20px #0006}
#sheet{position:absolute;inset:auto 0 0;z-index:3;background:#262129;border-radius:18px 18px 0 0;padding:10px 18px calc(18px + env(safe-area-inset-bottom,0px));max-height:88%;overflow-y:auto;overscroll-behavior:contain;will-change:transform}
#sheet::before{content:"";display:block;width:36px;height:4px;margin:0 auto 14px;border-radius:2px;background:#fff4}
#sheet h3{font:700 18px/1.2 system-ui,sans-serif;margin-bottom:6px}
#sheet label{display:flex;align-items:center;justify-content:space-between;gap:20px;min-height:60px;padding:8px 0}
#sheet label+label{border-top:1px solid #ffffff14}
#sheet label span{min-width:0;overflow-wrap:anywhere}
#sheet small{display:block;margin-top:2px;font-size:13px;color:#b9b0c0}
#sheet .words{display:block;width:100%;height:50px;margin:8px 0 0;padding:0 14px;border:0;border-radius:14px;background:#0004;font:500 16px/1.2 system-ui,sans-serif;color:#fff;cursor:text}
#sheet input[type=checkbox]{appearance:none;flex:none;width:50px;height:30px;margin:0;border-radius:15px;background:#5a5161;cursor:pointer}
#sheet input[type=checkbox]::before{content:"";display:block;width:24px;height:24px;margin:3px;border-radius:50%;background:#fff;box-shadow:0 1px 3px #0006}
#sheet input:checked{background:#e8245e}
#sheet input:checked::before{transform:translateX(20px)}
@media(prefers-reduced-motion:no-preference){#sheet input::before{transition:transform .18s}}
#sheet pre{white-space:pre-wrap;overflow-wrap:anywhere;margin:14px 0 0;padding:12px;border-radius:12px;background:#0004;font:13px/1.5 system-ui,sans-serif;user-select:text;-webkit-user-select:text}
#sheet .pill{width:100%;margin-top:14px;min-height:48px;border-radius:24px}
#hint{position:absolute;left:50%;top:38%;transform:translate(-50%,-50%);width:max-content;max-width:84%;padding:10px 24px 10px 18px;border-radius:22px;background:#141116e8;pointer-events:none}
#hint p{display:flex;align-items:center;gap:14px;min-height:46px;font-weight:600}
#shade{position:absolute;inset:0;z-index:2;background:#0008}
@media(prefers-reduced-motion:no-preference){.pop svg{animation:pop .42s cubic-bezier(.2,.8,.3,1)}@keyframes pop{0%{transform:scale(.6)}45%{transform:scale(1.32)}70%{transform:scale(.93)}}#rail .pop.on::after{content:"";position:absolute;top:-3px;left:50%;width:44px;height:44px;margin-left:-22px;border:3px solid #ff3d74;border-radius:50%;opacity:0;animation:ring .5s ease-out}@keyframes ring{0%{transform:scale(.4);opacity:.9}to{transform:scale(1.35);opacity:0}}}`;
  const ICON = {
    share: 'M12 15V4M8 7.5L12 3.500l4 4M6 11v9h12v-9',
    full: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5', small: 'M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5',
    grid: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z', close: 'M6 6l12 12M18 6L6 18', back: 'M15 5l-7 7 7 7',
    heart: 'M12 20s-8-4.7-8-10.6A4.4 4.4 0 0 1 12 7a4.4 4.4 0 0 1 8 2.4C20 15.300 12 20 12 20z', save: 'M6 4h12v16l-6-4.500L6 20z',
    open: 'M14 4h6v6M20 4l-9 9M18 14v5H5V6h5', loud: 'M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM15.500 9a4 4 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11', mute: 'M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM16 9.500l5 5M21 9.500l-5 5',
    up: 'M12 19V5M6 11l6-6 6 6', zoom: 'M10.5 4a6.5 6.5 0 1 0 0 13a6.5 6.5 0 0 0 0-13zM15.5 15.500L20 20M10.5 8v5M8 10.5h5', fast: 'M4 6l7 6-7 6zM13 6l7 6-7 6z',
    side: 'M5 12h14M9 7l-5 5 5 5M15 7l5 5-5 5',
    find: 'M10.5 4a6.5 6.5 0 1 0 0 13a6.5 6.5 0 0 0 0-13zM15.5 15.500L20 20',
    eye: 'M2.500 12C5 7.500 8.500 5.500 12 5.500s7 2 9.500 6.500c-2.500 4.500-6 6.500-9.500 6.500S5 16.500 2.500 12zM12 9a3 3 0 1 0 0 6a3 3 0 0 0 0-6z', plus: 'M12 5v14M5 12h14', folder: 'M3 6h6l2 2.500h10V19H3z', gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.500v5M9 14.500v5', play: 'M7 4l13 8-13 8z', hand: 'M9 11V5.500a1.500 1.500 0 0 1 3 0V11m0-1a1.500 1.500 0 0 1 3 0v1.500m0-.5a1.500 1.500 0 0 1 3 0V15a6 6 0 0 1-6 6c-3 0-4.500-1.500-6-4.500L4.500 13a1.500 1.500 0 0 1 2.500-1.500L9 14',
  };
  for (const k in SYMS) ICON['f-' + k] = SYMS[k];
  // built without innerHTML, because strict sites refuse it
  // a button or switch only answers to the person, and only while it is on this screen
  const answer = f => e => { if (made.has(e) || e.isTrusted && e.currentTarget.getRootNode() === screen0) return f(e); e.preventDefault(); };
  let meant = null; // the switch that the person's own tap or key was for
  const h = (tag, props = {}, ...kids) => {
    const e = document.createElement(tag); for (const k of ['onclick', 'onchange', 'oninput']) if (props[k]) props = { ...props, [k]: answer(props[k]) };
    Object.assign(e, props); e.append(...kids); return e;
  };
  // a page can ask the browser's own search (window.find) for words on this screen, and so guess them letter by letter. It doesn't look at words that the style sheet draws
  const drawn = (tag, text, props = {}) => { const e = h(tag, props); e.classList.add('drawn'); e.dataset.t = text; e.setAttribute('aria-label', text); return e; };
  const icon = (name, cls) => {
    const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); if (cls) s.setAttribute('class', cls); p.setAttribute('d', ICON[name]); s.append(p); return s;
  };
  const iconButton = (name, label, onclick, props = {}) => { const b = h('button', { onclick, ...props }, icon(name)); b.setAttribute('aria-label', label); return b; };
  const dress = root => {
    const W = typeof unsafeWindow === 'object' && unsafeWindow || window;
    for (const make of [window.CSSStyleSheet, W.CSSStyleSheet]) try { const s = new make(); s.replaceSync(CSS); root.adoptedStyleSheets = [s]; if (root.adoptedStyleSheets.length) return; } catch {}
    root.append(h('style', { textContent: CSS }));
  };

  let turned = () => {};
  let ui = null, sliding = false, seenLast = null, on = false, loud = prefs.loud, at = -1, timer = 0, busy = false, dry = 0, live = null, home = 0;
  let screen0 = null;
  let list = [], poured = 0, filter = 'all', asked = null, hunted = 0;
  const build = () => {
    if (ui) { if (!holder.isConnected) document.documentElement.append(holder); return; }
    holder = document.createElement('swipe-view');
    const root = screen0 = holder.attachShadow({ mode: 'closed' });
    const u = {};
    dress(root);
    u.fab = iconButton('grid', 'Open swipe view', () => open(), { id: 'fab', hidden: true });
    movable(u.fab);
    u.title = h('h2'); u.tabs = h('div', { id: 'tabs' }); u.tiles = h('div', { id: 'tiles', className: prefs.big ? 'big' : '' }); u.end = h('div', { id: 'end' });
    u.reel = h('div', { id: 'reel', hidden: true, tabIndex: -1 });
    u.maybe = h('button', { id: 'maybe', className: 'pill', hidden: true, onclick: () => { if (!asked) return; asked.loose = !asked.loose; choose(filter); maybeNow(); } }); u.grid = h('div', { id: 'grid' }, u.tiles, u.maybe, u.end);
    u.ask = h('input', { id: 'ask', type: 'text', placeholder: 'Search tags and captions', enterKeyHint: 'search', autocomplete: 'off', autocapitalize: 'off', spellcheck: false }); u.ask.setAttribute('aria-label', 'Search tags and captions');
    u.find = h('div', { id: 'find', hidden: true }, icon('find'), u.ask, iconButton('close', 'Close search', () => finder(false), { className: 'icon' })); u.chips = h('div', { id: 'chips', hidden: true });
    u.wrap = h('div', { id: 'wrap', hidden: true },
      h('div', { id: 'bar' }, u.title, u.ver = h('small', { id: 'ver', textContent: VERSION }), iconButton('find', 'Search', () => finder(ui.find.hidden), { className: 'icon' }), iconButton('gear', 'Settings', () => settings(), { className: 'icon' }), u.full = iconButton('full', 'Full screen', () => wide(), { className: 'icon' }), iconButton('close', 'Close', () => leave(), { className: 'icon' })),
      u.find, u.chips, u.tabs, u.folds = h('div', { id: 'folds', hidden: !PRIVATE }), u.grid, u.reel);
    u.count = h('span');
    u.turn = h('div', { id: 'turn', hidden: true }); u.older = h('button', { id: 'older', className: 'pill', hidden: true, textContent: 'Load older messages', onclick: () => older() }); u.undo = h('button', { id: 'undo', className: 'pill', hidden: true, textContent: 'Undo', onclick: () => undo() }); u.put = h('div', { id: 'put', hidden: true }, u.undo);
    u.file = iconButton('folder', 'Folders', () => { if (undo0) return undoOff(); const it = list[at]; if (!it) return; recall(); undoFor(it.key.slice(0, 4000), null, it.site); }, { hidden: !PRIVATE }); u.file.append('Folders');
    u.sound = iconButton('mute', 'Turn sound on', () => { prefs.loud = loud = !loud; savePrefs(); setSound(); }, { className: 'icon' });
    u.like = iconButton('heart', 'Like on this site', () => like()); u.like.append('Like');
    u.keep = iconButton('save', 'Save', () => keep()); u.keep.append('Save');
    u.use = iconButton('hand', 'Use the player', () => { const f = cards.get(at)?.querySelector('iframe'); if (f) { f.classList.toggle('use'); toast(f.classList.contains('use') ? 'Tap the player. Tap Player again to swipe.' : 'Swiping is back on'); } }); u.use.append('Player');
    u.share = iconButton('share', 'Share', () => share()); u.share.append('Share');
    u.link = h('a', { target: '_blank', rel: 'noopener noreferrer', tabIndex: 0, onclick: e => { if (!ui.link.href) { e.preventDefault(); leave(); } } }, icon('open'), 'Open post');
    u.info = h('div', { id: 'info' });
    u.seek = h('input', { id: 'seek', type: 'range', min: 0, max: 1000, value: 0, oninput: () => { if (live?.duration) { last = live.currentTime = live.duration * u.seek.value / 1000; sliding = true; u.fast.textContent = `${clock(live.currentTime)} / ${clock(live.duration)}`; u.fast.hidden = false; } }, onchange: () => { sliding = false; u.fast.hidden = true; } }); u.seek.setAttribute('aria-label', 'Position in the video');
    u.busy = h('div', { id: 'busy', hidden: true }); u.paused = icon('play'); u.paused.id = 'paused'; u.paused.setAttribute('hidden', ''); u.fast = h('div', { id: 'fast', hidden: true });
    u.fail = h('div', { id: 'fail', hidden: true }); u.toast = h('div', { id: 'toast', hidden: true }); u.toast.setAttribute('role', 'status'); u.wait = h('div', { id: 'wait', hidden: true }, h('i'));
    u.hud = h('div', { id: 'hud', hidden: true }, u.info,
      h('div', { id: 'top' }, iconButton('back', 'Back to the grid', () => toGrid(), { className: 'icon' }), u.count, h('i'), u.sound, u.full1 = iconButton('full', 'Full screen', () => wide(), { className: 'icon' })),
      u.rail = h('div', { id: 'rail' }, u.like, u.keep, u.file, u.share, u.use, u.link), u.turn, u.older, u.put, u.seek, u.busy, u.paused, u.fast, u.fail, u.wait, u.toast);
    for (const e of [u.fab, u.wrap, u.hud]) e.setAttribute('popover', 'manual');
    u.wrap.setAttribute('role', 'dialog'); u.wrap.setAttribute('aria-label', 'Swipe view');
    for (const t of ['click', 'input', 'change', 'pointerdown', 'pointerup', 'touchstart', 'touchmove', 'touchend', 'keydown']) root.addEventListener(t, real, true);
    root.append(u.fab, u.wrap, u.hud);
    // the site must not react to taps meant for this screen
    for (const t of ['click', 'touchstart', 'touchmove', 'touchend', 'pointerdown', 'pointerup', 'mousedown', 'mouseup', 'wheel']) holder.addEventListener(t, e => e.stopPropagation(), { passive: true });
    for (const e of [u.reel, u.info]) e.addEventListener('click', e => { const p = spotOf(e); tapped(p.x, p.y, e.target); }); // a mouse; touches go through early()
    u.reel.addEventListener('contextmenu', e => { if (list[at]?.kind === 'video') e.preventDefault(); }); // it would end holding for 2x
    addEventListener('resize', () => { pin(); if (at >= 0) refit(); });
    for (const t of ['resize', 'scroll']) window.visualViewport?.addEventListener(t, () => { if (on) pinSoon(); });
    new ResizeObserver(() => { if (on) pinSoon(); }).observe(u.wrap);
    u.grid.addEventListener('scroll', () => { gridY = u.grid.scrollTop; if (nearEnd(u.grid)) more(); }, { passive: true });
    ui = u; listen(true, true);
    document.documentElement.append(holder);
  };
  // the browser's top layer: above everything the site draws
  // a site's modal box makes everything outside it deaf to touches, so this screen moves into the box while it is open
  let gridY = 0; // how far the grid is scrolled
  const nest = () => {
    const box = [...document.querySelectorAll('dialog:modal')].at(-1) || document.documentElement;
    if (holder.parentNode === box) return;
    const was = gridY; box.append(holder);
    if (!on) { if (!ui.fab.hidden) front(ui.fab); return; }
    gridY = was; again();
  };
  const again = () => {
    const was = gridY; front(ui.wrap); ui.grid.scrollTop = was; // moving it had put the grid back at the top
    if (lifted) try { lifted.v.hidePopover(); lifted.v.showPopover(); } catch {}
    if (at >= 0) front(ui.hud);
  };
  const lens = () => { const v = window.visualViewport; return v ? { k: v.scale || 1, x: v.offsetLeft, y: v.offsetTop, w: v.width, h: v.height } : { k: 1, x: 0, y: 0, w: innerWidth, h: innerHeight }; };
  const plainly = v => Math.abs(v.k - 1) < .01 && v.x < 1 && v.y < 1 && Math.abs(v.w - innerWidth) < 20 && Math.abs(v.h - innerHeight) < 20;
  const spotOf = e => { const v = lens(); return { x: (e.clientX - v.x) * v.k, y: (e.clientY - v.y) * v.k }; }; // from the page's measure to this screen's
  let pinning = 0, pinned = '';
  const pin = () => {
    pinning = 0; if (!ui) return;
    const v = lens(), W = v.w * v.k, H = v.h * v.k, plain0 = plainly(v), now = plain0 ? '' + W : [W, H, v.x, v.y, v.k].join();
    const put = plain0 ? { inset: '0 auto auto 0', width: W + 'px', height: '', scale: '' } : // the width is always set: a late advert can make the page wider at any moment
      { inset: `${v.y + (v.h - H) / 2}px auto auto ${v.x + (v.w - W) / 2}px`, width: W + 'px', height: H + 'px', scale: String(1 / v.k) };
    if (lifted) for (const [k, x] of Object.entries(plain0 ? { inset: '0', width: '100%', height: '100%', scale: 'none' } : put)) lifted.v.style.setProperty(k, x, 'important');
    if (now === pinned) return; pinned = now;
    for (const e of [ui.wrap, ui.hud]) Object.assign(e.style, put);
    if (at >= 0) refit();
  };
  const pinSoon = () => { if (!pinning) pinning = requestAnimationFrame(pin); };
  const refit = () => { for (const c of cards.values()) fitTall(c); level(); layout(); };
  const front = e => { e.hidden = false; try { if (e.matches(':popover-open')) e.hidePopover(); e.showPopover(); } catch {} };
  const wide = () => {
    if (document.fullscreenElement) return document.exitFullscreen().catch(() => {});
    const p = document.fullscreenEnabled && document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    p ? p.catch(() => toast('Full screen didn’t work here')) : toast('This website doesn’t allow full screen');
  };
  document.addEventListener('fullscreenchange', () => {
    if (!on) return;
    const yes = !!document.fullscreenElement;
    for (const b of [ui.full, ui.full1]) { b.replaceChildren(icon(yes ? 'small' : 'full')); b.setAttribute('aria-label', yes ? 'Leave full screen' : 'Full screen'); }
    again(); pin(); // the page itself is now the front one, so this screen goes in front of it once more
  });
  const back = e => { try { e.hidePopover(); } catch {} e.hidden = true; };
  let toastTimer = 0;
  const toast = (t, ms = 3200) => { ui.toast.textContent = t; if (ui.toast.hidden) { ui.toast.hidden = false; ease(ui.toast, [{ opacity: 0, transform: 'translate(-50%,-10px)' }, { opacity: 1, transform: 'translate(-50%,0)' }], 200); } clearTimeout(toastTimer); toastTimer = setTimeout(() => { ui.toast.hidden = true; }, ms); };

  // ---------- the grid
  const oneSave = (s, k, site) => s.key === k && (!PRIVATE || s.site === site);
  const isSaved = it => saved.some(s => oneSave(s, it.key.slice(0, 4000), it.site));
  const found = it => { if (!asked) return true; if (it.hit?.[0] !== asked || it.hit[1] !== asked.loose) it.hit = [asked, asked.loose, answers(it, asked)]; return it.hit[2]; };
  let shelf0 = ''; // the folder that is open on the private page
  const matches = it => (!shelf0 || inBin(it, shelf0)) && (filter === 'all' || filter === sortFor(it)) && !banned(it) && found(it);
  // found out only now, from its own page: taken out at once, wherever it is
  const expel = async it => {
    const where = () => list.findIndex(o => o === it || o.of === it); let i = where(); if (!on || i < 0) return;
    if (at >= 0 && i > at) { await calm(); i = where(); if (i < 0) return; }
    if (at >= 0 && i > at) { for (const n of [...cards.keys()]) if (n >= i) remove(n); unlist(it); mount(at + 1); layout(); show(); return; }
    if (at >= 0) toGrid(true);
    unlist(it); show();
  };
  let typing = 0;
  const search = text => {
    clearTimeout(typing); text = text.trim(); if (text === (asked?.text || '')) return;
    asked = text ? parsed(text) : null; hunted = read0 = none0 = lost0 = 0; clearTimeout(seekSoon); seekSoon = 0; if (!asked) stopSeek();
    choose(filter); chips(); maybeNow();
  };
  const finder = yes => {
    ui.find.hidden = !yes; if (yes) { ui.ask.focus(); chips(); return; }
    ui.chips.hidden = true; ui.ask.blur(); ui.ask.value = ''; search('');
  };
  // the tags that the posts here have most, to search with one tap
  const chips = () => {
    const n = new Map(); let k = 0;
    for (const it of items) if (it.tags && !(it.adult && facts(it).barred)) { k++; for (const t of new Set([...tagsOf(it), ...aiNames(it)].map(t => t.replace(/_/g, ' ').toLowerCase()))) n.set(t, (n.get(t) || 0) + 1); }
    const top = [...n].filter(([t, c]) => c > 1 && c < k && t.length < 28 && (prefs.adult || !lexicon().adult.has(keyed(t)))).sort((a, b) => b[1] - a[1]).slice(0, 16), now = asked?.text + '|' + top;
    ui.chips.hidden = !top.length || ui.find.hidden; if (ui.chips.dataset.now === now) return; ui.chips.dataset.now = now;
    ui.chips.replaceChildren(...top.map(([t, c]) => { const b = h('button', { onclick: () => { const off = asked?.text === t; ui.ask.value = off ? '' : t; ui.ask.blur(); search(off ? '' : t); } }, t, h('i', { textContent: c })); b.setAttribute('aria-pressed', asked?.text === t); return b; }));
  };
  const AHEAD = 8; // posts left when more are fetched
  const nearEnd = e => e.scrollTop + e.clientHeight * 2 > e.scrollHeight;
  // phones can only decode a few videos at once: load a tile's video while it is in view, then let go
  const lazy = new IntersectionObserver(es => { for (const e of es) {
    const v = e.target.querySelector('video'), it = e.target.it;
    if (!v || !it) continue;
    if (e.isIntersecting) { v.preload = 'metadata'; v.src = it.src.split('#')[0] + '#t=0.1'; } else { v.removeAttribute('src'); v.load(); }
  } });
  const tile = it => {
    const b = h('button', { className: 'tile', onclick: () => toReel(list.indexOf(it)) });
    const words = () => drawn('span', it.text || (it.kind === 'embed' ? host(it.src).replace(/^www\./, '') : it.kind === 'video' ? 'Tap to load this video' : it.site));
    b.it = it;
    b.setAttribute('aria-label', it.text || { photo: 'Photo', gif: 'GIF', video: 'Video' }[sortFor(it)]);
    it.redraw = () => {
      const pic = it.low?.replace(/(\/thumb\/.+\/)1\d\dpx-/, '$1330px-') || (it.kind === 'photo' ? it.src : it.poster);
      const film = !pic && it.kind === 'video' && /^https?:/.test(it.src), ready = () => b.classList.remove('wait');
      b.classList.toggle('wait', !!pic || film);
      b.replaceChildren(pic ? h('img', { onload: ready, loading: 'lazy', decoding: 'async', src: pic, alt: '', onerror: e => { const s = it.kind === 'photo' ? it.src : it.poster; if (s && e.target.src !== s) e.target.src = s; else { e.target.replaceWith(words()); ready(); } } })
        : it.piece ? cutOut(it.piece) : film ? h('video', { onloadeddata: ready, onerror: ready, muted: true, playsInline: true, preload: 'none' }) : words());
      if (asked?.loose && !answers(it, { ...asked, loose: false })) b.append(h('b', { className: 'may', textContent: 'Maybe' }));
      if (sortFor(it) === 'gif') b.append(h('b', { textContent: 'GIF' }));
      else if (it.kind !== 'photo') b.append(icon('play'));
      if (TAB && isSaved(it)) b.append(icon('save', 'kept'));
    };
    it.redraw();
    if (it.kind === 'video' && !it.poster) lazy.observe(b);
    return b;
  };
  const add = it => { list.push(it); ui.tiles.append(tile(it)); };
  const show = () => {
    if (filter !== 'saved') for (; poured < items.length; poured++) if (matches(items[poured])) add(items[poured]);
    if (asked) seekNext(900); maybeSoon();
    if (PRIVATE) shelfRow();
    const hits = items.filter(i => !banned(i) && (!shelf0 || inBin(i, shelf0)) && (!asked || found(i))), n = { photo: 0, gif: 0, video: 0 }; for (const i of hits) n[sortFor(i)]++;
    if (!ui.find.hidden) chips();
    ui.title.textContent = PRIVATE ? 'Saved' : location.hostname.replace(/^www\./, '');
    const tabs = [['all', 'All', hits.length], ['photo', 'Photos', n.photo], ['gif', 'GIFs', n.gif], ['video', 'Videos', n.video], ...(TAB ? [['saved', 'Saved', asked ? saved.filter(found).length : saved.length]] : [])], now = filter + tabs;
    if (ui.tabs.dataset.now !== now) { ui.tabs.dataset.now = now; ui.tabs.replaceChildren(...tabs.map(([id, name, n]) => {
      const b = h('button', { onclick: () => choose(id) }, name, ...(n ? [h('i', { textContent: n })] : [])); b.setAttribute('aria-pressed', filter === id); return b;
    })); }
    if (at >= 0) ui.count.textContent = `${at + 1} of ${list.length}`;
  };
  const shelfRow = () => {
    const all = [...bins(), ...ownShelves()], ok = items.filter(i => !banned(i) && (!asked || found(i)));
    if (shelf0 && !all.some(f => f.id === shelf0)) { shelf0 = ''; queueMicrotask(() => choose(filter)); }
    const tabs = [['', null, 'All saved', ok.length], ...all.map(f => [f.id, f, f.name || binWord(f), ok.filter(i => inBin(i, f.id)).length])], now = JSON.stringify([shelf0, tabs, !!own]);
    if (ui.folds.dataset.now === now) return; ui.folds.dataset.now = now; const x = ui.folds.scrollLeft;
    ui.folds.replaceChildren(...tabs.flatMap(([id, f, name, n]) => {
      const b = h('button', { onclick: () => { shelf0 = id; choose(filter); } }, ...(f ? [badge1(f)] : []), h('span', { textContent: name }), h('i', { textContent: n })); b.setAttribute('aria-pressed', shelf0 === id);
      return f && shelf0 === id ? [b, h('button', { textContent: 'Edit', onclick: () => f.own ? ownSheet(f.id) : binSheet(f) })] : [b];
    }), h('button', { onclick: () => binSheet(null) }, icon('plus'), 'New folder'), h('button', { onclick: () => ownSheet() }, icon('eye'), own ? 'My tags' : 'My tags, locked')); ui.folds.scrollLeft = x;
  };
  // an open folder saves each change at once; a new one is made with its button
  const binSheet = f0 => panel(f0 ? 'Edit folder' : 'New folder', () => {
    const f = f0 ? { ...f0 } : { sym: 'star', hue: nextHue('star'), name: '' }, syms = h('div', { id: 'syms' }), hues = h('div', { id: 'hues' }); let sure = false;
    const keep1 = () => { if (f0 && !editBin(f0.id, { sym: f.sym, hue: f.hue, name: f.name.trim() })) toast('This browser didn’t let me save it'); if (f0) show(); };
    const name = h('input', { type: 'text', className: 'words', value: f.name, maxLength: 60, placeholder: 'Name', autocomplete: 'off', oninput: () => { f.name = name.value; keep1(); } }); name.setAttribute('aria-label', 'Name of the folder');
    const draw = () => {
      syms.replaceChildren(...Object.keys(SYMS).map(sym => { const b = h('button', { onclick: () => { f.sym = sym; draw(); keep1(); } }, badge1({ sym, hue: f.hue })); b.setAttribute('aria-label', sym); b.setAttribute('aria-pressed', f.sym === sym); return b; }));
      hues.replaceChildren(...Object.keys(HUES).map(hue => { const b = h('button', { onclick: () => { f.hue = hue; draw(); keep1(); } }, badge1({ sym: 'circle', hue })); b.setAttribute('aria-label', hue); b.setAttribute('aria-pressed', f.hue === hue); return b; }));
    }; draw();
    return [name, syms, hues, f0 ? h('button', { className: 'pill', textContent: 'Delete folder', onclick: e => {
      if (!sure) { sure = true; e.currentTarget.textContent = 'Tap again to delete it. Its posts stay in Saved'; return; }
      if (!editBin(f0.id, null)) return toast('This browser didn’t let me save it');
      const out = s => inBin(s, f0.id) ? sorted(s, s.folders.filter(x => x !== f0.id)) : s; resave(all => all.map(out)); items = items.map(out); shelf0 = ''; shut?.(); choose(filter);
    } }) : h('button', { className: 'pill main', textContent: 'Make folder', onclick: () => { const id = makeBin(f.sym, f.hue, f.name.trim()); if (!id) return; shelf0 = id; shut?.(); choose(filter); } })];
  });
  const ONLY = 'Only posts saved on this website show here, so that no website can see the others.';
  const choose = id => {
    filter = id; list = []; poured = 0; dry = 0; lazy.disconnect(); ui.tiles.replaceChildren(); empty(); ui.grid.scrollTop = 0;
    if (id === 'saved') { for (const s of saved) if (!banned(s) && found(s)) add(seen.get(s.key)?.key ? seen.get(s.key) : { ...s }); if (saved.length) asked && !list.length ? note(`Nothing saved here matches “${asked.text}”.`) : note(ONLY); else ui.end.replaceChildren(icon('save'), h('h3', { textContent: 'Nothing saved on this website yet' }), h('p', { textContent: 'Tap Save on a post to keep it here. ' + ONLY })); }
    show();
    if (PRIVATE) { if (shelf0 && !asked && !list.length) note(filter === 'all' ? 'This folder is empty. Open a post and tap Folders to put it here.' : 'None of these in this folder.'); else if (items.length) note(asked ? told() : 'Only you can see this page’s list. It stays on this phone. To take a post out of a folder, open it here and tap Folders.'); else ui.end.replaceChildren(icon('save'), h('h3', { textContent: 'Nothing saved yet' }), h('p', { textContent: 'Tap Save on a post on any website, and it shows up here.' })); hiddenLine(); return; }
    if (id !== 'saved') { note(asked && !list.length ? told() : ''); if (nearEnd(ui.grid)) more(); }
  };
  const hiddenLine = () => {
    const out = items.filter(banned); if (!out.length) return; const n = out.length, some = n === 1 ? '1 saved post is' : `${n} saved posts are`;
    if (!stops()) { ui.end.append(h('p', { id: 'hid', textContent: `${some} hidden, because the block list can’t be read right now.` })); return; }
    let sure = false; const one = i => i.key + ' ' + i.site, keys = new Set(out.map(one));
    ui.end.append(h('p', { id: 'hid', textContent: `${some} hidden: ${n === 1 ? 'its' : 'their'} words are on the block list or can’t be checked.` }), h('div', {}, h('button', { className: 'pill', textContent: 'Remove', onclick: e => {
      if (!sure) { sure = true; e.currentTarget.textContent = `Tap again to remove ${n === 1 ? 'it' : `all ${n}`} for good`; return; }
      recall(); if (!resave(all => all.filter(s => !keys.has(one(s))))) return void (e.currentTarget.textContent = 'This browser didn’t let me change the list');
      items = items.filter(i => !keys.has(one(i))); choose(filter);
    } })));
  };
  const note = (t, ...buttons) => ui.end.replaceChildren(h('p', { textContent: t || `Swipe view ${VERSION}${skipped ? `. ${skipped} ad${skipped === 1 ? '' : 's'} left out` : ''}` }), ...(buttons.length ? [h('div', {}, ...buttons)] : []));

  // ---------- loading more, the way the site does it: by moving the page underneath down one screen.
  // It happens only when the person nears the end, and stops when nothing new comes.
  const scroller = () => {
    for (let e = items.findLast(i => i.el?.isConnected)?.el; e; e = up(e)) {
      if (e === document.body || e === document.documentElement) break;
      if (e.scrollHeight > e.clientHeight + 50 && /(auto|scroll)/.test(getComputedStyle(e).overflowY)) return e;
    }
    return document.scrollingElement || document.documentElement;
  };
  const tidy = e => (e.getAttribute('aria-label') || e.textContent.trim() || e.title || '').trim().replace(/\s+/g, ' ');
  const moreButton = () => [...document.querySelectorAll('button,[role="button"],a[href="#"],a:not([href])')].find(b => /^(load|show|see|view) more( posts| results| images| photos| videos| items)?$/i.test(tidy(b)) && b.getBoundingClientRect().width);
  // a row of page numbers: the link marked "next", or the number after the one that is shown
  const numbered = () => {
    for (const box of document.querySelectorAll('[class*="pagin" i],[class*="pager" i],[aria-label*="pagination" i]')) {
      const n = box.querySelector('a[class*="next" i],[class*="next" i] a[href]'); if (n) return n;
      const now = [...box.querySelectorAll('[aria-current],[class*="current" i],[class*="active" i],span,strong,b')].map(e => e.textContent.trim()).find(t => /^\d{1,5}$/.test(t));
      const a = now && [...box.querySelectorAll('a[href]')].find(a => a.textContent.trim() === String(+now + 1)); if (a) return a;
    }
    // a row without a telling name: at least two links that differ in their number only, and the number after the one shown
    const digits = [...document.querySelectorAll('a[href]')].filter(a => /^\d{1,5}$/.test(a.textContent.trim())), form = a => a.href.replace(/\d+/g, '#');
    for (const a of digits) for (let b = a.parentElement, i = 0; b && i < 3; b = b.parentElement, i++) {
      const row = digits.filter(x => b.contains(x)); if (row.length < 2) continue; if (b.textContent.length > 300 || row.some(x => form(x) !== form(row[0]))) break;
      const now = shownNumber(b); return now && row.find(x => +x.textContent === now + 1) || null;
    }
    return null;
  };
  // the number that is marked, or the only one that isn't a link
  const shownNumber = box => {
    const n = [...box.querySelectorAll('*')].filter(e => /^\d{1,5}$/.test(e.textContent.trim()) && !e.childElementCount), on1 = e => e.closest('[aria-current],[class*="current" i],[class*="active" i],[class*="selected" i]');
    const e = n.find(e => on1(e) && box.contains(on1(e)) && on1(e) !== box) || n.find(e => !e.closest('a[href],button,[role="button"],[onclick]')); return e ? +e.textContent : 0;
  };
  const nextPage = () => {
    const a = document.querySelector('a[rel~="next"],link[rel~="next"]') || [...document.querySelectorAll('a[href]')].find(a => /^(next|next page|older|older posts|next ?[›»→>]+|[›»→])$/i.test(tidy(a))) || numbered();
    return a && /^https?:/.test(a.href) && host(a.href) === location.hostname && a.href.split('#')[0] !== location.href.split('#')[0] ? a.href : '';
  };
  const COUNT = /^(?:(?:page|pg\.?|seite|p[aá]gina)\s*)?(\d{1,5})\s*(?:\/|of|out of|de|von|sur|di)\s*(\d{1,6})$/i, ONWARD = /^(next( page)?|older( posts)?|(next )?[›»→>❯▶]{1,2}|siguiente|suivante?|weiter|nächste( seite)?|pr[oó]xim[ao]|avanti|volgende|次へ|次のページ|下一页|다음)$/i;
  const showing = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && e.checkVisibility?.({ visibilityProperty: true }) !== false; };
  // controls on a picture or inside a post turn that post's own pictures, not the page
  const inPost = e => { if (e.closest('article,[role="article"],figure,dialog,[role="dialog"]')) return true; const r = e.getBoundingClientRect(); return items.some(i => { if (!i.el?.isConnected) return false; const q = i.el.getBoundingClientRect(); return q.width && r.left < q.right && r.right > q.left && r.top < q.bottom && r.bottom > q.top; }); };
  const usable = e => showing(e) && !e.disabled && e.getAttribute('aria-disabled') !== 'true' && !/(^|[\s_-])(disabled|inactive)(?=[\s_-]|$)/i.test(e.getAttribute('class') || '') && !inPost(e) && !isAd(e, '', e.href) && !(/^https?:/.test(e.href || '') && host(e.href) !== location.hostname);
  const PRESS = 'button,[role="button"],a,input[type="button"],[onclick],[class*="next" i]';
  const pager = () => {
    if (whole === location.href) return null;
    let count = null;
    for (const e of document.querySelectorAll('span,div,p,b,strong,li,td,label,small,h2,h3')) { if (e.childElementCount > 5 || e.textContent.length > 40) continue; const m = COUNT.exec(e.textContent.trim().replace(/\s+/g, ' ')); if (m && +m[1] > 0 && +m[1] <= +m[2] && +m[2] > 1 && showing(e) && !inPost(e)) { count = { e, a: +m[1], b: +m[2] }; if (e.childElementCount) continue; break; } }
    const out = { a: count?.a || 0, b: count?.b || 0 }, link = nextPage(); if (link && !acts(new URL(link))) return { ...out, link };
    if (count && count.a === count.b) return out;
    const near = []; for (let b = count?.e.parentElement, i = 0; b && b !== document.body && i < 4 && b.offsetHeight < 400; b = b.parentElement, i++) near.push(b);
    near.push(...document.querySelectorAll('[class*="pagin" i],[class*="pager" i],[aria-label*="pagination" i]'));
    for (const box of near) {
      const all = [...box.querySelectorAll(PRESS)].filter(usable), q = count?.e.getBoundingClientRect(), now = shownNumber(box);
      const n = all.find(e => ONWARD.test(tidy(e) || e.value || '')) || all.find(e => /(^|[\s_-])next(?=[\s_-]|$)/i.test(e.id + ' ' + (e.getAttribute('class') || '')))
        || q && all.find(e => { const r = e.getBoundingClientRect(); return !tidy(e) && e.querySelector('svg,img,i') && r.left >= q.right - 2 && Math.abs((r.top + r.bottom - q.top - q.bottom) / 2) < 30; }) // an arrow without words, right of the count
        || now && all.find(e => e.textContent.trim() === String(now + 1));
      if (n) return /^https?:/.test(n.href || '') && n.href.split('#')[0] !== location.href.split('#')[0] ? { ...out, link: n.href } : { ...out, press: n };
      const s = listOf(box); if (s) return { ...out, a: out.a || s.selectedIndex + 1, b: out.b || s.options.length, pick: s };
    }
    const s = listOf(document); if (s) return { a: s.selectedIndex + 1, b: s.options.length, pick: s };
    return count ? out : null;
  };
  // a list to choose a page from: its choices are the numbers from 1 up
  const listOf = box => [...box.querySelectorAll('select')].find(s => usable(s) && s.options.length > 1 && s.selectedIndex >= 0 && s.selectedIndex + 1 < s.options.length && [...s.options].every((o, i) => /^\D{0,8}\d{1,5}\D{0,12}$/.test(o.text.trim()) && parseInt(/\d+/.exec(o.text)) === i + 1));
  // an age, sign-in or "are you human" question is for the person, never passed by
  const ROBOT = /(verify|prove|confirm)( that)? you( a|')re (a )?human|are you (a )?(human|robot)|checking your browser|unusual traffic|too many requests/i;
  const stopSign = () => [...document.querySelectorAll('dialog[open],[role="dialog"],[class*="modal" i],[class*="overlay" i],[class*="popup" i],[class*="gate" i],form')].some(e => { if (!showing(e)) return false; const r = e.getBoundingClientRect(); if (r.width * r.height < innerWidth * innerHeight * .1) return false; const t = e.id + ' ' + e.getAttribute('class') + ' ' + e.textContent.slice(0, 600); return AGE.test(t) || ROBOT.test(t) || !!e.querySelector('input[type="password"]'); }) || [...document.querySelectorAll('iframe[src*="captcha" i],iframe[src*="challenge" i]')].some(e => showing(e) && e.offsetHeight > 60);
  const goMark = (v, grid) => store.set('go', v ? { t: Date.now(), host: location.hostname, post: !grid && at >= 0, filter: grid ? 'all' : filter } : null);
  let paging = false;
  const shown1 = () => { const m = media()[0].filter(e => /^(IMG|VIDEO)$/.test(e.tagName) && large(e)); return { n: m.length, sig: m.map(e => e.src || e.poster).join(), done: m.every(e => e.tagName === 'VIDEO' || e.complete) }; };
  // Some galleries already name every picture in the page's own data and only show the first page of it. Then the rest is listed from there, without asking the site for more pages
  let beyond1 = '', whole = ''; // tried on this address; everything is listed
  const beyond = () => {
    if (beyond1 === location.href) return 0; beyond1 = location.href; onRecord({ src: 'https://x/none0000.jpg' }); if (!data) return 0;
    const mine = items.filter(i => i.kind === 'photo' && i.y !== undefined && !i.set), adr = i => i.first || i.low || i.src, idOf = i => path(adr(i)).match(/\d{4,}/g) || [], keys = new Map();
    for (const i of mine.slice(0, 8)) for (const id of idOf(i)) for (const m of data.matchAll(new RegExp('"(\\w{1,20})"\\s*:\\s*"?' + id + '"?\\s*[,}]', 'g'))) { if (!keys.has(m[1])) keys.set(m[1], new Set()); keys.get(m[1]).add(i); }
    const [key, by] = [...keys].sort((a, b) => b[1].size - a[1].size)[0] || []; if (!key || by.size < 3) return 0;
    const all = [...data.matchAll(new RegExp('"' + key + '"\\s*:\\s*"?(\\d{4,})"?\\s*[,}]', 'g'))].map(m => m[1]), names = new Set(all), known1 = new Map();
    for (const i of mine) for (const id of idOf(i)) if (!known1.has(id) && names.has(id)) known1.set(id, i);
    // the pictures' addresses must be the same but for that number
    const forms = new Set([...known1].map(([id, i]) => adr(i).split(id).join(' '))), [form] = forms; if (forms.size !== 1 || known1.size < 3) return 0;
    const at0 = all.findLastIndex(id => known1.has(id)), one = known1.get(all[at0]), y = Math.max(...mine.map(i => i.y)); let n = 0;
    for (const id of all.slice(at0 + 1, at0 + 3000)) {
      const src = form.split(' ').join(id), k = keyOf(src); if (seen.has(k)) continue;
      const it = hold({ kind: 'photo', src, poster: '', key: k, low: '', y, link: '', text: '', site: one.site }, document.createElement('i')); seen.set(k, it); items.push(it); n++;
    }
    if (n) whole = location.href;
    return n;
  };
  const onward = async () => {
    if (chat()) return toast('That’s the oldest one here');
    if (paging || busy) return; const p = pager(), last = 'That’s the last one on this page';
    if (stopSign()) return toast('This site asks you something first. Close Swipe view to see it.');
    if (!p?.link && !p?.press && !p?.pick) return toast(p?.b && p.a === p.b ? 'That was the last page' : last);
    const say = p.a ? `Page ${p.a + 1}${p.b ? ' of ' + p.b : ''}` : 'Next page', before = items.length, i = at;
    goMark(true); toast(say, 7000);
    if (p.link) { location.href = p.link; return; }
    paging = true; const first1 = shown1();
    if (p.press) p.press.click(); else { p.pick.selectedIndex++; for (const t of ['input', 'change']) p.pick.dispatchEvent(new Event(t, { bubbles: true })); }
    // listed only when the new pictures are all there and stand still, or they would come in the order they happened to load
    let no = false, held1 = ''; for (const t = Date.now(); on && items.length === before && Date.now() - t < 8000;) {
      await wait(200); await calm(); if (no = stopSign()) break;
      const s = shown1(); if (s.sig !== first1.sig && s.n && s.sig === held1 && (s.done || Date.now() - t > 5000)) scan(); held1 = s.sig;
    }
    goMark(false); paging = false; if (!on) return;
    if (no) return toast('This site asks you something first. Close Swipe view to see it.');
    if (items.length === before) { note('', pageButton()); return toast('The next page brought nothing new'); }
    dry = 0; show(); note(''); toast(say);
    if (i >= 0 && at === i && list[i + 1]) step(1); else if (at < 0 && nearEnd(ui.grid)) more();
  };
  const pageButton = () => { const p = pager(); return p?.link || p?.press || p?.pick ? h('button', { className: 'pill main', textContent: p.a ? `Next page, ${p.a + 1}${p.b ? ' of ' + p.b : ''}` : 'Next page', onclick: () => onward() }) : ''; };
  // one tap, one batch: the message list is moved to its top once, which is how the site itself is asked for more
  const older = async () => {
    if (busy || !on) return; const box = items.findLast(i => i.el?.isConnected)?.el || document.querySelector('ol[data-list-id="chat-messages"] li'), row = document.querySelector('li[id^="chat-messages-"]'); let s = null;
    for (let e = box; e && e !== document.body; e = up(e)) if (e.scrollHeight > e.clientHeight + 50 && /(auto|scroll)/.test(getComputedStyle(e).overflowY)) { s = e; break; }
    if (!s) return toast('No older messages found'); busy = true; ui.older.disabled = true; note('Loading older messages');
    const before = items.length, top = row?.id; s.scrollTop = 0;
    for (const t = Date.now(); on && Date.now() - t < 5000;) { await wait(250); if (document.querySelector('li[id^="chat-messages-"]')?.id !== top) { await wait(400); break; } }
    if (row?.isConnected && s.scrollTop < 400) row.scrollIntoView(now({ block: 'start' })); // away from the top, or the site would go on loading
    await calm(); if (on) scan(); busy = false; ui.older.disabled = false; if (!on) return;
    const n = items.length - before; show(); finished(); ui.older.hidden = at < 0 || at < list.length - 1; if (at >= 0) sides(list[at]);
    const say = n ? `${n} more` : document.querySelector('li[id^="chat-messages-"]')?.id === top ? 'No older messages came' : 'No pictures in those. Tap again for older ones.'; toast(say);
    if (at < 0 && !n) note(say, h('button', { className: 'pill main', textContent: 'Load older messages', onclick: () => older() }));
  };
  const finished = () => {
    if (chat()) return note(asked ? told() : items.length ? 'These are the pictures in the messages on the page, newest first.' : 'No pictures in the messages on the page.', h('button', { className: 'pill main', textContent: 'Load older messages', onclick: () => older() }));
    if (!asked && beyond()) { show(); note(''); return; }
    if (asked && (seeking || seekSoon)) return tellRead();
    const b = [], m = moreButton(), n = pageButton();
    const pill = (t, onclick, cls = 'pill') => h('button', { className: cls, textContent: t, onclick });
    if (m) b.push(pill('Load more', () => { m.click(); dry = 0; wait(600).then(more); }, 'pill main'));
    if (n) b.push(n);
    if (asked && read0 >= MOST && misses < 99 && unread().length) b.push(pill('Keep looking', () => { read0 = none0 = lost0 = 0; seekTags(); }, 'pill main'));
    b.push(pill('Look again', () => { dry = 0; more(); })); const o = ownSearch(); if (o) b.push(o);
    note(asked ? told() : list.length ? 'That’s everything loaded on this page.' : `No ${{ photo: 'photos', gif: 'GIFs', video: 'videos' }[filter] || 'photos or videos'} found on this page.`, ...b);
  };
  const told = () => !list.length && items.some(i => i.adult) && barred(pageWords()) ? 'Search is off on this page because of words in its title.' : !list.length && !seeking && !seekSoon && !items.some(i => i.far) && wordless() ? `No match for “${asked.text}”. The pictures on this page come without words, so there is little to search here.` : asked.parts.length && asked.parts.every(p => p.aid !== undefined) && !prefs.adult ? 'That word is on the adult list, which is off. You can turn it on in ' + (MENU ? 'the Tampermonkey menu.' : 'the settings.') : `${list.length || 'No'} ${list.length === 1 ? 'post matches' : 'posts match'} “${asked.text}”, out of ${items.length} so far.${slowTo > Date.now() ? ' This site asked for a slower pace. The next posts follow in a minute.' : seeking || seekSoon ? ` Opening posts to read their tags: ${items.filter(i => i.far).length} read.` : ''}`;
  // the site's own search box, for looking further than this page. It is only used when the person taps the button that says so
  const ownSearch = () => {
    const q = asked?.text; if (!q || barred(q) || asked.parts.some(p => p.aid !== undefined) && !prefs.adult) return '';
    const box = [...document.querySelectorAll('form input[type="search"],form input[name="q" i],form input[name="s" i],form input[name*="search" i],form input[name*="query" i],form input[name^="keyword" i],form input[name="term" i],form input[id*="search" i]')].find(e => {
      if (!/^(search|text|)$/.test(e.type) || e.disabled || e.readOnly || e.form.querySelector('[type="password"],[type="email"],textarea')) return false;
      try { const u = new URL(e.form.getAttribute('action') || location.href, location.href), a = location.hostname.replace(/^www\./, ''), b = u.hostname.replace(/^www\./, ''); return /^https?:$/.test(u.protocol) && (a === b || a.endsWith('.' + b) || b.endsWith('.' + a)); } catch { return false; }
    });
    return box && h('button', { className: 'pill', textContent: `Search all of ${location.hostname.replace(/^www\./, '')} for “${q.slice(0, 40)}”`, onclick: () => {
      goMark(true); box.value = q; for (const t of ['input', 'change']) box.dispatchEvent(new Event(t, { bubbles: true }));
      const f = box.form; f.removeAttribute('target'); f.requestSubmit();
    } });
  };
  // ---------- reading the posts' own pages while a search runs
  let seeking = null, seekSoon = 0, read0 = 0, none0 = 0, lost0 = 0; // pages read for this search; pages in a row without tags; pages in a row that failed
  const MOST = 60; // pages for one search, then it asks
  const unread = () => { const out = new Set(); for (const it of items) { const at = atOf(it); if (at && !wordsBy.has(at) && !isFile(path(at))) out.add(at); } return [...out]; };
  const canSeek = () => on && !!asked && filter !== 'saved' && misses < 99 && lost0 < 3 && none0 < 6 && !(items.some(i => i.adult) && barred(pageWords()));
  const stopSeek = () => { clearTimeout(seekSoon); seekSoon = 0; seeking?.abort(); };
  const seekNext = ms => { ms = Math.max(ms, slowTo - Date.now()); if (!seeking && !seekSoon && read0 < MOST && canSeek() && unread().length) seekSoon = setTimeout(() => { seekSoon = 0; seekTags(); }, ms); };
  const unlist = it => { const i = list.indexOf(it); if (i < 0) return; list.splice(i, 1); [...ui.tiles.children].find(b => b.it === it)?.remove(); };
  // results fill in at the end of the grid, so nothing moves under a finger
  const fitIn = at0 => {
    const fresh = new Set(items.slice(0, poured)); let n = 0;
    for (const it of fresh) if (atOf(it) === at0) { const had = list.includes(it); if (matches(it)) { if (!had) { add(it); n++; } } else if (had && ui.reel.hidden) unlist(it); }
    show(); return n;
  };
  // only the words change while it reads: a button that is replaced under a finger would lose the tap
  let line0 = null;
  const tellRead = () => {
    if (!on || busy || filter === 'saved') return;
    if (line0?.isConnected && line0.of === asked) { line0.textContent = told(); return; }
    note(told(), h('button', { className: 'pill', textContent: 'Stop', onclick: () => { stopSeek(); read0 = MOST; } }), ...[ownSearch()].filter(Boolean)); line0 = ui.end.querySelector('p'); line0.of = asked;
  };
  let free0 = 0; // when the next page may be asked for
  const seekTags = async () => {
    if (seeking || !canSeek()) return; if (slowTo > Date.now()) return seekNext(0); const all = seeking = new AbortController(), taken = new Set();
    const one = async () => {
      while (!all.signal.aborted && canSeek() && read0 < MOST) {
        await calm(); const at0 = unread().find(u => !taken.has(u)); if (!at0 || all.signal.aborted) return;
        const t0 = Date.now(), turn1 = Math.max(t0, free0); free0 = turn1 + pace; taken.add(at0); if (turn1 > t0) await wait(turn1 - t0); if (all.signal.aborted || slowTo > Date.now()) return;
        read0++; tellRead();
        const c = new AbortController(), end = () => c.abort(), t = setTimeout(end, 15000); all.signal.addEventListener('abort', end, { once: true });
        let p = null, failed = false; try { p = await readPage(at0, c.signal, true); } catch { failed = true; }
        clearTimeout(t); all.signal.removeEventListener('abort', end); if (all.signal.aborted) return;
        if (slowTo > Date.now()) return;
        if (!p) c.abort(); // not a page: don't load the rest of it
        lost0 = p?.words ? 0 : lost0 + 1; if (p?.words) none0 = p.words.tags.length ? 0 : none0 + 1;
        if (!wordsBy.has(at0)) tell(at0, null);
        if (!on || !asked) return;
        if (p?.words) fitIn(at0); tellRead();
      }
    };
    await Promise.all([one(), one()]); const cut = all.signal.aborted; if (seeking === all) seeking = null;
    if (!on || !asked || filter === 'saved') return; show(); if (slowTo > Date.now()) { tellRead(); return; }
    if (!cut && !busy && (ui.reel.hidden ? nearEnd(ui.grid) : at > list.length - AHEAD && !lifted)) more(); else if (!busy) dry >= 4 ? finished() : askOn();
  };
  const askOn = () => note(told(), ...(read0 >= MOST || hunted > 7 ? [h('button', { className: 'pill main', textContent: 'Keep looking', onclick: () => { hunted = read0 = none0 = lost0 = 0; if (unread().length && canSeek()) seekTags(); else more(); } })] : []), ...[ownSearch()].filter(Boolean));
  // resolves at the page's next change, or after this long
  let stir = () => {};
  const change = ms => new Promise(r => { const t = setTimeout(r, ms); stir = () => { stir = () => {}; clearTimeout(t); setTimeout(r, 40); }; });
  const more = async () => {
    if (busy || !on || PRIVATE || filter === 'saved') return;
    if (chat()) return finished();
    if (asked && (seeking || seekSoon)) return tellRead(); // first the posts that are here already
    if (dry >= 4) return finished();
    // a search doesn't pull in the whole site by itself: it looks a few screens further, then asks
    if (asked && (read0 >= MOST || hunted++ > 7)) return askOn();
    busy = true; note('Loading more');
    const before = items.length, s = scroller();
    const bottom = () => s.scrollTop + s.clientHeight > s.scrollHeight - 4;
    // a long page that is listed already: after a few screens without anything new, go straight to its last post
    const end = dry > .7 && items.findLast(i => i.el?.isConnected)?.el;
    if (end && end.getBoundingClientRect().top > innerHeight * 2) end.scrollIntoView(now({ block: 'end' })); else s.scrollBy(now({ top: s.clientHeight * .9 }));
    if (bottom() && moreButton() && ui.reel.hidden) { scan(); show(); busy = false; if (items.length === before) return finished(); return; }
    for (const t = Date.now(); on && items.length === before && Date.now() - t < (bottom() ? 2700 : 300);) { await change(300); await calm(); scan(); }
    show(); busy = false;
    if (!on || filter === 'saved') return;
    dry = items.length !== before ? 0 : dry + (bottom() ? 4 : .2); // keep going down a long page, stop at its end
    if (!ui.reel.hidden) bring(list[at]); // looking for more moved the page away from this post
    if (dry >= 4) finished();
    else if (ui.reel.hidden ? nearEnd(ui.grid) : at > list.length - AHEAD && !lifted) more();
    else note(asked ? told() : '');
  };

  // ---------- playing
  let paused = false, lifted = null, tick = 0, beat = 0, shownAt = 0, last = 0;
  const cards = new Map(); // only the post on screen and its neighbours exist as cards
  const setSound = () => {
    if (live) { live.muted = !loud; if (loud && !live.volume) live.volume = 1; }
    ui.sound.replaceChildren(icon(loud ? 'loud' : 'mute')); ui.sound.setAttribute('aria-label', loud ? 'Turn sound off' : 'Turn sound on');
  };
  const quiet = () => { for (const r of places) for (const v of r.querySelectorAll('video')) if (v !== live) v.pause(); };
  const free = v => { v.pause(); v.removeAttribute('src'); v.load(); };
  const remove = i => { const c = cards.get(i); if (!c) return; c.querySelectorAll('video').forEach(free); c.remove(); cards.delete(i); };
  const empty = () => { for (const i of [...cards.keys()]) remove(i); };
  const reveal = e => { e.classList.remove('late'); e.classList.add('in'); };
  const direct = it => it.kind === 'video' && /^(https?|data):/.test(it.src) && !it.failed;

  // Some sites stream video in pieces that only their own player can use. Then show that player itself:
  // lift it to the front without moving it in the page, and put it back afterwards.
  const lift = (v, i) => {
    if (lifted?.v === v) { lifted.i = i; return; }
    drop();
    lifted = { v, i, style: v.getAttribute('style'), pop: v.getAttribute('popover'), loop: v.loop };
    v.loop = !advert(v); // an advert must be able to end, or the video never comes
    for (const [k, x] of Object.entries({ position: 'fixed', inset: '0', width: '100%', height: '100%', 'max-width': 'none', 'max-height': 'none', margin: '0', padding: '0', border: '0', 'object-fit': 'contain', background: 'none', visibility: 'visible', display: 'block', 'pointer-events': 'none', 'z-index': '2147483647', transition: 'none', animation: 'none' })) v.style.setProperty(k, x, 'important');
    pin();
    v.style.opacity = '1'; // these two stay open to animation, so the player moves together with its card
    v.setAttribute('popover', 'manual');
    try { v.showPopover(); } catch {}
    layout(); front(ui.hud); cards.get(i)?.classList.add('under'); // the still picture goes once the player covers it
    ease(v, [{ opacity: 0 }, { opacity: 1 }], 140); // the still picture is right behind it
  };
  const drop = () => {
    if (!lifted) return;
    const { v, i, style, pop, loop } = lifted; lifted = null; cards.get(i)?.classList.remove('under');
    v.getAnimations().forEach(a => a.cancel());
    v.loop = loop; v.playbackRate = 1; if (v !== live) v.pause(); try { v.hidePopover(); } catch {}
    pop === null ? v.removeAttribute('popover') : v.setAttribute('popover', pop);
    style === null ? v.removeAttribute('style') : v.setAttribute('style', style);
  };
  // leaves the current post: silent at once, but its picture stays until it has moved off the screen
  const stop = () => {
    clearInterval(tick); clearTimeout(tapTimer); tapTimer = 0; clearTimeout(bringing);
    cancelAnimationFrame(coasting); if (zoom.z > 1) { const c = cards.get(at); base = zoom.z = 1; zoom.x = zoom.y = 0; if (c) for (const m of c.querySelectorAll('img,video')) m.style.transform = rest(c); layout(); }
    if (live) { live.pause(); live.playbackRate = 1; } live = null; paused = false;
    ui.fail.hidden = ui.seek.hidden = ui.busy.hidden = ui.fast.hidden = true;
  };
  let bringing = 0;
  const spot = it => it?.el && it.el === lifted?.v ? it.el.closest('article,[role="article"],li') || up(it.el) : it?.el?.isConnected ? it.el : boxOn(it); // a lifted player no longer marks its place on the page
  const bring = it => { if (chat()) return; it = it?.of || it; const e = spot(it); if (e?.isConnected) e.scrollIntoView(now({ block: 'center' })); else if (it?.y !== undefined) scrollTo(now({ top: it.y - innerHeight / 3 })); };
  const failed = it => {
    const v = it.el?.tagName === 'VIDEO' ? it.el : null;
    const facts = h('small', { hidden: true, textContent: `${VERSION}, ${location.hostname}, ${it.src ? it.src.slice(0, 5) : 'no address'}, ${v ? `player ${v.readyState}/${v.networkState}${v.error ? ', error ' + v.error.code : ''}` : 'no player'}` });
    ui.fail.replaceChildren(h('div', { textContent: 'This video won’t play here.' }),
      ...(it.el ? [h('button', { className: 'pill', textContent: 'Show it on the page', onclick: () => leave() })] : []),
      h('button', { className: 'less', textContent: 'Details', onclick: e => { facts.hidden = false; e.target.remove(); } }), facts);
    ui.fail.hidden = false;
  };
  // a video without a still picture gets one from the video itself, for its tile and for coming back to it; it stays in this tab's memory
  const snap = it => {
    const v = it.el; if (it.low || it.poster || it.noSnap || !v?.videoWidth || v.readyState < 2) return;
    it.low = 'x';
    try { const c = h('canvas', { width: 270, height: Math.round(270 * v.videoHeight / v.videoWidth) }); c.getContext('2d').drawImage(v, 0, 0, c.width, c.height); it.low = c.toDataURL('image/jpeg', .7); it.redraw?.(); } catch { it.low = ''; it.noSnap = 1; }
  };
  const start = v => {
    live = v; if (v.muted === loud) setSound();
    if (!paused && v.paused) v.play().catch(e => { if (e.name === 'NotAllowedError' && !v.muted) { loud = false; setSound(); v.play().catch(() => {}); } });
  };
  const theirs = it => {
    clearInterval(tick);
    if (it.y === undefined) return failed(it); // a saved post from another page
    const since = Date.now(); let asked = false, moved = false, heard = null, called = 0;
    const step = () => {
      if (list[at] !== it) return clearInterval(tick);
      if (moving || g) return; // never work while a swipe is under way
      strayed(it); const v = it.el, late = Date.now() - since;
      if (v?.isConnected && v.tagName === 'VIDEO') {
        if (v !== heard) { heard = v; v.addEventListener('loadeddata', () => { if (list[at] === it) step(); }, { once: true }); }
        if (lifted?.v === v) v.loop = !advert(v);
        if (v.readyState > 1) { lift(v, at); ui.fail.hidden = true; }
        if (v.currentTime > 0 && !v.paused) { moved = true; if (v.currentTime > .15) snap(it); }
        else if (!v.currentSrc && !v.src && !v.querySelector('source') && late > 500 + called * 1500 && called < 5) { called++; bring(it); if (called > 1 && !chat()) scroller().scrollBy(now({ top: 2 })); }
        // the site may pause it or mute it again, since it believes nobody is looking
        if (!moved || late < 8000 || lifted) start(v);
      } else {
        scan();
        const gone = !v?.isConnected || v.tagName !== 'VIDEO' && !!it.box;
        if (gone && !moved && (!called || late > called * 1500)) { called++; bring(it); if (called > 1 && !chat()) (scroller()).scrollBy(now({ top: 2 })); } // the site gives it a player again once it has been on the screen for a moment
        if (late > 700 && !moved && !asked) { if (!gone) bring(it); if (late > 1500) { asked = true; it.el?.closest('[data-testid="videoPlayer"],[data-testid="videoComponent"]')?.querySelector('[data-testid="playButton"]')?.click(); } }
      }
      if (it.thumb && !moved && late > 5000 && !(v?.tagName === 'VIDEO' && v.readyState)) { clearInterval(tick); it.kind = 'photo'; it.src = it.poster; it.poster = ''; it.redraw?.(); about(it); show(); return; } // a picture after all
      if (late > (it.failed ? 4000 : 9000) && !(v?.readyState > 1) && ui.fail.hidden) failed(it);
    };
    tick = setInterval(step, 150); step();
  };
  const mine = (i, it, given) => {
    const c = cards.get(i); let v = given || c.querySelector('video');
    if (!v) { v = film(it); c.append(v); }
    const give = () => { clearInterval(tick); if (list[at] === it && live === v) { it.failed = true; live = null; free(v); v.remove(); theirs(it); } };
    v.onerror = () => { if (v.getAttribute('src')) give(); };
    if (v.error) { live = v; return give(); }
    v.preload = 'auto'; start(v);
    let since = Date.now(); v.onprogress = () => { since = Date.now(); };
    clearInterval(tick);
    tick = setInterval(() => { if (v.readyState > 1) clearInterval(tick); else if (Date.now() - since > 7000) give(); }, 300);
  };
  // the thumbnail on the screen turns out to be a video: its player takes over
  turned = async it => {
    for (const o of items) if (o.kind === 'photo' && o.sort && o.sort === it.sort) asVideo(o);
    if (list[at] !== it) return;
    await calm(); if (!on || list[at] !== it) return;
    ask?.stop.abort(); about(it); setSound(); direct(it) ? mine(at, it) : theirs(it);
  };
  // our own player for a plain video file: over the still picture, and shown only once it has a frame to show
  const film = it => {
    const v = h('video', { className: 'late', loop: true, playsInline: true, muted: !loud, preload: 'auto' });
    v.addEventListener('loadeddata', () => reveal(v), { once: true });
    v.src = it.src;
    return v;
  };
  // around a picture that doesn't fill the screen: a tiny soft copy of it, stretched.
  // It is drawn once, when the swipe is over, so nothing is blurred while cards move.
  const glow = async c => {
    await wait(200); await calm();
    const m = [...c.querySelectorAll('img')].find(m => m.complete && m.naturalWidth);
    if (!m || c !== cards.get(at) || c.classList.contains('lit') || m.naturalWidth * m.naturalHeight > 3e6) return;
    const w = m.naturalWidth, t = m.naturalHeight, k = Math.max(27 / w, 48 / t) * 1.3;
    const s = h('canvas', { width: 27, height: 48 }), x = s.getContext('2d', { alpha: false });
    x.filter = 'blur(4px) saturate(1.25) brightness(.34)';
    x.drawImage(m, (27 - w * k) / 2, (48 - t * k) / 2, w * k, t * k);
    c.prepend(s); c.classList.add('lit'); ease(s, [{ opacity: 0 }, { opacity: 1 }], 300);
  };
  const picture = (c, it) => {
    const big = it.kind === 'photo' ? it.src : it.poster, low = it.low && it.low !== big ? it.low : '';
    const words = () => c.append(h('p', { textContent: it.link ? 'This picture can’t be shown from here. Tap Open post to see it on its site.' : 'This picture didn’t load.' }));
    if (low) c.append(h('img', { src: low, alt: '', draggable: false, onload: () => { fitTall(c); glow(c); } }));
    if (!big) { if (it.piece) c.append(cutOut(it.piece)); return; }
    const m = h('img', { className: 'late', alt: it.text || '', draggable: false, decoding: 'async' });
    m.onload = () => { fitTall(c); reveal(m); glow(c); };
    m.onerror = () => {
      const s = it.small || !it.of && it.el?.currentSrc;
      if (low) m.remove(); else if (s && s !== m.src && m.dataset.again !== '1') { m.dataset.again = '1'; m.src = s; } else { m.remove(); if (it.kind === 'photo') words(); }
    };
    if (mainOf(host(big))) m.referrerPolicy = 'no-referrer';
    m.src = big; c.append(m);
  };
  // when the post on the screen is only a small preview, the full picture takes its place, softly and without moving anything
  let ask = null, small0 = 0;
  // the clip on screen is a small copy, and the post's page has a bigger one: it goes on from the same moment
  const biggerClip = async (it, i, stop) => {
    const clipOf = () => cards.get(i)?.querySelector('video'); let v = clipOf();
    for (let n = 0; n < 50 && !stop.aborted && !(v?.videoWidth); n++) { await wait(200); v = clipOf(); }
    if (stop.aborted || !v?.videoWidth) return;
    const W = ui.reel.clientWidth * devicePixelRatio, H = ui.reel.clientHeight * devicePixelRatio, w = v.videoWidth, src = it.src; it.full = 1;
    if (Math.min(W / w, H / v.videoHeight) < 1.6 || misses > 3) return;
    const to = pageOf(it), found = to && await readPage(to, stop).catch(() => null); if (stop.aborted || !found?.films?.length || banned(it)) return;
    const name = clipName(src), poster = nameIn(it.poster), own = found.films.filter(u => u !== src && [name, poster].some(n => n && clipName(u) === n)), alone = !items.some(o => o !== it && o.link === it.link) && new Set(found.films.map(clipName)).size === 1;
    const u = bestClip(own.length ? own : alone ? found.films.filter(u => u !== src) : []); if (!u) return;
    const b = film({ src: u }); b.muted = true;
    const ready = () => new Promise(done => { const end = ok => { clearTimeout(t); done(ok); }, t = setTimeout(end, 25000, false); b.oncanplay = () => end(true); b.onerror = () => end(false); stop.addEventListener('abort', () => end(false), { once: true }); });
    const drop1 = () => { if (!b.isConnected) free(b); };
    if (!await ready() || b.videoWidth < w * 1.2) return drop1();
    const same = Math.abs(b.duration / v.duration - 1) < .1;
    if (same && v.currentTime > .3) { const wanted = ready(); b.currentTime = Math.min(v.currentTime + .15, b.duration - .1); await wanted; }
    await calm(); misses = 0; v = clipOf();
    if (stop.aborted || !on || !v || list[i] !== it || it.src !== src) return drop1();
    it.full = 2; it.src = u;
    if (isSaved(it)) resave(all => { for (const o of all) if (o.key === it.key.slice(0, 4000)) o.src = web(u) || o.src; return all; });
    const playing = live === v; b.muted = v.muted; b.className = 'in'; v.after(b); if (playing) { if (same) b.currentTime = v.currentTime; mine(i, it, b); }
    setTimeout(() => { free(v); v.remove(); }, 90);
  };
  // a thin moving line while the full picture of the post on screen is on its way
  let slow0 = 0;
  const waiting = () => { clearTimeout(slow0); ui.wait.hidden = true; slow0 = setTimeout(() => { if (on && ask && list[at] === ask.it && ask.it.kind === 'photo') ui.wait.hidden = false; }, 900); };
  const sharpen = i => {
    if (i === at) waiting();
    const it = list[i], c = cards.get(i);
    if (i === at && it) { if (it.away) toast(it.away); else if (/^Tap Open post to see/.test(ui.toast.textContent)) ui.toast.hidden = true; }
    if (!prefs.full || !it || !c || it.full || banned(it) || watching(it) || it.kind !== 'photo' && !(direct(it) && it.link)) return null;
    if (ask?.it === it) return ask.done;
    ask?.stop.abort();
    const stop = new AbortController(), s = stop.signal, mine = ask = { it, stop };
    let more1 = 0, late = 0; const limit = () => {
      if (arriving.has(s) && more1++ < 6) return late = setTimeout(limit, 15000);
      it.full = arriving.has(s) && !it.slow ? 0 : 1; it.slow = true; stop.abort(); // one more try when the person comes back to it
      if (arriving.has(s) && list[at] === it) toast('The full picture takes too long to arrive. The small one stays.');
    };
    late = setTimeout(limit, sortFor(it) === 'photo' ? 20000 : 60000); waiting();
    mine.done = (async () => {
      if (it.kind === 'video') return biggerClip(it, i, s);
      const pics = () => [...c.querySelectorAll('img')];
      while (!s.aborted && pics().some(m => !m.complete)) await wait(120); // its own copies come first
      if (s.aborted) return;
      const m = pics().filter(m => m.naturalWidth).pop(), W = ui.reel.clientWidth * devicePixelRatio, H = ui.reel.clientHeight * devicePixelRatio;
      if (m && (Math.min(W / m.naturalWidth, H / m.naturalHeight) < 1.6)) { it.full = 1; return; }
      const to = hosted(it), n = await fuller(it, m, s).catch(() => null) || to && !s.aborted && await fromHost(it, to, s).catch(() => null);
      if (s.aborted) return;
      if (to && !n) { it.full = 1; it.away = 'Tap Open post to see the full picture on ' + to.name; if (list[at] === it) toast(it.away); return; }
      it.full = 1;
      if (!n) { if (m && !prefs.told?.[location.hostname] && ++small0 > 2 && list[at] && (list[at] === it || list[at].full === 1)) { (prefs.told ||= {})[location.hostname] = 1; savePrefs(); toast('Only small pictures here so far. Open one big on the page itself, then come back: Swipe view learns how the site does it.', 5200); } return; }
      it.full = 2; misses = 0; if (!to) learn(small(it), n.src, it);
      if (n.clip) { await calm(); it.sort = ''; if (sortFor(it) === 'gif') it.gif = true; it.kind = 'video'; it.poster = it.src || it.low; it.src = n.clip; it.redraw?.(); if (on && list[at] === it) setTimeout(() => turned(it)); return; }
      await n.decode().catch(() => {}); await calm();
      if (m) { it.first ||= small(it); it.low = m.src; } it.src = n.src;
      if (isSaved(it)) resave(all => { for (const o of all) if (o.key === it.key.slice(0, 4000)) o.src = web(it.src) || o.src; return all; });
      const shape = m ? n.naturalWidth / n.naturalHeight / (m.naturalWidth / m.naturalHeight) : 1;
      while (on && list[at] === it && zoom.z > base && Math.abs(shape - 1) > .03) await wait(200); // another shape would jump under the fingers
      if (!on || cards.get(i) !== c || list[i] !== it) return;
      c.querySelector('p')?.remove(); n.alt = it.text || ''; n.className = 'late'; n.style.transform = i === at ? zoomed() : rest(c);
      c.append(n); void n.offsetWidth; fitTall(c); reveal(n); glow(c);
    })().finally(() => { clearTimeout(late); if (ask === mine) { ask = null; ui.wait.hidden = true; } });
    return mine.done;
  };
  // ---------- a preview that leads to a video's own page: that page is shown in a frame, with only its player in sight
  const TIME = /(^|\s)\d{1,2}:\d\d(:\d\d)?(\s|$)/, WATCHY = /(^|\/)(watch|videos?|view_video|clip)([-_./]?\w*)(\/|\.|$)/i;
  const watching = it => {
    if (it?.kind !== 'photo' || !it.link || it.watched) return false;
    let to; try { to = new URL(it.link); } catch { return false; }
    if (to.origin !== location.origin || to.href.split('#')[0] === location.href.split('#')[0] || CLOSED.test(to.hostname) || acts(to)) return false;
    const box = it.el?.closest?.('a')?.parentElement; return WATCHY.test(to.pathname) || !!box && box.querySelectorAll('img').length < 3 && TIME.test(box.innerText || '');
  };
  const watchPage = (it, c) => {
    if (c.querySelector('iframe')) return;
    const was = it.kind, f = h('iframe', { className: 'late', allow: 'autoplay; fullscreen; encrypted-media' });
    f.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms'); // it can't open windows or take this tab elsewhere
    let n = 0, loaded = 0, box = null, since = 0;
    const shutOut = e => { if (/^(frame|child|default)-src/.test(e.effectiveDirective) && it.link.startsWith(e.blockedURI)) back(); }; // this page allows no frames
    const end = () => { clearInterval(t); document.removeEventListener('securitypolicyviolation', shutOut); };
    const back = words => { end(); f.remove(); it.watched = it.full = 1; if (was !== it.kind || it.kind === 'embed') { it.kind = 'photo'; it.src = it.poster; } if (list[at] === it) { about(it); if (words) toast(words); } };
    f.onload = () => { loaded ||= n + 1; };
    document.addEventListener('securitypolicyviolation', shutOut); f.src = it.link; c.append(f);
    const t = setInterval(() => {
      if (!f.isConnected) return end();
      n++; let d; try { d = f.contentDocument; } catch {}
      if (loaded && !d) return back(); // the page refuses to be framed
      if (d?.body && d.URL !== 'about:blank' && ageShown(d)) return back('This site asks your age first. Tap Open to answer it there.');
      const v = d && [...d.querySelectorAll('video')].sort((x, y) => y.offsetWidth * y.offsetHeight - x.offsetWidth * x.offsetHeight)[0];
      if (!v && loaded && n > loaded + 16 || !since && n > 80) return back(); // for members, or nothing plays: the preview and Open stay
      if (!v || d.readyState === 'loading') return;
      if (!box?.isConnected) {
        try { tell(atOf(it) || it.link, wordsIn(d, it.link, '')); } catch {} if (banned(it)) return back();
        box = v.closest('#player,[class*="player" i],[id*="player" i]') || v.parentElement;
        const s = h('style', { textContent: '[data-sv-way]{transform:none!important;filter:none!important;contain:none!important}[data-sv-box]{position:fixed!important;inset:0!important;width:100%!important;height:100%!important;max-width:none!important;max-height:none!important;margin:0!important;z-index:2147483646!important;background:#000!important}' }); d.head.append(s);
        for (let e = box; e && e !== d.documentElement; e = e.parentElement) e.toggleAttribute(e === box ? 'data-sv-box' : 'data-sv-way', true);
        reveal(f); if (it.kind === 'photo') { it.poster = it.src; it.src = it.link; it.kind = 'embed'; it.page = 1; if (list[at] === it) about(it); }
      }
      if (v.currentTime > 0) { since ||= Date.now(); if (Date.now() - since > 5000) end(); return; } // an age question may still come up in the first seconds
      if (n % 6 === 1) { v.muted = true; if (v.currentSrc || v.querySelector('source')) v.play().catch(() => {}); else box.querySelector(':is(button,[role="button"],div)[class*="play" i]')?.click(); }
    }, 150);
  };
  const embed = (c, it) => {
    if (c.querySelector('iframe')) return;
    if (it.page) return watchPage(it, c);
    let u = it.src;
    try { const x = new URL(u); for (const k of ['autoplay', 'mute', 'muted', 'playsinline']) x.searchParams.set(k, '1'); u = x.href; } catch {}
    const f = h('iframe', { allow: 'autoplay; fullscreen; encrypted-media' }); if (PRIVATE && !EMBED.test(u)) f.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms');
    f.src = u; c.append(f);
  };
  const mount = i => {
    const it = list[i];
    if (!it || cards.has(i)) return;
    const c = h('div', { className: 'card' });
    cards.set(i, c); picture(c, it); ui.reel.append(c);
  };
  // a few times a second while swiping: the position bar, the like button's state, moving on by itself
  let beats = 0;
  const pulse = () => {
    const it = list[at];
    if (!it || moving || g?.mode) return;
    const d = live?.duration, t = live?.currentTime || 0, c = cards.get(at), age = Date.now() - shownAt;
    ui.seek.hidden = !(d > 0 && isFinite(d)) || zoom.z > base;
    const ready = it.kind === 'video' ? live && (live.readyState > 2 || paused) : it.kind === 'embed' || !c?.querySelector('img') || [...c.querySelectorAll('img')].some(m => m.complete && m.naturalWidth);
    ui.busy.hidden = !!ready || age < 400 || !ui.fail.hidden;
    if (!(++beats % 4)) showLike(it);
    if (prefs.auto && ui.put.hidden && !paused && zoom.z === base && it.kind !== 'embed') {
      const done = live ? t < last - 1 || !live.loop && live.ended : it.kind === 'photo' && age > (base > 1 ? 15000 : 5000);
      if (done || !ui.fail.hidden && age > 14000) { if (list[at + 1]) return go(1); if (!busy && dry < 4) more(); }
    }
    last = t;
  };
  const pause = () => {
    if (!live) return;
    paused = !live.paused; paused ? live.pause() : live.play().catch(() => {});
    badge(paused ? at : -1); layout();
    if (paused) ease(ui.paused, [{ opacity: 0, transform: shift(at) + ' scale(1.3)' }, { opacity: 1, transform: shift(at) }], 160);
  };
  let pausedAt = -1; // the post that shows the big icon; it moves away together with that post
  const badge = i => { pausedAt = i; ui.paused.toggleAttribute('hidden', i < 0); };

  // ---------- zoom
  const zoom = { z: 1, x: 0, y: 0 };
  let base = 1; // how far the current picture is enlarged at rest: more than 1 for a long strip
  const reach = m => { const w = m?.naturalWidth || 1, t = m?.naturalHeight || 1; return Math.max(0, (t * ui.reel.clientWidth / w - ui.reel.clientHeight) / 2); };
  const fitTall = c => {
    const m = [...c.querySelectorAll('img')].filter(m => m.naturalWidth).pop(); if (!m || !ui.reel.clientWidth) return;
    const W = ui.reel.clientWidth, H = ui.reel.clientHeight, z = W / (m.naturalWidth * Math.min(W / m.naturalWidth, H / m.naturalHeight)), was = c.fit;
    c.fit = z > 1.45 && m.naturalHeight > m.naturalWidth * 2.2 ? { z, y: reach(m) } : null;
    if (c === cards.get(at)) { if (!was !== !c.fit && zoom.z === base) level(); } else for (const m of c.querySelectorAll('img')) m.style.transform = rest(c);
  };
  const rest = c => c?.fit ? `translate(0px,${c.fit.y}px) scale(${c.fit.z})` : 'none';
  const level = () => { const f = cards.get(at)?.fit; base = f?.z || 1; zoom.z = base; zoom.x = 0; zoom.y = f?.y || 0; layout(); };
  // a strip scrolls on after the finger has left
  let coasting = 0;
  const coast = v => {
    cancelAnimationFrame(coasting); let t0 = performance.now();
    const run = t => { const dt = Math.min(40, Math.max(1, t - t0)); t0 = t; const y = zoom.y; if (at < 0 || base === 1 || moving) return; zoomTo(zoom.z, 0, 0, 0, v * dt); v *= .9965 ** dt; if (Math.abs(v) > .03 && zoom.y !== y) coasting = requestAnimationFrame(run); };
    coasting = requestAnimationFrame(run);
  };
  const strip = dir => base > 1 && zoom.z === base && (dir > 0 ? zoom.y > -(cards.get(at)?.fit?.y || 0) + 1 : zoom.y < (cards.get(at)?.fit?.y || 0) - 1); // is there more of it that way?
  let tapTimer = 0;
  const zoomTo = (z, px, py, dx = 0, dy = 0, slow = false) => {
    const W = ui.reel.clientWidth, H = ui.reel.clientHeight, k = Math.max(base, Math.min(base * 6, z)) / zoom.z, was = zoomed();
    px -= W / 2; py -= H / 2; // the point under the fingers stays where it is
    zoom.x = px - (px - zoom.x) * k + dx; zoom.y = py - (py - zoom.y) * k + dy; zoom.z *= k;
    if (k < 1 && zoom.z < base * 1.03) zoom.z = base;
    const m = lifted?.i === at ? lifted.v : [...cards.get(at)?.querySelectorAll('img,video') || []].pop(); // the picture stops at its own edges
    const w = m?.naturalWidth || m?.videoWidth || W, t = m?.naturalHeight || m?.videoHeight || H, s = Math.min(W / w, H / t) * zoom.z;
    const mx = Math.max(0, (w * s - W) / 2), my = Math.max(0, (t * s - H) / 2);
    zoom.x = Math.max(-mx, Math.min(mx, zoom.x)); zoom.y = Math.max(-my, Math.min(my, zoom.y));
    dim(zoom.z > base || strip(1) && strip(-1) ? 0 : 1);
    layout();
    if (slow) for (const e of [...cards.get(at)?.querySelectorAll('img,video') || [], ...(lifted ? [lifted.v] : [])]) ease(e, [{ transform: was }, { transform: zoomed() }], 220);
  };
  const zoomed = () => zoom.z > 1 ? `translate(${zoom.x}px,${zoom.y}px) scale(${zoom.z})` : 'none';

  // ---------- like and save
  const mark = (b, yes, word) => { b.classList.toggle('on', yes); b.lastChild.textContent = word; b.setAttribute('aria-pressed', yes); };
  const showLike = it => { if (Date.now() < it.noLike) return; const l = likeButton(it); it.noLike = l ? 0 : Date.now() + 4000; ui.like.hidden = !l; if (l) mark(ui.like, l.on, l.on ? 'Liked' : 'Like'); };
  const pop = b => { b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); };
  // presses the site's own button, and only when the person taps Like
  const like = async () => {
    const it = list[at], l = likeButton(it);
    if (!l) return toast('This site has no like button for this post');
    l.hit.click(); mark(ui.like, !l.on, l.on ? 'Like' : 'Liked'); pop(ui.like); // at once; put right below if the site says no
    for (let i = 0; i < 8; i++) { await wait(200); const n = likeButton(it); if (n && n.on !== l.on) { if (list[at] === it) showLike(it); return; } }
    if (list[at] === it) showLike(it);
    if (list[at] === it) toast('The site didn’t confirm the like. You may need to sign in there.');
  };
  let kept0 = 0, undo0 = null;
  // undo0: the post that the row is for. was: its entry before this Save; picks: folders tapped in this row; made: folders made in it
  const undoOff = () => { clearTimeout(undo0?.t); undo0 = null; ui.put.hidden = true; ui.put.replaceChildren(ui.undo); };
  const rowStay = () => { clearTimeout(undo0.t); if (!PRIVATE) undo0.t = setTimeout(undoOff, undo0.choosing ? 30000 : 8000); };
  const undoFor = (k, was, site) => { undo0 = undo0?.k === k ? { ...undo0, choosing: false } : { k, was, site, picks: new Set(), made: [], t: undo0?.t }; rowStay(); binRow(); };
  const undo = () => {
    if (!undo0) return; const { k, was, made } = undo0; undoOff(); recall(); resave(all => was ? all.map(s => s.key === k ? was : s) : all.filter(s => s.key !== k)); for (const o of items) if (o.new1 === k) o.new1 = ''; clearTimeout(kept0); mark(ui.keep, false, 'Save');
    for (const id of made) editBin(id, null);
  };
  // a website sees only what was tapped just now, never what was there before
  const picked = id => PRIVATE ? inBin(saved.find(s => oneSave(s, undo0.k, undo0.site)), id) : undo0.picks.has(id);
  const fileIn = id => {
    const p = undo0; if (!p) return; recall(); const now1 = !picked(id);
    if (PRIVATE && !saved.some(s => oneSave(s, p.k, p.site))) { keep(); if (!saved.some(s => oneSave(s, p.k, p.site))) return; }
    now1 ? p.picks.add(id) : p.picks.delete(id);
    const ids = s => PRIVATE ? now1 ? [...new Set([...(s.folders || []), id])] : (s.folders || []).filter(x => x !== id) : [...new Set([...(p.was?.folders || []), ...p.picks])];
    if (!resave(all => all.map(s => oneSave(s, p.k, p.site) ? sorted(s, ids(s)) : s))) toast('This browser didn’t let me save it');
    if (PRIVATE) for (const i of items) if (oneSave(i, p.k, p.site)) { const s = saved.find(s => oneSave(s, p.k, p.site)); if (s?.folders) i.folders = s.folders; else delete i.folders; }
    rowStay(); binRow();
  };
  const binRow = () => {
    const p = undo0; if (!p) return; ui.put.hidden = ui.undo.hidden = false;
    if (p.choosing) { ui.put.replaceChildren(...Object.keys(SYMS).map(sym => { const f = { sym, hue: nextHue(sym) }, b = h('button', { onclick: () => { if (undo0?.k !== p.k || !undo0.choosing) return; const id = makeBin(sym, f.hue); p.choosing = undo0.choosing = false; if (id) { p.made.push(id); fileIn(id); } else { rowStay(); binRow(); } } }, badge1(f)); b.setAttribute('aria-label', `New folder, ${binWord(f)}`); return b; }), iconButton('close', 'No new folder', () => { p.choosing = false; rowStay(); binRow(); })); return; }
    ui.put.replaceChildren(...(PRIVATE ? [] : [ui.undo]), ...bins().map(f => { const b = h('button', { onclick: () => fileIn(f.id) }, badge1(f), ...(PRIVATE ? [h('span', { textContent: f.name || binWord(f) })] : [])); b.setAttribute('aria-label', `Folder, ${f.name || binWord(f)}`); b.setAttribute('aria-pressed', picked(f.id)); return b; }), iconButton('plus', 'New folder', () => { p.choosing = true; rowStay(); binRow(); }));
  };
  const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const share = async () => {
    const it = list[at], url = web(it.link) || web(it.src) || location.href;
    try { if (navigator.share) await navigator.share({ url }); else { await navigator.clipboard.writeText(url); toast('Link copied'); } } catch (e) { if (e.name !== 'AbortError') toast('Sharing is not allowed on this site. Use the Open button instead.'); }
  };
  const keep = quiet => {
    const it = list[at]; if (!it || banned(it)) return;
    recall();
    const was = saved.find(s => s.key === it.key.slice(0, 4000)) || null, had = isSaved(it), out = PRIVATE || TAB, k = it.key.slice(0, 4000), done = resave(all => had ? out ? all.filter(s => !oneSave(s, k, it.site)) : all.map(s => s.key === k ? { ...s, at: Date.now() } : s) : [{ key: it.key.slice(0, 4000), kind: it.kind, src: web(it.src), poster: web(it.poster), link: web(it.link) || (it.y !== undefined ? location.href : ''), text: it.text, site: it.site, tags: (it.tags || []).slice(0, 30), ...(it.adult ? { adult: true } : {}), ...(it.gif ? { gif: true } : {}), ...(it.board ? { board: true } : {}), ...(PRIVATE && it.folders?.length ? { folders: it.folders } : {}), ...aiStored(it), at: Date.now() }, ...all]);
    if (done && !had) { it.new1 = k; ownKeep(it); }
    if (quiet === true) return done; // from the menu: nothing changes on the screen
    if (!done) toast('This browser didn’t let me save it');
    if (!out) { if (done) { mark(ui.keep, true, 'Saved'); clearTimeout(kept0); kept0 = setTimeout(() => mark(ui.keep, false, 'Save'), 1400); undoFor(k, was); } return pop(ui.keep); } // the same each time: the site can see this button
    mark(ui.keep, !had, had ? 'Save' : 'Saved'); pop(ui.keep); it.redraw?.();
  };

  // ---------- moving between posts. Cards and a lifted player are moved by the same code in the same frame,
  // so nothing trails behind; everything heavy waits until the movement is over.
  const still = matchMedia('(prefers-reduced-motion:reduce)');
  const CURVE = 'cubic-bezier(.2,.85,.25,1)';
  const ease = (e, frames, ms, easing = CURVE) => e.animate(frames, { duration: still.matches ? 1 : ms, easing });
  let dy = 0, g = null, moving = false, due = false, anims = [], frame = 0, wheeled = 0;
  const calm = async () => { while (on && (moving || g?.mode)) await wait(60); };
  const tall = () => ui.reel.clientHeight || innerHeight;
  const shift = i => `translate3d(0,${(i - at) * tall() + dy}px,0)`;
  const layout = () => {
    for (const [i, c] of cards) { c.style.transform = shift(i); for (const m of c.querySelectorAll('img,video')) m.style.transform = i === at ? zoomed() : rest(c); }
    if (pausedAt >= 0) ui.paused.style.transform = shift(pausedAt);
    if (lifted) lifted.v.style.transform = lifted.i === at && zoom.z > 1 ? zoomed() : shift(lifted.i);
  };
  const dim = o => { for (const e of [ui.info, ui.rail, ui.put]) { e.style.opacity = o; e.style.visibility = o > 0 ? '' : 'hidden'; } };
  // where the Open button leads, and what it says
  const wayTo = it => {
    const page = u => { u = web(u); try { return u && !isFile(path(u)) && !acts(new URL(u)) ? u : ''; } catch { return ''; } };
    const own = page(it.link) || page(it.of?.link); if (own) return [own, 'Open post'];
    const file = web(it.src) || web(it.link); if (file) return [file, it.kind === 'photo' ? 'Open picture' : 'Open video'];
    return ['', 'Show on page'];
  };
  const about = it => {
    ui.info.classList.remove('open');
    ui.info.replaceChildren(...(it.text ? [drawn('p', it.text)] : []), drawn('small', it.link ? host(it.link).replace(/^www\./, '') : it.site), ...tagLine(it), ...aiLine(it), ...ownLine(it));
    const [to, word] = wayTo(it); if (to) ui.link.href = to; else ui.link.removeAttribute('href'); ui.link.lastChild.textContent = word;
    ui.use.hidden = it.kind !== 'embed'; ui.sound.style.visibility = it.kind === 'video' ? '' : 'hidden';
    clearTimeout(kept0); if (undo0 && (undo0.k !== it.key.slice(0, 4000) || PRIVATE && undo0.site !== it.site)) undoOff(); const had = (PRIVATE || TAB) && isSaved(it); mark(ui.keep, had, had ? 'Saved' : 'Save');
    ui.count.textContent = `${at + 1} of ${list.length}`; sides(it);
  };
  const sides = it => { ui.older.hidden = !(at >= 0 && at >= list.length - 1 && !PRIVATE && filter !== 'saved' && chat()); ui.turn.hidden = !it.set; if (it.set) ui.turn.textContent = `${it.side + 1} / ${it.set.length}`; };
  // the post at this place becomes the current one, before the movement ends, so that it can start loading
  const enter = i => {
    stop(); if (i === pausedAt) badge(-1); at = i; shownAt = Date.now(); last = 0;
    mount(i); mount(i + 1); mount(i - 1); level(); const it = list[i]; strayed(it); // neighbours too, so quick swiping never meets an empty post
    about(it); ui.like.hidden = true; dim(1);
    for (const e of [ui.info, ui.rail]) ease(e, [{ opacity: 0 }, { opacity: 1 }], 260);
    if (direct(it)) mine(i, it);
    else if (it.kind === 'video' && it.el?.isConnected && it.el.tagName === 'VIDEO') start(it.el); // under the still picture until the movement is over
  };
  const settled = () => {
    moving = due = false; anims = [];
    const it = list[at];
    if (!on || ui.reel.hidden || !it) return;
    ui.grid.hidden = true; glow(cards.get(at)); showLike(it); if (pausedAt !== at) badge(-1);
    if (lifted && lifted.i !== at) drop();
    for (const i of [...cards.keys()]) if (Math.abs(i - at) > 1) remove(i); else if (i !== at) cards.get(i).querySelectorAll('iframe').forEach(f => f.remove());
    mount(at + 1); mount(at - 1); layout();
    const next = list[at + 1], after = list[at + 2], c = cards.get(at + 1);
    if (next && direct(next) && !c.querySelector('video')) c.append(film(next));
    if (after && /^https?:/.test(after.kind === 'photo' ? after.src : after.poster)) new Image().src = after.kind === 'photo' ? after.src : after.poster;
    if (it.kind === 'embed') embed(cards.get(at), it);
    if (it.kind === 'video' && !direct(it)) theirs(it);
    // the page underneath follows a moment later, and not at all while the person swipes on quickly
    clearTimeout(bringing);
    const later = () => { if (list[at] !== it || !on) return; if (g || moving) { bringing = setTimeout(later, 160); return; } bring(it); it.noLike = 0; const fresh = scan(); quiet(); if (fresh) show(); if (at > list.length - AHEAD && dry < 4 && !(it.kind === 'video' && !direct(it))) more();
      const i = at, next = () => { if (on && at === i && list[i] === it) sharpen(i + 1); }, own = watching(it) ? void watchPage(it, cards.get(i)) : sharpen(i); own ? own.then(next) : next(); };
    bringing = setTimeout(later, 160);
  };
  // finishes a swipe: moves by 1, 0 or -1 posts from wherever the finger let go
  const step = (dir, speed = 0) => {
    fold();
    const H = tall();
    if (!list[at + dir]) dir = 0;
    if (dir) { enter(at + dir); dy += dir * H; }
    else dim(zoom.z > base ? 0 : 1);
    const from = [...cards].map(([i, c]) => [c, shift(i), i]), badged = pausedAt >= 0 && [ui.paused, shift(pausedAt), pausedAt], player = lifted && [lifted.v, shift(lifted.i), lifted.i];
    const ms = Math.max(180, Math.min(340, Math.abs(dy) / Math.max(Math.abs(speed), 1.4) * 1.5));
    const k = speed ? Math.max(1, Math.min(4.2, Math.abs(speed) * ms / Math.max(1, Math.abs(dy)))) : 4.2; // goes on at the finger's speed
    const curve = `cubic-bezier(.22,${Math.min(1, .22 * k)},.25,1)`;
    dy = 0; layout();
    moving = true;
    anims = [...from, ...(badged ? [badged] : []), ...(player ? [player] : [])].map(([e, a, i]) => ease(e, [{ transform: a }, { transform: shift(i) }], ms, curve));
    const mineNow = anims;
    Promise.all(anims.map(a => a.finished)).then(() => { if (anims === mineNow) settled(); }, () => {});
  };
  let wing = null; // the card beside the current one
  const aside = x => `translate3d(${x}px,0,0)`;
  const fold = () => { wing?.c.remove(); wing = null; };
  const lean = dx => {
    const it = list[at], W = ui.reel.clientWidth, dir = dx < 0 ? 1 : -1, next = it?.set?.[it.side + dir], c = cards.get(at); if (!c) return;
    if (wing && (wing.dir !== dir || !next)) fold();
    if (next && !wing) { wing = { dir, c: h('div', { className: 'card' }) }; picture(wing.c, next); ui.reel.append(wing.c); }
    if (!next) dx *= .3;
    c.style.transform = aside(dx); if (wing) wing.c.style.transform = aside(dir * W + dx); return dx;
  };
  const turn = (dir, dx = 0, speed = 0) => {
    const it = list[at], W = ui.reel.clientWidth, next = dir && it?.set?.[it.side + dir], old = cards.get(at);
    if (next) { lean(dx || -dir); ask?.stop.abort(); if (zoom.z > 1) level(); }
    const side = wing, to = next ? -dir * W : 0, ms = Math.max(170, Math.min(320, Math.abs(to - dx) / Math.max(Math.abs(speed), 1.6))); wing = null;
    if (next) { list[at] = next; cards.set(at, side.c); shownAt = Date.now(); about(next); dim(1); }
    old.style.transform = aside(to); if (side) side.c.style.transform = aside(next ? 0 : side.dir * W);
    moving = true;
    const mineNow = anims = [ease(old, [{ transform: aside(dx) }, { transform: aside(to) }], ms), ...(side ? [ease(side.c, [{ transform: aside(side.dir * W + dx) }, { transform: aside(next ? 0 : side.dir * W) }], ms)] : [])];
    const end = () => { if (next) old.remove(); else side?.c.remove(); };
    Promise.all(anims.map(a => a.finished)).then(() => { end(); if (anims === mineNow) { settled(); const more1 = next && next.set[next.side + 1]; if (more1?.low !== undefined) new Image().src = more1.low || more1.src; } }, end);
  };
  // the person wants to see the rest, but it is not known yet
  const seek1 = async (dir, dx) => {
    const it = list[at]; turn(0, dx); if (it.set || it.noSet || dir < 0) { if (!it.set && dir > 0) toast('No more pictures in this post'); return; }
    ui.busy.hidden = false; const set = await setOf(it); await calm(); if (list[at] !== it || !on) return; ui.busy.hidden = true;
    if (set) { sides(it); if (set[it.side + 1]) turn(1); } else toast(it.kept1 === 'age' ? 'This site asks your age first. Tap Open to answer it there.' : it.kept1 ? 'This site keeps its posts closed to me. Tap Open to see if there is more.' : 'No more pictures in this post');
  };
  const turns1 = it => it?.kind === 'photo' && (it.set || !it.noSet && misses < 99 && !!pageOf(it));
  const go = dir => { if (list[at + dir]) step(dir); else edge(); };
  const edge = () => { if (PRIVATE || at < list.length - 1 || filter === 'saved') return; if (chat()) return toast('That’s the oldest one here. Tap Load older messages for more.'); if (seeking) return toast('Still opening posts to read their tags'); hunted = 0; if (dry >= 4 && !busy) return onward(); toast(busy ? 'Loading more' : dry >= 4 ? 'That’s the last one on this page' : 'Loading more'); if (dry < 4) more(); };
  // a finger that lands during the movement catches the picture where it is
  const grab = () => {
    if (!moving) return;
    const c = cards.get(at), y = new DOMMatrix(getComputedStyle(c).transform).m42;
    anims.forEach(a => a.cancel()); anims = []; moving = false; due = true; dy = y; layout();
  };
  // some pages catch every touch first and cancel it, so touches on this screen are taken at the window, before the page sees them
  let held = null, downOn = null; // what the finger, or the mouse, came down on
  const under = p => screen0.elementFromPoint(p.clientX, p.clientY) || holder;
  const made = new WeakSet(), hand = (to, e) => { made.add(e); const ok = to.dispatchEvent(e); made.delete(e); return ok; };
  const real = e => { if (e.isTrusted || made.has(e)) return; e.stopImmediatePropagation(); e.preventDefault(); };
  const early = e => {
    if (e.target !== holder || !e.isTrusted) return;
    if (e.type === 'touchend' && on && !guarded) first();
    if (e.type === 'touchstart') held = under(e.changedTouches[0]); else if (e.type === 'wheel') held = under(e);
    touched0 = Date.now(); if (e.type === 'touchstart') hinted?.();
    const p = []; for (let n = held; n; n = n.parentElement) p.push(n);
    if (!p.length) return;
    if (at >= 0 && [ui.reel, ui.info, ui.rail, ui.put].some(b => p.includes(b))) ({ touchstart: touch, touchmove: drag, touchend: lift1, touchcancel: lift1, wheel })[e.type](e);
    else if (p.some(n => n.id === 'sheet' || n.id === 'hint')) { if (/move|wheel/.test(e.type)) return; hand(p[0], new TouchEvent(e.type, { bubbles: true, cancelable: true, touches: [...e.touches], changedTouches: [...e.changedTouches] })); }
    e.stopImmediatePropagation();
  };
  // some sites open an advert at the first tap anywhere, even one on this screen. So taps are taken at the window too, and handed only to the button they were meant for
  const inward = e => {
    if (!holder || e.target !== holder || !e.isTrusted) return; // a script of the page can't press anything here
    if (e.type === 'click' && on && !guarded) first(); const tap = e.type === 'click', keys = tap && !e.detail && !e.pointerType, button = n => n?.closest?.('button,a,input,label') || null; e.stopImmediatePropagation();
    let to = keys ? screen0.activeElement || holder : e.type === 'pointerup' && downOn || under(e);
    if (e.type === 'pointerdown') downOn = to; else if (tap) { if (!keys && downOn && button(downOn) !== button(to)) to = holder; downOn = null; }
    if (to === holder) return;
    if (tap) meant = to.closest?.('label')?.querySelector('input') || null;
    if (/^mouse|^aux/.test(e.type) || to.closest?.('input,label')) return; // sliders and switches work by themselves
    const ok = hand(to, new (tap ? MouseEvent : PointerEvent)(e.type, { bubbles: true, cancelable: true, clientX: e.clientX, clientY: e.clientY, pointerId: e.pointerId }));
    if (tap || !ok) e.preventDefault();
  };
  for (const t of ['click', 'auxclick', 'pointerdown', 'pointerup', 'mousedown', 'mouseup']) addEventListener(t, inward, true);
  // what is typed here is not for the page
  for (const t of ['input', 'beforeinput', 'keyup', 'keypress', 'paste', 'change']) addEventListener(t, e => {
    if (!ui || e.target !== holder || screen0.activeElement !== ui.ask) return; e.stopImmediatePropagation();
    if (t === 'input' && e.isTrusted) { clearTimeout(typing); typing = setTimeout(() => search(ui.ask.value), 220); }
  }, true);
  const TOUCHES = ['touchstart', 'touchmove', 'touchend', 'touchcancel', 'wheel'];
  // only while a post is on screen may a touch wait for this script; elsewhere scrolling stays free
  const listen = (yes, passive) => { for (const t of TOUCHES) yes ? addEventListener(t, early, { capture: true, passive }) : removeEventListener(t, early, true); };
  const points = e => {
    const t = [...e.touches].slice(0, 2).map(spotOf);
    return { n: t.length, x: t.reduce((a, b) => a + b.x, 0) / t.length, y: t.reduce((a, b) => a + b.y, 0) / t.length, d: t[1] ? Math.hypot(t[0].x - t[1].x, t[0].y - t[1].y) : 0 };
  };
  const speedUp = yes => { if (live) live.playbackRate = yes ? 2 : 1; ui.fast.textContent = '2x speed'; ui.fast.hidden = !yes; };
  const touch = e => {
    if (at < 0) return; // the closing movement
    const p = points(e);
    if (g?.mode === 'fast') speedUp(false); // a second finger landed
    cancelAnimationFrame(coasting); grab(); mount(at + 1); mount(at - 1); layout();
    g = { ...p, base: dy, sx: p.x, sy: p.y, mode: p.n > 1 ? 'zoom' : Math.abs(dy) > 50 ? 'swipe' : '', key: !!held?.closest?.('button,a'), trail: [[e.timeStamp, p.y]] };
    if (p.n > 1 && dy) { dy = 0; layout(); }
    clearTimeout(tapTimer); // still set, so that the next tap counts as the second one
    if (p.n === 1 && live && !paused && zoom.z === base && !g.key) { const mineG = g; g.hold = setTimeout(() => { if (g === mineG && !g.mode && live) { g.mode = 'fast'; speedUp(true); } }, 480); }
  };
  const drag = e => {
    if (e.cancelable) e.preventDefault();
    if (!g) return;
    const p = points(e);
    if (!g.mode || g.mode === 'side') { // a thumb often starts a little sideways
      if (Math.hypot(p.x - g.sx, p.y - g.sy) < 7) return;
      clearTimeout(g.hold);
      if (zoom.z > base) { g.mode = 'zoom'; Object.assign(g, p); }
      else g.mode = Math.abs(p.y - g.sy) > Math.abs(p.x - g.sx) * .8 ? 'swipe' : 'side';
      if (g.base && Math.abs(g.base) <= 50 && (g.mode === 'side' || g.mode === 'swipe' && strip(p.y < g.sy ? 1 : -1))) { g.base = dy = 0; layout(); }
      if (g.mode === 'side') { if (g.base || !turns1(list[at])) return; g.mode = 'turn'; g.trail = [[e.timeStamp, p.x]]; }
      if (g.mode === 'swipe' && !g.base && strip(p.y < g.sy ? 1 : -1)) { g.mode = 'strip'; g.trail = [[e.timeStamp, p.y]]; }
      g.sy = p.y; g.sx = p.x; // start from here, so the picture does not jump by the first few pixels
    }
    if (g.mode === 'zoom') { if (p.n === g.n) zoomTo(zoom.z * (g.d && p.d ? p.d / g.d : 1), p.x, p.y, p.x - g.x, p.y - g.y); Object.assign(g, p); return; }
    if (g.mode === 'strip') { zoomTo(zoom.z, 0, 0, 0, p.y - g.y); g.y = p.y; g.trail.push([e.timeStamp, p.y]); while (g.trail.length > 2 && e.timeStamp - g.trail[0][0] > 90) g.trail.shift(); return; }
    if (g.mode === 'turn') { g.trail.push([e.timeStamp, p.x]); while (g.trail.length > 2 && e.timeStamp - g.trail[0][0] > 90) g.trail.shift(); g.dx = p.x - g.sx; if (!frame) frame = requestAnimationFrame(() => { frame = 0; if (g?.mode === 'turn') g.at = lean(g.dx || -.1); }); return; }
    if (g.mode !== 'swipe') return;
    g.trail.push([e.timeStamp, p.y]); while (g.trail.length > 2 && e.timeStamp - g.trail[0][0] > 90) g.trail.shift();
    let y = g.base + p.y - g.sy;
    if (y > 0 && !list[at - 1] || y < 0 && !list[at + 1]) y *= .3; // the ends give a little, then hold
    dy = y;
    if (!frame) frame = requestAnimationFrame(() => { frame = 0; if (!g) return; layout(); dim(Math.max(.01, 1 - Math.abs(dy) / (tall() * .4))); });
  };
  const lift1 = e => {
    if (!g) return;
    if (e.touches.length) { const p = points(e); Object.assign(g, p); return; } // one of two fingers left
    const was = g; g = null; clearTimeout(was.hold); cancelAnimationFrame(frame); frame = 0;
    const cut = e.type === 'touchcancel'; // the phone took the touch over: not a tap, not a swipe
    if (was.mode || cut) tapTimer = 0;
    if (was.mode === 'fast') speedUp(false);
    if (was.mode === 'strip') { e.preventDefault(); if (due) settled(); const [a, b] = [was.trail[0], was.trail.at(-1)]; if (!cut && e.timeStamp - b[0] < 80) coast(Math.max(-5, Math.min(5, (b[1] - a[1]) / Math.max(1, b[0] - a[0])))); return; }
    if (was.mode === 'turn') {
      e.preventDefault(); due = false; const [a, b] = [was.trail[0], was.trail.at(-1)], speed = e.timeStamp - b[0] > 80 ? 0 : (b[1] - a[1]) / Math.max(1, b[0] - a[0]), dx = was.dx || 0, dir = dx < 0 ? 1 : -1, W = ui.reel.clientWidth;
      const yes = !cut && (Math.abs(dx) > W * .28 && speed * dir < .15 || -speed * dir > .25), it = list[at];
      if (yes && it.set?.[it.side + dir]) return turn(dir, was.at ?? dx, speed);
      return yes ? seek1(dir, was.at ?? 0) : turn(0, was.at ?? 0);
    }
    if (was.mode === 'swipe') {
      if (cut) return step(0);
      e.preventDefault();
      const [a, b] = [was.trail[0], was.trail.at(-1)], idle = e.timeStamp - b[0] > 80;
      const speed = idle ? 0 : (b[1] - a[1]) / Math.max(1, b[0] - a[0]);
      const run = b[1] - was.y, far = Math.abs(run) > tall() * .28; // what the finger did, not where the picture is
      const by = run < 0 && (speed < -.25 || far && speed < .15) ? 1 : run > 0 && (speed > .25 || far && speed > -.15) ? -1 : 0;
      if (by === 1 && !list[at + 1]) edge();
      step(by, speed);
      return;
    }
    if (due) { if (dy) step(0); else settled(); } // this touch stopped a movement and no other follows
    if (was.mode === 'zoom' && zoom.z > base && zoom.z < base * 1.1) zoomTo(base, 0, 0, 0, 0, true);
    if (was.mode === 'fast') e.preventDefault();
    if (was.mode || cut) return;
    if (was.key) { e.preventDefault(); hand(held, new MouseEvent('click', { bubbles: true, cancelable: true })); return; }
    // a tap: wait a moment, in case it is the first half of a double tap
    e.preventDefault();
    tapped(was.sx, was.sy, held);
  };
  const tapped = (x, y, target) => {
    if (ui.info.contains(target)) { ui.info.classList.toggle('open'); return; }
    const f = cards.get(at)?.querySelector('iframe.use'); if (f) return;
    if (tapTimer) { clearTimeout(tapTimer); tapTimer = 0; zoomTo(zoom.z > base ? base : base > 1 ? base * 1.8 : 2.5, x, y, 0, 0, true); return; }
    tapTimer = setTimeout(() => { tapTimer = 0; pause(); }, 260);
  };
  const wheel = e => {
    e.preventDefault();
    if (e.ctrlKey) { const p = spotOf(e); return zoomTo(zoom.z * (e.deltaY < 0 ? 1.15 : .87), p.x, p.y); }
    if (!moving && strip(e.deltaY > 0 ? 1 : -1)) { zoomTo(zoom.z, 0, 0, 0, -e.deltaY); wheeled = Date.now(); return; }
    if (moving || Date.now() - wheeled < 420 || Math.abs(e.deltaY) < 8) return;
    wheeled = Date.now(); go(e.deltaY > 0 ? 1 : -1);
  };

  // from a tile to full screen and back, so it is clear where the picture came from
  const fromTile = (i, back) => {
    const t = ui.tiles.children[i]?.getBoundingClientRect(), W = ui.reel.clientWidth, H = tall();
    if (!t?.width) return [{ opacity: 0 }, { opacity: 1 }];
    const k = lens().k, s = Math.max(t.width * k / W, t.height * k / H), c = spotOf({ clientX: t.x + t.width / 2, clientY: t.y + t.height / 2 });
    return [{ transform: `translate(${c.x - W / 2}px,${c.y - H / 2}px) scale(${s})`, opacity: back ? 0 : .3 }, { transform: 'none', opacity: 1 }];
  };
  // shown the first time only, and never in the way: touches go through it, and the first one sends it off
  let hinted = null;
  const hint = () => {
    if (prefs.taught) return;
    const e = h('div', { id: 'hint' }, ...[['up', 'Swipe up for the next one'], ['side', 'Swipe sideways through a gallery'], ['zoom', 'Double-tap to zoom in'], ['fast', 'Hold a video to play it at 2x']].map(([i, t]) => h('p', {}, icon(i), t))), since = Date.now();
    const off = () => { clearTimeout(t); hinted = null; if (Date.now() - since > 1200) { prefs.taught = true; savePrefs(); } ease(e, [{ opacity: 1 }, { opacity: 0 }], 160).onfinish = () => e.remove(); };
    const t = setTimeout(off, 7000);
    ui.hud.querySelector('#hint')?.remove(); ui.hud.append(e); ease(e, [{ opacity: 0, transform: 'translate(-50%,-40%)' }, { opacity: 1, transform: 'translate(-50%,-50%)' }], 300);
    hinted = off;
  };
  const toReel = i => {
    const frames = fromTile(i);
    listen(false); listen(true, false); ui.reel.hidden = false; ui.reel.style.pointerEvents = ''; front(ui.hud); dy = 0; at = -1; clearInterval(beat);
    enter(i); layout(); setSound(); ui.reel.focus({ preventScroll: true });
    beat = setInterval(pulse, 250); cancelAnimationFrame(gliding); glide(); hint();
    moving = true;
    const a = ease(ui.reel, frames, 240); anims = [a];
    // the site's own player, if it is ready, grows out of its tile and plays at once, not after the movement
    const v = list[i].el; if (live && live === v && v.readyState > 1) { lift(v, i); anims.push(ease(v, frames, 240)); }
    a.onfinish = () => { if (anims[0] === a) settled(); };
  };
  // the position bar moves with the video, not in steps
  let gliding = 0;
  const glide = () => { if (at < 0) return; gliding = requestAnimationFrame(glide); if (!moving && !sliding && !ui.seek.hidden && live?.duration) ui.seek.value = 1000 * live.currentTime / live.duration; };
  const toGrid = quick => {
    undoOff(); fold(); list.forEach((o, k) => { if (o.of) list[k] = o.of; }); // each post goes back to its first picture
    const i = at; if (i >= 0) seenLast = list[i]; stop(); badge(-1); drop(); clearInterval(beat); anims.forEach(a => a.cancel()); anims = []; moving = false; g = null; dy = 0; at = -1; due = false; back(ui.hud); listen(false); listen(true, true); ui.reel.style.pointerEvents = 'none';
    ui.grid.hidden = false;
    const gone = (PRIVATE || filter === 'saved') && list.some(i => !isSaved(i) || shelf0 && !inBin(i, shelf0));
    if (gone) { if (PRIVATE) items = items.filter(isSaved); choose(filter); }
    else show();
    const t = ui.tiles.children[Math.min(i, list.length - 1)];
    if (t) ui.grid.scrollTop = t.offsetTop - (ui.grid.clientHeight - t.offsetHeight) / 2; t?.focus({ preventScroll: true });
    const end = () => { if (at < 0) { ui.reel.hidden = true; empty(); if (asked && filter !== 'saved') for (const it of [...list]) if (!matches(it)) unlist(it); } };
    if (quick || gone) return end();
    for (const [n, c] of cards) c.style.transform = `translate3d(0,${(n - i) * 100}%,0)`;
    ease(ui.reel, fromTile(i, true).reverse(), 220).onfinish = end;
  };

  // ---------- the pink button can be dragged anywhere, so it need not cover the site's own buttons
  const movable = b => {
    const put = () => {
      const v = lens(), W = v.w * v.k, H = v.h * v.k, { left, y } = prefs.spot || {};
      if (!prefs.spot && plainly(v)) return Object.assign(b.style, { inset: '', scale: '' });
      Object.assign(b.style, { inset: `${v.y + (y === undefined ? H - 128 : Math.max(8, Math.min(H - 60, y * H))) / v.k}px auto auto ${v.x + (left ? 14 : W - 66) / v.k}px`, scale: String(1 / v.k), transformOrigin: '0 0' });
    };
    let p = null, moved = false;
    const own = e => e.isTrusted || made.has(e);
    b.addEventListener('pointerdown', e => { if (!own(e)) return; const r = b.getBoundingClientRect(); p = { x: e.clientX - r.x, y: e.clientY - r.y, sx: e.clientX, sy: e.clientY }; moved = false; b.setPointerCapture(e.pointerId); });
    b.addEventListener('pointermove', e => {
      if (!own(e) || !p || !moved && Math.hypot(e.clientX - p.sx, e.clientY - p.sy) < 9) return;
      moved = true; b.classList.add('drag'); b.style.inset = `${e.clientY - p.y}px auto auto ${e.clientX - p.x}px`;
    });
    b.addEventListener('pointerup', e => { if (!own(e)) return; if (p && moved) { const v = lens(); prefs.spot = { left: e.clientX - v.x < v.w / 2, y: Math.max(0, e.clientY - p.y - v.y) / v.h }; savePrefs(); b.classList.remove('drag'); put(); } p = null; });
    b.addEventListener('pointercancel', () => { p = null; b.classList.remove('drag'); put(); });
    b.addEventListener('click', e => { if (moved) { moved = false; e.stopImmediatePropagation(); e.preventDefault(); } }, true);
    let due1 = 0; const soon = () => { if (!on && !b.hidden && !due1) due1 = requestAnimationFrame(() => { due1 = 0; if (!moved) put(); }); };
    addEventListener('resize', put); for (const t of ['resize', 'scroll']) window.visualViewport?.addEventListener(t, soon);
    put();
  };

  // ---------- settings
  let shut = null;
  const report = () => {
    const n = { photo: 0, gif: 0, video: 0 }, some = items.filter(i => i.key); for (const i of some) n[sortFor(i)]++;
    const pics = some.filter(i => i.kind === 'photo'), read = [...wordsBy.values()];
    return [`Swipe view ${VERSION} on ${PRIVATE ? 'the Saved page' : location.hostname.replace(/^www\./, '')}`,
      `Listed: ${n.photo} photos, ${n.gif} GIFs, ${n.video} videos. Left out as adverts: ${skipped}`,
      `Without a link to their post: ${some.filter(i => !i.link).length}. Without words: ${some.filter(i => i.tags && bareOf(i)).length}`,
      `Full size found: ${pics.filter(i => i.full === 2).length} of ${pics.filter(i => i.full).length} looked for. Videos that failed: ${some.filter(i => i.failed).length}`,
      `Post pages read for a search: ${read.filter(Boolean).length}, nothing to read: ${read.length - read.filter(Boolean).length}${misses > 98 ? '. The site said no' : ''}`,
      ...(prefs.ai ? [`AI tags: ${ai?.ready ? `${ai.done} pictures looked at` : ai?.why || 'not running'}${[...aiBlind].some(x => x[1]) ? '. Picture servers it couldn’t read: ' + [...aiBlind].filter(x => x[1]).map(x => x[0]).slice(0, 5).join(', ') : ''}`] : []),
      ...(Object.keys(strictOf()).length ? [`AI tags called wrong here: ${Object.entries(strictOf()).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([t, n]) => `${t} ${n}`).join(', ')}`] : []),
      `Screen: ${innerWidth} by ${innerHeight}, sharpness ${Math.round(devicePixelRatio * 100) / 100}. ${/Firefox\/\d+/.exec(navigator.userAgent)?.[0] || 'Not Firefox'}`].join('\n');
  };
  const settings = () => panel('Settings');
  const panel = (label, make) => {
    if (shut) return;
    const shade = h('div', { id: 'shade', onclick: () => shut?.() }), here = location.hostname;
    let y0 = 0, t0 = 0, d = 0;
    const fold = () => { shut = null; ui.hud.style.visibility = ''; const o = getComputedStyle(shade).opacity; shade.style.pointerEvents = 'none'; ease(shade, [{ opacity: o }, { opacity: 0 }], 200).onfinish = () => { shade.remove(); sheet.remove(); }; sheet.style.transform = 'translateY(100%)'; ease(sheet, [{ transform: `translateY(${d}px)` }, { transform: 'translateY(100%)' }], 200); shade.style.opacity = 0; };
    const box = (t, more, is, set) => h('label', {}, h('span', {}, t, ...(more ? [h('small', { textContent: more })] : [])), h('input', { type: 'checkbox', checked: is, onchange: e => { if (meant !== e.target) { e.target.checked = !e.target.checked; return; } meant = null; set(e.target.checked); savePrefs(); } }));
    const sheet = h('div', { id: 'sheet' },
      h('h3', { textContent: label }), ...(make ? make() : [
      box('Play the next post automatically', 'After a video ends, or 5 seconds on a photo', prefs.auto, v => { prefs.auto = v; }),
      box('Look for full-size pictures', 'When a post only has a small preview, its page on the same site is read once to find the big one. Uses more data.', prefs.full, v => { prefs.full = v; if (v) { misses = 0; sharpen(at); } else ask?.stop.abort(); }),
      ...(MENU ? [] : [box('Adult words in search', 'Only on posts that the site itself marks as adult.', !!prefs.adult, adultWords)]), // a bookmark has no menu
      box('Bigger pictures in the grid', '', prefs.big, v => { prefs.big = v; ui.tiles.classList.toggle('big', v); }),
      box('Hide the pink button on ' + here.replace(/^www\./, ''), 'You can still open Swipe view from the Tampermonkey menu. The button can also be dragged anywhere.', prefs.hidden.includes(here), v => { prefs.hidden = prefs.hidden.filter(x => x !== here); if (v) prefs.hidden.push(here); }),
      ...(PRIVATE && Object.keys(store.get('strict', {})).length ? [h('button', { className: 'pill', textContent: `Forget wrong tags from ${Object.keys(store.get('strict', {})).length} sites`.replace(/ 1 sites$/, ' 1 site'), onclick: e => { const b = e.currentTarget; if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Forget them? Tap again'; return; } strict0 = {}; store.set('strict', {}); b.textContent = 'Forgotten'; b.disabled = true; } })] : []),
      h('button', { className: 'pill', textContent: 'Report a problem', onclick: async e => {
        const b = e.currentTarget, had = sheet.querySelector('pre');
        if (!had) { b.before(h('pre', { textContent: report() })); b.textContent = 'Copy this'; b.scrollIntoView({ block: 'nearest' }); return; }
        try { await navigator.clipboard.writeText(had.textContent); b.textContent = 'Copied'; } catch { b.textContent = 'Hold the text above to copy it'; }
      } })]),
      h('button', { className: 'pill', textContent: 'Done', onclick: () => shut?.() }));
    sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-label', label);
    // pulling it down closes it
    sheet.addEventListener('touchstart', e => { y0 = sheet.scrollTop > 0 ? NaN : spotOf(e.touches[0]).y; t0 = e.timeStamp; }, { passive: true });
    sheet.addEventListener('touchmove', e => { const v = spotOf(e.touches[0]).y - y0; if (!d && !(v > 6)) return; if (e.cancelable) e.preventDefault(); d = Math.max(.1, v); sheet.style.transform = `translateY(${d}px)`; shade.style.opacity = 1 - d / sheet.offsetHeight; }, { passive: false });
    const letGo = e => {
      if (!d) return;
      if (e.type === 'touchend' && (d > sheet.offsetHeight * .3 || d > 24 && d / (e.timeStamp - t0) > .5)) return shut?.();
      ease(sheet, [{ transform: `translateY(${d}px)` }, { transform: 'none' }], 200); sheet.style.transform = shade.style.opacity = ''; d = 0;
    };
    for (const t of ['touchend', 'touchcancel']) sheet.addEventListener(t, letGo);
    shut = fold;
    ui.wrap.append(shade, sheet);
    ease(shade, [{ opacity: 0 }, { opacity: 1 }], 160); ease(sheet, [{ transform: 'translateY(100%)' }, { transform: 'none' }], 240);
  };

  // ---------- opening and closing. The phone's back button goes back one step here, not on the site.
  let guarded = false, swallow = false, changed = true;
  const stirred = () => { changed = true; stir(); }; // a picture that finished loading is a change too
  // near the end, new posts are listed as soon as the page adds them
  let soon = 0;
  const short = () => at >= 0 ? at > list.length - 5 : nearEnd(ui.grid);
  const watch = new MutationObserver(() => {
    stirred(); nest(); look();
    if (!soon) soon = setTimeout(() => { soon = 0; if (on && !busy && !moving && !g && changed && short()) { changed = false; if (scan()) show(); } }, 400);
  });
  let deep = 0, seenAt = '', address = ''; // the site may move on to another one while this screen is open; then its history is left alone
  let seenState = null;
  const look = () => { if (seenAt !== location.href) { seenAt = location.href; seenState = history.state; } };
  // a site may rewrite its address in place while it scrolls; going back over our own step must not undo that
  const renew = () => { if (seenAt !== address) try { history.replaceState(seenState, '', seenAt); } catch {} };
  const guard = () => { try { history.pushState(history.state, ''); guarded = true; deep = history.length; address = location.href; seenAt = address; } catch { guarded = false; } };
  const movedOn = u => u !== address && (history.length !== deep || deep > 49); // an address rewritten in place adds no step; browsers keep 50
  addEventListener('popstate', e => {
    if (swallow) { swallow = false; e.stopImmediatePropagation(); renew(); stay(); return; }
    if (!on || !guarded) return;
    if (movedOn(seenAt)) { guarded = false; close(); return; }
    e.stopImmediatePropagation(); guarded = false; renew();
    if (shut) { shut(); guard(); } else if (at < 0 && !ui.find.hidden) { finder(false); guard(); } else if (at >= 0) { toGrid(); guard(); } else { close(); stay(); }
  }, true);
  // the browser puts the page back where it was on opening; go on from the last post watched instead
  let spotY = 0;
  const stay = () => { for (const t of [0, 90]) setTimeout(() => { if (!on) scrollTo(now({ top: spotY })); }, t); };
  const leave = () => { if (document.fullscreenElement === document.documentElement) document.exitFullscreen().catch(() => {}); close(); look(); if (guarded && movedOn(location.href)) guarded = false;
    if (guarded) { guarded = false; swallow = true; history.back(); setTimeout(() => { swallow = false; }, 1000); } };
  const first = () => { for (const t of ['touchend', 'click', 'keydown']) removeEventListener(t, first, true); setTimeout(() => { if (on && !guarded) guard(); }); };
  const open = () => {
    build();
    if (on) return;
    if (page !== location.href || !items.length) { page = location.href; items = []; seen = new Map(); known = new WeakMap(); owner = new WeakMap(); boxes = new WeakMap(); empties = new WeakSet(); stands = new Set(); turns = new Set(); skipped = 0; gathered = 0; }
    asked = null; ui.find.hidden = ui.chips.hidden = true; ui.ask.value = '';
    recall(); if (PRIVATE) { items = saved.map(s => aiBack({ ...s })); }
    on = true; seenLast = null; home = scrollY; back(ui.fab); pin(); front(ui.wrap); ease(ui.wrap, [{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }], 200);
    // Firefox's back button skips a step of the page that nobody has touched (after Next page), so then our own step waits for the first touch
    if (navigator.userActivation?.hasBeenActive !== false) guard();
    else for (const t of ['touchend', 'click', 'keydown']) addEventListener(t, first, { capture: true, passive: true });
    // on a long page the first screens show at once, and the rest follow in growing steps
    const rest = n => setTimeout(() => { if (!on) return; if (moving || g || busy) return rest(n); const got = scan(n); if (got) show(); if (got >= n) rest(n * 2); }, 30);
    floor = ''; const got = scan(60); // while it was closed the person may have read on in both directions
    if (chat()) items = items.map((i, n) => [i, n]).sort(([a, x], [b, y]) => (a.number || '') === (b.number || '') ? x - y : (a.number || '') < (b.number || '') ? 1 : -1).map(x => x[0]);
    if (opened.size) learnOpened(); choose('all'); if (got >= 60) rest(120); quiet();
    if (prefs.ai) setTimeout(aiStart, 1500);
    timer = setInterval(() => { nest(); look(); if (!busy && !moving && !g && changed) { changed = false; if (scan()) show(); } }, 1200);
    document.addEventListener('load', stirred, true);
    watch.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['src', 'srcset', 'poster', 'open'] });
  };
  const close = () => {
    if (!on) return;
    if (!ui.reel.hidden) { const now0 = list[at] || seenLast, it = now0?.of || now0; toGrid(true); if (it?.el?.isConnected && !chat()) it.el.scrollIntoView({ block: 'center' }); }
    else if (chat()) 0; // its own place in the channel stays
    else if (seenLast?.el?.isConnected) seenLast.el.scrollIntoView(now({ block: 'center' })); // stay at the last post watched
    else scrollTo(now({ top: home }));
    shut?.(); ask?.stop.abort(); stopSeek(); on = false; aiStop(); spotY = scrollY; clearInterval(timer); watch.disconnect(); document.removeEventListener('load', stirred, true);
    const gone = ease(ui.wrap, [{ opacity: 1 }, { opacity: 0 }], 130);
    gone.onfinish = () => { if (!on) { back(ui.wrap); offer(); } };
  };
  addEventListener('keydown', e => {
    if (!e.isTrusted) return;
    if (!on) return;
    const step = { ArrowDown: 1, ArrowRight: 1, j: 1, ArrowUp: -1, ArrowLeft: -1, k: -1 }[e.key], reel = at >= 0, across = /^Arrow(Left|Right)$/.test(e.key) && reel && list[at]?.set;
    if (ui.ask.matches(':focus') && /^(Escape|Enter)$/.test(e.key)) { if (!e.isComposing) e.key === 'Enter' ? (search(ui.ask.value), ui.ask.blur()) : finder(false); }
    else if (e.key === 'Escape') shut ? shut() : reel ? zoom.z > base ? zoomTo(base, 0, 0) : toGrid() : leave();
    else if (across) { if (!moving) list[at].set[list[at].side + step] ? turn(step) : 0; }
    else if (step && reel && !ui.seek.matches(':focus')) { if (strip(step)) coast(-step * 2.4); else if (!e.repeat || !moving) go(step); }
    else if (reel && e.key === 'l') like();
    else if (reel && e.key === 's') keep();
    else if (reel && e.key === 'm') hand(ui.sound, new MouseEvent('click', { bubbles: true, cancelable: true }));
    else { e.stopPropagation(); return; }
    e.preventDefault(); e.stopImmediatePropagation();
  }, true);

  // ---------- the pink button: on any page with a picture or video, and back again if the site removes it
  let looks = 0;
  const offer = () => {
    if (document.hidden || on || AUTO_OPEN || PRIVATE && !ui) return;
    if (ui) nest();
    if (prefs.hidden.includes(location.hostname)) { if (ui) back(ui.fab); return; }
    if (ui && !ui.fab.hidden) return;
    // media inside the site's own components or style sheets: searched only a few times, since it takes longer
    const any = es => [...es].some(e => { const r = e.getBoundingClientRect(); return r.width >= MIN && r.height >= 80 && (e.tagName !== 'IFRAME' || EMBED.test(e.src)); });
    if (PRIVATE || any(document.querySelectorAll('img,video,iframe,shreddit-post,[style*="url("]')) || looks++ < 6 && media().some(any)) { build(); front(ui.fab); }
  };
  window.__swipeView = { open, close };
  try { if (MENU) GM_registerMenuCommand('Open Swipe view', () => open()); } catch {}
  const stamp0 = () => JSON.stringify(saved.map(s => [s.key, s.at, s.folders]));
  // a post saved on another tab shows up when this page is looked at again
  if (PRIVATE) document.addEventListener('visibilitychange', () => { if (document.hidden || !on || at >= 0) return; const n = stamp0(); recall(); if (n === stamp0()) show(); else { items = saved.map(s => aiBack({ ...s })); ownMore(); const y = ui.grid.scrollTop; choose(filter); ui.grid.scrollTop = y; } });
  if (MENU && !PRIVATE) try {
    GM_registerMenuCommand('Save the open post', () => { if (on && at >= 0) keep(true); });
    GM_registerMenuCommand('Open my Saved page', () => openSaved());
  } catch {}
  // in a tab of its own: this website must not learn the address
  const openSaved = () => { window.open(HOMEPAGE, '_blank', 'noopener,noreferrer'); };
  let item0; const adultItem = () => { try { item0 = GM_registerMenuCommand(`Adult words in search: ${prefs.adult ? 'on' : 'off'}`, () => { adultWords(!store.get('prefs', {}).adult); adultItem(); if (on) toast(`Adult words in search are ${prefs.adult ? 'on' : 'off'}`); }, item0 === undefined ? {} : { id: item0 }); } catch {} };
  if (MENU) adultItem();
  let item1; const aiItem = () => { try { item1 = GM_registerMenuCommand(`AI tags: ${prefs.ai ? AI_SAYS[prefs.ai] : 'off (turning on downloads ' + Math.round(PACK.size / 1e6) + ' MB once)'}`, () => { aiSet(((+store.get('prefs', {}).ai || 0) + 1) % 3); aiItem(); }, item1 === undefined ? {} : { id: item1 }); } catch {} };
  if (MENU) aiItem();
  // only the menu, which no website can reach, lets own tags work on a site
  let item2; const ownItem = () => { try { item2 = GM_registerMenuCommand(`My tags on this site: ${sitesOn().includes(HERE1) ? 'on' : 'off'}`, () => { const l = sitesOn(), had = l.includes(HERE1); if (!teach() && !had) { if (on) toast('First make your own tags: Open my Saved page, then My tags'); return; } store.set('ownSites', had ? l.filter(x => x !== HERE1) : [...l, HERE1].slice(-200)); ownItem(); if (on) toast(`Your own tags are ${had ? 'off' : 'on'} for this site`); for (const i of items) { delete i.ownIds; i.ownWait = 0; } if (on && at >= 0) ownShow(ofPost(list[at])); }, item2 === undefined ? {} : { id: item2 }); } catch {} };
  if (MENU && !PRIVATE) ownItem();
  let resume = null;
  resume = store.get('go', null); if (resume?.host !== location.hostname || !(Math.abs(Date.now() - resume.t) < 60000)) resume = null; else store.set('go', null);
  // arriving on the next page: at its first post, if the person came from a post
  const arrive = async () => {
    open(); if (!on) return; if (/^(photo|gif|video)$/.test(resume.filter)) choose(resume.filter);
    if (resume.post === true) for (const t = Date.now(); on && at < 0 && Date.now() - t < 6000; await wait(150)) if (list.length) return toReel(0);
  };
  const boot = f => { try { f(); } catch (e) { const d = document.createElement('div'); d.textContent = `Swipe view ${VERSION} hit a problem: ${e.message}`; d.style.cssText = 'position:fixed;left:8px;right:8px;bottom:8px;z-index:2147483647;padding:12px;background:#e8245e;color:#fff;font:16px sans-serif'; d.onclick = () => d.remove(); document.documentElement.append(d); clearInterval(looking); } };
  let looking = 0;
  if (AUTO_OPEN || PRIVATE) boot(open);
  else { setTimeout(() => boot(resume ? arrive : offer), 900); looking = setInterval(() => boot(offer), 2000); }
})();
