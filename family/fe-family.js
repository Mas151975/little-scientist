/* بوابة العالِم الصغير — حساب العيلة
   Family accounts: a parent signs in with Google and adds children; each child's game
   progress (the games' own localStorage saves) is kept in Firestore and follows the child to any device.
   Include synchronously in <head> of every page on kids.future-experts20.com:
   <script src="/family/fe-family.js"></script>                                                     */
(function () {
  'use strict';
  var CONFIG = {
    apiKey: 'AIzaSyCxDKRtilBwxDWcl4sNTJIMyQsBnRDzchE',
    authDomain: 'future-experts20.firebaseapp.com',
    projectId: 'future-experts20',
    storageBucket: 'future-experts20.firebasestorage.app',
    messagingSenderId: '160615011545',
    appId: '1:160615011545:web:8160de26c8fd1e4b8a9ac8'
  };
  var SELF = (document.currentScript && document.currentScript.src) || '';
  var KIDS_ORIGIN = SELF ? new URL(SELF).origin : 'https://kids.future-experts20.com';
  var SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';
  /* game saves that follow the child */
  var SYNC = ['ls_sci4t1', 'ls_math4t1', 'ls_sci5t1', 'ls_sci6t1', 'wasl1', 'geo1'];
  var AVATARS = ['🦁', '🐯', '🐼', '🦊', '🐰', '🐸', '🐵', '🦄', '🐧', '🐬', '🦋', '🌟', '🚀', '⚽', '🎨', '🌸'];

  var LS = window.localStorage;
  /* Google Analytics events (the pages load gtag themselves) */
  function ga(name, p) { try { if (window.gtag) gtag('event', name, Object.assign({ section: 'kids' }, p || {})); } catch (e) {} }
  function g(k) { try { return LS.getItem(k); } catch (e) { return null; } }
  function s(k, v) { try { v == null ? LS.removeItem(k) : LS.setItem(k, v); } catch (e) {} }

  var FE = window.FE = {
    AVATARS: AVATARS, SYNC: SYNC,
    mode: function () { return g('fe_mode'); },            // 'kid' | 'parent' | 'guest' | null
    kid: function () { return g('fe_mode') === 'kid' ? { id: g('fe_kid'), name: g('fe_kidname') || '', av: g('fe_kidav') || '🧒' } : null; }
  };

  /* ---- before any game script runs: give the drawing game the child's name ---- */
  (function () {
    var k = FE.kid();
    if (k && k.name) { s('wasl_cur', k.name); s('wasl_players', JSON.stringify([k.name])); }
  })();

  /* ---- Firebase, loaded only when needed ---- */
  var ready = null;
  function load(src) { return new Promise(function (ok, bad) { var x = document.createElement('script'); x.src = src; x.onload = ok; x.onerror = bad; document.head.appendChild(x); }); }
  FE.fb = function () {
    if (window.__FE_MOCK) { FE._F = window.__FE_MOCK; return Promise.resolve(window.__FE_MOCK); }
    if (!ready) ready = load(SDK + 'firebase-app-compat.js')
      .then(function () { return Promise.all([load(SDK + 'firebase-auth-compat.js'), load(SDK + 'firebase-firestore-compat.js')]); })
      .then(function () {
        if (!firebase.apps.length) firebase.initializeApp(CONFIG);
        FE._F = { auth: firebase.auth(), db: firebase.firestore(), fb: firebase };
        return FE._F;
      });
    return ready;
  };
  FE.user = function () {
    return FE.fb().then(function (F) {
      return new Promise(function (ok) { var off = F.auth.onAuthStateChanged(function (u) { off(); ok(u); }); });
    });
  };
  /* Google sign-in with a popup only. (The redirect way breaks on phones because the sign-in page lives on
     another domain.) The popup must open straight from the tap, so the SDK is loaded beforehand (FE.fb()). */
  FE.signIn = function () {
    var F = FE._F;
    if (!F) return FE.fb().then(function () { throw { code: 'fe/not-ready' }; });
    var p = new F.fb.auth.GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' });
    return F.auth.signInWithPopup(p).then(function (r) {
      var u = r.user, ref = F.db.doc('families/' + u.uid), TS = F.fb.firestore.FieldValue.serverTimestamp();
      return ref.get().then(function (d) {
        var isNew = !d.exists, v = { name: u.displayName || '', email: u.email || '', last: TS };
        if (isNew) v.created = TS;
        if (isNew) ga('parent_signup');
        return ref.set(v, { merge: true });
      }).then(function () { return u; }, function () { return u; });
    });
  };
  FE.signInError = function (e) {
    var c = (e && e.code) || '';
    if (c === 'fe/not-ready') return 'لحظة… دوس على الزرار تاني';
    if (c === 'auth/popup-blocked') return 'المتصفح منع نافذة جوجل. اسمح بالنوافذ المنبثقة (Pop-ups) للموقع ده وجرّب تاني، أو افتح الموقع في Chrome.';
    if (c === 'auth/popup-closed-by-user' || c === 'auth/cancelled-popup-request') return 'النافذة اتقفلت قبل ما تختار الحساب. جرّب تاني.';
    if (c === 'auth/unauthorized-domain') return 'الدومين ده مش مضاف في Firebase.';
    if (c === 'auth/network-request-failed') return 'في مشكلة في النت، جرّب تاني.';
    if (c === 'auth/operation-not-supported-in-this-environment' || c === 'auth/web-storage-unsupported') return 'المتصفح ده مش بيدعم الدخول. افتح الموقع في Chrome أو Safari (مش من جوه فيسبوك أو واتساب).';
    return 'ما قدرناش نسجّل الدخول (' + c + '). جرّب تاني.';
  };
  FE.signOut = function () { return FE.leaveKid().then(function () { return FE.fb(); }).then(function (F) { return F.auth.signOut(); }).then(function () { s('fe_mode', null); }); };

  /* ---- children ---- */
  function kidsCol(F, uid) { return F.db.collection('families/' + uid + '/kids'); }
  FE.kids = function () {
    return FE.user().then(function (u) {
      if (!u) return null;
      return FE.fb().then(function (F) { return kidsCol(F, u.uid).orderBy('created').get(); })
        .then(function (q) { var a = []; q.forEach(function (d) { var x = d.data(); x.id = d.id; a.push(x); }); return a; });
    });
  };
  FE.addKid = function (name, av, grade) {
    return FE.user().then(function (u) {
      return FE.fb().then(function (F) {
        ga('kid_added', { grade: grade || 'غير محدد' });
        return kidsCol(F, u.uid).add({ name: name, av: av, grade: grade || '', created: F.fb.firestore.FieldValue.serverTimestamp() });
      });
    });
  };
  FE.removeKid = function (id) {
    return FE.user().then(function (u) {
      return FE.fb().then(function (F) {
        var base = 'families/' + u.uid + '/kids/' + id;
        return F.db.collection(base + '/progress').get().then(function (q) {
          var b = F.db.batch(); q.forEach(function (d) { b.delete(d.ref); }); b.delete(F.db.doc(base)); return b.commit();
        });
      });
    }).then(function () { if (g('fe_kid') === id) { SYNC.forEach(function (k) { s(k, null); s('fe_sync_' + k, null); }); s('fe_mode', null); s('fe_kid', null); } });
  };

  /* ---- progress sync ---- */
  function progCol(F, uid, kid) { return F.db.collection('families/' + uid + '/kids/' + kid + '/progress'); }
  FE.push = function (force) {
    var k = FE.kid(); if (!k) return Promise.resolve(0);
    var dirty = SYNC.filter(function (key) { var v = g(key); return v != null && v !== g('fe_sync_' + key); });
    if (!dirty.length && !force) return Promise.resolve(0);
    return FE.user().then(function (u) {
      if (!u) return 0;
      return FE.fb().then(function (F) {
        var col = progCol(F, u.uid, k.id), b = F.db.batch();
        dirty.forEach(function (key) { b.set(col.doc(key), { v: g(key), t: F.fb.firestore.FieldValue.serverTimestamp() }); });
        return b.commit().then(function () { dirty.forEach(function (key) { s('fe_sync_' + key, g(key)); }); return dirty.length; });
      });
    });
  };
  FE.pull = function () {
    var k = FE.kid(); if (!k) return Promise.resolve(0);
    return FE.user().then(function (u) {
      if (!u) return 0;
      return FE.fb().then(function (F) { return progCol(F, u.uid, k.id).get(); }).then(function (q) {
        var n = 0;
        q.forEach(function (d) {
          var key = d.id, cloud = d.data().v, local = g(key), last = g('fe_sync_' + key);
          if (SYNC.indexOf(key) < 0) return;
          if (local == null || local === last) { s(key, cloud); s('fe_sync_' + key, cloud); n++; }   // nothing new on this device: take the saved copy
        });
        return n;
      }).then(function (n) { return FE.push().then(function () { return n; }); });
    });
  };
  /* switch this device to a child: save whoever was playing, then load the child's saves */
  FE.useKid = function (kid) {
    return FE.leaveKid().then(function () {
      s('fe_mode', 'kid'); s('fe_kid', kid.id); s('fe_kidname', kid.name); s('fe_kidav', kid.av || '🧒'); s('fe_kidgrade', kid.grade || '');
      s('wasl_cur', kid.name); s('wasl_players', JSON.stringify([kid.name]));
      return FE.pull();
    });
  };
  FE.leaveKid = function () {
    if (!FE.kid()) return Promise.resolve();
    return FE.push().catch(function () {}).then(function () {
      SYNC.forEach(function (k) { s(k, null); s('fe_sync_' + k, null); });
      s('fe_kid', null); s('fe_kidname', null); s('fe_kidav', null); s('fe_kidgrade', null); s('wasl_cur', null); s('wasl_players', null); s('fe_mode', null);
    });
  };
  FE.guest = function () { return FE.leaveKid().then(function () { s('fe_mode', 'guest'); }); };

  /* save while playing: every 20 s and whenever the page is hidden or closed */
  if (FE.kid()) {
    setInterval(function () { FE.push().catch(function () {}); }, 20000);
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') FE.push().catch(function () {}); });
    window.addEventListener('pagehide', function () { FE.push().catch(function () {}); });
  }

  /* ---- shared UI: welcome / child picker ---- */
  var CSS = '#fe-ov{position:fixed;inset:0;z-index:99999;background:linear-gradient(150deg,#0d3b7a,#6a3fd1 55%,#ff4f8b);display:flex;align-items:center;justify-content:center;padding:14px;font-family:Cairo,Tahoma,sans-serif;direction:rtl}' +
    '#fe-ov .bx{background:#fffaf0;border-radius:26px;max-width:440px;width:100%;padding:20px 16px;text-align:center;box-shadow:0 14px 40px rgba(0,0,0,.35);max-height:94vh;overflow:auto}' +
    '#fe-ov h2{margin:4px 0 4px;color:#2b1d5c;font-size:1.5rem}#fe-ov p{margin:0 0 12px;color:#6b5a99;font-weight:700;line-height:1.7}' +
    '#fe-ov .ch{display:flex;align-items:center;gap:12px;width:100%;border:0;border-radius:18px;padding:12px 14px;margin:8px 0;font:inherit;font-weight:900;font-size:1.1rem;color:#fff;cursor:pointer;text-align:right;box-shadow:0 5px 0 rgba(0,0,0,.2)}' +
    '#fe-ov .ch span{font-size:2rem}#fe-ov .ch small{display:block;font-weight:700;font-size:.8rem;opacity:.92}' +
    '#fe-ov .c1{background:linear-gradient(120deg,#1fa85a,#0f7c8c)}#fe-ov .c2{background:linear-gradient(120deg,#ff7a00,#e0287a)}#fe-ov .c3{background:linear-gradient(120deg,#7d8597,#5c6375)}' +
    '#fe-ov .kids{display:grid;grid-template-columns:repeat(auto-fill,minmax(96px,1fr));gap:10px;margin:8px 0}' +
    '#fe-ov .kd{border:3px solid #ffd447;background:#fff;border-radius:20px;padding:10px 4px;font:inherit;font-weight:900;color:#2b1d5c;cursor:pointer}#fe-ov .kd span{display:block;font-size:2.6rem}' +
    '#fe-ov .lnk{background:none;border:0;color:#6a3fd1;font:inherit;font-weight:800;margin-top:6px;cursor:pointer;text-decoration:underline}' +
    '#fe-ov .err{color:#c62828;font-weight:800;min-height:1.2em}' +
    '#fe-chip{white-space:nowrap;display:inline-flex;align-items:center;gap:6px;background:#fff;border:0;border-radius:99px;padding:5px 12px;font:inherit;font-weight:900;color:#2b1d5c;cursor:pointer;box-shadow:0 3px 0 rgba(0,0,0,.15)}';
  CSS += '#fe-nudge{position:fixed;left:50%;bottom:12px;transform:translateX(-50%);width:min(94vw,440px);z-index:2147483001;display:flex;align-items:center;gap:10px;background:#fffdf5;border-radius:20px;padding:12px 14px;box-shadow:0 8px 28px rgba(0,0,0,.28);font-family:Cairo,Tahoma,sans-serif;direction:rtl;color:#2b2160;text-align:right;animation:feup .35s ease}' +
    '#fe-nudge b{display:block;font-size:1.02rem}#fe-nudge small{display:block;color:#6b5a99;font-weight:700}#fe-nudge .nb{display:flex;flex-direction:column;gap:6px}' +
    '#fe-nudge button{border:0;border-radius:999px;padding:8px 16px;font:inherit;font-weight:900;cursor:pointer}#fe-nudge .go{background:linear-gradient(135deg,#1fa85a,#11806f);color:#fff}#fe-nudge .no{background:none;color:#6b5a99;padding:2px 8px;font-size:.85rem}' +
    '@keyframes feup{from{opacity:0;transform:translate(-50%,30px)}to{opacity:1;transform:translate(-50%,0)}}';
  function css() { if (document.getElementById('fe-css')) return; var st = document.createElement('style'); st.id = 'fe-css'; st.textContent = CSS; document.head.appendChild(st); }
  function ov(html) { css(); var o = document.getElementById('fe-ov'); if (!o) { o = document.createElement('div'); o.id = 'fe-ov'; document.body.appendChild(o); } o.innerHTML = '<div class="bx">' + html + '</div>'; return o; }
  function close() { var o = document.getElementById('fe-ov'); if (o) o.remove(); }
  function done(reload) { if (FE.inBridge) { close(); return FE.bridgeDone(); } if (reload) location.reload(); else { close(); FE.refreshChip(); FE.adminBtn(); } }
  FE.close = close;
  var FAMILY_URL = 'https://kids.future-experts20.com/family/';
  var ON_KIDS = /(^|\.)kids\.future-experts20\.com$/.test(location.hostname) || location.hostname === '127.0.0.1' || location.hostname === 'kids.fe.test';
  function back(fn) { return '<button class="lnk" data-a="back">رجوع</button>'; }

  /* first visit: sign in or guest */
  /* sign-in is optional: this card opens from the corner button or from the gentle reminder */
  FE.welcome = function () {
    FE.fb().catch(function () {});                       // load the SDK now so the Google window can open straight from the tap
    var o = ov('<div style="font-size:3rem">👋</div><h2>Register · تسجيل</h2><p>سجّل بحساب جوجل وضيف ولادك، وكل واحد يلاقي نجومه وشهاداته على أي جهاز.</p>' +
      '<button class="ch c1" data-a="in"><span>🔐</span><div>تسجيل الدخول بجوجل<small>ضغطة واحدة لو جوجل فاتح على جهازك</small></div></button>' +
      '<button class="lnk" data-a="later" style="margin-top:6px">رجوع</button><div class="err"></div>');
    o.querySelector('[data-a=in]').onclick = function () {
      var b = this; b.disabled = true;
      FE.signIn().then(function (u) { if (u) { if (FE.inBridge) bpost({ t: 'fe-full' }); FE.panel(true); } }, function (e) { b.disabled = false; o.querySelector('.err').textContent = FE.signInError(e); });
    };
    o.querySelector('[data-a=later]').onclick = function () { done(false); };
  };

  /* a small reminder at the bottom of the screen after the player makes progress (at most every 2 days, 4 times) */
  FE.nudgeOk = function () {
    if (FE.mode() === 'parent' || FE.mode() === 'kid') return false;
    var n = {}; try { n = JSON.parse(g('fe_nudge') || '{}'); } catch (e) {}
    return (n.n || 0) < 4 && Date.now() - (n.t || 0) > 2 * 864e5;
  };
  FE.nudgeLater = function () { var n = {}; try { n = JSON.parse(g('fe_nudge') || '{}'); } catch (e) {} s('fe_nudge', JSON.stringify({ n: (n.n || 0) + 1, t: Date.now() })); };
  FE.nudge = function () {
    if (!FE.nudgeOk() || document.getElementById('fe-nudge')) { if (FE.inBridge) FE.bridgeDone(); return; }
    css(); FE.fb().catch(function () {});
    var d = document.createElement('div'); d.id = 'fe-nudge';
    d.innerHTML = '<div style="font-size:2rem">⭐</div><div style="flex:1"><b>برافو! تحب نحفظ تقدّمك؟</b><small>سجّل بجوجل ونجومك ما تضيعش أبدًا</small></div>' +
      '<div class="nb"><button class="go">سجّل</button><button class="no">مش دلوقتي</button></div>';
    document.body.appendChild(d);
    d.querySelector('.no').onclick = function () { FE.nudgeLater(); d.remove(); if (FE.inBridge) FE.bridgeDone(); };
    d.querySelector('.go').onclick = function () {
      var b = this; b.disabled = true;
      FE.signIn().then(function (u) { d.remove(); if (u) { if (FE.inBridge) bpost({ t: 'fe-full' }); FE.panel(true); } },
        function (e) { b.disabled = false; d.querySelector('small').textContent = FE.signInError(e); });
    };
  };

  /* after signing in (and from the name badge): who is using the site now? add children */
  FE.panel = function (justSignedIn) {
    ov('<div style="font-size:2.4rem">⏳</div><p>لحظة…</p>');
    Promise.all([FE.user(), FE.kids()]).then(function (r) {
      var u = r[0], kids = r[1];
      if (!u) return FE.welcome();
      var first = (u.displayName || '').split(' ')[0], cur = FE.kid();
      var o = ov('<h2>أهلًا ' + esc(first) + ' 👋</h2>' +
        (kids.length ? '<p>مين اللي هيتصفّح دلوقتي؟</p><div class="kids">' +
          kids.map(function (k, i) { return '<button class="kd" data-i="' + i + '"' + (cur && cur.id === k.id ? ' style="border-color:#1fa85a;background:#eafbf0"' : '') + '><span>' + (k.av || '🧒') + '</span>' + esc(k.name) + '</button>'; }).join('') +
          '<button class="kd" data-a="me"><span>🧑</span>أنا</button></div>'
          : '<p>' + (justSignedIn ? 'تمام! ' : '') + 'تحب تضيف أطفال؟ كل طفل بيبقى له اسمه وصورته، وتتحفظ نجومه وشهاداته.</p>') +
        '<div id="fe-add" ' + (kids.length ? 'hidden' : '') + ' style="text-align:right;background:#fff;border-radius:18px;padding:10px;margin:6px 0">' +
        '<input id="fe-kn" maxlength="20" placeholder="اسم الطفل" style="width:100%;font:inherit;font-weight:800;font-size:1.05rem;border:3px solid #e3d9b8;border-radius:14px;padding:8px 10px">' +
        '<div id="fe-avs" style="display:grid;grid-template-columns:repeat(8,1fr);gap:2px;margin:8px 0">' + AVATARS.map(function (a, i) { return '<button data-av="' + a + '" style="font-size:1.5rem;border:3px solid ' + (i ? 'transparent' : '#ff6a00') + ';background:#fff;border-radius:12px;padding:2px;cursor:pointer">' + a + '</button>'; }).join('') + '</div>' +
        '<button class="ch c2" data-a="add" style="justify-content:center;margin:4px 0"><div>➕ ضيف</div></button><div class="err"></div></div>' +
        (kids.length ? '<button class="ch c2" data-a="more" style="justify-content:center"><div>➕ ضيف طفل تاني</div></button>' : '<button class="ch c3" data-a="me" style="justify-content:center"><div>لا، أنا اللي هتصفّح</div></button>') +
        (FE.isAdmin(u) ? '<a id="fe-adm" target="_top" href="' + FAMILY_URL + 'admin/" style="display:flex;justify-content:space-between;align-items:center;margin:10px 0 0;padding:10px 14px;border-radius:14px;background:#1f2a6b;color:#fff;font-weight:900;text-decoration:none">👥 أعضاء الكوميونيتي <b id="fe-admn" style="background:#fff;color:#1f2a6b;border-radius:99px;padding:0 10px">…</b></a>' : '') +
        '<p style="margin-top:8px"><a class="lnk" target="_top" href="' + FAMILY_URL + '">إدارة العيلة</a> · <button class="lnk" data-a="out">تسجيل خروج</button></p>');
      var av = AVATARS[0];
      if (FE.isAdmin(u)) FE._F.db.collection('families').get().then(function (q) { var n = o.querySelector('#fe-admn'); if (n) n.textContent = q.size; }, function () {});
      o.querySelectorAll('#fe-avs button').forEach(function (b) { b.onclick = function () { av = b.dataset.av; o.querySelectorAll('#fe-avs button').forEach(function (x) { x.style.borderColor = x === b ? '#ff6a00' : 'transparent'; }); }; });
      var more = o.querySelector('[data-a=more]'); if (more) more.onclick = function () { o.querySelector('#fe-add').hidden = false; more.hidden = true; o.querySelector('#fe-kn').focus(); };
      o.querySelector('[data-a=add]').onclick = function () {
        var n = o.querySelector('#fe-kn').value.trim().replace(/\s+/g, ' '), b = this;
        if (!n) { o.querySelector('#fe-add .err').textContent = 'اكتب اسم الطفل'; return; }
        b.disabled = true; FE.addKid(n, av, '').then(function () { FE.panel(); }, function () { b.disabled = false; o.querySelector('#fe-add .err').textContent = 'حصلت مشكلة، جرّب تاني'; });
      };
      o.querySelectorAll('.kd[data-i]').forEach(function (b) {
        b.onclick = function () { b.disabled = true; FE.useKid(kids[+b.dataset.i]).then(function () { done(true); }, function () { b.disabled = false; }); };
      });
      o.querySelectorAll('[data-a=me]').forEach(function (b) { b.onclick = function () { var had = !!FE.kid(); FE.leaveKid().then(function () { s('fe_mode', 'parent'); done(had); }); }; });
      o.querySelector('[data-a=out]').onclick = function () { FE.signOut().then(function () { done(true); }); };
    }, function () { var o = ov('<div style="font-size:3rem">📡</div><p>في مشكلة في الاتصال. اتأكد من النت وجرّب تاني.</p><button class="lnk" data-a="back">رجوع</button>'); o.querySelector('[data-a=back]').onclick = close; });
  };
  function esc(t) { return String(t || '').replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  FE.esc = esc;

  /* a small badge showing who is browsing; tapping it opens the panel */
  FE.chipEl = function () {
    css(); var b = document.createElement('button'); b.id = 'fe-chip';
    var framed = false; try { framed = window.top !== window; } catch (e) { framed = true; }
    if (framed) b.style.display = 'none';
    var k = FE.kid(), m = FE.mode();
    b.innerHTML = k ? (k.av + ' ' + esc(k.name) + ' <small style="opacity:.6">· تغيير</small>') : m === 'parent' ? '🧑 حسابي' : '👤 Register';
    b.onclick = function () { m === 'kid' || m === 'parent' ? FE.panel() : FE.welcome(); };
    return b;
  };
  FE.refreshChip = function () { var c = document.getElementById('fe-chip'); if (c) c.replaceWith(FE.chipEl()); };
  /* site owner only: a floating button with the number of members, opening the dashboard */
  var ADMINS = ['future.experts2000@gmail.com', 'masaudnassef75@gmail.com'];
  FE.isAdmin = function (u) { return !!(u && u.email && ADMINS.indexOf(u.email.toLowerCase()) > -1); };
  FE.adminBtn = function () { return;
    if (FE.mode() !== 'parent' || document.getElementById('fe-admin')) return;
    FE.user().then(function (u) {
      if (!FE.isAdmin(u) || document.getElementById('fe-admin')) return;
      css(); var a = document.createElement('a'); a.id = 'fe-admin'; a.href = FAMILY_URL + 'admin/';
      a.innerHTML = '👥 أعضاء الكوميونيتي <b>…</b>';
      a.style.cssText = 'position:fixed;right:12px;bottom:12px;z-index:9999;background:#1f2a6b;color:#fff;font:800 15px/1.2 Cairo,Tahoma,sans-serif;padding:10px 14px;border-radius:999px;box-shadow:0 4px 14px rgba(0,0,0,.25);text-decoration:none;direction:rtl';
      document.body.appendChild(a);
      var st = document.createElement('style'); st.textContent = 'a[href="../../#skills"]{display:none!important}'; document.head.appendChild(st);
      FE._F.db.collection('families').get().then(function (q) { a.querySelector('b').textContent = q.size; }, function () { a.querySelector('b').textContent = ''; });
    }).catch(function () {});
  };

  /* ===== One sign-in for the main site and the portal =====
     The main site (Blogger) shows the sign-in inside a frame from the portal's domain. Both domains are the same
     "site", so the frame shares the portal's storage: whatever is chosen on the main site is already known on the
     portal, and the other way round. */
  var SITE_ORIGINS = ['https://www.future-experts20.com', 'https://future-experts20.com', 'https://future-experts20.blogspot.com'];
  if (location.hostname === 'kids.fe.test') SITE_ORIGINS.push('http://www.fe.test:8793');
  var SITE_KEYS = ['qcl-v2', 'qcl-seen-v2'];                 // سلّم الجودة progress, kept on the parent's own account
  function bpost(m) { SITE_ORIGINS.forEach(function (o) { try { parent.postMessage(m, o); } catch (e) {} }); }
  function bstate(t) {
    var k = FE.kid(), m = { t: t, mode: FE.mode() || '', kid: k ? { name: k.name, av: k.av } : null, admin: false, count: null };
    if (m.mode !== 'parent') return Promise.resolve(m);
    return FE.user().then(function (u) {
      if (!u) { m.mode = ''; s('fe_mode', null); return m; }
      m.name = (u.displayName || '').split(' ')[0];
      if (!FE.isAdmin(u)) return m;
      m.admin = true;
      return FE._F.db.collection('families').get().then(function (q) { m.count = q.size; return m; }, function () { return m; });
    }).catch(function () { return m; });
  }
  FE.bridgeDone = function () { return bstate('fe-done').then(bpost); };
  FE.bridgeMain = function () {
    FE.inBridge = true;
    document.addEventListener('click', function (e) { if (e.target && e.target.id === 'fe-ov') { close(); FE.bridgeDone(); } });
    window.addEventListener('message', function (e) {
      if (SITE_ORIGINS.indexOf(e.origin) < 0) return;
      var m = e.data || {};
      if (m.t === 'fe-show') { m.what === 'panel' ? FE.panel() : m.what === 'nudge' ? FE.nudge() : FE.welcome(); }
      if (m.t === 'fe-get' || m.t === 'fe-put') {
        FE.user().then(function (u) {
          if (!u || FE.mode() !== 'parent') return;
          var base = FE._F.db.collection('families/' + u.uid + '/progress');
          if (m.t === 'fe-put') return Promise.all(Object.keys(m.data || {}).filter(function (k) { return SITE_KEYS.indexOf(k) > -1; })
            .map(function (k) { return base.doc(k).set({ v: m.data[k], t: Date.now() }); }));
          return Promise.all(SITE_KEYS.map(function (k) { return base.doc(k).get().then(function (d) { return [k, d.exists ? d.data().v : null]; }); }))
            .then(function (r) { var o = {}; r.forEach(function (x) { o[x[0]] = x[1]; }); bpost({ t: 'fe-data', data: o }); });
        }).catch(function () {});
      }
    });
    bstate('fe-state').then(bpost);
  };

  /* runs on the main site */
  FE.siteClient = function () {
    if (document.getElementById('fe-br')) return;
    css();
    var f = document.createElement('iframe'); f.id = 'fe-br'; f.title = 'تسجيل الدخول'; f.src = KIDS_ORIGIN + '/family/bridge.html';
    f.setAttribute('allowtransparency', 'true');
    f.style.cssText = 'position:fixed;left:0;right:0;bottom:0;top:0;width:100%;height:100%;border:0;z-index:2147483000;display:none;background:transparent;color-scheme:normal';
    document.body.appendChild(f);
    var st = null, last = '';
    var FULL = 'top:0;height:100%;', STRIP = 'top:auto;height:150px;';
    function size(full) { f.style.top = full ? '0' : 'auto'; f.style.height = full ? '100%' : '150px'; }
    function show(w) { size(w !== 'nudge'); f.style.display = 'block'; f.contentWindow.postMessage({ t: 'fe-show', what: w }, KIDS_ORIGIN); }
    function lvNow() { try { return (JSON.parse(localStorage.getItem('qcl-v2') || 'null') || {}).lv || 0; } catch (e) { return 0; } }
    var lv0 = lvNow();

    function draw() {
      var c = document.getElementById('fe-chip'); if (c) c.remove();
      var a = document.getElementById('fe-admin'); if (a) a.remove();
      c = document.createElement('button'); c.id = 'fe-chip';
      c.innerHTML = st.kid ? (st.kid.av + ' ' + esc(st.kid.name) + ' <small style="opacity:.6">· تغيير</small>') : st.mode === 'parent' ? '🧑 ' + (esc(st.name) || 'حسابي') : '👤 Register';
      var signed = st.mode === 'parent' || st.mode === 'kid';
      if (signed) { c.textContent = st.kid ? st.kid.name : (st.name || 'حسابي'); c.title = 'حسابي'; }
      c.onclick = function () { show(st.mode === 'parent' || st.mode === 'kid' ? 'panel' : 'welcome'); };
      /* sits in the header next to the search box (phone and computer); floats in the corner only if there is no header */
      var sf = document.querySelector('form.hdr-search'), slot = sf && sf.parentElement;
      var base = 'font-family:Cairo,Tahoma,sans-serif;direction:rtl;border:0;cursor:pointer;flex:none;' +
        ('height:40px;border-radius:99px;padding:0 14px;font-size:14px;font-weight:800;background:#1f2a6b;color:#fff;white-space:nowrap;max-width:160px;overflow:hidden;text-overflow:ellipsis');
      if (slot) { c.style.cssText = base + ';margin:0 8px'; slot.insertBefore(c, sf.nextSibling); }
      /* main site only: a small app icon next to Register that opens the kids portal ready to install the app */
      if (slot && location.hostname.indexOf('kids.') !== 0 && !document.getElementById('fe-app')) {
        var ap = document.createElement('a'); ap.id = 'fe-app'; ap.href = 'https://kids.future-experts20.com/?install=1'; ap.target = '_blank'; ap.rel = 'noopener';
        ap.title = 'نزّل تطبيق العالِم الصغير'; ap.setAttribute('aria-label', ap.title);
        ap.innerHTML = '<img src="https://kids.future-experts20.com/app/icon-192.png" alt="" style="width:40px;height:40px;border-radius:12px;display:block">';
        ap.style.cssText = 'flex:none;margin:0 2px;display:block;line-height:0;box-shadow:0 2px 8px rgba(123,63,228,.35);border-radius:12px';
        ap.onclick = function () { try { gtag('event', 'app_link_click', { from: 'main_site' }); } catch (e) {} };
        slot.insertBefore(ap, c.nextSibling);
      }
      else { c.style.cssText = base + ';position:fixed;left:14px;bottom:14px;z-index:9999;box-shadow:0 4px 14px rgba(11,31,77,.28)'; document.body.appendChild(c); }
      if (false) {
        a = document.createElement('a'); a.id = 'fe-admin'; a.href = FAMILY_URL + 'admin/';
        a.innerHTML = '👥 أعضاء الكوميونيتي <b>' + (st.count == null ? '' : st.count) + '</b>';
        a.style.cssText = 'position:fixed;right:12px;bottom:12px;z-index:9999;background:#1f2a6b;color:#fff;font:800 15px/1.2 Cairo,Tahoma,sans-serif;padding:10px 14px;border-radius:999px;box-shadow:0 4px 14px rgba(0,0,0,.25);text-decoration:none;direction:rtl';
        document.body.appendChild(a);
      }
    }
    function local() { var o = {}; SITE_KEYS.forEach(function (k) { try { o[k] = JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { o[k] = null; } }); return o; }
    function score(x) { return x ? (x.lv || 0) * 1e6 + ((x.res || []).length) * 100 + Math.min(99, x.total || 0) : -1; }
    function push() { if (!st || st.mode !== 'parent') return; var o = local(), j = JSON.stringify(o); if (j === last || !o['qcl-v2']) return; last = j; f.contentWindow.postMessage({ t: 'fe-put', data: o }, KIDS_ORIGIN); }
    function onData(cloud) {
      var L = local(), C = cloud || {}, seen = Object.assign({}, C['qcl-seen-v2'] || {}, L['qcl-seen-v2'] || {});
      if (score(C['qcl-v2']) > score(L['qcl-v2'])) {         // the account is further along than this device: take it
        try { localStorage.setItem('qcl-v2', JSON.stringify(C['qcl-v2'])); localStorage.setItem('qcl-seen-v2', JSON.stringify(seen)); } catch (e) {}
        last = JSON.stringify(local());
        if (/quality-career-ladder/.test(location.pathname) && !sessionStorage.getItem('fe_qcl_re')) { sessionStorage.setItem('fe_qcl_re', '1'); location.reload(); }
      } else { try { localStorage.setItem('qcl-seen-v2', JSON.stringify(seen)); } catch (e) {} push(); }   // this device is further along: save it to the account
    }
    window.addEventListener('message', function (e) {
      if (e.origin !== KIDS_ORIGIN) return;
      var m = e.data || {};
      if (m.t === 'fe-state' || m.t === 'fe-done') {
        st = m; f.style.display = 'none'; draw();
        if (m.mode === 'parent') f.contentWindow.postMessage({ t: 'fe-get' }, KIDS_ORIGIN);
      }
      if (m.t === 'fe-data') onData(m.data);
      if (m.t === 'fe-full') size(true);
    });
    setInterval(push, 30000);
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') push(); });
    window.addEventListener('pagehide', push);
  };
  /* pages call FE.start() after they load */
  FE.start = function (opts) {
    opts = opts || {};
    if (!ON_KIDS) return FE.siteClient();
    if (FE.kid() && ON_KIDS) FE.pull().then(function (n) { if (n && opts.onPull) opts.onPull(); }).catch(function () {});
    FE.adminBtn();
    if (opts.floatChip && !document.getElementById('fe-chip')) { var c = FE.chipEl(); c.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:9999'; document.body.appendChild(c); }
  };
})();

/* 🚪 exit button in every game: back to the portal home */
(function () {
  try {
    if (location.hostname.indexOf('kids.') !== 0 && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') return;
    if (!/^\/skills\//.test(location.pathname)) return;  /* curriculum games already have their own red ✖ exit */
    var add = function () {
      if (document.getElementById('fe-exit')) return;
      var a = document.createElement('a'); a.id = 'fe-exit'; a.href = '/'; a.setAttribute('aria-label', 'خروج من اللعبة');
      a.innerHTML = '<span style="font-size:1.05rem">🏠</span><b style="font-weight:800">خروج</b>';
      a.style.cssText = 'position:fixed;top:calc(8px + env(safe-area-inset-top));right:8px;z-index:2147483000;display:flex;align-items:center;gap:4px;padding:5px 11px 5px 9px;border-radius:999px;background:rgba(255,255,255,.92);color:#2b2160;font:700 14px Cairo,Tahoma,sans-serif;text-decoration:none;box-shadow:0 3px 12px rgba(0,0,0,.25);direction:rtl';
      a.onclick = function () { try { gtag('event', 'game_exit', { game: location.pathname.split('/')[2] || '' }); } catch (e) {} };
      document.body.appendChild(a);
    };
    if (document.body) add(); else document.addEventListener('DOMContentLoaded', add);
  } catch (e) {}
})();
