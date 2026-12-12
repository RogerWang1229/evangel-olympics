/* 資料層。現在存在這台裝置（localStorage），之後換成 Supabase，介面不變。
   所有改動都寫進 audit（異動紀錄）。 */
(function (g) {
  const E = g.E;
  const KEY = "evangel-data-v1", SESSION = "evangel-me-v1";
  const DEMO = true; /* 測試用：資料是空的就放示範資料。上線前改成 false */

  const empty = () => ({ users: [], lives: [], logs: [], adjusts: [], audit: [] });
  let mem = null;
  function load() {
    try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.users) return s; } catch (e) {}
    if (mem) return mem;
    const s = empty();
    if (DEMO) seed(s);
    save(s);
    return s;
  }
  function save(s) { mem = s; try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {} }
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const who = (u) => `${u.name}（${u.church}・${u.role}）`;
  function audit(s, actor, action, kind, before, after, reason = "") {
    s.audit.push({ id: uid(), at: Date.now(), actor, action, kind, before, after, reason });
  }
  const clone = (x) => (x ? JSON.parse(JSON.stringify(x)) : null);
  const ok = (v) => Promise.resolve(v);
  /* 連結給教師／教役者：記下對方全名 */
  const person = (d) => (E.PERSON[d.act] && String(d.person || "").trim() ? { person: String(d.person).trim().slice(0, 20) } : {});
  const detail = (d) => (d.act === "event" && d.cat === "other" && String(d.detail || "").trim() ? { detail: String(d.detail).trim().slice(0, 20) } : {});
  /* 後台共用一個帳號，所以每次動作都記下是哪位主辦 */
  let bossName = "";
  const boss = () => "主辦" + (bossName ? "・" + bossName : "");

  const db = {
    mode: "local",
    state: () => ok(clone(load())),
    setBoss(n) { bossName = String(n || "").trim(); },

    /* 重複認領確認過了：key = 身分|生命 */
    adminResolveDup(key, note, reason) {
      const s = load();
      s.resolved = s.resolved || {};
      const before = s.resolved[key] ? clone(s.resolved[key]) : null;
      s.resolved[key] = { at: Date.now(), note, reason };
      audit(s, boss(), "重複認領已確認", "dup", before, { key, note }, reason); save(s);
      return ok({});
    },
    /* 禮券已發／未發 */
    adminVoucher(id, given, reason) {
      const s = load(), u = s.users.find((y) => y.id === id);
      if (!u || !reason) return ok({ error: "請寫原因" });
      const before = clone(u);
      if (given) u.voucher = Date.now(); else delete u.voucher;
      audit(s, boss(), given ? "已發禮券" : "取消已發禮券", "user", before, clone(u), reason); save(s);
      return ok({});
    },

    /* ---------- 帳號：email + 本名，不設密碼 ---------- */
    peek(email) {
      const u = load().users.find((x) => x.email === String(email).trim().toLowerCase());
      return ok(u ? { name: u.name, church: u.church, role: u.role } : null);
    },
    register(d) {
      const s = load(), email = String(d.email || "").trim().toLowerCase(), name = String(d.name || "").trim();
      if (!E.okEmail(email)) return ok({ error: "請填正確的 Email" });
      if (s.users.some((u) => u.email === email)) return ok({ error: "exists" });
      if (!name) return ok({ error: "請填你的本名" });
      if (!E.CHURCH_LIST.includes(d.church)) return ok({ error: "請選你的教會" });
      if (!["SS", "ST"].includes(d.role)) return ok({ error: "請選你是 SS 還是 ST" });
      if (!E.GENDERS.includes(d.gender)) return ok({ error: "請選你的性別" });
      const u = { id: uid(), email, name, church: d.church, role: d.role, gender: d.gender, at: Date.now() };
      s.users.push(u); audit(s, who(u), "註冊", "user", null, u); save(s);
      db.setMe(u.id);
      return ok({ user: clone(u) });
    },
    login(email) {
      const u = load().users.find((x) => x.email === String(email).trim().toLowerCase());
      if (!u) return ok({ error: "找不到這個 Email，第一次來請先註冊" });
      db.setMe(u.id);
      return ok({ user: clone(u) });
    },
    me() { const id = localStorage.getItem(SESSION); return ok(clone(load().users.find((u) => u.id === id && !u.deleted)) || null); },
    setMe(id) { localStorage.setItem(SESSION, id); },
    logout() { localStorage.removeItem(SESSION); return ok(); },

    /* ---------- 參加者 ---------- */
    addLife(u, d) {
      const s = load(), c = E.checkLife(s, u, d);
      if (c.error) return ok(c);
      const l = { ...E.draftLife(u, d), id: uid(), at: Date.now() };
      s.lives.push(l); audit(s, who(u), "新增生命", "life", null, l); save(s);
      return ok({ life: clone(l), warn: c.warn });
    },
    addLog(u, d) {
      const s = load(), error = E.checkLog(s, u, d);
      if (error) return ok({ error });
      const pv = E.preview(s, u, d);
      const x = { id: uid(), user: u.id, life: d.life, act: d.act, cat: d.act === "event" ? d.cat : "", date: d.date, at: Date.now(), ...person(d), ...detail(d) };
      s.logs.push(x); audit(s, who(u), "回報", "log", null, x); save(s);
      return ok({ log: clone(x), ...pv });
    },
    /* 登記生命＋第一件事，一次送出 */
    addLifeLog(u, d, g) {
      const s = load(), c = E.checkLife(s, u, d);
      if (c.error) return ok(c);
      const l = { ...E.draftLife(u, d), id: uid(), at: Date.now() };
      const s2 = { ...s, lives: [...s.lives, l] }, lg = { ...g, life: l.id }, error = E.checkLog(s2, u, lg, { creating: true });
      if (error) return ok({ error });
      const pv = E.preview(s2, u, lg);
      const x = { id: uid(), user: u.id, life: l.id, act: g.act, cat: g.act === "event" ? g.cat : "", date: g.date, at: Date.now(), ...person(g), ...detail(g) };
      s.lives.push(l); audit(s, who(u), "新增生命", "life", null, clone(l));
      s.logs.push(x); audit(s, who(u), "回報", "log", null, x); save(s);
      return ok({ life: clone(l), log: clone(x), ...pv });
    },
    removeLog(u, id) {
      const s = load(), x = s.logs.find((y) => y.id === id && y.user === u.id && !y.deleted);
      if (!x) return ok({ error: "找不到這筆紀錄" });
      const before = clone(x); x.deleted = Date.now(); audit(s, who(u), "刪除紀錄", "log", before, clone(x)); save(s);
      return ok({});
    },
    removeLife(u, id) {
      const s = load(), l = s.lives.find((y) => y.id === id && y.owner === u.id && !y.deleted);
      if (!l) return ok({ error: "找不到這位生命" });
      const before = clone(l); l.deleted = Date.now(); audit(s, who(u), "刪除生命", "life", before, clone(l)); save(s);
      return ok({});
    },

    /* ---------- 主辦後台：每個動作都要寫原因 ---------- */
    adminEditLog(id, patch, reason) {
      const s = load(), x = s.logs.find((y) => y.id === id);
      if (!x) return ok({ error: "找不到這筆紀錄" });
      const before = clone(x); Object.assign(x, patch); audit(s, boss(), "修改紀錄", "log", before, clone(x), reason); save(s);
      return ok({});
    },
    adminRemoveLog(id, reason) {
      const s = load(), x = s.logs.find((y) => y.id === id);
      if (!x) return ok({ error: "找不到這筆紀錄" });
      /* 只刪這一筆；生命留著，本人會看到這筆灰掉、不計分 */
      const before = clone(x); x.deleted = Date.now(); x.del_by = "admin"; audit(s, boss(), "刪除紀錄", "log", before, clone(x), reason);
      save(s);
      return ok({});
    },
    adminRestoreLog(id, reason) {
      const s = load(), x = s.logs.find((y) => y.id === id);
      if (!x) return ok({ error: "找不到這筆紀錄" });
      const before = clone(x); delete x.deleted; delete x.del_by; audit(s, boss(), "復原紀錄", "log", before, clone(x), reason); save(s);
      return ok({});
    },
    /* 刪除帳號：資料填錯時讓本人重新註冊。Email 空出來 */
    adminRemoveUser(id) {
      const s = load(), u = s.users.find((y) => y.id === id && !y.deleted);
      if (!u) return ok({ error: "找不到這位參加者" });
      const before = clone(u); u.deleted = Date.now(); u.del_email = u.email; u.email = "deleted:" + u.id;
      audit(s, boss(), "刪除帳號", "user", before, clone(u)); save(s);
      return ok({});
    },
    adminRestoreUser(id) {
      const s = load(), u = s.users.find((y) => y.id === id && y.deleted);
      if (!u) return ok({ error: "找不到這位參加者" });
      if (s.users.some((y) => y.email === u.del_email)) return ok({ error: `${u.del_email} 已經重新註冊了，不能復原` });
      const before = clone(u); u.email = u.del_email; delete u.del_email; delete u.deleted;
      audit(s, boss(), "復原帳號", "user", before, clone(u)); save(s);
      return ok({});
    },
    adminEditUser(id, patch, reason) {
      const s = load(), u = s.users.find((y) => y.id === id);
      if (!u) return ok({ error: "找不到這位參加者" });
      if (patch.role && patch.role !== u.role && s.lives.some((l) => l.owner === id && !l.deleted)) return ok({ error: "已經有回報的人不能改身分" });
      if (patch.email && s.users.some((y) => y.id !== id && y.email === patch.email)) return ok({ error: "這個 Email 已經有人用了" });
      { const k = E.personKey({ ...u, ...patch }); const twin = s.users.find((y) => y.id !== id && !y.deleted && E.personKey(y) === k); if (twin) return ok({ error: `已經有一位 ${twin.name}（${twin.church}・${twin.role}，${twin.email}）。同教會同身分不能同名，請在名字後面加註區別，例如「王小華（大）」` }); }
      const before = clone(u), oldKey = E.personKey(u); Object.assign(u, patch);
      { const nk = E.personKey(u); if (nk !== oldKey) for (const a of s.adjusts || []) if (a.key === oldKey) Object.assign(a, { key: nk, church: u.church, role: u.role, name: u.name }); }
      audit(s, boss(), "修改參加者", "user", before, clone(u), reason); save(s);
      return ok({});
    },
    /* 加減分或期初分數。p = {church, role, name} */
    adminAdjust(p, points, reason, kind = "調整") {
      points = Number(points);
      if (!reason) return ok({ error: "請寫原因" });
      if (!Number.isFinite(points)) return ok({ error: "請填分數（可以是負數）" });
      if (!points) return ok({ error: "分數不能是 0" });
      if (!E.CHURCH_LIST.includes(p.church) || !["SS", "ST"].includes(p.role) || !String(p.name || "").trim()) return ok({ error: "教會、身分、本名都要填" });
      const s = load();
      const a = { id: uid(), at: Date.now(), key: E.personKey(p), church: p.church, role: p.role, name: p.name.trim(), points, reason, kind };
      s.adjusts.push(a); audit(s, boss(), kind === "期初" ? "期初分數" : "調整分數", "adjust", null, a, reason); save(s);
      return ok({ adjust: clone(a) });
    },
    adminRemoveAdjust(id, reason) {
      const s = load(), a = s.adjusts.find((y) => y.id === id);
      if (!a) return ok({ error: "找不到這筆調整" });
      const before = clone(a); a.deleted = Date.now(); audit(s, boss(), "撤回調整", "adjust", before, clone(a), reason); save(s);
      return ok({});
    },
    clearDemo() {
      const s = load(), n = s.users.filter((u) => u.demo).length;
      for (const k of ["users", "lives", "logs", "adjusts"]) s[k] = s[k].filter((x) => !x.demo);
      audit(s, boss(), "清除示範資料", "system", null, null, `移除 ${n} 位示範參加者`); save(s);
      return ok({});
    },
    hasDemo: () => ok(load().users.some((u) => u.demo)),

    /* 別的分頁改了資料就通知（後台與參加者端同時開時用） */
    onChange(fn) { g.addEventListener("storage", (e) => { if (e.key === KEY) { mem = null; fn(); } }); },
  };

  /* ---------- 示範資料（虛構人物，只在測試時出現） ---------- */
  function seed(s) {
    const P = [
      ["demo@example.com", "王小華", "天民", "SS"], ["ss2@example.com", "李大明", "天民", "SS"], ["st1@example.com", "陳美玲", "天民", "ST"],
      ["ss3@example.com", "張阿哲", "主愛", "SS"], ["st2@example.com", "林建宏", "聖靈", "ST"], ["ss4@example.com", "黃佩佩", "主磐石", "SS"],
      ["ss5@example.com", "吳承恩", "主希望光", "SS"], ["st3@example.com", "許文華", "主磐石", "ST"], ["ss6@example.com", "蔡宜庭", "聖靈", "SS"],
    ];
    const U = P.map(([email, name, church, role], i) => ({ id: "du" + i, email, name, church, role, at: i, demo: true }));
    s.users.push(...U);
    const L = [
      [0, "小安", "建國高中"], [0, "Mia", "中山女高"], [1, "阿凱", "成功高中"], [2, "小安", "建國高中", "SS帶來"], [2, "宗翰", "師大附中", "外部"],
      [3, "小雨", "景美女中"], [4, "阿文", "松山高中", "外部"], [5, "思妤", "高雄女中"], [5, "柏翰", "雄中"], [6, "子晴", "北一女中"],
      [7, "思妤", "高雄女中", "SS帶來"], [8, "家豪", "台中一中"], [1, "小安", "建國高中"],
    ];
    const lives = L.map(([o, name, school, src], i) => ({ id: "dl" + i, owner: "du" + o, name, school, src: src || "SS帶來", at: i, demo: true }));
    s.lives.push(...lives);
    const X = [
      [0, 0, "link", "11-20"], [0, 0, "lesson", "11-27"], [0, 1, "event", "12-06", "xmas"],
      [1, 2, "link", "11-18"], [1, 2, "event", "11-29", "sport"], [1, 12, "lesson", "12-01"],
      [2, 3, "meet", "11-21"], [2, 3, "intro", "11-22"], [2, 3, "lesson", "11-28"], [2, 4, "street", "11-16"], [2, 4, "event", "12-05", "xmas"], [2, 4, "event", "11-30", "group"],
      [3, 5, "link", "11-19"], [3, 5, "event", "12-06", "xmas"], [3, 5, "event", "11-23", "meal"],
      [4, 6, "street", "11-17"], [4, 6, "intro", "11-24"], [4, 6, "event", "12-07", "xmas"], [4, 6, "firstWorship", "11-29"],
      [5, 7, "link", "11-22"], [5, 7, "lesson", "11-30"], [5, 8, "link", "12-02"], [5, 7, "event", "12-06", "xmas"],
      [6, 9, "link", "11-25"], [6, 9, "event", "12-01", "praise"],
      [7, 10, "meet", "11-26"], [7, 10, "lesson", "12-03"], [8, 11, "link", "12-04"], [8, 11, "event", "12-07", "xmas"],
    ];
    s.logs.push(...X.map(([u, l, act, d, cat], i) => ({ id: "dx" + i, user: "du" + u, life: "dl" + l, act, cat: cat || "", date: "2026-" + d, at: i, demo: true })));
  }

  g.db = db;
})(window);
