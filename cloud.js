/* 雲端存檔（Firebase Auth + Firestore）。
   畫面照舊修改記憶體裡的 state 再呼叫 commit()；這裡比對上次的雲端內容，
   只送出有變動的欄位，所以兩位老師同時扣堂不會互相蓋掉。
   students/{id}: { name, ct, buys: {id: {...}}, visits: {id: {...}} }
   classes/{id}:  { name, ct, members: [學生 id] }
   teachers/{uid}: { name }（只能在主控台新增） */
window.YogaCloud = (function () {
  "use strict";
  var BATCH = 50;
  var auth, db, FV, FP, cb;
  var subs = [], teacherSub = null;
  var base = { students: {}, classes: {} };
  var meta = {};

  function loadScript(src) {
    return new Promise(function (ok, bad) {
      var el = document.createElement("script");
      el.src = src; el.onload = ok; el.onerror = function () { bad(new Error("load " + src)); };
      document.head.appendChild(el);
    });
  }

  function packStudent(s) {
    var d = { name: s.name, ct: s.ct || 0, buys: {}, visits: {} };
    s.buys.forEach(function (b) { d.buys[b.id] = { date: b.date, n: b.n, paid: b.paid, paidDate: b.paidDate || null, by: b.by || "" }; });
    s.visits.forEach(function (v) { d.visits[v.id] = { date: v.date, at: v.at || 0, cls: v.cls || null, cn: v.cn || "", by: v.by || "" }; });
    return d;
  }
  function packClass(c) { return { name: c.name, ct: c.ct || 0, members: c.members.slice() }; }
  function rows(map) {
    return Object.keys(map || {}).map(function (id) { return Object.assign({}, map[id], { id: id }); });
  }
  function byCreated(a, b) { return (a.ct || 0) - (b.ct || 0) || (a.id < b.id ? -1 : 1); }

  /* ---------- 登入 ---------- */
  function start(cfg, callbacks) {
    cb = callbacks;
    return loadScript("vendor/firebase-app-compat.js").then(function () {
      return Promise.all([loadScript("vendor/firebase-auth-compat.js"), loadScript("vendor/firebase-firestore-compat.js")]);
    }).then(function () {
      firebase.initializeApp(cfg);
      auth = firebase.auth(); db = firebase.firestore();
      auth.languageCode = "zh-TW";
      if (cfg.emulator) { // 只給本機測試用
        auth.useEmulator("http://127.0.0.1:9099", { disableWarnings: true });
        db.useEmulator("127.0.0.1", 8080);
      }
      FV = firebase.firestore.FieldValue; FP = firebase.firestore.FieldPath;
      return db.enablePersistence({ synchronizeTabs: true }).catch(function (e) { console.warn("沒有離線暫存：", e.code); });
    }).then(function () { auth.onAuthStateChanged(onUser); });
  }
  function stopData() {
    subs.forEach(function (f) { f(); }); subs = [];
    base = { students: {}, classes: {} }; meta = {};
  }
  function onUser(user) {
    if (teacherSub) { teacherSub(); teacherSub = null; }
    stopData();
    if (!user) return cb.onAuth("out");
    cb.onAuth("loading");
    teacherSub = db.collection("teachers").doc(user.uid).onSnapshot({ includeMetadataChanges: true }, function (snap) {
      if (!snap.exists) {
        if (snap.metadata.fromCache) return; // 還沒問到伺服器
        stopData();
        return cb.onAuth("denied", { uid: user.uid, email: user.email });
      }
      cb.onAuth("ok", { uid: user.uid, email: user.email, name: String(snap.data().name || user.email) });
      if (!subs.length) listen();
    }, cb.onError);
  }

  /* ---------- 讀 ---------- */
  function listen() {
    ["students", "classes"].forEach(function (col) {
      subs.push(db.collection(col).onSnapshot({ includeMetadataChanges: true }, function (snap) {
        var first = !meta[col];
        meta[col] = { cache: snap.metadata.fromCache, pending: snap.metadata.hasPendingWrites, size: snap.size };
        if (first || snap.docChanges().length) {
          var list = snap.docs.map(function (d) {
            var x = d.data();
            return col === "students"
              ? { id: d.id, name: x.name, ct: x.ct, buys: rows(x.buys), visits: rows(x.visits) }
              : { id: d.id, name: x.name, ct: x.ct, members: x.members || [] };
          }).sort(byCreated);
          base[col] = {};
          list.forEach(function (x) { base[col][x.id] = col === "students" ? packStudent(x) : packClass(x); });
          cb.onData(col, list);
        }
        cb.onStatus();
      }, cb.onError));
    });
  }
  function status() {
    var a = meta.students, b = meta.classes;
    if (!a || !b) return { ready: false };
    var cache = a.cache || b.cache;
    return { ready: !cache || a.size + b.size > 0, online: !cache, pending: a.pending || b.pending };
  }

  /* ---------- 寫 ---------- */
  function diff(state) {
    var ops = [], dels = [];
    function gone(col, now) {
      Object.keys(base[col]).forEach(function (id) { if (!now[id]) dels.push(["delete", db.collection(col).doc(id)]); });
    }
    var ns = {}, nc = {};
    state.students.forEach(function (s) {
      var d = ns[s.id] = packStudent(s), b = base.students[s.id], ref = db.collection("students").doc(s.id), args = [];
      if (!b) return ops.push(["set", ref, d]);
      if (d.name !== b.name) args.push(new FP("name"), d.name);
      ["buys", "visits"].forEach(function (f) {
        Object.keys(d[f]).forEach(function (id) {
          if (JSON.stringify(d[f][id]) !== JSON.stringify(b[f][id])) args.push(new FP(f, id), d[f][id]);
        });
        Object.keys(b[f]).forEach(function (id) { if (!d[f][id]) args.push(new FP(f, id), FV.delete()); });
      });
      if (args.length) ops.push(["update", ref, args]);
    });
    state.classes.forEach(function (c) {
      var d = nc[c.id] = packClass(c), b = base.classes[c.id], ref = db.collection("classes").doc(c.id);
      if (!b) return ops.push(["set", ref, d]);
      if (d.name !== b.name) ops.push(["update", ref, ["name", d.name]]);
      var add = d.members.filter(function (x) { return b.members.indexOf(x) < 0; });
      var del = b.members.filter(function (x) { return d.members.indexOf(x) < 0; });
      if (add.length) ops.push(["update", ref, ["members", FV.arrayUnion.apply(FV, add)]]);
      if (del.length) ops.push(["update", ref, ["members", FV.arrayRemove.apply(FV, del)]]);
    });
    gone("students", ns); gone("classes", nc);
    base = { students: ns, classes: nc };
    return ops.concat(dels);
  }
  function commit(state) {
    var ops = diff(state), jobs = [];
    for (var i = 0; i < ops.length; i += BATCH) {
      var batch = db.batch();
      ops.slice(i, i + BATCH).forEach(function (o) {
        if (o[0] === "update") batch.update.apply(batch, [o[1]].concat(o[2]));
        else if (o[0] === "set") batch.set(o[1], o[2]);
        else batch.delete(o[1]);
      });
      jobs.push(batch.commit()); // 離線時會先排隊，連上網才完成
    }
    Promise.all(jobs).catch(cb.onError);
  }

  return {
    start: start, status: status, commit: commit,
    signIn: function (email, pw) { return auth.signInWithEmailAndPassword(email, pw); },
    resetPassword: function (email) { return auth.sendPasswordResetEmail(email); },
    signOut: function () {
      if (teacherSub) { teacherSub(); teacherSub = null; }
      stopData();
      return auth.signOut().then(function () { return db.terminate(); })
        .then(function () { return db.clearPersistence(); }).catch(function () {})
        .then(function () { location.reload(); });
    }
  };
})();
