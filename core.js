/* 傳道奧林匹克・計分規則（純函式，不碰儲存）
   名詞見 CONTEXT.md。參加者端、後台、測試共用這一份。 */
(function (g) {
  const START = "2026-11-15", END = "2026-12-31", ENTRY_END = "2027-01-15", GOAL = 50;
  const CHURCHES = {
    北一區: ["主勝利", "基隆主盼望", "宜蘭主話語", "主愛", "信榮"],
    北二區: ["主希望光", "信主", "主大明"],
    北三區: ["愛與話語", "台北主話語", "天民"],
    中區: ["主和睦光", "聖靈", "主幸福", "主生命"],
    南區: ["主磐石", "主大永", "嘉義主盼望", "實踐"],
  };
  const CHURCH_LIST = Object.values(CHURCHES).flat();
  const regionOf = (c) => Object.keys(CHURCHES).find((z) => CHURCHES[z].includes(c)) || "";

  /* 活動類別（聖誕另外放最上面） */
  const CATS = [
    ["xmas", "🎄", "聖誕節活動"], ["worship", "⛪", "主日禮拜"], ["group", "🏠", "小組／團契"], ["bible", "📖", "查經班"],
    ["praise", "🎵", "讚美敬拜"], ["prayer", "🙏", "禱告會"], ["sport", "⚽", "運動球類"], ["meal", "🍲", "聚餐愛筵"],
    ["outing", "🏕️", "出遊營會"], ["class", "🎨", "才藝／講座"], ["other", "✨", "其他聚會"],
  ];
  const catOf = (k) => CATS.find((c) => c[0] === k);

  /* 回報項目。base = 基本分；once = 每位生命只算一次；only = 只適用某種生命 */
  const ACTS = {
    SS: [
      { k: "link", e: "🤝", t: "把生命連結給教師", base: 20, once: true },
      { k: "lesson", e: "📘", t: "生命聽課", base: 10 },
      { k: "event", e: "🔔", t: "帶生命來教會活動", base: 2 },
      { k: "firstWorship", e: "⛪", t: "第一次參加禮拜", base: 20, once: true },
    ],
    ST: [
      { k: "street", e: "📮", t: "路傳，留下聯絡方式", base: 2, once: true, only: "外部" },
      { k: "meet", e: "👋", t: "和 SS 帶來的生命見面", base: 15, once: true, only: "SS帶來" },
      { k: "intro", e: "📜", t: "前言", base: 8, once: true },
      { k: "lesson", e: "📘", t: "生命聽課", base: 10 },
      { k: "event", e: "🔔", t: "帶生命來教會活動", base: 4, only: "外部" },
      { k: "pastor", e: "🙌", t: "連結給教役者", base: 2, once: true },
      { k: "firstWorship", e: "⛪", t: "第一次參加禮拜", base: 20, once: true },
    ],
  };
  const actOf = (role, k) => (ACTS[role] || []).find((a) => a.k === k);
  /* 這位生命可以回報哪些項目 */
  const actsFor = (role, src) => ACTS[role].filter((a) => !a.only || a.only === src);

  const norm = (s) => String(s || "").normalize("NFKC").replace(/\s+/g, "").toLowerCase();
  /* 生命的比對鍵：名字＋學校正規化後做雜湊。雲端只把這個鍵給別人，不給名字和學校 */
  function h53(str) { let h1 = 0xdeadbeef, h2 = 0x41c6ce57; for (let i = 0; i < str.length; i++) { const c = str.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909); h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36); }
  const lifeKey = (l) => l.key || h53(norm(l.name) + "|" + norm(l.school));
  const personKey = (p) => [p.church, p.role, norm(p.name)].join("|");
  const okEmail = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(s || "").trim());

  /* 日期都用 "YYYY-MM-DD" 字串，台灣時間 */
  let clock = () => new Date();
  const setClock = (f) => { clock = f; };
  const iso = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
  const today = () => iso(clock());
  const addDays = (s, n) => iso(new Date(new Date(s + "T12:00:00").getTime() + n * 864e5));
  const dayLabel = (s) => `${+s.slice(5, 7)}/${+s.slice(8)}（${"日一二三四五六"[new Date(s + "T12:00:00").getDay()]}）`;
  const lastDay = () => (today() < END ? today() : END); /* 可選的最晚日期 */
  const closed = () => today() > ENTRY_END;

  const byId = (arr) => Object.fromEntries(arr.map((x) => [x.id, x]));
  const liveLives = (st) => st.lives.filter((l) => !l.deleted);
  /* 拿掉已刪除的帳號（連同他的生命與紀錄），參加者端與後台算分都用這份 */
  function visible(st) {
    const users = st.users.filter((u) => !u.deleted), ok = new Set(users.map((u) => u.id));
    const lives = st.lives.filter((l) => ok.has(l.owner)), lid = new Set(lives.map((l) => l.id));
    return { ...st, users, lives, logs: st.logs.filter((x) => ok.has(x.user) && lid.has(x.life)) };
  }

  /* 同一身分有兩人以上登記同一位生命 → 需要主辦確認 */
  function dupMap(st) {
    const U = byId(st.users), m = {};
    for (const l of liveLives(st)) {
      const u = U[l.owner];
      if (!u) continue;
      const k = u.role + "|" + lifeKey(l);
      (m[k] ||= []).push(l);
    }
    return m;
  }

  /* 算分時「哪些登記算同一位生命」：預設同名同校就是同一位；
     主辦在待確認按過「是不同的人」的，就各算各的（同身分的鍵是 role|lifeKey，SS 和 ST 之間是 x|lifeKey） */
  function sameLife(st) {
    const U = byId(st.users), R = st.resolved || {};
    const marked = (k, id) => String((R[k] && R[k].note) || "").split(",").includes(id);
    return (l) => {
      const role = (U[l.owner] || {}).role || "", lk = lifeKey(l);
      return (marked(role + "|" + lk, l.id) ? "id:" + l.id : lk) + (marked("x|" + lk, l.id) ? "|" + role : "");
    };
  }

  /* 依事件日期重算所有分數。回傳每筆紀錄加上 p（分）與 note（原因） */
  function score(st) {
    const U = byId(st.users), L = byId(st.lives), same = sameLife(st);
    const rows = st.logs
      .filter((x) => !x.deleted && L[x.life] && !L[x.life].deleted && U[x.user])
      .sort((a, b) => a.date.localeCompare(b.date) || a.at - b.at);
    const shared = {}, both = {}, mine = {}, out = [], stEvents = [];
    for (const x of rows) {
      const u = U[x.user], life = L[x.life], a = actOf(u.role, x.act);
      /* 聽課、第一次參加禮拜：SS 和 ST 一起算（同一件事只能歸一個人）；聖誕加碼：各身分各自算 */
      const S = (shared[u.role + "|" + same(life)] ||= { xmas: [] }), B = (both[same(life)] ||= { lessons: [], worship: false });
      const M = (mine[life.id] ||= { done: new Set(), events: 0 });
      let p = 0, note = "";
      if (!a) note = "這個身分沒有這個項目";
      else if (a.only && a.only !== life.src) note = "這個項目不適用這位生命";
      else if (x.act === "firstWorship" && B.worship) note = "這位生命的第一次參加禮拜已經有人回報了（只能算一個人）";
      else if (a.once) {
        if (x.act === "firstWorship") B.worship = true;
        if (M.done.has(x.act)) note = "這項每位生命只算一次";
        else { M.done.add(x.act); p = a.base; }
      } else if (x.act === "lesson") {
        const first = !B.lessons.length; /* 依日期排序後的第一筆（同一天看誰先回報），SS、ST 一起看 */
        p = first ? 10 : 6; note = first ? "第一次聽課" : "之後的聽課";
        B.lessons.push(x.date);
      } else if (x.act === "event") {
        const firstXmas = x.cat === "xmas" && !S.xmas.length;
        if (x.cat === "xmas") S.xmas.push(x.date);
        if (firstXmas) { p = 5; note = "第一次參加聖誕活動，聖誕加碼"; }
        else if (u.role === "SS") p = 2;
      }
      const row = { ...x, p, note };
      if (x.act === "event" && a && !(a.only && a.only !== life.src) && u.role === "ST") stEvents.push(row);
      out.push(row);
    }
    /* ST 活動分：每位生命依「回報先後」算前 3 次，所有 ST 合計（防刷分）；首次聖誕另外算 5，不佔這 3 次 */
    const n = {}, by = {};
    for (const r of stEvents.sort((a, b) => a.at - b.at)) {
      if (r.p === 5) continue;
      const key = same(L[r.life]), k = (n[key] = (n[key] || 0) + 1);
      const others = (by[key] ||= new Set()).size > (by[key].has(r.user) ? 1 : 0), all = others ? "（所有 ST 一起算）" : "";
      if (k <= 3) { by[key].add(r.user); r.p = 4; r.note = k === 3 ? `依回報先後的第 3 次活動${all}，已算滿 3 次，之後再回報的活動不計分` : `依回報先後的第 ${k} 次活動${all}（最多算 3 次）`; }
      else r.note = `這位生命的活動分已算滿 3 次（${others ? "所有 ST 一起算，" : ""}看回報先後，不是活動日期），這次不計分`;
    }
    return out;
  }

  /* 主辦調整（含期初分數），依 personKey 對應到人，還沒註冊的人之後註冊也會對上 */
  const adjustsOf = (st, u) => (st.adjusts || []).filter((a) => !a.deleted && a.key === personKey(u));

  function totalOf(st, u, scored = score(st)) {
    const logs = scored.filter((x) => x.user === u.id).reduce((n, x) => n + x.p, 0);
    return logs + adjustsOf(st, u).reduce((n, a) => n + a.points, 0);
  }

  /* 新增生命前檢查。error 擋下；warn 只提醒 */
  function checkLife(st, u, d) {
    const name = String(d.name || "").trim(), school = String(d.school || "").trim();
    if (!name) return { error: "請填名字或暱稱" };
    if (!school) return { error: "請填學校，之後才分得出同名的人" };
    if (u.role === "ST" && !["外部", "SS帶來"].includes(d.src)) return { error: "請選這位生命是怎麼認識的" };
    const k = lifeKey({ name, school });
    if (liveLives(st).some((l) => l.owner === u.id && lifeKey(l) === k)) return { error: "這位生命已經在你的小鎮了" };
    const U = byId(st.users);
    const other = liveLives(st).find((l) => l.owner !== u.id && U[l.owner]?.role === u.role && lifeKey(l) === k);
    if (other) return { warn: `已經有另一位 ${u.role} 登記了「${name}・${school}」。如果是同一位，每一項分數只能有一個人拿，主辦會再向教會確認。` };
    const ss = u.role === "ST" && d.src === "外部" && liveLives(st).some((l) => l.owner !== u.id && U[l.owner]?.role === "SS" && lifeKey(l) === k);
    return { warn: ss ? `已經有 SS 登記了「${name}・${school}」。如果他是 SS 帶來的，請回去選「SS 帶來」。` : "" };
  }

  /* 還沒存進去的新生命（登記時先拿來試算、檢查第一件事） */
  const draftLife = (u, d) => ({ id: "__new", owner: u.id, name: String(d.name || "").trim(), school: String(d.school || "").trim(), src: u.role === "SS" ? "SS帶來" : d.src, at: Infinity });

  /* 送出回報前檢查。回傳錯誤文字，空字串代表可以送出 */
  /* o.admin：主辦修改紀錄時用同一套規則，只是 1/15 之後也能改 */
  function checkLog(st, u, d, o = {}) {
    if (!o.admin && closed()) return "回報已在 1/15 截止";
    const life = st.lives.find((l) => l.id === d.life && !l.deleted && l.owner === u.id);
    if (!life) return "找不到這位生命";
    const a = actOf(u.role, d.act);
    if (!a) return "還沒選做了什麼";
    if (a.only && a.only !== life.src) return "這個項目不適用這位生命";
    if (d.act === "event" && !catOf(d.cat)) return "還沒選哪一種活動";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date || "")) return "還沒選日期";
    if (d.date < START) return "只收 11/15 之後發生的事";
    if (d.date > END) return "只收 12/31 之前發生的事";
    if (d.date > today()) return "日期不能晚於今天";
    const mine = st.logs.filter((x) => !x.deleted && x.life === life.id);
    if (a.once && mine.some((x) => x.act === d.act)) return "這一項已經回報過了";
    if (mine.some((x) => x.act === d.act && x.date === d.date && (x.cat || "") === (d.cat || ""))) return "同一天的同一件事已經回報過了";
    const off = o.admin ? [] : st.logs.filter((x) => x.deleted && x.del_by === "admin" && x.life === life.id && x.act === d.act);
    /* 只擋「同一天同一件事」＝被主辦確認不算的那一筆；之後真的做到了，換日期可以再報 */
    if (off.some((x) => x.date === d.date && (x.cat || "") === (d.act === "event" ? d.cat || "" : ""))) return "這天的這筆經主辦確認後不列入計分。如果是之後才做到，請選實際做到的那一天";
    if (d.act === "event" && d.cat === "worship" && mine.some((x) => x.act === "firstWorship" && x.date === d.date)) return "這天已經回報「第一次參加禮拜」，同一場禮拜不用再報一次";
    if (d.act === "firstWorship" && mine.some((x) => x.act === "event" && x.cat === "worship" && x.date === d.date)) return "這天已經把主日禮拜報成活動了，要改成「第一次參加禮拜」請先刪掉那筆";
    return "";
  }

  /* 試算：這筆送出後，我的總分實際增加多少 */
  function preview(st, u, d) {
    const x = { id: "__preview", user: u.id, life: d.life, act: d.act, cat: d.act === "event" ? d.cat || "" : "", date: d.date, at: Infinity };
    const next = { ...st, logs: [...st.logs, x] };
    const before = byId(score(st)), after = score(next), row = after.find((r) => r.id === "__preview");
    const gain = totalOf(next, u) - totalOf(st, u);
    /* 補報較早的日期時，哪些已經在的紀錄會跟著改分 */
    const moved = after.filter((r) => before[r.id] && before[r.id].p !== r.p);
    const mineMoved = moved.filter((r) => r.user === u.id).map((r) => `${dayLabel(r.date)}那筆 +${before[r.id].p} 改成 +${r.p}`);
    const othersMoved = moved.some((r) => r.user !== u.id) ? "另一位回報者的紀錄（「第一次」看日期）" : "";
    const moveNote = mineMoved.length || othersMoved ? "會跟著重算：" + [mineMoved.join("、"), othersMoved].filter(Boolean).join("；") : "";
    /* 別人（不論 SS 或 ST）回報過同一位生命的聽課 */
    const L = byId(st.lives), same = sameLife(st), me = L[d.life], k = me && same(me);
    const others = d.act === "lesson" && me ? st.logs.filter((y) => !y.deleted && y.act === "lesson" && L[y.life] && !L[y.life].deleted && L[y.life].owner !== u.id && same(L[y.life]) === k) : [];
    if (others.some((y) => y.date === d.date))
      return { gain, p: row ? row.p : 0, note: "這天已經有人回報帶他聽課。同一堂課只能算一個人，主辦會再確認" };
    if (row && row.note === "之後的聽課" && gain === row.p && !st.logs.some((y) => !y.deleted && y.life === d.life && y.act === "lesson"))
      return { gain, p: row.p, note: "已經有人帶這位生命聽過課（「第一次」是看生命，不是看回報的人）" };
    if (!row) return { gain, p: 0, note: "" };
    if (!moveNote) return { gain, p: row.p, note: gain === row.p ? row.note || "" : `這筆記 +${row.p}；${gain ? `總分實際 ${gain > 0 ? "+" : ""}${gain}` : "總分不變"}` };
    return { gain, p: row.p, note: `這筆記 +${row.p}（${row.note || "照算"}）；${moveNote}。${gain ? `總分實際 ${gain > 0 ? "+" : ""}${gain}` : "總分不變"}` };
  }

  /* 全體一起：邀請到的生命（不重複）與來過聖誕活動的生命 */
  function together(st) {
    const L = byId(st.lives), key = sameLife(st), lives = new Set(liveLives(st).map(key)), xmas = new Set();
    for (const x of st.logs) if (!x.deleted && x.cat === "xmas" && L[x.life] && !L[x.life].deleted) xmas.add(key(L[x.life]));
    return { lives: lives.size, xmas: xmas.size };
  }

  const recLabel = (role, x) => {
    if (x.act === "event") { const c = catOf(x.cat); return c ? c[1] + " " + c[2] : "教會活動"; }
    const a = actOf(role, x.act);
    return a ? a.e + " " + a.t : x.act;
  };

  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  const api = { START, END, ENTRY_END, GOAL, CHURCHES, CHURCH_LIST, regionOf, CATS, catOf, ACTS, actOf, actsFor, norm, lifeKey, personKey, okEmail, setClock, iso, today, addDays, dayLabel, lastDay, closed, byId, liveLives, visible, dupMap, score, adjustsOf, totalOf, checkLife, draftLife, checkLog, preview, together, recLabel, esc };
  g.E = api;
  if (typeof module !== "undefined") module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
