/* 雲端資料層（Supabase）。介面和 store.js 一樣；config.js 有填網址才會啟用。
   網頁只呼叫資料庫裡的 ev_* 函式，資料表本身不對外開放。 */
(function (g) {
  const C = g.EV_CONFIG || {};
  if (!C.url || !C.key) return; /* 沒設定就繼續用 store.js（本機測試版） */
  const E = g.E, SESSION = "evangel-cloud-me", ADMIN = "evangel-admin-pw";

  async function rpc(fn, args) {
    try {
      const r = await fetch(`${C.url}/rest/v1/rpc/${fn}`, {
        method: "POST",
        headers: { apikey: C.key, "Content-Type": "application/json", ...(C.key.startsWith("eyJ") ? { Authorization: "Bearer " + C.key } : {}) },
        body: JSON.stringify(args || {}),
      });
      if (!r.ok) { console.error(fn, r.status, await r.text()); return { error: "系統忙碌中，請稍後再試一次" }; }
      return await r.json();
    } catch (e) { return { error: "網路連不上，請確認網路後再試一次" }; }
  }
  const sess = () => { try { return JSON.parse(localStorage.getItem(SESSION)) || {}; } catch (e) { return {}; } };
  const auth = () => ({ p_uid: sess().id || null, p_token: sess().token || null });
  const lifeArgs = (u, d) => { const l = E.draftLife(u, d);
    return { p_name: l.name, p_gender: l.gender, p_age: l.age, p_dept: l.dept, p_how: l.how || "", p_src: l.src, p_ss: l.ss_name || "", p_contact: l.contact || "", p_key: E.lifeKey(l) }; };
  let pw = sessionStorage.getItem(ADMIN) || "", bossName = "", last = "";
  const norm = (s) => ({ users: [], lives: [], logs: [], adjusts: [], audit: [], resolved: {}, ...s });

  async function state() {
    const s = pw ? await rpc("ev_admin_state", { pw }) : await rpc("ev_state", auth());
    if (!s || s.error) { if (s && s.error === "密碼不對") { pw = ""; sessionStorage.removeItem(ADMIN); } return norm({ error: s && s.error }); }
    last = JSON.stringify(s);
    return norm(s);
  }
  const done = (r) => (r && r.error ? r : r || {});

  const db = {
    mode: "cloud",
    state,
    setBoss(n) { bossName = String(n || "").trim(); },

    /* ---------- 參加者 ---------- */
    async register(d) {
      const r = await rpc("ev_register_v2", { p_email: d.email, p_name: d.name, p_church: d.church, p_role: d.role, p_gender: d.gender });
      if (r.user) { localStorage.setItem(SESSION, JSON.stringify({ id: r.user.id, token: r.user.token })); delete r.user.token; }
      return r;
    },
    async login(email) {
      const r = await rpc("ev_login", { p_email: email });
      if (r.user) { localStorage.setItem(SESSION, JSON.stringify({ id: r.user.id, token: r.user.token })); delete r.user.token; }
      return r;
    },
    async me() { if (!sess().id) return null; const r = await rpc("ev_me", auth()); return r && r.id ? r : null; },
    setMe() {},
    async logout() { localStorage.removeItem(SESSION); },

    /* 新版登記：全名、年齡、部門、怎麼認識的（ST 選 SS 帶來要填 SS 全名；路傳要選聯絡方式種類） */
    async addLife(u, d) {
      const s = await state(), c = E.checkLife(s, u, d);
      if (c.error) return c;
      const r = await rpc("ev_add_life_v3", { ...auth(), ...lifeArgs(u, d) });
      return r.error ? r : { life: r.life, warn: c.warn };
    },
    async addLog(u, d) {
      const s = await state(), error = E.checkLog(s, u, d);
      if (error) return { error };
      const pv = E.preview(s, u, d);
      const r = await rpc("ev_add_log_v3", { ...auth(), p_life: d.life, p_act: d.act, p_cat: d.cat || "", p_date: d.date, p_person: d.person || "", p_detail: d.detail || "" });
      return r.error ? r : { log: r.log, ...pv };
    },
    /* 登記生命＋第一件事，一次送出 */
    async addLifeLog(u, d, g) {
      const s = await state(), c = E.checkLife(s, u, d);
      if (c.error) return c;
      const draft = E.draftLife(u, d);
      const s2 = { ...s, lives: [...s.lives, draft] }, lg = { ...g, life: draft.id }, error = E.checkLog(s2, u, lg, { creating: true });
      if (error) return { error };
      const pv = E.preview(s2, u, lg);
      const r = await rpc("ev_add_life_log_v4", { ...auth(), ...lifeArgs(u, d), p_act: g.act, p_cat: g.cat || "", p_date: g.date, p_person: g.person || "", p_detail: g.detail || "" });
      return r.error ? r : { life: r.life, log: r.log, ...pv };
    },
    async removeLog(u, id) { return done(await rpc("ev_remove_log", { ...auth(), p_id: id })); },
    async removeLife(u, id) { return done(await rpc("ev_remove_life", { ...auth(), p_id: id })); },

    /* ---------- 主辦後台 ---------- */
    async adminLogin(p) { const ok = await rpc("ev_admin_check", { pw: p }); if (ok === true) { pw = p; sessionStorage.setItem(ADMIN, p); return true; } return false; },
    adminOk: () => !!pw,
    adminLogout() { pw = ""; sessionStorage.removeItem(ADMIN); },
    async adminEditLog(id, patch, reason) { return done(await rpc("ev_admin_edit_log_v2", { pw, boss: bossName, p_id: id, p_date: patch.date, p_act: patch.act, p_cat: patch.cat || "", p_person: patch.person || "", reason })); },
    async adminRemoveLog(id, reason) { return done(await rpc("ev_admin_set_deleted", { pw, boss: bossName, p_table: "log", p_id: id, p_delete: true, reason })); },
    async adminRestoreLog(id, reason) { return done(await rpc("ev_admin_set_deleted", { pw, boss: bossName, p_table: "log", p_id: id, p_delete: false, reason })); },
    async adminRemoveUser(id) { return done(await rpc("ev_admin_set_deleted", { pw, boss: "", p_table: "user", p_id: id, p_delete: true, reason: "" })); },
    async adminRestoreUser(id) { return done(await rpc("ev_admin_set_deleted", { pw, boss: "", p_table: "user", p_id: id, p_delete: false, reason: "" })); },
    async adminRemoveAdjust(id, reason) { return done(await rpc("ev_admin_set_deleted", { pw, boss: bossName, p_table: "adjust", p_id: id, p_delete: true, reason })); },
    async adminEditUser(id, patch, reason) {
      const s = await state(), u = s.users.find((y) => y.id === id);
      if (!u) return { error: "找不到這位參加者" };
      const k = E.personKey({ ...u, ...patch }), twin = s.users.find((y) => y.id !== id && !y.deleted && E.personKey(y) === k);
      if (twin) return { error: `已經有一位 ${twin.name}（${twin.church}・${twin.role}，${twin.email}）。同教會同身分不能同名，請在名字後面加註區別，例如「王小華（大）」` };
      return done(await rpc("ev_admin_edit_user_v2", { pw, boss: bossName, p_id: id, p_name: patch.name, p_church: patch.church, p_role: patch.role, p_email: patch.email, p_gender: patch.gender, reason }));
    },
    async adminAdjust(p, points, reason, kind = "調整") {
      points = Number(points);
      if (!reason) return { error: "請寫原因" };
      if (!Number.isFinite(points)) return { error: "請填分數（可以是負數）" };
      if (!points) return { error: "分數不能是 0" };
      if (!Number.isInteger(points)) return { error: "分數要是整數" };
      return done(await rpc("ev_admin_adjust", { pw, boss: bossName, p_key: E.personKey(p), p_church: p.church, p_role: p.role, p_name: String(p.name || "").trim(), p_points: points, reason, p_kind: kind }));
    },
    async adminResolveDup(key, note, reason) { return done(await rpc("ev_admin_resolve_dup", { pw, boss: bossName, p_key: key, p_note: note, reason })); },
    async adminVoucher(id, given, reason) { return done(await rpc("ev_admin_voucher", { pw, boss: bossName, p_id: id, p_given: !!given, reason })); },
    async clearDemo() { return {}; },
    async hasDemo() { return false; },

    /* 別人改了資料：每 20 秒看一次，有變才通知；切回這個分頁時也看一次 */
    onChange(fn) {
      const check = async () => {
        if (document.hidden) return;
        const before = last; const s = pw ? await rpc("ev_admin_state", { pw }) : await rpc("ev_state", auth());
        if (!s || s.error) return;
        const now = JSON.stringify(s);
        if (before && now !== before) { last = now; fn(); } else last = now;
      };
      setInterval(check, 20000);
      document.addEventListener("visibilitychange", () => { if (!document.hidden) check(); });
    },
  };
  g.db = db;
})(window);
