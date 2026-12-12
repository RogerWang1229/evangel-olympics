/* 傳道奧林匹克・計分規則（純函式，不碰儲存）
   名詞見 CONTEXT.md。參加者端、後台、測試共用這一份。 */
(function (g) {
  const START = "2026-11-15", END = "2027-01-05", NEWYEAR = "2027-01-01", ENTRY_END = "2027-01-15", GOAL = 50;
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
    ["xmas", "🎄", "聖誕節活動"], ["newyear", "🎉", "元旦活動"], ["worship", "⛪", "主日禮拜"], ["group", "🏠", "小組／團契"], ["bible", "📖", "查經班"],
    ["praise", "🎵", "讚美敬拜"], ["prayer", "🙏", "禱告會"], ["sport", "⚽", "運動球類"], ["meal", "🍲", "聚餐愛筵"],
    ["outing", "🏕️", "出遊營會"], ["class", "🎨", "才藝／講座"], ["other", "✨", "其他聚會"],
  ];
  const catOf = (k) => CATS.find((c) => c[0] === k);
  /* 加碼活動：生命第一次參加 +5，各自獨立（聖誕、元旦都去就兩個都算） */
  const BONUS = { xmas: "聖誕活動", newyear: "元旦活動" };
  const GENDERS = ["男", "女"];
  /* 登記生命的選項 */
  const DEPTS = ["國高中部", "大學部", "青年部", "長年部"];
  const HOWS = ["路傳", "朋友", "同學", "同事", "家人", "其他"];
  const CONTACTS = ["電話", "社群媒體", "其他"];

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
      { k: "event", e: "🔔", t: "帶生命來教會活動", base: 4 },
      { k: "pastor", e: "🙌", t: "連結給教役者（牧者＆中央教役者）", base: 2, once: true },
      { k: "firstWorship", e: "⛪", t: "第一次參加禮拜", base: 20, once: true },
    ],
  };
  const actOf = (role, k) => (ACTS[role] || []).find((a) => a.k === k);
  /* 新版登記（有部門）的生命：見面、路傳在登記時就自動記了，之後不再出現 */
  const AUTO = ["meet", "street"];
  const isNew = (l) => !!(l && l.dept);
  /* 這個項目適不適用這位生命。活動分給「當天帶他來的人」：SS 帶來的生命，那天由 ST 帶來，ST 也能報（主辦決定） */
  const fits = (a, life) => !a.only || a.only === life.src;
  /* 這位生命可以回報哪些項目（life 可以是舊的 src 字串） */
  const actsFor = (role, life) => { const l = typeof life === "string" ? { src: life } : life || {};
    return ACTS[role].filter((a) => fits(a, l) && !(isNew(l) && AUTO.includes(a.k))); };
  /* 要多填名字的項目 */
  const PERSON = { link: "教師全名", pastor: "教役者全名" };
  /* ST 登記新生命時，第一件事由系統決定：SS 帶來 → 見面；自己連結且路傳 → 路傳；其他照選 */
  const autoAct = (u, d) => u.role !== "ST" ? "" : d.src === "SS帶來" ? "meet" : d.how === "路傳" ? "street" : "";

  const norm = (s) => String(s || "").normalize("NFKC").replace(/\s+/g, "").toLowerCase();
  /* 生命的比對鍵：名字＋學校正規化後做雜湊。雲端只把這個鍵給別人，不給名字和學校 */
  function h53(str) { let h1 = 0xdeadbeef, h2 = 0x41c6ce57; for (let i = 0; i < str.length; i++) { const c = str.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909); h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36); }
  /* 新版：全名＋部門；舊版（測試期間登記的）：名字＋學校 */
  const lifeKey = (l) => l.key || (l.dept ? h53(norm(l.name) + "|" + l.dept) : h53(norm(l.name) + "|" + norm(l.school)));
  const near = (a, b) => a == null || b == null || a === "" || b === "" || Math.abs(+a - +b) <= 1;
  /* 同一位生命的鍵：同一個 lifeKey 裡，再依年齡分群（相差不超過 1 歲算同一群）。沒有年齡的舊資料不分群 */
  function idKeys(st) {
    const g = {};
    for (const l of st.lives) (g[lifeKey(l)] ||= []).push(l);
    const m = {};
    for (const [k, arr] of Object.entries(g)) {
      const aged = arr.filter((l) => l.age != null && l.age !== "").sort((a, b) => a.age - b.age);
      let c = 0, start = null;
      for (const l of aged) { if (start != null && l.age - start > 1) c++; if (start == null || l.age - start > 1) start = l.age; m[l.id] = c ? k + "#" + c : k; }
      for (const l of arr) if (!(l.id in m)) m[l.id] = k;
    }
    return (l) => m[l.id] || lifeKey(l);
  }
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
    const U = byId(st.users), m = {}, idk = idKeys(st);
    for (const l of liveLives(st)) {
      const u = U[l.owner];
      if (!u) continue;
      const k = u.role + "|" + idk(l);
      (m[k] ||= []).push(l);
    }
    return m;
  }

  /* 算分時「哪些登記算同一位生命」：預設同名同校就是同一位；
     主辦在待確認按過「是不同的人」的，就各算各的（同身分的鍵是 role|lifeKey，SS 和 ST 之間是 x|lifeKey） */
  function sameLife(st) {
    const U = byId(st.users), R = st.resolved || {}, idk = idKeys(st);
    const marked = (k, id) => String((R[k] && R[k].note) || "").split(",").includes(id);
    return (l) => {
      const role = (U[l.owner] || {}).role || "", lk = idk(l);
      return (marked(role + "|" + lk, l.id) ? "id:" + l.id : lk) + (marked("x|" + lk, l.id) ? "|" + role : "");
    };
  }

  /* 一起照顧：每位生命只算一次的項目，同身分「先回報的人」拿（不看事件日期）。
     回傳另一位同身分的人已經回報的那一筆（沒有就 undefined）。第一次參加禮拜 SS、ST 一起看，另外處理 */
  function takenBy(st, u, life, act) {
    const a = actOf(u.role, act);
    if (!a || !a.once || act === "firstWorship" || !life) return undefined;
    const U = byId(st.users), L = byId(st.lives), same = sameLife(st), k = same(life);
    return st.logs.filter((x) => !x.deleted && x.act === act && x.user !== u.id && U[x.user]?.role === u.role && L[x.life] && !L[x.life].deleted && same(L[x.life]) === k)
      .sort((x, y) => x.at - y.at)[0];
  }
  /* ST 登記新生命自動記的第一件事；另一位 ST 已經報過就不自動記 */
  /* 聖誕、元旦加碼：以生命為準，一位生命只有一次（不分 SS、ST，包括自己）。報過之後加碼卡片不再出現，之後的聖誕、元旦活動照一般活動算 */
  function bonusTaken(st, u, life, cat) {
    if (!life || !(cat in BONUS)) return false;
    const U = byId(st.users), L = byId(st.lives), same = sameLife(st), k = same(life);
    return st.logs.some((x) => !x.deleted && x.act === "event" && x.cat === cat && U[x.user] && L[x.life] && !L[x.life].deleted && same(L[x.life]) === k);
  }
  const autoFor = (st, u, life) => { const k = autoAct(u, life); return k && !takenBy(st, u, life, k) ? k : ""; };

  /* 依事件日期重算所有分數。回傳每筆紀錄加上 p（分）與 note（原因） */
  function score(st) {
    const U = byId(st.users), L = byId(st.lives), same = sameLife(st);
    const rows = st.logs
      .filter((x) => !x.deleted && L[x.life] && !L[x.life].deleted && U[x.user])
      .sort((a, b) => a.date.localeCompare(b.date) || a.at - b.at);
    const both = {}, out = [], stEvents = [];
    /* 只算一次的項目：同身分、同一位生命，依回報先後，第一筆拿分 */
    const first = {};
    for (const x of [...rows].sort((a, b) => a.at - b.at)) { const u = U[x.user], a = actOf(u.role, x.act);
      if (a && a.once && x.act !== "firstWorship" && fits(a, L[x.life])) first[u.role + "|" + same(L[x.life]) + "|" + x.act] ||= x;
      /* 聖誕、元旦加碼：以生命為準，不分 SS、ST，先回報的人拿 */
      if (a && x.act === "event" && x.cat in BONUS) first[same(L[x.life]) + "|b" + x.cat] ||= x; }
    for (const x of rows) {
      const u = U[x.user], life = L[x.life], a = actOf(u.role, x.act);
      /* 聽課、第一次參加禮拜、聖誕和元旦加碼：SS 和 ST 一起算（同一件事只能歸一個人） */
      const B = (both[same(life)] ||= { lessons: [], worship: false });
      let p = 0, note = "";
      if (!a) note = "這個身分沒有這個項目";
      else if (!fits(a, life)) note = "這個項目不適用這位生命";
      else if (x.act === "firstWorship" && B.worship) note = "這位生命的第一次參加禮拜已經有人報過了";
      else if (x.act === "firstWorship") { B.worship = true; p = a.base; }
      else if (a.once) {
        const w = first[u.role + "|" + same(life) + "|" + x.act];
        if (w === x) p = a.base;
        else note = w && w.user !== x.user ? `這一項另一位連結人已經報過了` : "這項每位生命只算一次";
      } else if (x.act === "lesson") {
        const first = !B.lessons.length; /* 依日期排序後的第一筆（同一天看誰先回報），SS、ST 一起看 */
        p = first ? 10 : 6; note = first ? "第一次聽課" : "之後的聽課";
        B.lessons.push(x.date);
      } else if (x.act === "event") {
        const bonus = x.cat in BONUS && first[same(life) + "|b" + x.cat] === x;
        if (bonus) { p = 5; note = x.cat === "xmas" ? "第一次參加聖誕活動，聖誕加碼" : "第一次參加元旦活動，元旦加碼"; }
        else if (u.role === "SS") p = 2;
      }
      const row = { ...x, p, note };
      if (x.act === "event" && a && u.role === "ST") stEvents.push(row);
      out.push(row);
    }
    /* ST 活動分：每位生命依「回報先後」算前 3 次，所有 ST 合計（防刷分）；首次聖誕、首次元旦另外算 5，不佔這 3 次 */
    const n = {}, by = {};
    for (const r of stEvents.sort((a, b) => a.at - b.at)) {
      if (r.p === 5) continue;
      const key = same(L[r.life]), k = (n[key] = (n[key] || 0) + 1);
      (by[key] ||= new Set());
      if (k <= 3) { by[key].add(r.user); r.p = 4; r.note = k === 3 ? `第 3 次活動，已算滿 3 次，之後再回報的活動不計分` : `第 ${k} 次活動（每位生命最多算 3 次）`; }
      else r.note = "這位生命的活動分已算滿 3 次，這次不計分";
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
    const name = String(d.name || "").trim(), age = +d.age;
    if (!name) return { error: "請填這位生命的全名" };
    if (!GENDERS.includes(d.gender)) return { error: "請選這位生命的性別" };
    if (!d.age && d.age !== 0 || !Number.isInteger(age) || age < 6 || age > 99) return { error: "請填年齡（6 到 99 的數字）" };
    if (!DEPTS.includes(d.dept)) return { error: "請選部門" };
    if (u.role === "ST" && !["外部", "SS帶來"].includes(d.src)) return { error: "請選是 SS 帶來的，還是自己連結的" };
    if (u.role === "ST" && d.src === "SS帶來" && !String(d.ssName || "").trim()) return { error: "請填帶他來的 SS 全名" };
    if ((u.role === "SS" || d.src === "外部") && !HOWS.includes(d.how)) return { error: "請選怎麼認識的" };
    if ((u.role === "SS" || d.src === "外部") && d.how === "其他" && !String(d.howOther || "").trim()) return { error: "請寫怎麼認識的" };
    if (u.role === "ST" && d.src === "外部" && d.how === "路傳" && !CONTACTS.includes(d.contact)) return { error: "請選他留下的聯絡方式" };
    if (u.role === "ST" && d.src === "外部" && d.how === "路傳" && d.contact === "其他" && !String(d.contactOther || "").trim()) return { error: "請寫是哪種聯絡方式" };
    const k = lifeKey({ name, dept: d.dept }), same = (l) => lifeKey(l) === k && near(l.age, age);
    if (liveLives(st).some((l) => l.owner === u.id && same(l))) return { error: "這位生命已經在你的小鎮了" };
    const U = byId(st.users), who = `「${name}・${d.dept}・${age} 歲」`;
    /* 一位生命最多兩人連結（SS＋ST、ST＋ST，不能兩位 SS）。超過只提醒、不擋（可能是同名同部門同年齡的另一個人）
       別人的教會不顯示名字，只說「你們教會」或「其他教會」 */
    const owners = [...new Set(liveLives(st).filter((l) => l.owner !== u.id && U[l.owner] && same(l)).map((l) => l.owner))].map((id) => U[id]);
    const nm = (o) => `${u.church && o.church === u.church ? "你們教會" : "其他教會"}的一位 ${o.role} `;
    if (owners.length >= 2) return { warn: `${who}已經有兩位連結人了。如果是同名的另一個人，可以繼續登記` };
    if (u.role === "SS" && owners.some((o) => o.role === "SS")) return { warn: `${nm(owners[0])}已經登記了${who}，每位生命只能有一位 SS 連結。` };
    const other = owners.find((o) => o.role === u.role);
    if (other) return { warn: `${nm(other)}已經登記了${who}。如果是同一位，你們兩人可以一起照顧他。` };
    const ss = u.role === "ST" && d.src === "外部" && liveLives(st).some((l) => l.owner !== u.id && U[l.owner]?.role === "SS" && same(l));
    return { warn: ss ? `已經有 SS 登記了${who}。如果他是 SS 帶來的，請回去選「SS 帶來的」。` : "" };
  }

  /* 還沒存進去的新生命（登記時先拿來試算、檢查第一件事） */
  /* 選「其他」：存成「其他：自己寫的字」 */
  const withOther = (v, t) => v === "其他" ? "其他：" + String(t || "").trim().slice(0, 20) : v;
  const draftLife = (u, d) => {
    const st = u.role === "ST" ? d.src : "SS帶來", out = st === "外部" || u.role === "SS";
    return { id: "__new", owner: u.id, name: String(d.name || "").trim(), gender: d.gender, age: +d.age, dept: d.dept, src: st,
      how: out ? withOther(d.how, d.howOther) : "", ss_name: st === "SS帶來" && u.role === "ST" ? String(d.ssName || "").trim() : "",
      contact: u.role === "ST" && st === "外部" && d.how === "路傳" ? withOther(d.contact, d.contactOther) : "", at: Infinity };
  };

  /* 送出回報前檢查。回傳錯誤文字，空字串代表可以送出 */
  /* o.admin：主辦修改紀錄時用同一套規則，只是 1/15 之後也能改 */
  function checkLog(st, u, d, o = {}) {
    if (!o.admin && closed()) return "回報已在 1/15 截止";
    const life = st.lives.find((l) => l.id === d.life && !l.deleted && l.owner === u.id);
    if (!life) return "找不到這位生命";
    const a = actOf(u.role, d.act);
    if (!a) return "還沒選做了什麼";
    if (!fits(a, life)) return "這個項目不適用這位生命";
    if (d.act === "event" && !catOf(d.cat)) return "還沒選哪一種活動";
    if (!o.admin && d.act === "event" && d.cat === "other" && !String(d.detail || "").trim()) return "請寫是什麼聚會";
    if (takenBy(st, u, life, d.act)) return "這一項另一位連結人已經報過了";
    /* 新版生命：見面、路傳在登記時自動記；之後只有被刪掉了才能補報 */
    if (isNew(life)) {
      const auto = autoFor(st, u, life), creating = o.creating !== undefined ? o.creating : life.id === "__new";
      if (creating && auto && d.act !== auto) return "這位生命登記時會自動記下第一件事";
      if (AUTO.includes(d.act) && d.act !== auto) return "這個項目不適用這位生命";
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date || "")) return "還沒選日期";
    if (d.date < START) return "只收 11/15 之後發生的事";
    if (d.date > END) return "只收 2027/1/5 之前（含）發生的事";
    if (d.act === "event" && d.cat === "newyear" && d.date < NEWYEAR) return "元旦活動請選 1/1 到 1/5";
    if (d.date > today()) return "日期不能晚於今天";
    const mine = st.logs.filter((x) => !x.deleted && x.life === life.id);
    if (a.once && mine.some((x) => x.act === d.act)) return "這一項已經回報過了";
    if (mine.some((x) => x.act === d.act && x.date === d.date && (x.cat || "") === (d.cat || ""))) return "同一天的同一件事已經回報過了";
    const off = o.admin ? [] : st.logs.filter((x) => x.deleted && x.del_by === "admin" && x.life === life.id && x.act === d.act);
    /* 只擋「同一天同一件事」＝被主辦確認不算的那一筆；之後真的做到了，換日期可以再報 */
    if (off.some((x) => x.date === d.date && (x.cat || "") === (d.act === "event" ? d.cat || "" : ""))) return "主辦已確認這天不計分，請選實際做到的那天";
    if (d.act === "event" && d.cat === "worship" && mine.some((x) => x.act === "firstWorship" && x.date === d.date)) return "這天已經報過「第一次參加禮拜」了";
    if (d.act === "firstWorship" && mine.some((x) => x.act === "event" && x.cat === "worship" && x.date === d.date)) return "請先刪掉這天的主日禮拜，再報「第一次參加禮拜」";
    if (PERSON[d.act] && !o.admin && !String(d.person || "").trim()) return `請填${PERSON[d.act]}`;
    return "";
  }

  /* 試算：這筆送出後，我的總分實際增加多少 */
  /* 一次回報好幾項：依序檢查、試算，前面的項目當作已經送出（第二項看得到第一項） */
  function previewMany(st, u, life, items, o = {}) {
    let cur = st, total = 0;
    const rows = items.map((d, i) => {
      const dd = { ...d, life }, opt = { creating: !!o.creating && i === 0 };
      let err = checkLog(cur, u, dd, opt);
      if (err && !checkLog(st, u, dd, opt)) err = d.act === "firstWorship" && /主日禮拜/.test(err) ? "跟上面的主日禮拜重複了，請按 ✕ 拿掉一張" : "跟上面重複了，請改日期或按 ✕ 拿掉一張";
      if (err) return { err };
      const p = preview(cur, u, dd);
      total += p.gain;
      cur = { ...cur, logs: [...cur.logs, { id: "__b" + i, user: u.id, life, act: d.act, cat: d.act === "event" ? d.cat || "" : "", date: d.date, person: d.person, at: 1e15 + i }] };
      return p;
    });
    return { rows, total };
  }
  function preview(st, u, d) {
    const x = { id: "__preview", user: u.id, life: d.life, act: d.act, cat: d.act === "event" ? d.cat || "" : "", date: d.date, at: Infinity };
    const next = { ...st, logs: [...st.logs, x] };
    const before = byId(score(st)), after = score(next), row = after.find((r) => r.id === "__preview");
    const gain = totalOf(next, u) - totalOf(st, u);
    /* 補報較早的日期時，哪些已經在的紀錄會跟著改分 */
    const moved = after.filter((r) => before[r.id] && before[r.id].p !== r.p);
    const mineMoved = moved.filter((r) => r.user === u.id).map((r) => `${dayLabel(r.date)}那筆 +${before[r.id].p} 改成 +${r.p}`);
    /* 只講自己的紀錄；另一位連結人的分數一樣會自動重算，但不在這裡說 */
    const moveNote = mineMoved.length ? "會跟著重算：" + mineMoved.join("、") : "";
    /* 另一位連結人（不論 SS 或 ST）同一天回報了同一件事：只提醒，不擋，由主辦確認 */
    const L = byId(st.lives), same = sameLife(st), me = L[d.life], k = me && same(me), a = actOf(u.role, d.act);
    const dup = me && a && !a.once && st.logs.some((y) => !y.deleted && y.act === d.act && y.date === d.date && (d.act !== "event" || (y.cat || "") === (d.cat || ""))
      && L[y.life] && !L[y.life].deleted && L[y.life].owner !== u.id && same(L[y.life]) === k);
    if (dup) return { gain, p: row ? row.p : 0, note: d.act === "lesson" ? "另一位連結人也報了這天的聽課，主辦會再確認" : `另一位連結人也報了這天的${catOf(d.cat)?.[2] || "活動"}，主辦會再確認` };
    if (row && row.note === "之後的聽課" && gain === row.p && !st.logs.some((y) => !y.deleted && y.life === d.life && y.act === "lesson"))
      return { gain, p: row.p, note: "這位生命有聽過課了" };
    if (!row) return { gain, p: 0, note: "" };
    if (!moveNote) return { gain, p: row.p, note: gain === row.p ? row.note || "" : `這筆記 +${row.p}；${gain ? `總分實際 ${gain > 0 ? "+" : ""}${gain}` : "總分不變"}` };
    return { gain, p: row.p, note: `這筆記 +${row.p}（${row.note || "照算"}）；${moveNote}。${gain ? `總分實際 ${gain > 0 ? "+" : ""}${gain}` : "總分不變"}` };
  }

  /* 全體一起：邀請到的生命（不重複）與來過聖誕活動的生命 */
  function together(st) {
    const L = byId(st.lives), key = sameLife(st), lives = new Set(liveLives(st).map(key)), xmas = new Set(), newyear = new Set();
    for (const x of st.logs) if (!x.deleted && x.cat in BONUS && L[x.life] && !L[x.life].deleted) (x.cat === "xmas" ? xmas : newyear).add(key(L[x.life]));
    return { lives: lives.size, xmas: xmas.size, newyear: newyear.size };
  }

  const recLabel = (role, x) => {
    if (x.act === "event") { const c = catOf(x.cat); return c ? c[1] + " " + c[2] + (x.cat === "other" && x.detail ? `（${esc(x.detail)}）` : "") : "教會活動"; }
    const a = actOf(role, x.act);
    return a ? a.e + " " + a.t : x.act;
  };

  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  const api = { previewMany, NEWYEAR, sameLife, START, END, ENTRY_END, GOAL, CHURCHES, CHURCH_LIST, regionOf, CATS, catOf, BONUS, takenBy, autoFor, bonusTaken, GENDERS, DEPTS, HOWS, CONTACTS, PERSON, AUTO, isNew, fits, autoAct, idKeys, ACTS, actOf, actsFor, norm, lifeKey, personKey, okEmail, setClock, iso, today, addDays, dayLabel, lastDay, closed, byId, liveLives, visible, dupMap, score, adjustsOf, totalOf, checkLife, draftLife, checkLog, preview, together, recLabel, esc };
  g.E = api;
  if (typeof module !== "undefined") module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
