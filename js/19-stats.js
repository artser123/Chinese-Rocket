"use strict";

/* ================= สถิติการเล่น (เฉพาะแอป APK; ?statsPreview=1 สำหรับทดสอบบน localhost) =================
   ส่วนที่ 1 — ตัวเก็บสถิติ (ทำงานทุกที่ที่ STATS_ON เปิด):
   - switchScreen() (js/03-helpers.js) เรียก statsOnScreen(el) ทุกครั้งที่เปลี่ยนหน้าจอ → รู้ว่าตอนนี้อยู่โหมดไหน
     (ST_SCREEN_MODE: id ของ .screen → โหมด; หน้าตั้งค่า/จบเกม/หน้าแรกไม่นับ) และนับ "ครั้งที่เข้าเล่น" เมื่อเข้าโหมด
   - หน้าต่างถามอาจารย์ AI (#aiPanel อยู่นอก .screen) นับเป็นโหมด aichat เมื่อเปิดจากหน้าแรก
   - เวลาเล่น = เวลาที่แอปมองเห็นอยู่ ตัดช่วงที่ไม่แตะเลยเกิน ST_IDLE_MS ออก (เปิดค้างไว้เฉย ๆ ไม่นับ)
     ยกเว้นโหมดเสียง (ST_AUDIO: ฝึกฟัง / พอดแคสต์ / บทอ่าน / ดูแฟลชการ์ด) นับตามสถานะ "กำลังเล่นเสียงจริง"
     ทั้งตอนจอเปิดและตอนล็อกจอ (ช่วงซ่อนนับไม่เกิน ST_HIDDEN_CAP ต่อรอบ เผื่อ WebView ถูกแช่แข็ง)
   - localStorage cr_stats_v1 = { v, first, d: {YYYY-MM-DD: {t: {mode: วินาที}, n: {mode: ครั้ง}}},
       all: {mode: {t, n, last}}, h: [24 ช่อง วินาทีตามชั่วโมงของวัน], played, streak, best, lastPlayed }
     เก็บรายวันแค่ ST_KEEP_DAYS วันล่าสุด (ยอดรวม all/h/วันติดต่อกันสะสมไว้แยก) → ขนาดไม่โตไม่จำกัด
   ส่วนที่ 2 — หน้าจอ #stats: การ์ดสรุป, กราฟแท่งเวลารายวัน (ซ้อนสีตามเกม), โดนัทสัดส่วนเวลา,
   ปฏิทิน 12 สัปดาห์, ช่วงเวลาที่เล่นบ่อย, รายเกม (เวลา/ครั้ง/คะแนนสูงสุดจาก cr_best_…), ภารกิจประจำวัน
   กราฟวาดเป็น SVG เอง (แอป offline ไม่ใช้ไลบรารี CDN) */

const STATS_ON = !!window.CR_OFFLINE_APP ||
  (/[?&]statsPreview=1\b/.test(location.search) && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname));
const ST_KEY = "cr_stats_v1";
const ST_KEEP_DAYS = 120;          // เก็บรายละเอียดรายวันย้อนหลัง
const ST_IDLE_MS = 5 * 60e3;       // ไม่แตะจอเกินนี้ (และไม่ได้เล่นเสียง) = หยุดนับ
const ST_TICK_MS = 15e3;           // รอบสะสมเวลา + บันทึก
const ST_HIDDEN_CAP = 5 * 60e3;    // เพดานต่อรอบตอนแอปถูกซ่อน (โหมดเสียง)
const ST_PLAYED_SEC = 60;          // เล่นรวม ≥ 1 นาทีในวันนั้น = นับเป็น "วันที่เล่น"

const ST_SCREEN_MODE = {
  game: "meteor", quiz: "vocab", sentQuiz: "sentencequiz", sent: "sentence", fill: "fillblank",
  zombie: "zombie", race: "race", matching: "matching", bomb: "bomb", dict: "dict", speak: "speak", listen: "listen",
  podcast: "podcast", reader: "reader", copy: "copy", trace: "trace", vocaboverview: "vocaboverview",
  flashcards: "flashcards", flashview: "flashview", dialogue: "dialogue",
};
// โหมดเสียง: นับเวลาตามสถานะกำลังเล่นจริง (ตัวแปรเป็น let ของไฟล์อื่น — อ่านตรง ๆ ได้เพราะแชร์ global scope)
const ST_AUDIO = {
  listen: () => !!(lis && lis.playing),
  podcast: () => !!(podcastState && podWantPlay),
  reader: () => !!(readerState && readerWantPlay),
  flashview: () => !!(fv && fv.playing),
};

let stData = null;
let stDirty = false;
let stMode = null;           // โหมดที่กำลังนับอยู่ (null = ไม่นับ)
let stLast = Date.now();     // จุดเริ่มของช่วงที่ยังไม่ได้สะสม
let stInput = Date.now();    // แตะ/กดปุ่มครั้งล่าสุด
let stWasHidden = document.hidden;

const stDayKey = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
function stDayShift(key, delta) {
  const [y, m, d] = key.split("-").map(Number);
  return stDayKey(new Date(y, m - 1, d + delta));
}

function stLoad() {
  if (stData) return stData;
  let s = null;
  try { s = JSON.parse(localStorage.getItem(ST_KEY) || "null"); } catch (e) { s = null; }
  if (!s || s.v !== 1 || typeof s.d !== "object") {
    s = { v: 1, first: stDayKey(), d: {}, all: {}, h: new Array(24).fill(0), played: 0, streak: 0, best: 0, lastPlayed: "" };
  }
  if (!Array.isArray(s.h) || s.h.length !== 24) s.h = new Array(24).fill(0);
  s.all = s.all || {};
  stData = s;
  return s;
}

function stSave() {
  if (!stDirty || !stData) return;
  const cut = stDayShift(stDayKey(), -(ST_KEEP_DAYS - 1));
  Object.keys(stData.d).forEach((k) => { if (k < cut) delete stData.d[k]; });
  try { localStorage.setItem(ST_KEY, JSON.stringify(stData)); stDirty = false; } catch (e) {}
}

const stR1 = (x) => Math.round(x * 10) / 10;
function stDayRec(s, key) {
  return s.d[key] || (s.d[key] = { t: {}, n: {} });
}
const stDayTotal = (rec) => rec ? Object.values(rec.t).reduce((a, b) => a + b, 0) : 0;

function stAddTime(mode, sec, now) {
  if (!mode || sec <= 0) return;
  const s = stLoad();
  const d = new Date(now);
  const key = stDayKey(d);
  const rec = stDayRec(s, key);
  const before = stDayTotal(rec);
  rec.t[mode] = stR1((rec.t[mode] || 0) + sec);
  const a = s.all[mode] || (s.all[mode] = { t: 0, n: 0, last: "" });
  a.t = stR1(a.t + sec);
  a.last = key;
  s.h[d.getHours()] = stR1(s.h[d.getHours()] + sec);
  // วันนี้เพิ่งเล่นครบ 1 นาที → นับเป็นวันที่เล่น + ต่อวันติดต่อกัน
  if (before < ST_PLAYED_SEC && before + sec >= ST_PLAYED_SEC && s.lastPlayed !== key) {
    s.streak = s.lastPlayed === stDayShift(key, -1) ? (s.streak || 0) + 1 : 1;
    s.lastPlayed = key;
    s.played = (s.played || 0) + 1;
    s.best = Math.max(s.best || 0, s.streak);
  }
  stDirty = true;
}

function stAddSession(mode) {
  const s = stLoad();
  const key = stDayKey();
  const rec = stDayRec(s, key);
  rec.n[mode] = (rec.n[mode] || 0) + 1;
  const a = s.all[mode] || (s.all[mode] = { t: 0, n: 0, last: "" });
  a.n += 1;
  a.last = key;
  stDirty = true;
}

// สะสมเวลาของช่วง stLast → now ให้โหมดปัจจุบัน ตามกติกาด้านบน
function stAccrue(now = Date.now()) {
  const from = stLast;
  stLast = now;
  const dt = now - from;
  if (!stMode || dt <= 0) return;
  const audio = ST_AUDIO[stMode] ? ST_AUDIO[stMode]() : false;
  let ms;
  if (stWasHidden) ms = audio ? Math.min(dt, ST_HIDDEN_CAP) : 0;
  else if (audio) ms = dt;
  else ms = Math.max(0, Math.min(now, stInput + ST_IDLE_MS) - from);
  if (ms > 0) stAddTime(stMode, ms / 1000, now);
}

function stSetMode(mode) {
  if (!STATS_ON) return;
  const now = Date.now();
  stAccrue(now);
  stInput = now;
  if (mode && mode !== stMode) stAddSession(mode);
  stMode = mode || null;
  stSave();
}

// เรียกจาก switchScreen() (js/03-helpers.js)
function statsOnScreen(el) {
  if (!STATS_ON || !el) return;
  let mode = ST_SCREEN_MODE[el.id] || null;
  if (!mode && el === menuEl && !$("aiPanel").hidden && aiCtx && aiCtx.mode === "chat") mode = "aichat";
  stSetMode(mode);
}

if (STATS_ON) {
  const bump = () => { stInput = Date.now(); };
  ["pointerdown", "keydown", "wheel", "touchstart"].forEach((t) =>
    document.addEventListener(t, bump, { capture: true, passive: true }));
  document.addEventListener("visibilitychange", () => {
    const now = Date.now();
    stAccrue(now);              // ช่วงที่ผ่านมาใช้สถานะเดิม (มองเห็น/ซ่อน)
    stWasHidden = document.hidden;
    if (!document.hidden) stInput = now;
    stSave();
    if (!document.hidden && $("stats").classList.contains("active")) statsRender();
  });
  window.addEventListener("pagehide", () => { stAccrue(); stSave(); });
  setInterval(() => { stAccrue(); stSave(); }, ST_TICK_MS);
  // ถามอาจารย์ AI จากหน้าแรก = โหมด aichat (ใช้ observer เพราะ #aiPanel ไม่ใช่ .screen)
  new MutationObserver(() => {
    const open = !$("aiPanel").hidden;
    if (open && menuEl.classList.contains("active") && aiCtx && aiCtx.mode === "chat") stSetMode("aichat");
    else if (!open && stMode === "aichat") stSetMode(null);
  }).observe($("aiPanel"), { attributes: true, attributeFilter: ["hidden"] });
}

/* ================= หน้าจอสถิติ ================= */

// ชื่อ/ไอคอน/สีของแต่ละโหมดอ่านจากการ์ดในหน้าแรก (ชื่อเดียวกัน สี --c เดียวกัน)
const stModeInfoCache = {};
function stModeInfo(mode) {
  if (stModeInfoCache[mode]) return stModeInfoCache[mode];
  const card = document.querySelector(`.card[data-mode="${mode}"]`);
  const name = card ? card.querySelector(".card-title").textContent.trim() : mode;
  const c = card ? getComputedStyle(card).getPropertyValue("--c").trim() : "160, 170, 220";
  return (stModeInfoCache[mode] = { name, icon: `icons/modes/${mode}.webp`, c: c || "160, 170, 220" });
}

const stEsc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]));

function stFmtDur(sec, short) {
  sec = Math.round(sec || 0);
  if (sec < 60) return sec > 0 ? (short ? "<1น." : "< 1 นาที") : (short ? "0" : "0 นาที");
  const m = Math.round(sec / 60);
  if (m < 60) return short ? `${m}น.` : `${m} นาที`;
  const h = Math.floor(m / 60), r = m % 60;
  if (short) return r ? `${h}ชม.${r}` : `${h}ชม.`;
  return r ? `${h} ชม. ${r} นาที` : `${h} ชม.`;
}

const ST_DOW = ["อา", "จ", "อ", "พ", "พฤ", "ศ", "ส"];
const ST_MONTH = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
function stDateLabel(key, withDow) {
  const [y, m, d] = key.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  return `${withDow ? ST_DOW[dt.getDay()] + " " : ""}${d} ${ST_MONTH[m - 1]}`;
}
function stAgo(key) {
  if (!key) return "";
  const today = stDayKey();
  if (key === today) return "วันนี้";
  if (key === stDayShift(today, -1)) return "เมื่อวาน";
  const toDate = (k) => { const [y, m, d] = k.split("-").map(Number); return new Date(y, m - 1, d); };
  const days = Math.round((toDate(today) - toDate(key)) / 864e5);
  return days > 0 && days < 60 ? `${days} วันก่อน` : stDateLabel(key);
}

/* ---------- คะแนนสูงสุดจากคีย์ cr_best_… ที่มีอยู่แล้ว ---------- */
const ST_DIFF_TH = { easy: "ง่าย", medium: "ปานกลาง", hard: "ยาก" };
const ST_BEST_RULES = [
  [/^(.*)_quiz_(pinyin|thai)$/, "vocab", (m) => m[2] === "pinyin" ? "เลือกพินอิน" : "เลือกคำแปลไทย"],
  [/^(.*)_sentencequiz_(zh|th)$/, "sentencequiz", (m) => m[2] === "zh" ? "จีน → ไทย" : "ไทย → จีน"],
  [/^(.*)_sent$/, "sentence", () => ""],
  [/^(.*)_fill$/, "fillblank", () => ""],
  [/^(.*)_zombie_(easy|medium|hard)_(\d+)(_write)?$/, "zombie", (m) => ST_DIFF_TH[m[2]] + (m[4] ? " • เขียนคำ" : "")],
  [/^(.*)_race_(easy|medium|hard)(_inf)?$/, "race", (m) => ST_DIFF_TH[m[2]] + (m[3] ? " • ไม่จำกัดชีวิต" : "")],
  [/^(.*)_matching_(easy|medium|hard)_(\w+)_(\w+)$/, "matching", (m) => `${ST_DIFF_TH[m[2]]} • ${m[3] === "pinyin" ? "พินอิน" : "ไทย"}`],
  [/^(.*)_bomb_(easy|medium|hard)$/, "bomb", (m) => ST_DIFF_TH[m[2]]],
  [/^(.*)_speak$/, "speak", () => ""],
  [/^(.*)_trace$/, "trace", () => ""],
  [/^(.*)_(easy|medium|hard)(_write)?$/, "meteor", (m) => ST_DIFF_TH[m[2]] + (m[3] ? " • เขียนคำ" : "")],
];

function stLevelLabel(raw) {
  if (/^hsk/.test(raw)) {
    return raw.slice(3).split("+").map((x) => x === "all" ? "HSK ทั้งหมด" : `HSK ${x}`).join(" + ");
  }
  const cat = Object.keys(CATEGORIES).find((id) => raw.startsWith(id + "_"));
  if (!cat) return raw;
  const c = CATEGORIES[cat];
  const short = (c.name || cat).replace(/\s*\(.*$/, "");
  const lv = raw.slice(cat.length + 1);
  if (lv === "all") return short;
  const subs = lv.split("+").map((id) => {
    const l = (c.levels || []).find((x) => x.id === id);
    return l ? l.label.replace(/\s*\(.*\)\s*$/, "") : id;
  });
  return `${short} • ${subs.join(" + ")}`;
}

function stBestScores() {
  const out = {};
  const add = (mode, score, ctx) => {
    const o = out[mode] || (out[mode] = { best: -1, ctx: "", count: 0 });
    o.count++;
    if (score > o.best) { o.best = score; o.ctx = ctx; }
  };
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (!k || !k.startsWith("cr_best_")) continue;
    const v = +localStorage.getItem(k);
    if (!(v > 0)) continue;
    const rest = k.slice(8);
    if (rest.startsWith("flashcards_")) {
      const ids = rest.slice(11);
      add("flashcards", v, ids === "all" ? "ทุกหมวด" : `${ids.split("+").length} หมวด`);
      continue;
    }
    for (const [re, mode, fn] of ST_BEST_RULES) {
      const m = rest.match(re);
      if (!m) continue;
      const extra = fn(m);
      add(mode, v, stLevelLabel(m[1]) + (extra ? ` • ${extra}` : ""));
      break;
    }
  }
  return out;
}

/* ---------- รวมข้อมูลตามช่วงที่เลือก ---------- */
let stRange = localStorage.getItem("cr_stats_range") || "7";
if (!["7", "30", "all"].includes(stRange)) stRange = "7";
let stSelDay = "";

function stDaysBack(n) {
  const today = stDayKey();
  const out = [];
  for (let i = n - 1; i >= 0; i--) out.push(stDayShift(today, -i));
  return out;
}

function stAggregate(range) {
  const s = stLoad();
  const t = {}, n = {};
  if (range === "all") {
    Object.entries(s.all).forEach(([m, a]) => { t[m] = a.t || 0; n[m] = a.n || 0; });
  } else {
    stDaysBack(+range).forEach((k) => {
      const rec = s.d[k];
      if (!rec) return;
      Object.entries(rec.t).forEach(([m, v]) => { t[m] = (t[m] || 0) + v; });
      Object.entries(rec.n).forEach(([m, v]) => { n[m] = (n[m] || 0) + v; });
    });
  }
  return { t, n };
}

/* ---------- กราฟ (SVG) ---------- */
function stNiceMax(v) {
  // หาร 4 ลงตัวทุกค่า (เส้นตาราง 4 ช่อง) ให้ตัวเลขแกนเป็นจำนวนเต็ม
  const steps = [4, 8, 12, 20, 40, 60, 80, 120, 160, 240, 360, 480, 600, 720];
  return steps.find((x) => x >= v) || Math.ceil(v / 120) * 120;
}

// เวลาเล่นรายวัน — แท่งซ้อนสีตามเกม แตะแท่งเพื่อดูรายละเอียดวันนั้น
function stBarChart(days, width) {
  const s = stLoad();
  const H = 190, padL = 34, padB = 26, padT = 18, padR = 6;
  const W = Math.max(280, width);
  const mins = days.map((k) => stDayTotal(s.d[k]) / 60);
  const max = stNiceMax(Math.max(...mins, 1));
  const ih = H - padT - padB, iw = W - padL - padR;
  const slot = iw / days.length;
  const bw = Math.max(3, Math.min(34, slot * 0.68));
  const today = stDayKey();
  let g = "";
  for (let i = 0; i <= 4; i++) {
    const v = max * i / 4, y = padT + ih - ih * i / 4;
    g += `<line x1="${padL}" x2="${W - padR}" y1="${y}" y2="${y}" class="st-grid"/>` +
      `<text x="${padL - 5}" y="${y + 4}" class="st-axis" text-anchor="end">${Math.round(v)}</text>`;
  }
  days.forEach((k, i) => {
    const rec = s.d[k];
    const x = padL + slot * i + (slot - bw) / 2;
    let y = padT + ih;
    let parts = "";
    if (rec) {
      Object.entries(rec.t).sort((a, b) => b[1] - a[1]).forEach(([m, sec]) => {
        const h = ih * (sec / 60) / max;
        if (h <= 0) return;
        y -= h;
        parts += `<rect x="${x}" y="${y}" width="${bw}" height="${h}" fill="rgb(${stModeInfo(m).c})"/>`;
      });
    }
    const sel = k === stSelDay ? " sel" : "";
    const tod = k === today ? " today" : "";
    g += `<g class="st-bar${sel}${tod}" data-day="${k}">` +
      `<rect class="st-hit" x="${padL + slot * i}" y="${padT}" width="${slot}" height="${ih + padB}"/>` + parts;
    if (days.length <= 10 && mins[i] >= 1) {
      g += `<text x="${x + bw / 2}" y="${y - 4}" class="st-val" text-anchor="middle">${Math.round(mins[i])}</text>`;
    }
    const every = days.length <= 10 ? 1 : 5;
    if ((days.length - 1 - i) % every === 0) {
      const [, , dd] = k.split("-").map(Number);
      const lab = days.length <= 10 ? ST_DOW[new Date(k + "T00:00").getDay()] : String(dd);
      g += `<text x="${x + bw / 2}" y="${H - 8}" class="st-axis${tod}" text-anchor="middle">${lab}</text>`;
    }
    g += "</g>";
  });
  return `<svg class="st-svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="กราฟเวลาเล่นรายวัน (นาที)">${g}</svg>`;
}

// โดนัทสัดส่วนเวลาแต่ละเกม (6 อันดับแรก + อื่น ๆ)
function stDonut(t) {
  const list = Object.entries(t).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  const total = list.reduce((a, [, v]) => a + v, 0);
  if (!total) return `<p class="st-empty">ยังไม่มีเวลาเล่นในช่วงนี้</p>`;
  const top = list.slice(0, 6);
  const other = list.slice(6).reduce((a, [, v]) => a + v, 0);
  if (other > 0) top.push(["_other", other]);
  const R = 52, C = 2 * Math.PI * R;
  let off = 0, arcs = "", legend = "";
  top.forEach(([m, v]) => {
    const info = m === "_other" ? { name: "อื่น ๆ", c: "120, 130, 170" } : stModeInfo(m);
    const len = C * v / total;
    arcs += `<circle r="${R}" cx="70" cy="70" fill="none" stroke="rgb(${info.c})" stroke-width="22"` +
      ` stroke-dasharray="${Math.max(0, len - 1.5)} ${C}" stroke-dashoffset="${-off}"/>`;
    off += len;
    legend += `<li><i style="background:rgb(${info.c})"></i><span class="st-lg-name">${stEsc(info.name)}</span>` +
      `<span class="st-lg-val">${stFmtDur(v)} • ${Math.round(v * 100 / total)}%</span></li>`;
  });
  return `<div class="st-donut-wrap"><svg class="st-donut" viewBox="0 0 140 140" role="img" aria-label="สัดส่วนเวลาแต่ละเกม">` +
    `<g transform="rotate(-90 70 70)">${arcs}</g>` +
    `<text x="70" y="66" text-anchor="middle" class="st-donut-big">${stEsc(stFmtDur(total, true))}</text>` +
    `<text x="70" y="86" text-anchor="middle" class="st-donut-small">รวม</text></svg>` +
    `<ul class="st-legend">${legend}</ul></div>`;
}

// ปฏิทิน 12 สัปดาห์ (แถว = วันในสัปดาห์ จ.–อา.)
function stHeatmap() {
  const s = stLoad();
  const WEEKS = 12, cell = 16, gap = 3, padL = 22, padT = 16;
  const today = new Date();
  const dow = (today.getDay() + 6) % 7;      // จันทร์ = 0
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate() - dow - (WEEKS - 1) * 7);
  let g = "";
  ["จ", "", "พ", "", "ศ", "", "อา"].forEach((l, r) => {
    if (l) g += `<text x="${padL - 4}" y="${padT + r * (cell + gap) + cell - 4}" class="st-axis" text-anchor="end">${l}</text>`;
  });
  let lastMonth = -1, lastMonthX = -99;
  for (let w = 0; w < WEEKS; w++) {
    for (let r = 0; r < 7; r++) {
      const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + w * 7 + r);
      if (d > today) continue;
      const k = stDayKey(d);
      const min = stDayTotal(s.d[k]) / 60;
      const lv = min <= 0 ? 0 : min < 10 ? 1 : min < 20 ? 2 : min < 40 ? 3 : 4;
      const x = padL + w * (cell + gap), y = padT + r * (cell + gap);
      // ชื่อเดือนเหนือสัปดาห์แรกของเดือน (ข้ามถ้าชิดชื่อก่อนหน้าเกินไป)
      if (r === 0 && d.getMonth() !== lastMonth) {
        lastMonth = d.getMonth();
        if (x - lastMonthX >= 34) {
          g += `<text x="${x}" y="${padT - 5}" class="st-axis">${ST_MONTH[lastMonth]}</text>`;
          lastMonthX = x;
        }
      }
      g += `<rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="3" class="st-hm l${lv}${k === stDayKey() ? " today" : ""}" data-day="${k}"><title>${stDateLabel(k, true)}: ${stFmtDur(min * 60)}</title></rect>`;
    }
  }
  const W = padL + WEEKS * (cell + gap), H = padT + 7 * (cell + gap);
  return `<svg class="st-svg st-heat" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="ปฏิทินการเล่น 12 สัปดาห์">${g}</svg>` +
    `<div class="st-hm-key">น้อย <i class="st-hm l0"></i><i class="st-hm l1"></i><i class="st-hm l2"></i><i class="st-hm l3"></i><i class="st-hm l4"></i> มาก <span>(1–9 / 10–19 / 20–39 / 40+ นาที)</span></div>`;
}

// ช่วงเวลาที่เล่นบ่อย (ยอดสะสมตามชั่วโมงของวัน)
function stHours(width) {
  const h = stLoad().h;
  const total = h.reduce((a, b) => a + b, 0);
  if (!total) return `<p class="st-empty">ยังไม่มีข้อมูล</p>`;
  const W = Math.max(280, width), H = 120, padB = 20, padT = 8, padL = 4, padR = 4;
  const max = Math.max(...h);
  const slot = (W - padL - padR) / 24, bw = slot * 0.7, ih = H - padT - padB;
  let g = "";
  h.forEach((v, i) => {
    const bh = max ? ih * v / max : 0;
    const x = padL + slot * i + (slot - bw) / 2;
    g += `<rect x="${x}" y="${padT + ih - bh}" width="${bw}" height="${Math.max(bh, v > 0 ? 1.5 : 0)}" rx="2" class="st-hr${v === max ? " top" : ""}"><title>${i}:00–${i}:59 • ${stFmtDur(v)}</title></rect>`;
    if (i % 3 === 0) g += `<text x="${x + bw / 2}" y="${H - 5}" class="st-axis" text-anchor="middle">${i}</text>`;
  });
  const peak = h.indexOf(max);
  return `<svg class="st-svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="ช่วงเวลาที่เล่นบ่อย">${g}</svg>` +
    `<p class="st-note">เล่นบ่อยที่สุดช่วง <b>${peak}:00–${peak + 1}:00 น.</b></p>`;
}

/* ---------- ประกอบหน้า ---------- */
function stDayDetail(k) {
  const rec = stLoad().d[k];
  const tot = stDayTotal(rec);
  if (!tot) return `<b>${stDateLabel(k, true)}</b> — ไม่ได้เล่น`;
  const parts = Object.entries(rec.t).sort((a, b) => b[1] - a[1])
    .map(([m, v]) => `<span class="st-chip"><i style="background:rgb(${stModeInfo(m).c})"></i>${stEsc(stModeInfo(m).name)} ${stFmtDur(v, true)}</span>`)
    .join("");
  return `<b>${stDateLabel(k, true)}</b> — รวม ${stFmtDur(tot)}<div class="st-chips">${parts}</div>`;
}

function stMissionCard() {
  if (typeof msStreak !== "function") return "";
  const s = msStreak();
  const lv = msStreakLevel(s.days);
  const L = MS_STREAK_LEVELS[lv];
  const st = msState();
  const done = MS_GAMES.filter((g) => st.done[g.id]).length;
  return `<section class="st-panel"><h3>📖 ภารกิจประจำวัน</h3>
    <div class="st-ms">
      <div class="st-ms-lv"><span class="st-ms-icon">${L.icon}</span><div><b>Lv ${lv} ${stEsc(L.th)}</b><small>${stEsc(L.zh)} ${stEsc(L.py)}</small></div></div>
      <div class="st-tiles st-tiles-3">
        <div class="st-tile"><b>${done}/${MS_GAMES.length}</b><span>วันนี้</span></div>
        <div class="st-tile"><b>${s.days}</b><span>วันติดต่อกัน</span></div>
        <div class="st-tile"><b>${s.best || 0}</b><span>ติดต่อกันสูงสุด</span></div>
        <div class="st-tile"><b>${s.total || 0}</b><span>วันที่ทำครบ</span></div>
      </div>
    </div></section>`;
}

function statsRender() {
  const body = $("stBody");
  if (!body) return;
  stAccrue();                         // รวมเวลาที่เพิ่งเล่นก่อนเปิดหน้านี้ด้วย
  const s = stLoad();
  const today = stDayKey();
  const width = Math.min(body.clientWidth || 360, 760) - 30;
  const { t, n } = stAggregate(stRange);
  const rangeSec = Object.values(t).reduce((a, b) => a + b, 0);
  const rangeSes = Object.values(n).reduce((a, b) => a + b, 0);
  const allSec = Object.values(s.all).reduce((a, x) => a + (x.t || 0), 0);
  const todaySec = stDayTotal(s.d[today]);
  const streakNow = (s.lastPlayed === today || s.lastPlayed === stDayShift(today, -1)) ? s.streak || 0 : 0;
  const rangeDays = stRange === "all" ? Object.keys(s.d) : stDaysBack(+stRange);
  const activeDays = rangeDays.filter((k) => stDayTotal(s.d[k]) >= ST_PLAYED_SEC).length;
  const playedDays = stRange === "all" ? (s.played || 0) : activeDays;
  const avg = playedDays ? rangeSec / playedDays : 0;
  const rangeName = stRange === "all" ? "ทั้งหมด" : `${stRange} วันล่าสุด`;

  // รายเกม: ทุกโหมดที่มีเวลา/ครั้ง/คะแนน
  const best = stBestScores();
  const modes = new Set([...Object.keys(t), ...Object.keys(n), ...Object.keys(best)]);
  const maxT = Math.max(1, ...Object.values(t));
  const rows = [...modes].map((m) => ({ m, t: t[m] || 0, n: n[m] || 0, b: best[m], last: (s.all[m] || {}).last }))
    .sort((a, b) => b.t - a.t || b.n - a.n || (b.b ? 1 : 0) - (a.b ? 1 : 0));
  const gameRows = rows.map((r) => {
    const info = stModeInfo(r.m);
    const unit = r.m === "trace" ? "%" : "";
    const bestTxt = r.b ? `<div class="st-g-best">🏆 ${r.b.best}${unit}<small>${stEsc(r.b.ctx)}${r.b.count > 1 ? ` • สถิติ ${r.b.count} แบบ` : ""}</small></div>` : "";
    const avgTxt = r.n && r.t ? ` • เฉลี่ย ${stFmtDur(r.t / r.n, true)}/ครั้ง` : "";
    return `<li class="st-game" style="--gc:${info.c}">
      <img src="${info.icon}" alt="" width="44" height="44" loading="lazy">
      <div class="st-g-main"><div class="st-g-name">${stEsc(info.name)}</div>
        <div class="st-g-sub">${r.n} ครั้ง${avgTxt}${r.last ? ` • ล่าสุด ${stAgo(r.last)}` : ""}</div>
        <div class="st-g-bar"><i style="width:${(r.t * 100 / maxT).toFixed(1)}%"></i></div>${bestTxt}</div>
      <div class="st-g-time">${stFmtDur(r.t, true)}</div></li>`;
  }).join("");

  const barDays = stDaysBack(stRange === "7" ? 7 : 30);
  if (!barDays.includes(stSelDay)) stSelDay = today;
  const since = s.first ? `เริ่มเก็บสถิติ ${stDateLabel(s.first)} ${s.first.slice(0, 4)}` : "";

  body.innerHTML = `
    <div class="st-tiles">
      <div class="st-tile hot"><b>${stFmtDur(todaySec)}</b><span>เล่นวันนี้</span></div>
      <div class="st-tile"><b>${streakNow} <small>วัน</small></b><span>เล่นติดต่อกัน (สูงสุด ${s.best || 0})</span></div>
      <div class="st-tile"><b>${stFmtDur(rangeSec)}</b><span>เวลาเล่น • ${rangeName}</span></div>
      <div class="st-tile"><b>${playedDays} <small>วัน</small></b><span>วันที่เล่น • ${rangeName}</span></div>
      <div class="st-tile"><b>${rangeSes} <small>ครั้ง</small></b><span>เข้าเล่น • ${rangeName}</span></div>
      <div class="st-tile"><b>${stFmtDur(avg)}</b><span>เฉลี่ยต่อวันที่เล่น</span></div>
    </div>
    <section class="st-panel"><h3>⏱️ เวลาเล่นรายวัน <small>(นาที • ${barDays.length} วันล่าสุด • แตะแท่งดูรายละเอียด)</small></h3>
      <div class="st-chart" id="stBarBox">${stBarChart(barDays, width)}</div>
      <div class="st-dayinfo" id="stDayInfo">${stDayDetail(stSelDay)}</div></section>
    <section class="st-panel"><h3>🎮 สัดส่วนเวลาแต่ละเกม <small>(${rangeName})</small></h3>${stDonut(t)}</section>
    <section class="st-panel"><h3>📅 ปฏิทินการเล่น 12 สัปดาห์</h3><div class="st-chart">${stHeatmap()}</div></section>
    ${stMissionCard()}
    <section class="st-panel"><h3>🏅 รายเกม <small>(เวลา/ครั้ง: ${rangeName} • คะแนนสูงสุด: ตลอดกาล)</small></h3>
      ${gameRows ? `<ul class="st-games">${gameRows}</ul>` : `<p class="st-empty">ยังไม่มีข้อมูล — ลองเล่นสักเกมแล้วกลับมาดูนะ</p>`}</section>
    <section class="st-panel"><h3>🕒 ช่วงเวลาที่เล่นบ่อย <small>(ตลอดกาล)</small></h3><div class="st-chart">${stHours(width)}</div></section>
    <p class="st-foot">${stEsc(since)} • นับเฉพาะเวลาที่เปิดแอปเล่นอยู่จริง (ไม่แตะจอเกิน 5 นาทีไม่นับ ยกเว้นตอนเล่นเสียงฟัง/พอดแคสต์/บทอ่าน/ดูแฟลชการ์ด)</p>`;
  stSyncRangeBtns();
}

function stSyncRangeBtns() {
  document.querySelectorAll("#stRange .st-range-btn").forEach((b) => {
    const on = b.dataset.range === stRange;
    b.classList.toggle("selected", on);
    b.setAttribute("aria-pressed", on ? "true" : "false");
  });
}

function startStats() {
  switchScreen($("stats"));
  $("stats").scrollTop = 0;
  statsRender();
}

function quitStats() {
  sfx.click();
  switchScreen(menuEl);
}

{
  const card = document.querySelector('.card[data-mode="stats"]');
  if (card) card.hidden = !STATS_ON;
  $("stQuitBtn").addEventListener("click", quitStats);
  $("stRange").addEventListener("click", (e) => {
    const b = e.target.closest(".st-range-btn");
    if (!b || b.dataset.range === stRange) return;
    sfx.click();
    stRange = b.dataset.range;
    localStorage.setItem("cr_stats_range", stRange);
    statsRender();
  });
  // แตะแท่ง/ช่องปฏิทิน → แสดงรายละเอียดของวันนั้น
  $("stBody").addEventListener("click", (e) => {
    const el = e.target.closest("[data-day]");
    if (!el) return;
    stSelDay = el.dataset.day;
    document.querySelectorAll("#stBarBox .st-bar").forEach((g) => g.classList.toggle("sel", g.dataset.day === stSelDay));
    $("stDayInfo").innerHTML = stDayDetail(stSelDay);
  });
  let stResizeT = 0;
  window.addEventListener("resize", () => {
    if (!$("stats").classList.contains("active")) return;
    clearTimeout(stResizeT);
    stResizeT = setTimeout(statsRender, 200);
  });
}
