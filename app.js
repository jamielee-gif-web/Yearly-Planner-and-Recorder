"use strict";
/* Daily Planner — 獨立 PWA 版（2027 年起，支援之後嘅年份）
   資料先存 localStorage；設定咗 Supabase 之後會自動同步。 */
let curYear = Math.max(2027, new Date().getFullYear());
const MONTHS_EN = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const MONTHS_ZH = ["一月","二月","三月","四月","五月","六月","七月","八月","九月","十月","十一月","十二月"];
const WEEKDAYS_ZH = ["星期一","星期二","星期三","星期四","星期五","星期六","星期日"];
const WEEKDAYS_EN = ["Mon","Tue","Wed","Thu","Fri","Sat","Sun"];
const THEMES = [
  { id: "lilac", name: "紫粉格紋", sw: "#dcc8e8" },
  { id: "blue", name: "藍格紋", sw: "#b9d2e4" },
  { id: "green", name: "綠格紋", sw: "#bcd2ba" },
  { id: "orange", name: "橙格紋", sw: "#ecc9a3" }
];
const CARD_SECTIONS = [
  { id: "reading", zh: "閱讀", en: "READ", ico: "📖", titleLabel: "書名", ph: "想睇／睇緊嘅書…" },
  { id: "movies", zh: "觀影", en: "MOVIE", ico: "🎬", titleLabel: "片名", ph: "想睇嘅戲…" },
  { id: "food", zh: "美食", en: "FOOD", ico: "🍰", titleLabel: "餐廳／食物", ph: "想試嘅餐廳…" },
  { id: "travel", zh: "旅行", en: "TRAVEL", ico: "🧳", titleLabel: "目的地", ph: "想去嘅地方…" },
  { id: "wishlist", zh: "心願", en: "WISH", ico: "🎁", titleLabel: "心願", ph: "想要嘅嘢…" }
];
const LS_STATE = "planner2027.state.v1";
const LS_SYNC = "planner2027.sync.v1";

/* ---------- 日期工具（純函數，方便測試） ---------- */
function pad(n) { return String(n).padStart(2, "0"); }
function dateKey(y, m, d) { return y + "-" + pad(m) + "-" + pad(d); }
function parseKey(key) { const p = key.split("-").map(Number); return { y: p[0], m: p[1], d: p[2] }; }
function daysInMonth(y, m) { return new Date(y, m, 0).getDate(); }
/* 星期一 = 0 … 星期日 = 6 */
function weekdayMon(y, m, d) { return (new Date(y, m - 1, d).getDay() + 6) % 7; }
function addDays(key, n) {
  const p = parseKey(key);
  const dt = new Date(p.y, p.m - 1, p.d + n);
  return dateKey(dt.getFullYear(), dt.getMonth() + 1, dt.getDate());
}
/* Week 01 由該年 1 月 1 日所屬星期嘅星期一開始（2027 年即 2026-12-28，同原 planner 一致） */
function week1StartKey(year) { return addDays(dateKey(year, 1, 1), -weekdayMon(year, 1, 1)); }
function weeksInYear(year) {
  const diff = Math.round((new Date(dateKey(year, 12, 31) + "T00:00:00") - new Date(week1StartKey(year) + "T00:00:00")) / 86400000);
  return Math.floor(diff / 7) + 1;
}
function weekStartKey(week, year) { return addDays(week1StartKey(year == null ? curYear : year), (week - 1) * 7); }
function weekOfDate(key) {
  const p = parseKey(key);
  const diff = Math.round((new Date(key + "T00:00:00") - new Date(week1StartKey(p.y) + "T00:00:00")) / 86400000);
  const w = Math.floor(diff / 7) + 1;
  return Math.min(weeksInYear(p.y), Math.max(1, w));
}
function fmtDateZh(key) {
  const p = parseKey(key);
  return p.y + " 年 " + p.m + " 月 " + p.d + " 日 · " + WEEKDAYS_ZH[weekdayMon(p.y, p.m, p.d)];
}
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, c =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

/* ---------- 香港公眾假期（一般假期） ----------
   2027 年為政府已憲報公布日期；2028–2030 年按《公眾假期條例》規則、
   農曆及復活節日期推算，屬暫定，待政府憲報公布為準。 */
const HK_HOLIDAYS = {
  "2027-01-01":"一月一日","2027-02-06":"農曆年初一","2027-02-08":"農曆年初三",
  "2027-02-09":"農曆年初四","2027-03-26":"耶穌受難節","2027-03-27":"耶穌受難節翌日",
  "2027-03-29":"復活節星期一","2027-04-05":"清明節","2027-05-01":"勞動節",
  "2027-05-13":"佛誕","2027-06-09":"端午節","2027-07-01":"香港特別行政區成立紀念日",
  "2027-09-16":"中秋節翌日","2027-10-01":"國慶日","2027-10-08":"重陽節",
  "2027-12-25":"聖誕節","2027-12-27":"聖誕節後第一個周日",
  "2028-01-01":"一月一日","2028-01-26":"農曆年初一","2028-01-27":"農曆年初二",
  "2028-01-28":"農曆年初三","2028-04-04":"清明節","2028-04-14":"耶穌受難節",
  "2028-04-15":"耶穌受難節翌日","2028-04-17":"復活節星期一","2028-05-01":"勞動節",
  "2028-05-02":"佛誕","2028-05-29":"端午節翌日","2028-07-01":"香港特別行政區成立紀念日",
  "2028-10-02":"國慶日翌日","2028-10-04":"中秋節翌日","2028-10-26":"重陽節",
  "2028-12-25":"聖誕節","2028-12-26":"聖誕節後第一個周日",
  "2029-01-01":"一月一日","2029-02-13":"農曆年初一","2029-02-14":"農曆年初二",
  "2029-02-15":"農曆年初三","2029-03-30":"耶穌受難節","2029-03-31":"耶穌受難節翌日",
  "2029-04-02":"復活節星期一","2029-04-04":"清明節","2029-05-01":"勞動節",
  "2029-05-21":"佛誕翌日","2029-06-16":"端午節","2029-07-02":"香港特別行政區成立紀念日翌日",
  "2029-09-24":"中秋節後第二日","2029-10-01":"國慶日","2029-10-16":"重陽節",
  "2029-12-25":"聖誕節","2029-12-26":"聖誕節後第一個周日",
  "2030-01-01":"一月一日","2030-02-04":"農曆年初二","2030-02-05":"農曆年初三",
  "2030-02-06":"農曆年初四","2030-04-05":"清明節","2030-04-19":"耶穌受難節",
  "2030-04-20":"耶穌受難節翌日","2030-04-22":"復活節星期一","2030-05-01":"勞動節",
  "2030-05-09":"佛誕","2030-06-05":"端午節","2030-07-01":"香港特別行政區成立紀念日",
  "2030-09-13":"中秋節翌日","2030-10-01":"國慶日","2030-10-05":"重陽節",
  "2030-12-25":"聖誕節","2030-12-26":"聖誕節後第一個周日"
};
function holidayName(key) { return HK_HOLIDAYS[key] || ""; }
function holidayBadge(key) {
  const n = holidayName(key);
  return n ? `<span class="holiday-badge">🔴 ${esc(n)}</span>` : "";
}

/* ---------- 跨日行程（例如旅行）：純函數，方便測試 ----------
   行程存喺 state.events 一次 {id,title,start,end,note,color}，
   start/end 係 YYYY-MM-DD；顯示時逐日查 eventsOnDate，所以跨月／跨年都自動出現。
   跟住成個 state 一齊入 JSON 備份同 Supabase 同步。 */
/*__EVENTS_PURE_START__*/
const EVENT_COLORS = [
  { id: "pink",   name: "粉紅",   bg: "#f9d7e0", deep: "#d98aa5", ink: "#7c3f55" },
  { id: "blue",   name: "天藍",   bg: "#cfe4f2", deep: "#7fa8c9", ink: "#35566e" },
  { id: "mint",   name: "薄荷",   bg: "#cde9d8", deep: "#7fb894", ink: "#2f5d43" },
  { id: "yellow", name: "檸檬黃", bg: "#f7e7b4", deep: "#d9b95c", ink: "#6e5716" },
  { id: "lilac",  name: "紫色",   bg: "#e2d4f0", deep: "#a98ac7", ink: "#4f3a68" },
  { id: "peach",  name: "蜜桃橙", bg: "#f8dcc0", deep: "#dfa06b", ink: "#71451f" }
];
function isValidDateKey(key) {
  if (typeof key !== "string") return false;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (!m) return false;
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}
/* b 減 a 相差幾多日（用 UTC 計，唔受時區／夏令時間影響） */
function diffDays(a, b) {
  const pa = a.split("-").map(Number), pb = b.split("-").map(Number);
  return Math.round((Date.UTC(pb[0], pb[1] - 1, pb[2]) - Date.UTC(pa[0], pa[1] - 1, pa[2])) / 86400000);
}
/* 回傳錯誤訊息；冇問題就回傳 "" */
function validateEventInput(input) {
  const o = input || {};
  if (!String(o.title || "").trim()) return "請填行程標題（例如：日本旅行）。";
  if (!isValidDateKey(o.start) || !isValidDateKey(o.end)) return "請揀開始日期同結束日期。";
  if (o.end < o.start) return "結束日期唔可以早過開始日期，請檢查兩個日期。";
  return "";
}
function normalizeEvent(e) {
  if (!e || typeof e !== "object" || !e.id) return null;
  if (validateEventInput(e)) return null;
  return {
    id: String(e.id),
    title: String(e.title).trim().slice(0, 60),
    start: e.start, end: e.end,
    note: String(e.note || "").slice(0, 500),
    color: EVENT_COLORS.some(c => c.id === e.color) ? e.color : EVENT_COLORS[0].id
  };
}
/* 舊資料冇 events（undefined）或者格式唔啱，都安全變返 []／篩走壞記錄 */
function normalizeEvents(list) {
  if (!Array.isArray(list)) return [];
  const seen = {};
  return sortEvents(list.map(normalizeEvent)
    .filter(ev => ev && !seen[ev.id] && (seen[ev.id] = 1)));
}
function sortEvents(list) {
  return (list || []).slice().sort((a, b) =>
    a.start < b.start ? -1 : a.start > b.start ? 1 :
    a.end < b.end ? -1 : a.end > b.end ? 1 :
    a.title < b.title ? -1 : a.title > b.title ? 1 : 0);
}
/* 某日有邊啲行程（開始同結束嗰日都包埋） */
function eventsOnDate(list, key) {
  if (!isValidDateKey(key)) return [];
  return sortEvents((list || []).filter(ev => ev && ev.start <= key && key <= ev.end));
}
function eventLengthDays(ev) { return diffDays(ev.start, ev.end) + 1; }
/* 嗰日係行程第幾日／共幾日；唔喺範圍內回傳 null */
function eventDayInfo(ev, key) {
  if (!ev || !isValidDateKey(key) || key < ev.start || key > ev.end) return null;
  return { index: diffDays(ev.start, key) + 1, total: eventLengthDays(ev) };
}
function addEvent(st, opts) {
  if (!Array.isArray(st.events)) st.events = [];
  const ev = normalizeEvent(opts);
  if (!ev || st.events.some(x => x.id === ev.id)) return null;
  st.events = sortEvents(st.events.concat([ev]));
  return ev;
}
function updateEvent(st, id, opts) {
  const list = Array.isArray(st.events) ? st.events : [];
  const i = list.findIndex(x => x.id === id);
  if (i < 0) return null;
  const ev = normalizeEvent(Object.assign({}, opts, { id }));
  if (!ev) return null;
  list[i] = ev;
  st.events = sortEvents(list);
  return ev;
}
function deleteEvent(st, id) {
  const list = Array.isArray(st.events) ? st.events : [];
  const ev = list.find(x => x.id === id) || null;
  if (ev) st.events = list.filter(x => x.id !== id);
  return ev;
}
/* 月曆用：將行程切成「每星期一段」嘅 segment，畀月曆畫一條跨欄長條，
   標題每段只出一次（唔係每一日重複）。回傳逐星期嘅陣列：
   { days: [7 格日期 key，唔屬於今個月嘅格係 null],
     segments: [{ev, startCol, span, lane, isStart, isEnd}], laneCount }
   startCol 0 = 星期一；isStart/isEnd 指真・行程開始／結束（先圓角），
   喺星期邊界或者月份邊界截斷嘅段，嗰邊係延續（方角）。
   同一星期重疊嘅行程貪心分 lane：早開始（同日開始就長嘅先）排上面，
   所以長行程跨星期都keep住同一條 lane，唔會同其他標題重疊。 */
function monthEventWeeks(list, year, month) {
  const dim = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const mm = String(month).padStart(2, "0");
  const keyOf = d => year + "-" + mm + "-" + String(d).padStart(2, "0");
  const monthStart = keyOf(1), monthEnd = keyOf(dim);
  const firstWd = (new Date(Date.UTC(year, month - 1, 1)).getUTCDay() + 6) % 7;
  const weekCount = Math.ceil((firstWd + dim) / 7);
  const events = (list || []).filter(ev => ev && ev.end >= monthStart && ev.start <= monthEnd)
    .slice().sort((a, b) =>
      a.start < b.start ? -1 : a.start > b.start ? 1 :
      a.end > b.end ? -1 : a.end < b.end ? 1 :
      a.title < b.title ? -1 : a.title > b.title ? 1 : 0);
  const weeks = [];
  for (let w = 0; w < weekCount; w++) {
    const days = [];
    for (let c = 0; c < 7; c++) {
      const d = w * 7 + c - firstWd + 1;
      days.push(d >= 1 && d <= dim ? keyOf(d) : null);
    }
    const visible = days.filter(Boolean);
    const weekStart = visible[0], weekEnd = visible[visible.length - 1];
    const segments = [], laneEndCol = [];
    for (const ev of events) {
      const segStart = ev.start > weekStart ? ev.start : weekStart;
      const segEnd = ev.end < weekEnd ? ev.end : weekEnd;
      if (segStart > segEnd) continue;
      const startCol = firstWd + Number(segStart.slice(8, 10)) - 1 - w * 7;
      const span = diffDays(segStart, segEnd) + 1;
      let lane = laneEndCol.findIndex(endCol => endCol < startCol);
      if (lane < 0) { lane = laneEndCol.length; laneEndCol.push(-1); }
      laneEndCol[lane] = startCol + span - 1;
      segments.push({
        ev, startCol, span, lane,
        isStart: segStart === ev.start, isEnd: segEnd === ev.end
      });
    }
    weeks.push({ days, segments, laneCount: laneEndCol.length });
  }
  return weeks;
}
/* 分即將到來／進行中（結束日 >= 今日，順序）同已完結（最近完結排先） */
function splitEvents(list, today) {
  const sorted = sortEvents(list || []);
  return {
    upcoming: sorted.filter(ev => ev.end >= today),
    past: sorted.filter(ev => ev.end < today).reverse()
  };
}
/*__EVENTS_PURE_END__*/

/* ---------- 自訂分頁（純函數，方便測試） ---------- */
/*__CUSTOM_PAGES_PURE_START__*/
const CUSTOM_PAGE_TEMPLATES = [
  { id: "craft", zh: "作品記錄", ico: "🧶", desc: "相片、日期、材料／備註、評分同筆記，啱記錄手工／作品" },
  { id: "cards", zh: "清單卡片", ico: "🗂️", desc: "好似閱讀／美食咁，一張張卡記低標題、日期、評分同筆記（可加相）" },
  { id: "notes", zh: "筆記頁", ico: "📝", desc: "一頁自由筆記，可揀橫線／方格／點陣紙" }
];
const CUSTOM_PAGE_ICONS = ["🧶","🪡","🎨","✂️","🧵","🖼️","📸","🌸","🍰","📖","🎬","🧳","🎁","🌱","💰","⭐","❤️","🐰"];
/* 可以隱藏嘅內置分區（隱藏只係唔喺導覽同首頁顯示，資料唔會唔見，隨時顯示返） */
const HIDEABLE_SECTIONS = [
  { id: "habits", zh: "習慣", ico: "🌱", go: "habits" },
  { id: "finance", zh: "財務", ico: "💰", go: "finance" },
  { id: "reading", zh: "閱讀", ico: "📖", go: "cards" },
  { id: "movies", zh: "觀影", ico: "🎬", go: "cards" },
  { id: "food", zh: "美食", ico: "🍰", go: "cards" },
  { id: "travel", zh: "旅行", ico: "🧳", go: "cards" },
  { id: "wishlist", zh: "心願", ico: "🎁", go: "cards" },
  { id: "notes", zh: "筆記", ico: "📝", go: "notes" }
];
function normalizeCustomEntry(e) {
  e = e && typeof e === "object" ? e : {};
  return {
    id: String(e.id || ""), title: String(e.title || ""), date: String(e.date || ""),
    materials: String(e.materials || ""), notes: String(e.notes || ""),
    rating: Math.min(5, Math.max(0, Number(e.rating) || 0)),
    photoId: String(e.photoId || "")
  };
}
function normalizeCustomPages(list) {
  if (!Array.isArray(list)) return [];
  const seen = {};
  return list.filter(pg => pg && typeof pg === "object" && pg.id && !seen[pg.id] && (seen[pg.id] = 1))
    .map(pg => ({
      id: String(pg.id),
      name: String(pg.name || "未命名分頁").slice(0, 30) || "未命名分頁",
      icon: String(pg.icon || "⭐").slice(0, 8),
      template: CUSTOM_PAGE_TEMPLATES.some(t => t.id === pg.template) ? pg.template : "cards",
      entries: Array.isArray(pg.entries) ? pg.entries.map(normalizeCustomEntry).filter(e => e.id) : [],
      note: {
        body: String((pg.note && pg.note.body) || ""),
        paper: ["blank","lined","grid","dot"].indexOf(pg.note && pg.note.paper) >= 0 ? pg.note.paper : "lined"
      }
    }));
}
function normalizeHiddenSections(list) {
  if (!Array.isArray(list)) return [];
  return HIDEABLE_SECTIONS.map(x => x.id).filter(id => list.indexOf(id) >= 0);
}
function customPageById(st, id) {
  return (st.customPages || []).find(pg => pg.id === id) || null;
}
function addCustomPage(st, opts) {
  if (!Array.isArray(st.customPages)) st.customPages = [];
  const page = normalizeCustomPages([{
    id: opts.id, name: opts.name, icon: opts.icon, template: opts.template,
    entries: [], note: { body: "", paper: "lined" }
  }])[0];
  st.customPages.push(page);
  return page;
}
function renameCustomPage(st, id, name, icon) {
  const page = customPageById(st, id);
  if (!page) return null;
  if (String(name || "").trim()) page.name = String(name).trim().slice(0, 30);
  if (icon) page.icon = String(icon).slice(0, 8);
  return page;
}
function moveCustomPage(st, id, dir) {
  const list = st.customPages || [];
  const i = list.findIndex(pg => pg.id === id);
  const j = i + (dir < 0 ? -1 : 1);
  if (i < 0 || j < 0 || j >= list.length) return false;
  const tmp = list[i]; list[i] = list[j]; list[j] = tmp;
  return true;
}
/* 刪除自訂分頁：連入面嘅記錄同黐喺嗰頁嘅貼紙位置一齊刪（相片由呼叫方清 IndexedDB） */
function deleteCustomPage(st, id) {
  const page = customPageById(st, id);
  if (!page) return null;
  st.customPages = st.customPages.filter(pg => pg.id !== id);
  if (st.stickers) delete st.stickers["custom-" + id];
  return page;
}
function isSectionHidden(st, id) {
  return Array.isArray(st.hiddenSections) && st.hiddenSections.indexOf(id) >= 0;
}
function setSectionHidden(st, id, hide) {
  if (!HIDEABLE_SECTIONS.some(x => x.id === id)) return false;
  if (!Array.isArray(st.hiddenSections)) st.hiddenSections = [];
  st.hiddenSections = st.hiddenSections.filter(x => x !== id);
  if (hide) st.hiddenSections.push(id);
  return true;
}
function addCustomEntry(st, pageId, entry) {
  const page = customPageById(st, pageId);
  if (!page) return null;
  const e = normalizeCustomEntry(entry);
  page.entries.unshift(e);
  return e;
}
function deleteCustomEntry(st, pageId, entryId) {
  const page = customPageById(st, pageId);
  if (!page) return null;
  const e = page.entries.find(x => x.id === entryId) || null;
  page.entries = page.entries.filter(x => x.id !== entryId);
  return e;
}
/* 內置卡片區（閱讀／觀影／美食／旅行／心願）：每張卡可加相，
   photoId 指向 IndexedDB 入面嘅相片（同自訂分頁作品相片同一套） */
const CARD_SECTION_IDS = ["reading", "movies", "food", "travel", "wishlist"];
function normalizeCard(c) {
  c = c && typeof c === "object" ? c : {};
  return {
    id: String(c.id || ""), title: String(c.title || ""), notes: String(c.notes || ""),
    rating: Math.min(5, Math.max(0, Number(c.rating) || 0)),
    photoId: String(c.photoId || "")
  };
}
function normalizeCards(cards) {
  const src = cards && typeof cards === "object" ? cards : {};
  const out = {};
  CARD_SECTION_IDS.forEach(id => {
    out[id] = Array.isArray(src[id]) ? src[id].map(normalizeCard) : [];
  });
  return out;
}
/*__CUSTOM_PAGES_PURE_END__*/

/* ---------- 狀態 ---------- */
function emptyState() {
  return {
    version: 2, updatedAt: new Date(0).toISOString(), theme: "lilac",
    yearlyPlan: {}, annualGoals: {}, months: {}, weeks: {}, days: {},
    habits: { list: [], ticks: {} },
    finance: { entries: [] },
    cards: { reading: [], movies: [], food: [], travel: [], wishlist: [] },
    notes: [], stickers: {},
    /* 自訂貼紙：metadata 存喺 state（跟備份/同步走），圖片本身存 IndexedDB */
    customStickers: [], customSeries: [],
    /* 自訂分頁（例如手工作品）同隱藏咗嘅內置分區；作品相片存 IndexedDB */
    customPages: [], hiddenSections: [],
    /* 跨日行程（例如旅行） */
    events: []
  };
}
let state = loadState();
/* v1 → v2 migration：舊資料全部屬於 2027 年，唔會唔見。
   yearlyPlan {1:"…"} → {2027:{1:"…"}}；annualGoals [...] → {2027:[...]}；
   weeks {1:{…}} → {"2027-01":{…}}；days/months/habits/finance 本身已係全日期 key，唔使郁。 */
function migrateState(parsed) {
  const st = Object.assign(emptyState(), parsed || {});
  if (st.yearlyPlan && Object.values(st.yearlyPlan).some(v => typeof v === "string")) {
    st.yearlyPlan = { "2027": st.yearlyPlan };
  }
  if (Array.isArray(st.annualGoals)) st.annualGoals = { "2027": st.annualGoals };
  if (st.weeks && Object.keys(st.weeks).some(k => k.indexOf("-") === -1)) {
    const weeks = {};
    Object.keys(st.weeks).forEach(k => {
      weeks[k.indexOf("-") === -1 ? "2027-" + pad(Number(k)) : k] = st.weeks[k];
    });
    st.weeks = weeks;
  }
  if (!st.stickers || typeof st.stickers !== "object") st.stickers = {};
  if (!Array.isArray(st.customStickers)) st.customStickers = [];
  if (!Array.isArray(st.customSeries)) st.customSeries = [];
  st.cards = normalizeCards(st.cards);
  st.customPages = normalizeCustomPages(st.customPages);
  st.hiddenSections = normalizeHiddenSections(st.hiddenSections);
  st.events = normalizeEvents(st.events);
  st.version = 2;
  return st;
}
function loadState() {
  try {
    const raw = localStorage.getItem(LS_STATE);
    if (!raw) return emptyState();
    return migrateState(JSON.parse(raw));
  } catch (e) { return emptyState(); }
}
let saveTimer = null;
function save() {
  state.updatedAt = new Date().toISOString();
  try { localStorage.setItem(LS_STATE, JSON.stringify(state)); } catch (e) { /* 空間不足時靜默 */ }
  schedulePush();
}
function dayData(key) {
  if (!state.days[key]) {
    state.days[key] = {
      top3: [{ text: "", done: false }, { text: "", done: false }, { text: "", done: false }],
      todos: [], weather: "", water: 0, mood: "", sleep: "",
      schedule: {}, journal: "", meals: { breakfast: "", lunch: "", dinner: "" }, joys: ""
    };
  }
  return state.days[key];
}
function yearlyPlanData() {
  if (!state.yearlyPlan[curYear]) state.yearlyPlan[curYear] = {};
  return state.yearlyPlan[curYear];
}
function annualGoalsList() {
  if (!state.annualGoals[curYear]) state.annualGoals[curYear] = [];
  return state.annualGoals[curYear];
}
function monthData(m) {
  const k = curYear + "-" + pad(m);
  if (!state.months[k]) state.months[k] = { goals: [], notes: "" };
  return state.months[k];
}
function weekData(w) {
  const k = curYear + "-" + pad(w);
  if (!state.weeks[k]) state.weeks[k] = { focus: "", days: {} };
  return state.weeks[k];
}
function shiftMonth(delta) {
  let y = curYear, m = curMonth + delta;
  while (m < 1) { m += 12; y -= 1; }
  while (m > 12) { m -= 12; y += 1; }
  if (y < 2027) { y = 2027; m = 1; }
  curYear = y; curMonth = m;
  const d = Math.min(parseKey(curDay).d, daysInMonth(curYear, curMonth));
  curDay = dateKey(curYear, curMonth, d);
  curWeek = Math.min(curWeek, weeksInYear(curYear));
}
function setYear(y) {
  curYear = Math.max(2027, y);
  const d = Math.min(parseKey(curDay).d, daysInMonth(curYear, curMonth));
  curDay = dateKey(curYear, curMonth, d);
  curWeek = Math.min(curWeek, weeksInYear(curYear));
  render();
}

/* ---------- 導覽 ---------- */
/* 導覽：核心分頁 + 未隱藏嘅內置分區（閱讀／美食…）+ 自訂分頁 + 新增分頁 */
function navItems() {
  const items = [
    { kind: "view", id: "home", zh: "首頁" }, { kind: "view", id: "year", zh: "年曆" },
    { kind: "view", id: "annual", zh: "目標" }, { kind: "view", id: "month", zh: "月" },
    { kind: "view", id: "week", zh: "週" }, { kind: "view", id: "day", zh: "日" },
    { kind: "view", id: "events", zh: "✈️ 行程" }
  ];
  HIDEABLE_SECTIONS.forEach(sec => {
    if (!isSectionHidden(state, sec.id)) {
      items.push({ kind: sec.go === "cards" ? "cards" : "view", id: sec.go === "cards" ? sec.id : sec.go, zh: sec.zh });
    }
  });
  (state.customPages || []).forEach(pg =>
    items.push({ kind: "custom", id: pg.id, zh: pg.icon + " " + pg.name }));
  items.push({ kind: "addPage", id: "addPage", zh: "＋ 新增分頁" });
  items.push({ kind: "view", id: "settings", zh: "設定" });
  return items;
}
function navItemActive(n) {
  if (n.kind === "custom") return view.name === "custom" && view.pageId === n.id;
  if (n.kind === "cards") return view.name === "cards" && view.section === n.id;
  if (n.kind === "addPage") return view.name === "addPage" || view.name === "managePages";
  return view.name === n.id;
}
let view = { name: "home" };
let curMonth = 1, curWeek = 1, curDay = dateKey(curYear, 1, 1);
(function initCursor() {
  const now = new Date();
  if (now.getFullYear() >= 2027) {
    curYear = now.getFullYear();
    curMonth = now.getMonth() + 1;
    curDay = dateKey(curYear, curMonth, now.getDate());
    curWeek = weekOfDate(curDay);
  }
})();
function go(name, opts) {
  view = Object.assign({ name }, opts || {});
  render();
  window.scrollTo(0, 0);
}
function renderNav() {
  const nav = document.getElementById("mainNav");
  const items = navItems();
  nav.innerHTML = items.map((n, i) =>
    `<button type="button" data-nav-i="${i}" class="${navItemActive(n) ? "active" : ""}">${esc(n.zh)}</button>`).join("");
  nav.querySelectorAll("[data-nav-i]").forEach(b =>
    b.addEventListener("click", () => {
      const n = items[Number(b.dataset.navI)];
      if (n.kind === "custom") go("custom", { pageId: n.id });
      else if (n.kind === "cards") go("cards", { section: n.id });
      else if (n.kind === "addPage") go("addPage");
      else go(n.id);
    }));
  const active = nav.querySelector("button.active");
  if (active) active.scrollIntoView({ block: "nearest", inline: "nearest" });
}
function toast(msg) {
  const t = document.createElement("div");
  t.className = "toast"; t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 2600);
}
const app = () => document.getElementById("app");
function bindInputs(root) {
  root.querySelectorAll("[data-bind]").forEach(el => {
    const path = el.dataset.bind.split(".");
    el.addEventListener("input", () => {
      let obj = state;
      for (let i = 0; i < path.length - 1; i++) {
        if (obj[path[i]] == null) obj[path[i]] = {};
        obj = obj[path[i]];
      }
      obj[path[path.length - 1]] = el.value;
      save();
    });
  });
}
function checklistHtml(items, placeholder) {
  return items.map((it, i) => `
    <div class="check-item">
      <input type="checkbox" data-check="${i}" ${it.done ? "checked" : ""} aria-label="完成">
      <input type="text" data-check-text="${i}" value="${esc(it.text)}" placeholder="${esc(placeholder)}"
        class="${it.done ? "done-text" : ""}">
      <button type="button" class="icon-btn" data-check-del="${i}" aria-label="刪除">✕</button>
    </div>`).join("");
}
function bindChecklist(root, items, rerender) {
  root.querySelectorAll("[data-check]").forEach(cb => cb.addEventListener("change", () => {
    items[Number(cb.dataset.check)].done = cb.checked; save(); rerender();
  }));
  root.querySelectorAll("[data-check-text]").forEach(inp => inp.addEventListener("input", () => {
    items[Number(inp.dataset.checkText)].text = inp.value; save();
  }));
  root.querySelectorAll("[data-check-del]").forEach(b => b.addEventListener("click", () => {
    items.splice(Number(b.dataset.checkDel), 1); save(); rerender();
  }));
}


/* ---------- 跨日行程 UI ---------- */
function eventColor(id) { return EVENT_COLORS.find(c => c.id === id) || EVENT_COLORS[0]; }
function eventStyle(ev) {
  const c = eventColor(ev.color);
  return `background-color:${c.bg};border-color:${c.deep};color:${c.ink}`;
}
function todayKeyStr() {
  const n = new Date();
  return dateKey(n.getFullYear(), n.getMonth() + 1, n.getDate());
}
function fmtRangeZh(ev) {
  const a = parseKey(ev.start), b = parseKey(ev.end);
  const fa = a.y + " 年 " + a.m + " 月 " + a.d + " 日";
  if (ev.start === ev.end) return fa;
  return fa + " – " + (a.y === b.y ? b.m + " 月 " + b.d + " 日"
    : b.y + " 年 " + b.m + " 月 " + b.d + " 日");
}
/* 月曆格：逐星期一個 grid。日子格（button）做底層跨晒成行高，
   日期＋假期名喺第一行、行程長條逐 lane 跨欄、摘要喺最尾行，
   所以長條永遠喺日期同假期名下面，唔會遮住佢哋，標題每星期段只出一次。
   真・開始／結束先圓角＋留邊，星期／月份邊界截斷嗰邊方角貼邊＝延續。
   㩒日子格去每日頁；㩒長條開編輯（bindEventLabels）。 */
/*__MONTH_GRID_START__*/
function monthGridHtml(year, month) {
  const n = new Date();
  const todayKey = dateKey(n.getFullYear(), n.getMonth() + 1, n.getDate());
  return monthEventWeeks(state.events, year, month).map(week => {
    const laneRows = week.laneCount
      ? ` repeat(${week.laneCount}, var(--cal-lane-h))` : "";
    let cells = "", heads = "", snippets = "";
    week.days.forEach((key, col) => {
      const colCss = `grid-column:${col + 1}`;
      if (!key) {
        cells += `<div class="cal-cell empty" style="${colCss};grid-row:1/-1"></div>`;
        return;
      }
      const p = parseKey(key), wd = weekdayMon(p.y, p.m, p.d), hol = holidayName(key);
      const dd = state.days[key];
      const snippet = dd && Array.isArray(dd.top3)
        ? (dd.top3.find(t => t && t.text) || {}).text || "" : "";
      cells += `<button type="button" class="cal-cell ${wd >= 5 ? "weekend" : ""} ${hol ? "holiday" : ""} ${key === todayKey ? "today" : ""}"
        style="${colCss};grid-row:1/-1" data-day="${key}"
        aria-label="${p.m}月${p.d}日${hol ? " " + esc(hol) : ""}，打開每日頁"${hol ? ` title="${esc(hol)}"` : ""}></button>`;
      heads += `<div class="cal-day-head" style="${colCss};grid-row:1" aria-hidden="true">
        <span class="d ${hol || wd === 6 ? "holiday-day" : ""}">${p.d}</span>${hol ? `<span class="holiday-name">${esc(hol)}</span>` : ""}</div>`;
      if (snippet) snippets += `<div class="cal-snippet" style="${colCss};grid-row:${week.laneCount + 2}">${esc(snippet)}</div>`;
    });
    const bars = week.segments.map(seg => {
      const cls = ["event-bar"];
      if (seg.isStart) cls.push("ev-start");
      if (seg.isEnd) cls.push("ev-end");
      return `<button type="button" class="${cls.join(" ")}" data-event-id="${esc(seg.ev.id)}"
        style="grid-column:${seg.startCol + 1}/span ${seg.span};grid-row:${seg.lane + 2};${eventStyle(seg.ev)}"
        title="㩒嚟編輯行程">${seg.isStart ? "✈️ " : ""}${esc(seg.ev.title)}</button>`;
    }).join("");
    return `<div class="cal-week" style="grid-template-rows:auto${laneRows} auto">${cells}${heads}${bars}${snippets}</div>`;
  }).join("");
}
/*__MONTH_GRID_END__*/
/* 週計劃日卡上面嘅標籤 */
function eventChipsHtml(key) {
  return eventsOnDate(state.events, key).map(ev => {
    const info = eventDayInfo(ev, key);
    return `<button type="button" class="event-chip" data-event-id="${esc(ev.id)}" style="${eventStyle(ev)}"
      title="㩒嚟編輯">✈️ ${esc(ev.title)}（第 ${info.index}／${info.total} 日）</button>`;
  }).join("");
}
/* 每日頁頂部嘅行程橫額 */
function eventBannersHtml(key) {
  return eventsOnDate(state.events, key).map(ev => {
    const info = eventDayInfo(ev, key);
    return `<button type="button" class="event-banner" data-event-id="${esc(ev.id)}" style="${eventStyle(ev)}"
      title="㩒嚟編輯行程">
      <span class="event-banner-title">✈️ ${esc(ev.title)}（第 ${info.index}／${info.total} 日）</span>
      <span class="event-banner-sub">${fmtRangeZh(ev)} · 共 ${info.total} 日${ev.note ? " · " + esc(ev.note) : ""}</span>
    </button>`;
  }).join("");
}
/* 㩒任何行程標籤（月曆／週／日）都開編輯表單 */
function bindEventLabels(root) {
  root.querySelectorAll("[data-event-id]").forEach(el =>
    el.addEventListener("click", e => {
      e.stopPropagation();
      openEventForm(el.dataset.eventId);
    }));
}
function openEventDay(ev) {
  const today = todayKeyStr();
  let key = (ev.start <= today && today <= ev.end) ? today : ev.start;
  if (key < "2027-01-01") key = "2027-01-01";
  const p = parseKey(key);
  curYear = p.y; curMonth = p.m; curDay = key; curWeek = weekOfDate(key);
  go("day");
}
function deleteEventById(id) {
  const ev = (state.events || []).find(x => x.id === id);
  if (!ev) return false;
  if (!confirm("刪除行程「" + ev.title + "」（" + fmtRangeZh(ev) + "）？唔可以還原。")) return false;
  deleteEvent(state, id);
  save(); render(); toast("行程已刪除");
  return true;
}
/* 新增／編輯行程表單（彈窗）。eventId 有值 = 編輯；presetStart = 新增時預填開始日。 */
function openEventForm(eventId, presetStart) {
  const old = document.getElementById("eventModal");
  if (old) old.remove();
  const ev = eventId ? (state.events || []).find(x => x.id === eventId) : null;
  if (eventId && !ev) return;
  let color = ev ? ev.color : EVENT_COLORS[0].id;
  const start0 = ev ? ev.start : (isValidDateKey(presetStart) ? presetStart : curDay);
  const end0 = ev ? ev.end : start0;
  const box = document.createElement("div");
  box.id = "eventModal";
  box.className = "auth-modal-backdrop";
  box.innerHTML = `
    <div class="auth-modal event-modal" role="dialog" aria-modal="true" aria-label="${ev ? "編輯行程" : "新增行程"}">
      <h3>${ev ? "✏️ 編輯行程" : "✈️ 新增行程"}</h3>
      <p class="muted">跨日行程（例如旅行）會喺月曆、週計劃同每日頁嘅每一日都顯示。</p>
      <label class="field"><span>標題</span>
        <input type="text" id="evTitle" maxlength="60" placeholder="例如：日本旅行" value="${esc(ev ? ev.title : "")}"></label>
      <div class="event-date-row">
        <label class="field"><span>開始日期</span>
          <input type="date" id="evStart" value="${start0}"></label>
        <label class="field"><span>結束日期</span>
          <input type="date" id="evEnd" value="${end0}"></label>
      </div>
      <p class="muted event-hint" id="evHint"></p>
      <label class="field"><span>備註（可留空）</span>
        <textarea id="evNote" rows="2" maxlength="500" placeholder="航班、酒店、想去嘅地方…">${esc(ev ? ev.note : "")}</textarea></label>
      <span class="field-label">顏色</span>
      <div class="event-colors" role="group" aria-label="行程顏色">
        ${EVENT_COLORS.map(c => `<button type="button" data-ev-color="${c.id}" aria-pressed="${c.id === color}"
          class="${c.id === color ? "active" : ""}"
          style="background:${c.bg};border-color:${c.deep};color:${c.ink}">${c.name}</button>`).join("")}
      </div>
      <p class="event-error" id="evError" role="alert" hidden></p>
      <div class="row">
        <button type="button" class="btn" id="evSave">儲存行程</button>
        <button type="button" class="btn ghost" id="evCancel">取消</button>
        ${ev ? '<button type="button" class="btn danger" id="evDelete">刪除</button>' : ""}
      </div>
    </div>`;
  document.body.appendChild(box);
  const $ = id => box.querySelector("#" + id);
  const close = () => { document.removeEventListener("keydown", onKey); box.remove(); };
  const onKey = e => { if (e.key === "Escape") close(); };
  document.addEventListener("keydown", onKey);
  box.addEventListener("click", e => { if (e.target === box) close(); });
  const updateHint = () => {
    const a = $("evStart").value, b = $("evEnd").value, hint = $("evHint");
    if (isValidDateKey(a) && isValidDateKey(b) && b >= a) {
      hint.textContent = "共 " + (diffDays(a, b) + 1) + " 日";
      hint.classList.remove("warn");
    } else if (isValidDateKey(a) && isValidDateKey(b)) {
      hint.textContent = "⚠️ 結束日期早過開始日期";
      hint.classList.add("warn");
    } else {
      hint.textContent = "";
      hint.classList.remove("warn");
    }
  };
  $("evStart").addEventListener("input", updateHint);
  $("evEnd").addEventListener("input", updateHint);
  updateHint();
  box.querySelectorAll("[data-ev-color]").forEach(b => b.addEventListener("click", () => {
    color = b.dataset.evColor;
    box.querySelectorAll("[data-ev-color]").forEach(x => {
      x.classList.toggle("active", x === b);
      x.setAttribute("aria-pressed", x === b ? "true" : "false");
    });
  }));
  $("evCancel").addEventListener("click", close);
  if (ev) $("evDelete").addEventListener("click", () => { if (deleteEventById(ev.id)) close(); });
  $("evSave").addEventListener("click", () => {
    const input = {
      title: $("evTitle").value, start: $("evStart").value,
      end: $("evEnd").value, note: $("evNote").value, color
    };
    const err = validateEventInput(input);
    if (err) {
      const errEl = $("evError");
      errEl.textContent = err;
      errEl.hidden = false;
      (!input.title.trim() ? $("evTitle")
        : !isValidDateKey(input.start) ? $("evStart") : $("evEnd")).focus();
      return;
    }
    const saved = ev ? updateEvent(state, ev.id, input)
      : addEvent(state, Object.assign({ id: uid() }, input));
    if (!saved) {
      const errEl = $("evError");
      errEl.textContent = "儲存唔到，請檢查標題同日期再試。";
      errEl.hidden = false;
      return;
    }
    save(); close(); render();
    toast(ev ? "行程已更新" : "行程已新增 ✈️");
  });
  $("evTitle").focus();
}
/* 行程列表／管理頁 */
function viewEvents() {
  const today = todayKeyStr();
  const parts = splitEvents(state.events, today);
  const row = ev => {
    const c = eventColor(ev.color), total = eventLengthDays(ev);
    const status = ev.end < today ? "已完結" : ev.start <= today ? "進行中" : "即將到來";
    return `<div class="event-list-row">
      <span class="event-swatch-bar" style="background:${c.bg};border-color:${c.deep}"></span>
      <div class="event-list-main">
        <button type="button" class="event-list-title" data-event-open="${esc(ev.id)}"
          title="打開嗰日">✈️ ${esc(ev.title)}</button>
        <span class="event-status" style="${eventStyle(ev)}">${status}</span>
        <div class="muted">${fmtRangeZh(ev)} · 共 ${total} 日</div>
        ${ev.note ? `<div class="event-list-note">${esc(ev.note)}</div>` : ""}
      </div>
      <div class="row">
        <button type="button" class="btn ghost small" data-event-edit="${esc(ev.id)}">編輯</button>
        <button type="button" class="btn danger small" data-event-del="${esc(ev.id)}">刪除</button>
      </div>
    </div>`;
  };
  app().innerHTML = `
    <div class="row spread">
      <div><h1 class="page-title serif">✈️ 跨日行程</h1>
      <p class="page-sub">旅行、假期、營隊… 一次過加，月曆／週計劃／每日頁每一日都會顯示</p></div>
      <button type="button" class="btn" id="addEventBtn">＋ 新增行程</button>
    </div>
    <section class="card"><h3>🌸 即將到來／進行中</h3>
      ${parts.upcoming.length ? parts.upcoming.map(row).join("")
        : '<p class="muted">仲未有行程，㩒「＋ 新增行程」加第一個啦（例如日本旅行）。</p>'}
    </section>
    ${parts.past.length ? `<section class="card"><h3>🍂 已完結</h3>${parts.past.map(row).join("")}</section>` : ""}`;
  document.getElementById("addEventBtn").addEventListener("click", () => openEventForm(null, curDay));
  app().querySelectorAll("[data-event-edit]").forEach(b =>
    b.addEventListener("click", () => openEventForm(b.dataset.eventEdit)));
  app().querySelectorAll("[data-event-del]").forEach(b =>
    b.addEventListener("click", () => deleteEventById(b.dataset.eventDel)));
  app().querySelectorAll("[data-event-open]").forEach(b =>
    b.addEventListener("click", () => {
      const ev = (state.events || []).find(x => x.id === b.dataset.eventOpen);
      if (ev) openEventDay(ev);
    }));
}

/* ---------- 首頁 / Index ---------- */
function viewHome() {
  const enOf = { habits: "HABIT", finance: "FINANCE", notes: "NOTES" };
  const tiles = [
    { ico: "🗓️", zh: "年曆", en: "YEAR", go: "year" },
    { ico: "🎯", zh: "目標", en: "ANNUAL", go: "annual" },
    { ico: "✈️", zh: "跨日行程", en: "EVENTS", go: "events" },
    /* 內置分區：隱藏咗嘅唔喺首頁顯示（資料保留，管理分頁可以顯示返） */
    ...HIDEABLE_SECTIONS.filter(sec => !isSectionHidden(state, sec.id)).map(sec => {
      const card = CARD_SECTIONS.find(c => c.id === sec.id);
      return { ico: sec.ico, zh: sec.zh, en: card ? card.en : enOf[sec.id],
        go: sec.go, section: sec.go === "cards" ? sec.id : undefined };
    }),
    /* 自訂分頁（例如手工作品）都會喺主頁顯示 */
    ...(state.customPages || []).map(pg =>
      ({ ico: pg.icon, zh: pg.name, en: "MY PAGE", go: "custom", pageId: pg.id })),
    { ico: "＋", zh: "新增分頁", en: "ADD PAGE", go: "addPage" }
  ];
  const upcomingEvents = splitEvents(state.events, todayKeyStr()).upcoming;
  app().innerHTML = `
    <section class="cover">
      <div class="over">✦ DAILY PLANNER ✦</div>
      <div class="year">${curYear}</div>
      <div class="sub">Daily Planner</div>
      <div class="muted">慢慢嚟，一日一小步。</div>
      <div class="theme-row" role="group" aria-label="封面顏色">
        ${THEMES.map(t => `<button type="button" class="theme-btn ${state.theme === t.id ? "active" : ""}" data-theme="${t.id}">
          <span class="swatch" style="background:repeating-linear-gradient(90deg,${t.sw} 0 6px,#fff 6px 12px)"></span>${t.name}</button>`).join("")}
      </div>
    </section>
    <section class="card"><h3 class="serif">Index · 目錄</h3>
      <div class="index-grid">
        ${tiles.map((t, i) => `<button type="button" class="index-tile" data-tile="${i}">
          <span class="ico">${esc(t.ico)}</span><span class="zh">${esc(t.zh)}</span><span class="en">${t.en}</span></button>`).join("")}
      </div>
      <p style="margin:12px 0 0"><button type="button" class="btn ghost small" id="managePagesBtn">管理分頁（新增／改名／排序／隱藏）</button></p>
    </section>
    ${upcomingEvents.length ? `<section class="card"><h3 class="serif">✈️ 即將到來嘅行程</h3>
      ${upcomingEvents.slice(0, 3).map(ev => `<button type="button" class="event-chip" data-event-open="${esc(ev.id)}" style="${eventStyle(ev)}" title="打開嗰日">✈️ ${esc(ev.title)} · ${fmtRangeZh(ev)} · 共 ${eventLengthDays(ev)} 日${ev.start <= todayKeyStr() ? "（進行中）" : ""}</button>`).join("")}
      <div class="row">
        <button type="button" class="btn ghost small" id="homeAddEvent">＋ 新增行程</button>
        <button type="button" class="btn ghost small" id="homeAllEvents">睇晒所有行程</button>
      </div>
    </section>` : ""}
    <section class="card"><h3 class="serif">月份</h3>
      <div class="month-chips">
        ${MONTHS_EN.map((m, i) => `<button type="button" data-month="${i + 1}">${m.slice(0, 3)} · ${i + 1}月</button>`).join("")}
      </div>
    </section>`;
  app().querySelectorAll("[data-theme]").forEach(b => b.addEventListener("click", () => {
    state.theme = b.dataset.theme; document.body.dataset.theme = state.theme; save(); render();
  }));
  app().querySelectorAll("[data-tile]").forEach(b => b.addEventListener("click", () => {
    const t = tiles[Number(b.dataset.tile)];
    go(t.go, t.section ? { section: t.section } : (t.pageId ? { pageId: t.pageId } : {}));
  }));
  document.getElementById("managePagesBtn").addEventListener("click", () => go("managePages"));
  const homeAdd = document.getElementById("homeAddEvent");
  if (homeAdd) homeAdd.addEventListener("click", () => openEventForm(null, curDay));
  const homeAll = document.getElementById("homeAllEvents");
  if (homeAll) homeAll.addEventListener("click", () => go("events"));
  app().querySelectorAll("[data-event-open]").forEach(b =>
    b.addEventListener("click", () => {
      const ev = (state.events || []).find(x => x.id === b.dataset.eventOpen);
      if (ev) openEventDay(ev);
    }));
  app().querySelectorAll("[data-month]").forEach(b => b.addEventListener("click", () => {
    curMonth = Number(b.dataset.month); go("month");
  }));
}

/* ---------- 年曆 / 年度計劃 / 年度目標 ---------- */
function miniCal(m) {
  const first = weekdayMon(curYear, m, 1), dim = daysInMonth(curYear, m);
  let cells = WEEKDAYS_EN.map(d => `<th>${d[0]}</th>`).join("");
  let rows = "<tr>" + cells + "</tr><tr>";
  for (let i = 0; i < first; i++) rows += "<td></td>";
  for (let d = 1; d <= dim; d++) {
    if ((first + d - 1) % 7 === 0 && d > 1) rows += "</tr><tr>";
    const _k = dateKey(curYear, m, d), _h = holidayName(_k);
    const _evs = eventsOnDate(state.events, _k);
    const _title = [_h].concat(_evs.map(ev => "✈️ " + ev.title)).filter(Boolean).join(" · ");
    rows += `<td><button type="button" data-day="${_k}" class="${_h || weekdayMon(curYear, m, d) === 6 ? "holiday-day" : ""}"${_title ? ` title="${esc(_title)}"` : ""}>${d}${_evs.length ? `<span class="event-dots">${_evs.slice(0, 3).map(ev => `<i style="background:${eventColor(ev.color).deep}"></i>`).join("")}</span>` : ""}</button></td>`;
  }
  rows += "</tr>";
  return `<div class="mini-cal"><h4>${MONTHS_EN[m - 1]}</h4><table>${rows}</table></div>`;
}
function viewYear() {
  app().innerHTML = `
    <h1 class="page-title serif">${curYear} Calendar</h1>
    <p class="page-sub">年曆 · 㩒任何一日就會打開嗰日 · <span class="holiday-day">紅色</span>係星期日同香港公眾假期 · 彩色點係跨日行程</p>
    <div class="row" style="margin-bottom:14px">
      <button type="button" class="btn" id="addEventYear">＋ 新增行程</button>
      <button type="button" class="btn ghost" id="allEventsYear">✈️ 行程列表</button>
    </div>
    <section class="card"><div class="year-grid">
      ${[1,2,3,4,5,6,7,8,9,10,11,12].map(miniCal).join("")}
    </div>
    ${Object.keys(HK_HOLIDAYS).filter(k => k.startsWith(curYear + "-")).length ? `<div class="holiday-list">${Object.entries(HK_HOLIDAYS).filter(([k]) => k.startsWith(curYear + "-")).map(([k, n]) => { const pp = parseKey(k); return `<button type="button" class="holiday-chip" data-day="${k}">${pp.m}月${pp.d}日 ${esc(n)}</button>`; }).join("")}</div>` : ""}
    </section>
    <h2 class="page-title serif" style="font-size:24px">Yearly Plan</h2>
    <p class="page-sub">年度計劃 · 每個月寫低最重要嘅事</p>
    <div class="grid cols4">
      ${MONTHS_EN.map((m, i) => `<section class="card"><h3>✦ ${m}</h3>
        <textarea data-bind="yearlyPlan.${curYear}.${i + 1}" placeholder="${MONTHS_ZH[i]}想做啲咩？">${esc(yearlyPlanData()[i + 1] || "")}</textarea>
      </section>`).join("")}
    </div>`;
  bindInputs(app());
  document.getElementById("addEventYear").addEventListener("click", () =>
    openEventForm(null, parseKey(curDay).y === curYear ? curDay : dateKey(curYear, 1, 1)));
  document.getElementById("allEventsYear").addEventListener("click", () => go("events"));
  app().querySelectorAll("[data-day]").forEach(b => b.addEventListener("click", () => {
    const p = parseKey(b.dataset.day);
    curMonth = p.m; curDay = b.dataset.day; curWeek = weekOfDate(curDay); go("day");
  }));
}
function viewAnnual() {
  app().innerHTML = `
    <h1 class="page-title serif">年度目標</h1>
    <p class="page-sub">Annual goals · ${curYear} 年想做到嘅事，慢慢嚟</p>
    <section class="card">
      <div id="annualList">${checklistHtml(annualGoalsList(), "寫低一個目標…") ||
        '<p class="muted">仲未有目標，㩒下面加第一個啦。</p>'}</div>
      <p><button type="button" class="btn ghost" id="addAnnual">＋ 加目標</button></p>
    </section>`;
  bindChecklist(app(), annualGoalsList(), render);
  document.getElementById("addAnnual").addEventListener("click", () => {
    annualGoalsList().push({ text: "", done: false }); save(); render();
  });
}

/* ---------- 月曆 ---------- */
function viewMonth() {
  const m = curMonth, md = monthData(m);
  const cells = monthGridHtml(curYear, m);
  app().innerHTML = `
    <div class="row spread">
      <div><h1 class="page-title serif">${MONTHS_EN[m - 1]}</h1>
      <p class="page-sub">月曆 · ${MONTHS_ZH[m - 1]}，㩒日子打開每日頁，㩒彩色行程標籤可以編輯</p></div>
      <div class="nav-arrows">
        <button type="button" class="btn" id="addEventMonth">＋ 新增行程</button>
        <button type="button" class="btn ghost" id="prevM" aria-label="上個月">‹</button>
        <button type="button" class="btn ghost" id="nextM" aria-label="下個月">›</button>
      </div>
    </div>
    <div class="grid cols2 wide" style="grid-template-columns:1fr">
      <section class="card">
        <div class="cal-head">${WEEKDAYS_EN.map(d => `<div>${d}</div>`).join("")}</div>
        <div class="cal-weeks">${cells}</div>
      </section>
      <div class="grid cols2">
        <section class="card"><h3>🎯 本月目標</h3>
          <div>${checklistHtml(md.goals, "今個月想做到…") || '<p class="muted">仲未寫，慢慢諗。</p>'}</div>
          <p><button type="button" class="btn ghost small" id="addGoal">＋ 加目標</button></p>
        </section>
        <section class="card"><h3>📝 筆記</h3>
          <textarea data-bind="months.${curYear}-${pad(m)}.notes" placeholder="今個月嘅筆記…" style="min-height:150px">${esc(md.notes)}</textarea>
        </section>
      </div>
    </div>`;
  bindInputs(app());
  bindChecklist(app(), md.goals, render);
  document.getElementById("addGoal").addEventListener("click", () => {
    md.goals.push({ text: "", done: false }); save(); render();
  });
  document.getElementById("addEventMonth").addEventListener("click", () => {
    const p = parseKey(curDay);
    openEventForm(null, p.y === curYear && p.m === m ? curDay : dateKey(curYear, m, 1));
  });
  document.getElementById("prevM").addEventListener("click", () => { shiftMonth(-1); render(); });
  document.getElementById("nextM").addEventListener("click", () => { shiftMonth(1); render(); });
  bindEventLabels(app());
  app().querySelectorAll("[data-day]").forEach(b => b.addEventListener("click", e => {
    if (e.target.closest("[data-event-id]")) return; /* 㩒咗行程標籤，開編輯唔跳日 */
    const p = parseKey(b.dataset.day);
    curMonth = p.m; curDay = b.dataset.day; curWeek = weekOfDate(curDay); go("day");
  }));
}

/* ---------- 週計劃 ---------- */
function viewWeek() {
  const w = Math.min(curWeek, weeksInYear(curYear)), wd = weekData(w), start = weekStartKey(w, curYear);
  const days = [0,1,2,3,4,5,6].map(i => addDays(start, i));
  app().innerHTML = `
    <div class="row spread">
      <div><h1 class="page-title serif">Week ${pad(w)}</h1>
      <p class="page-sub">週計劃 · ${fmtDateZh(days[0])} 至 ${fmtDateZh(days[6])}</p></div>
      <div class="nav-arrows">
        <button type="button" class="btn ghost" id="prevW" aria-label="上一週">‹</button>
        <select id="weekSel" aria-label="揀週" style="width:auto">
          ${Array.from({ length: weeksInYear(curYear) }, (_, i) => `<option value="${i + 1}" ${i + 1 === w ? "selected" : ""}>Week ${pad(i + 1)}</option>`).join("")}
        </select>
        <button type="button" class="btn ghost" id="nextW" aria-label="下一週">›</button>
      </div>
    </div>
    <section class="card"><h3>🎯 Weekly focus · 本週重點</h3>
      <textarea data-bind="weeks.${curYear}-${pad(w)}.focus" placeholder="今個星期最重要嘅一件事…">${esc(wd.focus)}</textarea>
    </section>
    <div class="grid cols3">
      ${days.map((key, i) => { const p = parseKey(key); return `
        <section class="card">
          <h3><button type="button" class="btn ghost small ${holidayName(key) || i === 6 ? "holiday-day" : ""}" data-day="${key}">${p.d} ${WEEKDAYS_EN[i]} · ${WEEKDAYS_ZH[i]}</button> ${holidayBadge(key)}</h3>
          ${eventChipsHtml(key)}
          <textarea class="grid-paper" data-bind="weeks.${curYear}-${pad(w)}.days.${key}" placeholder="嗰日嘅計劃…" style="min-height:120px">${esc(wd.days[key] || "")}</textarea>
        </section>`; }).join("")}
    </div>`;
  bindInputs(app());
  document.getElementById("prevW").addEventListener("click", () => { curWeek = Math.max(1, w - 1); render(); });
  document.getElementById("nextW").addEventListener("click", () => { curWeek = Math.min(weeksInYear(curYear), w + 1); render(); });
  document.getElementById("weekSel").addEventListener("change", e => { curWeek = Number(e.target.value); render(); });
  bindEventLabels(app());
  app().querySelectorAll("[data-day]").forEach(b => b.addEventListener("click", () => {
    const p = parseKey(b.dataset.day);
    curYear = Math.max(2027, p.y); curMonth = p.m; curDay = b.dataset.day; go("day");
  }));
}

/* ---------- 每日頁 ---------- */
function selectorHtml(label, options, current, attr) {
  return `<div style="margin-bottom:14px"><div class="muted" style="margin-bottom:6px">${label}</div>
    <div class="selector-row">${options.map(o =>
      `<button type="button" data-${attr}="${esc(o)}" class="${current === o ? "active" : ""}">${esc(o)}</button>`).join("")}
    </div></div>`;
}
function viewDay() {
  const key = curDay, dd = dayData(key), p = parseKey(key);
  const hours = Array.from({ length: 18 }, (_, i) => 6 + i);
  app().innerHTML = `
    <div class="row spread">
      <div><h1 class="page-title serif">${p.d} ${MONTHS_EN[p.m - 1].slice(0, 3)}</h1>
      <p class="page-sub">每日頁 · ${fmtDateZh(key)} · Week ${pad(weekOfDate(key))} ${holidayBadge(key)}</p></div>
      <div class="nav-arrows">
        <button type="button" class="btn ghost" id="prevD" aria-label="前一日">‹</button>
        <input type="date" id="jumpD" value="${key}" min="2027-01-01" style="width:auto" aria-label="跳去日期">
        <button type="button" class="btn ghost" id="nextD" aria-label="後一日">›</button>
      </div>
    </div>
    ${eventBannersHtml(key)}
    <div class="grid cols2 wide">
      <div>
        <section class="card"><h3>⭐ 今日重點 Top 3</h3>
          <div id="top3">${checklistHtml(dd.top3, "今日最重要嘅事…")}</div>
        </section>
        <section class="card"><h3>✅ 待辦</h3>
          <div>${checklistHtml(dd.todos, "要做嘅事…") || '<p class="muted">冇待辦，輕鬆下。</p>'}</div>
          <p><button type="button" class="btn ghost small" id="addTodo">＋ 加待辦</button></p>
        </section>
        <section class="card"><h3>🌿 今日狀態</h3>
          ${selectorHtml("天氣", ["☀️ 晴","⛅ 多雲","🌧️ 雨","🌤️ 陰"], dd.weather, "weather")}
          <div style="margin-bottom:14px"><div class="muted" style="margin-bottom:6px">喝水（杯）</div>
            <div class="selector-row">${[0,1,2,3,4,5,6,7,8].map(n =>
              `<button type="button" data-water="${n}" class="${dd.water === n ? "active" : ""}">${n === 0 ? "0" : "💧".repeat(Math.min(n, 4)) + " " + n}</button>`).join("")}
            </div></div>
          ${selectorHtml("心情", ["😊 開心","🙂 平靜","😐 一般","😴 疲倦","😢 低落"], dd.mood, "mood")}
          ${selectorHtml("睡眠", ["😴 充足","🙂 還可以","🥱 唔夠"], dd.sleep, "sleep")}
        </section>
        <section class="card"><h3>🍽️ 三餐</h3>
          <label class="field"><span>早餐</span><input type="text" data-bind="days.${key}.meals.breakfast" value="${esc(dd.meals.breakfast)}" placeholder="食咗咩？"></label>
          <label class="field"><span>午餐</span><input type="text" data-bind="days.${key}.meals.lunch" value="${esc(dd.meals.lunch)}" placeholder="食咗咩？"></label>
          <label class="field"><span>晚餐</span><input type="text" data-bind="days.${key}.meals.dinner" value="${esc(dd.meals.dinner)}" placeholder="食咗咩？"></label>
        </section>
        <section class="card"><h3>✨ 小確幸</h3>
          <textarea data-bind="days.${key}.joys" placeholder="今日有咩小小嘅開心事？">${esc(dd.joys)}</textarea>
        </section>
      </div>
      <div>
        <section class="card"><h3>🕐 時間軸</h3>
          ${hours.map(h => { const t = pad(h) + ":00"; return `
            <div class="schedule-row"><span class="time">${t}</span>
            <input type="text" data-bind="days.${key}.schedule.${t}" value="${esc(dd.schedule[t] || "")}" placeholder="—"></div>`; }).join("")}
        </section>
        <section class="card"><h3>📔 自由記錄</h3>
          <textarea class="grid-paper" data-bind="days.${key}.journal" placeholder="想寫咩就寫咩…" style="min-height:220px">${esc(dd.journal)}</textarea>
        </section>
      </div>
    </div>`;
  bindInputs(app());
  bindEventLabels(app());
  bindChecklist(document.getElementById("top3"), dd.top3, render);
  const todoCard = app().querySelectorAll(".card")[1];
  bindChecklist(todoCard, dd.todos, render);
  document.getElementById("addTodo").addEventListener("click", () => {
    dd.todos.push({ text: "", done: false }); save(); render();
  });
  [["weather", "weather"], ["mood", "mood"], ["sleep", "sleep"]].forEach(([attr, field]) => {
    app().querySelectorAll(`[data-${attr}]`).forEach(b => b.addEventListener("click", () => {
      dd[field] = dd[field] === b.dataset[attr] ? "" : b.dataset[attr]; save(); render();
    }));
  });
  app().querySelectorAll("[data-water]").forEach(b => b.addEventListener("click", () => {
    dd.water = Number(b.dataset.water); save(); render();
  }));
  const goDay = k => {
    if (k < "2027-01-01") k = "2027-01-01";
    const p = parseKey(k);
    curYear = p.y; curMonth = p.m; curDay = k; curWeek = weekOfDate(k); render();
  };
  document.getElementById("prevD").addEventListener("click", () => goDay(addDays(key, -1)));
  document.getElementById("nextD").addEventListener("click", () => goDay(addDays(key, 1)));
  document.getElementById("jumpD").addEventListener("change", e => {
    if (e.target.value) goDay(e.target.value);
  });
}

/* ---------- 習慣追蹤 ---------- */
function viewHabits() {
  const m = curMonth, dim = daysInMonth(curYear, m);
  const head = Array.from({ length: dim }, (_, i) => `<th>${i + 1}</th>`).join("");
  const rows = state.habits.list.map(h => {
    const ticks = state.habits.ticks[h.id] || {};
    const cells = Array.from({ length: dim }, (_, i) => {
      const key = dateKey(curYear, m, i + 1);
      const on = !!ticks[key];
      return `<td><button type="button" class="${on ? "ticked" : ""}" data-tick="${h.id}|${key}" aria-label="${esc(h.name)} ${i + 1} 日">${on ? "●" : "·"}</button></td>`;
    }).join("");
    return `<tr><td class="name">${esc(h.name)}
      <button type="button" class="icon-btn" data-habit-del="${h.id}" aria-label="刪除習慣">✕</button></td>${cells}</tr>`;
  }).join("");
  app().innerHTML = `
    <div class="row spread">
      <div><h1 class="page-title serif">${MONTHS_EN[m - 1]} Habits</h1>
      <p class="page-sub">習慣追蹤 · ${MONTHS_ZH[m - 1]}，㩒格仔打卡</p></div>
      <div class="nav-arrows">
        <button type="button" class="btn ghost" id="prevHM" aria-label="上個月">‹</button>
        <button type="button" class="btn ghost" id="nextHM" aria-label="下個月">›</button>
      </div>
    </div>
    <section class="card">
      ${state.habits.list.length
        ? `<div class="habit-wrap"><table class="habits"><tr><th style="text-align:left;padding-left:10px">習慣</th>${head}</tr>${rows}</table></div>`
        : '<p class="muted">仲未有習慣。加一個細細嘅開始，例如「飲水」「早瞓」「做運動」。</p>'}
      <div class="row" style="margin-top:14px">
        <input type="text" id="newHabit" placeholder="新習慣名稱…" style="flex:1;min-width:180px">
        <button type="button" class="btn" id="addHabit">＋ 加習慣</button>
      </div>
    </section>`;
  document.getElementById("prevHM").addEventListener("click", () => { shiftMonth(-1); render(); });
  document.getElementById("nextHM").addEventListener("click", () => { shiftMonth(1); render(); });
  document.getElementById("addHabit").addEventListener("click", () => {
    const name = document.getElementById("newHabit").value.trim();
    if (!name) { toast("先打習慣名稱"); return; }
    state.habits.list.push({ id: uid(), name }); save(); render();
  });
  app().querySelectorAll("[data-tick]").forEach(b => b.addEventListener("click", () => {
    const [hid, key] = b.dataset.tick.split("|");
    if (!state.habits.ticks[hid]) state.habits.ticks[hid] = {};
    if (state.habits.ticks[hid][key]) delete state.habits.ticks[hid][key];
    else state.habits.ticks[hid][key] = true;
    save(); render();
  }));
  app().querySelectorAll("[data-habit-del]").forEach(b => b.addEventListener("click", () => {
    const id = b.dataset.habitDel;
    state.habits.list = state.habits.list.filter(h => h.id !== id);
    delete state.habits.ticks[id]; save(); render();
  }));
}

/* ---------- 財務 ---------- */
function money(n) { return "HK$" + Number(n || 0).toLocaleString("en-HK", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function viewFinance() {
  const m = curMonth, prefix = curYear + "-" + pad(m);
  const entries = state.finance.entries
    .filter(e => e.date.startsWith(prefix))
    .sort((a, b) => a.date.localeCompare(b.date));
  const income = entries.filter(e => e.type === "income").reduce((s, e) => s + Number(e.amount || 0), 0);
  const spending = entries.filter(e => e.type === "expense").reduce((s, e) => s + Number(e.amount || 0), 0);
  app().innerHTML = `
    <div class="row spread">
      <div><h1 class="page-title serif">${MONTHS_EN[m - 1]} Finance</h1>
      <p class="page-sub">財務 · ${MONTHS_ZH[m - 1]}收支記錄</p></div>
      <div class="nav-arrows">
        <button type="button" class="btn ghost" id="prevFM" aria-label="上個月">‹</button>
        <button type="button" class="btn ghost" id="nextFM" aria-label="下個月">›</button>
      </div>
    </div>
    <div class="grid cols3">
      <section class="card total-box"><div class="lbl">收入 Income</div><div class="num">${money(income)}</div></section>
      <section class="card total-box"><div class="lbl">支出 Spending</div><div class="num">${money(spending)}</div></section>
      <section class="card total-box"><div class="lbl">結餘 Balance</div><div class="num">${money(income - spending)}</div></section>
    </div>
    <section class="card"><h3>＋ 加一筆</h3>
      <div class="grid cols4">
        <label class="field"><span>日期</span><input type="date" id="finDate" value="${prefix}-01" min="2027-01-01"></label>
        <label class="field"><span>項目</span><input type="text" id="finItem" placeholder="例如：午餐"></label>
        <label class="field"><span>分類</span><input type="text" id="finCat" placeholder="例如：飲食"></label>
        <label class="field"><span>金額（HK$）</span><input type="number" id="finAmt" min="0" step="0.01" placeholder="0.00"></label>
      </div>
      <div class="row">
        <button type="button" class="btn" id="addExpense">加支出</button>
        <button type="button" class="btn ghost" id="addIncome">加收入</button>
      </div>
    </section>
    <section class="card"><h3>今個月嘅記錄</h3>
      ${entries.length ? `<div style="overflow-x:auto"><table class="fin">
        <tr><th>日期</th><th>項目</th><th>分類</th><th style="text-align:right">金額</th><th></th></tr>
        ${entries.map(e => `<tr>
          <td>${esc(e.date.slice(5))}</td><td>${esc(e.item)}</td><td>${esc(e.category)}</td>
          <td class="amount">${e.type === "income" ? "+" : "−"}${money(e.amount)}</td>
          <td><button type="button" class="icon-btn" data-fin-del="${e.id}" aria-label="刪除">✕</button></td></tr>`).join("")}
      </table></div>` : '<p class="muted">今個月仲未有記錄。</p>'}
    </section>`;
  document.getElementById("prevFM").addEventListener("click", () => { shiftMonth(-1); render(); });
  document.getElementById("nextFM").addEventListener("click", () => { shiftMonth(1); render(); });
  const add = type => {
    const date = document.getElementById("finDate").value;
    const item = document.getElementById("finItem").value.trim();
    const category = document.getElementById("finCat").value.trim();
    const amount = Number(document.getElementById("finAmt").value);
    if (!date || !item || !(amount > 0)) { toast("請填日期、項目同金額"); return; }
    state.finance.entries.push({ id: uid(), date, item, category, amount, type });
    save(); render();
  };
  document.getElementById("addExpense").addEventListener("click", () => add("expense"));
  document.getElementById("addIncome").addEventListener("click", () => add("income"));
  app().querySelectorAll("[data-fin-del]").forEach(b => b.addEventListener("click", () => {
    state.finance.entries = state.finance.entries.filter(e => e.id !== b.dataset.finDel);
    save(); render();
  }));
}

/* ---------- 卡片區：閱讀/觀影/美食/旅行/心願 ---------- */
function viewCards(sectionId) {
  const sec = CARD_SECTIONS.find(s => s.id === sectionId) || CARD_SECTIONS[0];
  const list = state.cards[sec.id];
  app().innerHTML = `
    <h1 class="page-title serif">${sec.ico} ${sec.zh}</h1>
    <p class="page-sub">${sec.en} · 記低想試、想去、想要嘅嘢</p>
    <div class="row" style="margin-bottom:14px">
      ${CARD_SECTIONS.filter(s => s.id === sec.id || !isSectionHidden(state, s.id)).map(s => `<button type="button" class="btn ${s.id === sec.id ? "" : "ghost"} small" data-sec="${s.id}">${s.ico} ${s.zh}</button>`).join("")}
    </div>
    <div class="grid cols3">
      ${list.map((c, i) => `<section class="card">
        ${c.photoId && pagePhotoUrls[c.photoId]
          ? `<img class="entry-photo photo-zoomable" src="${pagePhotoUrls[c.photoId]}" alt="${esc(c.title || sec.zh)}相片" data-photo-zoom="${esc(c.photoId)}" title="㩒一下放大">`
          : c.photoId
            ? `<div class="entry-photo entry-photo-missing">相片喺另一部機<br><span class="muted">用備份 JSON 匯入就睇得返</span></div>`
            : ""}
        <div class="row" style="margin:${c.photoId ? "8px" : "0"} 0 8px">
          <label class="btn ghost small" style="cursor:pointer">${c.photoId ? "換相" : "＋ 加相"}
            <input type="file" accept="image/*" hidden data-card-photo="${i}"></label>
          ${c.photoId ? `<button type="button" class="btn ghost small" data-card-photo-del="${i}">刪相</button>` : ""}
        </div>
        <label class="field"><span>${sec.titleLabel}</span>
          <input type="text" data-card-title="${i}" value="${esc(c.title)}" placeholder="${esc(sec.ph)}"></label>
        <div class="stars" aria-label="評分">${[1,2,3,4,5].map(n =>
          `<button type="button" data-card-star="${i}|${n}" class="${c.rating >= n ? "on" : ""}" aria-label="${n} 星">★</button>`).join("")}</div>
        <label class="field"><span>筆記</span>
          <textarea data-card-notes="${i}" placeholder="感受、心得、想記低嘅嘢…">${esc(c.notes)}</textarea></label>
        <button type="button" class="btn danger small" data-card-del="${i}">刪除</button>
      </section>`).join("")}
      <section class="card" style="display:flex;align-items:center;justify-content:center;min-height:180px">
        <button type="button" class="btn ghost" id="addCard">＋ 加一張卡</button>
      </section>
    </div>`;
  app().querySelectorAll("[data-sec]").forEach(b => b.addEventListener("click", () => go("cards", { section: b.dataset.sec })));
  document.getElementById("addCard").addEventListener("click", () => {
    list.push({ id: uid(), title: "", notes: "", rating: 0, photoId: "" }); save(); render();
  });
  app().querySelectorAll("[data-card-title]").forEach(inp => inp.addEventListener("input", () => {
    list[Number(inp.dataset.cardTitle)].title = inp.value; save();
  }));
  app().querySelectorAll("[data-card-notes]").forEach(inp => inp.addEventListener("input", () => {
    list[Number(inp.dataset.cardNotes)].notes = inp.value; save();
  }));
  app().querySelectorAll("[data-card-star]").forEach(b => b.addEventListener("click", () => {
    const [i, n] = b.dataset.cardStar.split("|").map(Number);
    list[i].rating = list[i].rating === n ? 0 : n; save(); render();
  }));
  app().querySelectorAll("[data-card-photo]").forEach(inp => inp.addEventListener("change", async () => {
    const file = inp.files && inp.files[0];
    if (!file) return;
    const card = list[Number(inp.dataset.cardPhoto)];
    if (!card.id) card.id = uid();
    try { await savePagePhoto(card, file); toast("相片已儲存"); }
    catch (err) { toast("相片載入唔到，試下另一張"); }
  }));
  app().querySelectorAll("[data-card-photo-del]").forEach(b => b.addEventListener("click", async () => {
    const card = list[Number(b.dataset.cardPhotoDel)];
    const photoId = card.photoId; card.photoId = ""; save(); render();
    if (photoId) await deletePagePhoto(photoId);
  }));
  bindPhotoZoom();
  app().querySelectorAll("[data-card-del]").forEach(b => b.addEventListener("click", async () => {
    const removed = list.splice(Number(b.dataset.cardDel), 1)[0];
    save(); render();
    if (removed && removed.photoId) await deletePagePhoto(removed.photoId);
  }));
}

/* ---------- 筆記 ---------- */
const PAPERS = [
  { id: "blank", zh: "空白紙", cls: "" },
  { id: "lined", zh: "橫線紙", cls: "lined" },
  { id: "grid", zh: "方格紙", cls: "grid-paper" },
  { id: "dot", zh: "點陣紙", cls: "dot-paper" }
];
function viewNotes() {
  app().innerHTML = `
    <h1 class="page-title serif">筆記</h1>
    <p class="page-sub">Notes · 空白／橫線／方格／點陣，鍾意邊種紙就揀邊種</p>
    <div class="grid cols2">
      ${state.notes.map((n, i) => { const paper = PAPERS.find(p => p.id === n.paper) || PAPERS[0]; return `
      <section class="card">
        <div class="row spread">
          <input type="text" data-note-title="${i}" value="${esc(n.title)}" placeholder="筆記標題…" style="flex:1;min-width:140px">
          <select data-note-paper="${i}" style="width:auto" aria-label="紙樣">
            ${PAPERS.map(p => `<option value="${p.id}" ${p.id === n.paper ? "selected" : ""}>${p.zh}</option>`).join("")}
          </select>
        </div>
        <textarea class="${paper.cls}" data-note-body="${i}" placeholder="寫低你嘅想法…" style="min-height:200px;margin-top:10px">${esc(n.body)}</textarea>
        <p><button type="button" class="btn danger small" data-note-del="${i}">刪除呢頁筆記</button></p>
      </section>`; }).join("")}
      <section class="card" style="display:flex;align-items:center;justify-content:center;min-height:180px">
        <button type="button" class="btn ghost" id="addNote">＋ 加一頁筆記</button>
      </section>
    </div>`;
  document.getElementById("addNote").addEventListener("click", () => {
    state.notes.push({ id: uid(), title: "", body: "", paper: "lined" }); save(); render();
  });
  app().querySelectorAll("[data-note-title]").forEach(inp => inp.addEventListener("input", () => {
    state.notes[Number(inp.dataset.noteTitle)].title = inp.value; save();
  }));
  app().querySelectorAll("[data-note-body]").forEach(inp => inp.addEventListener("input", () => {
    state.notes[Number(inp.dataset.noteBody)].body = inp.value; save();
  }));
  app().querySelectorAll("[data-note-paper]").forEach(sel => sel.addEventListener("change", () => {
    state.notes[Number(sel.dataset.notePaper)].paper = sel.value; save(); render();
  }));
  app().querySelectorAll("[data-note-del]").forEach(b => b.addEventListener("click", () => {
    state.notes.splice(Number(b.dataset.noteDel), 1); save(); render();
  }));
}

/* ---------- 自訂分頁：新增 / 管理 / 內容 ---------- */
let newPageDraft = { name: "", icon: "🧶", template: "craft" };
function viewAddPage() {
  app().innerHTML = `
    <h1 class="page-title serif">＋ 新增分頁</h1>
    <p class="page-sub">自己加一頁好似閱讀／美食咁嘅分頁，會喺上面導覽同主頁目錄顯示。例如做手工嘅可以加「手工作品」記錄作品。</p>
    <section class="card">
      <label class="field"><span>分頁名稱</span>
        <input type="text" id="newPageName" maxlength="30" placeholder="例如：手工作品" value="${esc(newPageDraft.name)}"></label>
      <div class="field"><span class="field-label">圖示</span>
        <div class="icon-picker" role="group" aria-label="揀圖示">
          ${CUSTOM_PAGE_ICONS.map(ic => `<button type="button" data-new-icon="${ic}" class="${newPageDraft.icon === ic ? "active" : ""}" aria-label="圖示 ${ic}">${ic}</button>`).join("")}
        </div>
      </div>
      <div class="field"><span class="field-label">版式</span>
        <div class="template-list">
          ${CUSTOM_PAGE_TEMPLATES.map(t => `<button type="button" data-new-template="${t.id}" class="template-card ${newPageDraft.template === t.id ? "active" : ""}">
            <strong>${t.ico} ${t.zh}</strong><span class="muted">${t.desc}</span></button>`).join("")}
        </div>
      </div>
      <div class="row">
        <button type="button" class="btn" id="createPageBtn">建立分頁</button>
        <button type="button" class="btn ghost" id="goManageBtn">管理分頁</button>
      </div>
    </section>`;
  const nameInp = document.getElementById("newPageName");
  nameInp.addEventListener("input", () => { newPageDraft.name = nameInp.value; });
  app().querySelectorAll("[data-new-icon]").forEach(b => b.addEventListener("click", () => {
    newPageDraft.icon = b.dataset.newIcon; render();
  }));
  app().querySelectorAll("[data-new-template]").forEach(b => b.addEventListener("click", () => {
    newPageDraft.template = b.dataset.newTemplate; render();
  }));
  document.getElementById("goManageBtn").addEventListener("click", () => go("managePages"));
  document.getElementById("createPageBtn").addEventListener("click", () => {
    const name = nameInp.value.trim();
    if (!name) { toast("請先打分頁名稱，例如「手工作品」"); nameInp.focus(); return; }
    const page = addCustomPage(state, { id: uid(), name, icon: newPageDraft.icon, template: newPageDraft.template });
    newPageDraft = { name: "", icon: "🧶", template: "craft" };
    save(); toast("分頁「" + page.name + "」建立好啦");
    go("custom", { pageId: page.id });
  });
}
function viewManagePages() {
  const pages = state.customPages || [];
  app().innerHTML = `
    <h1 class="page-title serif">管理分頁</h1>
    <p class="page-sub">自訂分頁可以改名、排序、刪除；唔想要嘅內置分區（閱讀／美食…）可以隱藏，資料會保留，隨時顯示返。</p>
    <section class="card"><h3>🗂️ 我嘅分頁</h3>
      ${pages.length ? pages.map((pg, i) => `
      <div class="manage-row">
        <select data-page-icon="${pg.id}" aria-label="圖示" style="width:auto">
          ${CUSTOM_PAGE_ICONS.concat(CUSTOM_PAGE_ICONS.indexOf(pg.icon) >= 0 ? [] : [pg.icon])
            .map(ic => `<option value="${ic}" ${ic === pg.icon ? "selected" : ""}>${ic}</option>`).join("")}
        </select>
        <input type="text" data-page-name="${pg.id}" value="${esc(pg.name)}" maxlength="30" aria-label="分頁名稱" style="flex:1;min-width:110px">
        <span class="muted">${CUSTOM_PAGE_TEMPLATES.find(t => t.id === pg.template).zh}</span>
        <button type="button" class="btn ghost small" data-page-up="${pg.id}" ${i === 0 ? "disabled" : ""} aria-label="上移">↑</button>
        <button type="button" class="btn ghost small" data-page-down="${pg.id}" ${i === pages.length - 1 ? "disabled" : ""} aria-label="下移">↓</button>
        <button type="button" class="btn ghost small" data-page-open="${pg.id}">打開</button>
        <button type="button" class="btn danger small" data-page-del="${pg.id}">刪除</button>
      </div>`).join("") : `<p class="muted">未有自訂分頁。㩒下面「＋ 新增分頁」加第一頁啦，例如「手工作品」。</p>`}
      <p style="margin:12px 0 0"><button type="button" class="btn" id="addPageBtn2">＋ 新增分頁</button></p>
    </section>
    <section class="card"><h3>📌 內置分區</h3>
      <p class="muted">隱藏咗就唔會喺上面導覽同主頁目錄出現，但入面嘅資料唔會唔見，㩒「顯示返」就出返嚟。</p>
      ${HIDEABLE_SECTIONS.map(sec => `
      <div class="manage-row">
        <span style="flex:1;min-width:110px">${sec.ico} ${sec.zh}${isSectionHidden(state, sec.id) ? "（已隱藏）" : ""}</span>
        <button type="button" class="btn ghost small" data-sec-toggle="${sec.id}">${isSectionHidden(state, sec.id) ? "顯示返" : "隱藏"}</button>
      </div>`).join("")}
    </section>`;
  document.getElementById("addPageBtn2").addEventListener("click", () => go("addPage"));
  app().querySelectorAll("[data-page-name]").forEach(inp => inp.addEventListener("change", () => {
    renameCustomPage(state, inp.dataset.pageName, inp.value); save(); render();
  }));
  app().querySelectorAll("[data-page-icon]").forEach(sel => sel.addEventListener("change", () => {
    const pg = customPageById(state, sel.dataset.pageIcon);
    renameCustomPage(state, sel.dataset.pageIcon, pg && pg.name, sel.value); save(); render();
  }));
  app().querySelectorAll("[data-page-up]").forEach(b => b.addEventListener("click", () => {
    moveCustomPage(state, b.dataset.pageUp, -1); save(); render();
  }));
  app().querySelectorAll("[data-page-down]").forEach(b => b.addEventListener("click", () => {
    moveCustomPage(state, b.dataset.pageDown, 1); save(); render();
  }));
  app().querySelectorAll("[data-page-open]").forEach(b => b.addEventListener("click", () =>
    go("custom", { pageId: b.dataset.pageOpen })));
  app().querySelectorAll("[data-page-del]").forEach(b => b.addEventListener("click", async () => {
    const pg = customPageById(state, b.dataset.pageDel);
    if (!pg) return;
    if (!confirm("刪除分頁「" + pg.name + "」？入面 " + pg.entries.length + " 條記錄同相片會一齊刪除，唔可以還原。")) return;
    const removed = deleteCustomPage(state, pg.id);
    save(); render(); toast("分頁已刪除");
    for (const e of removed.entries) if (e.photoId) await deletePagePhoto(e.photoId);
  }));
  app().querySelectorAll("[data-sec-toggle]").forEach(b => b.addEventListener("click", () => {
    const id = b.dataset.secToggle;
    setSectionHidden(state, id, !isSectionHidden(state, id)); save(); render();
  }));
}
/* 作品／卡片相片：縮細之後存 IndexedDB（同自訂貼紙同一個庫，key 用 photo- 開頭）；
   記錄文字跟 state 同步，相片本身留喺部裝置，備份 JSON 會連相片一齊匯出。 */
async function savePagePhoto(entry, file) {
  const bmp = await createImageBitmap(file).catch(() => null);
  let src = bmp;
  if (!src) {
    src = await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = URL.createObjectURL(file);
    });
  }
  const canvas = canvasFromImageSource(src, 900);
  const url = canvas.toDataURL("image/jpeg", 0.82);
  const photoId = "photo-" + entry.id;
  pagePhotoUrls[photoId] = url;
  entry.photoId = photoId;
  try { await idbRequest("readwrite", store => store.put(url, photoId)); } catch (e) {}
  save(); render();
}
/* 㩒相放大：全屏睇相，㩒任何位置／✕／Esc 關閉 */
function openPhotoLightbox(url, alt) {
  const old = document.getElementById("photoLightbox");
  if (old) old.remove();
  const box = document.createElement("div");
  box.id = "photoLightbox";
  box.className = "photo-lightbox";
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-label", alt || "相片");
  box.innerHTML = `<img src="${url}" alt="${esc(alt || "相片")}">
    <button type="button" class="photo-lightbox-close" aria-label="關閉">✕</button>`;
  const close = () => { box.remove(); document.removeEventListener("keydown", onKey); };
  const onKey = e => { if (e.key === "Escape") close(); };
  box.addEventListener("click", close);
  document.addEventListener("keydown", onKey);
  document.body.appendChild(box);
}
function bindPhotoZoom() {
  app().querySelectorAll("[data-photo-zoom]").forEach(img => img.addEventListener("click", () => {
    const url = pagePhotoUrls[img.dataset.photoZoom];
    if (url) openPhotoLightbox(url, img.alt);
  }));
}
async function deletePagePhoto(photoId) {
  delete pagePhotoUrls[photoId];
  try { await idbRequest("readwrite", store => store.delete(photoId)); } catch (e) {}
}
function viewCustomPage(pageId) {
  const page = customPageById(state, pageId);
  if (!page) {
    app().innerHTML = `<h1 class="page-title serif">搵唔到呢個分頁</h1>
      <p class="page-sub">可能已經刪除咗。</p>
      <button type="button" class="btn" id="backHomeBtn">返主頁</button>`;
    document.getElementById("backHomeBtn").addEventListener("click", () => go("home"));
    return;
  }
  const tmpl = CUSTOM_PAGE_TEMPLATES.find(t => t.id === page.template);
  const head = `
    <div class="row spread">
      <h1 class="page-title serif" style="margin:0">${esc(page.icon)} ${esc(page.name)}</h1>
      <button type="button" class="btn ghost small" id="manageFromPageBtn">管理分頁</button>
    </div>
    <p class="page-sub">${tmpl.zh} · ${tmpl.desc}</p>`;
  if (page.template === "notes") {
    const paper = PAPERS.find(x => x.id === page.note.paper) || PAPERS[1];
    app().innerHTML = head + `
      <section class="card">
        <div class="row spread">
          <strong>筆記</strong>
          <select id="customNotePaper" style="width:auto" aria-label="紙樣">
            ${PAPERS.map(x => `<option value="${x.id}" ${x.id === page.note.paper ? "selected" : ""}>${x.zh}</option>`).join("")}
          </select>
        </div>
        <textarea class="${paper.cls}" id="customNoteBody" placeholder="寫低你嘅想法…" style="min-height:340px;margin-top:10px">${esc(page.note.body)}</textarea>
      </section>`;
    document.getElementById("customNoteBody").addEventListener("input", e => {
      page.note.body = e.target.value; save();
    });
    document.getElementById("customNotePaper").addEventListener("change", e => {
      page.note.paper = e.target.value; save(); render();
    });
  } else {
    const craft = page.template === "craft";
    app().innerHTML = head + `
      <div class="entry-grid">
        ${page.entries.map((e, i) => `<section class="card entry-card">
          ${e.photoId && pagePhotoUrls[e.photoId]
            ? `<img class="entry-photo photo-zoomable" src="${pagePhotoUrls[e.photoId]}" alt="${esc(e.title || page.name)}相片" data-photo-zoom="${esc(e.photoId)}" title="㩒一下放大">`
            : e.photoId
              ? `<div class="entry-photo entry-photo-missing">相片喺另一部機<br><span class="muted">用備份 JSON 匯入就睇得返</span></div>`
              : `<div class="entry-photo entry-photo-empty">${esc(page.icon)}</div>`}
          <div class="row" style="margin:8px 0">
            <label class="btn ghost small" style="cursor:pointer">${e.photoId ? "換相" : "＋ 加相"}
              <input type="file" accept="image/*" hidden data-entry-photo="${i}"></label>
            ${e.photoId ? `<button type="button" class="btn ghost small" data-entry-photo-del="${i}">刪相</button>` : ""}
          </div>
          <label class="field"><span>${craft ? "作品名" : "標題"}</span>
            <input type="text" data-entry-title="${i}" value="${esc(e.title)}" placeholder="${craft ? "例如：鈎織小兔" : "標題…"}"></label>
          <label class="field"><span>日期</span>
            <input type="date" data-entry-date="${i}" value="${esc(e.date)}"></label>
          ${craft ? `<label class="field"><span>材料／備註</span>
            <textarea data-entry-materials="${i}" placeholder="用咗咩材料、尺寸、送俾邊個…">${esc(e.materials)}</textarea></label>` : ""}
          <div class="stars" aria-label="評分">${[1,2,3,4,5].map(n =>
            `<button type="button" data-entry-star="${i}|${n}" class="${e.rating >= n ? "on" : ""}" aria-label="${n} 星">★</button>`).join("")}</div>
          <label class="field"><span>筆記</span>
            <textarea data-entry-notes="${i}" placeholder="心得、感受、想記低嘅嘢…">${esc(e.notes)}</textarea></label>
          <button type="button" class="btn danger small" data-entry-del="${i}">刪除呢條記錄</button>
        </section>`).join("")}
        <section class="card" style="display:flex;align-items:center;justify-content:center;min-height:180px">
          <button type="button" class="btn ghost" id="addEntryBtn">＋ 加${craft ? "一件作品" : "一張卡"}</button>
        </section>
      </div>`;
    document.getElementById("addEntryBtn").addEventListener("click", () => {
      const now = new Date();
      addCustomEntry(state, page.id, { id: uid(), date: dateKey(now.getFullYear(), now.getMonth() + 1, now.getDate()) });
      save(); render();
    });
    const bindEntry = (attr, field) => app().querySelectorAll("[data-entry-" + attr + "]").forEach(inp =>
      inp.addEventListener("input", () => {
        page.entries[Number(inp.dataset["entry" + attr[0].toUpperCase() + attr.slice(1)])][field] = inp.value;
        save();
      }));
    bindEntry("title", "title"); bindEntry("date", "date");
    bindEntry("materials", "materials"); bindEntry("notes", "notes");
    app().querySelectorAll("[data-entry-star]").forEach(b => b.addEventListener("click", () => {
      const [i, n] = b.dataset.entryStar.split("|").map(Number);
      page.entries[i].rating = page.entries[i].rating === n ? 0 : n; save(); render();
    }));
    app().querySelectorAll("[data-entry-photo]").forEach(inp => inp.addEventListener("change", async () => {
      const file = inp.files && inp.files[0];
      if (!file) return;
      try { await savePagePhoto(page.entries[Number(inp.dataset.entryPhoto)], file); toast("相片已儲存"); }
      catch (err) { toast("相片載入唔到，試下另一張"); }
    }));
    app().querySelectorAll("[data-entry-photo-del]").forEach(b => b.addEventListener("click", async () => {
      const e = page.entries[Number(b.dataset.entryPhotoDel)];
      const photoId = e.photoId; e.photoId = ""; save(); render();
      if (photoId) await deletePagePhoto(photoId);
    }));
    app().querySelectorAll("[data-entry-del]").forEach(b => b.addEventListener("click", async () => {
      const e = page.entries[Number(b.dataset.entryDel)];
      if (!confirm("刪除呢條記錄" + (e.title ? "「" + e.title + "」" : "") + "？")) return;
      const removed = deleteCustomEntry(state, page.id, e.id);
      save(); render();
      if (removed && removed.photoId) await deletePagePhoto(removed.photoId);
    }));
  }
  bindPhotoZoom();
  document.getElementById("manageFromPageBtn").addEventListener("click", () => go("managePages"));
}

/* ---------- Supabase 同步（純 fetch，唔用 SDK） ---------- */
/* ★ 內置同步設定：將 Lee 嘅 Supabase Project URL 同 publishable key 填入下面兩個引號就得。
   填咗之後，用戶唔使再貼 key，喺設定頁填電郵登入就可以同步（每人用自己電郵，資料分開）。
   publishable key 本來就係俾前端公開用嘅，寫入程式碼安全；千祈唔好填 secret key（sb_secret_…）。
   兩個值留空 = 未內置，行為同以前一樣，要用戶自己貼 URL 同 key。 */
const DEFAULT_SUPABASE = { url: "https://fjydupipnumquzkogzet.supabase.co", anonKey: "sb_publishable_y9qUGXivH6i-wqfLojIohQ_EC0_K5gN" };
let syncCfg = loadSyncCfg();
function loadSyncCfg() {
  try { return JSON.parse(localStorage.getItem(LS_SYNC)) || {}; } catch (e) { return {}; }
}
function saveSyncCfg() { localStorage.setItem(LS_SYNC, JSON.stringify(syncCfg)); }
/* 決定實際用邊個 Supabase 項目（純函數，方便測試）：
   用戶喺進階設定儲存咗自己嘅 URL+key（override）就用嗰個，贏內置預設；
   清除 override（兩個都留空）就自動回復內置預設；
   冇內置預設又冇 override 就未設定同步。只填一半唔當 override。 */
function resolveSyncConfig(saved, defaults) {
  const s = saved || {}, d = defaults || {};
  const sUrl = String(s.url || "").trim(), sKey = String(s.anonKey || "").trim();
  const dUrl = String(d.url || "").trim(), dKey = String(d.anonKey || "").trim();
  if (sUrl && sKey) return { url: sUrl, anonKey: sKey, source: "override" };
  if (dUrl && dKey) return { url: dUrl, anonKey: dKey, source: "default" };
  return { url: sUrl, anonKey: sKey, source: "none" };
}
function effectiveSyncCfg() { return resolveSyncConfig(syncCfg, DEFAULT_SUPABASE); }
function hasDefaultSupabase() { return !!(DEFAULT_SUPABASE.url.trim() && DEFAULT_SUPABASE.anonKey.trim()); }
function syncConfigured() { const c = effectiveSyncCfg(); return !!(c.url && c.anonKey); }
function signedIn() { return !!(syncCfg.session && syncCfg.session.access_token && syncCfg.session.user_id); }
let syncState = "未設定同步";
function setSyncStatus(text, kind) {
  syncState = text;
  const el = document.getElementById("syncStatus");
  if (el) { el.textContent = text; el.className = "sync-status" + (kind ? " " + kind : ""); }
}
function refreshSyncStatus() {
  if (!syncConfigured()) setSyncStatus("未設定同步");
  else if (!signedIn()) setSyncStatus("未登入同步");
  else if (syncState === "同步中" || syncState === "同步失敗") setSyncStatus(syncState, syncState === "同步失敗" ? "err" : "");
  else setSyncStatus("已同步", "ok");
}
function sbHeaders(extra) {
  const cfg = effectiveSyncCfg();
  /* 有 session token 就用 token 做 Authorization，就算 user_id 未填
     （magic link 回跳嗰陣 user_id 係空，要靠 token 先攞到 user 資料）；
     冇 session 先用 publishable key。 */
  const sessionToken = syncCfg.session && syncCfg.session.access_token;
  return Object.assign({
    "apikey": cfg.anonKey,
    "Authorization": "Bearer " + (sessionToken || cfg.anonKey),
    "Content-Type": "application/json"
  }, extra || {});
}
async function sbFetch(path, opts) {
  const res = await fetch(effectiveSyncCfg().url.replace(/\/$/, "") + path, opts);
  if (!res.ok) {
    let msg = "HTTP " + res.status;
    try { const j = await res.json(); msg = j.msg || j.message || j.error_description || msg; } catch (e) {}
    throw new Error(msg);
  }
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}
async function ensureFreshSession() {
  if (!signedIn()) return false;
  const exp = syncCfg.session.expires_at || 0;
  if (Date.now() / 1000 < exp - 60) return true;
  try {
    const data = await sbFetch("/auth/v1/token?grant_type=refresh_token", {
      method: "POST", headers: sbHeaders({ "Authorization": "Bearer " + effectiveSyncCfg().anonKey }),
      body: JSON.stringify({ refresh_token: syncCfg.session.refresh_token })
    });
    storeSession(data);
    return true;
  } catch (e) { return false; }
}
function storeSession(data) {
  if (!data || !data.access_token) return;
  syncCfg.session = {
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    expires_at: data.expires_at || (Math.floor(Date.now() / 1000) + (data.expires_in || 3600)),
    user_id: (data.user && data.user.id) || (syncCfg.session && syncCfg.session.user_id) || "",
    email: (data.user && data.user.email) || (syncCfg.session && syncCfg.session.email) || ""
  };
  saveSyncCfg();
}
async function fetchUser() {
  const sessionToken = syncCfg.session && syncCfg.session.access_token;
  if (!sessionToken) throw new Error("未有登入 session");
  const user = await sbFetch("/auth/v1/user", {
    headers: sbHeaders({ "Authorization": "Bearer " + sessionToken })
  });
  if (user && user.id) {
    syncCfg.session.user_id = user.id;
    syncCfg.session.email = user.email || syncCfg.session.email;
    saveSyncCfg();
  }
  return user;
}
let pushTimer = null;
function schedulePush() {
  if (!syncConfigured() || !signedIn()) return;
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => { pushState().catch(() => {}); }, 1500);
}
async function pushState() {
  if (!syncConfigured() || !signedIn()) return;
  if (!(await ensureFreshSession())) { setSyncStatus("同步失敗", "err"); return; }
  setSyncStatus("同步中");
  try {
    await sbFetch("/rest/v1/planner_state?on_conflict=user_id", {
      method: "POST",
      headers: sbHeaders({ "Prefer": "resolution=merge-duplicates,return=minimal" }),
      body: JSON.stringify({
        user_id: syncCfg.session.user_id,
        data: state,
        updated_at: state.updatedAt
      })
    });
    setSyncStatus("已同步", "ok");
  } catch (e) { setSyncStatus("同步失敗", "err"); throw e; }
}
async function pullState() {
  if (!syncConfigured() || !signedIn()) return;
  if (!(await ensureFreshSession())) { setSyncStatus("同步失敗", "err"); return; }
  setSyncStatus("同步中");
  try {
    const rows = await sbFetch(
      "/rest/v1/planner_state?select=data,updated_at&user_id=eq." + encodeURIComponent(syncCfg.session.user_id),
      { headers: sbHeaders() });
    if (rows && rows.length && rows[0].data) {
      const remote = rows[0].data;
      const remoteTime = new Date(remote.updatedAt || rows[0].updated_at || 0).getTime();
      const localTime = new Date(state.updatedAt || 0).getTime();
      if (remoteTime > localTime) {
        state = migrateState(remote);
        localStorage.setItem(LS_STATE, JSON.stringify(state));
        document.body.dataset.theme = state.theme || "lilac";
        render();
        toast("已同步最新資料");
      } else if (localTime > remoteTime) {
        await pushState();
        return;
      }
    } else {
      await pushState();
      return;
    }
    setSyncStatus("已同步", "ok");
  } catch (e) { setSyncStatus("同步失敗", "err"); }
}
/* 忘記密碼回跳（type=recovery）：已經用重設連結登入咗，彈窗俾用戶 set 新密碼。
   取消都唔緊要，會保留登入狀態照常同步，密碼維持不變。 */
function showRecoveryPasswordPrompt() {
  const old = document.getElementById("recoveryModal");
  if (old) old.remove();
  const box = document.createElement("div");
  box.id = "recoveryModal";
  box.className = "auth-modal-backdrop";
  box.innerHTML = `
    <div class="auth-modal" role="dialog" aria-modal="true" aria-label="重設密碼">
      <h3>🔑 重設密碼</h3>
      <p class="muted">你已經用重設連結登入咗。輸入新密碼，之後就可以用電郵加新密碼登入。</p>
      <label class="field"><span>新密碼（至少 6 個字）</span>
        <input type="password" id="recoveryPass" autocomplete="new-password"></label>
      <label class="field"><span>再輸入一次新密碼</span>
        <input type="password" id="recoveryPass2" autocomplete="new-password"></label>
      <div class="row">
        <button type="button" class="btn" id="recoverySave">儲存新密碼</button>
        <button type="button" class="btn ghost" id="recoveryCancel">取消，唔改密碼</button>
      </div>
    </div>`;
  document.body.appendChild(box);
  const close = () => box.remove();
  const finishLogin = async msg => {
    close();
    try { await fetchUser(); await pullState(); setSyncStatus("已同步", "ok"); }
    catch (e) { setSyncStatus("同步失敗", "err"); }
    refreshSyncStatus(); render(); toast(msg);
  };
  document.getElementById("recoveryCancel").addEventListener("click", () => finishLogin("已登入，密碼冇改"));
  document.getElementById("recoverySave").addEventListener("click", async () => {
    const pass = document.getElementById("recoveryPass").value;
    const pass2 = document.getElementById("recoveryPass2").value;
    if (!pass || pass.length < 6) { toast("新密碼至少要 6 個字"); return; }
    if (pass !== pass2) { toast("兩次輸入嘅新密碼唔一樣，請再檢查"); return; }
    try {
      await sbFetch("/auth/v1/user", {
        method: "PUT", headers: sbHeaders(),
        body: JSON.stringify({ password: pass })
      });
      await finishLogin("密碼已更新並登入");
    } catch (e) { toast("更新密碼失敗：" + e.message); }
  });
  document.getElementById("recoveryPass").focus();
}
/* 電郵連結回跳：網址 hash 入面會有 access_token（implicit flow；重設密碼連結
   會帶 type=recovery），或者 query 入面有 code（PKCE flow），出錯就 hash/query 有 error。 */
async function handleAuthRedirect() {
  const hashParams = new URLSearchParams(location.hash ? location.hash.slice(1) : "");
  const queryParams = new URLSearchParams(location.search || "");
  const cleanUrl = () => {
    queryParams.delete("code");
    const q = queryParams.toString();
    history.replaceState(null, "", location.pathname + (q ? "?" + q : ""));
  };
  const errDesc = hashParams.get("error_description") || queryParams.get("error_description")
    || hashParams.get("error") || queryParams.get("error");
  if (errDesc) {
    cleanUrl();
    toast("連結出錯：" + decodeURIComponent(errDesc.replace(/\+/g, " ")) + "。請喺設定頁用密碼登入，或者㩒「忘記密碼」再寄重設連結。");
    refreshSyncStatus();
    return;
  }
  const access = hashParams.get("access_token");
  if (access) {
    syncCfg.session = {
      access_token: access, refresh_token: hashParams.get("refresh_token") || "",
      expires_at: Math.floor(Date.now() / 1000) + Number(hashParams.get("expires_in") || 3600),
      user_id: "", email: ""
    };
    saveSyncCfg();
    cleanUrl();
    const isRecovery = hashParams.get("type") === "recovery" || queryParams.get("type") === "recovery";
    try {
      await fetchUser();            /* 用 session token 攞 user_id，填返先算登入 */
      if (isRecovery) {
        setSyncStatus("已同步", "ok");
        refreshSyncStatus();
        showRecoveryPasswordPrompt();   /* set 完新密碼／取消之後先 pull 同步 */
        return;
      }
      await pullState();
      setSyncStatus("已同步", "ok");
      toast("登入成功，資料已同步");
    } catch (e) {
      setSyncStatus("同步失敗", "err");
      toast("登入失敗：" + e.message + "。請喺設定頁用密碼登入，或者㩒「忘記密碼」再寄重設連結。");
    }
    refreshSyncStatus();
    return;
  }
  const code = queryParams.get("code");
  if (code) {
    cleanUrl();
    const verifier = localStorage.getItem("planner2027.codeVerifier")
      || localStorage.getItem("sb-code-verifier")
      || localStorage.getItem("supabase-code-verifier");
    if (!verifier) {
      toast("呢條連結要喺寄連結嗰部裝置開先得。請喺呢部機嘅設定頁用密碼登入，或者㩒「忘記密碼」再寄重設連結，喺呢部機開。");
      refreshSyncStatus();
      return;
    }
    try {
      const data = await sbFetch("/auth/v1/token?grant_type=pkce", {
        method: "POST",
        headers: sbHeaders({ "Authorization": "Bearer " + effectiveSyncCfg().anonKey }),
        body: JSON.stringify({ auth_code: code, code_verifier: verifier })
      });
      storeSession(data);
      if (!syncCfg.session.user_id) await fetchUser();
      await pullState();
      setSyncStatus("已同步", "ok");
      toast("登入成功，資料已同步");
    } catch (e) {
      setSyncStatus("同步失敗", "err");
      toast("登入失敗：" + e.message + "。請喺設定頁用密碼登入，或者㩒「忘記密碼」再寄重設連結。");
    }
    refreshSyncStatus();
  }
}

/* ---------- 設定 ---------- */
function viewSettings() {
  const email = (syncCfg.session && syncCfg.session.email) || "";
  app().innerHTML = `
    <h1 class="page-title serif">設定</h1>
    <p class="page-sub">封面顏色、備份同跨裝置同步</p>
    <section class="card"><h3>🎨 封面顏色</h3>
      <div class="theme-row" style="justify-content:flex-start">
        ${THEMES.map(t => `<button type="button" class="theme-btn ${state.theme === t.id ? "active" : ""}" data-theme="${t.id}">
          <span class="swatch" style="background:repeating-linear-gradient(90deg,${t.sw} 0 6px,#fff 6px 12px)"></span>${t.name}</button>`).join("")}
      </div>
    </section>
    <section class="card"><h3>🗂️ 分頁</h3>
      <p class="muted">新增自己嘅分頁（例如手工作品），或者隱藏唔想要嘅內置分區（閱讀／美食…），資料會保留。</p>
      <div class="row">
        <button type="button" class="btn ghost" id="settingsAddPage">＋ 新增分頁</button>
        <button type="button" class="btn ghost" id="settingsManagePages">管理分頁</button>
      </div>
    </section>
    <section class="card"><h3>💾 備份</h3>
      <p class="muted">匯出一個 JSON 檔案做備份，或者匯入之前嘅備份還原。匯入會覆蓋而家嘅資料。
      自己上載嘅貼紙圖片、自訂分頁嘅作品相片，同閱讀／觀影／美食／旅行／心願卡片嘅相片，都會一齊入備份檔，換機匯入返就齊晒。
      （Supabase 同步會同步分頁同記錄文字，但相片本身留喺部裝置，要用備份檔搬。）</p>
      <div class="row">
        <button type="button" class="btn ghost" id="exportBtn">匯出備份 JSON</button>
        <label class="btn ghost" style="cursor:pointer">匯入備份 JSON
          <input type="file" id="importFile" accept="application/json,.json" hidden>
        </label>
      </div>
    </section>
    <section class="card"><h3>☁️ 跨裝置同步（Supabase）</h3>
      ${hasDefaultSupabase()
        ? `<p class="muted"><strong>同步已內置，填電郵同密碼登入就得</strong>，唔使貼任何 key。
           每個人用自己電郵同密碼，記錄會分開儲存，睇唔到其他人嘅資料。
           唔記得密碼可以㩒「忘記密碼」寄重設連結（寄信有每小時限額，唔好短時間重複㩒）。
           唔登入都完全用到，資料只會存喺呢部裝置。</p>
           ${effectiveSyncCfg().source === "override"
             ? `<p class="muted">⚠️ 而家用緊你喺進階設定填嘅自己 Supabase 項目，唔係內置嗰個。
                想用返內置同步，開下面進階設定，清空兩格再儲存就得。</p>` : ""}
           <details class="advanced-sync">
             <summary>進階設定（用自己嘅 Supabase）</summary>
             <p class="muted">想用自己嘅 Supabase 項目，先跟 <strong>SUPABASE_SETUP.md</strong> 開項目，
             再將 Project URL 同 publishable key 貼入嚟儲存；兩個都留空儲存，就會回復用內置同步。
             publishable key 貼喺自己個 app 度係安全嘅，因為資料庫有 RLS 保護，冇登入嘅人睇唔到你嘅資料。</p>
             <label class="field"><span>Supabase Project URL</span>
               <input type="text" id="sbUrl" placeholder="https://xxxxxxxx.supabase.co" value="${esc(syncCfg.url || "")}" autocomplete="off"></label>
             <label class="field"><span>publishable key</span>
               <input type="text" id="sbKey" placeholder="sb_publishable_…" value="${esc(syncCfg.anonKey || "")}" autocomplete="off"></label>
             <p><button type="button" class="btn ghost" id="saveSb">儲存同步設定</button></p>
           </details>`
        : `<p class="muted">唔設定都完全用到，資料只會存喺呢部裝置。想手機同 iPad 同步，就跟
           <strong>SUPABASE_SETUP.md</strong> 開一個免費 Supabase 項目，再將下面兩樣嘢貼入嚟。
           publishable key 貼喺自己個 app 度係安全嘅，因為資料庫有 RLS 保護，冇登入嘅人睇唔到你嘅資料。</p>
           <label class="field"><span>Supabase Project URL</span>
             <input type="text" id="sbUrl" placeholder="https://xxxxxxxx.supabase.co" value="${esc(syncCfg.url || "")}" autocomplete="off"></label>
           <label class="field"><span>publishable key</span>
             <input type="text" id="sbKey" placeholder="sb_publishable_…" value="${esc(syncCfg.anonKey || "")}" autocomplete="off"></label>
           <p><button type="button" class="btn ghost" id="saveSb">儲存同步設定</button></p>`}
      ${signedIn()
        ? `<p>已登入${email ? "：" + esc(email) : ""}，狀態：<strong>${esc(syncState)}</strong></p>
           <div class="row">
             <button type="button" class="btn" id="syncNow">即刻同步</button>
             <button type="button" class="btn danger" id="signOut">登出同步</button>
           </div>`
        : `<label class="field"><span>電郵地址</span>
             <input type="email" id="sbEmail" placeholder="you@example.com" autocomplete="email"></label>
           <label class="field"><span>密碼</span>
             <input type="password" id="sbPass" autocomplete="current-password"></label>
           <div class="row">
             <button type="button" class="btn" id="passBtn">用密碼登入</button>
             <button type="button" class="btn ghost" id="signUpBtn">註冊新帳戶</button>
             <button type="button" class="btn ghost" id="forgotBtn">忘記密碼</button>
           </div>
           <p class="muted">每個人用自己電郵同密碼，唔記得密碼可以㩒「忘記密碼」寄重設連結
           （寄信有每小時限額，唔好短時間重複㩒）。
           ${hasDefaultSupabase() && effectiveSyncCfg().source === "default" ? "" :
             "記得喺 Supabase 後台將呢個 app 嘅網址加去 Redirect URLs（教學喺 SUPABASE_SETUP.md）。"}</p>`}
    </section>`;
  app().querySelectorAll("[data-theme]").forEach(b => b.addEventListener("click", () => {
    state.theme = b.dataset.theme; document.body.dataset.theme = state.theme; save(); render();
  }));
  document.getElementById("settingsAddPage").addEventListener("click", () => go("addPage"));
  document.getElementById("settingsManagePages").addEventListener("click", () => go("managePages"));
  document.getElementById("exportBtn").addEventListener("click", async () => {
    /* 備份檔包含自訂貼紙圖片（dataURL）；Supabase 同步就只同步 metadata 同位置，
       圖片留喺部裝置，換機要用呢個備份檔搬過去 */
    const backup = Object.assign({}, state, {
      customStickerImages: await exportCustomStickerImages(),
      customPageImages: await exportCustomPageImages()
    });
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "daily-planner-backup.json";
    a.click();
    URL.revokeObjectURL(a.href);
  });
  document.getElementById("importFile").addEventListener("change", e => {
    const file = e.target.files[0];
    if (!file) return;
    file.text().then(async text => {
      try {
        const parsed = JSON.parse(text);
        if (!parsed || typeof parsed !== "object" || !("version" in parsed)) throw new Error("格式唔啱");
        const images = parsed.customStickerImages || {};
        const pageImages = parsed.customPageImages || {};
        delete parsed.customStickerImages;
        delete parsed.customPageImages;
        state = migrateState(parsed);
        await importCustomStickerImages(images);
        await importCustomPageImages(pageImages);
        document.body.dataset.theme = state.theme || "lilac";
        save(); render(); toast("備份已匯入");
      } catch (err) { toast("匯入失敗：檔案格式唔啱"); }
    });
  });
  /* 讀進階設定兩格：兩個都留空 = 清除 override，回復內置預設（冇內置就係未設定）。
     如果實際用嘅 Supabase 項目變咗，舊項目嘅登入 session 唔再適用，要清走重新登入。 */
  const readSbInputs = () => {
    const before = effectiveSyncCfg();
    const url = document.getElementById("sbUrl").value.trim();
    const anonKey = document.getElementById("sbKey").value.trim();
    if (!url && !anonKey) { delete syncCfg.url; delete syncCfg.anonKey; }
    else { syncCfg.url = url; syncCfg.anonKey = anonKey; }
    const after = effectiveSyncCfg();
    const projectChanged = before.url !== after.url || before.anonKey !== after.anonKey;
    if (projectChanged && syncCfg.session) delete syncCfg.session;
    saveSyncCfg();
    return projectChanged;
  };
  document.getElementById("saveSb").addEventListener("click", () => {
    const wasSignedIn = signedIn();
    const projectChanged = readSbInputs();
    refreshSyncStatus();
    const src = effectiveSyncCfg().source;
    const partial = !!(syncCfg.url) !== !!(syncCfg.anonKey);
    if (partial) toast(src === "default" ? "請填齊 Project URL 同 anon key，而家仍然用內置同步" : "請填齊 Project URL 同 anon key");
    else if (projectChanged && wasSignedIn) { render(); toast("同步項目已更改，請重新登入"); }
    else if (src === "override") toast("同步設定已儲存（用自己嘅 Supabase）");
    else if (src === "default") toast("已回復內置同步，填電郵登入就得");
    else toast("請填 Project URL 同 anon key");
  });
  if (signedIn()) {
    document.getElementById("syncNow").addEventListener("click", async () => {
      await pullState(); render();
    });
    document.getElementById("signOut").addEventListener("click", () => {
      delete syncCfg.session; saveSyncCfg(); refreshSyncStatus(); render(); toast("已登出同步，本地資料保留");
    });
  } else {
    const needCfg = () => {
      readSbInputs();
      if (!syncConfigured()) { toast("先填 Project URL 同 anon key"); return false; }
      return true;
    };
    document.getElementById("forgotBtn").addEventListener("click", async () => {
      if (!needCfg()) return;
      const emailVal = document.getElementById("sbEmail").value.trim();
      if (!emailVal) { toast("請先填電郵地址，再㩒忘記密碼"); return; }
      try {
        await sbFetch("/auth/v1/recover?redirect_to=" + encodeURIComponent(location.origin + location.pathname), {
          method: "POST", headers: sbHeaders({ "Authorization": "Bearer " + effectiveSyncCfg().anonKey }),
          body: JSON.stringify({ email: emailVal })
        });
        toast("重設密碼連結已寄出，去電郵㩒啦（唔好短時間重複㩒，寄信有每小時限額）");
      } catch (e) {
        const rateLimited = /rate limit|too many/i.test(e.message || "");
        toast(rateLimited
          ? "寄信超出每小時限額，請等大約一個鐘再試，唔好重複㩒"
          : "寄唔到重設連結：" + e.message);
      }
    });
    const passwordFlow = async path => {
      if (!needCfg()) return;
      const emailVal = document.getElementById("sbEmail").value.trim();
      const pass = document.getElementById("sbPass").value;
      if (!emailVal || !pass) { toast("請填電郵同密碼"); return; }
      try {
        const data = await sbFetch(path, {
          method: "POST", headers: sbHeaders({ "Authorization": "Bearer " + effectiveSyncCfg().anonKey }),
          body: JSON.stringify({ email: emailVal, password: pass })
        });
        if (data && data.access_token) {
          storeSession(data);
          if (!syncCfg.session.user_id) await fetchUser();
          await pullState(); render(); toast("登入成功");
        } else {
          toast("註冊成功，請去電郵確認帳戶再登入");
        }
      } catch (e) { toast("登入失敗：" + e.message); }
    };
    document.getElementById("passBtn").addEventListener("click", () => passwordFlow("/auth/v1/token?grant_type=password"));
    document.getElementById("signUpBtn").addEventListener("click", () => passwordFlow("/auth/v1/signup?redirect_to=" + encodeURIComponent(location.origin + location.pathname)));
  }
}

/* ---------- 貼紙（手帳貼紙） ----------
   貼紙圖片喺 stickers/ 資料夾，目錄喺 stickers/manifest.json。
   每頁嘅貼紙位置存喺 state.stickers[pageKey]，跟住備份同 Supabase 同步一齊走。
   位置用百分比（x/y 相對頁面容器），唔同螢幕大細都唔會走位。 */
let stickerManifest = null;
let stickerManifestTried = false;      // {series:[{slug,name,count}], stickers:[{id,slug,file,w,h}]}
let stickerById = {};
let stickerMode = false;
let selectedStickerId = null;    // placement id
let pickerSeries = null;
let pickerShown = 72;
const PICKER_PAGE = 72;
const ROTATION_STEP = 15;        // 每㩒一次左轉/右轉轉 15 度
/* 角度永遠 snap 去 15 度倍數，normalize 做 0–345 */
function snapRotation(deg) {
  const snapped = Math.round((Number(deg) || 0) / ROTATION_STEP) * ROTATION_STEP;
  return ((snapped % 360) + 360) % 360;
}
/* 舊資料嘅角度先 snap 去最近 15 度，再行一步 */
function stepRotation(deg, dir) {
  return snapRotation(snapRotation(deg) + dir * ROTATION_STEP);
}

function stickerPageKey() {
  switch (view.name) {
    case "home": return "cover-" + curYear;
    case "year": return "year-" + curYear;
    case "annual": return "annual-" + curYear;
    case "month": return "month-" + curYear + "-" + pad(curMonth);
    case "week": return "week-" + curYear + "-" + pad(Math.min(curWeek, weeksInYear(curYear)));
    case "day": return "day-" + curDay;
    case "habits": return "habits-" + curYear + "-" + pad(curMonth);
    case "finance": return "finance-" + curYear + "-" + pad(curMonth);
    case "cards": return "cards-" + (view.section || "reading");
    case "notes": return "notes";
    case "custom": return view.pageId ? "custom-" + view.pageId : null;
    default: return null; // 設定／新增／管理分頁唔黐貼紙
  }
}
function pageStickers() {
  const key = stickerPageKey();
  if (!key) return [];
  if (!state.stickers[key]) state.stickers[key] = [];
  return state.stickers[key];
}
async function loadStickerManifest() {
  if (stickerManifest) return stickerManifest;
  const res = await fetch("stickers/manifest.json");
  stickerManifest = await res.json();
  stickerById = {};
  stickerManifest.stickers.forEach(s => { stickerById[s.id] = s; });
  if (!pickerSeries && stickerManifest.series.length) pickerSeries = stickerManifest.series[0].slug;
  return stickerManifest;
}
const MISSING_STICKER_SRC = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="160">' +
  '<rect x="4" y="4" width="232" height="152" rx="18" fill="#fffdf8" stroke="#d9c9a8" stroke-dasharray="8 6"/>' +
  '<text x="120" y="78" text-anchor="middle" font-size="22" fill="#9a8f80">貼紙圖片</text>' +
  '<text x="120" y="108" text-anchor="middle" font-size="22" fill="#9a8f80">喺另一部機</text></svg>');
function stickerImgSrc(stickerId) {
  if (String(stickerId).indexOf("custom-") === 0) {
    return customStickerUrls[stickerId] || MISSING_STICKER_SRC;
  }
  const s = stickerById[stickerId];
  return s ? "stickers/" + s.file : "";
}
function mountStickers() {
  const main = app();
  const old = main.querySelector(".sticker-layer");
  if (old) old.remove();
  updateStickerBar();
  const key = stickerPageKey();
  if (!key) return;
  const list = pageStickers();
  if (!list.length && !stickerMode) return;
  if (!stickerManifest && !stickerManifestTried) {
    stickerManifestTried = true;
    Promise.allSettled([loadStickerManifest(), loadCustomStickers()]).then(() => mountStickers());
    return;
  }
  const layer = document.createElement("div");
  layer.className = "sticker-layer" + (stickerMode ? " editing" : "");
  list.slice().sort((a, b) => (a.z || 0) - (b.z || 0)).forEach(pl => {
    const src = stickerImgSrc(pl.stickerId);
    if (!src) return;
    const img = document.createElement("img");
    img.src = src;
    img.alt = "貼紙";
    img.draggable = false;
    img.className = "sticker" + (stickerMode && pl.id === selectedStickerId ? " selected" : "");
    img.style.left = pl.x + "%";
    img.style.top = pl.y + "%";
    img.style.width = (18 * (pl.scale || 1)) + "%";
    img.style.zIndex = pl.z || 1;
    img.style.transform = "translate(-50%,-50%) rotate(" + snapRotation(pl.rotation) + "deg)";
    img.dataset.placement = pl.id;
    img.dataset.visualRotation = snapRotation(pl.rotation);
    if (stickerMode) attachStickerDrag(img, pl, layer);
    layer.appendChild(img);
  });
  main.appendChild(layer);
  updateStickerControls();
}
function attachStickerDrag(img, pl, layer) {
  img.addEventListener("pointerdown", e => {
    e.preventDefault();
    selectedStickerId = pl.id;
    layer.querySelectorAll(".sticker").forEach(el =>
      el.classList.toggle("selected", el.dataset.placement === pl.id));
    updateStickerControls();
    img.classList.add("dragging");   // 拖緊嗰陣停 transition，跟手啲
    const rect = app().getBoundingClientRect();
    const move = ev => {
      pl.x = Math.min(98, Math.max(2, ((ev.clientX - rect.left) / rect.width) * 100));
      pl.y = Math.min(99, Math.max(1, ((ev.clientY - rect.top) / rect.height) * 100));
      img.style.left = pl.x + "%";
      img.style.top = pl.y + "%";
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      img.classList.remove("dragging");
      save();
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  });
}
function selectedPlacement() {
  return pageStickers().find(p => p.id === selectedStickerId) || null;
}
function addSticker(stickerId) {
  const list = pageStickers();
  const n = list.length;
  const pl = {
    id: uid(), stickerId,
    x: 50 + ((n % 5) - 2) * 6,
    y: 28 + ((n % 4) * 7),
    scale: 1,
    rotation: [-15, 0, 0, 15][Math.floor(Math.random() * 4)],
    z: list.reduce((mx, p) => Math.max(mx, p.z || 0), 0) + 1
  };
  list.push(pl);
  selectedStickerId = pl.id;
  stickerMode = true;
  save();
  closeStickerPicker();
  mountStickers();
  toast("貼紙黐好啦，拖去你鍾意嘅位置啦");
}
function updateStickerBar() {
  const bar = document.getElementById("stickerBar");
  if (!bar) return;
  const canStick = !!stickerPageKey();
  bar.style.display = canStick ? "flex" : "none";
  const modeBtn = document.getElementById("stickerModeBtn");
  if (modeBtn) {
    modeBtn.textContent = stickerMode ? "完成貼紙" : "貼紙模式";
    modeBtn.classList.toggle("active", stickerMode);
  }
  updateStickerControls();
}
function updateStickerControls() {
  const ctl = document.getElementById("stickerControls");
  if (!ctl) return;
  const pl = selectedPlacement();
  const show = stickerMode && !!pl;
  ctl.style.display = show ? "flex" : "none";
}
function setStickerMode(on) {
  stickerMode = on;
  if (!on) selectedStickerId = null;
  mountStickers();
}
async function openStickerPicker() {
  const sheet = document.getElementById("stickerSheet");
  sheet.classList.add("open");
  document.getElementById("stickerGrid").innerHTML = '<p class="muted" style="padding:16px">載入貼紙中…</p>';
  try {
    await loadStickerManifest();
    renderStickerPicker();
  } catch (e) {
    document.getElementById("stickerGrid").innerHTML =
      '<p class="muted" style="padding:16px">貼紙載入唔到，請檢查網絡再試。</p>';
  }
}
function closeStickerPicker() {
  document.getElementById("stickerSheet").classList.remove("open");
}
function renderStickerPicker() {
  const series = allStickerSeries();
  if (!series.some(s => s.slug === pickerSeries)) pickerSeries = series.length ? series[0].slug : null;
  const tabs = document.getElementById("stickerTabs");
  tabs.innerHTML = series.map(s =>
    `<button type="button" data-series="${esc(s.slug)}" class="${s.slug === pickerSeries ? "active" : ""}">${esc(s.name)} <span class="cnt">${s.count}</span></button>`).join("");
  tabs.querySelectorAll("[data-series]").forEach(b => b.addEventListener("click", () => {
    pickerSeries = b.dataset.series; pickerShown = PICKER_PAGE; renderStickerPicker();
  }));
  const customItems = state.customStickers.filter(s => s.seriesSlug === pickerSeries);
  const builtinItems = stickerManifest ? stickerManifest.stickers.filter(s => s.slug === pickerSeries) : [];
  const shown = builtinItems.slice(0, pickerShown);
  const grid = document.getElementById("stickerGrid");
  grid.innerHTML =
    customItems.map(s =>
      `<div class="sticker-thumb" data-custom-sticker="${esc(s.id)}" role="button" tabindex="0" aria-label="黐呢張貼紙">
         <img src="${customStickerUrls[s.id] || MISSING_STICKER_SRC}" alt="" loading="lazy">
         <button type="button" class="thumb-del" data-custom-del="${esc(s.id)}" aria-label="刪除呢張自訂貼紙">✕</button>
       </div>`).join("") +
    shown.map(s =>
      `<button type="button" class="sticker-thumb" data-sticker="${s.id}" aria-label="黐呢張貼紙">
         <img src="stickers/${s.file}" alt="" loading="lazy" width="${s.w}" height="${s.h}">
       </button>`).join("") +
    (!customItems.length && !builtinItems.length
      ? '<p class="muted" style="grid-column:1/-1;padding:16px">呢個系列未有貼紙，㩒上面「＋ 加貼紙」上載啦。</p>' : "") +
    (builtinItems.length > pickerShown
      ? `<button type="button" class="btn ghost sticker-more" id="stickerMore">顯示更多（仲有 ${builtinItems.length - pickerShown} 張）</button>`
      : "");
  grid.querySelectorAll("[data-sticker]").forEach(b =>
    b.addEventListener("click", () => addSticker(b.dataset.sticker)));
  grid.querySelectorAll("[data-custom-sticker]").forEach(el => {
    el.addEventListener("click", e => {
      if (e.target.closest("[data-custom-del]")) return;
      addSticker(el.dataset.customSticker);
    });
    el.addEventListener("keydown", e => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); addSticker(el.dataset.customSticker); }
    });
  });
  grid.querySelectorAll("[data-custom-del]").forEach(b =>
    b.addEventListener("click", e => {
      e.stopPropagation();
      if (window.confirm("刪除呢張自訂貼紙？已經黐咗上頁嘅都會一齊消失。")) {
        deleteCustomSticker(b.dataset.customDel);
      }
    }));
  const more = document.getElementById("stickerMore");
  if (more) more.addEventListener("click", () => { pickerShown += PICKER_PAGE; renderStickerPicker(); });
}
/* ---------- 自訂貼紙：上載、去背、切件、分類 ----------
   圖片存 IndexedDB（唔塞爆 localStorage）；metadata（系列、尺寸）存 state，
   跟備份同 Supabase 同步走。備份 JSON 會連圖片一齊匯出；Supabase 同步
   只同步 metadata 同黐貼位置，圖片留喺部裝置（換機用備份檔搬）。 */
/*__PURE_START__*/
const BUILTIN_SERIES = [
  { slug: "planner-tools", name: "手帳小工具" },
  { slug: "happy-days", name: "幸福日常" },
  { slug: "daily-animals", name: "日常小動物" },
  { slug: "travel-journal", name: "旅行手帳" },
  { slug: "holiday-winter", name: "節日冬日" },
  { slug: "mood-faces", name: "心情表情" },
  { slug: "study-cheer", name: "學習打氣" }
];
/* 用檔名關鍵字估系列，估唔到就入「我的貼紙」 */
function suggestSeries(filename) {
  const n = String(filename || "").toLowerCase();
  const rules = [
    [/旅行|travel|trip|日本|japan|巴黎|paris|倫敦|london|濟州|jeju|越南|vietnam|美國|usa|america|機票|行李/, "travel-journal"],
    [/學習|study|溫書|考試|exam|school|讀書|功課|homework/, "study-cheer"],
    [/心情|mood|表情|face|emoji|開心|happy|sad/, "mood-faces"],
    [/聖誕|christmas|xmas|冬|winter|雪|snow|節日|holiday/, "holiday-winter"],
    [/熊|bear|貓|cat|兔|rabbit|bunny|狗|dog|倉鼠|hamster|動物|animal|花|flower/, "daily-animals"],
    [/標籤|label|工具|tool|膠帶|washi|tape|便簽|memo|框|frame|todo|待辦/, "planner-tools"],
    [/食物|food|蛋糕|cake|咖啡|coffee|日常|daily|幸福/, "happy-days"]
  ];
  for (const [re, slug] of rules) {
    if (re.test(n)) {
      const s = BUILTIN_SERIES.find(b => b.slug === slug);
      return { slug: s.slug, name: s.name };
    }
  }
  return { slug: "my-stickers", name: "我的貼紙" };
}
function colorDistance(data, i, rgb) {
  const dr = data[i] - rgb[0], dg = data[i + 1] - rgb[1], db = data[i + 2] - rgb[2];
  return Math.sqrt(dr * dr + dg * dg + db * db);
}
/* 邊框顏色調色盤：攞邊框像素分桶，拎最常見嗰幾隻色做背景色 */
function borderPalette(img) {
  const { data, width: w, height: h } = img;
  const buckets = new Map();
  const step = Math.max(1, Math.floor(Math.max(w, h) / 400));
  const add = (x, y) => {
    const i = (y * w + x) * 4;
    if (data[i + 3] < 16) return;
    const key = (data[i] >> 4) + "," + (data[i + 1] >> 4) + "," + (data[i + 2] >> 4);
    const b = buckets.get(key) || { n: 0, r: 0, g: 0, b: 0 };
    b.n++; b.r += data[i]; b.g += data[i + 1]; b.b += data[i + 2];
    buckets.set(key, b);
  };
  for (let x = 0; x < w; x += step) { add(x, 0); add(x, h - 1); }
  for (let y = 0; y < h; y += step) { add(0, y); add(w - 1, y); }
  return Array.from(buckets.values()).sort((a, b) => b.n - a.n).slice(0, 6)
    .map(b => [b.r / b.n, b.g / b.n, b.b / b.n]);
}
function hasTransparency(img) {
  const { data, width: w, height: h } = img;
  let transparent = 0, total = 0;
  const step = Math.max(1, Math.floor(Math.max(w, h) / 200));
  for (let y = 0; y < h; y += step) for (let x = 0; x < w; x += step) {
    total++;
    if (data[(y * w + x) * 4 + 3] < 200) transparent++;
  }
  return total > 0 && transparent / total > 0.02;
}
/* 去背：由邊緣 flood fill，只刪同背景色接近又連住邊緣嘅像素。
   白身圖案（例如白底白鳥、深色描邊）要特別小心，舊版強度太高，
   flood 會由描邊嘅淺色缺口漏入身體，食走描邊同細節，切出一堆白 blobs。
   新版三重保護：
   1. 近白背景用保守門檻（預設強度下 thr 約 24，舊版約 68）；
   2. 細節／描邊像素（離背景色夠遠）膨脹 2px 做屏障，封住描邊小缺口，
      flood 唔可以穿過屏障，身體入面嘅白色得以保留；
   3. flood 每行一步都唔可以跨越 sharp 顏色梯度（描邊邊位）。
   羽化亦唔會掂細節像素，描邊唔會俾減淡。tolerance 0–100。 */
function removeBackground(img, tolerance) {
  const w = img.width, h = img.height;
  const data = new Uint8ClampedArray(img.data);
  const palette = borderPalette(img);
  if (!palette.length) return { data, width: w, height: h };
  const tol = Math.max(0, Math.min(100, tolerance == null ? 40 : tolerance));
  const dom = palette[0];
  const domLum = 0.299 * dom[0] + 0.587 * dom[1] + 0.114 * dom[2];
  const domSat = Math.max(dom[0], dom[1], dom[2]) - Math.min(dom[0], dom[1], dom[2]);
  const nearWhite = domLum > 232 && domSat < 30;
  const thr = nearWhite ? 9 + tol * 0.34 : 16 + tol * 0.75;
  const detailThr = nearWhite ? Math.max(26, thr + 10) : Math.max(thr * 1.15, thr + 8);
  const stepThr = nearWhite ? 30 : 58;   /* 一步之內顏色跳變上限 */
  const dist = new Float32Array(w * h);
  for (let p = 0; p < w * h; p++) {
    let best = Infinity;
    for (const rgb of palette) best = Math.min(best, colorDistance(data, p * 4, rgb));
    dist[p] = best;
  }
  /* 細節屏障：描邊／彩色細節膨脹，封住缺口 */
  const barrier = new Uint8Array(w * h);
  for (let p = 0; p < w * h; p++) {
    if (data[p * 4 + 3] >= 16 && dist[p] > detailThr) barrier[p] = 1;
  }
  const dilateR = nearWhite ? 2 : 1;
  for (let iter = 0; iter < dilateR; iter++) {
    const prev = Uint8Array.from(barrier);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const p = y * w + x;
      if (prev[p]) continue;
      if ((x > 0 && prev[p - 1]) || (x < w - 1 && prev[p + 1]) ||
          (y > 0 && prev[p - w]) || (y < h - 1 && prev[p + w])) barrier[p] = 1;
    }
  }
  const isBgLike = p => data[p * 4 + 3] < 16 || dist[p] <= thr;
  const visited = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let qh = 0, qt = 0;
  const seed = p => {
    if (!visited[p] && !barrier[p] && isBgLike(p)) { visited[p] = 1; queue[qt++] = p; }
  };
  for (let x = 0; x < w; x++) { seed(x); seed((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { seed(y * w); seed(y * w + w - 1); }
  const stepOk = (p, q) => {
    if (data[q * 4 + 3] < 16) return true;
    const dr = data[p * 4] - data[q * 4];
    const dg = data[p * 4 + 1] - data[q * 4 + 1];
    const db = data[p * 4 + 2] - data[q * 4 + 2];
    return dr * dr + dg * dg + db * db <= stepThr * stepThr;
  };
  while (qh < qt) {
    const p = queue[qh++];
    const x = p % w, y = (p / w) | 0;
    const nb = [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1,
                y > 0 ? p - w : -1, y < h - 1 ? p + w : -1];
    for (const q of nb) {
      if (q >= 0 && !visited[q] && !barrier[q] && isBgLike(q) && stepOk(p, q)) {
        visited[q] = 1; queue[qt++] = q;
      }
    }
  }
  for (let p = 0; p < w * h; p++) {
    if (visited[p]) { data[p * 4 + 3] = 0; continue; }
    /* 羽化：貼住背景、顏色接近背景嘅邊位按距離減 alpha；
       細節像素（描邊／彩色位）完全唔掂，唔會食走描邊 */
    if (dist[p] > detailThr) continue;
    const x = p % w, y = (p / w) | 0;
    const nearBg = (x > 0 && visited[p - 1]) || (x < w - 1 && visited[p + 1]) ||
      (y > 0 && visited[p - w]) || (y < h - 1 && visited[p + w]);
    if (nearBg && dist[p] < thr * 1.7) {
      const f = Math.max(0.12, Math.min(1, (dist[p] - thr) / (thr * 0.7)));
      data[p * 4 + 3] = Math.round(data[p * 4 + 3] * f);
    }
  }
  return { data, width: w, height: h };
}
/* 手動筆刷（純函數，方便測試）：erase 減 alpha；restore 由原圖像素
   （orig 必須係真原圖裁切）按柔邊權重貼返，包括被自動去背食走嘅描邊。
   work／orig 係 {data,width,height}，cx/cy/r 係 work 座標。 */
function applyBrushToImageData(work, orig, cx, cy, r, tool) {
  const w = work.width, h = work.height;
  const x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(w - 1, Math.ceil(cx + r));
  const y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(h - 1, Math.ceil(cy + r));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
    if (d > r) continue;
    let f = d <= r * 0.55 ? 1 : 1 - (d - r * 0.55) / (r * 0.45);
    f = f * f * (3 - 2 * f);
    const i = (y * w + x) * 4;
    if (tool === "erase") {
      work.data[i + 3] = Math.round(work.data[i + 3] * (1 - f));
    } else if (tool === "restore" && orig) {
      const wa = work.data[i + 3] / 255, oa = orig.data[i + 3] / 255;
      const a = wa + (oa - wa) * f;
      if (a > 0) {
        for (let c = 0; c < 3; c++) {
          work.data[i + c] = Math.round(
            (work.data[i + c] * wa * (1 - f) + orig.data[i + c] * oa * f) / a);
        }
      }
      work.data[i + 3] = Math.round(a * 255);
    }
  }
  return work;
}
/* 切件：一個圖案 = 一張貼紙，預設切到好細。
   - 用較高 alpha 門檻搵組件，淡色羽化邊唔會將相鄰圖案黐埋一齊。
   - 唔再膨脹分組：只有「細碎件」（閃粉、散開嘅小部件，面積遠細過主圖案）
     先會歸入最近嘅主圖案；兩隻差唔多大嘅圖案就算好近都唔會合併。
   - fineness 0–100（切件細緻度滑桿）：0 = 切到最細，100 = 切大啲
     （容許合併距離愈大，去到高位連相近圖案都會合併，似舊行為）。
   回傳 {components:[{label,x,y,w,h,area}], labels}，labels 係每像素所屬組件，
   弱 alpha 邊位像素會歸去最近組件，裁切時唔會食走自己嘅邊。 */
function sliceComponents(img, fineness) {
  const w = img.width, h = img.height, data = img.data;
  const t = Math.max(0, Math.min(100, fineness == null ? 25 : fineness)) / 100;
  const strong = new Uint8Array(w * h);   /* 主體像素 */
  const weak = new Uint8Array(w * h);     /* 連羽化邊位 */
  for (let p = 0; p < w * h; p++) {
    const a = data[p * 4 + 3];
    if (a > 90) strong[p] = 1;
    if (a > 10) weak[p] = 1;
  }
  /* 8-連通組件（斜線筆劃唔會斷開） */
  const rawLabels = new Int32Array(w * h);
  const comps = [];
  const stack = new Int32Array(w * h);
  for (let start = 0; start < w * h; start++) {
    if (!strong[start] || rawLabels[start]) continue;
    const label = comps.length + 1;
    let sp = 0, area = 0, x0 = w, y0 = h, x1 = 0, y1 = 0, whiteCount = 0, detailCount = 0;
    stack[sp++] = start; rawLabels[start] = label;
    while (sp > 0) {
      const p = stack[--sp];
      const x = p % w, y = (p / w) | 0;
      area++;
      const ci = p * 4, cr = data[ci], cg = data[ci + 1], cb = data[ci + 2];
      if (cr > 242 && cg > 242 && cb > 242) whiteCount++;
      if (Math.max(cr, cg, cb) - Math.min(cr, cg, cb) > 20 ||
          0.299 * cr + 0.587 * cg + 0.114 * cb < 228) detailCount++;
      if (x < x0) x0 = x; if (x > x1) x1 = x;
      if (y < y0) y0 = y; if (y > y1) y1 = y;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const q = ny * w + nx;
        if (strong[q] && !rawLabels[q]) { rawLabels[q] = label; stack[sp++] = q; }
      }
    }
    comps.push({ label, x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1, area,
                 white: whiteCount, detail: detailCount });
  }
  if (!comps.length) return { components: [], labels: rawLabels };
  /* 合併規則 */
  const maxGap = Math.max(2, Math.round(Math.min(w, h) * 0.10));
  const gap = Math.round(Math.pow(t, 1.5) * maxGap);          /* 預設 t=.25 → 約 1% 邊長 */
  const mergeAny = t >= 0.7;                                   /* 切大啲先合併相近圖案 */
  const parent = comps.map((_, i) => i);
  const find = i => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
  const bboxGap = (a, b) => {
    const dx = Math.max(0, Math.max(a.x - (b.x + b.w - 1), b.x - (a.x + a.w - 1)));
    const dy = Math.max(0, Math.max(a.y - (b.y + b.h - 1), b.y - (a.y + a.h - 1)));
    return Math.hypot(dx, dy);
  };
  const isFragmentOf = (small, big) =>
    small.area <= big.area * 0.20 ||
    Math.max(small.w, small.h) <= Math.max(big.w, big.h) * 0.25;
  /* 按 x 排序掃描，避免 O(n^2) 爆炸 */
  const order = comps.map((_, i) => i).sort((a, b) => comps[a].x - comps[b].x);
  for (let oi = 0; oi < order.length; oi++) {
    const i = order[oi], a = comps[i];
    for (let oj = oi + 1; oj < order.length; oj++) {
      const j = order[oj], b = comps[j];
      if (b.x - (a.x + a.w) > gap) break;
      if (bboxGap(a, b) > gap) continue;
      const small = a.area <= b.area ? a : b, big = small === a ? b : a;
      if (mergeAny || isFragmentOf(small, big)) {
        const ri = find(i), rj = find(j);
        if (ri !== rj) parent[rj] = ri;
      }
    }
  }
  /* 彙總合併後組件 */
  const groups = new Map();
  comps.forEach((c, i) => {
    const r = find(i);
    let g = groups.get(r);
    if (!g) { g = { root: r, x0: c.x, y0: c.y, x1: c.x + c.w - 1, y1: c.y + c.h - 1, area: 0, white: 0, detail: 0 }; groups.set(r, g); }
    g.area += c.area; g.white += c.white; g.detail += c.detail;
    g.x0 = Math.min(g.x0, c.x); g.y0 = Math.min(g.y0, c.y);
    g.x1 = Math.max(g.x1, c.x + c.w - 1); g.y1 = Math.max(g.y1, c.y + c.h - 1);
  });
  const minArea = Math.max(18, w * h * (0.00010 + t * 0.0005));
  const kept = Array.from(groups.values())
    .map(g => ({ root: g.root, x: g.x0, y: g.y0, w: g.x1 - g.x0 + 1, h: g.y1 - g.y0 + 1,
                 area: g.area, white: g.white, detail: g.detail }))
    .filter(c => c.area >= minArea && c.w >= 6 && c.h >= 6)
    /* 垃圾過濾：幾乎全白又冇描邊／細節嘅白 blob（白身圖案被食剩嘅殘骸）、
       極幼長條同稀疏碎片都唔好當貼紙，唔好爆到成百粒 */
    .filter(c => !(c.white / c.area > 0.965 && c.detail / c.area < 0.012))
    .filter(c => !((c.w >= c.h * 14 || c.h >= c.w * 14) && c.area / (c.w * c.h) < 0.35))
    .filter(c => !(c.area / (c.w * c.h) < 0.045 && c.area < w * h * 0.002))
    .filter(c => !(c.w > w * 0.92 && c.h > h * 0.92))
    .filter(c => !(c.w > w * 0.85 && c.h < h * 0.07 && c.y < h * 0.08))
    .filter(c => !(c.w > w * 0.85 && c.h < h * 0.07 && c.y > h * 0.9))
    .sort((a, b) => (Math.abs(a.y - b.y) > Math.min(a.h, b.h) / 2 ? a.y - b.y : a.x - b.x))
    .slice(0, 160);
  /* 細碎件（未夠 minArea）如果貼近保留組件，歸埋入去（閃粉唔會唔見） */
  const keptRoots = new Set(kept.map(c => c.root));
  const rootToKept = new Map();
  kept.forEach((c, idx) => { c.label = idx + 1; rootToKept.set(c.root, c); });
  const attachGap = Math.max(gap, Math.round(Math.min(w, h) * 0.02));
  for (const g of groups.values()) {
    if (keptRoots.has(g.root)) continue;
    const gc = { x: g.x0, y: g.y0, w: g.x1 - g.x0 + 1, h: g.y1 - g.y0 + 1, area: g.area };
    if (gc.area >= minArea * 4) continue;   /* 唔係碎件，係被過濾嘅嘢，唔好黐返 */
    if (g.white / Math.max(1, g.area) > 0.965 && g.detail / Math.max(1, g.area) < 0.012) continue;
    let best = null, bestD = Infinity;
    for (const c of kept) {
      const d = bboxGap(gc, c);
      if (d < bestD) { bestD = d; best = c; }
    }
    if (best && bestD <= attachGap) {
      rootToKept.set(g.root, best);
      const right = Math.max(best.x + best.w, gc.x + gc.w);
      const bottom = Math.max(best.y + best.h, gc.y + gc.h);
      best.x = Math.min(best.x, gc.x); best.y = Math.min(best.y, gc.y);
      best.w = right - best.x;
      best.h = bottom - best.y;
    }
  }
  /* 每像素標籤：主體像素跟組件，弱 alpha 邊位用 BFS 歸去最近組件 */
  const labels = new Int32Array(w * h);
  const queue = new Int32Array(w * h);
  let qh = 0, qt = 0;
  for (let p = 0; p < w * h; p++) {
    if (!strong[p]) continue;
    const c = rootToKept.get(find(rawLabels[p] - 1));
    if (c) { labels[p] = c.label; queue[qt++] = p; }
  }
  while (qh < qt) {
    const p = queue[qh++];
    const x = p % w, y = (p / w) | 0;
    const nb = [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1];
    for (const q of nb) {
      if (q >= 0 && weak[q] && !labels[q]) { labels[q] = labels[p]; queue[qt++] = q; }
    }
  }
  kept.forEach(c => { delete c.root; delete c.white; delete c.detail; });
  return { components: kept, labels };
}
/*__PURE_END__*/

/* IndexedDB：存自訂貼紙圖片 dataURL */
const customStickerUrls = {};   // id -> dataURL
const pagePhotoUrls = {};       // 自訂分頁作品相片 photo-<entryId> -> dataURL（同一個 IndexedDB）
let stickerDbPromise = null;
function openStickerDb() {
  if (!stickerDbPromise) {
    stickerDbPromise = new Promise((resolve, reject) => {
      if (!window.indexedDB) { reject(new Error("no indexeddb")); return; }
      const req = indexedDB.open("daily-planner-stickers", 1);
      req.onupgradeneeded = () => req.result.createObjectStore("images");
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return stickerDbPromise;
}
function idbRequest(mode, fn) {
  return openStickerDb().then(db => new Promise((resolve, reject) => {
    const tx = db.transaction("images", mode);
    const req = fn(tx.objectStore("images"));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  }));
}
async function loadCustomStickers() {
  try {
    const db = await openStickerDb();
    const entries = await new Promise((resolve, reject) => {
      const store = db.transaction("images", "readonly").objectStore("images");
      const keysReq = store.getAllKeys(), valsReq = store.getAll();
      let keys, vals, done = 0;
      const finish = () => { if (++done === 2) resolve(keys.map((k, i) => [k, vals[i]])); };
      keysReq.onsuccess = () => { keys = keysReq.result; finish(); };
      valsReq.onsuccess = () => { vals = valsReq.result; finish(); };
      keysReq.onerror = valsReq.onerror = () => reject(keysReq.error || valsReq.error);
    });
    entries.forEach(([id, url]) => {
      if (String(id).indexOf("photo-") === 0) pagePhotoUrls[id] = url;
      else customStickerUrls[id] = url;
    });
  } catch (e) { /* IndexedDB 用唔到就當冇自訂貼紙 */ }
  if (view.name === "custom" || view.name === "cards") render(); else mountStickers();
}
async function exportCustomStickerImages() {
  const out = {};
  for (const s of state.customStickers) {
    if (customStickerUrls[s.id]) out[s.id] = customStickerUrls[s.id];
  }
  return out;
}
async function importCustomStickerImages(images) {
  for (const [id, url] of Object.entries(images || {})) {
    if (typeof url !== "string" || url.indexOf("data:image/") !== 0) continue;
    customStickerUrls[id] = url;
    try { await idbRequest("readwrite", store => store.put(url, id)); } catch (e) {}
  }
}
async function exportCustomPageImages() {
  /* 自訂分頁作品相片 + 內置卡片區（閱讀／觀影／美食／旅行／心願）相片，一齊入備份 */
  const out = {};
  (state.customPages || []).forEach(pg => pg.entries.forEach(e => {
    if (e.photoId && pagePhotoUrls[e.photoId]) out[e.photoId] = pagePhotoUrls[e.photoId];
  }));
  CARD_SECTION_IDS.forEach(id => (state.cards[id] || []).forEach(c => {
    if (c.photoId && pagePhotoUrls[c.photoId]) out[c.photoId] = pagePhotoUrls[c.photoId];
  }));
  return out;
}
async function importCustomPageImages(images) {
  for (const [id, url] of Object.entries(images || {})) {
    if (typeof url !== "string" || url.indexOf("data:image/") !== 0) continue;
    pagePhotoUrls[id] = url;
    try { await idbRequest("readwrite", store => store.put(url, id)); } catch (e) {}
  }
}
function customSeriesList() {
  const list = state.customSeries.slice();
  if (state.customStickers.some(s => s.seriesSlug === "my-stickers") &&
      !list.some(s => s.slug === "my-stickers")) {
    list.push({ slug: "my-stickers", name: "我的貼紙" });
  }
  return list;
}
function allStickerSeries() {
  const builtin = (stickerManifest ? stickerManifest.series : BUILTIN_SERIES.map(s => ({ ...s, count: 0 })))
    .map(s => ({ slug: s.slug, name: s.name, count: s.count || 0 }));
  const bySlug = {};
  builtin.forEach(s => { bySlug[s.slug] = s; });
  state.customStickers.forEach(s => {
    if (bySlug[s.seriesSlug]) bySlug[s.seriesSlug].count++;
  });
  customSeriesList().forEach(s => {
    if (!bySlug[s.slug]) {
      bySlug[s.slug] = { slug: s.slug, name: s.name,
        count: state.customStickers.filter(c => c.seriesSlug === s.slug).length };
      builtin.push(bySlug[s.slug]);
    }
  });
  return builtin;
}
function ensureCustomSeries(slug, name) {
  if (BUILTIN_SERIES.some(s => s.slug === slug) || slug === "my-stickers") return;
  if (!state.customSeries.some(s => s.slug === slug)) {
    state.customSeries.push({ slug, name });
  }
}
async function deleteCustomSticker(id) {
  state.customStickers = state.customStickers.filter(s => s.id !== id);
  Object.keys(state.stickers).forEach(k => {
    state.stickers[k] = state.stickers[k].filter(p => p.stickerId !== id);
  });
  delete customStickerUrls[id];
  try { await idbRequest("readwrite", store => store.delete(id)); } catch (e) {}
  save(); renderStickerPicker(); mountStickers();
  toast("貼紙已刪除");
}

/* 上載流程 */
let pendingImports = [];   // [{name, canvas, beforeUrl, hasAlpha, seriesSlug, newSeries, slices:[{canvas,url,w,h,checked}]}]
let importDebounce = null;
function canvasFromImageSource(src, maxSide) {
  const scale = Math.min(1, maxSide / Math.max(src.width, src.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(src.width * scale));
  canvas.height = Math.max(1, Math.round(src.height * scale));
  canvas.getContext("2d").drawImage(src, 0, 0, canvas.width, canvas.height);
  return canvas;
}
async function decodeImageFile(file) {
  if (window.createImageBitmap) {
    try { return await createImageBitmap(file); } catch (e) { /* fall through */ }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    await new Promise((resolve, reject) => {
      img.onload = resolve; img.onerror = reject; img.src = url;
    });
    return img;
  } finally { setTimeout(() => URL.revokeObjectURL(url), 4000); }
}
async function handleStickerFiles(fileList) {
  const files = Array.from(fileList || []).filter(f => /^image\//.test(f.type));
  if (!files.length) { toast("請揀圖片檔案（PNG／JPG）"); return; }
  toast("處理緊貼紙…");
  for (const file of files) {
    try {
      const src = await decodeImageFile(file);
      const canvas = canvasFromImageSource(src, 1400);
      const ctx = canvas.getContext("2d");
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const suggested = suggestSeries(file.name);
      pendingImports.push({
        name: file.name, canvas,
        beforeUrl: canvas.toDataURL("image/png"),
        hasAlpha: hasTransparency(imgData),
        seriesSlug: suggested.slug, newSeries: "", slices: []
      });
    } catch (e) { toast("有張圖讀唔到：" + file.name); }
  }
  if (!pendingImports.length) return;
  document.getElementById("stickerImport").hidden = false;
  document.getElementById("stickerTabs").style.display = "none";
  document.getElementById("stickerGrid").style.display = "none";
  processPendingImports();
}
function processPendingImports() {
  const tolerance = Number(document.getElementById("stickerTolerance").value);
  const fineness = Number(document.getElementById("stickerFineness").value);
  const keepOriginal = document.getElementById("stickerKeepOriginal").checked;
  pendingImports.forEach(item => {
    const prevChecked = item.slices.map(s => s.checked);
    const w = item.canvas.width, h = item.canvas.height;
    const srcData = item.canvas.getContext("2d").getImageData(0, 0, w, h);
    const processed = (keepOriginal || item.hasAlpha)
      ? { data: new Uint8ClampedArray(srcData.data), width: w, height: h }
      : removeBackground(srcData, tolerance);
    const { components, labels } = sliceComponents(processed, fineness);
    const full = document.createElement("canvas");
    full.width = w; full.height = h;
    full.getContext("2d").putImageData(new ImageData(processed.data, w, h), 0, 0);
    const comps = components.length ? components : [{ label: 0, x: 0, y: 0, w, h }];
    item.slices = comps.map((c, idx) => {
      const pad = 18;   /* 留大啲邊：被去背食走嘅描邊喺原圖裁切入面仲還原得到 */
      const x0 = Math.max(0, c.x - pad), y0 = Math.max(0, c.y - pad);
      const cw = Math.min(w - x0, c.w + pad * 2), ch = Math.min(h - y0, c.h + pad * 2);
      const crop = document.createElement("canvas");
      crop.width = cw; crop.height = ch;
      const cctx = crop.getContext("2d");
      cctx.drawImage(full, x0, y0, cw, ch, 0, 0, cw, ch);
      if (c.label) {
        /* 抹走鄰近貼紙嘅碎片：只保留自己組件嘅像素 */
        const d = cctx.getImageData(0, 0, cw, ch);
        for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
          if (labels[(y0 + y) * w + (x0 + x)] !== c.label) d.data[(y * cw + x) * 4 + 3] = 0;
        }
        cctx.putImageData(d, 0, 0);
      }
      const preview = canvasFromImageSource(crop, 320);
      /* 真原圖裁切（未去背、未遮罩），還原筆刷同「全部還原」用呢張 */
      const origCanvas = document.createElement("canvas");
      origCanvas.width = cw; origCanvas.height = ch;
      origCanvas.getContext("2d").drawImage(item.canvas, x0, y0, cw, ch, 0, 0, cw, ch);
      return { canvas: crop, origCanvas, url: preview.toDataURL("image/png"), w: cw, h: ch,
               srcX: x0, srcY: y0, area: c.area || cw * ch, edited: false,
               checked: prevChecked[idx] !== false };
    });
    /* 切到太多粒多數係碎片：預設只剔最大嗰 60 粒，其餘要自己剔返 */
    if (item.slices.length > 60 && !prevChecked.length) {
      const byArea = item.slices.slice().sort((a, b) => b.area - a.area);
      const keep = new Set(byArea.slice(0, 60));
      item.slices.forEach(sl => { sl.checked = keep.has(sl); });
    }
  });
  renderPendingImports();
}
function seriesOptionsHtml(selectedSlug) {
  const opts = BUILTIN_SERIES.concat([{ slug: "my-stickers", name: "我的貼紙" }], customSeriesList()
    .filter(s => s.slug !== "my-stickers"));
  const seen = new Set();
  return opts.filter(s => !seen.has(s.slug) && seen.add(s.slug)).map(s =>
    `<option value="${esc(s.slug)}" data-name="${esc(s.name)}" ${s.slug === selectedSlug ? "selected" : ""}>${esc(s.name)}</option>`).join("");
}
function renderPendingImports() {
  const list = document.getElementById("stickerImportList");
  list.innerHTML = pendingImports.map((item, i) => `
    <div class="import-file">
      <div class="import-file-head">
        <div class="import-before"><img src="${item.beforeUrl}" alt=""><div>原圖</div></div>
        <div class="import-file-meta">
          <div class="fname">${esc(item.name)}</div>
          <label>放入系列
            <select data-import-series="${i}">${seriesOptionsHtml(item.seriesSlug)}</select>
          </label>
          <input type="text" data-import-newseries="${i}" value="${esc(item.newSeries)}"
            placeholder="或者打新系列名（例如：貓貓日常）">
          <div class="muted">切到 ${item.slices.length} 張貼紙${item.hasAlpha ? "（原圖已有透明底）" : ""}</div>
          ${item.slices.length > 60 ? `<div class="import-warn">⚠️ 切到好多粒（${item.slices.length} 粒），入面可能有碎片；預設只剔咗最大嗰 60 粒。可以推「切大啲」、降低去背強度，或者逐粒取消剔選唔要嘅。</div>` : ""}
        </div>
      </div>
      <div class="import-slices">
        ${item.slices.map((s, j) => `
          <div class="import-slice">
            <input type="checkbox" data-import-check="${i}:${j}" ${s.checked ? "checked" : ""}
              aria-label="保留呢張貼紙">
            <button type="button" class="import-zoom" data-import-zoom="${i}:${j}"
              aria-label="放大睇去背效果同仔細去背">
              <img src="${s.url}" alt="貼紙預覽" loading="lazy">
              <span class="import-zoom-tag">🔍 放大／仔細去背${s.edited ? " ✓已修" : ""}</span>
            </button>
          </div>`).join("")}
      </div>
    </div>`).join("");
  list.querySelectorAll("[data-import-series]").forEach(sel =>
    sel.addEventListener("change", () => { pendingImports[Number(sel.dataset.importSeries)].seriesSlug = sel.value; }));
  list.querySelectorAll("[data-import-newseries]").forEach(inp =>
    inp.addEventListener("input", () => { pendingImports[Number(inp.dataset.importNewseries)].newSeries = inp.value; }));
  list.querySelectorAll("[data-import-zoom]").forEach(btn =>
    btn.addEventListener("click", () => {
      const [i, j] = btn.dataset.importZoom.split(":").map(Number);
      openStickerRefine(i, j);
    }));
  list.querySelectorAll("[data-import-check]").forEach(box =>
    box.addEventListener("change", () => {
      const [i, j] = box.dataset.importCheck.split(":").map(Number);
      pendingImports[i].slices[j].checked = box.checked;
    }));
}
function closeStickerImport() {
  pendingImports = [];
  document.getElementById("stickerImport").hidden = true;
  document.getElementById("stickerTabs").style.display = "";
  document.getElementById("stickerGrid").style.display = "";
  document.getElementById("stickerFileInput").value = "";
}
async function savePendingImports() {
  let saved = 0, firstSlug = null;
  for (const item of pendingImports) {
    let slug = item.seriesSlug, name = "";
    const newName = (item.newSeries || "").trim();
    if (newName) {
      name = newName;
      slug = "custom-" + newName.replace(/\s+/g, "-").toLowerCase() + "-" + uid().slice(-4);
      ensureCustomSeries(slug, name);
    } else {
      const found = BUILTIN_SERIES.concat([{ slug: "my-stickers", name: "我的貼紙" }], customSeriesList())
        .find(s => s.slug === slug);
      name = found ? found.name : "我的貼紙";
    }
    for (const slice of item.slices) {
      if (!slice.checked) continue;
      const small = canvasFromImageSource(slice.canvas, 640);
      const dataUrl = small.toDataURL("image/png");
      const id = "custom-" + uid();
      state.customStickers.push({ id, name: item.name, seriesSlug: slug, seriesName: name,
        w: small.width, h: small.height, createdAt: new Date().toISOString() });
      customStickerUrls[id] = dataUrl;
      try { await idbRequest("readwrite", store => store.put(dataUrl, id)); } catch (e) {}
      saved++;
      if (!firstSlug) firstSlug = slug;
    }
  }
  if (!saved) { toast("冇剔選任何貼紙"); return; }
  save();
  closeStickerImport();
  pickerSeries = firstSlug; pickerShown = PICKER_PAGE;
  renderStickerPicker();
  toast("已加入 " + saved + " 張貼紙，去貼紙簿黐啦");
}
function initStickerUpload() {
  const input = document.getElementById("stickerFileInput");
  input.addEventListener("change", () => handleStickerFiles(input.files));
  const panel = document.getElementById("stickerSheetPanel");
  const zone = document.getElementById("stickerUpload");
  ["dragenter", "dragover"].forEach(ev => panel.addEventListener(ev, e => {
    e.preventDefault(); zone.classList.add("drag-over");
  }));
  ["dragleave", "drop"].forEach(ev => panel.addEventListener(ev, e => {
    e.preventDefault(); zone.classList.remove("drag-over");
  }));
  panel.addEventListener("drop", e => handleStickerFiles(e.dataTransfer && e.dataTransfer.files));
  const reprocess = () => {
    clearTimeout(importDebounce);
    importDebounce = setTimeout(() => { if (pendingImports.length) processPendingImports(); }, 250);
  };
  document.getElementById("stickerTolerance").addEventListener("input", reprocess);
  document.getElementById("stickerFineness").addEventListener("input", reprocess);
  initStickerRefine();
  document.getElementById("stickerKeepOriginal").addEventListener("change", reprocess);
  document.getElementById("stickerImportCancel").addEventListener("click", closeStickerImport);
  document.getElementById("stickerImportSave").addEventListener("click", savePendingImports);
}

/* ---------- 放大檢視 + 手動仔細去背 ----------
   㩒切件預覽 → 全屏放大（格仔底、縮放/移位、原圖⇄去背後），
   再㩒「仔細去背」用擦走/還原筆刷逐位修邊，復原/重做，
   或者用唔同強度重新自動去背。完成後寫返入預覽嗰張貼紙。 */
let refine = null;   /* {itemIdx, sliceIdx, orig, work, zoom, panX, panY, tool, brush,
                        showOrig, editing, undo:[], redo:[], pointers:Map, stroke} */
function cloneCanvas(src) {
  const c = document.createElement("canvas");
  c.width = src.width; c.height = src.height;
  c.getContext("2d").drawImage(src, 0, 0);
  return c;
}
function openStickerRefine(itemIdx, sliceIdx) {
  const item = pendingImports[itemIdx];
  const slice = item && item.slices[sliceIdx];
  if (!slice) return;
  /* 原圖對照／還原來源：用切件時保留嘅真原圖裁切（未去背、未遮罩，
     連被食走嘅描邊都喺入面）；冇就即場喺原版圖裁返 */
  let orig;
  if (slice.origCanvas && slice.origCanvas.width === slice.canvas.width &&
      slice.origCanvas.height === slice.canvas.height) {
    orig = cloneCanvas(slice.origCanvas);
  } else {
    orig = document.createElement("canvas");
    orig.width = slice.canvas.width; orig.height = slice.canvas.height;
    orig.getContext("2d").drawImage(item.canvas, slice.srcX || 0, slice.srcY || 0,
      orig.width, orig.height, 0, 0, orig.width, orig.height);
  }
  refine = {
    itemIdx, sliceIdx, orig, work: cloneCanvas(slice.canvas),
    zoom: 1, panX: 0, panY: 0, tool: "erase",
    brush: Number(document.getElementById("refineBrush").value) || 36,
    showOrig: false, editing: false, undo: [], redo: [],
    pointers: new Map(), stroke: null, pinch: null, cursor: null
  };
  document.getElementById("refineTitle").textContent = "放大睇去背效果";
  document.getElementById("refineTools").hidden = true;
  document.getElementById("refineEditBtn").hidden = false;
  document.getElementById("refineToggleOrig").textContent = "睇原圖";
  document.getElementById("refineTolerance").value =
    document.getElementById("stickerTolerance").value;
  document.getElementById("stickerRefine").hidden = false;
  requestAnimationFrame(() => { refineFit(); });
}
function closeStickerRefine() {
  refine = null;
  document.getElementById("stickerRefine").hidden = true;
}
function refineStageSize() {
  const stage = document.getElementById("refineStage");
  return { w: stage.clientWidth, h: stage.clientHeight };
}
function refineFit() {
  if (!refine) return;
  const { w, h } = refineStageSize();
  refine.zoom = Math.min(w / refine.work.width, h / refine.work.height) * 0.92;
  refine.panX = (w - refine.work.width * refine.zoom) / 2;
  refine.panY = (h - refine.work.height * refine.zoom) / 2;
  drawRefine();
}
function refineSetZoom(factor, cx, cy) {
  if (!refine) return;
  const { w, h } = refineStageSize();
  cx = cx == null ? w / 2 : cx; cy = cy == null ? h / 2 : cy;
  const next = Math.max(0.05, Math.min(12, refine.zoom * factor));
  const k = next / refine.zoom;
  refine.panX = cx - (cx - refine.panX) * k;
  refine.panY = cy - (cy - refine.panY) * k;
  refine.zoom = next;
  drawRefine();
}
function drawRefine() {
  if (!refine) return;
  const canvas = document.getElementById("refineCanvas");
  const { w, h } = refineStageSize();
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    canvas.style.width = w + "px"; canvas.style.height = h + "px";
  }
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  ctx.imageSmoothingEnabled = refine.zoom < 2;
  const src = refine.showOrig ? refine.orig : refine.work;
  ctx.drawImage(src, refine.panX, refine.panY,
    src.width * refine.zoom, src.height * refine.zoom);
  /* 貼紙邊界框，方便睇有冇殘邊 */
  ctx.strokeStyle = "rgba(176,90,74,.55)";
  ctx.setLineDash([6, 5]); ctx.lineWidth = 1.5;
  ctx.strokeRect(refine.panX, refine.panY, src.width * refine.zoom, src.height * refine.zoom);
  ctx.setLineDash([]);
  if (refine.editing && refine.cursor && refine.tool !== "move") {
    ctx.strokeStyle = refine.tool === "erase" ? "#b05a4a" : "#4a7ab0";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(refine.cursor.x, refine.cursor.y, refine.brush * refine.zoom / 2, 0, Math.PI * 2);
    ctx.stroke();
  }
  document.getElementById("refineZoomLabel").textContent =
    Math.round(refine.zoom * 100) + "%";
  document.getElementById("refineUndo").disabled = !refine.undo.length;
  document.getElementById("refineRedo").disabled = !refine.redo.length;
}
function refinePushUndo() {
  refine.undo.push(cloneCanvas(refine.work));
  if (refine.undo.length > 24) refine.undo.shift();
  refine.redo = [];
}
/* 筆刷印章：擦走減 alpha；還原由真原圖裁切貼返像素（描邊都還原得到） */
function refineStamp(imgX, imgY) {
  const r = Math.max(1, refine.brush / 2);
  const x0 = Math.max(0, Math.floor(imgX - r)), y0 = Math.max(0, Math.floor(imgY - r));
  const x1 = Math.min(refine.work.width, Math.ceil(imgX + r));
  const y1 = Math.min(refine.work.height, Math.ceil(imgY + r));
  if (x1 <= x0 || y1 <= y0) return;
  const wctx = refine.work.getContext("2d");
  const workData = wctx.getImageData(x0, y0, x1 - x0, y1 - y0);
  const origData = refine.tool === "restore"
    ? refine.orig.getContext("2d").getImageData(x0, y0, x1 - x0, y1 - y0) : null;
  applyBrushToImageData(
    { data: workData.data, width: workData.width, height: workData.height },
    origData ? { data: origData.data, width: origData.width, height: origData.height } : null,
    imgX - x0, imgY - y0, r, refine.tool);
  wctx.putImageData(workData, x0, y0);
}
function refineStrokeTo(imgX, imgY) {
  const last = refine.stroke;
  if (last) {
    const dist = Math.hypot(imgX - last.x, imgY - last.y);
    const step = Math.max(1, refine.brush / 5);
    for (let d = step; d < dist; d += step) {
      refineStamp(last.x + (imgX - last.x) * d / dist, last.y + (imgY - last.y) * d / dist);
    }
  }
  refineStamp(imgX, imgY);
  refine.stroke = { x: imgX, y: imgY };
}
function initStickerRefine() {
  const canvas = document.getElementById("refineCanvas");
  const toStage = e => {
    const rect = canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };
  const toImage = p => ({
    x: (p.x - refine.panX) / refine.zoom,
    y: (p.y - refine.panY) / refine.zoom
  });
  canvas.addEventListener("pointerdown", e => {
    if (!refine) return;
    canvas.setPointerCapture(e.pointerId);
    const p = toStage(e);
    refine.pointers.set(e.pointerId, p);
    if (refine.pointers.size === 2) {
      const pts = Array.from(refine.pointers.values());
      refine.pinch = { dist: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y),
                       mid: { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 } };
      refine.stroke = null;   /* 雙指縮放唔好畫 */
      return;
    }
    refine.cursor = p;
    if (refine.editing && refine.tool !== "move" && !refine.showOrig) {
      refinePushUndo();
      const ip = toImage(p);
      refine.stroke = null;
      refineStrokeTo(ip.x, ip.y);
      drawRefine();
    } else {
      refine.stroke = { pan: true, x: p.x, y: p.y };
    }
  });
  canvas.addEventListener("pointermove", e => {
    if (!refine || !refine.pointers.has(e.pointerId)) {
      if (refine) { refine.cursor = toStage(e); drawRefine(); }
      return;
    }
    const p = toStage(e);
    refine.pointers.set(e.pointerId, p);
    refine.cursor = p;
    if (refine.pointers.size === 2 && refine.pinch) {
      const pts = Array.from(refine.pointers.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      const mid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
      refine.panX += mid.x - refine.pinch.mid.x;
      refine.panY += mid.y - refine.pinch.mid.y;
      if (refine.pinch.dist > 0) refineSetZoom(dist / refine.pinch.dist, mid.x, mid.y);
      refine.pinch = { dist, mid };
      drawRefine();
      return;
    }
    if (!refine.stroke) { drawRefine(); return; }
    if (refine.stroke.pan) {
      refine.panX += p.x - refine.stroke.x;
      refine.panY += p.y - refine.stroke.y;
      refine.stroke = { pan: true, x: p.x, y: p.y };
    } else {
      const ip = toImage(p);
      refineStrokeTo(ip.x, ip.y);
    }
    drawRefine();
  });
  const endPointer = e => {
    if (!refine) return;
    refine.pointers.delete(e.pointerId);
    if (refine.pointers.size < 2) refine.pinch = null;
    if (!refine.pointers.size) refine.stroke = null;
    drawRefine();
  };
  canvas.addEventListener("pointerup", endPointer);
  canvas.addEventListener("pointercancel", endPointer);
  canvas.addEventListener("wheel", e => {
    if (!refine) return;
    e.preventDefault();
    const p = toStage(e);
    refineSetZoom(e.deltaY < 0 ? 1.12 : 1 / 1.12, p.x, p.y);
  }, { passive: false });

  document.getElementById("refineClose").addEventListener("click", closeStickerRefine);
  document.getElementById("refineCancel").addEventListener("click", closeStickerRefine);
  document.getElementById("refineZoomIn").addEventListener("click", () => refineSetZoom(1.35));
  document.getElementById("refineZoomOut").addEventListener("click", () => refineSetZoom(1 / 1.35));
  document.getElementById("refineFit").addEventListener("click", refineFit);
  document.getElementById("refineToggleOrig").addEventListener("click", e => {
    if (!refine) return;
    refine.showOrig = !refine.showOrig;
    e.currentTarget.textContent = refine.showOrig ? "睇去背後" : "睇原圖";
    drawRefine();
  });
  document.getElementById("refineEditBtn").addEventListener("click", () => {
    if (!refine) return;
    refine.editing = true; refine.showOrig = false;
    document.getElementById("refineToggleOrig").textContent = "睇原圖";
    document.getElementById("refineTools").hidden = false;
    document.getElementById("refineEditBtn").hidden = true;
    document.getElementById("refineTitle").textContent = "仔細去背";
    document.getElementById("refineHint").textContent =
      "擦走：抹走多餘背景；還原：貼返原圖像素；移動：拖動畫面。雙指可以縮放。";
    drawRefine();
  });
  document.querySelectorAll("[data-refine-tool]").forEach(btn =>
    btn.addEventListener("click", () => {
      if (!refine) return;
      refine.tool = btn.dataset.refineTool;
      document.querySelectorAll("[data-refine-tool]").forEach(b =>
        b.classList.toggle("active", b === btn));
      drawRefine();
    }));
  document.getElementById("refineBrush").addEventListener("input", e => {
    if (refine) { refine.brush = Number(e.target.value); drawRefine(); }
  });
  document.getElementById("refineUndo").addEventListener("click", () => {
    if (!refine || !refine.undo.length) return;
    refine.redo.push(cloneCanvas(refine.work));
    refine.work = refine.undo.pop();
    drawRefine();
  });
  document.getElementById("refineRedo").addEventListener("click", () => {
    if (!refine || !refine.redo.length) return;
    refine.undo.push(cloneCanvas(refine.work));
    refine.work = refine.redo.pop();
    drawRefine();
  });
  document.getElementById("refineAuto").addEventListener("click", () => {
    if (!refine) return;
    refinePushUndo();
    const tol = Number(document.getElementById("refineTolerance").value);
    const src = refine.orig.getContext("2d")
      .getImageData(0, 0, refine.orig.width, refine.orig.height);
    const out = removeBackground(src, tol);
    const c = document.createElement("canvas");
    c.width = out.width; c.height = out.height;
    c.getContext("2d").putImageData(new ImageData(out.data, out.width, out.height), 0, 0);
    refine.work = c;
    refine.showOrig = false;
    document.getElementById("refineToggleOrig").textContent = "睇原圖";
    drawRefine();
    toast("已重新自動去背，唔啱可以復原");
  });
  document.getElementById("refineResetAll").addEventListener("click", () => {
    if (!refine) return;
    refinePushUndo();
    refine.work = cloneCanvas(refine.orig);   /* 全部還原 = 返去真原圖裁切 */
    refine.showOrig = false;
    document.getElementById("refineToggleOrig").textContent = "睇原圖";
    drawRefine();
    toast("已全部還原做原圖，唔啱可以復原");
  });
  document.getElementById("refineDone").addEventListener("click", () => {
    if (!refine) return;
    const item = pendingImports[refine.itemIdx];
    const slice = item && item.slices[refine.sliceIdx];
    if (slice) {
      slice.canvas = cloneCanvas(refine.work);
      slice.w = slice.canvas.width; slice.h = slice.canvas.height;
      slice.url = canvasFromImageSource(slice.canvas, 320).toDataURL("image/png");
      slice.checked = true; slice.edited = true;
    }
    closeStickerRefine();
    renderPendingImports();
    toast("貼紙已更新");
  });
  window.addEventListener("resize", () => { if (refine) drawRefine(); });
}

function initStickerUI() {
  document.getElementById("stickerOpenBtn").addEventListener("click", openStickerPicker);
  document.getElementById("stickerCloseBtn").addEventListener("click", closeStickerPicker);
  document.getElementById("stickerSheetBackdrop").addEventListener("click", closeStickerPicker);
  document.getElementById("stickerModeBtn").addEventListener("click", () => setStickerMode(!stickerMode));
  const act = fn => () => {
    const pl = selectedPlacement();
    if (!pl) return;
    fn(pl);
    save(); mountStickers();
  };
  document.getElementById("stickerSmaller").addEventListener("click",
    act(pl => { pl.scale = Math.max(0.3, (pl.scale || 1) - 0.15); }));
  document.getElementById("stickerBigger").addEventListener("click",
    act(pl => { pl.scale = Math.min(3, (pl.scale || 1) + 0.15); }));
  /* 旋轉唔重新 mount 成層貼紙，直接改現有元素嘅 transform，
     CSS transition 先會順滑咁轉過去新角度（每步 15 度） */
  const rotate = dir => () => {
    const pl = selectedPlacement();
    if (!pl) return;
    pl.rotation = stepRotation(pl.rotation, dir);
    save();
    const img = app().querySelector('.sticker[data-placement="' + pl.id + '"]');
    if (img) {
      /* 顯示角度連續行（345°→360°），唔會倒轉大半圈；存低嘅角度照樣 normalize */
      const visual = (Number(img.dataset.visualRotation) || 0) + dir * ROTATION_STEP;
      img.dataset.visualRotation = visual;
      img.style.transform = "translate(-50%,-50%) rotate(" + visual + "deg)";
      updateStickerControls();
    } else {
      mountStickers();
    }
  };
  document.getElementById("stickerRotL").addEventListener("click", rotate(-1));
  document.getElementById("stickerRotR").addEventListener("click", rotate(1));
  document.getElementById("stickerFront").addEventListener("click",
    act(pl => { pl.z = pageStickers().reduce((mx, p) => Math.max(mx, p.z || 0), 0) + 1; }));
  document.getElementById("stickerDelete").addEventListener("click", () => {
    const key = stickerPageKey();
    if (!key || !selectedStickerId) return;
    state.stickers[key] = pageStickers().filter(p => p.id !== selectedStickerId);
    selectedStickerId = null;
    save(); mountStickers();
  });
}

/* ---------- 年份切換 ---------- */
function updateYearBar() {
  const sel = document.getElementById("yearSel");
  if (!sel) return;
  const years = [];
  for (let y = 2027; y <= Math.max(2035, curYear + 2); y++) years.push(y);
  sel.innerHTML = years.map(y =>
    `<option value="${y}" ${y === curYear ? "selected" : ""}>${y} 年</option>`).join("");
  document.getElementById("brand").innerHTML = curYear + " <span>Daily Planner</span>";
  document.title = curYear + " Daily Planner";
  const foot = document.getElementById("foot");
  if (foot) foot.textContent = curYear + " Daily Planner · 資料會自動儲存喺呢部裝置";
}
function initYearBar() {
  document.getElementById("yearPrev").addEventListener("click", () => setYear(curYear - 1));
  document.getElementById("yearNext").addEventListener("click", () => setYear(curYear + 1));
  document.getElementById("yearSel").addEventListener("change", e => setYear(Number(e.target.value)));
}

/* ---------- 渲染 / 啟動 ---------- */
function render() {
  document.body.dataset.theme = state.theme || "lilac";
  renderNav();
  updateYearBar();
  refreshSyncStatus();
  switch (view.name) {
    case "year": viewYear(); break;
    case "annual": viewAnnual(); break;
    case "month": viewMonth(); break;
    case "week": viewWeek(); break;
    case "day": viewDay(); break;
    case "events": viewEvents(); break;
    case "habits": viewHabits(); break;
    case "finance": viewFinance(); break;
    case "cards": viewCards(view.section); break;
    case "notes": viewNotes(); break;
    case "custom": viewCustomPage(view.pageId); break;
    case "addPage": viewAddPage(); break;
    case "managePages": viewManagePages(); break;
    case "settings": viewSettings(); break;
    default: viewHome();
  }
  mountStickers();
}
document.getElementById("brand").addEventListener("click", () => go("home"));
initYearBar();
initStickerUI();
initStickerUpload();
render();
loadCustomStickers();
handleAuthRedirect().then(() => { refreshSyncStatus(); if (signedIn()) pullState(); });
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  });
}
