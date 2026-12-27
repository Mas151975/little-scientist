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
  var SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';
  /* game saves that follow the child */
  var SYNC = ['ls_sci4t1', 'ls_math4t1', 'ls_sci5t1', 'ls_sci6t1', 'wasl1'];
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
  function css() { if (document.getElementById('fe-css')) return; var st = document.createElement('style'); st.id = 'fe-css'; st.textContent = CSS; document.head.appendChild(st); }
  function ov(html) { css(); var o = document.getElementById('fe-ov'); if (!o) { o = document.createElement('div'); o.id = 'fe-ov'; document.body.appendChild(o); } o.innerHTML = '<div class="bx">' + html + '</div>'; return o; }
  function close() { var o = document.getElementById('fe-ov'); if (o) o.remove(); }
  FE.close = close;
  var FAMILY_URL = 'https://kids.future-experts20.com/family/';
  var ON_KIDS = /(^|\.)kids\.future-experts20\.com$/.test(location.hostname) || location.hostname === '127.0.0.1';
  function back(fn) { return '<button class="lnk" data-a="back">رجوع</button>'; }

  /* first visit: sign in or guest */
  FE.welcome = function () {
    FE.fb().catch(function () {});                       // load the SDK now so the Google window can open straight from the tap
    var o = ov('<div style="font-size:3rem">👋</div><h2>أهلًا بيك في Future Experts20</h2><p>سجّل بحساب جوجل عشان نحفظ تقدّم عيالك ونجومهم وشهاداتهم على أي جهاز، أو ادخل كضيف.</p>' +
      '<button class="ch c1" data-a="in"><span>🔐</span><div>تسجيل الدخول بجوجل<small>ضغطة واحدة، من غير باسوورد جديد</small></div></button>' +
      '<button class="ch c3" data-a="guest"><span>👤</span><div>ادخل كضيف<small>اتفرّج والعب براحتك من غير حساب</small></div></button><div class="err"></div>');
    o.querySelector('[data-a=in]').onclick = function () {
      var b = this; b.disabled = true;
      FE.signIn().then(function (u) { if (u) FE.panel(true); }, function (e) { b.disabled = false; o.querySelector('.err').textContent = FE.signInError(e); });
    };
    o.querySelector('[data-a=guest]').onclick = function () { var had = !!FE.kid(); FE.guest().then(function () { had ? location.reload() : (close(), FE.refreshChip()); }); };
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
        '<div id="fe-avs" style="display:grid;grid-template-columns:repeat(6,1fr);gap:4px;margin:8px 0">' + AVATARS.map(function (a, i) { return '<button data-av="' + a + '" style="font-size:1.5rem;border:3px solid ' + (i ? 'transparent' : '#ff6a00') + ';background:#fff;border-radius:12px;padding:2px;cursor:pointer">' + a + '</button>'; }).join('') + '</div>' +
        '<button class="ch c2" data-a="add" style="justify-content:center;margin:4px 0"><div>➕ ضيف</div></button><div class="err"></div></div>' +
        (kids.length ? '<button class="ch c2" data-a="more" style="justify-content:center"><div>➕ ضيف طفل تاني</div></button>' : '<button class="ch c3" data-a="me" style="justify-content:center"><div>لا، أنا اللي هتصفّح</div></button>') +
        '<p style="margin-top:8px"><a class="lnk" href="' + FAMILY_URL + '">إدارة العيلة</a> · <button class="lnk" data-a="out">تسجيل خروج</button></p>');
      var av = AVATARS[0];
      o.querySelectorAll('#fe-avs button').forEach(function (b) { b.onclick = function () { av = b.dataset.av; o.querySelectorAll('#fe-avs button').forEach(function (x) { x.style.borderColor = x === b ? '#ff6a00' : 'transparent'; }); }; });
      var more = o.querySelector('[data-a=more]'); if (more) more.onclick = function () { o.querySelector('#fe-add').hidden = false; more.hidden = true; o.querySelector('#fe-kn').focus(); };
      o.querySelector('[data-a=add]').onclick = function () {
        var n = o.querySelector('#fe-kn').value.trim().replace(/\s+/g, ' '), b = this;
        if (!n) { o.querySelector('#fe-add .err').textContent = 'اكتب اسم الطفل'; return; }
        b.disabled = true; FE.addKid(n, av, '').then(function () { FE.panel(); }, function () { b.disabled = false; o.querySelector('#fe-add .err').textContent = 'حصلت مشكلة، جرّب تاني'; });
      };
      o.querySelectorAll('.kd[data-i]').forEach(function (b) {
        b.onclick = function () { b.disabled = true; FE.useKid(kids[+b.dataset.i]).then(function () { location.reload(); }, function () { b.disabled = false; }); };
      });
      o.querySelectorAll('[data-a=me]').forEach(function (b) { b.onclick = function () { var had = !!FE.kid(); FE.leaveKid().then(function () { s('fe_mode', 'parent'); had ? location.reload() : (close(), FE.refreshChip(), FE.adminBtn()); }); }; });
      o.querySelector('[data-a=out]').onclick = function () { FE.signOut().then(function () { location.reload(); }); };
    }, function () { var o = ov('<div style="font-size:3rem">📡</div><p>في مشكلة في الاتصال. اتأكد من النت وجرّب تاني.</p><button class="lnk" data-a="back">رجوع</button>'); o.querySelector('[data-a=back]').onclick = close; });
  };
  function esc(t) { return String(t || '').replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  FE.esc = esc;

  /* a small badge showing who is browsing; tapping it opens the panel */
  FE.chipEl = function () {
    css(); var b = document.createElement('button'); b.id = 'fe-chip';
    var k = FE.kid(), m = FE.mode();
    b.innerHTML = k ? (k.av + ' ' + esc(k.name) + ' <small style="opacity:.6">· تغيير</small>') : m === 'parent' ? '🧑 حسابي' : '🔐 تسجيل الدخول';
    b.onclick = function () { m === 'kid' || m === 'parent' ? FE.panel() : FE.welcome(); };
    return b;
  };
  FE.refreshChip = function () { var c = document.getElementById('fe-chip'); if (c) c.replaceWith(FE.chipEl()); };
  /* site owner only: a floating button with the number of members, opening the dashboard */
  var ADMINS = ['future.experts2000@gmail.com', 'masaudnassef75@gmail.com'];
  FE.isAdmin = function (u) { return !!(u && u.email && ADMINS.indexOf(u.email.toLowerCase()) > -1); };
  FE.adminBtn = function () {
    if (FE.mode() !== 'parent' || document.getElementById('fe-admin')) return;
    FE.user().then(function (u) {
      if (!FE.isAdmin(u) || document.getElementById('fe-admin')) return;
      css(); var a = document.createElement('a'); a.id = 'fe-admin'; a.href = FAMILY_URL + 'admin/';
      a.innerHTML = '👥 أعضاء الكوميونيتي <b>…</b>';
      a.style.cssText = 'position:fixed;right:12px;bottom:12px;z-index:9999;background:#1f2a6b;color:#fff;font:800 15px/1.2 Cairo,Tahoma,sans-serif;padding:10px 14px;border-radius:999px;box-shadow:0 4px 14px rgba(0,0,0,.25);text-decoration:none;direction:rtl';
      document.body.appendChild(a);
      FE._F.db.collection('families').get().then(function (q) { a.querySelector('b').textContent = q.size; }, function () { a.querySelector('b').textContent = ''; });
    }).catch(function () {});
  };
  /* pages call FE.start() after they load */
  FE.start = function (opts) {
    opts = opts || {};
    if (!FE.mode()) FE.welcome();
    else if (FE.kid() && ON_KIDS) FE.pull().then(function (n) { if (n && opts.onPull) opts.onPull(); }).catch(function () {});
    FE.adminBtn();
    if (opts.floatChip && !document.getElementById('fe-chip')) { var c = FE.chipEl(); c.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:9999'; document.body.appendChild(c); }
  };
})();
